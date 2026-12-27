/**
 * Condições do sistema, lidas do mesmo jeito nas duas versões.
 *
 * O Tormenta20 1.5 guarda mudanças e condições encadeadas em `changes` e `flags.tormenta20`; o 1.6
 * monta `CONFIG.statusEffects` a partir de um compêndio e deixa os dados em `_source.system`.
 */

const MODOS = { custom: 0, multiply: 1, add: 2, downgrade: 3, upgrade: 4, override: 5 };

const definicao = (id) => (CONFIG.statusEffects ?? []).find((s) => s.id === id) ?? null;

const mudancas = (c) => (c?._source?.system?.changes ?? c?.system?.changes ?? c?.changes ?? [])
  .map(({ key, value, mode, type, priority }) => ({
    key, value: String(value), mode: Number(mode ?? MODOS[type] ?? 0), priority: priority ?? null
  }));

const encadeadas = (c) => [...(c?._source?.system?.status?.childEffect ?? c?.flags?.tormenta20?.childEffect ?? [])];

/**
 * A condição e as que vêm com ela: Fatigado é Fraco e Vulnerável, Exausto é Debilitado, Lento e Vulnerável.
 * `changes` sai no formato do v13 (`mode` numérico); quem grava passa por `paraOSistema`/`efeitoV14`.
 * @returns {{ id: string, nome: string, statuses: string[], changes: object[] } | null}
 */
export function condicaoCompleta(id) {
  const raiz = definicao(id);
  if (!raiz) return null;
  const statuses = [];
  const changes = [];
  const juntar = (qual) => {
    const c = definicao(qual);
    if (!c || statuses.includes(qual)) return;
    statuses.push(qual);
    changes.push(...mudancas(c));
    for (const filha of encadeadas(c)) juntar(filha);
  };
  juntar(id);
  return { id, nome: raiz.name ?? id, statuses, changes };
}

/**
 * Tormenta20 1.5: ao usar um item ou poder com a mudança `condicao`, a janela de uso faz
 * `new ActiveEffect(game.tormenta20.conditions[id])`, e o Foundry apaga o `id` do próprio objeto, que é
 * o mesmo de `CONFIG.statusEffects`: a condição some da paleta do token e `toggleStatusEffect` falha até
 * recarregar. Aqui quem lê a lista recebe sempre uma cópia. (O 1.6 não tem mais essa lista.)
 */
export function protegerCondicoes(api = globalThis.game?.tormenta20) {
  const originais = api?.conditions;
  if (!originais || api._haydCondicoes) return;
  const copias = {};
  for (const [id, condicao] of Object.entries(originais)) {
    Object.defineProperty(copias, id, { enumerable: true, get: () => foundry.utils.deepClone(condicao) });
  }
  api.conditions = copias;
  api._haydCondicoes = true;
}
