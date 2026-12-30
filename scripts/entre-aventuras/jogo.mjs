/**
 * O andamento de uma ação: escolher, confirmar, rolar, decidir, concluir e
 * refazer. Roda no cliente de quem é dono da ficha (o jogador ou o Mestre).
 *
 * Estados de um espaço: rascunho → confirmada → decidir → concluida.
 */
import { eventoComJanela, eventoSemJanela } from '../versao.mjs';
import { Aplicador } from './aplicar.mjs';
import { camposDe, contexto } from './contexto.mjs';
import { atualizarCartao, publicarCartao } from './cartao.mjs';
import { gravarSlot, periodo, regrasGerais, slotDe, slotNovo, trocarSlot } from './estado.mjs';
import { paga } from './mercados.mjs';
import { juntarFeitos } from './regras.mjs';
import { listaDePericias } from './texto.mjs';

/** Uma operação por espaço de cada vez: dois cliques rápidos não rolam o mesmo teste. */
const ocupados = new Set();
const chaveDe = (ator, slot) => `${ator.uuid}|${slot}`;
export const ocupado = (ator, slot) => ocupados.has(chaveDe(ator, slot));

async function comTrava(ator, slot, fazer) {
  const chave = chaveDe(ator, slot);
  if (ocupados.has(chave)) return null;
  ocupados.add(chave);
  try { return await fazer(); } finally { ocupados.delete(chave); }
}

export async function escolherAcao(ator, slot, idDaAcao) {
  if (!periodo() || !['vazio', 'rascunho'].includes(slotDe(ator, slot)?.estado ?? 'vazio')) return;
  await trocarSlot(ator, slot, slotNovo(idDaAcao));
}

export const limparEscolha = (ator, slot) => (slotDe(ator, slot)?.estado === 'rascunho' ? gravarSlot(ator, slot, null) : null);

/** O Mestre ajusta uma escolha já confirmada; o jogador só mexe no rascunho. */
export const podeEditar = (ctx) => ctx.estado === 'rascunho' || (ctx.mestre && ctx.estado === 'confirmada');
/** Alguns campos continuam abertos entre um teste e outro. */
export const podeMudar = (ctx, campo) => podeEditar(ctx) || (!!campo?.durante && ctx.estado === 'confirmada');

export async function mudarOpcao(ator, slot, mudancas) {
  const ctx = contexto(ator, slot);
  if (!ctx) return;
  const campos = camposDe(ctx);
  if (!Object.keys(mudancas).every((k) => podeMudar(ctx, campos.find((c) => c.id === k)))) return;
  await gravarSlot(ator, slot, Object.fromEntries(Object.entries(mudancas).map(([k, v]) => [`op.${k}`, v])));
  if (ctx.estado !== 'rascunho') await atualizarCartao(ator, slot);
}

/** A mesa aprova tudo, ou esta escolha pede o aval do Mestre. */
export const faltaAprovar = (ctx) => (regrasGerais().aprovar || !!ctx.def.aval?.(ctx)) && !slotDe(ctx.ator, ctx.slot)?.aprovada;

/** O que falta do Mestre para a ação andar (ou null). */
export function pendenciaDe(ctx) {
  if (!ctx || ctx.estado !== 'confirmada') return null;
  if (faltaAprovar(ctx)) return 'O Mestre ainda precisa aprovar.';
  return ctx.def.pendente?.(ctx) ?? null;
}

export const testesDe = (ctx) => {
  const extra = Number(ctx.op.bonusMestre) || 0;
  return (ctx.def.testes?.(ctx) ?? []).map((t) => ({
    ...t, chave: trocaDe(ctx, t), bonus: extra ? [...(t.bonus ?? []), { rotulo: 'Mestre', valor: extra }] : t.bonus
  }));
};
/** Alguns poderes deixam usar outra perícia: a troca vale para todos os testes daquela. */
const trocaDe = (ctx, t) => (t.tipo === 'pericia' && !ctx.def.semTroca && ctx.op.trocas?.[t.chave]) || t.chave;

