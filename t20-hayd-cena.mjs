/**
 * T20 Hayd GMTools | Aba "Tormenta 20" na configuração da cena
 *
 * - Terrenos da cena (os do Explorador do caçador), gravados para automações
 *   futuras.
 * - Área de Tormenta: na janela de uso de habilidades com custo em PM entra a
 *   linha "Área de Tormenta (+2 PM)", marcada; desmarque quando não valer.
 *   Lefeu e lefou vêm com ela desmarcada.
 * - Aviso na janela de Descanso: a recuperação fica pela metade (desligável).
 *
 * A regra está em scripts/cena.mjs.
 */

import {
  CUSTO_TORMENTA, FLAG_TERRENOS, FLAG_TORMENTA, ID_EFEITO_TORMENTA, TERRENOS, dadosDoEfeitoDeTormenta,
  imuneATormenta, pagaTormenta
} from './scripts/cena.mjs';
import { garantirLista, montarLinhaVirtual, registrarEfeitoVirtual } from './t20-hayd-manobra.mjs';
import { paraOSistema } from './scripts/versao.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING = 'cenaTormenta20';
const SETTING_DESCANSO = 'cenaTormentaDescanso';
const ABA = 't20';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function ligado(chave = SETTING) {
  try { return !!game.settings.get(MODULE_ID, chave); }
  catch { return false; }
}

/** Cena onde o ator está: a do token dele, ou a que está aberta. */
function cenaDoAtor(ator) {
  return ator?.token?.parent ?? ator?.getActiveTokens?.()[0]?.scene ?? canvas?.scene ?? null;
}

export function cenaEhAreaDeTormenta(cena) {
  return !!cena?.getFlag?.(MODULE_ID, FLAG_TORMENTA);
}

/** API para outras automações: terrenos marcados na cena. */
export function terrenosDaCena(cena) {
  const flag = cena?.getFlag?.(MODULE_ID, FLAG_TERRENOS) ?? {};
  return TERRENOS.filter((terreno) => !!flag[terreno]);
}

function atorImune(ator) {
  return imuneATormenta({
    nomesDeRaca: ator?.items?.filter((i) => i.type === 'race').map((i) => i.name) ?? [],
    tipoCriatura: ator?.system?.detalhes?.tipo ?? ator?.system?.tracos?.tipo ?? ''
  });
}

/* ─── Aba na configuração da cena ─────────────────────────────────────────── */

function conteudoDaAba(cena, ativa) {
  const marcados = cena.getFlag(MODULE_ID, FLAG_TERRENOS) ?? {};
  const terrenos = TERRENOS.map((terreno) => `<label class="t20g-cena-terreno">
      <input type="checkbox" name="flags.${MODULE_ID}.${FLAG_TERRENOS}.${terreno}" ${marcados[terreno] ? 'checked' : ''}>
      ${esc(t(`CenaTerreno.${terreno}`))}
    </label>`).join('');
  const tormenta = cenaEhAreaDeTormenta(cena) ? 'checked' : '';
  return `<div class="tab scrollable t20g-cena-aba${ativa ? ' active' : ''}" data-group="sheet" data-tab="${ABA}">
      <fieldset>
        <legend>${esc(t('CenaTerrenos'))}</legend>
        <p class="hint">${esc(t('CenaTerrenosDica'))}</p>
        <div class="t20g-cena-terrenos">${terrenos}</div>
      </fieldset>
      <fieldset>
        <legend>${esc(t('CenaTormentaTitulo'))}</legend>
        <div class="form-group">
          <label>${esc(t('CenaTormenta'))}</label>
          <div class="form-fields"><input type="checkbox" name="flags.${MODULE_ID}.${FLAG_TORMENTA}" ${tormenta}></div>
          <p class="hint">${esc(t('CenaTormentaDica'))}</p>
        </div>
      </fieldset>
    </div>`;
}

