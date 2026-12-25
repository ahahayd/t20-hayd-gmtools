/**
 * T20 Hayd GMTools | Parceiros
 *
 * Cada ficha guarda o seu elenco de parceiros (LB p. 260). Os que estão em cena
 * e dentro do limite viram efeitos e poderes na própria ficha, sempre refeitos
 * a partir do nível atual. A janela abre pelo botão "Parceiros" da ficha.
 *
 * API: game.modules.get('t20-hayd-gmtools').api.parceiros
 */

import './scripts/parceiros/uso.mjs';
import { detalharParceiros, vagasDe } from './scripts/parceiros/detalhes.mjs';
import { abrirParceiros, alternarMontaria, passarPerguntando, redesenharJanelas, usarBeneficio } from './scripts/parceiros/janela.mjs';
import { abrirEditor } from './scripts/parceiros/editor.mjs';
import { PRESETS, parceiroDoModelo, presetPorId } from './scripts/parceiros/presets.mjs';
import { registrarErro } from './scripts/parceiros/registro.mjs';
import { MODULE_ID } from './scripts/parceiros/regras.mjs';
import {
  adicionar, agendarSincronia, atualizar, devolverParceiro, devolverUso, encerrarCena, limiteDe, marcaDe, marcarFerimento, parceiroDe,
  passarParceiro, porEmCena, remover, sincronizar, zerarUsosDe
} from './scripts/parceiros/estado.mjs';
import { REGRA, registrarSocket } from './scripts/parceiros/vulneraveis.mjs';
import { abrirGestor, redesenharGestor } from './scripts/parceiros/gestor.mjs';
import { MODELOS } from './scripts/parceiros/modelos.mjs';
import { RESERVA } from './scripts/parceiros/reserva.mjs';
import { ehMensagemDeCenaEncerrada } from './scripts/automacoes/hooks.mjs';

const souMestreAtivo = () => game.user.isGM && game.user === game.users.activeGM;

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, MODELOS, { scope: 'world', config: false, type: Array, default: [] });
  game.settings.register(MODULE_ID, RESERVA, { scope: 'world', config: false, type: Array, default: [], onChange: redesenharGestor });
  // Liga e desliga na própria janela de Parceiros. Sem parceiro marcado como vulnerável, não faz nada.
  game.settings.register(MODULE_ID, REGRA, {
    scope: 'world', config: false, type: Boolean, default: true,
    onChange: () => {
      redesenharJanelas();
      for (const app of Object.values(ui.windows)) if (app.actor?.getFlag?.(MODULE_ID, 'parceiros')?.length) app.render(false);
    }
  });
});

/* ─── Botão na ficha ─────────────────────────────────────────────────────── */

Hooks.on('getActorSheetHeaderButtons', (sheet, buttons) => {
  const ator = sheet.actor ?? sheet.object;
  if (!['character', 'npc', 'simple'].includes(ator?.type) || !ator.isOwner || ator.pack) return;
  buttons.unshift({
    label: game.i18n.localize('T20HaydGMTools.Parc.Titulo'),
    class: 't20g-parc-header',
    icon: 'fa-solid fa-paw',
    onclick: () => abrirParceiros(ator)
  });
});

/* ─── A ficha mudou: os benefícios acompanham ────────────────────────────── */

const quemMexeu = (userId) => userId === game.user.id;

Hooks.on('updateActor', (ator, mudancas, opcoes, userId) => {
  if (!quemMexeu(userId) || opcoes?.t20gParceiros) return;
  const tamanho = foundry.utils.hasProperty(mudancas, 'system.tracos.tamanho');
  const nivel = foundry.utils.hasProperty(mudancas, 'system.attributes.nivel');
  const flags = foundry.utils.hasProperty(mudancas, `flags.${MODULE_ID}.parceiros`);
  if (tamanho || nivel || flags) agendarSincronia(ator);
});