/** Um campo por perícia pedida, com a recomendada na frente. Quem já escolhe entre todas não precisa. */
export function camposDeTroca(ctx) {
  if (ctx.def.semTroca) return [];
  const todas = listaDePericias(ctx.ator);
  const livres = (ctx.def.campos?.(ctx) ?? []).filter((c) => c.tipo === 'select' && todas.every((p) => c.opcoes.some((o) => o.valor === p.valor))).map((c) => ctx.op[c.id]);
  const pedidas = [...new Set((ctx.def.testes?.(ctx) ?? []).filter((t) => t.tipo === 'pericia' && t.chave).map((t) => t.chave))].filter((k) => !livres.includes(k));
  return pedidas.map((k) => ({
    id: `trocas.${k}`, tipo: 'select', valor: ctx.op.trocas?.[k] || k, rotulo: pedidas.length > 1 ? `Teste de ${ctx.pericia(k)}` : 'Perícia do teste',
    dica: 'Outra perícia, só com um poder que permita a troca.',
    grupos: [{ rotulo: 'Recomendada', opcoes: [{ valor: k, rotulo: ctx.pericia(k) }] }, { rotulo: 'Com um poder que permita', opcoes: todas.filter((p) => p.valor !== k) }]
  }));
}
export const faltamTestes = (ctx) => (ctx.def.parou?.(ctx) ? 0 : Math.max(0, testesDe(ctx).length - ctx.res.length));

export function confirmar(ator, slot) {
  return comTrava(ator, slot, async () => {
    const ctx = contexto(ator, slot);
    if (ctx?.estado !== 'rascunho') return;
    const falta = ctx.def.validar?.(ctx);
    if (falta) { ui.notifications.warn(falta); return; }
    const ap = new Aplicador(ator);
    const dados = await ctx.def.iniciar?.(ctx, ap);
    if (dados === false) return;
    // As escolhas entram com os padrões: se a ficha mudar depois, o combinado continua valendo.
    await gravarSlot(ator, slot, { op: ctx.op, dados: dados ?? {}, estado: 'confirmada', aprovada: game.user.isGM, aplicado: ap.feito });
    const novo = contexto(ator, slot);
    if (!testesDe(novo).length && !novo.def.aberta?.(novo) && !novo.def.externo?.(novo) && !novo.def.esperaMestre && !pendenciaDe(novo)) await finalizar(ator, slot);
    await publicarCartao(ator, slot);
  });
}

export async function aprovar(ator, slot) {
  if (!game.user.isGM) return;
  await gravarSlot(ator, slot, { aprovada: true });
  await atualizarCartao(ator, slot);
}

/* ─── Rolagens ───────────────────────────────────────────────────────────── */

/** A rolagem da ficha, sem cartão: a do sistema já soma tudo que é da ficha. */
export async function rolarNaFicha(ator, teste, comJanela) {
  const event = comJanela ? eventoComJanela() : eventoSemJanela();
  if (teste.tipo === 'atributo') return ator.rollAtributo(teste.chave, { event, message: false });
  if (ator.system.pericias?.[teste.chave]) return ator.rollPericia(teste.chave, { event, message: false });
  const valor = Number(ator.system.atributos?.[CONFIG.T20.pericias?.[teste.chave]?.abl]?.value) || 0;
  return new Roll(`1d20 + ${valor}`).evaluate();
}

const natural = (roll) => roll.dice?.find((d) => d.faces === 20)?.total ?? null;

async function rolarUm(ctx, teste, comJanela) {
  const roll = await rolarNaFicha(ctx.ator, teste, comJanela);
  if (!roll) return null;
  await game.dice3d?.showForRoll?.(roll, game.user, true);
  const bonus = (teste.bonus ?? []).filter((b) => b?.valor);
  const r = {
    id: teste.id, rotulo: teste.rotulo, d: natural(roll), base: roll.total, bonus,
    total: roll.total + bonus.reduce((s, b) => s + b.valor, 0), cd: teste.cd ?? null
  };
  if (teste.oposto) {
    const contra = await ctx.rolar(teste.oposto.formula, teste.oposto.rotulo);
    r.cd = contra.total;
    r.contra = teste.oposto.rotulo;
    r.ok = r.total > r.cd;
  } else r.ok = r.cd === null || r.total >= r.cd;
  ctx.teste = teste;
  await ctx.def.aoTestar?.(ctx, r);
  return r;
}

const som = () => { if (!game.dice3d) foundry.audio.AudioHelper.play({ src: CONFIG.sounds.dice, volume: 0.6 }, true); };

