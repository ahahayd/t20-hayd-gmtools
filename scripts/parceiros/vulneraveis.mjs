/**
 * Variante: Parceiros Vulneráveis (LB p. 262).
 *
 * A regra liga e desliga na janela de Parceiros, e cada parceiro é marcado (ou
 * não) como vulnerável. Quando o personagem sofre dano, vai um cartão para o
 * chat com um dado para cada parceiro vulnerável em cena: quem joga rola ali
 * mesmo, e o 1 marca Ferido (ou Morto, se já estava ferido).
 */

import { marcarFerimento, parceiroDe, parceirosDe, planoDe } from './estado.mjs';
import { registrarErro } from './registro.mjs';
import { MODULE_ID, atordoaAoMorrer, danoSofrido, dadoDoFerimento, depoisDoTeste } from './regras.mjs';
import { esc, t } from './texto.mjs';

export const REGRA = 'parceirosVulneraveis';
const FLAG = 'testesDeParceiros';

export const regraLigada = () => { try { return !!game.settings.get(MODULE_ID, REGRA); } catch { return false; } };

/* ─── O dano ─────────────────────────────────────────────────────────────── */

/** Fichas no meio de uma "perda de vida", que não é dano (LB p. 228). */
const perdendoVida = new WeakSet();

/** A rolagem inteira é de perda de vida? */
function soPerda(roll, tipo) {
  const partes = (roll?.terms ?? []).filter((x) => !x.operator);
  return !!partes.length && partes.every((x) => (x.options?.flavor ?? roll.terms[0]?.options?.flavor ?? tipo) === 'perda');
}

Hooks.once('setup', () => {
  // Direto, como as mensagens de dano: misturar com o libWrapper no mesmo método dá aviso de conflito.
  const proto = CONFIG.Actor.documentClass.prototype;
  const original = proto.applyDamageV2;
  if (typeof original !== 'function') return;
  proto.applyDamageV2 = async function (roll, multiplicador = 1, tipo = 'dano', ...resto) {
    if (!soPerda(roll, tipo)) return original.call(this, roll, multiplicador, tipo, ...resto);
    perdendoVida.add(this);
    try { return await original.call(this, roll, multiplicador, tipo, ...resto); } finally { perdendoVida.delete(this); }
  };
});

Hooks.on('preUpdateActor', (ator, mudancas, opcoes) => {
  if (opcoes.t20gSemDano || perdendoVida.has(ator)) return;
  const pv = foundry.utils.getProperty(mudancas, 'system.attributes.pv');
  if (pv && danoSofrido(ator.system?.attributes?.pv, pv) > 0) opcoes.t20gSofreuDano = true;
});

Hooks.on('updateActor', (ator, _mudancas, opcoes, userId) => {
  if (userId !== game.user.id || !opcoes?.t20gSofreuDano || !regraLigada()) return;
  pedirTestes(ator).catch(registrarErro('pedir os testes dos parceiros'));
});

async function pedirTestes(ator) {
  const emRisco = planoDe(ator).ativos.filter((p) => p.vulneravel && !p.morto);
  if (!emRisco.length) return;
  const testes = Object.fromEntries(emRisco.map((p) => [p.id, { nome: p.nome, img: p.img, dado: dadoDoFerimento(p) }]));
  await ChatMessage.create({
    content: `<div class="t20g-parc-testes">${esc(t('Vuln.Titulo', { nome: ator.name }))}</div>`,
    speaker: ChatMessage.getSpeaker({ actor: ator }),
    // Os parceiros de uma ameaça são assunto do Mestre.
    whisper: ator.hasPlayerOwner ? [] : ChatMessage.getWhisperRecipients('GM').map((u) => u.id),
    flags: { [MODULE_ID]: { [FLAG]: { ator: ator.uuid, nome: ator.name, testes } } }
  });
}

/* ─── O teste ────────────────────────────────────────────────────────────── */

let gravarPeloMestre = null;

/** O cartão costuma ser de quem causou o dano: o jogador grava o resultado pelo Mestre. */
export function registrarSocket(socket) {
  socket.register('testeDeParceiro', async function ({ mensagem, resultados }) {
    const doc = game.messages.get(mensagem);
    const dados = doc?.getFlag(MODULE_ID, FLAG);
    const ator = dados ? fromUuidSync(dados.ator) : null;
    if (ator?.testUserPermission(game.users.get(this.socketdata.userId), 'OWNER')) await gravar(doc, resultados);
  });
  gravarPeloMestre = (dados) => socket.executeAsGM('testeDeParceiro', dados);
}

async function gravar(mensagem, resultados) {
  if (!mensagem.canUserModify(game.user, 'update')) return gravarPeloMestre?.({ mensagem: mensagem.id, resultados });
  const testes = mensagem.getFlag(MODULE_ID, FLAG)?.testes ?? {};
  const mudancas = {};
  for (const [id, r] of Object.entries(resultados)) {
    if (!testes[id] || testes[id].resultado) continue;
    mudancas[`flags.${MODULE_ID}.${FLAG}.testes.${id}.resultado`] = Number(r.resultado) || 0;
    mudancas[`flags.${MODULE_ID}.${FLAG}.testes.${id}.desfecho`] = String(r.desfecho);
  }
  return foundry.utils.isEmpty(mudancas) ? null : mensagem.update(mudancas);
}

const rolando = new Set();

