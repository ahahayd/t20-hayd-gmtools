/**
 * A "fotografia" das fichas: os números que o jogador lê (Defesa, PV, PM,
 * perícias, ataques…), guardados no v13 e comparados no v14. É o que mostra
 * se alguma ficha mudou na passagem.
 */

import { ehCondicao, ehDeUso, mudancasDe } from './plano.mjs';

const ARQUIVO = 't20-hayd-gmtools-antes-do-v14.json';
const pasta = () => `worlds/${game.world.id}`;

const limpo = (v) => (v === undefined || v === null || v === '' || Number.isNaN(v) ? null : v);

/** Os números de uma ficha: { chave: valor }. */
export function numerosDe(ator) {
  const s = ator.system ?? {};
  const n = {};
  const por = (chave, valor) => { const v = limpo(valor); if (v !== null) n[chave] = v; };
  por('defesa', s.attributes?.defesa?.value);
  por('pv', s.attributes?.pv?.max);
  por('pm', s.attributes?.pm?.max);
  por('cd', s.attributes?.cd);
  for (const [k, a] of Object.entries(s.atributos ?? {})) if (Number.isFinite(a?.value)) por(`atributos.${k}`, a.value);
  for (const [k, p] of Object.entries(s.pericias ?? {})) por(`pericias.${k}`, p?.value);
  for (const [k, r] of Object.entries(s.tracos?.resistencias ?? {})) if (Number(r?.value)) por(`resistencias.${k}`, Number(r.value));
  for (const item of ator.items ?? []) {
    if (item.type !== 'arma') continue;
    // Só o que é número: os rótulos do ataque e do dano mudam de escrita entre as versões.
    const l = item.labels ?? {};
    por(`armas.${item.id}`, [l.toHit, typeof l.dano === 'string' ? l.dano : null].filter(Boolean).join(', ').replace(/\s+/g, ' '));
  }
  return n;
}

/** Nome de cada chave para a tela. */
export function rotulo(chave, ator) {
  const [grupo, k] = chave.split('.');
  const cfg = CONFIG.T20 ?? {};
  const t = (v) => (v ? game.i18n.localize(typeof v === 'string' ? v : v.label ?? v.nome ?? '') : '');
  if (grupo === 'atributos') return t(cfg.atributos?.[k]) || k;
  if (grupo === 'pericias') return t(ator?.system?.pericias?.[k]?.label) || t(cfg.pericias?.[k]) || k;
  if (grupo === 'resistencias') return game.i18n.format('T20HaydGMTools.Migracao.Resistencia', { tipo: t(cfg.damageTypes?.[k]) || k });
  if (grupo === 'armas') return ator?.items?.get(k)?.name ?? k;
  return game.i18n.localize(`T20HaydGMTools.Migracao.Numero.${chave}`);
}

/** Os efeitos que estão valendo na ficha, para explicar por que um número mudou. */
function efeitosDe(ator) {
  return [...(ator.appliedEffects ?? [])].filter((ef) => !ehDeUso(ef) && !ehCondicao({ flags: ef.flags, system: ef.system, statuses: [...ef.statuses] }) && mudancasDe(ef).length)
    .map((ef) => ef.name.replace(/^Melhoria: /, '')).sort(); // o 1.6 põe o prefixo nas melhorias
}

/** O que está em `a` e não em `b`, contando repetidos: dois iguais contra um deixam um. */
export function aMais(a = [], b = []) {
  const resto = [...b];
  return a.filter((nome) => {
    const i = resto.indexOf(nome);
    if (i < 0) return true;
    resto.splice(i, 1);
    return false;
  });
}

export function fotografar(fichas) {
  return {
    formato: 1, sistema: game.system.version, foundry: game.version, quando: Date.now(),
    fichas: Object.fromEntries(fichas.map((a) => [a.id, { nome: a.name, n: numerosDe(a), ef: efeitosDe(a) }]))
  };
}

/**
 * O que mudou da fotografia para agora: [{ ator, nome, mudancas, sairam, entraram }],
 * com mudancas = [{ chave, antes, depois }] e os efeitos que valiam só num dos lados.
 */
export function compararFotos(foto, fichas) {
  const saida = [];
  for (const ator of fichas) {
    const { n: antes, ef } = foto?.fichas?.[ator.id] ?? {};
    if (!antes) continue;
    const depois = numerosDe(ator);
    const mudancas = [...new Set([...Object.keys(antes), ...Object.keys(depois)])]
      // Ataque que só existe de um lado é rótulo que uma das versões não monta, não número que mudou.
      .filter((k) => !(k.startsWith('armas.') && (antes[k] === undefined || depois[k] === undefined)))
      .filter((k) => String(antes[k] ?? 0) !== String(depois[k] ?? 0))
      .map((k) => ({ chave: k, antes: antes[k] ?? 0, depois: depois[k] ?? 0 }));
    if (!mudancas.length) continue;
    const agora = ef ? efeitosDe(ator) : [];
    saida.push({ ator, nome: ator.name, mudancas, sairam: aMais(ef, agora), entraram: aMais(agora, ef ?? agora) });
  }
  return saida;
}

const Seletor = () => foundry.applications.apps.FilePicker.implementation;

/** Guarda a fotografia na pasta do mundo, que vai junto na migração. */
export async function guardarFoto(foto) {
  const arquivo = new File([JSON.stringify(foto)], ARQUIVO, { type: 'application/json' });
  const r = await Seletor().upload('data', pasta(), arquivo, {}, { notify: false });
  if (!r?.path) throw new Error('upload da fotografia recusado');
  return r.path;
}

export async function lerFoto() {
  try {
    const { files } = await Seletor().browse('data', pasta());
    const caminho = files.find((f) => f.endsWith(ARQUIVO));
    if (!caminho) return null;
    return await (await fetch(`${foundry.utils.getRoute(caminho)}?${Date.now()}`)).json();
  } catch {
    return null;
  }
}
