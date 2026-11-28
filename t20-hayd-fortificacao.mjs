/**
 * T20 Hayd GMTools | Fortificação
 *
 * Campo "Fortificação (%)" na janela de Resistências da ficha (jogadores e
 * ameaças). Também contam os efeitos ativos que mudam
 * `flags.t20-hayd-gmtools.fortificacao` (use o modo Melhorar) e os itens
 * equipados: encanto Fortificado e elmos. Vale a maior fonte.
 *
 * Quando um ataque é crítico, o cartão rola o d100 de cada alvo com
 * fortificação. Em caso de sucesso, o alvo ignora o dano extra do crítico: o
 * Mestre aplica o dano sem o multiplicador. A regra está em
 * scripts/fortificacao.mjs.
 */

import { FLAG_FORTIFICACAO, FLAG_RESULTADO, ehCritico, fortificacaoTotal, ignoraCritico } from './scripts/fortificacao.mjs';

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

/* ─── d100 no cartão de ataque crítico ───────────────────────────────────── */

function d100() {
  return Math.ceil(CONFIG.Dice.randomUniform() * 100) || 1;
}

Hooks.on('preCreateChatMessage', (message) => {
  if (!ativo() || !game.user.targets.size) return;
  const ataque = (message.rolls ?? []).find((r) => r.options?.type === 'attack');
  if (!ataque || !ehCritico(ataque.dice?.[0])) return;

  const resultados = [];
  for (const alvo of game.user.targets) {
    const chance = fortificacaoDoAtor(alvo.actor);
    if (!chance) continue;
    const dado = chance >= 100 ? 1 : d100();
    resultados.push({ nome: alvo.document.name, chance, d100: dado, ignora: ignoraCritico(dado, chance) });
  }
  if (resultados.length) message.updateSource({ [`flags.${MODULE_ID}.${FLAG_RESULTADO}`]: resultados });
});

Hooks.on('renderChatMessageHTML', (message, html) => {
  const resultados = message.getFlag?.(MODULE_ID, FLAG_RESULTADO);
  if (!resultados?.length) return;
  const raiz = html?.querySelector ? html : html?.[0];
  const card = raiz?.querySelector?.('.chat-card') ?? raiz?.querySelector?.('.message-content');
  if (!card || card.querySelector('.t20g-fortificacao-chat')) return;

  const bloco = document.createElement('div');
  bloco.className = 't20g-falha t20g-fortificacao-chat';
  bloco.innerHTML = resultados.map((r) => `<div class="t20g-falha-linha ${r.ignora ? 't20g-falha-erra' : 't20g-falha-passa'}">
      <i class="fa-solid ${r.ignora ? 'fa-shield' : 'fa-burst'}"></i>
      <span>${esc(t('FortificacaoLinha', { nome: r.nome, chance: r.chance }))}</span>
      <span class="t20g-falha-dado">d100: ${Number(r.d100)}</span>
      <strong>${esc(r.ignora ? t('FortificacaoIgnora') : t('FortificacaoNaoIgnora'))}</strong>
    </div>`).join('');
  const primeiraRolagem = card.querySelector('.roll, .dice-roll');
  if (primeiraRolagem) primeiraRolagem.before(bloco);
  else card.appendChild(bloco);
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
