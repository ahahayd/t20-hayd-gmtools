/**
 * Qual rolagem de uma mensagem é um ataque de verdade.
 *
 * O Tormenta20 marca TODA rolagem de d20 com `options.type = "attack"`,
 * inclusive testes de perícia e de atributo. O que separa um ataque é o
 * cartão: só cartões de item (arma, poder, magia...) gravam
 * `flags.tormenta20.itemData`; os testes de perícia e atributo, não.
 */
export function rolagemDeAtaque(message) {
  if (!message?.flags?.tormenta20?.itemData) return null;
  return (message.rolls ?? []).find((r) => r?.options?.type === 'attack' && r?.dice?.[0]?.faces === 20) ?? null;
}

/**
 * Margem de crítico do ataque. A rolagem refeita (rerrolagem, resultado
 * inserido à mão) perde `dice[0].options.critical`; aí vale a margem da arma
 * gravada no cartão (`tormenta20.itemData.criticoM`). Sem nada, 20.
 */
export function margemDeCritico(message, rolagem) {
  return Number(rolagem?.dice?.[0]?.options?.critical)
    || Number(message?.flags?.tormenta20?.itemData?.criticoM)
    || 20;
}

/** Resultado natural do d20 do ataque. */
export function naturalDoAtaque(rolagem) {
  const dado = rolagem?.dice?.[0];
  if (!dado) return null;
  return dado.results?.find((r) => r.active !== false)?.result ?? dado.total ?? null;
}

/** O ataque da mensagem é crítico? E 1 natural? */
export function estadoDoAtaque(message) {
  const rolagem = rolagemDeAtaque(message);
  if (!rolagem) return null;
  const natural = naturalDoAtaque(rolagem);
  return { rolagem, critico: natural >= margemDeCritico(message, rolagem), umNatural: natural === 1 };
}
