/**
 * Varredura do grupo: o que cada personagem tem de automação, e em que estado.
 *
 * Só leitura. Quem liga é o motor (`ligarSugeridas`); a janela fica em
 * `varredura-app.mjs`.
 */

import { AUTOMACOES } from './catalogo.mjs';
import { MODULE_ID } from './runtime.mjs';
import { idAutomacao } from './estado.mjs';
import { sugestaoPendente } from './dica-automacao.mjs';
import { normalizarNome } from './sugestao.mjs';

export const LIGADA = 'ligada';
export const DESLIGADA = 'desligada';
/** Ligada, mas sem a escolha de que ela depende (Golpe Pessoal sem golpe). */
export const ESCOLHER = 'escolher';

/** Uma linha sobre o que a automação faz, em texto puro. */
export function fraseDa(def) {
  if (def?.frase) return def.frase;
  const texto = String(def?.resumo || def?.comoUsar || '').replace(/<[^>]*>/g, '').trim();
  return texto.match(/^.*?[.!?](?=\s|$)/s)?.[0] ?? texto;
}

/** Automação e estado de um item, ou null se ele não tem nenhuma. */
export function situacaoDe(item) {
  const id = idAutomacao(item);
  if (id) {
    const def = AUTOMACOES[id];
    const falta = def.golpe && !item.getFlag(MODULE_ID, 'golpe');
    return { id, def, estado: falta ? ESCOLHER : LIGADA };
  }
  const def = sugestaoPendente(item);
  return def ? { id: def.id, def, estado: DESLIGADA } : null;
}

/**
 * Tudo o que um personagem tem para mostrar na lista, em ordem alfabética.
 *
 * `repetido`: o mesmo poder aparece duas vezes na ficha. Ligar os dois somaria
 * o bônus em dobro, então "Ligar todas" deixa a cópia de fora. O Golpe Pessoal
 * é exceção: o poder pode ser escolhido de novo para montar outro golpe.
 */
export function varrerAtor(ator) {
  const linhas = [];
  for (const item of ator?.items ?? []) {
    const situacao = situacaoDe(item);
    if (situacao) linhas.push({ item, ...situacao, repetido: false });
  }
  linhas.sort((a, b) => a.item.name.localeCompare(b.item.name, 'pt-BR'));

  const vistos = new Set();
  const ligadasAntes = [...linhas].sort((a, b) => (a.estado === DESLIGADA) - (b.estado === DESLIGADA));
  for (const linha of ligadasAntes) {
    if (linha.def.golpe) continue;
    const chave = `${linha.id}|${normalizarNome(linha.item.name)}`;
    linha.repetido = vistos.has(chave);
    vistos.add(chave);
  }
  return {
    linhas,
    ligadas: linhas.filter((l) => l.estado !== DESLIGADA).length,
    paraLigar: linhas.filter((l) => l.estado === DESLIGADA && !l.repetido).map((l) => l.item)
  };
}

/** Quantas automações o grupo ainda pode ligar. */
export const contarParaLigar = (atores) =>
  atores.reduce((total, ator) => total + varrerAtor(ator).paraLigar.length, 0);