/** Rola o próximo teste, ou todos os que faltam. */
export function rolar(ator, slot, { todos = false, comJanela = false } = {}) {
  return comTrava(ator, slot, async () => {
    let ctx = contexto(ator, slot);
    if (ctx?.estado !== 'confirmada' || pendenciaDe(ctx)) return;
    let rolou = false;
    do {
      const testes = testesDe(ctx);
      const teste = testes[ctx.res.length];
      if (!teste || ctx.def.parou?.(ctx)) break;
      // A janela de uso soma poderes, e onde a perícia não troca eles também não valem.
      const r = await rolarUm(ctx, teste, comJanela);
      if (!r) break;
      if (!rolou) som();
      rolou = true;
      await gravarSlot(ator, slot, { res: [...ctx.res, r], dados: ctx.dados });
      ctx = contexto(ator, slot);
    } while (todos && faltamTestes(ctx));
    if (rolou && !faltamTestes(ctx) && !ctx.def.rerrolar?.(ctx)) await avancar(ator, slot);
    if (rolou) await atualizarCartao(ator, slot);
  });
}

/** Troca o último resultado por uma nova rolagem (quem tem poder para isso). */
export function rerrolar(ator, slot) {
  return comTrava(ator, slot, async () => {
    const ctx = contexto(ator, slot);
    const uso = ctx?.estado === 'confirmada' ? ctx.def.rerrolar?.(ctx) : null;
    if (!uso || !ctx.res.length) return;
    const antes = ctx.res.at(-1);
    ctx.res = ctx.res.slice(0, -1);
    const r = await rolarUm(ctx, testesDe(ctx)[ctx.res.length], false);
    if (!r) return;
    som();
    r.antes = antes.total;
    await gravarSlot(ator, slot, { res: [...ctx.res, r], dados: { ...ctx.dados, rerrolou: true } });
    if (!faltamTestes(contexto(ator, slot))) await avancar(ator, slot);
    await atualizarCartao(ator, slot);
  });
}

/** O Mestre corrige um resultado: rolagem feita fora, bônus esquecido. */
export function corrigirTeste(ator, slot, indice, total) {
  return comTrava(ator, slot, async () => {
    const ctx = contexto(ator, slot);
    if (!game.user.isGM || ctx?.estado !== 'confirmada' || !ctx.res[indice]) return;
    const testes = testesDe(ctx);
    const res = foundry.utils.deepClone(ctx.res);
    const r = res[indice];
    r.total = total;
    if (r.virado) { delete r.virado; delete r.nota; }
    r.ok = r.contra ? r.total > r.cd : r.cd === null || r.total >= r.cd;
    ctx.res = res.slice(0, indice);
    ctx.teste = testes[indice];
    await ctx.def.aoTestar?.(ctx, r);
    await gravarSlot(ator, slot, { res, dados: ctx.dados });
    await atualizarCartao(ator, slot);
  });
}

/* ─── O Mestre muda o desfecho ───────────────────────────────────────────── */

/** Grava a mudança e refaz o desfecho. O que não mudou continua na ficha como estava. */
async function recontar(ator, slot, { res, dados = {} }) {
  const s = slotDe(ator, slot);
  // Ação concluída antes de os resultados serem anotados um a um: sai tudo e entra de novo.
  if (!s.dados?.ganhos) await new Aplicador(ator, s.aplicado).desfazer();
  const ganhos = dados.ganhos ?? s.dados?.ganhos ?? [];
  await gravarSlot(ator, slot, { ...(res ? { res } : {}), 'dados.ganhos': ganhos, 'dados.decisao': null, estado: 'confirmada', fim: null, aplicado: juntarFeitos(ganhos.map((g) => g.feito)) });
  await avancar(ator, slot);
}

/** Um teste que falhou passa a valer como sucesso, ou o contrário, mesmo com a ação concluída. */
export function virarTeste(ator, slot, indice) {
  return comTrava(ator, slot, async () => {
    const ctx = contexto(ator, slot);
    if (!game.user.isGM || !ctx?.def.mestreDecide || !['confirmada', 'decidir', 'concluida'].includes(ctx.estado) || !ctx.res[indice]) return;
    const res = foundry.utils.deepClone(ctx.res);
    const r = res[indice];
    r.ok = !r.ok;
    r.virado = !r.virado;
    if (r.virado) r.nota = 'decisão do Mestre'; else delete r.nota;
    if (ctx.estado === 'confirmada') await gravarSlot(ator, slot, { res });
    else await recontar(ator, slot, { res });
    await atualizarCartao(ator, slot);
  });
}

