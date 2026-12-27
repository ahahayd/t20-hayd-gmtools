// Quando dois itens podem virar uma pilha só.

/** Muda de dono para dono sem fazer da peça outra peça. */
const VOLATEIS = new Set(["qtd", "equipado", "equipado2", "carregado"]);

const vazio = (v) => v === undefined || v === null || v === "" || v === false
  || (typeof v === "object" && !Object.keys(v).length);

/** Cópia sem campos vazios e com as chaves em ordem, para comparar por texto. */
function enxuto(v) {
  if (v instanceof Set) v = [...v];
  if (Array.isArray(v)) return v.map(enxuto);
  if (!v || typeof v !== "object") return v;
  const saida = {};
  for (const k of Object.keys(v).sort()) {
    const x = enxuto(v[k]);
    if (!vazio(x)) saida[k] = x;
  }
  return saida;
}

function essencia(d) {
  const system = Object.fromEntries(Object.entries(d.system ?? {}).filter(([k]) => !VOLATEIS.has(k)));
  const efeitos = (d.effects ?? []).map(e => ({
    name: e.name, disabled: e.disabled, transfer: e.transfer, changes: e.changes,
    system: e.system, statuses: e.statuses, t20: e.flags?.tormenta20
  }));
  return JSON.stringify(enxuto({
    type: d.type, name: d.name, system, efeitos,
    itens: d.flags?.["t20-hayd-itens"], aprimoramentos: d.flags?.["t20-hayd-loja"]?.aprimoramentos
  }));
}

/**
 * Duas peças são a mesma? Compara os dados crus (`toObject()`), sem a
 * quantidade e o equipar. O nome não basta: uma arma encantada pelo T20 Hayd
 * Itens continua com o nome da comum, e juntar as duas apagaria os encantos.
 */
export function mesmoItem(a, b) {
  return a.type === b.type && a.name === b.name && essencia(a) === essencia(b);
}

/**
 * Selos do T20 Hayd Itens para o item: avariado ou destruído, material,
 * melhorias e encantos. Distinguem a espada encantada da comum de mesmo nome.
 * Aceita o item ou os dados crus dele; sem o módulo, nada.
 */
export function selosDoItem(item) {
  const mod = game.modules.get("t20-hayd-itens");
  const b = mod?.active ? mod.api?.badges : null;
  if (!b || !item?.flags?.["t20-hayd-itens"]) return "";
  return b.chipCondicaoHtml(item) + b.chipsHtml(b.resumoDoItem(item));
}
