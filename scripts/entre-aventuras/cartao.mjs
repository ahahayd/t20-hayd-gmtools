/**
 * Um cartão por ação, do começo ao fim: nasce quando a escolha é confirmada,
 * mostra um botão por vez e termina com o resultado. Nada de mensagem nova a
 * cada rolagem.
 */
import { contexto } from './contexto.mjs';
import { extrasDe, gravarSlot, participantes, periodo, slotDe, slotsDe } from './estado.mjs';
import { MODULE_ID } from './regras.mjs';
import { esc, sinal } from './texto.mjs';
import { faltamTestes, pendenciaDe, testesDe } from './jogo.mjs';

export const MARCA_CARTAO = 'entreAventurasCartao';
let socket = null;

export function registrarSocketDoCartao(s) {
  socket = s;
  // O Mestre refaz o texto a partir da ficha; do jogador só vem qual cartão é.
  s.register('entreAventurasCartao', async (uuid, slot) => {
    const ator = await fromUuid(uuid);
    if (ator) await atualizarCartao(ator, slot);
  });
}

/** O botão que o cartão mostra agora: um só, ou nenhum. */
function botaoDe(ctx) {
  if (ctx.estado !== 'confirmada' || pendenciaDe(ctx)) return null;
  const externo = ctx.def.externo?.(ctx);
  if (externo) return ['externo', externo.icone, externo.rotulo];
  const fora = ctx.def.aberta?.(ctx) ? ctx.def.atalhos?.(ctx)?.[0] : null;
  if (fora) return ['atalho', fora.icone, fora.rotulo];
  const faltam = faltamTestes(ctx);
  if (!faltam) return null;
  if (ctx.def.deUmaVez === true && faltam > 1) return ['todos', 'fa-solid fa-dice-d20', `Rolar ${faltam} testes`];
  return ['rolar', 'fa-solid fa-dice-d20', `Rolar: ${testesDe(ctx)[ctx.res.length].rotulo}`];
}

export function htmlDoTeste(r) {
  const conta = [r.d !== null ? `d20: ${r.d}` : '', ...(r.bonus ?? []).map((b) => `${b.rotulo} ${sinal(b.valor)}`), r.contra ? `${r.contra}: ${r.cd}` : r.cd !== null ? `CD ${r.cd}` : '', r.antes !== undefined ? `antes, ${r.antes}` : ''].filter(Boolean).join(', ');
  const tom = r.cd === null ? '' : r.ok ? 'ok' : 'falha';
  return `<li class="${tom}" data-tooltip="${esc(conta)}"><i class="fa-solid ${tom === 'falha' ? 'fa-xmark' : 'fa-check'}" aria-hidden="true"></i><span>${esc(r.rotulo)}</span>${r.nota ? `<em>${esc(r.nota)}</em>` : ''}<b>${r.total}</b></li>`;
}

function htmlDoCartao(ator, slot) {
  const ctx = contexto(ator, slot);
  if (!ctx) return '';
  const { def, fim } = ctx;
  const pendencia = pendenciaDe(ctx) ?? (ctx.estado === 'decidir' ? def.decisao?.(ctx)?.titulo : null);
  const botao = botaoDe(ctx);
  return `<div class="t20g-ea-cartao ${fim ? `t20g-ea-${fim.tom}` : ''}">
      <header><i class="${esc(def.icone)}" aria-hidden="true"></i><div><strong>${esc(def.nome)}</strong>
        ${fim ? '' : `<small>${ctx.estado === 'rascunho' ? 'O Mestre reabriu a escolha.' : esc(def.escolha?.(ctx) ?? def.resumo)}</small>`}</div></header>
      ${ctx.res.length ? `<ul class="t20g-ea-testes">${ctx.res.map(htmlDoTeste).join('')}</ul>` : ''}
      ${fim ? `<div class="t20g-ea-fim"><strong>${esc(fim.titulo)}</strong>${fim.linhas.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : ''}
      ${pendencia ? `<p class="t20g-ea-espera"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i> ${esc(pendencia)}</p>` : ''}
      ${botao ? `<button type="button" class="t20g-ea-botao" data-ea-acao="${botao[0]}"><i class="${esc(botao[1])}" aria-hidden="true"></i> ${esc(botao[2])}</button>` : ''}
    </div>`;
}

export async function publicarCartao(ator, slot) {
  const s = slotDe(ator, slot);
  if (s?.msg && game.messages.get(s.msg)) return atualizarCartao(ator, slot);
  const msg = await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: ator }), content: htmlDoCartao(ator, slot),
    flags: { [MODULE_ID]: { [MARCA_CARTAO]: { ator: ator.uuid, slot, periodo: periodo()?.id } } }
  });
  await gravarSlot(ator, slot, { msg: msg.id });
  return msg;
}

export async function atualizarCartao(ator, slot) {
  const msg = game.messages.get(slotDe(ator, slot)?.msg);
  if (!msg) return;
  if (!msg.canUserModify(game.user, 'update')) {
    // Cartão criado pelo Mestre no lugar do jogador: quem corrige é o Mestre.
    if (socket && game.users.activeGM) await socket.executeAsGM('entreAventurasCartao', ator.uuid, slot);
    return;
  }
  const content = htmlDoCartao(ator, slot);
  if (content && content !== msg.content) await msg.update({ content });
}

/** Botões só para quem é dono, e só enquanto o período do cartão está aberto. */
export function ligarCartao(msg, html, agir) {
  const marca = msg.flags?.[MODULE_ID]?.[MARCA_CARTAO];
  if (!marca) return;
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  const ator = fromUuidSync(marca.ator);
  for (const botao of raiz?.querySelectorAll('[data-ea-acao]') ?? []) {
    const vale = marca.convite ? true : ator?.isOwner && periodo()?.id === marca.periodo;
    if (!vale) { botao.remove(); continue; }
    botao.addEventListener('click', (ev) => { ev.preventDefault(); botao.disabled = true; Promise.resolve(agir(botao.dataset.eaAcao, ator, marca.slot, ev)).finally(() => { botao.disabled = false; }); });
  }
}

/** O convite do Mestre: um cartão que abre a janela. */
export function publicarConvite(p, descricao) {
  return ChatMessage.create({
    content: `<div class="t20g-ea-cartao"><header><i class="fa-solid fa-campground" aria-hidden="true"></i><div><strong>${esc(p.nome)}</strong><small>${esc(descricao)}</small></div></header>
      <button type="button" class="t20g-ea-botao" data-ea-acao="abrir"><i class="fa-solid fa-hand-pointer" aria-hidden="true"></i> Escolher minha ação</button></div>`,
    flags: { [MODULE_ID]: { [MARCA_CARTAO]: { convite: true, periodo: p.id } } }
  });
}

/** As ações do período. Os extras ficam de fora: ninguém é obrigado a fazer. */
export const espacos = (p = periodo()) => participantes(p).flatMap((ator) => slotsDe(p).map((slot) => ({ ator, slot, ctx: contexto(ator, slot) })));
/** As ações e os extras já começados, para o quadro, o diário e o encerramento. */
export const espacosComExtras = (p = periodo()) => participantes(p).flatMap((ator) => [...slotsDe(p), ...extrasDe(ator, p)].map((slot) => ({ ator, slot, ctx: contexto(ator, slot) })));
