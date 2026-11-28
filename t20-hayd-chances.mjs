/**
 * T20 Hayd GMTools | Avisos de chance no chat (camuflagem e fortificação)
 *
 * Depois de um ataque, sai uma mensagem com uma linha por alvo e o dado a
 * rolar: o d10 da chance de falha (camuflagem) ou o d100 da fortificação
 * (crítico). Quem rola é o dono do alvo ou o Mestre; quem não é dono da
 * mensagem manda o resultado pelo Mestre conectado. Com a configuração "o
 * sistema rola sozinho", a mensagem já chega com os dados rolados.
 *
 * Cada tipo diz qual dado usar, como descrever a linha e o que o resultado
 * significa; o resto (mensagem, botão, permissão, gravação) é comum.
 */

import { falhou } from './scripts/camuflagem.mjs';
import { ignoraCritico } from './scripts/fortificacao.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING_MODO = 'chancesModo';
const FLAG = 'alertaChance';
const SOCKET = `module.${MODULE_ID}`;
const TIPO_SOCKET = 'resultadoChance';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

const faixa = (ate, faces) => (ate >= faces ? `1–${faces}` : ate <= 1 ? '1' : `1–${ate}`);

/**
 * `defendeu`: o resultado favorece o alvo (o ataque erra / o crítico é
 * ignorado). As cores seguem isso: vermelho quando o atacante perde.
 */
const TIPOS = {
  camuflagem: {
    faces: 10,
    titulo: 'CamuflagemAlertaTitulo',
    icone: 'fa-smog',
    rolar: 'CamuflagemRolar',
    descricao: (l) => t(`CamuflagemMotivo.${l.motivo}`),
    regra: (l) => t('CamuflagemRegra', { chance: l.chance, faixa: faixa(Math.round(l.chance / 10), 10) }),
    defendeu: (valor, l) => falhou(valor, l.chance),
    rotulo: (d) => t(d ? 'CamuflagemErra' : 'CamuflagemPassa'),
    iconeResultado: (d) => (d ? 'fa-cloud-bolt' : 'fa-crosshairs')
  },
  fortificacao: {
    faces: 100,
    titulo: 'FortificacaoAlertaTitulo',
    icone: 'fa-shield-halved',
    rolar: 'FortificacaoRolar',
    descricao: (l) => t('FortificacaoDescricao', { chance: l.chance }),
    regra: (l) => t('FortificacaoRegra', { faixa: faixa(l.chance, 100) }),
    defendeu: (valor, l) => ignoraCritico(valor, l.chance),
    rotulo: (d) => t(d ? 'FortificacaoIgnora' : 'FortificacaoNaoIgnora'),
    iconeResultado: (d) => (d ? 'fa-shield' : 'fa-burst')
  }
};

export function modoAutomatico() {
  try { return game.settings.get(MODULE_ID, SETTING_MODO) === 'auto'; }
  catch { return false; }
}

/** Linha já resolvida (o dado rolou, ou não precisa: 100% de chance). `rolagem`: a Roll em JSON, para registro. */
function resolver(tipo, linha, valor, rolagem = null) {
  return { ...linha, valor, defendeu: TIPOS[tipo].defendeu(valor, linha), ...(rolagem ? { rolagem } : {}) };
}

/**
 * Posta o aviso logo depois do ataque. `linhas`: `{ nome, tokenUuid, chance, motivo? }`.
 * No modo automático, ou com 100% de chance, a linha já sai rolada.
 */
export async function postarAviso(tipo, ataque, linhas) {
  const def = TIPOS[tipo];
  if (!def || !linhas.length) return null;
  const auto = modoAutomatico();
  // No modo automático os dados são rolagens de verdade, guardadas na mensagem:
  // o Dice So Nice anima e o som de dados toca quando ela aparece.
  const rolagens = [];
  const prontas = [];
  for (const l of linhas) {
    const base = { ...l, valor: null, defendeu: null };
    if (l.chance >= 100) { prontas.push(resolver(tipo, base, 1)); continue; }
    if (!auto) { prontas.push(base); continue; }
    const rolagem = await new Roll(`1d${def.faces}`).evaluate({ allowInteractive: false });
    rolagens.push(rolagem);
    prontas.push(resolver(tipo, base, rolagem.total, rolagem.toJSON()));
  }
  const resumo = prontas.map((l) => `${l.nome}: ${def.descricao(l)}`).join('; ');
  return ChatMessage.create({
    speaker: ataque.speaker,
    whisper: ataque.whisper ?? [],
    blind: ataque.blind ?? false,
    content: `<p>${esc(t(def.titulo))}: ${esc(resumo)}</p>`,
    rolls: rolagens,
    ...(rolagens.length ? { sound: CONFIG.sounds.dice } : {}),
    flags: { [MODULE_ID]: { [FLAG]: { tipo, ataque: ataque.id, linhas: prontas } } }
  });
}

/** Pode rolar esta linha: o Mestre, ou quem é dono do token do alvo. */
async function podeRolar(linha, usuario, message) {
  if (usuario.isGM) return true;
  const token = linha.tokenUuid ? await fromUuid(linha.tokenUuid) : null;
  if (token?.actor) return token.actor.testUserPermission(usuario, 'OWNER');
  // Aviso sem token conhecido: quem atacou.
  return message.author?.id === usuario.id;
}

function podeRolarJa(linha, message) {
  if (game.user.isGM) return true;
  const token = linha.tokenUuid ? fromUuidSync(linha.tokenUuid) : null;
  if (token?.actor) return token.actor.testUserPermission(game.user, 'OWNER');
  return message.author?.id === game.user.id;
}

