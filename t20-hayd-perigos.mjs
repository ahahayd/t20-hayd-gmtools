/**
 * T20 Hayd GMTools | Perigos complexos: importador e monitor
 *
 * - Importador: cole o bloco do perigo como está no livro (nome, ND,
 *   Objetivo, Efeito e as ações). Ele preenche a ficha de Perigo Complexo do
 *   sistema e guarda as ações (perícia, CD, sucessos exigidos) para o monitor.
 *   Fica no topo do diretório de atores e no cabeçalho da ficha de perigo.
 * - Monitor: janela do Mestre com a rodada, os participantes e os sucessos de
 *   cada um em cada ação. O dado de cada célula rola o teste do personagem e
 *   conta o sucesso sozinho; os botões + e − ajustam à mão.
 *
 * O estado do monitor fica na própria ficha do perigo (flag), então dá para
 * fechar e reabrir no meio da cena. A leitura do texto está em
 * scripts/perigos.mjs.
 */

import { acoesEmHtml, chaveDoTeste, lerPerigo, sucessosDoTeste } from './scripts/perigos.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING = 'perigosComplexos';
const FLAG = 'perigo';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function ativo() {
  try { return !!game.settings.get(MODULE_ID, SETTING); }
  catch { return false; }
}

/* ─── Importador ─────────────────────────────────────────────────────────── */

function resumoDaLeitura(perigo) {
  if (!perigo) return `<p class="t20g-perigo-aviso">${esc(t('PerigoLeituraVazia'))}</p>`;
  const acoes = perigo.acoes.map((a) => `<li><strong>${esc(a.nome)}</strong> (${esc(a.testeTexto)})${a.sucessosExigidos ? ` · ${esc(t('PerigoExige', { n: a.sucessosExigidos }))}` : ''}</li>`).join('');
  return `<p><strong>${esc(perigo.nome)}</strong>${perigo.nd ? ` · ND ${esc(perigo.nd)}` : ''}${perigo.rodadas ? ` · ${esc(t('PerigoRodadas', { n: perigo.rodadas }))}` : ''}</p>
    <p><em>${esc(t('PerigoObjetivo'))}:</em> ${esc(perigo.objetivo || '-')}</p>
    <ul class="t20g-perigo-acoes-previa">${acoes || `<li>${esc(t('PerigoSemAcoes'))}</li>`}</ul>`;
}

function dadosDaFicha(perigo) {
  return {
    name: perigo.nome || t('PerigoNovo'),
    'system.attributes.nd': perigo.nd,
    'system.detalhes.goal': `<p>${esc(perigo.objetivo)}</p>`,
    'system.detalhes.effects': `${perigo.descricao ? `<p><em>${esc(perigo.descricao)}</em></p>` : ''}<p>${esc(perigo.efeito)}</p>`,
    'system.detalhes.actions': acoesEmHtml(perigo.acoes, esc),
    [`flags.${MODULE_ID}.${FLAG}`]: estadoInicial(perigo)
  };
}

function estadoInicial(perigo) {
  return {
    estrutura: { rodadas: perigo.rodadas, acoes: perigo.acoes },
    rodada: 1,
    participantes: [],
    sucessos: {},
    falhas: {},
    log: []
  };
}

/** Abre o importador. Com `ator`, atualiza aquela ficha; sem, cria uma nova. */
export async function importarPerigo(ator = null) {
  let lido = null;
  const resposta = await foundry.applications.api.DialogV2.wait({
    window: { title: t('PerigoImportarTitulo'), icon: 'fa-solid fa-paste' },
    classes: ['t20g-perigo-importar'],
    position: { width: 620 },
    content: `<p class="hint">${esc(t('PerigoImportarDica'))}</p>
      <textarea name="texto" rows="14" placeholder="${esc(t('PerigoImportarExemplo'))}"></textarea>
      <div class="t20g-perigo-previa">${resumoDaLeitura(null)}</div>`,
    buttons: [
      { action: 'importar', label: t('PerigoImportar'), icon: 'fa-solid fa-file-import', default: true, callback: () => lido },
      { action: 'cancelar', label: game.i18n.localize('Cancel'), callback: () => null }
    ],
    render: (_evento, dialogo) => {
      const raiz = dialogo.element;
      const area = raiz.querySelector('textarea');
      const previa = raiz.querySelector('.t20g-perigo-previa');
      area.addEventListener('input', () => {
        lido = lerPerigo(area.value);
        previa.innerHTML = resumoDaLeitura(lido);
      });
    },
    rejectClose: false
  }).catch(() => null);
  if (!resposta) return null;

  const dados = dadosDaFicha(resposta);
  if (ator) {
    await ator.update(dados);
    ator.sheet?.render(false);
    return ator;
  }
  const criado = await Actor.implementation.create({ name: dados.name, type: 'hazard', img: 'icons/svg/hazard.svg' });
  await criado.update(dados);
  criado.sheet?.render(true);
  return criado;
}

