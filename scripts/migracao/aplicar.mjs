/**
 * Migração 13 → 14: o que grava. Duas etapas, cada uma no seu Foundry:
 *   preparar (v13): acerta os vínculos e passa para o item o que vale na ficha,
 *                   para a migração do sistema achar cada cópia e apagar;
 *   revisar  (v14): junta o que sobrou, devolve os nomes e converte os tokens.
 * As duas podem rodar de novo sem mudar o que já está certo.
 */

import { comoNaFicha, converterEfeito, guardado } from './converter.mjs';
import { SEM_PRAZO, assinatura, comPrazo, condicoesParaOAlvo, ehAntigo, ehDeUso, mudancasDe, nomesTrocados, parear, soNoItem } from './plano.mjs';

export const TIPOS = ['character', 'npc'];

/** As fichas do mundo e as dos tokens sem vínculo de todas as cenas. */
export function fichasDoMundo() {
  return game.actors.filter((a) => TIPOS.includes(a.type));
}

/** No v14 a conversão vale para todo tipo de ficha: base, comércio e as de outros módulos também guardam itens. */
export function todasAsFichas() {
  return game.actors.contents;
}

export function tokensSoltos() {
  const tokens = [];
  for (const cena of game.scenes) {
    for (const token of cena.tokens) {
      if (!token.actorLink && token.actor) tokens.push(token);
    }
  }
  return tokens;
}

const mudou = (a, b) => assinatura(a) !== assinatura(b);

/* ── v13 ───────────────────────────────────────────────────────── */

/** O que falta acertar numa ficha do v13, sem gravar nada. */
export function planoV13(ator) {
  const dados = ator.toObject();
  const { pares, semCopia, usoSemCopia } = parear(dados, { uuid: ator.uuid });
  const plano = { ator, copias: [], itens: new Map(), vinculos: [], estados: [], parados: [], linhas: [], guardados: [], prazos: comPrazo(dados) };
  const noItem = (item, mudanca) => plano.itens.set(item._id, [...(plano.itens.get(item._id) ?? []), mudanca]);
  for (const { copia, item, original, vinculado } of pares) {
    // Item guardado cujo bônus está valendo: acertar o vínculo desligaria o bônus.
    if (!vinculado && guardado(item) && !copia.disabled) { plano.guardados.push({ copia, item }); continue; }
    const troca = {};
    if (!!original.disabled !== !!copia.disabled) troca.disabled = !!copia.disabled;
    if (original.name !== copia.name) troca.name = copia.name;
    if (mudou(original, copia)) troca.changes = foundry.utils.deepClone(mudancasDe(copia));
    if (Object.keys(troca).length) {
      noItem(item, { _id: original._id, ...troca });
      if ('disabled' in troca || 'changes' in troca) plano.estados.push({ copia, item });
    }
    if (!vinculado) {
      plano.vinculos.push({ copia, item });
      plano.copias.push({ _id: copia._id, origin: `${ator.uuid}.Item.${item._id}` });
    }
  }
  for (const { item, original } of semCopia) {
    noItem(item, { _id: original._id, disabled: true });
    plano.parados.push({ item, original });
  }
  for (const { item, original } of usoSemCopia) {
    noItem(item, { _id: original._id, ...soNoItem(original) });
    plano.linhas.push({ item, original });
  }
  plano.vazio = !plano.copias.length && !plano.itens.size;
  return plano;
}

export async function aplicarV13(plano) {
  const { ator } = plano;
  for (const [id, mudancas] of plano.itens) {
    const item = ator.items.get(id);
    if (item) await item.updateEmbeddedDocuments('ActiveEffect', mudancas, { render: false });
  }
  if (plano.copias.length) await ator.updateEmbeddedDocuments('ActiveEffect', plano.copias, { render: false });
}

/** Tira o prazo de um efeito ligado, na ficha e no item de onde ele veio. */
export async function tirarPrazo(ator, id) {
  const achado = comPrazo(ator.toObject()).find(({ efeito }) => efeito._id === id);
  if (!achado) return;
  const { original } = achado;
  if (original) await ator.items.get(original.item._id)?.updateEmbeddedDocuments('ActiveEffect', [{ _id: original.efeito._id, ...SEM_PRAZO }]);
  await ator.updateEmbeddedDocuments('ActiveEffect', [{ _id: id, ...SEM_PRAZO }]);
}

/* ── v14 ───────────────────────────────────────────────────────── */

