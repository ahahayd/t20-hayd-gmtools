/**
 * Fortificação (LB p. 229): chance de ignorar o dano extra de acertos
 * críticos e ataques furtivos. Lógica pura.
 *
 * Fontes conhecidas: encanto Fortificado (LB p. 345: escudo 25%, armadura
 * 50%), Elmo Leve 25% e Elmo Pesado 50% (HdA p. 234), magias e habilidades
 * de criaturas (efeitos ativos ou o campo manual). Fontes diferentes não
 * somam: vale a maior.
 */

export const FLAG_FORTIFICACAO = 'fortificacao';
export const FLAG_RESULTADO = 'fortificacaoCritico';
const ENCANTO = 'ortification'; // chave do sistema (com o erro de digitação dele)

function encantos(item) {
  const upgrades = item?.system?.upgrades ?? {};
  return Object.entries(upgrades).filter(([chave]) => chave.startsWith('encanto')).map(([, valor]) => valor);
}

function equipado(item) {
  const valor = item?.system?.equipado;
  return valor === true || Number(valor) > 0;
}

/** Fortificação que um item equipado fornece. */
export function fortificacaoDoItem(item) {
  if (!equipado(item) || item.type !== 'equipamento') return 0;
  const tipo = item.system?.tipo;
  if (encantos(item).includes(ENCANTO)) {
    if (tipo === 'escudo') return 25;
    if (tipo === 'leve' || tipo === 'pesada') return 50;
  }
  const nome = String(item.name ?? '').trim();
  if (/^elmo pesado\b/i.test(nome)) return 50;
  if (/^elmo leve\b/i.test(nome)) return 25;
  return 0;
}

/** A maior entre o campo manual/efeitos e os itens equipados, de 0 a 100. */
export function fortificacaoTotal({ manual = 0, itens = [] }) {
  const dosItens = itens.reduce((maior, item) => Math.max(maior, fortificacaoDoItem(item)), 0);
  return Math.min(100, Math.max(0, Number(manual) || 0, dosItens));
}

/** Sucesso quando o d100 fica na chance: 25% ignora com 1 a 25. */
export function ignoraCritico(d100, chance) {
  return chance > 0 && d100 <= chance;
}

/** O d20 do ataque chegou à margem de ameaça? */
export function ehCritico(dado) {
  if (!dado || dado.faces !== 20) return false;
  const margem = Number(dado.options?.critical) || 20;
  const resultado = dado.results?.find((r) => r.active !== false)?.result ?? dado.total;
  return resultado >= margem;
}
