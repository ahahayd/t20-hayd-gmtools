/**
 * Efeitos de uso situacionais da Tabela 5-3 (LB p. 239) e da Investida
 * (LB p. 235), no molde do Flanqueando: um efeito com id fixo que vai para a
 * ficha na primeira janela de uso em que ele vale, e que o jogador pode editar
 * para somar poderes que mexem no bônus.
 *
 * Lógica pura, sem Foundry.
 */

export const ID_EFEITO_INVESTIDA = 't20gInvestida000';
export const ID_EFEITO_ELEVADA = 't20gPosElevada00';

const PROPOSITOS_DISTANCIA = ['disparo', 'arremesso'];

/** Ataque corpo a corpo: tudo que não é disparo nem arremesso puro. */
export function ehCorpoACorpo(proposito) {
  return !PROPOSITOS_DISTANCIA.includes(proposito);
}

/** Pode ser à distância: disparo, arremesso ou arma corpo a corpo de arremesso. */
export function podeSerADistancia(proposito) {
  return PROPOSITOS_DISTANCIA.includes(proposito) || proposito === 'corpo-a-corpo-arremesso';
}

/** Só disparo e arremesso puros: com eles a posição elevada pode vir marcada sozinha. */
export function ehSoADistancia(proposito) {
  return PROPOSITOS_DISTANCIA.includes(proposito);
}

/** Em posição elevada contra todos os alvos (mais alto que cada um). */
export function estaElevado(elevacaoAtacante, elevacoesAlvos) {
  if (!elevacoesAlvos.length) return false;
  const propria = Number(elevacaoAtacante) || 0;
  return elevacoesAlvos.every((elevacao) => propria > (Number(elevacao) || 0));
}

function efeitoDeAtaque({ id, nome, origem, img, bonus }) {
  return {
    _id: id,
    name: nome,
    img,
    origin: origem,
    disabled: true,
    changes: [{ key: 'ataque', mode: 2, value: String(bonus), priority: 20 }],
    flags: { tormenta20: { onuse: true, attack: true, custo: '' } }
  };
}

/** Investida: +2 no ataque corpo a corpo. O −2 na Defesa fica com o jogador. */
export function dadosDoEfeitoDeInvestida({ nome, origem }) {
  return efeitoDeAtaque({ id: ID_EFEITO_INVESTIDA, nome, origem, img: 'icons/svg/thrust.svg', bonus: 2 });
}

/** Posição elevada: +2 no ataque (qualquer arma). */
export function dadosDoEfeitoDeElevada({ nome, origem }) {
  return efeitoDeAtaque({ id: ID_EFEITO_ELEVADA, nome, origem, img: 'icons/svg/upgrade.svg', bonus: 2 });
}
