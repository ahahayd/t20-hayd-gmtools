/**
 * Parceiros na janela de uso: quais linhas valem para cada rolagem, uma por
 * grupo (bônus de parceiros não se somam), limites de uso e o registro do gasto.
 */

import { ehCorpoACorpo, podeSerADistancia } from '../situacionais.mjs';
import { mudancasDe } from '../versao.mjs';
import { envolverMetodo } from '../envolver.mjs';
import { garantirLista, registrarFiltroDeEfeito } from '../../t20-hayd-manobra.mjs';
import { marcaDe, registrarUsos, restantes } from './estado.mjs';
import { mediaDaFormula } from './regras.mjs';
import { registrarErro } from './registro.mjs';
import { descreverLimite, esc, t } from './texto.mjs';

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** O efeito do parceiro aparece nesta rolagem? */
function serve(marca, item) {
  if (!marca?.onde) return true;
  const sys = item?.system ?? {};
  if (marca.onde === 'cac' && !ehCorpoACorpo(sys.proposito)) return false;
  if (marca.onde === 'dist' && !podeSerADistancia(sys.proposito)) return false;
  const f = marca.filtro;
  if (!f) return true;
  if (f.nome && semAcento(item.name) !== semAcento(f.nome)) return false;
  if (f.circulos?.length && !f.circulos.map(Number).includes(Number(sys.circulo))) return false;
  if (f.escolas?.length && !f.escolas.includes(sys.escola)) return false;
  // Universal serve às duas tradições.
  if (f.tradicao && sys.tipo && ![f.tradicao, 'uni'].includes(sys.tipo)) return false;
  if (f.alcance && sys.alcance !== f.alcance) return false;
  if (f.resistencia && sys.resistencia?.pericia !== f.resistencia) return false;
  if (f.pericias?.length && !f.pericias.includes(item.id)) return false;
  if (f.atributos?.length && !f.atributos.includes(item.type === 'atributo' ? item.id : item.atributo)) return false;
  return true;
}

/** Peso para escolher a melhor linha de um grupo. */
function peso(efeito) {
  return mudancasDe(efeito).reduce((s, c) => {
    const v = /^\d+d$/.test(c.value) ? `${c.value}6` : c.value;
    return s + Math.abs(mediaDaFormula(String(v)) ?? 0.5);
  }, 0);
}

/** Linhas automáticas que valem: a melhor de cada grupo, sem dividir grupo. */
function melhores(efeitos) {
  const usados = new Set();
  const escolhidos = new Set();
  for (const ef of [...efeitos].sort((a, b) => peso(b) - peso(a))) {
    const grupos = marcaDe(ef).grupos ?? [];
    if (grupos.some((g) => usados.has(g))) continue;
    grupos.forEach((g) => usados.add(g));
    escolhidos.add(ef.id);
  }
  return escolhidos;
}

const efeitosDosParceiros = (ator) => (ator?.effects?.contents ?? []).filter((e) => marcaDe(e)?.onde);

const automaticos = (item) => {
  const lista = efeitosDosParceiros(item.actor)
    .filter((e) => marcaDe(e).auto && serve(marcaDe(e), item) && usaNesteTipo(e, item) && restantes(item.actor, marcaDe(e)) > 0);
  const ids = melhores(lista);
  return lista.filter((e) => ids.has(e.id));
};

const TIPO_DO_ITEM = { arma: ['arma', 'cac', 'dist'], magia: ['magia'], poder: ['poder'], pericia: ['pericia'], atributo: ['atributo'], consumivel: ['consumivel'] };
const usaNesteTipo = (efeito, item) => (TIPO_DO_ITEM[item?.type] ?? []).includes(marcaDe(efeito).onde);

registrarFiltroDeEfeito((efeito, item) => {
  const marca = marcaDe(efeito);
  if (!marca?.onde) return true;
  if (!serve(marca, item) || restantes(item.actor, marca) <= 0) return false;
  // Sem janela ninguém escolhe: entra só a melhor linha automática de cada grupo.
  return item._t20gParcJanela ? true : automaticos(item).some((e) => e.id === efeito.id);
});

/* ─── Janela ─────────────────────────────────────────────────────────────── */

/** Itens com a janela aberta neste uso (para não contar o gasto duas vezes). */
const comJanela = new Set();

