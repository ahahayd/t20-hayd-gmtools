/**
 * T20 Hayd GMTools | Extrair recursos de criaturas
 *
 * Botão no HUD do token de ameaças (só Mestre). A janela mostra o que a
 * criatura pode render: o recurso natural pela Tabela 3-5 (Ameaças de Arton,
 * p. 401), escolhido ou sorteado, e os recursos especiais escritos na ficha
 * ("(CD 17 para extrair)"). O personagem escolhido rola Sobrevivência ou
 * Ofício; no sucesso, o recurso entra no inventário dele como tesouro, com
 * quantidade pelo tamanho e valor pelo patamar. Na falha, o recurso estraga.
 *
 * A regra está em scripts/recursos.mjs.
 */

import {
  QUALIDADE_POR_PATAMAR, VALOR_POR_PATAMAR, cdDeExtracao, patamarDoNd, recursoDoD6, recursosDoTexto,
  recursosPossiveis, unidadesPorTamanho
} from './scripts/recursos.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING = 'extrairRecursos';
const FLAG = 'recursosExtraidos';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function ativo() {
  try { return !!game.settings.get(MODULE_ID, SETTING); }
  catch { return false; }
}

function textosDaFicha(ator) {
  const partes = Object.values(foundry.utils.flattenObject(ator.system?.detalhes ?? {})).filter((v) => typeof v === 'string');
  for (const item of ator.items ?? []) {
    if (/tesouro/i.test(item.name)) partes.push(item.system?.description?.value ?? '');
  }
  return partes.join(' ');
}

function extratores() {
  const controlado = canvas?.tokens?.controlled?.map((tk) => tk.actor).filter((a) => a?.type === 'character') ?? [];
  const dosJogadores = game.actors.filter((a) => a.type === 'character' && a.hasPlayerOwner);
  return [...new Map([...controlado, ...dosJogadores].map((a) => [a.id, a])).values()];
}

function periciasDeExtracao(ator) {
  const pericias = ator?.system?.pericias ?? {};
  return Object.entries(pericias)
    .filter(([chave, p]) => chave === 'sobr' || /^of[ií]cio/i.test(p?.label ?? CONFIG.T20?.pericias?.[chave]?.label ?? ''))
    .map(([chave, p]) => ({ chave, rotulo: p?.label ?? CONFIG.T20?.pericias?.[chave]?.label ?? chave }));
}

function totalDaRolagem(resultado) {
  if (typeof resultado?.total === 'number') return resultado.total;
  const rolagem = resultado?.rolls?.find((r) => r.dice?.[0]?.faces === 20) ?? resultado?.rolls?.[0];
  return typeof rolagem?.total === 'number' ? rolagem.total : null;
}

