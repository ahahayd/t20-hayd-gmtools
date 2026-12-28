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

/** Opção da rolagem de ataque com a margem que valeu no uso, já com os efeitos marcados. */
export const OPCAO_MARGEM = 't20gMargemCritico';

/**
 * Margem de crítico do ataque, pela MESMA regra que o sistema usa para
 * multiplicar o dano: a anotada na rolagem durante o uso, que sobrevive à
 * rerrolagem. Cartões sem a anotação usam a da arma gravada no cartão
 * (`tormenta20.itemData.criticoM`, que depois de salva perde os efeitos de
 * uso), depois a do dado; sem nada, 20. Assim o efeito crítico aparece sempre que
 * o dano sai como crítico.
 */
export function margemDeCritico(message, rolagem) {
  return Number(rolagem?.options?.[OPCAO_MARGEM])
    || Number(message?.flags?.tormenta20?.itemData?.criticoM)
    || Number(rolagem?.dice?.[0]?.options?.critical)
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
