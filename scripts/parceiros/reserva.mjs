/**
 * A reserva do Mestre: parceiros guardados fora de qualquer ficha, prontos para
 * entregar. É daqui também que um parceiro troca de dono de vez, entre duas
 * fichas ou entre uma ficha e a reserva. Só o Mestre usa.
 */

import { devolverParceiro, limiteDe, mudarLista, parceiroDe, planoDe } from './estado.mjs';
import { MODULE_ID, completarParceiro, paraOutroDono } from './regras.mjs';

export const RESERVA = 'parceirosReserva';
/** No lugar de uma ficha, quer dizer "na reserva". */
export const NA_RESERVA = 'reserva';

export const parceirosDaReserva = () => (game.settings.get(MODULE_ID, RESERVA) ?? []).map(completarParceiro);

let fila = Promise.resolve();

/** Uma gravação por vez, para dois arrastos seguidos não se atropelarem. */
function mudarReserva(muda) {
  fila = fila.catch(() => {}).then(() => game.settings.set(MODULE_ID, RESERVA, muda(parceirosDaReserva())));
  return fila;
}

const naLista = (parceiro) => (lista) => (lista.some((p) => p.id === parceiro.id)
  ? lista.map((p) => (p.id === parceiro.id ? parceiro : p)) : [...lista, parceiro]);
const mudar = (lugar, muda) => (lugar === NA_RESERVA ? mudarReserva(muda) : mudarLista(lugar, muda));
const mesmoLugar = (a, b) => a === b || (!!a?.uuid && a.uuid === b?.uuid);
const lerDe = (lugar, id) => (lugar === NA_RESERVA ? parceirosDaReserva().find((p) => p.id === id) ?? null : parceiroDe(lugar, id));

/** Põe na ficha (em cena, se houver vaga) ou na reserva. */
export function entregar(parceiro, destino) {
  const cabe = destino !== NA_RESERVA && (parceiro.contaNoLimite === false
    || planoDe(destino).ocupado + (Number(parceiro.peso) || 1) <= limiteDe(destino).total);
  return mudar(destino, naLista(completarParceiro(paraOutroDono(parceiro, { emCena: cabe }))));
}

/** Grava a edição de um parceiro que já está na reserva. */
export const gravarNaReserva = (parceiro) => mudarReserva(naLista(completarParceiro(parceiro)));

/** Se estava emprestado, volta para o dono antes. Devolve em que ficha ele ficou. */
async function desfazerEmprestimo(lugar, id) {
  if (lugar === NA_RESERVA) return lugar;
  const p = parceiroDe(lugar, id);
  const outro = p?.emprestadoDe ?? p?.emprestadoPara;
  if (!outro) return lugar;
  const ficha = await fromUuid(outro.uuid).catch(() => null);
  if (p.emprestadoPara) { await devolverParceiro(lugar, id, ficha); return lugar; }
  if (!ficha) return lugar;
  await devolverParceiro(ficha, id, lugar);
  return ficha;
}

/** Troca de dono de vez. Com `copiaId`, o original fica onde está e vai uma cópia com esse id. */
export async function moverParceiro(origem, id, destino, { copiaId = '' } = {}) {
  if (copiaId) {
    const original = lerDe(origem, id);
    return original ? entregar({ ...original, id: copiaId }, destino) : null;
  }
  if (mesmoLugar(origem, destino)) return null;
  const dono = await desfazerEmprestimo(origem, id);
  if (mesmoLugar(dono, destino)) return null;
  const parceiro = lerDe(dono, id);
  if (!parceiro) return null;
  // Primeiro chega, depois sai: se algo falhar no meio, ninguém perde o parceiro.
  await entregar(parceiro, destino);
  return mudar(dono, (lista) => lista.filter((p) => p.id !== id));
}

export async function apagarDe(lugar, id) {
  const dono = await desfazerEmprestimo(lugar, id);
  return mudar(dono, (lista) => lista.filter((p) => p.id !== id));
}