// Classe (nível) e poderes que mudam o limite, dão Ginete ou repetem o que o parceiro concede.
for (const evento of ['createItem', 'updateItem', 'deleteItem']) {
  Hooks.on(evento, (item, ...resto) => {
    if (!quemMexeu(resto.at(-1)) || !item.actor || marcaDe(item)) return;
    if (['poder', 'magia', 'classe'].includes(item.type)) agendarSincronia(item.actor);
  });
}

/* ─── Fim da cena e descanso ─────────────────────────────────────────────── */

const fecharCena = () => { if (souMestreAtivo()) encerrarCena().catch(registrarErro('encerrar a cena dos parceiros')); };

Hooks.on('createChatMessage', (mensagem) => {
  const conteudo = String(mensagem?.content ?? '');
  if (ehMensagemDeCenaEncerrada(mensagem) || conteudo.includes('scene-ended')) fecharCena();
});

Hooks.once('setup', () => {
  // Direto, como a morte e as engenhocas: misturar com o libWrapper no mesmo método dá aviso de conflito.
  const proto = CONFIG.Actor.documentClass.prototype;
  const original = proto.descanso;
  if (typeof original !== 'function') return;
  proto.descanso = async function (...args) {
    const resultado = await original.apply(this, args);
    if (this.isOwner) await zerarUsosDe(this, 'dia').catch(registrarErro('devolver os usos do dia'));
    return resultado;
  };
});

/* ─── Passar para o personagem de outra pessoa ───────────────────────────── */

let socket = null;

async function pedido({ acao, origem, destino, id }) {
  const [a, b] = await Promise.all([origem, destino].map((u) => (u ? fromUuid(u) : null)));
  // Quem pede precisa ser dono da ficha de onde o parceiro sai (ou de quem o recebeu).
  const quem = game.users.get(this.socketdata.userId);
  const dono = (doc) => !!doc?.testUserPermission?.(quem, 'OWNER');
  if (acao === 'passar') return dono(a) && b ? passarParceiro(a, id, b) : false;
  return dono(a) || dono(b) ? devolverParceiro(a, id, b) : false;
}

Hooks.once('socketlib.ready', () => {
  socket = socketlib.registerModule(MODULE_ID) ?? null;
  socket?.register('parceiros', pedido);
  if (socket) registrarSocket(socket);
});

/** Passa ou devolve: direto quando as duas fichas são suas, senão pelo Mestre. */
async function mover(acao, origem, id, destino) {
  if (origem?.isOwner !== false && destino?.isOwner !== false) {
    return acao === 'passar' ? passarParceiro(origem, id, destino) : devolverParceiro(origem, id, destino);
  }
  if (!socket || !game.users.activeGM) {
    ui.notifications.warn(game.i18n.localize('T20HaydGMTools.Parc.SemMestre'));
    return false;
  }
  return socket.executeAsGM('parceiros', { acao, origem: origem?.uuid, destino: destino?.uuid, id });
}

/* ─── API ────────────────────────────────────────────────────────────────── */

export const apiParceiros = {
  abrir: abrirParceiros, gerenciar: abrirGestor, editar: abrirEditor, editarDaFicha: (ator, id) => abrirEditor(ator, parceiroDe(ator, id)), listar: detalharParceiros, vagas: vagasDe, limite: limiteDe, presets: () => PRESETS,
  adicionar: (ator, preset, dados = {}) => adicionar(ator, { ...parceiroDoModelo(typeof preset === 'string' ? presetPorId(preset) : preset), ...dados }),
  porEmCena, montar: alternarMontaria, usar: usarBeneficio, devolverUso, marcarFerimento, remover, sincronizar, zerarUsos: zerarUsosDe,
  mudarNivel: (ator, id, nivel) => atualizar(ator, id, { nivel }),
  passar: (origem, id, destino) => mover('passar', origem, id, destino),
  passarPerguntando,
  devolver: (origem, id, destino) => mover('devolver', origem, id, destino)
};

Hooks.once('ready', () => {
  const mod = game.modules.get(MODULE_ID);
  if (mod) mod.api = { ...(mod.api ?? {}), parceiros: apiParceiros };
});
