/**
 * T20 Hayd GMTools | Aviso de limite de PM na janela de uso
 *
 * Abaixo do "Custo de Mana Total", uma linha com o limite de PM daquele uso
 * (nível + bônus). Fica vermelha quando o custo passa do limite; não impede o
 * uso, porque a mesa pode ter um motivo (Celebrar Ritual, Sangue Mágico...).
 *
 * A engrenagem da linha abre os bônus da ficha: geral, magias, arcanas,
 * divinas e poderes. Efeitos ativos podem somar a eles pelas chaves
 * `flags.t20-hayd-gmtools.limitePm.<categoria>` (modo Adicionar). A regra está
 * em scripts/limite-pm.mjs.
 */

import { CATEGORIAS_LIMITE, FLAG_LIMITE, bonusAutomaticos, categoriasDoItem, limiteDePM } from './scripts/limite-pm.mjs';
import { custoTotalDePM, ajusteInteiro } from './scripts/custo-pm.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING = 'limitePm';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function ativo() {
  try { return !!game.settings.get(MODULE_ID, SETTING); }
  catch { return false; }
}

/** Nível do personagem; ameaça usa o ND (sem ND numérico, sem limite). */
function nivelDoAtor(ator) {
  if (ator?.type === 'character') return Number(ator.system?.attributes?.nivel?.value) || 0;
  const nd = Number(String(ator?.system?.attributes?.nd ?? '').replace(',', '.'));
  return Number.isFinite(nd) && nd >= 1 ? Math.floor(nd) : null;
}

function limiteDoUso(item) {
  const ator = item?.actor;
  const nivel = nivelDoAtor(ator);
  if (!nivel) return null;
  const categorias = categoriasDoItem({ tipoItem: item.type, tipoMagia: item.system?.tipo });
  const chave = ator.system?.attributes?.conjuracao;
  const automatico = bonusAutomaticos({
    itens: ator.items?.contents ?? [],
    atributoChave: chave ? ator.system?.atributos?.[chave]?.value : 0
  });
  const configurado = ator.flags?.[MODULE_ID]?.[FLAG_LIMITE] ?? {};
  return limiteDePM({ nivel, categorias, configurado, automatico });
}

/** As mesmas parcelas que a correção do custo lê (aprimoramentos marcados ou contados). */
function parcelasDaJanela(form) {
  const parcelas = [];
  for (const entrada of form.querySelectorAll('.aprimoramentos-list li input:not([type=hidden])')) {
    const oculto = entrada.closest('div')?.querySelector('input[type=hidden]');
    if (!oculto) continue;
    parcelas.push(entrada.type === 'checkbox'
      ? { custo: oculto.value, quantidade: entrada.checked ? 1 : 0 }
      : { custo: oculto.value, quantidade: entrada.value });
  }
  return parcelas;
}

async function configurarBonus(ator) {
  const gravado = foundry.utils.getProperty(ator._source, `flags.${MODULE_ID}.${FLAG_LIMITE}`) ?? {};
  const campos = CATEGORIAS_LIMITE.map((categoria) => `<div class="form-group">
      <label>${esc(t(`LimitePmCategoria.${categoria}`))}</label>
      <input type="number" name="${categoria}" step="1" value="${Number(gravado[categoria]) || 0}">
    </div>`).join('');
  const resposta = await foundry.applications.api.DialogV2.prompt({
    window: { title: t('LimitePmConfigTitulo', { nome: ator.name }), icon: 'fa-solid fa-gauge-high' },
    content: `<p class="hint">${esc(t('LimitePmConfigDica'))}</p>${campos}`,
    ok: {
      label: game.i18n.localize('Save'),
      icon: 'fa-solid fa-floppy-disk',
      callback: (_evento, botao) => Object.fromEntries(CATEGORIAS_LIMITE.map((categoria) =>
        [categoria, Math.trunc(Number(botao.form.elements[categoria]?.value) || 0)]))
    },
    rejectClose: false
  }).catch(() => null);
  if (resposta) await ator.update({ [`flags.${MODULE_ID}.${FLAG_LIMITE}`]: resposta });
}

Hooks.on('renderAbilityUseDialog', (app, html) => {
  if (!ativo()) return;
  const item = app?.item;
  const raiz = html?.[0] ?? html;
  const form = raiz?.querySelector?.('#ability-use-form') ?? raiz;
  const linhaCusto = form?.querySelector?.('.total-cost');
  if (!item?.actor || !linhaCusto || form.querySelector('.t20g-limite-pm')) return;
  const limite = limiteDoUso(item);
  if (limite === null) return;

  const aviso = document.createElement('div');
  aviso.className = 't20g-limite-pm';
  linhaCusto.after(aviso);

  const base = Number(item.system?.ativacao?.custo) || 0;
  let limiteAtual = limite;
  const atualizar = () => {
    const ajustes = ajusteInteiro(form.querySelector('input[name=ajustecusto]')?.value)
      + ajusteInteiro(form.querySelector('input[name=t20gAjustePm]')?.value);
    const total = custoTotalDePM(base, parcelasDaJanela(form), ajustes);
    const limite = limiteAtual;
    const acima = total > limite;
    aviso.classList.toggle('t20g-limite-pm-acima', acima);
    aviso.innerHTML = `<i class="fa-solid ${acima ? 'fa-triangle-exclamation' : 'fa-gauge-high'}"></i>
      <span>${esc(acima ? t('LimitePmAcima', { total, limite }) : t('LimitePmDentro', { total, limite }))}</span>
      ${item.actor.isOwner ? `<a class="t20g-limite-pm-config" data-tooltip="${esc(t('LimitePmConfigBotao'))}"><i class="fa-solid fa-gear"></i></a>` : ''}`;
    aviso.querySelector('.t20g-limite-pm-config')?.addEventListener('click', async (evento) => {
      evento.preventDefault();
      await configurarBonus(item.actor);
      limiteAtual = limiteDoUso(item) ?? limiteAtual;
      atualizar();
    });
  };
  // Depois dos recálculos do sistema e da correção do custo.
  const depois = () => setTimeout(atualizar, 0);
  for (const evento of ['change', 'input', 'click']) form.addEventListener(evento, depois);
  atualizar();
  app.setPosition?.({ height: 'auto' });
});

/*
 * No cartão do chat: custo acima do limite ganha um ícone de alerta ao lado do
 * botão de gastar PM. O limite é recalculado do item e do ator do cartão.
 */
Hooks.on('renderChatMessageHTML', (message, html) => {
  if (!ativo()) return;
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  const botao = raiz?.querySelector?.('button.chat-spend-mana');
  if (!botao || raiz.querySelector('.t20g-limite-pm-icone')) return;
  const custo = Number(botao.value);
  const ator = ChatMessage.getSpeakerActor(message.speaker);
  const id = raiz.querySelector('[data-item-id]')?.dataset.itemId;
  const item = id ? ator?.items?.get(id) : null;
  if (!(custo > 0) || !item) return;
  const limite = limiteDoUso(item);
  if (limite === null || custo <= limite) return;
  const icone = document.createElement('i');
  icone.className = 'fa-solid fa-triangle-exclamation t20g-limite-pm-icone';
  icone.dataset.tooltip = t('LimitePmAcima', { total: custo, limite });
  botao.before(icone);
});

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, SETTING, {
    name: 'T20HaydGMTools.SettingLimitePmName',
    hint: 'T20HaydGMTools.SettingLimitePmHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true
  });
});
