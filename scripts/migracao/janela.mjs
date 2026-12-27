/**
 * A janela da migração 13 → 14. No v13 prepara o mundo e guarda a fotografia;
 * no v14 mostra o que a migração do sistema deixou para trás, arruma e lista
 * as fichas que mudaram de número.
 */

import { ehV14 } from '../versao.mjs';
import { registrarErro } from '../parceiros/registro.mjs';
import { aplicarV13, aplicarV14, fichasDoMundo, planoV13, planoV14, tirarPrazo, todasAsFichas, tokensSoltos } from './aplicar.mjs';
import { apagarAreas, cenasComAreas, contarFormas } from './cenas.mjs';
import { compararFotos, fotografar, guardarFoto, lerFoto, rotulo } from './numeros.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const ID = 't20g-migracao';
const CHAVE = 'migracaoRevista';
const GRUPO = 15; // fichas por gravação
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.Migracao.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.Migracao.${chave}`));
const esc = (v) => foundry.utils.escapeHTML(String(v ?? ''));
const plural = (n, um, varios) => t(n === 1 ? um : varios, { n });

/** Junta os planos de cada ficha em grupos para a tela. */
function agrupar(planos, grupos) {
  const saida = grupos.map((g) => ({ ...g, total: 0, fichas: [] }));
  for (const plano of planos) {
    for (const g of saida) {
      const linhas = g.linhas(plano);
      if (!linhas.length) continue;
      g.total += linhas.length;
      g.fichas.push({ ator: plano.ator, token: plano.token, linhas });
    }
  }
  return saida.filter((g) => g.total);
}

const deQuem = ({ copia, item }) => (copia.name === item.name ? copia.name : t('DeItem', { efeito: copia.name, item: item.name }));

function comoDura({ cena, rodadas, segundos }) {
  if (cena) return t('PrazoCena');
  if (rodadas) return plural(rodadas, 'UmaRodada', 'NRodadas');
  if (segundos >= 86400) return plural(Math.round(segundos / 86400), 'UmDia', 'NDias');
  if (segundos >= 3600) return plural(Math.round(segundos / 3600), 'UmaHora', 'NHoras');
  return plural(Math.max(1, Math.round(segundos / 60)), 'UmMinuto', 'NMinutos');
}

const GRUPOS_V13 = [
  { id: 'Vinculos', icone: 'fa-link', linhas: (p) => p.vinculos.map(deQuem) },
  { id: 'Estados', icone: 'fa-toggle-off', linhas: (p) => p.estados.map(deQuem) },
  { id: 'Parados', icone: 'fa-ban', linhas: (p) => p.parados.map(({ item, original }) => deQuem({ copia: original, item })) },
  { id: 'Linhas', icone: 'fa-eye-slash', linhas: (p) => p.linhas.map(({ item, original }) => deQuem({ copia: original, item })) },
  { id: 'Prazos', icone: 'fa-hourglass-half', aviso: true, linhas: (p) => p.prazos.map(({ efeito, prazo }) => ({ texto: `${efeito.name} (${comoDura(prazo)})`, id: efeito._id })) },
  { id: 'Guardados', icone: 'fa-box', aviso: true, linhas: (p) => p.guardados.map(deQuem) }
];
const GRUPOS_V14 = [
  { id: 'Dobrados', icone: 'fa-clone', linhas: (p) => p.dobrados.map(deQuem) },
  { id: 'Alvos', icone: 'fa-crosshairs', linhas: (p) => p.alvos.map(deQuem) },
  { id: 'Nomes', icone: 'fa-signature', linhas: (p) => p.nomes.map(({ name }) => name) },
  { id: 'Antigos', icone: 'fa-clock-rotate-left', linhas: (p) => (p.antigos ? [plural(p.antigos, 'UmEfeito', 'NEfeitos')] : []) },
  { id: 'Guardados', icone: 'fa-box', aviso: true, linhas: (p) => p.guardados.map(deQuem) }
];

class MigracaoApp extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: ID, classes: ['t20g-ui', 't20g-migracao'],
    window: { icon: 'fa-solid fa-truck-arrow-right', resizable: true },
    position: { width: 720, height: 700 }
  };

  constructor() {
    super();
    this.estado = 'lendo'; // lendo → plano → gravando → feito
    this.feito = 0;
    this.abertas = new Set();
  }

  get title() { return t(ehV14() ? 'Titulo14' : 'Titulo13'); }

  async ler() {
    this.planos = [];
    const fichas = fichasDoMundo();
    if (ehV14()) {
      this.foto = await lerFoto();
      this.planos = [
        ...todasAsFichas().map(planoV14),
        ...tokensSoltos().map((token) => ({ ...planoV14(token.actor), token }))
      ].filter((p) => !p.vazio || (!p.token && p.guardados.length));
      this.numeros = compararFotos(this.foto, fichas);
    } else {
      this.planos = fichas.map(planoV13).filter((p) => !p.vazio || p.guardados.length || p.prazos.length);
    }
    this.estado = 'plano';
    if (this.rendered) await this.render();
  }

  get gravar() { return this.planos.filter((p) => !p.vazio); }

  get cenas() { return cenasComAreas(); }

  /* ─── Tela ─────────────────────────────────────────────────────── */

  async _renderHTML() {
    if (this.estado === 'lendo') return `<div class="t20g-vazio"><i class="fa-solid fa-spinner fa-spin"></i><p class="t20g-vazio__texto">${esc(t('Lendo'))}</p></div>`;
    const v14 = ehV14();
    const n = this.gravar.length;
    const corpo = this.estado === 'gravando' ? this.htmlAndamento() : `<div class="t20g-mig-corpo t20g-rola">${
      this.estado === 'feito' ? this.htmlFeito() : ''}${this.htmlGrupos(v14 ? GRUPOS_V14 : GRUPOS_V13)}${this.htmlAreas()}${v14 ? this.htmlNumeros() : ''}${
      !n && this.estado === 'plano' ? this.htmlNada() : ''}</div>`;
    const botao = this.estado === 'plano' && (n || !v14)
      ? `<button type="button" class="t20g-btn t20g-btn--primario" data-acao="gravar"><i class="fa-solid ${v14 ? 'fa-wand-magic-sparkles' : 'fa-camera'}"></i> ${esc(t(v14 ? 'Arrumar' : 'Preparar'))}</button>`
      : `<button type="button" class="t20g-btn t20g-btn--primario" data-acao="fechar" ${this.estado === 'gravando' ? 'disabled' : ''}><i class="fa-solid fa-check"></i> ${esc(t('Pronto'))}</button>`;
    return `<p class="t20g-apoio">${esc(t(v14 ? 'Dica14' : 'Dica13'))}</p>${corpo}<footer class="t20g-mig-pe">${botao}</footer>`;
  }

  htmlGrupos(modelos) {
    const planos = this.estado === 'feito' ? this.planos.map((p) => ({ ...p, vinculos: [], estados: [], parados: [], dobrados: [], alvos: [], nomes: [], antigos: 0 })) : this.planos;
    return agrupar(planos, modelos).map((g) => {
      const aberta = this.abertas.has(g.id);
      return `<details class="t20g-mig-grupo ${g.aviso ? 'aviso' : ''}" data-grupo="${g.id}" ${aberta ? 'open' : ''}>
        <summary><i class="fa-solid ${g.icone}"></i>
          <span><b>${esc(t(`${g.id}.Nome`))}</b><small>${esc(t(`${g.id}.Dica`))}</small></span>
          <span class="t20g-chip ${g.aviso ? 't20g-chip--aviso' : ''}">${g.total}</span>
          <i class="fa-solid fa-chevron-down t20g-mig-seta"></i></summary>
        <ul>${g.fichas.map(({ ator, token, linhas }) => `<li>${this.htmlFicha(ator, token)}
          ${this.htmlLinhas(linhas, ator)}</li>`).join('')}</ul>
      </details>`;
    }).join('');
  }

  /** Linha com `id` é um efeito com prazo: o clique tira o prazo dele. */
  htmlLinhas(linhas, ator) {
    if (typeof linhas[0] === 'string') return `<p>${linhas.map(esc).join(' <i class="fa-solid fa-circle t20g-mig-ponto"></i> ')}</p>`;
    return `<div class="t20g-mig-prazos">${linhas.map(({ texto, id }) => `<button type="button" class="t20g-mig-prazo" data-acao="tirar-prazo" data-uuid="${esc(ator.uuid)}" data-efeito="${esc(id)}" data-tooltip="${esc(t('Prazos.Tirar'))}">${esc(texto)} <i class="fa-solid fa-infinity"></i></button>`).join('')}</div>`;
  }

  /** Áreas esquecidas: só saem no botão, porque alguma pode estar ali de propósito. */
  htmlAreas() {
    const cenas = this.cenas;
    if (!cenas.length) return '';
    const total = cenas.reduce((n, { areas }) => n + areas.length, 0);
    return `<details class="t20g-mig-grupo aviso" data-grupo="Areas" ${this.abertas.has('Areas') ? 'open' : ''}>
      <summary><i class="fa-solid fa-draw-polygon"></i>
        <span><b>${esc(t('Areas.Nome'))}</b><small>${esc(t(ehV14() ? 'Areas.Dica14' : 'Areas.Dica'))}</small></span>
        <span class="t20g-chip t20g-chip--aviso">${total}</span>
        <i class="fa-solid fa-chevron-down t20g-mig-seta"></i></summary>
      <ul>${cenas.map(({ cena, areas }) => `<li class="t20g-mig-cena">
        <button type="button" class="t20g-mig-ficha" data-acao="cena" data-uuid="${esc(cena.uuid)}">
          <img src="${esc(cena.thumb || 'icons/svg/village.svg')}" alt="" loading="lazy" onerror="this.src='icons/svg/village.svg';this.onerror=null"><span><b>${esc(cena.name)}</b></span></button>
        <p>${contarFormas(areas).map(([forma, n]) => esc(t(`Areas.${forma}${n === 1 ? '' : 's'}`, { n }))).join(' <i class="fa-solid fa-circle t20g-mig-ponto"></i> ')}</p>
        <button type="button" class="t20g-btn t20g-btn--fantasma" data-acao="apagar-areas" data-uuid="${esc(cena.uuid)}">${esc(t('Areas.Apagar'))}</button></li>`).join('')}</ul>
      ${cenas.length > 1 ? `<div class="t20g-mig-todas"><button type="button" class="t20g-btn" data-acao="apagar-areas"><i class="fa-solid fa-eraser"></i> ${esc(t('Areas.ApagarTodas', { n: total }))}</button></div>` : ''}
    </details>`;
  }

  htmlFicha(ator, token) {
    return `<button type="button" class="t20g-mig-ficha" data-acao="ficha" data-uuid="${esc(ator.uuid)}">
      <img src="${esc(token?.texture?.src ?? ator.img)}" alt="" loading="lazy" onerror="this.src='icons/svg/mystery-man.svg';this.onerror=null">
      <span><b>${esc(token?.name ?? ator.name)}</b>${token ? `<small>${esc(token.parent.name)}</small>` : ''}</span></button>`;
  }

  htmlNumeros() {
    if (!this.foto) return `<p class="t20g-mig-nota"><i class="fa-solid fa-camera"></i> ${esc(t('SemFoto'))}</p>`;
    if (this.estado !== 'feito' && this.gravar.length) return `<p class="t20g-mig-nota"><i class="fa-solid fa-camera"></i> ${esc(t('FotoDepois'))}</p>`;
    if (!this.numeros.length) return `<p class="t20g-mig-nota ok"><i class="fa-solid fa-check"></i> ${esc(t('TudoIgual', { n: Object.keys(this.foto.fichas).length }))}</p>`;
    return `<section class="t20g-mig-numeros"><h3 class="t20g-rotulo">${esc(plural(this.numeros.length, 'UmaMudou', 'NMudaram'))}</h3>
      <p class="t20g-apoio">${esc(t('MudouDica'))}</p>
      <ul>${this.numeros.map(({ ator, mudancas, sairam, entraram }) => `<li>${this.htmlFicha(ator)}
        <div><p>${mudancas.slice(0, 12).map((m) => `<span class="t20g-mig-num">${esc(rotulo(m.chave, ator))} <s>${esc(m.antes)}</s> <b>${esc(m.depois)}</b></span>`).join('')}${
          mudancas.length > 12 ? `<span class="t20g-mig-num">${esc(t('EMais', { n: mudancas.length - 12 }))}</span>` : ''}</p>${
          sairam.length ? `<small>${esc(t('SoAntes', { efeitos: sairam.join(', ') }))}</small>` : ''}${
          entraram.length ? `<small>${esc(t('SoAgora', { efeitos: entraram.join(', ') }))}</small>` : ''}</div></li>`).join('')}</ul></section>`;
  }

  htmlAndamento() {
    const total = this.gravar.length || 1;
    return `<div class="t20g-mig-andamento"><i class="fa-solid fa-spinner fa-spin"></i><p>${esc(t('Gravando', { n: this.feito, total }))}</p>
      <div class="t20g-mig-barra"><span style="width:${Math.round((100 * this.feito) / total)}%"></span></div></div>`;
  }

  htmlNada() {
    return `<div class="t20g-vazio"><i class="fa-solid fa-circle-check"></i><p class="t20g-vazio__texto">${esc(t(ehV14() ? 'Nada14' : 'Nada13'))}</p></div>`;
  }

  htmlFeito() {
    const passos = ehV14() ? '' : `<ol class="t20g-mig-passos">${[1, 2, 3, 4].map((i) => `<li>${esc(t(`Passo${i}`))}</li>`).join('')}</ol>`;
    return `<div class="t20g-mig-feito"><i class="fa-solid fa-circle-check"></i><div><b>${esc(t(ehV14() ? 'Feito14' : 'Feito13'))}</b>${passos}</div></div>`;
  }

  _replaceHTML(html, conteudo) {
    const topo = conteudo.querySelector('.t20g-mig-corpo')?.scrollTop ?? 0;
    conteudo.innerHTML = html;
    const corpo = conteudo.querySelector('.t20g-mig-corpo');
    if (corpo) corpo.scrollTop = topo;
  }

  async _onFirstRender(contexto, opcoes) {
    await super._onFirstRender(contexto, opcoes);
    this.element.addEventListener('toggle', (ev) => {
      const id = ev.target.dataset?.grupo;
      if (id) this.abertas[ev.target.open ? 'add' : 'delete'](id);
    }, true);
    this.element.addEventListener('click', (ev) => {
      const alvo = ev.target.closest('[data-acao]');
      if (!alvo || alvo.disabled) return;
      if (alvo.dataset.acao === 'ficha') fromUuidSync(alvo.dataset.uuid)?.sheet?.render(true);
      if (alvo.dataset.acao === 'cena') fromUuidSync(alvo.dataset.uuid)?.view();
      if (alvo.dataset.acao === 'apagar-areas') this.limparAreas(alvo).catch(registrarErro('apagar as áreas das cenas'));
      if (alvo.dataset.acao === 'tirar-prazo') this.semPrazo(alvo).catch(registrarErro('tirar o prazo do efeito'));
      if (alvo.dataset.acao === 'fechar') this.close();
      if (alvo.dataset.acao === 'gravar') this.gravarTudo().catch(registrarErro('arrumar as fichas da migração'));
    });
    // Um quadro para a janela aparecer antes da leitura, que trava a aba um instante.
    requestAnimationFrame(() => setTimeout(() => this.ler().catch(registrarErro('ler as fichas da migração')), 30));
  }

  async semPrazo(botao) {
    botao.disabled = true;
    const ator = fromUuidSync(botao.dataset.uuid);
    await tirarPrazo(ator, botao.dataset.efeito);
    this.planos = this.planos.map((p) => (p.ator === ator ? planoV13(ator) : p));
    await this.render();
  }

  async limparAreas(botao) {
    const { uuid } = botao.dataset;
    const cenas = uuid ? [fromUuidSync(uuid)] : this.cenas.map(({ cena }) => cena);
    if (!uuid) {
      const n = this.cenas.reduce((soma, { areas }) => soma + areas.length, 0);
      const sim = await foundry.applications.api.DialogV2.confirm({
        window: { title: t('Areas.Nome') }, classes: ['t20g-ui'],
        content: `<p>${esc(t('Areas.Confirmar', { n, cenas: cenas.length }))}</p>`,
        yes: { label: t('Areas.Apagar'), icon: 'fa-solid fa-eraser' }, no: { label: t('Areas.Cancelar') },
        rejectClose: false
      });
      if (!sim) return;
    }
    botao.disabled = true;
    await apagarAreas(cenas);
    await this.render();
  }

  /* ─── Gravar ───────────────────────────────────────────────────── */

  async gravarTudo() {
    if (this.estado !== 'plano') return;
    const v14 = ehV14();
    this.estado = 'gravando';
    this.feito = 0;
    this.falhas = [];
    await this.render();
    try {
      const antes = v14 ? null : fotografar(fichasDoMundo());
      // Primeiro as fichas: o token sem vínculo herda delas o que não mudou nele.
      for (const lista of [this.gravar.filter((p) => !p.token), this.gravar.filter((p) => p.token)]) {
        for (let i = 0; i < lista.length; i += GRUPO) await this.gravarGrupo(lista.slice(i, i + GRUPO), v14);
      }
      if (this.falhas.length) ui.notifications.warn(t('Falhas', { nomes: [...new Set(this.falhas)].join(', ') }), { permanent: true });
      if (v14) {
        this.numeros = compararFotos(this.foto, fichasDoMundo());
        await game.settings.set(MODULE_ID, CHAVE, game.system.version);
      } else {
        const depois = fichasDoMundo();
        // Preparar não pode mexer em número nenhum; se mexeu, o Mestre fica sabendo já.
        const mexidas = compararFotos(antes, depois);
        if (mexidas.length) ui.notifications.warn(t('PreparoMexeu', { nomes: mexidas.map((m) => m.nome).join(', ') }), { permanent: true });
        await guardarFoto(fotografar(depois));
      }
      this.estado = 'feito';
    } catch (erro) {
      this.estado = 'plano';
      throw erro;
    } finally {
      for (const app of [...Object.values(ui.windows ?? {}), ...foundry.applications.instances.values()]) {
        if (app.document?.documentName === 'Actor' || app.actor) app.render(false);
      }
      if (this.rendered) await this.render();
    }
  }

  /** Grava um grupo de fichas. Se o grupo falhar, tenta uma a uma para só a culpada ficar de fora. */
  async gravarGrupo(grupo, v14) {
    // Refeito na hora: a ficha pode ter mudado com a janela aberta.
    const refazer = ({ ator, token }) => (v14 ? planoV14 : planoV13)(token?.actor ?? ator);
    try {
      // Com o nome de volta, uma cópia pode passar a casar com o efeito do item:
      // a ficha só está pronta quando não sobra nada para gravar.
      for (let volta = 0; volta < (v14 ? 3 : 1); volta++) {
        const planos = grupo.map(refazer).filter((p) => !p.vazio);
        if (!planos.length) break;
        if (v14) await aplicarV14(planos);
        else for (const plano of planos) await aplicarV13(plano);
      }
    } catch (erro) {
      if (grupo.length > 1) { for (const um of grupo) await this.gravarGrupo([um], v14); return; }
      const [{ ator, token }] = grupo;
      this.falhas.push(token?.name ?? ator.name);
      registrarErro(`arrumar ${ator.uuid}`)(erro);
    }
    this.andar(grupo.length);
  }

  andar(n) {
    this.feito += n;
    const barra = this.element?.querySelector('.t20g-mig-andamento');
    if (!barra) return;
    const total = this.gravar.length || 1;
    barra.querySelector('p').textContent = t('Gravando', { n: this.feito, total });
    barra.querySelector('.t20g-mig-barra > span').style.width = `${Math.round((100 * this.feito) / total)}%`;
  }
}

export function abrirMigracao() {
  const aberta = foundry.applications.instances.get(ID);
  if (aberta) { aberta.bringToFront(); return aberta; }
  const app = new MigracaoApp();
  app.render({ force: true });
  return app;
}

/** No v14, depois da migração do sistema: abre sozinha se houver o que arrumar. */
export async function conferirMigracao() {
  if (game.settings.get(MODULE_ID, CHAVE)) return;
  const pendente = todasAsFichas().some((a) => !planoV14(a).vazio) || tokensSoltos().some((k) => !planoV14(k.actor).vazio);
  if (pendente || await lerFoto()) abrirMigracao();
  else await game.settings.set(MODULE_ID, CHAVE, game.system.version);
}