async function rolar(mensagem, ids) {
  const dados = mensagem.getFlag(MODULE_ID, FLAG);
  const ator = fromUuidSync(dados.ator);
  const resultados = {};
  for (const id of ids) {
    const chave = `${mensagem.id}.${id}`;
    const parceiro = parceiroDe(ator, id);
    if (!ator?.isOwner || !parceiro || parceiro.morto || dados.testes[id]?.resultado || rolando.has(chave)) continue;
    rolando.add(chave);
    const rolagem = await new Roll(`1${dados.testes[id].dado}`).evaluate();
    await game.dice3d?.showForRoll?.(rolagem, game.user, true, mensagem.whisper?.length ? mensagem.whisper : null);
    const { desfecho, ...estado } = depoisDoTeste(parceiro, rolagem.total);
    if (desfecho !== 'ileso') await marcarFerimento(ator, id, estado);
    resultados[id] = { resultado: rolagem.total, desfecho };
  }
  try { if (Object.keys(resultados).length) await gravar(mensagem, resultados); } finally {
    for (const id of ids) rolando.delete(`${mensagem.id}.${id}`);
  }
}

/* ─── O cartão ───────────────────────────────────────────────────────────── */

const caixa = (id, qual, marcada, mexe) => `<label class="t20g-parc-caixa"><input type="checkbox" data-caixa="${qual}" data-id="${esc(id)}"
  ${marcada ? 'checked' : ''} ${mexe ? '' : 'disabled'}> ${esc(t(`Vuln.${qual}`))}</label>`;

function htmlDoCartao(dados, ator) {
  const mexe = !!ator?.isOwner;
  const vivos = new Map(parceirosDe(ator).map((p) => [p.id, p]));
  const pendente = ([id, x]) => !x.resultado && vivos.has(id) && !vivos.get(id).morto;
  const linhas = Object.entries(dados.testes).map(([id, x]) => {
    const p = vivos.get(id);
    const teste = x.resultado
      ? `<span class="t20g-parc-dado ${x.desfecho}"><i class="fa-solid fa-dice-${x.dado}"></i> <b>${x.resultado}</b> ${esc(t(`Vuln.Desfecho.${x.desfecho}`))}</span>`
      : pendente([id, x]) && mexe
        ? `<button type="button" data-rolar="${esc(id)}"><i class="fa-solid fa-dice-${x.dado}"></i> ${esc(t('Vuln.Rolar', { dado: x.dado }))}</button>`
        : `<span class="t20g-parc-dado">${esc(p?.morto ? t('Vuln.morto') : t('Vuln.Falta', { dado: x.dado }))}</span>`;
    const atordoa = x.desfecho === 'morreu' && p && atordoaAoMorrer(p) ? `<p>${esc(t('Vuln.Atordoa', { nome: dados.nome }))}</p>` : '';
    return `<li class="${p?.morto ? 'morto' : ''}"><img src="${esc(x.img)}" alt=""><div><strong>${esc(x.nome)}</strong>
        ${p ? `<div class="t20g-parc-caixas">${caixa(id, 'ferido', p.ferido, mexe)}${caixa(id, 'morto', p.morto, mexe)}</div>` : ''}</div>${teste}${atordoa}</li>`;
  }).join('');
  const faltam = mexe ? Object.entries(dados.testes).filter(pendente).length : 0;
  return `<header>${esc(t('Vuln.Titulo', { nome: dados.nome }))}</header><ul>${linhas}</ul>
    ${faltam > 1 ? `<button type="button" class="t20g-parc-todos" data-rolar="*"><i class="fa-solid fa-dice"></i> ${esc(t('Vuln.RolarTodos'))}</button>` : ''}`;
}

function desenhar(mensagem, raiz) {
  const dados = mensagem.getFlag(MODULE_ID, FLAG);
  raiz.dataset.ator = dados.ator;
  raiz.dataset.mensagem = mensagem.id;
  raiz.innerHTML = htmlDoCartao(dados, fromUuidSync(dados.ator));
}

Hooks.on('renderChatMessageHTML', (mensagem, html) => {
  if (!mensagem.getFlag(MODULE_ID, FLAG)) return;
  const raiz = html.querySelector('.t20g-parc-testes');
  if (!raiz) return;
  desenhar(mensagem, raiz);
  raiz.addEventListener('click', (ev) => {
    const botao = ev.target.closest('[data-rolar]');
    if (!botao || botao.disabled) return;
    for (const b of raiz.querySelectorAll('[data-rolar]')) b.disabled = true;
    const ids = botao.dataset.rolar === '*' ? Object.keys(mensagem.getFlag(MODULE_ID, FLAG).testes) : [botao.dataset.rolar];
    rolar(mensagem, ids).catch(registrarErro('rolar pelos parceiros')).finally(() => desenhar(mensagem, raiz));
  });
  // As caixas são o estado de agora: servem para corrigir um engano ou anotar uma cura.
  raiz.addEventListener('change', (ev) => {
    const { caixa: qual, id } = ev.target.dataset;
    if (!qual) return;
    const ator = fromUuidSync(raiz.dataset.ator);
    marcarFerimento(ator, id, { [qual]: ev.target.checked }).catch(registrarErro('marcar o parceiro'));
  });
});

/** As caixas dos cartões que estão na tela acompanham a ficha. */
Hooks.on('updateActor', (ator, mudancas) => {
  if (!foundry.utils.hasProperty(mudancas, `flags.${MODULE_ID}.parceiros`)) return;
  for (const raiz of document.querySelectorAll('.t20g-parc-testes[data-ator]')) {
    const mensagem = raiz.dataset.ator === ator.uuid ? game.messages.get(raiz.dataset.mensagem) : null;
    if (mensagem) desenhar(mensagem, raiz);
  }
});
