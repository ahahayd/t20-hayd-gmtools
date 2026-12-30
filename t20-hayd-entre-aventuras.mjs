/**
 * T20 Hayd GMTools | Entre aventuras
 *
 * O Mestre abre um período (um mês, uma estação, um ano) e cada personagem usa
 * a sua ação: trabalho, treinamento, busca, obra da base e as que vêm de
 * poderes e livros. O jogador escolhe na própria ficha; o Mestre vê a mesa.
 *
 * API: game.modules.get('t20-hayd-gmtools').api.entreAventuras
 * Outros módulos acrescentam ações no gancho 't20-hayd-gmtools.entreAventuras'.
 */
import { MODULE_ID } from './scripts/entre-aventuras/regras.mjs';
import { PERIODO, REGRAS, CAMINHO, acaoLigada, ajustesDe, participantes, periodo, slotDe } from './scripts/entre-aventuras/estado.mjs';
import { acaoPorId, registrarAcao, todasAsAcoes } from './scripts/entre-aventuras/registro-acoes.mjs';
import { anotarConstrucao } from './scripts/entre-aventuras/acoes-trabalho.mjs';
import './scripts/entre-aventuras/acoes-treino.mjs';
import './scripts/entre-aventuras/acoes-busca.mjs';
import './scripts/entre-aventuras/acoes-obra.mjs';
import './scripts/entre-aventuras/acoes-outras.mjs';
import { marcaDe, tirarEfeitos, vencidosPorNivel } from './scripts/entre-aventuras/aplicar.mjs';
import { contexto, nivelDe } from './scripts/entre-aventuras/contexto.mjs';
import { ligarCartao, registrarSocketDoCartao } from './scripts/entre-aventuras/cartao.mjs';
import { atualizarBrilho, mostrarAosJogadores, registrarSocketDaChamada } from './scripts/entre-aventuras/chamar.mjs';
import { sincronizarCriadas } from './scripts/entre-aventuras/criadas.mjs';
import { escreverDiario } from './scripts/entre-aventuras/diario.mjs';
import { abrirEntreAventuras, redesenharEntreAventuras } from './scripts/entre-aventuras/janela.mjs';
import * as jogo from './scripts/entre-aventuras/jogo.mjs';
import { registrarSocketDoMercado } from './scripts/entre-aventuras/mercados.mjs';
import { abrirPeriodo, encerrarPeriodo } from './scripts/entre-aventuras/mestre.mjs';
import { registrarErro } from './scripts/parceiros/registro.mjs';

const brilhar = foundry.utils.debounce(atualizarBrilho, 80);
const mudouTudo = () => { redesenharEntreAventuras(); brilhar(); };

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, PERIODO, { scope: 'world', config: false, type: Object, default: {}, onChange: mudouTudo });
  game.settings.register(MODULE_ID, REGRAS, { scope: 'world', config: false, type: Object, default: {}, onChange: () => { sincronizarCriadas(); mudouTudo(); } });
});

/* ─── Botão ao lado do Cozinhar ──────────────────────────────────────────── */

Hooks.on('getSceneControlButtons', (controles) => {
  const tokens = controles.tokens;
  if (!tokens?.tools) return;
  tokens.tools['t20g-entre-aventuras'] = {
    name: 't20g-entre-aventuras', order: Object.keys(tokens.tools).length + 10, title: 'T20HaydGMTools.EntreAventuras', icon: 'fa-solid fa-campground', button: true,
    // Só onChange: o v13 chama onChange e onClick no mesmo clique.
    onChange: () => abrirEntreAventuras()
  };
});

// Enquanto houver algo para o jogador fazer, a barraca brilha.
Hooks.on('renderSceneControls', atualizarBrilho);
Hooks.on('updateActor', (_ator, mudancas) => { if (foundry.utils.hasProperty(mudancas, CAMINHO)) brilhar(); });

/* ─── Cartão do chat ─────────────────────────────────────────────────────── */

Hooks.once('socketlib.ready', () => {
  const socket = socketlib.registerModule(MODULE_ID);
  if (!socket) return;
  registrarSocketDoCartao(socket);
  registrarSocketDoMercado(socket);
  registrarSocketDaChamada(socket, () => abrirEntreAventuras());
});

