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
