/**
 * Onde o tempo entre aventuras fica guardado.
 *
 * - O período aberto e as regras da mesa: configurações do mundo (só o Mestre grava).
 * - A escolha de cada um: flag na própria ficha, que o dono grava sem precisar
 *   do Mestre conectado. O Mestre vê tudo porque é dono de todas.
 */
import { apagarChave } from '../versao.mjs';
import { acaoPorId, todasAsAcoes } from './registro-acoes.mjs';
import { DURACOES, MODULE_ID } from './regras.mjs';

export const PERIODO = 'entreAventurasPeriodo';
export const REGRAS = 'entreAventurasRegras';
export const FLAG = 'entreAventuras';
export const CAMINHO = `flags.${MODULE_ID}.${FLAG}`;

/** Regras gerais. As de cada ação são declaradas por ela mesma, em `ajustes`. */
export const GERAIS = [
  { id: 'aprovar', tipo: 'caixa', padrao: false, rotulo: 'O Mestre aprova cada escolha antes das rolagens' },
  { id: 'verOutros', tipo: 'caixa', padrao: true, rotulo: 'Os jogadores veem o que os outros escolheram' },
  { id: 'diario', tipo: 'caixa', padrao: true, rotulo: 'Escrever os resultados no diário "Entre aventuras"' },
  { id: 'mercado', tipo: 'caixa', padrao: true, rotulo: 'O dinheiro ganho sai do caixa da cidade', dica: 'O caixa é o de um Mercado do T20 Hayd Loja. Quando ele acaba, acaba o ganho.' },
  { id: 'custoDeVida', tipo: 'caixa', padrao: false, rotulo: 'Cobrar o custo de vida ao encerrar', dica: 'Variante do Livro Básico, p. 277: de T$ 10 a T$ 200 por mês, conforme o padrão escolhido.' }
];

/* ─── Mundo ──────────────────────────────────────────────────────────────── */

export const periodo = () => { const p = game.settings.get(MODULE_ID, PERIODO); return p?.aberto ? p : null; };
export const regrasCruas = () => game.settings.get(MODULE_ID, REGRAS) ?? {};

export function regrasGerais() {
  const salvas = regrasCruas().geral ?? {};
  return Object.fromEntries(GERAIS.map((g) => [g.id, salvas[g.id] ?? g.padrao]));
}

/** Os ajustes de uma ação: o que a mesa salvou por cima do padrão do livro. */
export function ajustesDe(def) {
  const salvos = regrasCruas().acoes?.[def.id]?.ajustes ?? {};
  return Object.fromEntries((def.ajustes ?? []).map((a) => [a.id, salvos[a.id] ?? foundry.utils.deepClone(a.padrao)]));
}

/** Extra: feito além da ação, uma vez por período. Cada um tem o próprio espaço na ficha, 'x-<id>'. */
export const ehExtra = (def) => !!def?.extra;
export const espacoDoExtra = (id) => `x-${id}`;
export const ehEspacoExtra = (slot) => String(slot).startsWith('x-');

/** Só faz sentido em certa campanha: nasce desligada, e o Mestre liga. */
export const deCampanha = (def) => (typeof def?.campanha === 'function' ? !!def.campanha() : !!def?.campanha);

const lista = (v) => [v ?? []].flat();
/** A ação que entrou no lugar desta, se houver (ela mesma, quando é a substituta). */
export const substitutaDe = (def) => (def.substitui ? def : todasAsAcoes().find((d) => lista(d.substitui).includes(def.id)) ?? null);
/** Duas versões da mesma ação nunca valem juntas: a mesa usa a nova, ou volta para a do livro. */
export const usaOriginal = (nova) => !!regrasCruas().acoes?.[nova.id]?.original;
export const versaoEmUso = (def) => { const nova = substitutaDe(def); return !nova || (def === nova) !== usaOriginal(nova); };
/** As duas versões dividem o mesmo interruptor. */
export const chaveDaLiga = (def) => lista(def.substitui)[0] ?? def.id;
export function acaoLigada(def) {
  if (!def || !versaoEmUso(def)) return false;
  if (def.acompanha) return acaoLigada(acaoPorId(def.acompanha));
  return regrasCruas().acoes?.[chaveDaLiga(def)]?.ligada ?? !deCampanha(def);
}

