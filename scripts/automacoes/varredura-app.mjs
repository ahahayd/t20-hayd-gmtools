/**
 * "Automações do grupo", na aba Mestre da Ficha do Grupo: os poderes de cada
 * personagem que o GMTools sabe automatizar, com o estado e o botão de ligar.
 */

import { deslizar } from '../parceiros/deslizar.mjs';
import { registrarErro } from '../parceiros/registro.mjs';
import {
  abrirConstrutorGolpe, abrirDialogoAutomacao, efeitosOriginais, ligarSugeridas, oferecerApagarOriginais
} from './motor.mjs';
import { automacoesAtivas } from './runtime.mjs';
import { DESLIGADA, ESCOLHER, LIGADA, fraseDa, varrerAtor } from './varredura.mjs';

const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.Varredura.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.Varredura.${chave}`));
const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));

const CHIP = {
  [LIGADA]: ['t20g-chip--sucesso', 'fa-solid fa-check', 'Ligada'],
  [DESLIGADA]: ['', 'fa-regular fa-circle', 'Desligada'],
  [ESCOLHER]: ['t20g-chip--aviso', 'fa-solid fa-hand-pointer', 'FaltaEscolher']
};

class VarreduraApp extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes: ['t20g-ui', 't20g-parceiros', 't20g-varredura'],
    window: { icon: 'fa-solid fa-wand-magic-sparkles', resizable: true },
    position: { width: 760, height: 720 }
  };

  constructor(grupo) {
    super({ id: `t20g-varredura-${grupo.id}` });
    this.grupo = grupo;
    this.pills = new Map();
    this.filtro = 'todas';
    this.ocupado = null; // uuid do personagem em que está ligando
    this.redesenhar = foundry.utils.debounce(() => { if (this.rendered) this.render(); }, 100);
  }

  get title() { return t('TituloDe', { nome: this.grupo.nome }); }

  async _renderHTML() {
    const ativas = automacoesAtivas();
    const membros = this.grupo.membros();
    this.membros = new Set(membros.map((a) => a.uuid));
    const varridos = membros.map((ator) => ({ ator, ...varrerAtor(ator) }));
    const faltam = varridos.reduce((n, v) => n + v.linhas.filter((l) => this.falta(l)).length, 0);
    const opcoes = [['todas', t('Todas')], ['faltam', t('Faltam', { n: faltam })]];
    return `<header class="t20g-varredura-topo">
        <div class="t20g-parc-seletor" data-pill="filtro" role="tablist">${opcoes.map(([valor, rotulo]) => `
          <button type="button" role="tab" aria-selected="${valor === this.filtro}" class="${valor === this.filtro ? 'ativo' : ''}"
            data-acao="filtro" data-valor="${valor}">${esc(rotulo)}</button>`).join('')}</div>
        <p class="t20g-apoio">${esc(t(ativas ? 'Dica' : 'Desativadas'))}</p>
      </header>
      <div class="t20g-varredura-lista t20g-rola">${varridos.map((v) => this.htmlDoMembro(v, ativas)).join('')
        || `<div class="t20g-vazio"><i class="fa-solid fa-users-slash"></i><p class="t20g-vazio__texto">${esc(t('SemMembros'))}</p></div>`}</div>`;
  }

  falta(linha) { return linha.estado !== LIGADA && !linha.repetido; }

  htmlDoMembro({ ator, linhas, ligadas, paraLigar }, ativas) {
    const visiveis = this.filtro === 'faltam' ? linhas.filter((l) => this.falta(l)) : linhas;
    const ligando = this.ocupado === ator.uuid;
    const vazio = linhas.length ? t('NadaFaltando') : t('SemPoderes');
    const todas = paraLigar.length ? `<button type="button" class="t20g-btn t20g-btn--pequeno t20g-btn--primario" data-acao="todas"
        ${this.ocupado || !ativas ? 'disabled' : ''}>
        <i class="fa-solid ${ligando ? 'fa-spinner fa-spin' : 'fa-wand-magic-sparkles'}"></i>
        ${esc(paraLigar.length === 1 ? t('LigarUma') : t('LigarTodas', { n: paraLigar.length }))}</button>` : '';
    return `<article class="t20g-varredura-membro" data-ator="${esc(ator.uuid)}">
        <header><img src="${esc(ator.img)}" alt="">
          <button type="button" class="t20g-varredura-nome" data-acao="ficha">${esc(ator.name)}</button>
          ${linhas.length ? `<small>${esc(t('Contagem', { ligadas, total: linhas.length }))}</small>` : ''}
          ${todas}</header>
        ${visiveis.length ? `<ul>${visiveis.map((l) => this.htmlDaLinha(l, ativas)).join('')}</ul>`
          : `<p class="t20g-varredura-nada">${esc(vazio)}</p>`}
      </article>`;
  }

  htmlDaLinha({ item, def, estado, repetido }, ativas) {
    const [tom, icone, rotulo] = CHIP[estado];
    const travado = this.ocupado || !ativas ? 'disabled' : '';
    const originais = estado !== DESLIGADA && def.apagarEfeitos ? efeitosOriginais(item) : null;
    const sobram = originais ? originais.efeitos.length + originais.copias.length : 0;
    const botao = {
      [DESLIGADA]: ['ligar', 'fa-power-off', t('Ligar')],
      [ESCOLHER]: ['golpe', 'fa-burst', t('Montar')]
    }[estado];
    // O nome do poder na ficha pode ter sido trocado: a automação ligada aparece junto.
    return `<li class="${estado}" data-item="${esc(item.id)}">
        <img src="${esc(item.img)}" alt="" loading="lazy">
        <div class="t20g-varredura-texto">
          <button type="button" class="t20g-varredura-nome" data-acao="item">${esc(item.name)}</button>
          <small>${esc(fraseDa(def))}</small>
        </div>
        ${repetido ? `<span class="t20g-chip" data-tooltip="${esc(t('RepetidoDica'))}"><i class="fa-solid fa-clone"></i>${esc(t('Repetido'))}</span>` : ''}
        <span class="t20g-chip ${tom}"><i class="${icone}"></i>${esc(t(rotulo))}</span>
        ${botao ? `<button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="${botao[0]}" ${travado}><i class="fa-solid ${botao[1]}"></i> ${esc(botao[2])}</button>` : ''}
        ${sobram ? `<button type="button" class="t20g-btn t20g-btn--icone t20g-btn--fantasma" data-acao="originais" ${travado}
          data-tooltip="${esc(t('OriginaisDica', { n: sobram }))}" aria-label="${esc(t('Originais'))}"><i class="fa-solid fa-broom"></i></button>` : ''}
        <button type="button" class="t20g-btn t20g-btn--icone t20g-btn--fantasma" data-acao="trocar" ${travado}
          data-tooltip="${esc(t('Trocar'))}" aria-label="${esc(t('Trocar'))}"><i class="fa-solid fa-gear"></i></button>
      </li>`;
  }

  _replaceHTML(html, conteudo) {
    const topo = conteudo.querySelector('.t20g-varredura-lista')?.scrollTop ?? 0;
    const foco = conteudo.contains(document.activeElement) ? this.chaveDoFoco(document.activeElement) : null;
    conteudo.innerHTML = html;
    conteudo.querySelector('.t20g-varredura-lista').scrollTop = topo;
    if (foco) [...conteudo.querySelectorAll('[data-acao]')].find((el) => this.chaveDoFoco(el) === foco)?.focus();
  }

  /** O botão que tinha o foco, para devolvê-lo depois de redesenhar. */
  chaveDoFoco(el) {
    const { acao, valor } = el.dataset;
    if (!acao) return null;
    return [acao, valor, el.closest('[data-ator]')?.dataset.ator, el.closest('[data-item]')?.dataset.item].join('|');
  }

  async _onRender(contexto, opcoes) {
    await super._onRender(contexto, opcoes);
    deslizar(this.element, this.pills);
  }

  async _onFirstRender(contexto, opcoes) {
    await super._onFirstRender(contexto, opcoes);
    this.element.addEventListener('click', (ev) => {
      const alvo = ev.target.closest('[data-acao]');
      if (!alvo || alvo.disabled) return;
      const ator = fromUuidSync(alvo.closest('[data-ator]')?.dataset.ator ?? '');
      const item = ator?.items.get(alvo.closest('[data-item]')?.dataset.item);
      this.agir(alvo.dataset, ator, item).catch(registrarErro('ligar as automações do grupo'));
    });
    const doGrupo = (ator) => this.membros?.has(ator?.uuid);
    this.ganchos = [
      ...['createItem', 'updateItem', 'deleteItem'].map((h) => [h, (item) => doGrupo(item.actor) && this.redesenhar()]),
      ['updateActor', (ator, m) => ((doGrupo(ator) && ('name' in m || 'img' in m)) || 'folder' in m) && this.redesenhar()],
      ['createActor', this.redesenhar], ['deleteActor', this.redesenhar], ['updateFolder', this.redesenhar]
    ].map(([nome, fn]) => [nome, Hooks.on(nome, fn)]);
  }

  _onClose(opcoes) {
    super._onClose(opcoes);
    for (const [nome, id] of this.ganchos ?? []) Hooks.off(nome, id);
  }

  async agir({ acao, valor }, ator, item) {
    if (acao === 'filtro') {
      this.filtro = valor;
      this.element.querySelector('.t20g-varredura-lista').scrollTop = 0;
      return this.render();
    }
    if (acao === 'ficha') return ator?.sheet.render(true);
    if (acao === 'item') return item?.sheet.render(true);
    if (!ator || this.ocupado) return undefined;
    const fazer = {
      todas: () => ligarSugeridas(varrerAtor(ator).paraLigar),
      ligar: () => ligarSugeridas([item]),
      golpe: () => abrirConstrutorGolpe(item),
      originais: () => oferecerApagarOriginais([item]),
      trocar: () => abrirDialogoAutomacao(item)
    }[acao];
    if (!fazer || (acao !== 'todas' && !item)) return undefined;
    this.ocupado = ator.uuid;
    try {
      await this.render();
      await fazer();
    } finally {
      this.ocupado = null;
      if (this.rendered) await this.render();
    }
    return undefined;
  }
}

/** @param {{id: string, nome: string, membros: () => Actor[]}} grupo */
export function abrirVarredura(grupo) {
  const aberta = foundry.applications.instances.get(`t20g-varredura-${grupo.id}`);
  if (aberta) { aberta.bringToFront(); return aberta; }
  const app = new VarreduraApp(grupo);
  app.render({ force: true });
  return app;
}
