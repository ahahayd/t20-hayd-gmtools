/**
 * T20 Hayd GMTools | Fortificação
 *
 * Campo "Fortificação (%)" na janela de Resistências da ficha (jogadores e
 * ameaças). Também contam os efeitos ativos que mudam
 * `flags.t20-hayd-gmtools.fortificacao` (use o modo Melhorar) e os itens
 * equipados: encanto Fortificado e elmos. Vale a maior fonte.
 *
 * Quando um ataque é crítico, sai no chat um aviso com o d100 de cada alvo
 * com fortificação (quem rola e o modo automático: t20-hayd-chances.mjs). Em caso de sucesso, o alvo ignora o dano extra do crítico: o
 * Mestre aplica o dano sem o multiplicador. A regra está em
 * scripts/fortificacao.mjs.
 */

import { FLAG_FORTIFICACAO, ehCritico, fortificacaoTotal } from './scripts/fortificacao.mjs';
import { rolagemDeAtaque } from './scripts/ataque.mjs';
import { postarAviso } from './t20-hayd-chances.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING = 'fortificacao';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function ativo() {
  try { return !!game.settings.get(MODULE_ID, SETTING); }
  catch { return false; }
}

/** Fortificação efetiva do ator (campo, efeitos ativos e itens). */
export function fortificacaoDoAtor(ator) {
  if (!ator) return 0;
  return fortificacaoTotal({
    manual: ator.flags?.[MODULE_ID]?.[FLAG_FORTIFICACAO],
    itens: ator.items?.contents ?? []
  });
}

/* ─── Campo na janela de Resistências ─────────────────────────────────────── */

Hooks.on('renderActorResistanceConfig', (app, html) => {
  if (!ativo()) return;
  const raiz = html?.[0] ?? html;
  const form = raiz?.querySelector?.('form') ?? raiz;
  const ator = app.document ?? app.object;
  if (!form?.querySelector || !ator || form.querySelector('.t20g-fortificacao')) return;

  // O valor do campo é o gravado; o total inclui efeitos e itens.
  const gravado = Number(foundry.utils.getProperty(ator._source, `flags.${MODULE_ID}.${FLAG_FORTIFICACAO}`)) || 0;
  const total = fortificacaoDoAtor(ator);
  const grupo = document.createElement('div');
  grupo.className = 'form-group t20g-fortificacao';
  grupo.innerHTML = `<label>${esc(t('FortificacaoCampo'))}</label>
    <input type="number" name="flags.${MODULE_ID}.${FLAG_FORTIFICACAO}" min="0" max="100" step="5" value="${gravado}">
    <p class="hint">${esc(t('FortificacaoDica', { total }))}</p>`;
  const enviar = form.querySelector('button[type=submit]');
  if (enviar) enviar.before(grupo);
  else form.appendChild(grupo);
  app.setPosition?.({ height: 'auto' });
});

/* ─── Aviso do d100 depois do ataque crítico ─────────────────────────────── */

// Só no cliente de quem atacou: é ele quem tem os alvos marcados.
Hooks.on('createChatMessage', async (message, _opcoes, userId) => {
  if (userId !== game.user.id || !ativo() || !game.user.targets.size) return;
  const ataque = rolagemDeAtaque(message);
  if (!ataque || !ehCritico(ataque.dice?.[0])) return;

  const linhas = [];
  for (const alvo of game.user.targets) {
    const chance = fortificacaoDoAtor(alvo.actor);
    if (chance) linhas.push({ nome: alvo.document.name, tokenUuid: alvo.document.uuid, chance });
  }
  await postarAviso('fortificacao', message, linhas);
});

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, SETTING, {
    name: 'T20HaydGMTools.SettingFortificacaoName',
    hint: 'T20HaydGMTools.SettingFortificacaoHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true
  });
});