/* ─── Monitor ────────────────────────────────────────────────────────────── */

function estadoDe(ator) {
  const salvo = ator.getFlag(MODULE_ID, FLAG);
  if (salvo?.estrutura) return foundry.utils.deepClone(salvo);
  // Ficha sem importação: tenta ler o que já está nos campos da ficha.
  const texto = [ator.name, ator.system?.attributes?.nd ? `ND ${ator.system.attributes.nd}` : '',
    `Objetivo ${htmlParaTexto(ator.system?.detalhes?.goal)}`, `Efeito ${htmlParaTexto(ator.system?.detalhes?.effects)}`,
    htmlParaTexto(ator.system?.detalhes?.actions, true)].join('\n');
  return estadoInicial(lerPerigo(texto) ?? { acoes: [], rodadas: null });
}

function htmlParaTexto(html, comQuebras = false) {
  const div = document.createElement('div');
  div.innerHTML = String(html ?? '').replace(/<\/p>/gi, comQuebras ? '\n' : ' ');
  return div.textContent.trim();
}

function participantesPadrao() {
  const tokens = canvas?.tokens?.placeables ?? [];
  return [...new Set(tokens.map((tk) => tk.actor).filter((a) => a?.type === 'character' && a.hasPlayerOwner).map((a) => a.uuid))];
}

function totalENatural(resultado) {
  const rolagem = typeof resultado?.total === 'number' ? resultado
    : (resultado?.rolls?.find((r) => r.dice?.[0]?.faces === 20) ?? resultado?.rolls?.[0]);
  if (typeof rolagem?.total !== 'number') return null;
  const dado = rolagem.dice?.[0];
  const natural = dado?.results?.find((r) => r.active !== false)?.result ?? dado?.total;
  return { total: rolagem.total, natural20: natural === 20 };
}

const abertos = new Map();

class MonitorDePerigo extends foundry.applications.api.ApplicationV2 {
  constructor(ator, opcoes = {}) {
    super({ id: `t20g-perigo-${ator.id}`, ...opcoes });
    this.ator = ator;
  }

  static DEFAULT_OPTIONS = {
    classes: ['t20g-perigo-monitor'],
    window: { icon: 'fa-solid fa-triangle-exclamation', resizable: true },
    position: { width: 760, height: 'auto' }
  };

  get title() {
    return t('PerigoMonitorTitulo', { nome: this.ator.name });
  }

  get estado() {
    return estadoDe(this.ator);
  }

  async salvar(estado) {
    estado.log = (estado.log ?? []).slice(-12);
    await this.ator.setFlag(MODULE_ID, FLAG, estado);
    this.render();
  }

