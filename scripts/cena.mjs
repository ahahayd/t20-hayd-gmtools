/**
 * Configurações de cena do Tormenta 20 (aba própria na configuração da
 * cena). Lógica pura.
 *
 * - Terrenos: os do Explorador do caçador (LB p. 51). Ficam gravados para
 *   automações futuras (o bônus do Explorador, por exemplo).
 * - Área de Tormenta (LB p. 319): habilidades com custo em PM custam +2 PM e a
 *   recuperação por descanso cai à metade. Lefeu e lefou são imunes.
 */

export const TERRENOS = [
  'aquatico', 'artico', 'colina', 'deserto', 'floresta', 'montanha', 'pantano', 'planicie', 'subterraneo', 'urbano'
];
export const FLAG_TERRENOS = 'terrenos';
export const FLAG_TORMENTA = 'areaTormenta';
export const ID_EFEITO_TORMENTA = 't20gAreaTormenta';
export const CUSTO_TORMENTA = 2;

/** Terrenos marcados na cena, na ordem da lista. */
export function terrenosMarcados(flag) {
  return TERRENOS.filter((terreno) => !!flag?.[terreno]);
}

/** Lefeu e lefou ignoram a Área de Tormenta. */
export function imuneATormenta({ nomesDeRaca = [], tipoCriatura = '' }) {
  return nomesDeRaca.some((nome) => /\blef(ou|eu)\b/i.test(String(nome)))
    || /\blef(ou|eu)\b/i.test(String(tipoCriatura));
}

/** Só habilidades com custo em PM pagam o acréscimo. */
export function pagaTormenta(custoBase) {
  return Number(custoBase) > 0;
}

/** Dados do efeito de uso em memória: sem mudanças, só o custo na janela. */
export function dadosDoEfeitoDeTormenta({ nome, origem }) {
  return {
    _id: ID_EFEITO_TORMENTA,
    name: nome,
    img: 'icons/svg/lightning.svg',
    origin: origem,
    disabled: false,
    changes: [],
    flags: { tormenta20: { onuse: true, custo: String(CUSTO_TORMENTA) } }
  };
}
