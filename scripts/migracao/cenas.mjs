/**
 * Áreas de magia esquecidas nas cenas. O Foundry 14 transforma cada molde do 13
 * numa região que fica sempre à vista, e o Mestre teria de achar uma por uma na
 * camada de regiões. Aqui elas aparecem por cena e só saem quando ele manda.
 */

import { ehV14 } from '../versao.mjs';

/** O nome que a conversão do Foundry dá, com o autor entre colchetes: "Circle Template [Fulano]". */
const CONVERTIDA = /^(Circle|Cone|Rectangle|Line) Template( \[.*\])?$/;
const FORMAS = { circle: 'Circulo', cone: 'Cone', rect: 'Quadrado', rectangle: 'Quadrado', ray: 'Linha', line: 'Linha' };

export const tipoDasAreas = () => (ehV14() ? 'Region' : 'MeasuredTemplate');

/** Região com comportamento já virou outra coisa na mão do Mestre: fica de fora. */
export function areasDaCena(cena) {
  if (!ehV14()) return [...cena.templates];
  return cena.regions.filter((r) => CONVERTIDA.test(r.name) && !r.behaviors.size);
}

/** Quantas áreas de cada forma, na ordem em que aparecem: `[['Circulo', 2], ['Cone', 1]]`. */
export function contarFormas(areas) {
  const total = new Map();
  for (const area of areas) {
    const forma = FORMAS[area.t ?? area.shapes?.[0]?.type] ?? 'Circulo';
    total.set(forma, (total.get(forma) ?? 0) + 1);
  }
  return [...total];
}

/** As cenas que ainda têm áreas, com o que há em cada uma. */
export function cenasComAreas() {
  return game.scenes.contents
    .map((cena) => ({ cena, areas: areasDaCena(cena) }))
    .filter(({ areas }) => areas.length);
}

export async function apagarAreas(cenas) {
  for (const cena of cenas) {
    const ids = areasDaCena(cena).map((a) => a.id);
    if (ids.length) await cena.deleteEmbeddedDocuments(tipoDasAreas(), ids);
  }
}