  async _renderHTML() {
    const estado = this.estado;
    if (!estado.participantes.length) estado.participantes = participantesPadrao();
    const acoes = estado.estrutura.acoes ?? [];
    const atores = (await Promise.all(estado.participantes.map((uuid) => fromUuid(uuid).catch(() => null)))).filter(Boolean);
    const total = estado.estrutura.rodadas;

    const cabecalhoAcoes = acoes.map((a, i) => `<th>
        <div class="t20g-perigo-acao-nome" data-tooltip="${esc(a.texto)}">${esc(a.nome)}</div>
        <div class="t20g-perigo-acao-teste">${esc(a.pericias.join(' / ') || a.testeTexto)}</div>
        ${a.semTeste ? '' : `<label class="t20g-perigo-cd">CD <input type="number" data-cd="${i}" value="${a.cd ?? ''}" min="0"></label>`}
        ${a.sucessosExigidos ? `<div class="t20g-perigo-meta">${esc(t('PerigoExige', { n: a.sucessosExigidos }))}</div>` : ''}
      </th>`).join('');

    const linhas = atores.map((ator) => {
      const sucessos = estado.sucessos[ator.uuid] ?? {};
      const celulas = acoes.map((a, i) => {
        const podeRolar = !a.semTeste && a.pericias.some((p) => chaveDoTeste(p, tabelas()));
        return `<td class="t20g-perigo-celula">
            <a data-acao="menos" data-ator="${ator.uuid}" data-i="${i}"><i class="fa-solid fa-minus"></i></a>
            <span class="t20g-perigo-n">${Number(sucessos[i]) || 0}</span>
            <a data-acao="mais" data-ator="${ator.uuid}" data-i="${i}"><i class="fa-solid fa-plus"></i></a>
            ${podeRolar ? `<a data-acao="rolar" data-ator="${ator.uuid}" data-i="${i}" data-tooltip="${esc(t('PerigoRolar'))}"><i class="fa-solid fa-dice-d20"></i></a>` : ''}
          </td>`;
      }).join('');
      return `<tr>
          <td class="t20g-perigo-quem"><img src="${esc(ator.img)}" alt=""> <span>${esc(ator.name)}</span>
            <a data-acao="remover" data-ator="${ator.uuid}" data-tooltip="${esc(t('PerigoRemover'))}"><i class="fa-solid fa-xmark"></i></a></td>
          ${celulas}
          <td class="t20g-perigo-celula">
            <a data-acao="falhaMenos" data-ator="${ator.uuid}"><i class="fa-solid fa-minus"></i></a>
            <span class="t20g-perigo-n">${Number(estado.falhas[ator.uuid]) || 0}</span>
            <a data-acao="falhaMais" data-ator="${ator.uuid}"><i class="fa-solid fa-plus"></i></a>
          </td></tr>`;
    }).join('');

    const log = (estado.log ?? []).slice().reverse().map((l) => `<li>${esc(l)}</li>`).join('');
    const div = document.createElement('div');
    div.className = 't20g-perigo-corpo';
    div.innerHTML = `
      <header class="t20g-perigo-topo">
        <div><strong>${esc(this.ator.name)}</strong>${this.ator.system?.attributes?.nd ? ` · ND ${esc(this.ator.system.attributes.nd)}` : ''}</div>
        <div class="t20g-perigo-rodada">
          <a data-acao="rodadaMenos"><i class="fa-solid fa-backward-step"></i></a>
          ${esc(t('PerigoRodada', { n: estado.rodada }))}${total ? ` / ${total}` : ''}
          <a data-acao="rodadaMais"><i class="fa-solid fa-forward-step"></i></a>
        </div>
      </header>
      <details class="t20g-perigo-detalhes"><summary>${esc(t('PerigoObjetivoEfeito'))}</summary>
        <div><em>${esc(t('PerigoObjetivo'))}:</em> ${htmlParaTexto(this.ator.system?.detalhes?.goal) ? esc(htmlParaTexto(this.ator.system.detalhes.goal)) : '-'}</div>
        <div><em>${esc(t('PerigoEfeito'))}:</em> ${esc(htmlParaTexto(this.ator.system?.detalhes?.effects))}</div>
      </details>
      ${acoes.length ? `<div class="t20g-perigo-tabela"><table>
        <thead><tr><th>${esc(t('PerigoParticipante'))}</th>${cabecalhoAcoes}<th>${esc(t('PerigoFalhas'))}</th></tr></thead>
        <tbody>${linhas || `<tr><td colspan="${acoes.length + 2}">${esc(t('PerigoSemParticipantes'))}</td></tr>`}</tbody>
      </table></div>` : `<p>${esc(t('PerigoSemAcoesMonitor'))}</p>`}
      <footer class="t20g-perigo-rodape">
        <button type="button" data-acao="adicionar"><i class="fa-solid fa-user-plus"></i> ${esc(t('PerigoAdicionar'))}</button>
        <button type="button" data-acao="importar"><i class="fa-solid fa-paste"></i> ${esc(t('PerigoImportar'))}</button>
        <button type="button" data-acao="chat"><i class="fa-solid fa-comment"></i> ${esc(t('PerigoChat'))}</button>
        <button type="button" data-acao="zerar"><i class="fa-solid fa-rotate-left"></i> ${esc(t('PerigoZerar'))}</button>
      </footer>
      ${log ? `<ul class="t20g-perigo-log">${log}</ul>` : ''}`;
    return div;
  }

