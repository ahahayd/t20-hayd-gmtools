/** Palavras e rótulos do tempo entre aventuras. */
import { normalizar } from '../criacao/regras.mjs';

export const esc = (v) => foundry.utils.escapeHTML(String(v ?? ''));
export const norm = (v) => normalizar(String(v ?? ''));
export const sinal = (n) => (Number(n) >= 0 ? `+${Number(n)}` : `−${Math.abs(Number(n))}`);
export const plural = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;

const loc = (v) => (v ? game.i18n.localize(v) : '');
export function rotuloPericia(k, ator = null) {
  const daFicha = ator?.system?.pericias?.[k]?.label;
  if (daFicha) return loc(daFicha);
  const v = CONFIG.T20.pericias?.[k];
  return loc(v?.label ?? v) || k;
}
export const rotuloAtributo = (k) => { const v = CONFIG.T20.atributos?.[k]; return loc(v?.label ?? v) || k; };
export const ATRIBUTOS = ['for', 'des', 'con', 'int', 'sab', 'car'];
export const melhorAtributo = (ator) => ATRIBUTOS.reduce((m, a) => ((Number(ator.system.atributos?.[a]?.value) || 0) > (Number(ator.system.atributos?.[m]?.value) || 0) ? a : m), 'for');

export function listaDePericias(ator = null) {
  // Sem ficha (o Mestre criando uma ação), valem as do jogo base.
  const vale = ([k, p]) => (ator ? ator.system?.pericias?.[k] : !p?.systems || p.systems.includes('core'));
  const chaves = new Set([...Object.entries(CONFIG.T20.pericias ?? {}).filter(vale).map(([k]) => k), ...Object.keys(ator?.system?.pericias ?? {})]);
  return [...chaves].map((k) => ({ valor: k, rotulo: rotuloPericia(k, ator) })).sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
}