Hooks.on('renderSceneConfig', (app, html) => {
  if (!ligado() || !game.user.isGM) return;
  const raiz = html?.querySelector ? html : html?.[0];
  const cena = app.document;
  const nav = raiz?.querySelector('nav.sheet-tabs');
  if (!cena || !nav || nav.querySelector(`[data-tab="${ABA}"]`)) return;

  const ativa = app.tabGroups?.sheet === ABA;
  const link = document.createElement('a');
  link.dataset.action = 'tab';
  link.dataset.group = 'sheet';
  link.dataset.tab = ABA;
  if (ativa) link.classList.add('active');
  link.innerHTML = `<i class="fa-solid fa-dragon" inert></i> <span>${esc(t('CenaAba'))}</span>`;
  nav.appendChild(link);

  const rodape = raiz.querySelector('.form-footer');
  const modelo = document.createElement('template');
  modelo.innerHTML = conteudoDaAba(cena, ativa);
  const aba = modelo.content.firstElementChild;
  if (rodape) rodape.before(aba);
  else raiz.querySelector('form')?.appendChild(aba);
});

/* ─── Área de Tormenta na janela de uso ──────────────────────────────────── */

function valeTormenta(item) {
  if (!ligado() || !item?.actor) return false;
  return pagaTormenta(item.system?.ativacao?.custo) && cenaEhAreaDeTormenta(cenaDoAtor(item.actor));
}

registrarEfeitoVirtual((item) => (valeTormenta(item)
  ? new CONFIG.ActiveEffect.documentClass(
    paraOSistema(dadosDoEfeitoDeTormenta({ nome: t('CenaTormentaEfeito', { custo: CUSTO_TORMENTA }), origem: item.actor.uuid })),
    { parent: item.actor })
  : null));

Hooks.on('renderAbilityUseDialog', (app, html) => {
  const item = app?.item;
  if (!valeTormenta(item)) return;
  const raiz = html?.[0] ?? html;
  const form = raiz?.querySelector?.('#ability-use-form') ?? raiz;
  const efeitos = item.applicableOnUseEffects ?? item.validOnUseEffects ?? [];
  const efeito = efeitos.find((ef) => ef.id === ID_EFEITO_TORMENTA);
  if (!efeito || !form?.querySelector) return;

  const lista = garantirLista(form, item.type === 'arma');
  let linha = form.querySelector(`input[name="aprs.${ID_EFEITO_TORMENTA}.aplica"]`)?.closest('li');
  if (!linha) {
    // v13: a linha dos efeitos em memória é daqui, e o custo vai no campo escondido.
    linha = montarLinhaVirtual(efeito);
    const custo = linha.querySelector(`input[name="aprs.${ID_EFEITO_TORMENTA}.custo"]`);
    if (custo) custo.value = String(CUSTO_TORMENTA);
    lista.appendChild(linha);
  }
  const caixa = linha.querySelector('input[type=checkbox]');
  if (caixa) caixa.checked = caixa.defaultChecked = !atorImune(item.actor);
  linha.classList.add('t20g-tormenta-linha');
  // Recalcula o total com o +2 (os campos do custo escutam o formulário).
  form.dispatchEvent(new Event('change', { bubbles: true }));
});

/* ─── Aviso no descanso ──────────────────────────────────────────────────── */

Hooks.on('renderRestConfigDialog', (app, html) => {
  if (!ligado() || !ligado(SETTING_DESCANSO)) return;
  const raiz = html?.querySelector ? html : html?.[0];
  const conteudo = raiz?.querySelector('.window-content form, .window-content');
  if (!conteudo || conteudo.querySelector('.t20g-descanso-tormenta')) return;
  const atores = (app.options?.actors ?? []).map((a) => a.actor ?? a).filter((a) => a?.documentName === 'Actor');
  const afetados = atores.filter((ator) => cenaEhAreaDeTormenta(cenaDoAtor(ator)) && !atorImune(ator));
  if (!afetados.length) return;
  const aviso = document.createElement('p');
  aviso.className = 't20g-descanso-tormenta';
  aviso.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> ${esc(t('CenaTormentaDescanso', {
    nomes: afetados.map((a) => a.name).join(', ')
  }))}`;
  conteudo.prepend(aviso);
  app.setPosition?.({ height: 'auto' });
});

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, SETTING, {
    name: 'T20HaydGMTools.SettingCenaName',
    hint: 'T20HaydGMTools.SettingCenaHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: false
  });
  game.settings.register(MODULE_ID, SETTING_DESCANSO, {
    name: 'T20HaydGMTools.SettingCenaDescansoName',
    hint: 'T20HaydGMTools.SettingCenaDescansoHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: false
  });
});