const doCartao = (acao, ator, slot, ev) => {
  if (acao === 'abrir') return abrirEntreAventuras();
  const fazer = { rolar: () => jogo.rolar(ator, slot, { comJanela: ev.shiftKey }), todos: () => jogo.rolar(ator, slot, { todos: true, comJanela: ev.shiftKey }), externo: () => jogo.fazerFora(ator, slot), atalho: async () => { const ctx = contexto(ator, slot); return ctx?.def.atalhos?.(ctx)?.[0]?.fazer(); } }[acao];
  return fazer?.().catch(registrarErro('rolar pelo cartão'));
};
Hooks.on('renderChatMessageHTML', (msg, html) => ligarCartao(msg, html, doCartao));

// O planejador da Loja terminou uma construção aberta por aqui.
Hooks.on('t20-hayd-loja.construcaoConcluida', (dados) => { anotarConstrucao(dados).catch(registrarErro('anotar a construção')); });

/* ─── Diário: o Mestre escreve quando alguém termina ─────────────────────── */

Hooks.on('updateActor', (ator, mudancas) => {
  if (game.user !== game.users.activeGM || !foundry.utils.hasProperty(mudancas, `${CAMINHO}.acoes`) || !participantes().includes(ator)) return;
  // Ao abrir e encerrar, as fichas são limpas: reescrever agora apagaria a página pronta.
  if (foundry.utils.isEmpty(foundry.utils.getProperty(ator, `${CAMINHO}.acoes`) ?? {})) return;
  escreverDiario().catch(registrarErro('escrever o diário entre aventuras'));
});

/* ─── Subiu de nível: os benefícios do treinamento acabam ────────────────── */

const conferindo = new Map();
function conferirNivel(ator) {
  if (!ator || conferindo.has(ator.uuid)) return;
  // O Planejador de Níveis mexe na classe e na ficha em seguida: confere uma vez, no fim.
  conferindo.set(ator.uuid, setTimeout(async () => {
    conferindo.delete(ator.uuid);
    const treino = acaoPorId('treinamento');
    const vencidos = vencidosPorNivel(ator, nivelDe(ator));
    // Os que duram até subir de nível (má fama) não são benefícios: saem sempre.
    const penas = vencidos.efeitos.filter((e) => marcaDe(e).tipo === 'nivel');
    if (penas.length) {
      await ator.deleteEmbeddedDocuments('ActiveEffect', penas.map((e) => e.id));
      ui.notifications.info(`${ator.name} subiu de nível: ${penas.map((e) => e.name).join(', ')} acabou.`);
    }
    const itens = vencidos.itens;
    const efeitos = vencidos.efeitos.filter((e) => !penas.includes(e));
    const n = efeitos.length + itens.length;
    if (!n || (ajustesDe(treino).acumula && n < 4)) return;
    const nomes = [...efeitos, ...itens].map((d) => d.name.replace(/^Treinamento: /, ''));
    await tirarEfeitos(ator, efeitos.map((e) => e.id));
    if (itens.length) await ator.deleteEmbeddedDocuments('Item', itens.map((i) => i.id));
    ui.notifications.info(`${ator.name} subiu de nível e perdeu os benefícios do treinamento: ${nomes.join(', ')}.`);
  }, 800));
}

const fuiEu = (userId) => userId === game.user.id;
for (const evento of ['createItem', 'updateItem']) {
  Hooks.on(evento, (item, ...resto) => { if (fuiEu(resto.at(-1)) && item.type === 'classe' && item.actor) conferirNivel(item.actor); });
}
Hooks.on('updateActor', (ator, mudancas, _opcoes, userId) => { if (fuiEu(userId) && foundry.utils.hasProperty(mudancas, 'system.attributes.nivel')) conferirNivel(ator); });

/* ─── API ────────────────────────────────────────────────────────────────── */

export const apiEntreAventuras = {
  abrir: abrirEntreAventuras, registrarAcao, acoes: todasAsAcoes, ligada: (id) => acaoLigada(acaoPorId(id)), ajustes: (id) => ajustesDe(acaoPorId(id)), periodo, abrirPeriodo, encerrarPeriodo, mostrarAosJogadores,
  situacao: (ator, slot = 'a0') => slotDe(ator, slot), marca: marcaDe, jogo
};

Hooks.once('ready', () => {
  const mod = game.modules.get(MODULE_ID);
  if (mod) mod.api = { ...(mod.api ?? {}), entreAventuras: apiEntreAventuras };
  Hooks.callAll('t20-hayd-gmtools.entreAventuras', apiEntreAventuras);
  sincronizarCriadas();
  atualizarBrilho();
});