export async function salvarRegra(caminho, valor) {
  const regras = foundry.utils.deepClone(regrasCruas());
  foundry.utils.setProperty(regras, caminho, valor);
  await game.settings.set(MODULE_ID, REGRAS, regras);
}

export async function restaurarRegras(idDaAcao = null) {
  const regras = foundry.utils.deepClone(regrasCruas());
  if (idDaAcao) delete regras.acoes?.[idDaAcao]; else { delete regras.geral; delete regras.acoes; }
  await game.settings.set(MODULE_ID, REGRAS, regras);
}

export async function apagarCriada(id) {
  const regras = foundry.utils.deepClone(regrasCruas());
  delete regras.criadas?.[id];
  delete regras.acoes?.[id];
  await game.settings.set(MODULE_ID, REGRAS, regras);
}

/* ─── Participantes ──────────────────────────────────────────────────────── */

export const participantes = (p = periodo()) => (p?.participantes ?? []).map((u) => fromUuidSync(u)).filter((a) => a?.system);
export const slotsDe = (p = periodo()) => Array.from({ length: Math.max(1, p?.acoes ?? 1) }, (_, i) => `a${i}`);

/* ─── Ficha ──────────────────────────────────────────────────────────────── */

const flagDe = (ator) => ator?.flags?.[MODULE_ID]?.[FLAG] ?? {};
export const historicoDe = (ator) => flagDe(ator).historico ?? [];
export const memoriaDe = (ator, chave) => flagDe(ator).memoria?.[chave];
export const marcasDe = (ator) => flagDe(ator).marcas ?? {};

/** A ação de um espaço, só se for do período aberto agora. */
export function slotDe(ator, slot, p = periodo()) {
  const f = flagDe(ator);
  return p && f.periodo === p.id ? f.acoes?.[slot] ?? null : null;
}

/** Os extras que este personagem já começou no período. */
export function extrasDe(ator, p = periodo()) {
  const f = flagDe(ator);
  return p && f.periodo === p.id ? Object.keys(f.acoes ?? {}).filter((s) => ehEspacoExtra(s) && f.acoes[s]) : [];
}

export const estadoDo = (ator, slot, p) => slotDe(ator, slot, p)?.estado ?? 'vazio';

/** Grava campos de um espaço. `null` no slot inteiro apaga. */
export async function gravarSlot(ator, slot, dados, extra = {}) {
  const p = periodo();
  if (!p) return;
  const f = flagDe(ator);
  const base = `${CAMINHO}.acoes`;
  const upd = { ...extra };
  if (f.periodo !== p.id) {
    // Sobras de um período que não é este (mundo restaurado, ficha importada) não entram.
    upd[`${CAMINHO}.periodo`] = p.id;
    for (const s of Object.keys(f.acoes ?? {})) if (s !== slot || dados === null) Object.assign(upd, apagarChave(`${base}.${s}`));
  }
  if (dados === null) Object.assign(upd, apagarChave(`${base}.${slot}`));
  else for (const [k, v] of Object.entries(dados)) upd[`${base}.${slot}.${k}`] = v;
  await ator.update(upd);
}

/** Troca o espaço inteiro, sem mesclar com o que havia antes. */
export async function trocarSlot(ator, slot, novo) {
  if (slotDe(ator, slot)) await gravarSlot(ator, slot, null);
  await gravarSlot(ator, slot, novo);
}

export const slotNovo = (acao) => ({ acao, estado: 'rascunho', op: {}, res: [], dados: {}, fim: null, aplicado: {}, msg: '', aprovada: false });

export const mesesDo = (p) => (DURACOES[p?.duracao] ?? DURACOES.mes).meses;
export const diasDo = (p) => (DURACOES[p?.duracao] ?? DURACOES.mes).dias;
