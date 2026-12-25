/**
 * Modelos de parceiro criados pela mesa. Os do Mestre ficam no mundo e aparecem
 * para todos; os de cada jogador ficam no próprio usuário.
 */

import { MODULE_ID, comoModelo } from './regras.mjs';

export const MODELOS = 'parceirosModelos';

export function modelosGuardados() {
  const doMundo = (game.settings.get(MODULE_ID, MODELOS) ?? []).map((m) => ({ ...m, grupo: 'meus', doMundo: true }));
  const meus = (game.user.getFlag(MODULE_ID, MODELOS) ?? []).map((m) => ({ ...m, grupo: 'meus' }));
  return [...doMundo, ...meus];
}

const ler = () => (game.user.isGM ? game.settings.get(MODULE_ID, MODELOS) : game.user.getFlag(MODULE_ID, MODELOS)) ?? [];
const gravar = (lista) => (game.user.isGM ? game.settings.set(MODULE_ID, MODELOS, lista) : game.user.setFlag(MODULE_ID, MODELOS, lista));

/** Guarda o parceiro como modelo; com o mesmo nome, troca o que já existia. */
export function guardarModelo(parceiro) {
  const modelo = { ...comoModelo(parceiro), id: foundry.utils.randomID(), preset: '', fonte: '' };
  return gravar([...ler().filter((m) => m.nome !== modelo.nome), modelo]);
}

export const apagarModelo = (id) => gravar(ler().filter((m) => m.id !== id));