/** Troca um resultado já dado (a 1ª recompensa, por exemplo) pelo que o Mestre escolheu. */
export function trocarGanho(ator, slot, indice, escolha) {
  return comTrava(ator, slot, async () => {
    const ctx = contexto(ator, slot);
    if (!game.user.isGM || ctx?.estado !== 'concluida' || !ctx.dados.ganhos?.[indice]) return;
    await recontar(ator, slot, { dados: { ganhos: await ctx.def.trocarGanho(ctx, indice, escolha) } });
    await atualizarCartao(ator, slot);
  });
}

/* ─── Fim ────────────────────────────────────────────────────────────────── */

export function parar(ator, slot) {
  return comTrava(ator, slot, async () => {
    const ctx = contexto(ator, slot);
    if (ctx?.estado !== 'confirmada' || pendenciaDe(ctx)) return;
    if (faltamTestes(ctx) && !(ctx.def.podeParar && ctx.res.length)) return;
    if (!faltamTestes(ctx) && ctx.def.esperaMestre && !game.user.isGM) return;
    await avancar(ator, slot);
    await atualizarCartao(ator, slot);
  });
}

async function avancar(ator, slot) {
  const ctx = contexto(ator, slot);
  // Sem gente do Mestre não há desfecho: a ação fica pronta, esperando por ele.
  if (ctx.def.esperaMestre && !game.user.isGM) return;
  if (ctx.def.decisao?.(ctx)) await gravarSlot(ator, slot, { estado: 'decidir' });
  else await finalizar(ator, slot);
}

export function decidir(ator, slot, escolhas) {
  return comTrava(ator, slot, async () => {
    const ctx = contexto(ator, slot);
    const d = ctx?.estado === 'decidir' ? ctx.def.decisao(ctx) : null;
    if (!d || escolhas.length !== d.quantas || (d.mestre && !game.user.isGM)) return;
    await gravarSlot(ator, slot, { 'dados.decisao': escolhas });
    await finalizar(ator, slot);
    await atualizarCartao(ator, slot);
  });
}

async function finalizar(ator, slot) {
  const ctx = contexto(ator, slot);
  const ap = new Aplicador(ator, slotDe(ator, slot).aplicado);
  ap.mercado = paga(ctx) && ctx.op.mercado ? await fromUuid(ctx.op.mercado) : null;
  let fim;
  try {
    fim = await ctx.def.concluir(ctx, ap);
  } catch (erro) {
    // O que já entrou na ficha fica anotado, para o Refazer limpar.
    await gravarSlot(ator, slot, { aplicado: ap.feito });
    ui.notifications.error(`Entre aventuras: ${ctx.def.nome} parou no meio. O Mestre pode refazer a ação.`);
    throw erro;
  }
  await gravarSlot(ator, slot, { estado: 'concluida', fim: { ...fim, linhas: [...(fim.linhas ?? []), ...ap.notas].filter(Boolean) }, aplicado: ap.feito, dados: ctx.dados });
}

/** Abre a janela do outro módulo e conclui quando ela for até o fim. */
export function fazerFora(ator, slot) {
  return comTrava(ator, slot, async () => {
    const ctx = contexto(ator, slot);
    const externo = ctx?.estado === 'confirmada' && !pendenciaDe(ctx) ? ctx.def.externo?.(ctx) : null;
    if (!externo || !(await externo.fazer())) return;
    await finalizar(ator, slot);
    await atualizarCartao(ator, slot);
  });
}

/** O Mestre desfaz tudo que a ação pôs na ficha e devolve a escolha para o jogador. */
export function refazer(ator, slot) {
  return comTrava(ator, slot, async () => {
    const s = slotDe(ator, slot);
    if (!s || !game.user.isGM) return;
    await new Aplicador(ator, s.aplicado).desfazer();
    const { bonusMestre, ...op } = s.op ?? {};
    await trocarSlot(ator, slot, { ...slotNovo(s.acao), op, msg: s.msg });
    await atualizarCartao(ator, slot);
  });
}
