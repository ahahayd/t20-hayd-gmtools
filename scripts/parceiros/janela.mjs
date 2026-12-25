/**
 * Janela "Parceiros" de uma ficha: o elenco (nível, em cena, montar, passar,
 * usar) e a galeria de parceiros prontos.
 */

import { deslizar } from './deslizar.mjs';
import { detalharBeneficios, itemDoBeneficio } from './detalhes.mjs';
import { abrirEditor } from './editor.mjs';
import {
  adicionar, ajustarLimite, atualizar, contextoDeEvolucao, devolverUso, limiteDe, marcarFerimento, montar, parceiroDe, parceirosDe,
  planoDe, porEmCena, priorizar, remover
} from './estado.mjs';
import { apagarModelo, modelosGuardados } from './modelos.mjs';
import { GRUPOS, LIVROS, PRESETS, parceiroDoModelo } from './presets.mjs';
import { registrarErro } from './registro.mjs';
import { MODULE_ID, NIVEIS, escolhasPendentes, nivelSugerido, podeMontar } from './regras.mjs';
import { descreverBeneficio, esc, rotuloNivel, rotuloTipo, t } from './texto.mjs';
import { REGRA, regraLigada } from './vulneraveis.mjs';
import { opcoesDeRoll } from '../versao.mjs';

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const api = () => game.modules.get(MODULE_ID).api.parceiros;
const DISTANCIA_CURTA = 9;

export const seletorDeNivel = (nivel, { pill, acao = 'nivel', id = '' }) => `<div class="t20g-parc-seletor" data-pill="${esc(pill)}" role="radiogroup" aria-label="${esc(t('NivelRotulo'))}">
  ${NIVEIS.map((_, i) => `<button type="button" role="radio" aria-checked="${i === nivel}" class="${i === nivel ? 'ativo' : ''}"
    data-acao="${acao}" data-valor="${i}" data-id="${esc(id)}">${esc(rotuloNivel(i))}</button>`).join('')}</div>`;

export const chip = (texto, { classe = '', icone = '', dica = '' } = {}) =>
  `<span class="t20g-chip ${classe}" ${dica ? `data-tooltip="${esc(dica)}"` : ''}>${icone ? `<i class="fa-solid ${icone}"></i>` : ''}${esc(texto)}</span>`;

export const botao = (acao, id, icone, dica, classe = '') =>
  `<button type="button" class="t20g-btn t20g-btn--fantasma t20g-btn--icone ${classe}" data-acao="${acao}" data-id="${esc(id)}"
    data-tooltip="${esc(dica)}" aria-label="${esc(dica)}"><i class="fa-solid ${icone}"></i></button>`;

export const chave = (acao, ligada, texto, { id = '', dica = '', presa = false } = {}) =>
  `<button type="button" class="t20g-parc-chave ${ligada ? 'ligada' : ''}" role="switch" aria-checked="${!!ligada}" data-acao="${acao}" data-id="${esc(id)}"
    ${dica ? `data-tooltip="${esc(dica)}"` : ''} ${texto ? '' : `aria-label="${esc(dica)}"`} ${presa ? 'disabled' : ''}><span></span>${esc(texto)}</button>`;

const caixa = (acao, id, marcada, texto) =>
  `<label class="t20g-parc-caixa"><input type="checkbox" data-acao="${acao}" data-id="${esc(id)}" ${marcada ? 'checked' : ''}> ${esc(texto)}</label>`;

export function confirmar(titulo, texto) {
  return foundry.applications.api.DialogV2.confirm({
    window: { title: titulo }, content: `<p>${esc(texto)}</p>`, rejectClose: false, classes: ['t20g-ui']
  }).catch(() => false);
}

/** Monta ou desmonta, avisando quando a montaria é pequena demais. */
export async function alternarMontaria(ator, id) {
  const p = parceiroDe(ator, id);
  if (!p?.montaria) return null;
  if (!p.montado && !podeMontar(ator.system?.tracos?.tamanho, p.montaria.tamanho)
    && !(await confirmar(t('Montar'), t('MontariaPequena', { nome: p.nome })))) return null;
  return montar(ator, id, !p.montado);
}

/** Usa a ação ou o poder do parceiro, pela janela de uso do sistema. */
export const usarBeneficio = (ator, id, beneficio) => itemDoBeneficio(ator, id, beneficio)?.roll(opcoesDeRoll({ janela: true }));