  _replaceHTML(resultado, conteudo) {
    conteudo.replaceChildren(resultado);
    conteudo.querySelectorAll('[data-acao]').forEach((el) => el.addEventListener('click', (ev) => {
      ev.preventDefault();
      this.agir(el.dataset).catch((err) => console.error(`${MODULE_ID} | Monitor de perigo`, err));
    }));
    conteudo.querySelectorAll('input[data-cd]').forEach((el) => el.addEventListener('change', async () => {
      const estado = this.estado;
      const acao = estado.estrutura.acoes[Number(el.dataset.cd)];
      if (acao) acao.cd = Number(el.value) || null;
      await this.salvar(estado);
    }));
  }

  async agir({ acao, ator: uuid, i }) {
    const estado = this.estado;
    if (!estado.participantes.length) estado.participantes = participantesPadrao();
    const indice = Number(i);
    const somar = (delta) => {
      estado.sucessos[uuid] ??= {};
      estado.sucessos[uuid][indice] = Math.max(0, (Number(estado.sucessos[uuid][indice]) || 0) + delta);
    };
    switch (acao) {
      case 'mais': somar(1); break;
      case 'menos': somar(-1); break;
      case 'falhaMais': estado.falhas[uuid] = (Number(estado.falhas[uuid]) || 0) + 1; break;
      case 'falhaMenos': estado.falhas[uuid] = Math.max(0, (Number(estado.falhas[uuid]) || 0) - 1); break;
      case 'rodadaMais': estado.rodada += 1; estado.log.push(t('PerigoLogRodada', { n: estado.rodada })); break;
      case 'rodadaMenos': estado.rodada = Math.max(1, estado.rodada - 1); break;
      case 'remover': estado.participantes = estado.participantes.filter((p) => p !== uuid); break;
      case 'adicionar': {
        const novos = (canvas?.tokens?.controlled ?? []).map((tk) => tk.actor?.uuid).filter(Boolean);
        if (!novos.length) return ui.notifications.warn(t('PerigoSelecione'));
        estado.participantes = [...new Set([...estado.participantes, ...novos])];
        break;
      }
      case 'zerar': {
        const confirmado = await foundry.applications.api.DialogV2.confirm({
          window: { title: t('PerigoZerar') }, content: `<p>${esc(t('PerigoZerarConfirmar'))}</p>`, rejectClose: false
        }).catch(() => false);
        if (!confirmado) return;
        Object.assign(estado, { rodada: 1, sucessos: {}, falhas: {}, log: [] });
        break;
      }
      case 'importar':
        await importarPerigo(this.ator);
        return this.render();
      case 'chat': return this.postarResumo(estado);
      case 'rolar': return this.rolar(estado, uuid, indice);
      default: return;
    }
    await this.salvar(estado);
  }

