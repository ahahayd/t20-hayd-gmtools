/**
 * Regras de morte e ferimentos. Lógica pura.
 *
 * - Padrão (LB p. 236): morre em −10 PV ou em PV negativos iguais à metade
 *   dos PV totais, o que for mais baixo.
 * - Lesões (HdA p. 304): cada vez que os PV chegam a 0 ou menos, −2
 *   cumulativo em perícias; uma lesão sai por noite de sono (duas com
 *   cuidados prolongados).
 * - Ferimento permanente (HdA p. 301): no lugar da lesão, −1 permanente num
 *   atributo sorteado no d6 (1 For, 2 Des, 3 Con, 4 Int, 5 Sab, 6 Car).
 * - Morte Alternativa (HdA p. 300): sem PV negativos; com 0 PV, inconsciente e
 *   moribundo, com teste de Constituição no início do turno e ao sofrer dano.
 * - Desafiando a Morte (HdA p. 297): quem chega ao limite fica fora de jogo até
 *   a próxima cena; quem desafia ganha +2 no limite de PM e 2d6 PM temporários
 *   por patamar, mas morre de verdade.
 */

export const ATRIBUTOS_D6 = ['for', 'des', 'con', 'int', 'sab', 'car'];
export const ID_EFEITO_LESOES = 't20gLesoes000000';
export const ID_EFEITO_MORIBUNDO = 't20gMoribundo000';
export const ID_EFEITO_DESAFIANDO = 't20gDesafiando00';
export const ID_EFEITO_FORA = 't20gForaDeJogo00';
export const FLAG_MORIBUNDO = 'moribundo';

/** PV em que o personagem morre pela regra padrão. */
export function limiteDeMorte(pvMax) {
  return Math.min(-10, -Math.floor((Number(pvMax) || 0) / 2));
}

/** Patamar pelo nível: iniciante 1, veterano 2, campeão 3, lenda 4. */
export function patamar(nivel) {
  const n = Number(nivel) || 1;
  if (n >= 17) return 4;
  if (n >= 11) return 3;
  if (n >= 5) return 2;
  return 1;
}

/**
 * CD do teste de morte: 10, +2 por vez além da primeira que ficou moribundo
 * na cena, +2 por teste já feito na cena.
 */
export function cdDeMorte({ vezes = 1, testes = 0 }) {
  return 10 + 2 * Math.max(0, vezes - 1) + 2 * Math.max(0, testes);
}

/** Tabela 4-5. */
export function resultadoDoTesteDeMorte(total, cd) {
  const margem = total - cd;
  if (margem <= -10) return 'morre';
  if (margem <= -5) return 'lesao';
  if (margem < 0) return 'continua';
  if (margem >= 5) return 'acorda';
  return 'acordaHoras';
}

export function atributoDoD6(valor) {
  return ATRIBUTOS_D6[Math.min(6, Math.max(1, Number(valor) || 1)) - 1];
}

/** O PV desceu de positivo para 0 ou menos nesta mudança? */
export function caiuA0({ antes, depois }) {
  return Number(antes) > 0 && Number(depois) <= 0;
}

/**
 * Lesões viram uma condição ("lesao") com uma penalidade em todas as perícias.
 * A penalidade gravada no efeito é a referência: cada lesão soma −2 ao valor
 * que estiver lá, e o descanso tira 2 por lesão recuperada. Assim, quem editar
 * o valor à mão (Mestre ou jogador) não perde a edição.
 */
export const STATUS_LESAO = 'lesao';
export const CHAVE_LESAO = 'system.pericias.*.bonus';
export const PENALIDADE_POR_LESAO = 2;
/** Lesão é um efeito temporário: 999 rodadas (some com o descanso, não com o tempo). */
export const DURACAO_LESAO = { rounds: 999 };

/** Penalidade atual gravada num efeito de lesões (0 se não houver). */
export function penalidadeDasLesoes(efeito) {
  const mudanca = (efeito?.system?.changes ?? efeito?.changes ?? []).find((c) => c.key === CHAVE_LESAO);
  const valor = Number(mudanca?.value);
  return Number.isFinite(valor) ? Math.min(0, valor) : 0;
}

/** Nova penalidade depois de `lesoes` lesões a mais (negativo: recuperadas). Nunca passa de 0. */
export function novaPenalidade(atual, lesoes) {
  return Math.min(0, (Number(atual) || 0) - PENALIDADE_POR_LESAO * lesoes);
}

/** Mudança do efeito de lesões com a penalidade dada. */
export function mudancaDasLesoes(penalidade) {
  return { key: CHAVE_LESAO, mode: 2, value: String(penalidade), priority: 20 };
}

/** Ferimento permanente: −1 no atributo, até ser curado (Desejo, Intervenção Divina). */
export function dadosDoFerimentoPermanente({ nome, atributo, img = 'icons/svg/bones.svg' }) {
  return {
    name: nome,
    img,
    changes: [{ key: `system.atributos.${atributo}.value`, mode: 2, value: '-1', priority: 20 }],
    flags: { 't20-hayd-gmtools': { ferimentoPermanente: atributo } }
  };
}

/** Lesões que saem com uma noite de sono: só em condição normal ou melhor. */
export function lesoesRecuperadas({ qualidade, cuidadosProlongados }) {
  if (!(Number(qualidade) >= 1)) return 0;
  return cuidadosProlongados ? 2 : 1;
}
