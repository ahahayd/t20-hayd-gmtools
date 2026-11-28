/**
 * Limite de PM por uso (LB p. 224): numa única habilidade ou magia você não
 * gasta mais PM que o seu nível. Lógica pura.
 *
 * Bônus configuráveis por ficha (campo e efeitos ativos), por categoria:
 * geral (tudo), magias, arcanas, divinas e poderes. Alguns vêm sozinhos:
 * - Magia Ilimitada (LB p. 131): + atributo-chave nas magias;
 * - Orbe Cristalino e Cajado Arcano equipados (LB p. 160): +1 nas arcanas;
 * - melhoria Canalizador em esotérico equipado (LB p. 165): +1 nas magias.
 */

export const FLAG_LIMITE = 'limitePm';
export const CATEGORIAS_LIMITE = ['geral', 'magias', 'arcanas', 'divinas', 'poderes'];

function numero(valor) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

/** Categorias de bônus que valem para o item usado. */
export function categoriasDoItem({ tipoItem, tipoMagia }) {
  const lista = ['geral'];
  if (tipoItem === 'magia') {
    lista.push('magias');
    if (tipoMagia === 'arc' || tipoMagia === 'uni') lista.push('arcanas');
    if (tipoMagia === 'div' || tipoMagia === 'uni') lista.push('divinas');
  } else if (tipoItem === 'poder') {
    lista.push('poderes');
  }
  return lista;
}

function equipado(item) {
  const valor = item?.system?.equipado;
  return valor === true || Number(valor) > 0;
}

/** Bônus automáticos que vêm de poderes e itens da ficha, por categoria. */
export function bonusAutomaticos({ itens = [], atributoChave = 0 }) {
  const bonus = { geral: 0, magias: 0, arcanas: 0, divinas: 0, poderes: 0 };
  for (const item of itens) {
    const nome = String(item?.name ?? '').trim();
    if (item?.type === 'poder' && /^magia ilimitada\b/i.test(nome)) bonus.magias += numero(atributoChave);
    if (item?.type !== 'equipamento' || !equipado(item)) continue;
    if (/^(orbe cristalino|cajado arcano)\b/i.test(nome)) bonus.arcanas += 1;
    const melhorias = Object.entries(item.system?.upgrades ?? {})
      .filter(([chave]) => chave.startsWith('melhoria')).map(([, valor]) => valor);
    if (melhorias.includes('channeler')) bonus.magias += 1;
  }
  return bonus;
}

/**
 * Limite para este uso: nível + bônus das categorias que valem.
 * `configurado` são os bônus da ficha (campo + efeitos), `automatico` os de
 * `bonusAutomaticos`.
 */
export function limiteDePM({ nivel, categorias, configurado = {}, automatico = {} }) {
  let limite = numero(nivel);
  for (const categoria of categorias) limite += numero(configurado[categoria]) + numero(automatico[categoria]);
  return Math.max(0, limite);
}