  async rolar(estado, uuid, indice) {
    const ator = await fromUuid(uuid);
    const acao = estado.estrutura.acoes[indice];
    const teste = acao?.pericias.map((p) => chaveDoTeste(p, tabelas())).find(Boolean);
    if (!ator || !teste) return;
    const opcoes = { event: new MouseEvent('click'), message: true };
    const resultado = teste.tipo === 'pericia' ? await ator.rollPericia(teste.chave, opcoes) : await ator.rollAtributo(teste.chave, opcoes);
    const lido = totalENatural(resultado);
    if (!lido) return;
    const ganhos = sucessosDoTeste({ total: lido.total, cd: acao.cd, natural20: lido.natural20, contaDobro: acao.contaDobro });
    const novo = this.estado;
    if (ganhos === null) {
      novo.log.push(t('PerigoLogSemCd', { nome: ator.name, acao: acao.nome, total: lido.total }));
    } else if (ganhos > 0) {
      novo.sucessos[uuid] ??= {};
      novo.sucessos[uuid][indice] = (Number(novo.sucessos[uuid][indice]) || 0) + ganhos;
      novo.log.push(t('PerigoLogSucesso', { nome: ator.name, acao: acao.nome, total: lido.total, cd: acao.cd, n: ganhos }));
    } else {
      novo.falhas[uuid] = (Number(novo.falhas[uuid]) || 0) + 1;
      novo.log.push(t('PerigoLogFalha', { nome: ator.name, acao: acao.nome, total: lido.total, cd: acao.cd }));
    }
    await this.salvar(novo);
  }

  async postarResumo(estado) {
    const acoes = estado.estrutura.acoes ?? [];
    const linhas = [];
    for (const uuid of estado.participantes) {
      const ator = await fromUuid(uuid).catch(() => null);
      if (!ator) continue;
      const partes = acoes.map((a, i) => `${a.nome}: ${Number(estado.sucessos[uuid]?.[i]) || 0}`).join(', ');
      linhas.push(`<li><strong>${esc(ator.name)}</strong>: ${esc(partes)}; ${esc(t('PerigoFalhas'))}: ${Number(estado.falhas[uuid]) || 0}</li>`);
    }
    await ChatMessage.create({
      content: `<div class="t20g-perigo-chat"><strong>${esc(this.ator.name)}</strong> · ${esc(t('PerigoRodada', { n: estado.rodada }))}<ul>${linhas.join('')}</ul></div>`,
      whisper: game.users.filter((u) => u.isGM).map((u) => u.id)
    });
  }

  _onClose(opcoes) {
    abertos.delete(this.ator.id);
    super._onClose?.(opcoes);
  }
}

function tabelas() {
  return { pericias: CONFIG.T20?.pericias ?? {}, atributos: CONFIG.T20?.atributos ?? {} };
}

export function abrirMonitor(ator) {
  if (!ator || ator.type !== 'hazard') return null;
  const existente = abertos.get(ator.id);
  if (existente) return existente.render({ force: true });
  const app = new MonitorDePerigo(ator);
  abertos.set(ator.id, app);
  return app.render({ force: true });
}

/* ─── Botões ─────────────────────────────────────────────────────────────── */

Hooks.on('getActorSheetHeaderButtons', (app, botoes) => {
  if (!ativo() || !game.user.isGM || app.actor?.type !== 'hazard') return;
  botoes.unshift(
    { label: t('PerigoMonitor'), class: 't20g-perigo-monitor-btn', icon: 'fa-solid fa-list-check', onclick: () => abrirMonitor(app.actor) },
    { label: t('PerigoImportar'), class: 't20g-perigo-importar-btn', icon: 'fa-solid fa-paste', onclick: () => importarPerigo(app.actor) }
  );
});

Hooks.on('renderActorDirectory', (app, html) => {
  if (!ativo() || !game.user.isGM) return;
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  const acoes = raiz?.querySelector('.header-actions');
  if (!acoes || acoes.querySelector('.t20g-perigo-importar-dir')) return;
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 't20g-perigo-importar-dir';
  botao.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> ${esc(t('PerigoImportarDiretorio'))}`;
  botao.addEventListener('click', (ev) => {
    ev.preventDefault();
    importarPerigo();
  });
  acoes.appendChild(botao);
});

// O monitor aberto acompanha mudanças feitas por outra janela.
Hooks.on('updateActor', (ator) => {
  if (ator.type === 'hazard') abertos.get(ator.id)?.render();
});

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, SETTING, {
    name: 'T20HaydGMTools.SettingPerigosName',
    hint: 'T20HaydGMTools.SettingPerigosHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: false
  });
});