/** O que a migração do sistema deixou para trás numa ficha do v14. */
export function planoV14(ator) {
  const dados = ator.toObject();
  const plano = { ator, efeitos: [], apagar: [], itens: new Map(), dobrados: [], alvos: [], nomes: [], antigos: 0, guardados: [] };
  const noItem = (item, mudanca) => plano.itens.set(item._id, [...(plano.itens.get(item._id) ?? []), mudanca]);

  // 1. Formato antigo: tokens sem vínculo que o sistema não converteu.
  const novos = new Map();
  for (const ef of dados.effects) {
    if (!ehAntigo(ef)) continue;
    const novo = converterEfeito(ef, dados, { naFicha: true });
    novos.set(ef, novo);
    plano.antigos++;
  }
  for (const item of dados.items) {
    for (const ef of item.effects ?? []) {
      if (!ehAntigo(ef)) continue;
      const novo = converterEfeito(ef, item);
      noItem(item, novo);
      Object.assign(ef, novo);
      plano.antigos++;
    }
  }
  for (const [ef, novo] of novos) Object.assign(ef, novo);

  // Condição que a arma causa no alvo não pode cair em quem a empunha.
  for (const item of dados.items) {
    for (const ef of condicoesParaOAlvo(item)) {
      noItem(item, { _id: ef._id, transfer: false });
      ef.transfer = false;
      plano.alvos.push({ copia: ef, item });
    }
  }

  // 2. Cópias que sobraram: o bônus conta duas vezes.
  const { pares, repetidas } = parear(dados, { uuid: ator.uuid });
  const fora = new Set();
  for (const { copia, item, original } of pares) {
    if (guardado(item) && !copia.disabled) { plano.guardados.push({ copia, item }); continue; }
    const certo = comoNaFicha(original, copia);
    fora.add(copia._id);
    plano.apagar.push(copia._id);
    plano.dobrados.push({ copia, item });
    const uso = ehDeUso(original);
    const estado = uso ? certo.system.abilityUse?.automatic !== original.system.abilityUse?.automatic : certo.disabled !== original.disabled;
    if (estado || mudou(original, copia)) {
      noItem(item, uso
        ? { _id: original._id, system: { changes: certo.system.changes, abilityUse: { automatic: certo.system.abilityUse.automatic } } }
        : { _id: original._id, disabled: certo.disabled, system: { changes: certo.system.changes } });
    }
  }

  for (const { copia, item } of repetidas) {
    if (guardado(item) && !copia.disabled) continue;
    fora.add(copia._id);
    plano.apagar.push(copia._id);
    plano.dobrados.push({ copia, item });
  }

  // 3. Efeitos de uso que ganharam o nome da criatura.
  for (const { efeito, name, description } of nomesTrocados(dados)) {
    if (fora.has(efeito._id)) continue;
    plano.nomes.push({ efeito, name });
    Object.assign(efeito, { name, description });
    if (!novos.has(efeito)) plano.efeitos.push({ _id: efeito._id, name, description });
  }
  for (const ef of novos.keys()) if (!fora.has(ef._id)) plano.efeitos.push(gravavel(ef));
  for (const [id, lista] of plano.itens) plano.itens.set(id, lista.map(gravavel));
  plano.vazio = !plano.efeitos.length && !plano.apagar.length && !plano.itens.size;
  return plano;
}

/** Só o que a conversão muda, com as flags do sistema trocadas por inteiro. */
function gravavel(ef) {
  const { _id, name, description, disabled, transfer, duration, system, flags } = ef;
  const saida = Object.fromEntries(Object.entries({ _id, name, description, disabled, transfer, duration, system }).filter(([, v]) => v !== undefined));
  if (flags?.tormenta20) saida.flags = { tormenta20: foundry.data.operators.ForcedReplacement.create(flags.tormenta20) };
  return saida;
}

/** As gravações de uma ficha; o que já não existe fica para trás. */
function operacoesV14({ ator, itens, efeitos, apagar }) {
  const ops = [];
  const mudar = (parent, updates) => {
    const valem = parent ? updates.filter((m) => parent.effects.has(m._id)) : [];
    if (valem.length) ops.push({ action: 'update', documentName: 'ActiveEffect', parent, updates: valem, render: false });
  };
  for (const [id, mudancas] of itens) mudar(ator.items.get(id), mudancas);
  mudar(ator, efeitos);
  const ids = apagar.filter((id) => ator.effects.has(id));
  if (ids.length) ops.push({ action: 'delete', documentName: 'ActiveEffect', parent: ator, ids, render: false });
  return ops;
}

/** Grava várias fichas numa viagem só ao servidor. */
export async function aplicarV14(planos) {
  const ops = planos.flatMap(operacoesV14);
  if (ops.length) await foundry.documents.modifyBatch(ops);
}
