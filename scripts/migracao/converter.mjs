/**
 * Dados do Tormenta20 1.5 → 1.6: efeitos, itens e fichas inteiras. Trabalha
 * sobre dados puros e nunca muda o que recebe. Vale para tudo que entra num
 * mundo v14 vindo do v13: compêndio, sessão exportada, JSON, token.
 */

import { efeitoV14, umaRaiz } from '../versao.mjs';
import { ehAntigo, ehDeUso, mudancasDe, nomeDeAntes, nomeDeCondicao, nomesTrocados, parear, separarNome, soNoItem } from './plano.mjs';

/** Um efeito no formato do 1.6, com nome e descrição do jeito que o sistema novo mostra. */
export function converterEfeito(dados, dono, { naFicha = false } = {}) {
  if (!ehAntigo(dados)) return dados;
  const t = dados.flags?.tormenta20 ?? {};
  const novo = efeitoV14(dados);
  if (t.condition && !novo.system.status) {
    novo.system.status = {
      category: t.category || '', ignoreImunity: !!t.ignoreImunity, upgrade: t.stack || '',
      childEffect: Array.isArray(t.childEffect) ? t.childEffect.filter(Boolean) : []
    };
  }
  if (t.onuse) {
    // A janela de uso do 1.6 escreve "Nome: descrição". No 1.5 o texto todo era o nome.
    const antigo = nomeDeAntes(dados, dono?.name);
    if (naFicha) {
      const { name, description } = separarNome(antigo);
      novo.name = name;
      novo.description ||= description;
    } else if (dono?.name && dono.name !== dados.name) {
      novo.name = dono.name;
      novo.description ||= umaRaiz(`<p>${antigo}</p>`);
    }
  } else if (!naFicha) {
    const prazo = novo.duration?.value > 0 || !!novo.duration?.expiry;
    // Arma e equipamento valem enquanto usados; o que tem prazo só vale depois de aplicado.
    if (['arma', 'equipamento'].includes(dono?.type)) {
      novo.duration = { value: null, expiry: null };
      if (nomeDeCondicao(novo.name)) novo.transfer = false;
    }
    else if (prazo) novo.transfer = false;
  }
  return novo;
}

export function converterItem(dados) {
  if (!dados?.effects?.some(ehAntigo)) return dados;
  return { ...dados, effects: dados.effects.map((ef) => converterEfeito(ef, dados)) };
}

/** Leva para o efeito do item o que valia na cópia da ficha. */
export function comoNaFicha(original, copia) {
  const uso = ehDeUso(original);
  const saida = foundry.utils.deepClone(original);
  if (uso && saida.system?.abilityUse) saida.system.abilityUse.automatic = copia.system?.abilityUse?.automatic ?? !copia.disabled;
  else saida.disabled = !!copia.disabled;
  const mudancas = foundry.utils.deepClone(mudancasDe(copia));
  if (saida.system?.changes) saida.system.changes = mudancas;
  else saida.changes = mudancas;
  return saida;
}

/**
 * Uma ficha inteira. As cópias dos efeitos saem (no 1.6 eles valem direto do
 * item) e o estado de cada uma passa para o efeito do item.
 */
export function converterAtor(dados) {
  if (!dados) return dados;
  const antigo = dados.effects?.some(ehAntigo) || dados.items?.some((i) => i.effects?.some(ehAntigo));
  const ficha = {
    ...dados,
    items: (dados.items ?? []).map(converterItem),
    effects: (dados.effects ?? []).map((ef) => converterEfeito(ef, dados, { naFicha: true }))
  };
  const { pares, repetidas, semCopia, usoSemCopia } = parear(ficha);
  const fora = new Set();
  const trocas = new Map();
  for (const { copia, item, original } of pares) {
    if (guardado(item) && !copia.disabled) continue;
    fora.add(copia._id);
    trocas.set(original, comoNaFicha(original, copia));
  }
  for (const { copia, item } of repetidas) if (!guardado(item) || copia.disabled) fora.add(copia._id);
  // Só dá para saber o que não contava ou não aparecia quando a ficha ainda vem do 1.5.
  if (antigo) {
    for (const { original } of semCopia) trocas.set(original, { ...original, disabled: true });
    for (const { original } of usoSemCopia) trocas.set(original, foundry.utils.mergeObject(original, soNoItem(original), { inplace: false }));
  }
  if (trocas.size) {
    ficha.items = ficha.items.map((i) => (i.effects?.some((ef) => trocas.has(ef))
      ? { ...i, effects: i.effects.map((ef) => trocas.get(ef) ?? ef) } : i));
  }
  if (fora.size) ficha.effects = ficha.effects.filter((ef) => !fora.has(ef._id));
  const nomes = new Map(nomesTrocados(ficha).map(({ efeito, name, description }) => [efeito, { name, description }]));
  if (nomes.size) ficha.effects = ficha.effects.map((ef) => (nomes.has(ef) ? { ...ef, ...nomes.get(ef) } : ef));
  return ficha;
}

/** Arma ou equipamento que o personagem não está usando (dados puros). */
export function guardado(item) {
  if (!['arma', 'equipamento'].includes(item?.type)) return false;
  let espacos = false;
  try { espacos = game.settings.get('tormenta20', 'equipmentSlots'); } catch { /* fora do Foundry */ }
  const s = item.system ?? {};
  return espacos ? s.equipado2?.slot === 0 : (s.equipado === false || s.equipado === 0);
}