async function gravarResultado(message, indice, valor, rolagem = null) {
  const dados = foundry.utils.deepClone(message.getFlag(MODULE_ID, FLAG));
  const linha = dados?.linhas?.[indice];
  if (!linha || Number.isFinite(linha.valor)) return;
  dados.linhas[indice] = resolver(dados.tipo, linha, valor, rolagem);
  await message.setFlag(MODULE_ID, FLAG, dados);
}

async function rolar(message, indice) {
  const dados = message.getFlag(MODULE_ID, FLAG);
  const linha = dados?.linhas?.[indice];
  const def = TIPOS[dados?.tipo];
  if (!def || !linha || Number.isFinite(linha.valor)) return;

  const rolagem = await new Roll(`1d${def.faces}`).evaluate();
  if (game.dice3d) {
    await game.dice3d.showForRoll(rolagem, game.user, true, message.whisper?.length ? message.whisper : null, message.blind);
  }
  if (message.isOwner) return gravarResultado(message, indice, rolagem.total, rolagem.toJSON());
  if (!game.users.activeGM) return ui.notifications.warn(t('ChanceSemMestre'));
  game.socket.emit(SOCKET, { tipo: TIPO_SOCKET, messageId: message.id, indice, valor: rolagem.total, rolagem: rolagem.toJSON(), userId: game.user.id });
}

function htmlDaLinha(def, linha, indice, message) {
  const rolado = Number.isFinite(linha.valor);
  const estado = !rolado ? 'pendente' : (linha.defendeu ? 'erra' : 'passa');
  let acao;
  if (rolado) {
    acao = `<span class="t20g-camuflagem-dado">d${def.faces}: ${Number(linha.valor)}</span>
      <strong>${esc(def.rotulo(linha.defendeu))}</strong>`;
  } else if (podeRolarJa(linha, message)) {
    acao = `<button type="button" class="t20g-chance-rolar" data-indice="${indice}">
        <i class="fa-solid fa-dice"></i> ${esc(t(def.rolar))}</button>`;
  } else {
    acao = `<em>${esc(t('ChanceAguardando'))}</em>`;
  }
  const icone = rolado ? def.iconeResultado(linha.defendeu) : def.icone;
  return `<div class="t20g-camuflagem-linha t20g-camuflagem-${estado}">
      <div class="t20g-camuflagem-alvo">
        <i class="fa-solid ${icone}"></i>
        <span><b>${esc(linha.nome)}</b> · ${esc(def.descricao(linha))}</span>
        <small>${esc(def.regra(linha))}</small>
      </div>
      <div class="t20g-camuflagem-acao">${acao}</div>
    </div>`;
}

Hooks.on('renderChatMessageHTML', (message, html) => {
  const dados = message.getFlag?.(MODULE_ID, FLAG);
  const def = TIPOS[dados?.tipo];
  if (!def || !dados.linhas?.length) return;
  const raiz = html?.querySelector ? html : html?.[0];
  const conteudo = raiz?.querySelector?.('.message-content');
  if (!conteudo) return;

  conteudo.innerHTML = `<div class="t20g-camuflagem-alerta">
      <header><i class="fa-solid ${def.icone}"></i> ${esc(t(def.titulo))}</header>
      ${dados.linhas.map((linha, i) => htmlDaLinha(def, linha, i, message)).join('')}
    </div>`;
  conteudo.querySelectorAll('.t20g-chance-rolar').forEach((botao) => botao.addEventListener('click', async (ev) => {
    ev.preventDefault();
    botao.disabled = true;
    try { await rolar(message, Number(botao.dataset.indice)); }
    catch (err) {
      console.error(`${MODULE_ID} | Falha ao rolar a chance`, err);
      botao.disabled = false;
    }
  }));
});

Hooks.once('ready', () => {
  game.socket.on(SOCKET, async (pedido) => {
    if (pedido?.tipo !== TIPO_SOCKET || !game.user.isActiveGM) return;
    const message = game.messages.get(pedido.messageId);
    const usuario = game.users.get(pedido.userId);
    const linha = message?.getFlag(MODULE_ID, FLAG)?.linhas?.[pedido.indice];
    const faces = TIPOS[message?.getFlag(MODULE_ID, FLAG)?.tipo]?.faces;
    // A Roll que veio junto é a fonte do valor; sem ela (versão antiga), vale o número.
    let rolagem = null;
    try { rolagem = pedido.rolagem ? Roll.fromData(pedido.rolagem) : null; }
    catch { rolagem = null; }
    const valor = Math.floor(Number(rolagem?.total ?? pedido.valor));
    if (!linha || !usuario || !faces || !(valor >= 1 && valor <= faces)) return;
    if (rolagem && rolagem.formula.replace(/s/g, '') !== `1d${faces}`) return;
    if (!(await podeRolar(linha, usuario, message))) return;
    await gravarResultado(message, pedido.indice, valor, rolagem?.toJSON() ?? null);
  });
});

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, SETTING_MODO, {
    name: 'T20HaydGMTools.SettingChancesModoName',
    hint: 'T20HaydGMTools.SettingChancesModoHint',
    scope: 'world',
    config: true,
    type: String,
    choices: {
      alvo: 'T20HaydGMTools.ChancesModoAlvo',
      auto: 'T20HaydGMTools.ChancesModoAuto'
    },
    default: 'alvo'
  });
});
