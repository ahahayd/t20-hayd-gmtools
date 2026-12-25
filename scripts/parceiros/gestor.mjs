/**
 * "Gerenciar parceiros", na aba Mestre da Ficha do Grupo: de um lado a reserva
 * do Mestre e a galeria de prontos; do outro, os personagens. Arrastar troca de
 * dono; com Ctrl, entrega uma cópia. O botão de mover faz o mesmo sem arrastar.
 */

import { deslizar } from './deslizar.mjs';
import { detalharParceiros, dicaDe, situacaoDe, vagasDe } from './detalhes.mjs';
import { abrirEditor } from './editor.mjs';
import { nivelDoAtor, parceiroDe, porEmCena, substituir } from './estado.mjs';
import { abrirParceiros, botao, chave, chip, confirmar, seletorDeNivel } from './janela.mjs';
import { modelosGuardados } from './modelos.mjs';
import { PRESETS, parceiroDoModelo } from './presets.mjs';
import { registrarErro } from './registro.mjs';
import { escolhasPendentes } from './regras.mjs';
import { NA_RESERVA, apagarDe, entregar, gravarNaReserva, moverParceiro, parceirosDaReserva } from './reserva.mjs';
import { beneficiosNoNivel, descreverBeneficio, esc, rotuloNivel, rotuloTipo, t } from './texto.mjs';

/** Origem das peças da galeria: arrastar uma cria um parceiro novo. */
const DA_GALERIA = 'galeria';
const TIPO = 't20gParceiro';

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const copiando = (ev) => ev.ctrlKey || ev.metaKey || ev.altKey;
const lugarDe = (nome) => (nome === NA_RESERVA ? NA_RESERVA : fromUuidSync(nome));
const nomeDoLugar = (lugar) => (lugar === NA_RESERVA ? NA_RESERVA : lugar.uuid);

/** O parceiro da reserva no mesmo formato dos que estão numa ficha. */
const detalharGuardado = (p) => ({
  ...p, rotuloNivel: p.semNivel ? '' : rotuloNivel(p.nivel), rotuloTipos: p.tipos.map(rotuloTipo).join(', '),
  beneficios: beneficiosNoNivel(p)
});