Hooks.once('setup', () => {
  const Dialogo = game.tormenta20?.applications?.AbilityUseDialog;
  if (!Dialogo || Dialogo._t20gParceiros) return;
  const original = Dialogo.create;
  Dialogo.create = async function (item, ...resto) {
    if (!item?.actor) return original.call(this, item, ...resto);
    item._t20gParcJanela = true;
    const real = !item._t20gPreview;
    if (real) { item._t20gParcMarcados = null; if (item.uuid) comJanela.add(item.uuid); }
    const configuracao = await original.call(this, item, ...resto);
    if (configuracao && real && item._t20gParcMarcados?.length) {
      const marcas = item._t20gParcMarcados.map((id) => marcaDe(item.actor.effects.get(id))).filter((m) => m?.limite);
      registrarUsos(item.actor, marcas).catch(registrarErro('registrar o uso do parceiro'));
    }
    return configuracao;
  };
  Dialogo._t20gParceiros = true;

  envolverMetodo('CONFIG.Item.documentClass.prototype.roll', async function (original, ...args) {
    const ator = this.actor;
    if (!ator || this._t20gPreview) return original(...args);
    const marca = marcaDe(this);
    if (marca?.limite && restantes(ator, marca) <= 0) {
      ui.notifications.warn(t('SemUsos', { nome: this.name, limite: descreverLimite(marca.limite) }));
      return undefined;
    }
    const autos = automaticos(this).map(marcaDe).filter((m) => m.limite);
    comJanela.delete(this.uuid);
    const resultado = await original(...args);
    const abriu = comJanela.delete(this.uuid);
    if (resultado === undefined || resultado === null) return resultado;
    const gastos = [...(marca?.limite ? [marca] : []), ...(abriu ? [] : autos)];
    if (gastos.length) await registrarUsos(ator, gastos);
    return resultado;
  }, 'MIXED');
});

const caixaDe = (form, id) => form.querySelector(`input[name="aprs.${id}.aplica"]`);

/** Marcar uma linha desmarca as outras que não somam com ela. */
function tornarExclusivas(linhas, refazer) {
  for (const linha of linhas) {
    linha.caixa.addEventListener('change', () => {
      if (!linha.caixa.checked) return;
      let mudou = false;
      for (const outra of linhas) {
        if (outra === linha || !outra.caixa.checked || !outra.grupos.some((g) => linha.grupos.includes(g))) continue;
        outra.caixa.checked = false;
        mudou = true;
      }
      if (mudou) refazer();
    });
  }
}

Hooks.on('renderAbilityUseDialog', (app, html) => {
  const item = app?.item;
  const raiz = html?.[0] ?? html;
  const form = raiz?.querySelector?.('#ability-use-form') ?? raiz;
  if (!form?.querySelector || !item?.actor || form.dataset.t20gParceiros) return;
  const doAtor = efeitosDosParceiros(item.actor).filter((e) => usaNesteTipo(e, item));
  const opcoes = marcaDe(item)?.item ? (item.effects?.contents ?? [...(item.effects ?? [])]).filter((e) => marcaDe(e)?.exclusiva) : [];
  if (!doAtor.length && !opcoes.length) return;
  form.dataset.t20gParceiros = '1';
  const refazer = () => { try { app._onInputChange?.(app.element?.[0] ? app.element : [raiz]); } catch { /* sem o total nesta versão */ } };

  // As linhas do sistema chegam sem filtro no v13: sai o que não serve aqui.
  const vivas = [];
  for (const ef of doAtor) {
    const marca = marcaDe(ef);
    const caixa = caixaDe(form, ef.id);
    const linha = caixa?.closest('li');
    if (!serve(marca, item)) { linha?.remove(); continue; }
    if (restantes(item.actor, marca) <= 0) {
      linha?.remove();
      const aviso = document.createElement('li');
      aviso.className = 'item flexrow t20g-parc-linha t20g-parc-gasta';
      aviso.innerHTML = `<div class="item-cost flexrow"><i class="fa-solid fa-hourglass-half"></i></div>
        <h4 class="item-name" style="flex: 2">${esc(ef.name)} <span class="t20g-parc-limite">${esc(t('JaUsado', { limite: descreverLimite(marca.limite) }))}</span></h4>
        ${item.type === 'arma' ? '<small></small>' : ''}`;
      garantirLista(form, item.type === 'arma').append(aviso);
      continue;
    }
    if (!linha) continue;
    linha.classList.add('t20g-parc-linha');
    if (marca.limite) {
      linha.querySelector('.item-name')?.insertAdjacentHTML('beforeend',
        ` <span class="t20g-parc-limite">${esc(descreverLimite(marca.limite))}</span>`);
    }
    vivas.push({ ef, caixa, grupos: marca.grupos ?? [], auto: !!marca.auto });
  }

  const marcadas = melhores(vivas.filter((l) => l.auto).map((l) => l.ef));
  for (const l of vivas) if (l.caixa.type === 'checkbox') l.caixa.checked = l.caixa.defaultChecked = marcadas.has(l.ef.id);
  tornarExclusivas(vivas.filter((l) => l.caixa.type === 'checkbox'), refazer);
  tornarExclusivas(opcoes.map((ef) => ({ caixa: caixaDe(form, ef.id), grupos: [marcaDe(ef).exclusiva] }))
    .filter((l) => l.caixa?.type === 'checkbox'), refazer);
  refazer();

  // Guarda o que foi marcado na hora do clique: depois disso a janela some.
  const guardar = () => {
    item._t20gParcMarcados = vivas.filter((l) => l.caixa.isConnected && (l.caixa.type === 'checkbox' ? l.caixa.checked : Number(l.caixa.value) > 0)).map((l) => l.ef.id);
  };
  const janela = raiz.closest?.('.app, .application, dialog') ?? raiz;
  janela.addEventListener('click', (ev) => { if (ev.target.closest?.('.dialog-button, [data-button]')) guardar(); }, { capture: true });
  janela.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') guardar(); }, { capture: true });
});