async function abrirExtracao(criatura) {
  const nd = criatura.system?.attributes?.nd;
  const tipo = criatura.system?.detalhes?.tipo ?? 'mon';
  const tamanho = criatura.system?.tracos?.tamanho ?? 'med';
  const patamar = patamarDoNd(nd);
  const cdNatural = cdDeExtracao(nd);
  const unidades = unidadesPorTamanho(tamanho);
  const especiais = recursosDoTexto(textosDaFicha(criatura));
  const candidatos = extratores();
  if (!candidatos.length) return ui.notifications.warn(t('RecursoSemPersonagem'));

  const opcoesNaturais = recursosPossiveis(tipo).map((r) =>
    `<option value="natural:${r}">${esc(t(`Recurso.${r}`))} (CD ${cdNatural})</option>`).join('');
  const opcoesEspeciais = especiais.map((e, i) =>
    `<option value="especial:${i}">${esc(e.nome)} (CD ${e.cd})</option>`).join('');
  const opcoesExtrator = candidatos.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('');
  const tipoNome = game.i18n.localize(CONFIG.T20?.creatureTypes?.[tipo] ?? tipo);

  const conteudo = `<p>${esc(t('RecursoResumo', {
    nome: criatura.name, tipo: tipoNome, nd: nd ?? '-', unidades, valor: VALOR_POR_PATAMAR[patamar],
    qualidade: t(`RecursoQualidade.${QUALIDADE_POR_PATAMAR[patamar]}`)
  }))}</p>
    ${unidades ? '' : `<p class="t20g-perigo-aviso">${esc(t('RecursoMinusculo'))}</p>`}
    <div class="form-group"><label>${esc(t('RecursoQual'))}</label>
      <div class="form-fields"><select name="recurso">
        ${opcoesEspeciais ? `<optgroup label="${esc(t('RecursoEspeciais'))}">${opcoesEspeciais}</optgroup>` : ''}
        <optgroup label="${esc(t('RecursoNaturais'))}">${opcoesNaturais}</optgroup>
      </select>
      <button type="button" class="t20g-recurso-sortear" data-tooltip="${esc(t('RecursoSortear'))}"><i class="fa-solid fa-dice"></i></button></div>
    </div>
    <div class="form-group"><label>${esc(t('RecursoQuem'))}</label>
      <div class="form-fields"><select name="extrator">${opcoesExtrator}</select></div></div>
    <div class="form-group"><label>${esc(t('RecursoPericia'))}</label>
      <div class="form-fields"><select name="pericia"></select></div></div>
    <p class="hint">${esc(t('RecursoDica'))}</p>`;

  const escolha = await foundry.applications.api.DialogV2.wait({
    window: { title: t('RecursoTitulo', { nome: criatura.name }), icon: 'fa-solid fa-scissors' },
    position: { width: 460 },
    content: conteudo,
    buttons: [{
      action: 'extrair',
      label: t('RecursoExtrair'),
      icon: 'fa-solid fa-scissors',
      default: true,
      callback: (_evento, botao) => ({
        recurso: botao.form.elements.recurso.value,
        extrator: botao.form.elements.extrator.value,
        pericia: botao.form.elements.pericia.value
      })
    }, { action: 'cancelar', label: game.i18n.localize('Cancel'), callback: () => null }],
    render: (_evento, dialogo) => {
      const raiz = dialogo.element;
      const extrator = raiz.querySelector('select[name=extrator]');
      const pericia = raiz.querySelector('select[name=pericia]');
      const preencher = () => {
        const ator = game.actors.get(extrator.value);
        pericia.innerHTML = periciasDeExtracao(ator).map((p) => `<option value="${p.chave}">${esc(p.rotulo)}</option>`).join('');
      };
      extrator.addEventListener('change', preencher);
      preencher();
      raiz.querySelector('.t20g-recurso-sortear')?.addEventListener('click', async () => {
        const d6 = (await new Roll('1d6').evaluate()).total;
        const sorteado = recursoDoD6(tipo, d6);
        raiz.querySelector('select[name=recurso]').value = `natural:${sorteado}`;
        ui.notifications.info(t('RecursoSorteado', { d6, recurso: t(`Recurso.${sorteado}`) }));
      });
    },
    rejectClose: false
  }).catch(() => null);
  if (!escolha?.extrator || !escolha.pericia) return;

  const extrator = game.actors.get(escolha.extrator);
  const [origem, chave] = escolha.recurso.split(':');
  const especial = origem === 'especial' ? especiais[Number(chave)] : null;
  const cd = especial?.cd ?? cdNatural;
  const nomeRecurso = especial?.nome ?? t('RecursoNomeItem', { recurso: t(`Recurso.${chave}`), criatura: criatura.name });

  const resultado = await extrator.rollPericia(escolha.pericia, { event: new MouseEvent('click'), message: true });
  const total = totalDaRolagem(resultado);
  if (total === null) return;
  await criatura.setFlag(MODULE_ID, FLAG, true);

  if (total < cd) {
    return ChatMessage.create({
      content: `<div class="t20g-morte-chat"><i class="fa-solid fa-trash"></i> ${esc(t('RecursoFalhou', { nome: extrator.name, recurso: nomeRecurso, total, cd }))}</div>`,
      speaker: ChatMessage.getSpeaker({ actor: extrator })
    });
  }
  const quantidade = especial ? 1 : Math.max(1, unidades);
  const descricao = especial
    ? `<p>${esc(t('RecursoDescricaoEspecial', { criatura: criatura.name }))}</p>`
    : `<p>${esc(t(`RecursoUso.${chave}`))}</p><p>${esc(t('RecursoDescricaoNatural', {
      criatura: criatura.name, nd: nd ?? '-', valor: VALOR_POR_PATAMAR[patamar],
      qualidade: t(`RecursoQualidade.${QUALIDADE_POR_PATAMAR[patamar]}`)
    }))}</p>`;
  await extrator.createEmbeddedDocuments('Item', [{
    name: nomeRecurso,
    type: 'tesouro',
    img: 'icons/svg/item-bag.svg',
    system: { qtd: quantidade, preco: especial ? 0 : VALOR_POR_PATAMAR[patamar], description: { value: descricao } },
    flags: { [MODULE_ID]: { recurso: { tipo: especial ? 'especial' : chave, patamar, criatura: criatura.name } } }
  }]);
  return ChatMessage.create({
    content: `<div class="t20g-morte-chat"><i class="fa-solid fa-scissors"></i> ${esc(t('RecursoSucesso', { nome: extrator.name, recurso: nomeRecurso, quantidade, total, cd }))}</div>`,
    speaker: ChatMessage.getSpeaker({ actor: extrator })
  });
}

Hooks.on('renderTokenHUD', (hud, html) => {
  if (!ativo() || !game.user.isGM) return;
  const criatura = hud?.document?.actor;
  const el = html?.querySelector ? html : (html?.[0] ?? null);
  const coluna = el?.querySelector('.col.left');
  if (criatura?.type !== 'npc' || !coluna || coluna.querySelector('.t20g-hud-recursos')) return;
  const feito = !!criatura.getFlag(MODULE_ID, FLAG);
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = `control-icon t20g-hud-recursos${feito ? ' active' : ''}`;
  botao.innerHTML = '<i class="fa-solid fa-scissors" inert></i>';
  botao.dataset.tooltip = t(feito ? 'RecursoHudFeito' : 'RecursoHud');
  botao.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    abrirExtracao(criatura).catch((err) => console.error(`${MODULE_ID} | Extrair recursos`, err));
  });
  botao.addEventListener('contextmenu', async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    await criatura.unsetFlag(MODULE_ID, FLAG);
    hud.render();
  });
  coluna.appendChild(botao);
});

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, SETTING, {
    name: 'T20HaydGMTools.SettingRecursosName',
    hint: 'T20HaydGMTools.SettingRecursosHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true
  });
});