class ParceirosApp extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes: ['t20g-ui', 't20g-parceiros'],
    window: { icon: 'fa-solid fa-paw', resizable: true },
    position: { width: 900, height: 700 }
  };

  constructor(ator, opcoes = {}) {
    super({ ...opcoes, id: `t20g-parceiros-${ator.uuid.replaceAll('.', '-')}` });
    this.ator = ator;
    this.pills = new Map();
    this.estado = { aba: parceirosDe(ator).length ? 'elenco' : 'galeria', grupo: 'todos', busca: '', escolhido: 'guardiao', nivel: 0 };
  }

  get title() { return t('TituloDe', { nome: this.ator.name }); }

  /* ─── Desenho ───────────────────────────────────────────────────────── */

  async _renderHTML() {
    const { aba } = this.estado;
    return `<div class="t20g-parc-topo">
        ${this.htmlDoLimite()}
        <div class="t20g-parc-seletor t20g-parc-abas" data-pill="aba" role="tablist">
          ${['elenco', 'galeria'].map((a) => `<button type="button" role="tab" aria-selected="${a === aba}" class="${a === aba ? 'ativo' : ''}"
            data-acao="aba" data-valor="${a}"><i class="fa-solid ${a === 'elenco' ? 'fa-users' : 'fa-book-open'}"></i> ${esc(t(`Aba.${a}`))}</button>`).join('')}
        </div>
        ${game.user.isGM ? chave('regra', regraLigada(), t('Vuln.Regra'), { dica: t('Vuln.RegraDica') }) : ''}
        <button type="button" class="t20g-btn" data-acao="criar"><i class="fa-solid fa-plus"></i> ${esc(t('CriarDoZero'))}</button>
      </div>
      ${aba === 'elenco' ? this.htmlDoElenco() : this.htmlDaGaleria()}`;
  }

  htmlDoLimite() {
    const lista = parceirosDe(this.ator);
    const limite = limiteDe(this.ator);
    const plano = planoDe(this.ator, lista);
    this.plano = plano;
    const vagas = [];
    for (const p of plano.ativos.filter((x) => x.contaNoLimite !== false)) {
      for (let i = 0; i < (Number(p.peso) || 1); i++) vagas.push(p);
    }
    const bolas = Array.from({ length: Math.max(limite.total, vagas.length) }, (_, i) => {
      const p = vagas[i];
      return p ? `<span class="t20g-parc-vaga ocupada" data-tooltip="${esc(p.nome)}"><img src="${esc(p.img)}" alt=""></span>`
        : `<span class="t20g-parc-vaga" data-tooltip="${esc(t('VagaLivre'))}"></span>`;
    }).join('');
    const conta = [t('LimiteBase', { valor: limite.base }), ...limite.fontes.map((f) => `${f.nome}: +${f.extra}`),
      ...(limite.ajuste ? [t('LimiteAjuste', { valor: limite.ajuste > 0 ? `+${limite.ajuste}` : limite.ajuste })] : [])].join('. ');
    const ajuste = game.user.isGM ? `<span class="t20g-parc-ajuste">
        <button type="button" data-acao="limite" data-valor="-1" data-tooltip="${esc(t('LimiteMenos'))}" aria-label="${esc(t('LimiteMenos'))}"><i class="fa-solid fa-minus"></i></button>
        <button type="button" data-acao="limite" data-valor="1" data-tooltip="${esc(t('LimiteMais'))}" aria-label="${esc(t('LimiteMais'))}"><i class="fa-solid fa-plus"></i></button></span>` : '';
    return `<div class="t20g-parc-limites" data-tooltip="${esc(conta)}">
        <div class="t20g-parc-vagas">${bolas}</div>
        <div><b>${esc(t('EmCenaDe', { atual: plano.ocupado, total: limite.total }))}</b><small>${esc(t('EmCenaApoio'))}</small></div>${ajuste}
      </div>`;
  }

  htmlDoElenco() {
    const lista = parceirosDe(this.ator);
    if (!lista.length) {
      return `<div class="t20g-parc-vazio"><i class="fa-solid fa-paw"></i><b>${esc(t('VazioTitulo'))}</b><p>${esc(t('VazioTexto'))}</p>
        <button type="button" class="t20g-btn t20g-btn--primario" data-acao="aba" data-valor="galeria"><i class="fa-solid fa-book-open"></i> ${esc(t('VerGaleria'))}</button></div>`;
    }
    const ordem = [...lista].sort((a, b) => Number(!!b.emCena) - Number(!!a.emCena));
    return `<div class="t20g-parc-elenco" data-rola="elenco">${ordem.map((p) => this.htmlDoCartao(p, lista)).join('')}</div>`;
  }

  htmlDoCartao(p, lista) {
    const plano = this.plano;
    const ativo = plano.ativos.some((x) => x.id === p.id);
    const sobra = plano.alemDoLimite.some((x) => x.id === p.id);
    const sugerido = nivelSugerido(p.evolucao, contextoDeEvolucao(this.ator));
    const chips = [
      ...p.tipos.map((tipo) => chip(rotuloTipo(tipo))),
      p.contaNoLimite === false ? chip(t('ForaDoLimite'), { dica: t('ForaDoLimiteDica') }) : '',
      sobra ? chip(t('AlemDoLimite'), { classe: 't20g-chip--aviso', icone: 'fa-triangle-exclamation', dica: t('AlemDoLimiteDica') }) : '',
      p.emprestadoPara ? chip(t('ComFulano', { nome: p.emprestadoPara.nome }), { classe: 't20g-chip--accent', icone: 'fa-hand-holding-hand' }) : '',
      p.emprestadoDe ? chip(t('DeFulano', { nome: p.emprestadoDe.nome }), { classe: 't20g-chip--accent', icone: 'fa-hand-holding-hand' }) : '',
      escolhasPendentes(p).length ? `<button type="button" class="t20g-chip t20g-chip--aviso" data-acao="editar" data-id="${esc(p.id)}"><i class="fa-solid fa-circle-question"></i>${esc(t('FaltaEscolher'))}</button>` : '',
      sugerido !== null && sugerido > p.nivel ? `<button type="button" class="t20g-chip t20g-chip--sucesso" data-acao="nivel" data-valor="${sugerido}" data-id="${esc(p.id)}"><i class="fa-solid fa-arrow-up"></i>${esc(t('JaPodeSer', { nivel: rotuloNivel(sugerido).toLowerCase() }))}</button>` : ''
    ].join('');

    const linhas = detalharBeneficios(this.ator, p, lista, plano).map((b) => {
      const usos = b.usos ? `<button type="button" class="t20g-parc-usos ${b.usos.gasto ? 'gasto' : ''}" data-acao="devolver-uso" data-id="${esc(p.id)}" data-ben="${esc(b.id)}"
            data-tooltip="${esc(b.usos.dica)}" ${b.usos.gasto ? '' : 'disabled'}>${b.usos.restam}/${b.usos.total}</button>` : '';
      const usar = b.usavel
        ? `<button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="usar" data-id="${esc(p.id)}" data-ben="${esc(b.id)}" ${b.usos?.gasto ? 'disabled' : ''}>${esc(t('Usar'))}</button>` : '';
      return `<li class="${b.vale ? '' : 'apagado'}"><i class="${b.icone}"></i>
        <span>${esc(b.texto)}${b.nota ? ` <em>${esc(b.nota)}</em>` : ''}</span>${usos}${usar}</li>`;
    }).join('');

    const naoMontavel = p.montaria && p.nivel < (p.montaria.desde ?? 0);
    const montaria = p.montaria && p.emCena && !p.emprestadoPara && !naoMontavel
      ? `<button type="button" class="t20g-btn t20g-btn--pequeno ${p.montado ? 'ligado' : ''}" data-acao="montar" data-id="${esc(p.id)}">
          <i class="fa-solid fa-horse-saddle"></i> ${esc(t(p.montado ? 'Desmontar' : 'Montar'))}</button>
        ${p.montado && !this.treinado(p.montaria.pericia) ? `<button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="guiar" data-id="${esc(p.id)}"
          data-tooltip="${esc(t('GuiarDica'))}"><i class="fa-solid fa-dice-d20"></i> ${esc(t('Guiar'))}</button>` : ''}` : '';
    const preso = !!p.emprestadoPara;
    const vulneravel = regraLigada() ? `<div class="t20g-parc-vulneravel">${chave('vulneravel', p.vulneravel, t('Vuln.Vulneravel'), { id: p.id, dica: t('Vuln.VulneravelDica') })}
        ${p.vulneravel ? caixa('ferido', p.id, p.ferido, t('Vuln.ferido')) + caixa('morto', p.id, p.morto, t('Vuln.morto')) : ''}</div>` : '';
    return `<article class="t20g-parc-cartao ${ativo ? 'ativo' : ''} ${sobra ? 'sobra' : ''} ${p.morto ? 'morto' : ''}" data-parceiro="${esc(p.id)}">
        <div class="t20g-parc-retrato"><img src="${esc(p.img)}" alt=""></div>
        <div class="t20g-parc-cabeca">
          <h3>${esc(p.nome)}</h3><div class="t20g-parc-chips">${chips}</div>
          ${p.semNivel ? '' : seletorDeNivel(p.nivel, { pill: `nivel-${p.id}`, id: p.id })}
        </div>
        <ul class="t20g-parc-beneficios">${linhas || `<li class="apagado"><span>${esc(p.nota || t('SemBeneficio'))}</span></li>`}</ul>
        ${vulneravel}
        <footer>
          ${preso ? `<button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="devolver" data-id="${esc(p.id)}"><i class="fa-solid fa-rotate-left"></i> ${esc(t('ChamarDeVolta'))}</button>`
    : chave('cena', p.emCena, t('EmCena'), { id: p.id, presa: p.morto })}
          ${montaria}<span class="t20g-parc-espaco"></span>
          ${sobra ? botao('priorizar', p.id, 'fa-arrow-up-to-line', t('Priorizar')) : ''}
          ${p.emprestadoDe ? botao('devolver', p.id, 'fa-rotate-left', t('Devolver')) : `
            ${p.emCena && !preso ? botao('passar', p.id, 'fa-hand-holding-hand', t('Passar')) : ''}
            ${botao('editar', p.id, 'fa-pen', t('Editar'))}
            ${preso ? '' : botao('remover', p.id, 'fa-trash', t('Remover'), 't20g-parc-perigo')}`}
        </footer>
      </article>`;
  }

  modelos() {
    return [...PRESETS, ...modelosGuardados()];
  }

  htmlDaGaleria() {
    const { escolhido, nivel, busca } = this.estado;
    const modelos = this.modelos();
    const temMeus = modelos.some((m) => m.grupo === 'meus');
    const grupos = ['todos', ...GRUPOS, ...(temMeus ? ['meus'] : [])];
    const grupo = grupos.includes(this.estado.grupo) ? this.estado.grupo : 'todos';
    const visiveis = modelos.filter((m) => grupo === 'todos' || m.grupo === grupo).sort((a, b) => a.nome.localeCompare(b.nome));
    const atual = visiveis.find((m) => m.id === escolhido) ?? visiveis[0];
    const texto = (m) => semAcento([m.nome, ...m.tipos.map(rotuloTipo), m.fonte, LIVROS[m.fonte?.split(' ')[0]] ?? '',
      ...(m.beneficios ?? []).map((b) => descreverBeneficio(b, 2))].join(' '));
    return `<div class="t20g-parc-galeria">
        <div class="t20g-parc-filtros">
          <label class="t20g-parc-busca"><i class="fa-solid fa-magnifying-glass"></i>
            <input type="search" class="t20g-campo" data-busca value="${esc(busca)}" placeholder="${esc(t('Buscar'))}" aria-label="${esc(t('Buscar'))}"></label>
          <div class="t20g-parc-seletor" data-pill="grupo" role="tablist">${grupos.map((g) => `<button type="button" role="tab" aria-selected="${g === grupo}"
            class="${g === grupo ? 'ativo' : ''}" data-acao="grupo" data-valor="${g}">${esc(t(`Grupo.${g}`))}</button>`).join('')}</div>
        </div>
        <div class="t20g-parc-grade" data-rola="grade">
          ${visiveis.map((m) => `<button type="button" class="t20g-parc-peca ${m.id === atual?.id ? 'ativo' : ''}" data-acao="escolher" data-valor="${esc(m.id)}" data-texto="${esc(texto(m))}">
              <img src="${esc(m.img)}" alt="" loading="lazy"><span><b>${esc(m.nome)}</b><small>${esc([m.tipos.map(rotuloTipo).join(', '), m.fonte].filter(Boolean).join(' · '))}</small></span></button>`).join('')}
          <p class="t20g-parc-nada" hidden>${esc(t('NadaEncontrado'))}</p>
        </div>
        ${atual ? this.htmlDoDetalhe(atual, nivel) : '<aside class="t20g-parc-detalhe"></aside>'}
      </div>`;
  }

  htmlDoDetalhe(m, nivel) {
    const livro = LIVROS[m.fonte?.split(' ')[0]];
    const niveis = m.semNivel ? [0] : [0, 1, 2];
    const colunas = niveis.map((n) => {
      const linhas = (m.beneficios ?? []).map((b) => descreverBeneficio(b, n)).filter(Boolean);
      return `<section class="${n === nivel || m.semNivel ? 'ativo' : ''}">${m.semNivel ? '' : `<h4>${esc(rotuloNivel(n))}</h4>`}
        <ul>${linhas.map((l) => `<li>${esc(l)}</li>`).join('') || `<li>${esc(t('SemBeneficio'))}</li>`}</ul></section>`;
    }).join('');
    return `<aside class="t20g-parc-detalhe">
        <header><img src="${esc(m.img)}" alt=""><div><h3>${esc(m.nome)}</h3>
          <small>${esc([m.tipos.map(rotuloTipo).join(', '), m.montaria ? t('Tamanho', { tamanho: game.i18n.localize(CONFIG.T20.actorSizes[m.montaria.tamanho] ?? '') }) : ''].filter(Boolean).join(' · '))}</small>
          ${livro ? `<small>${esc(t('Pagina', { livro, pagina: m.fonte.split(' ')[1] }))}</small>` : ''}</div></header>
        <div class="t20g-parc-niveis" data-rola="detalhe">${m.nota ? `<p class="t20g-parc-nota"><i class="fa-solid fa-circle-info"></i> ${esc(m.nota)}</p>` : ''}${colunas}</div>
        <footer>${m.semNivel ? '' : seletorDeNivel(nivel, { pill: 'nivel-novo', acao: 'nivel-novo' })}
          <div class="t20g-parc-botoes"><button type="button" class="t20g-btn t20g-btn--primario" data-acao="adicionar" data-id="${esc(m.id)}"><i class="fa-solid fa-plus"></i> ${esc(t('Adicionar'))}</button>
          <button type="button" class="t20g-btn" data-acao="personalizar" data-id="${esc(m.id)}"><i class="fa-solid fa-pen"></i> ${esc(t('Personalizar'))}</button>
          ${m.grupo === 'meus' && (!m.doMundo || game.user.isGM) ? botao('apagar-modelo', m.id, 'fa-trash', t('ApagarModelo'), 't20g-parc-perigo') : ''}</div></footer>
      </aside>`;
  }

  _replaceHTML(html, conteudo) {
    const rolagens = [...conteudo.querySelectorAll('[data-rola]')].map((el) => [el.dataset.rola, el.scrollTop]);
    conteudo.innerHTML = html;
    for (const [nome, topo] of rolagens) { const el = conteudo.querySelector(`[data-rola="${nome}"]`); if (el) el.scrollTop = topo; }
  }

  async _onRender(contexto, opcoes) {
    await super._onRender(contexto, opcoes);
    deslizar(this.element, this.pills);
    this.filtrar();
  }

  async _onFirstRender(contexto, opcoes) {
    await super._onFirstRender(contexto, opcoes);
    this.element.addEventListener('click', (ev) => {
      const alvo = ev.target.closest('[data-acao]');
      if (alvo && !alvo.disabled) this.agir(alvo.dataset).catch(registrarErro('mexer nos parceiros'));
    });
    this.element.addEventListener('input', (ev) => {
      if (!ev.target.matches('[data-busca]')) return;
      this.estado.busca = ev.target.value;
      this.filtrar();
    });
    const redesenhar = foundry.utils.debounce(() => { if (this.rendered) this.render(); }, 60);
    const doAtor = (a) => a?.uuid === this.ator.uuid;
    this.ganchos = [
      ['updateActor', (a) => doAtor(a) && redesenhar()],
      ['createItem', (i) => doAtor(i.actor) && redesenhar()], ['deleteItem', (i) => doAtor(i.actor) && redesenhar()],
      ['updateCombat', redesenhar], ['deleteCombat', redesenhar],
      ['deleteActor', (a) => doAtor(a) && this.close()]
    ].map(([nome, fn]) => [nome, Hooks.on(nome, fn)]);
  }

  _onClose(opcoes) {
    super._onClose(opcoes);
    for (const [nome, id] of this.ganchos ?? []) Hooks.off(nome, id);
  }

  /** A busca só esconde peças: não redesenha, então o cursor não sai do campo. */
  filtrar() {
    const grade = this.element.querySelector('.t20g-parc-grade');
    if (!grade) return;
    const palavras = semAcento(this.estado.busca).split(/\s+/).filter(Boolean);
    let achou = 0;
    for (const peca of grade.querySelectorAll('.t20g-parc-peca')) {
      peca.hidden = !palavras.every((p) => peca.dataset.texto.includes(p));
      if (!peca.hidden) achou++;
    }
    grade.querySelector('.t20g-parc-nada').hidden = achou > 0;
  }

  /* ─── Ações ─────────────────────────────────────────────────────────── */

  treinado(pericia = 'cava') {
    return Number(this.ator.system?.pericias?.[pericia]?.treinado) > 0 || this.ator.system?.pericias?.[pericia]?.treinado === true;
  }

  async agir({ acao, id, valor, ben }) {
    const ator = this.ator;
    const p = id ? parceiroDe(ator, id) : null;
    switch (acao) {
      case 'aba': this.estado.aba = valor; return this.render();
      case 'grupo': this.estado.grupo = valor; return this.render();
      case 'escolher': this.estado.escolhido = valor; return this.render();
      case 'nivel-novo': this.estado.nivel = Number(valor); return this.render();
      case 'criar': return abrirEditor(ator, null, { aoSalvar: this.irAoElenco });
      case 'personalizar': return abrirEditor(ator, this.novoDoModelo(id), { novo: true, aoSalvar: this.irAoElenco });
      case 'adicionar': return this.adicionar(id);
      case 'apagar-modelo': return confirmar(t('ApagarModelo'), t('ApagarModeloTexto')).then((sim) => sim && apagarModelo(id).then(() => this.render()));
      case 'limite': return ajustarLimite(ator, (Number(ator.getFlag(MODULE_ID, 'parceirosAjuste')) || 0) + Number(valor));
      case 'nivel': return atualizar(ator, id, { nivel: Number(valor) });
      case 'cena': return porEmCena(ator, id, !p.emCena);
      case 'regra': return game.settings.set(MODULE_ID, REGRA, !regraLigada());
      case 'vulneravel': return atualizar(ator, id, { vulneravel: !p.vulneravel });
      case 'ferido': case 'morto': return marcarFerimento(ator, id, { [acao]: !p[acao] });
      case 'priorizar': return priorizar(ator, id);
      case 'montar': return alternarMontaria(ator, id);
      case 'guiar': return ator.rollPericia(p.montaria.pericia ?? 'cava', {});
      case 'editar': return abrirEditor(ator, p);
      case 'remover': return (await confirmar(t('Remover'), t('RemoverTexto', { nome: p.nome }))) ? remover(ator, id) : null;
      case 'passar': return this.passar(p);
      case 'devolver': return this.devolver(p);
      case 'usar': return usarBeneficio(ator, id, ben);
      case 'devolver-uso': return devolverUso(ator, { id, beneficio: ben });
      default: return null;
    }
  }

  irAoElenco = () => { this.estado.aba = 'elenco'; if (this.rendered) this.render(); };

  novoDoModelo(id) {
    const modelo = this.modelos().find((m) => m.id === id);
    const nivel = modelo.semNivel ? 0 : Math.max(this.estado.nivel, modelo.nivelInicial ?? 0);
    return parceiroDoModelo(modelo, { nivel });
  }

  async adicionar(id) {
    const novo = this.novoDoModelo(id);
    // Sem benefício ou com escolha a fazer, o editor abre para completar.
    if (!novo.beneficios.length || escolhasPendentes(novo).length) return abrirEditor(this.ator, novo, { novo: true, aoSalvar: this.irAoElenco });
    const plano = planoDe(this.ator);
    const cabe = novo.contaNoLimite === false || plano.ocupado + (Number(novo.peso) || 1) <= limiteDe(this.ator).total;
    this.estado.aba = 'elenco';
    await adicionar(this.ator, { ...novo, emCena: cabe });
    return this.render();
  }

  /** Quem pode receber: aliados na cena, do mais perto para o mais longe, e os personagens da mesa. */
  destinos() {
    const meu = this.ator.getActiveTokens?.()[0];
    const vistos = new Map();
    for (const tk of canvas?.ready ? canvas.tokens.placeables : []) {
      const a = tk.actor;
      if (!a || a.uuid === this.ator.uuid || !['character', 'npc', 'simple'].includes(a.type) || !tk.visible) continue;
      if (meu && tk.document.disposition !== meu.document.disposition) continue;
      const distancia = meu ? canvas.grid.measurePath([meu.center, tk.center]).distance : null;
      if (!vistos.has(a.uuid)) vistos.set(a.uuid, { ator: a, distancia });
    }
    for (const u of game.users) {
      const a = u.character;
      if (a && a.uuid !== this.ator.uuid && !vistos.has(a.uuid)) vistos.set(a.uuid, { ator: a, distancia: null });
    }
    return [...vistos.values()].sort((x, y) => (x.distancia ?? 1e9) - (y.distancia ?? 1e9));
  }

  async passar(p) {
    const destinos = this.destinos();
    if (!destinos.length) return ui.notifications.warn(t('SemDestino'));
    const linhas = destinos.map(({ ator, distancia }, i) => {
      const ades = this.ator.system?.pericias?.ades?.treinado; // quem passa é que precisa (LB p. 260)
      const avisos = [
        distancia !== null && distancia > DISTANCIA_CURTA ? chip(t('Longe', { metros: Math.round(distancia * 10) / 10 }), { classe: 't20g-chip--aviso' }) : '',
        p.animal && !ades ? chip(t('SemAdestramento'), { classe: 't20g-chip--aviso', dica: t('SemAdestramentoDica') }) : ''
      ].join('');
      return `<label class="t20g-parc-destino"><input type="radio" name="destino" value="${esc(ator.uuid)}" ${i ? '' : 'checked'}>
        <img src="${esc(ator.img)}" alt=""><b>${esc(ator.name)}</b>${avisos}</label>`;
    }).join('');
    const uuid = await foundry.applications.api.DialogV2.prompt({
      window: { title: t('PassarTitulo', { nome: p.nome }), icon: 'fa-solid fa-hand-holding-hand' }, classes: ['t20g-ui', 't20g-parceiros'],
      position: { width: 420 },
      content: `<p class="t20g-apoio">${esc(t('PassarTexto'))}</p><div class="t20g-parc-destinos">${linhas}</div>`,
      ok: { label: t('Passar'), callback: (_ev, b) => b.form.elements.destino.value }, rejectClose: false
    }).catch(() => null);
    if (!uuid) return null;
    return api().passar(this.ator, p.id, await fromUuid(uuid));
  }

  async devolver(p) {
    if (p.emprestadoDe) return api().devolver(await fromUuid(p.emprestadoDe.uuid), p.id, this.ator);
    return api().devolver(this.ator, p.id, await fromUuid(p.emprestadoPara.uuid));
  }
}

/** Pergunta para quem passar (ou devolve, se já está com outra pessoa), sem abrir a janela. */
export async function passarPerguntando(ator, id) {
  const p = parceiroDe(ator, id);
  if (!p) return null;
  const app = new ParceirosApp(ator);
  return p.emprestadoDe || p.emprestadoPara ? app.devolver(p) : app.passar(p);
}

const abertas = new Map();

/** A regra mudou: as janelas abertas acompanham. */
export const redesenharJanelas = () => { for (const app of abertas.values()) if (app.rendered) app.render(); };

export function abrirParceiros(ator) {
  const doc = ator?.actor ?? ator;
  if (!doc) return null;
  const aberta = abertas.get(doc.uuid);
  if (aberta?.rendered) { aberta.bringToFront(); return aberta; }
  const app = new ParceirosApp(doc);
  abertas.set(doc.uuid, app);
  app.render(true);
  return app;
}