class GestorParceirosApp extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes: ['t20g-ui', 't20g-parceiros', 't20g-parc-gestor'],
    window: { icon: 'fa-solid fa-paw', resizable: true },
    position: { width: 1040, height: 720 }
  };

  constructor(grupo) {
    super({ id: `t20g-gestor-parceiros-${grupo.id}` });
    this.grupo = grupo;
    this.pills = new Map();
    this.estado = { aba: 'salvos', busca: '', nivel: 0 };
    this.redesenhar = foundry.utils.debounce(() => { if (this.rendered) this.render(); }, 60);
  }

  get title() { return t('Gestor.Titulo', { nome: this.grupo.nome }); }

  /** Redesenhar no meio de um arrasto tiraria a peça da mão de quem arrasta. */
  render(...args) {
    if (this.arrasto) { this.atrasado = true; return Promise.resolve(this); }
    return super.render(...args);
  }

  /* ─── Desenho ───────────────────────────────────────────────────────── */

  async _renderHTML() {
    const { aba, busca, nivel } = this.estado;
    const salvos = aba === 'salvos';
    const membros = this.grupo.membros();
    this.membros = new Set(membros.map((a) => a.uuid));
    const campo = t(salvos ? 'Gestor.BuscarSalvos' : 'Buscar');
    return `<section class="t20g-parc-banco" data-solta="${NA_RESERVA}">
        <div class="t20g-parc-seletor" data-pill="aba" role="tablist">${[['salvos', 'fa-box-archive', 'Gestor.Salvos'], ['galeria', 'fa-book-open', 'Gestor.Galeria']]
    .map(([a, icone, rotulo]) => `<button type="button" role="tab" aria-selected="${a === aba}" class="${a === aba ? 'ativo' : ''}" data-acao="aba" data-valor="${a}">
            <i class="fa-solid ${icone}"></i> ${esc(t(rotulo))}</button>`).join('')}</div>
        <label class="t20g-parc-busca"><i class="fa-solid fa-magnifying-glass"></i>
          <input type="search" class="t20g-campo" data-busca value="${esc(busca)}" placeholder="${esc(campo)}" aria-label="${esc(campo)}"></label>
        ${salvos ? '' : seletorDeNivel(nivel, { pill: 'nivel', acao: 'nivel-novo' })}
        <div class="t20g-parc-pilha" data-rola="${aba}">${salvos ? this.htmlDaReserva() : this.htmlDaGaleria()}
          <p class="t20g-parc-nada" hidden>${esc(t('NadaEncontrado'))}</p></div>
        ${salvos ? `<button type="button" class="t20g-btn" data-acao="criar"><i class="fa-solid fa-plus"></i> ${esc(t('CriarDoZero'))}</button>` : ''}
      </section>
      <section class="t20g-parc-mesa">
        <p class="t20g-apoio"><i class="fa-solid fa-hand"></i> ${esc(t('Gestor.Dica'))}</p>
        <div class="t20g-parc-membros" data-rola="mesa">${membros.map((a) => this.htmlDoMembro(a)).join('')
          || `<div class="t20g-parc-vazio"><i class="fa-solid fa-users-slash"></i><p>${esc(t('Gestor.SemMembros'))}</p></div>`}</div>
      </section>`;
  }

  htmlDaReserva() {
    const lista = parceirosDaReserva().sort((a, b) => a.nome.localeCompare(b.nome));
    if (lista.length) return lista.map((p) => this.htmlDaPeca(detalharGuardado(p), NA_RESERVA)).join('');
    return `<div class="t20g-parc-vazio"><i class="fa-solid fa-box-archive"></i><b>${esc(t('Gestor.ReservaVazia'))}</b><p>${esc(t('Gestor.ReservaVaziaTexto'))}</p></div>`;
  }

  modelos() { return [...modelosGuardados(), ...PRESETS]; }

  htmlDaGaleria() {
    const meu = (m) => Number(m.grupo === 'meus');
    return this.modelos().sort((a, b) => meu(b) - meu(a) || a.nome.localeCompare(b.nome)).map((m) => {
      const nivel = this.nivelDe(m);
      const linhas = (m.beneficios ?? []).map((b) => descreverBeneficio(b, nivel)).filter(Boolean);
      const tipos = m.tipos.map(rotuloTipo).join(', ');
      return this.htmlDaPeca({
        ...m, nivel, rotuloNivel: '', rotuloTipos: [tipos, m.fonte].filter(Boolean).join(' · '), beneficios: linhas.map((texto) => ({ texto }))
      }, DA_GALERIA);
    }).join('');
  }

  nivelDe(modelo) { return modelo.semNivel ? 0 : Math.max(this.estado.nivel, modelo.nivelInicial ?? 0); }

  htmlDoMembro(ator) {
    const vagas = vagasDe(ator);
    const pecas = detalharParceiros(ator).map((p) => this.htmlDaPeca(p, ator.uuid)).join('');
    const abrir = t('Gestor.AbrirDe', { nome: ator.name });
    return `<article class="t20g-parc-membro" data-solta="${esc(ator.uuid)}">
        <header><img src="${esc(ator.img)}" alt="">
          <button type="button" class="t20g-parc-nome" data-acao="abrir" data-origem="${esc(ator.uuid)}" data-tooltip="${esc(abrir)}">${esc(ator.name)}</button>
          ${ator.type === 'character' ? `<small>${esc(game.i18n.localize('THM.Level'))} ${nivelDoAtor(ator)}</small>` : ''}
          ${chip(t('EmCenaDe', { atual: vagas.ocupadas, total: vagas.total }), { dica: t('EmCenaApoio') })}</header>
        <div class="t20g-parc-pilha">${pecas}<p class="t20g-parc-solte t20g-parc-solte--dentro">${esc(t('Gestor.SolteAqui'))}</p></div>
      </article>`;
  }

  htmlDaPeca(p, origem) {
    const naFicha = origem !== NA_RESERVA && origem !== DA_GALERIA;
    const procura = semAcento([p.nome, p.rotuloTipos, ...p.beneficios.map((b) => b.texto)].join(' '));
    const onde = !naFicha ? '' : p.ativo ? (p.emprestadoDe ? t('DeFulano', { nome: p.emprestadoDe.nome }) : '') : situacaoDe(p);
    const apoio = [p.rotuloNivel, onde || p.rotuloTipos].filter(Boolean).join(' · ');
    const selo = p.morto ? 'fa-skull' : p.ferido ? 'fa-heart-crack' : '';
    const dica = naFicha ? dicaDe(p) : `<div class="t20g-parc-dica"><strong>${esc(p.nome)}</strong><ul>${p.beneficios.map((b) => `<li>${esc(b.texto)}</li>`).join('')}</ul></div>`;
    const acoes = [
      naFicha && !p.emprestadoPara ? chave('cena', p.emCena, '', { id: p.id, dica: t('EmCena'), presa: p.morto }) : '',
      botao('mover', p.id, origem === DA_GALERIA ? 'fa-share' : 'fa-right-left', t(origem === DA_GALERIA ? 'Gestor.Entregar' : 'Gestor.Mover')),
      origem === DA_GALERIA || p.emprestadoDe || p.emprestadoPara ? '' : botao('editar', p.id, 'fa-pen', t('Editar')),
      origem === DA_GALERIA ? '' : botao('apagar', p.id, 'fa-trash', t('Remover'), 't20g-parc-perigo')
    ].join('');
    return `<div class="t20g-parc-peca t20g-parc-peca--solta ${p.ativo ? 'em-cena' : ''} ${p.morto ? 'morto' : ''}" draggable="true"
        data-origem="${esc(origem)}" data-id="${esc(p.id)}" data-texto="${esc(procura)}">
        <span class="t20g-parc-rosto" data-tooltip-html="${esc(dica)}"><img src="${esc(p.img)}" alt="" loading="lazy" draggable="false">${selo ? `<i class="fa-solid ${selo}"></i>` : ''}</span>
        <span class="t20g-parc-quem"><b>${esc(p.nome)}</b><small>${esc(apoio)}</small></span>${acoes}</div>`;
  }

  _replaceHTML(html, conteudo) {
    const rolagens = [...conteudo.querySelectorAll('[data-rola]')].map((el) => [el.dataset.rola, el.scrollTop]);
    const busca = conteudo.contains(document.activeElement) && document.activeElement.matches('[data-busca]') ? document.activeElement.selectionEnd : null;
    conteudo.innerHTML = html;
    for (const [nome, topo] of rolagens) { const el = conteudo.querySelector(`[data-rola="${nome}"]`); if (el) el.scrollTop = topo; }
    if (busca !== null) { const el = conteudo.querySelector('[data-busca]'); el.focus(); el.setSelectionRange(busca, busca); }
  }

  async _onRender(contexto, opcoes) {
    await super._onRender(contexto, opcoes);
    deslizar(this.element, this.pills);
    this.filtrar();
    this.mostrarChegada();
  }

  /** Quem acabou de mudar de lugar pisca uma vez, para o olho achar. */
  mostrarChegada() {
    if (!this.chegou) return;
    const { id, lugar } = this.chegou;
    const peca = [...this.element.querySelectorAll('.t20g-parc-peca')].find((el) => el.dataset.id === id && el.dataset.origem === lugar);
    if (!peca) return;
    this.chegou = null;
    peca.scrollIntoView({ block: 'nearest' });
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) peca.classList.add('chegou');
  }

  filtrar() {
    const pilha = this.element.querySelector('.t20g-parc-banco .t20g-parc-pilha');
    const pecas = [...pilha.querySelectorAll('.t20g-parc-peca')];
    const palavras = semAcento(this.estado.busca).split(/\s+/).filter(Boolean);
    for (const peca of pecas) peca.hidden = !palavras.every((p) => peca.dataset.texto.includes(p));
    pilha.querySelector('.t20g-parc-nada').hidden = !pecas.length || pecas.some((p) => !p.hidden);
  }

  /* ─── Cliques e arrasto ─────────────────────────────────────────────── */

  async _onFirstRender(contexto, opcoes) {
    await super._onFirstRender(contexto, opcoes);
    const el = this.element;
    el.addEventListener('click', (ev) => {
      const alvo = ev.target.closest('[data-acao]');
      if (!alvo || alvo.disabled) return;
      const origem = alvo.closest('[data-origem]')?.dataset.origem;
      this.agir({ ...alvo.dataset, origem }).catch(registrarErro('gerenciar os parceiros'));
    });
    el.addEventListener('input', (ev) => {
      if (!ev.target.matches('[data-busca]')) return;
      this.estado.busca = ev.target.value;
      this.filtrar();
    });
    el.addEventListener('dragstart', (ev) => {
      const peca = ev.target.closest?.('.t20g-parc-peca');
      if (!peca) return;
      const { origem, id } = peca.dataset;
      this.arrasto = { type: TIPO, origem, id };
      ev.dataTransfer.setData('text/plain', JSON.stringify(this.arrasto));
      ev.dataTransfer.effectAllowed = 'copyMove';
      game.tooltip.deactivate();
      peca.classList.add('arrastando');
      el.classList.add('arrastando');
    });
    el.addEventListener('dragover', (ev) => {
      const zona = ev.target.closest?.('[data-solta]');
      this.acender(zona);
      if (!zona) return;
      ev.preventDefault();
      if (this.arrasto) ev.dataTransfer.dropEffect = this.arrasto.origem === DA_GALERIA || copiando(ev) ? 'copy' : 'move';
    });
    el.addEventListener('dragleave', (ev) => { if (!el.contains(ev.relatedTarget)) this.acender(null); });
    el.addEventListener('drop', (ev) => {
      const zona = ev.target.closest?.('[data-solta]');
      if (!zona) return;
      ev.preventDefault();
      ev.stopPropagation();
      let dados = null;
      try { dados = JSON.parse(ev.dataTransfer.getData('text/plain')); } catch { /* não é nosso */ }
      const destino = zona.dataset.solta;
      const copiar = copiando(ev);
      this.soltarMao();
      this.receber(dados, destino, copiar).catch(registrarErro('mover o parceiro'));
    });
    el.addEventListener('dragend', () => this.soltarMao());
    const doGrupo = (a) => this.membros?.has(a?.uuid);
    this.ganchos = [
      ['updateActor', (a, m) => (doGrupo(a) || 'folder' in m) && this.redesenhar()],
      ['createItem', (i) => doGrupo(i.actor) && this.redesenhar()], ['deleteItem', (i) => doGrupo(i.actor) && this.redesenhar()],
      ['createActor', this.redesenhar], ['deleteActor', this.redesenhar], ['updateFolder', this.redesenhar]
    ].map(([nome, fn]) => [nome, Hooks.on(nome, fn)]);
  }

  _onClose(opcoes) {
    super._onClose(opcoes);
    this.arrasto = null;
    for (const [nome, id] of this.ganchos ?? []) Hooks.off(nome, id);
  }

  acender(zona) {
    for (const z of this.element.querySelectorAll('[data-solta].alvo')) if (z !== zona) z.classList.remove('alvo');
    if (zona && zona.dataset.solta !== this.arrasto?.origem) zona.classList.add('alvo');
  }

  soltarMao() {
    this.arrasto = null;
    this.acender(null);
    for (const x of [this.element, ...this.element.querySelectorAll('.arrastando')]) x.classList.remove('arrastando');
    if (this.atrasado) { this.atrasado = false; this.redesenhar(); }
  }

  async receber(dados, destino, copiar) {
    if (dados?.type === TIPO) return this.mover(dados.origem, dados.id, destino, copiar);
    const ator = dados?.type === 'Actor' ? await fromUuid(dados.uuid) : null;
    if (!ator) return ui.notifications.warn(t('Gestor.SoAtor'));
    // Um NPC da campanha vira parceiro: nome e retrato prontos, falta dizer o que ele faz.
    return this.editarNovo({ nome: ator.name, img: ator.img }, destino);
  }

  editarNovo(parceiro, destino) {
    return abrirEditor(null, parceiro, { novo: true, gravar: (p) => this.por(p, destino) });
  }

  por(parceiro, destino) {
    this.anunciar(parceiro.id, destino);
    return entregar(parceiro, lugarDe(destino));
  }

  anunciar(id, lugar) {
    this.chegou = { id, lugar };
    if (lugar === NA_RESERVA) Object.assign(this.estado, { aba: 'salvos', busca: '' });
  }

  async mover(origem, id, destino, copiar = false) {
    if (origem === DA_GALERIA) {
      const modelo = this.modelos().find((m) => m.id === id);
      const novo = parceiroDoModelo(modelo, { nivel: this.nivelDe(modelo) });
      // Sem benefício ou com escolha a fazer, o editor abre para completar.
      if (!novo.beneficios.length || escolhasPendentes(novo).length) return this.editarNovo(novo, destino);
      return this.por(novo, destino);
    }
    if (origem === destino && !copiar) return null;
    const copiaId = copiar ? foundry.utils.randomID() : '';
    this.anunciar(copiaId || id, destino);
    await moverParceiro(lugarDe(origem), id, lugarDe(destino), { copiaId });
    return this.render();
  }

  /* ─── Ações ─────────────────────────────────────────────────────────── */

  nomeDe(origem, id) {
    if (origem === DA_GALERIA) return this.modelos().find((m) => m.id === id)?.nome ?? '';
    return this.parceiro(origem, id)?.nome ?? '';
  }

  parceiro(origem, id) {
    return origem === NA_RESERVA ? parceirosDaReserva().find((p) => p.id === id) : parceiroDe(lugarDe(origem), id);
  }

  async agir({ acao, valor, id, origem }) {
    switch (acao) {
      case 'aba': Object.assign(this.estado, { aba: valor, busca: '' }); return this.render();
      case 'nivel-novo': this.estado.nivel = Number(valor); return this.render();
      case 'criar': return this.editarNovo(null, NA_RESERVA);
      case 'abrir': return abrirParceiros(lugarDe(origem));
      case 'cena': return porEmCena(lugarDe(origem), id, !this.parceiro(origem, id).emCena);
      case 'mover': return this.escolherDestino(origem, id);
      case 'editar': {
        const gravar = origem === NA_RESERVA ? gravarNaReserva : (p) => substituir(lugarDe(origem), p);
        return abrirEditor(null, this.parceiro(origem, id), { gravar });
      }
      case 'apagar': {
        const sim = await confirmar(t('Remover'), t('Gestor.ApagarTexto', { nome: this.nomeDe(origem, id) }));
        return sim ? apagarDe(lugarDe(origem), id) : null;
      }
      default: return null;
    }
  }

  async escolherDestino(origem, id) {
    const opcoes = [
      ...this.grupo.membros().map((a) => ({ valor: nomeDoLugar(a), nome: a.name, img: `<img src="${esc(a.img)}" alt="">` })),
      { valor: NA_RESERVA, nome: t('Gestor.NaReserva'), img: '<i class="fa-solid fa-box-archive"></i>' }
    ].filter((o) => o.valor !== origem);
    const daGaleria = origem === DA_GALERIA;
    const destino = await foundry.applications.api.DialogV2.prompt({
      window: { title: t(daGaleria ? 'Gestor.EntregarPara' : 'Gestor.MoverPara', { nome: this.nomeDe(origem, id) }), icon: 'fa-solid fa-right-left' },
      classes: ['t20g-ui', 't20g-parceiros'], position: { width: 420 },
      content: `<div class="t20g-parc-destinos">${opcoes.map((o, i) => `<label class="t20g-parc-destino"><input type="radio" name="destino" value="${esc(o.valor)}" ${i ? '' : 'checked'}>
        ${o.img}<b>${esc(o.nome)}</b></label>`).join('')}</div>`,
      ok: { label: t(daGaleria ? 'Gestor.Entregar' : 'Gestor.Mover'), callback: (_ev, b) => b.form.elements.destino.value }, rejectClose: false
    }).catch(() => null);
    return destino ? this.mover(origem, id, destino) : null;
  }
}

const abertas = new Map();

/** A reserva mudou (neste ou em outro cliente do Mestre). */
export const redesenharGestor = () => { for (const app of abertas.values()) app.redesenhar(); };

/** `grupo`: `{ id, nome, membros() }`, da Ficha do Grupo. */
export function abrirGestor(grupo) {
  if (!game.user.isGM) return null;
  const app = abertas.get(grupo.id)?.rendered ? abertas.get(grupo.id) : new GestorParceirosApp(grupo);
  abertas.set(grupo.id, app);
  if (app.rendered) app.bringToFront(); else app.render(true);
  return app;
}
