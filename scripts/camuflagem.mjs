/**
 * Camuflagem e chance de falha (LB p. 238-239, Tabela 5-3). Lógica pura.
 *
 * Leve: 20% (1 ou 2 no d10). Total: 50% (1 a 5). Atacante cego: 50%.
 * Alvo invisível conta como camuflagem total. Faro reduz a camuflagem total
 * a 20% contra quem está em alcance curto (aqui: sempre; o Mestre ajusta).
 */

export const ESTADOS_CAMUFLAGEM = ['', 'leve', 'total'];
export const FLAG_CAMUFLAGEM = 'camuflagem';
export const FLAG_FALHAS = 'chanceDeFalha';

const CHANCE = { leve: 20, total: 50 };

/** Próximo estado do botão do HUD: nenhuma → leve → total → nenhuma. */
export function proximoEstado(atual) {
  const i = ESTADOS_CAMUFLAGEM.indexOf(atual ?? '');
  return ESTADOS_CAMUFLAGEM[(i + 1) % ESTADOS_CAMUFLAGEM.length];
}

/**
 * Chance de falha, em %, e o motivo que pesou. A maior chance vence (não somam).
 * `camuflagem`: '', 'leve' ou 'total' (marcada no token).
 */
export function chanceDeFalha({ camuflagem = '', alvoInvisivel = false, atacanteCego = false, faro = false }) {
  let efetiva = camuflagem;
  if (alvoInvisivel) efetiva = 'total';
  let chance = CHANCE[efetiva] ?? 0;
  let motivo = efetiva || '';
  if (efetiva === 'total' && faro) chance = 20;
  if (atacanteCego && chance < 50) {
    chance = 50;
    motivo = 'cego';
  }
  return { chance, motivo };
}

/** O ataque erra quando o d10 fica dentro da chance (20% = 1 ou 2). */
export function falhou(d10, chance) {
  return d10 <= Math.round(chance / 10);
}
