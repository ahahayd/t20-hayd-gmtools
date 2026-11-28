/**
 * T20 Hayd GMTools | Cozinha: pratos especiais
 *
 * Painel (botão "Cozinha" nos controles de token, para todos) com os pratos
 * especiais dos livros, as melhorias do cozinheiro (Tempero especial, Mestre
 * Cuca, Chef Hynne, cobertura de gorad, ingredientes monstruosos), as formas
 * de juntar pratos (Ás da Cozinha, À Moda da Casa, Cozinheiro da Abadia, que
 * se acumulam: cada poder marcado permite um prato a mais)
 * e um criador de pratos. "Postar no chat" manda o prato pronto; cada jogador
 * clica em "Comer" e o efeito de 1 dia vai para o personagem dele, com os PV e
 * PM temporários. Só um prato por dia, ou dois com Bom de Garfo.
 *
 * Regras em scripts/culinaria/.
 */

import { COMBINACOES, MELHORIAS, PRATOS } from './scripts/culinaria/dados.mjs';
import {
  aplicarMelhorias, cdECusto, consolidarTemporarios, diasDeDuracao, juntarEfeitos, mudancasDoEfeito, pratosPermitidos,
  textoDoEfeito
} from './scripts/culinaria/regras.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING = 'culinaria';
const SETTING_PRATOS = 'culinariaPratos';
const FLAG_PRATO = 'prato';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function ativo() {
  try { return !!game.settings.get(MODULE_ID, SETTING); }
  catch { return false; }
}

function pratosPersonalizados() {
  try { return game.settings.get(MODULE_ID, SETTING_PRATOS) ?? []; }
  catch { return []; }
}

const todosOsPratos = () => [...PRATOS, ...pratosPersonalizados().map((p) => ({ ...p, fonte: 'custom' }))];

const TIPOS_CRIADOR = ['pericia', 'dano', 'ataque', 'resistencia', 'defesa', 'pvTemp', 'pmTemp', 'deslocamento', 'dado', 'texto'];

function nomesPericias() {
  return Object.fromEntries(Object.entries(CONFIG.T20?.pericias ?? {}).map(([k, v]) => [k, v?.label ?? v]));
}

function oficioDeCozinheiro(ator) {
  const pericias = ator?.system?.pericias ?? {};
  const achada = Object.entries(pericias).find(([, p]) => /cozinh/i.test(p?.label ?? ''));
  return achada?.[0] ?? (pericias.ofic ? 'ofic' : null);
}

function totalDaRolagem(resultado) {
  if (typeof resultado?.total === 'number') return resultado.total;
  const rolagem = resultado?.rolls?.find((r) => r.dice?.[0]?.faces === 20) ?? resultado?.rolls?.[0];
  return typeof rolagem?.total === 'number' ? rolagem.total : null;
}

/* ─── Painel ─────────────────────────────────────────────────────────────── */

class PainelCozinha extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: 't20g-cozinha',
    classes: ['t20g-cozinha'],
    window: { title: 'T20HaydGMTools.CozinhaTitulo', icon: 'fa-solid fa-utensils', resizable: true },
    position: { width: 860, height: 640 }
  };

  estado = {
    busca: '', pratos: ['sashimi'], combinacoes: [], melhorias: [], poderes: 1, patamar: 1,
    cozinheiro: '', teste: null, criador: { nome: '', cd: 20, custo: 0, efeitos: [{ tipo: 'pericia', chave: 'perc', valor: 2 }] }
  };

  pratoPorId(id) {
    if (id === '__criador') return this.pratoDoCriador();
    return todosOsPratos().find((p) => p.id === id) ?? null;
  }

  pratoDoCriador() {
    const c = this.estado.criador;
    return { id: '__criador', nome: c.nome || t('CozinhaPratoNovo'), efeitos: c.efeitos, cd: Number(c.cd) || 15, custo: Number(c.custo) || 0, fonte: 'custom' };
  }

  /** Espaços de prato: o primeiro sempre; um a mais por poder de juntar marcado. */
  espacos() {
    return pratosPermitidos(this.estado.combinacoes);
  }

  /** Corta os pratos que não cabem mais (desmarcou um poder). */
  ajustarPratos() {
    const e = this.estado;
    e.pratos = e.pratos.slice(0, this.espacos());
    if (!e.pratos[0]) e.pratos[0] = PRATOS[0].id;
  }

  resultado() {
    const usados = this.estado.pratos.slice(0, this.espacos()).filter(Boolean).map((id) => this.pratoPorId(id)).filter(Boolean);
    if (!usados.length) return null;
    const efeitos = consolidarTemporarios(aplicarMelhorias(juntarEfeitos(...usados.map((p) => p.efeitos)), this.estado.melhorias, {
      poderesDistincao: this.estado.poderes, patamar: this.estado.patamar
    }));
    return {
      nome: usados.map((p) => p.nome).join(' + '),
      efeitos,
      dias: diasDeDuracao(this.estado.melhorias),
      ...cdECusto({ pratos: usados, combinacoes: this.estado.combinacoes, melhorias: this.estado.melhorias })
    };
  }

  async _renderHTML() {
    const e = this.estado;
    const nomes = nomesPericias();
    const busca = e.busca.toLowerCase();
    const lista = todosOsPratos().filter((p) => !busca || p.nome.toLowerCase().includes(busca)
      || p.efeitos.some((ef) => textoDoEfeito(ef, nomes).toLowerCase().includes(busca)));
    const opcoesPrato = (sel, vazio) => `${vazio ? `<option value="">${esc(t('CozinhaNenhum'))}</option>` : ''}
      ${todosOsPratos().map((p) => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}
      <option value="__criador" ${sel === '__criador' ? 'selected' : ''}>${esc(t('CozinhaDoCriador'))}</option>`;
    const r = this.resultado();
    const cozinheiros = game.actors.filter((a) => a.type === 'character' && a.isOwner);
    if (!e.cozinheiro && cozinheiros.length) e.cozinheiro = (game.user.character ?? cozinheiros[0]).id;

    const linhasCriador = e.criador.efeitos.map((ef, i) => `<div class="t20g-cozinha-criador-linha" data-i="${i}">
        <select data-campo="tipo">${TIPOS_CRIADOR.map((tp) => `<option value="${tp}" ${tp === ef.tipo ? 'selected' : ''}>${esc(t(`CozinhaTipo.${tp}`))}</option>`).join('')}</select>
        ${ef.tipo === 'pericia' ? `<select data-campo="chave">${Object.entries(nomes).map(([k, n]) => `<option value="${k}" ${k === ef.chave ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` : ''}
        ${['dano', 'ataque'].includes(ef.tipo) ? `<select data-campo="alvo">${['cac', 'ad', 'mag'].filter((a) => ef.tipo === 'dano' || a !== 'mag').map((a) => `<option value="${a}" ${a === ef.alvo ? 'selected' : ''}>${esc(t(`CozinhaAlvo.${a}`))}</option>`).join('')}</select>` : ''}
        ${ef.tipo === 'dado' ? `<input type="text" data-campo="dado" value="${esc(ef.dado ?? '1d4')}" size="4">` : ''}
        ${['dado', 'texto'].includes(ef.tipo) ? `<input type="text" data-campo="texto" value="${esc(ef.texto ?? '')}" placeholder="${esc(t('CozinhaTextoDica'))}">` : `<input type="number" data-campo="valor" value="${Number(ef.valor) || 0}" step="${ef.tipo === 'deslocamento' ? 1.5 : 1}">`}
        <a data-acao="removerEfeito" data-i="${i}"><i class="fa-solid fa-trash"></i></a>
      </div>`).join('');

    const div = document.createElement('div');
    div.className = 't20g-cozinha-corpo';
    div.innerHTML = `
      <section class="t20g-cozinha-lista">
        <input type="search" data-campo-estado="busca" value="${esc(e.busca)}" placeholder="${esc(t('CozinhaBuscar'))}">
        <ul>${lista.map((p) => `<li data-prato="${p.id}" class="${e.pratos.includes(p.id) ? 'ativo' : ''}">
            <div class="t20g-cozinha-nome">${esc(p.nome)}${p.fonte === 'custom' ? ' <i class="fa-solid fa-pen-ruler" data-tooltip="' + esc(t('CozinhaPersonalizado')) + '"></i>' : ''}</div>
            <div class="t20g-cozinha-beneficio">${esc(p.efeitos.map((ef) => textoDoEfeito(ef, nomes)).join('; '))}</div>
            <div class="t20g-cozinha-meta">CD ${p.cd} · T$ ${p.custo}${p.preco ? ` · ${esc(t('CozinhaPrecoPronto', { preco: p.preco }))}` : ''}
              <a data-acao="segundo" data-prato="${p.id}" data-tooltip="${esc(t('CozinhaSegundo'))}"><i class="fa-solid fa-plus"></i></a>
              ${p.fonte === 'custom' && game.user.isGM ? `<a data-acao="apagar" data-prato="${p.id}" data-tooltip="${esc(t('CozinhaApagar'))}"><i class="fa-solid fa-trash"></i></a>` : ''}</div>
          </li>`).join('')}</ul>
      </section>
      <section class="t20g-cozinha-preparo">
        <fieldset><legend>${esc(t('CozinhaCombinar'))}</legend>
          ${COMBINACOES.map((c) => `<label class="t20g-cozinha-melhoria">
            <input type="checkbox" data-combinacao="${c.id}" ${e.combinacoes.includes(c.id) ? 'checked' : ''}> ${esc(c.nome)}</label>`).join('')}
          <p class="hint">${esc(t('CozinhaCombinarDica'))}</p>
        </fieldset>
        ${Array.from({ length: this.espacos() }, (_, i) => `<div class="form-group"><label>${esc(i ? t('CozinhaPratoN', { n: i + 1 }) : t('CozinhaPrato1'))}</label>
          <select data-espaco="${i}">${opcoesPrato(e.pratos[i] ?? '', i > 0)}</select></div>`).join('')}
        <fieldset><legend>${esc(t('CozinhaMelhorias'))}</legend>
          ${MELHORIAS.map((m) => `<label class="t20g-cozinha-melhoria" data-tooltip="${esc(`${m.dica} (${m.fonte})`)}">
            <input type="checkbox" data-melhoria="${m.id}" ${e.melhorias.includes(m.id) ? 'checked' : ''}> ${esc(m.nome)}</label>`).join('')}
          <div class="t20g-cozinha-numeros">
            <label>${esc(t('CozinhaPoderes'))} <input type="number" min="1" max="10" data-campo-estado="poderes" value="${e.poderes}"></label>
            <label>${esc(t('CozinhaPatamar'))} <input type="number" min="1" max="4" data-campo-estado="patamar" value="${e.patamar}"></label>
          </div>
        </fieldset>
        ${r ? `<div class="t20g-cozinha-resultado">
          <strong>${esc(r.nome)}</strong>
          <ul>${r.efeitos.map((ef) => `<li>${esc(textoDoEfeito(ef, nomes))}</li>`).join('')}</ul>
          <div>${esc(t('CozinhaResumo', { cd: r.cd, custo: r.custo, dias: r.dias }))}</div>
          ${e.teste ? `<div class="t20g-cozinha-teste ${e.teste.total >= r.cd ? 'ok' : 'falha'}">${esc(t(e.teste.total >= r.cd ? 'CozinhaTesteOk' : 'CozinhaTesteFalha', { total: e.teste.total, cd: r.cd, nome: e.teste.nome }))}</div>` : ''}
        </div>` : ''}
        <div class="form-group"><label>${esc(t('CozinhaCozinheiro'))}</label><select data-campo-estado="cozinheiro">
          ${cozinheiros.map((a) => `<option value="${a.id}" ${a.id === e.cozinheiro ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
        <div class="t20g-cozinha-botoes">
          <button type="button" data-acao="rolar"><i class="fa-solid fa-dice-d20"></i> ${esc(t('CozinhaRolar'))}</button>
          <button type="button" data-acao="postar"><i class="fa-solid fa-bell-concierge"></i> ${esc(t('CozinhaPostar'))}</button>
        </div>
        <details class="t20g-cozinha-criador" ${e.pratos.includes('__criador') ? 'open' : ''}><summary>${esc(t('CozinhaCriador'))}</summary>
          <div class="form-group"><label>${esc(t('CozinhaNome'))}</label><input type="text" data-criador="nome" value="${esc(e.criador.nome)}"></div>
          <div class="t20g-cozinha-numeros">
            <label>CD <input type="number" data-criador="cd" value="${Number(e.criador.cd) || 15}"></label>
            <label>T$ <input type="number" data-criador="custo" value="${Number(e.criador.custo) || 0}"></label>
          </div>
          ${linhasCriador}
          <div class="t20g-cozinha-botoes">
            <button type="button" data-acao="novoEfeito"><i class="fa-solid fa-plus"></i> ${esc(t('CozinhaNovoEfeito'))}</button>
            <button type="button" data-acao="usarCriador"><i class="fa-solid fa-check"></i> ${esc(t('CozinhaUsar'))}</button>
            ${game.user.isGM ? `<button type="button" data-acao="salvarCriador"><i class="fa-solid fa-floppy-disk"></i> ${esc(t('CozinhaSalvar'))}</button>` : ''}
          </div>
        </details>
      </section>`;
    return div;
  }

  _replaceHTML(resultado, conteudo) {
    const foco = document.activeElement?.dataset?.campoEstado;
    conteudo.replaceChildren(resultado);
    const e = this.estado;
    conteudo.querySelectorAll('[data-campo-estado]').forEach((el) => el.addEventListener(el.type === 'search' ? 'input' : 'change', () => {
      const campo = el.dataset.campoEstado;
      e[campo] = el.type === 'number' ? Number(el.value) || 1 : el.value;
      if (campo !== 'busca') e.teste = null;
      this.render();
    }));
    if (foco === 'busca') {
      const busca = conteudo.querySelector('[data-campo-estado="busca"]');
      busca?.focus();
      busca?.setSelectionRange(busca.value.length, busca.value.length);
    }
    conteudo.querySelectorAll('[data-combinacao]').forEach((el) => el.addEventListener('change', () => {
      const id = el.dataset.combinacao;
      e.combinacoes = el.checked ? [...new Set([...e.combinacoes, id])] : e.combinacoes.filter((c) => c !== id);
      this.ajustarPratos();
      e.teste = null;
      this.render();
    }));
    conteudo.querySelectorAll('[data-espaco]').forEach((el) => el.addEventListener('change', () => {
      e.pratos[Number(el.dataset.espaco)] = el.value;
      e.teste = null;
      this.render();
    }));
    conteudo.querySelectorAll('[data-melhoria]').forEach((el) => el.addEventListener('change', () => {
      e.melhorias = el.checked ? [...new Set([...e.melhorias, el.dataset.melhoria])] : e.melhorias.filter((m) => m !== el.dataset.melhoria);
      e.teste = null;
      this.render();
    }));
    conteudo.querySelectorAll('li[data-prato]').forEach((el) => el.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-acao]')) return;
      e.pratos[0] = el.dataset.prato;
      e.teste = null;
      this.render();
    }));
    conteudo.querySelectorAll('[data-criador]').forEach((el) => el.addEventListener('change', () => {
      e.criador[el.dataset.criador] = el.value;
      this.render();
    }));
    conteudo.querySelectorAll('.t20g-cozinha-criador-linha').forEach((linha) => linha.querySelectorAll('[data-campo]').forEach((el) => el.addEventListener('change', () => {
      const ef = e.criador.efeitos[Number(linha.dataset.i)];
      const campo = el.dataset.campo;
      ef[campo] = el.type === 'number' ? Number(el.value) || 0 : el.value;
      if (campo === 'tipo') Object.assign(ef, { chave: 'perc', alvo: 'cac', valor: ef.valor ?? 2, dado: '1d4', texto: ef.texto ?? '' });
      this.render();
    })));
    conteudo.querySelectorAll('[data-acao]').forEach((el) => el.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.agir(el.dataset).catch((err) => console.error(`${MODULE_ID} | Cozinha`, err));
    }));
  }

  async agir({ acao, prato, i }) {
    const e = this.estado;
    switch (acao) {
      case 'segundo': {
        // Próximo espaço livre; sem espaço, falta marcar um poder de juntar.
        const livre = Array.from({ length: this.espacos() }, (_, j) => j).find((j) => j > 0 && !e.pratos[j]);
        if (livre === undefined) return ui.notifications.warn(t('CozinhaSemEspaco'));
        e.pratos[livre] = prato;
        break;
      }
      case 'novoEfeito': e.criador.efeitos.push({ tipo: 'pericia', chave: 'perc', valor: 2 }); break;
      case 'removerEfeito': e.criador.efeitos.splice(Number(i), 1); break;
      case 'usarCriador': e.pratos[0] = '__criador'; break;
      case 'apagar':
        await game.settings.set(MODULE_ID, SETTING_PRATOS, pratosPersonalizados().filter((p) => p.id !== prato));
        e.pratos = e.pratos.map((id) => (id === prato ? '' : id));
        this.ajustarPratos();
        break;
      case 'salvarCriador': {
        const novo = { ...this.pratoDoCriador(), id: `custom-${foundry.utils.randomID(8)}` };
        await game.settings.set(MODULE_ID, SETTING_PRATOS, [...pratosPersonalizados(), novo]);
        e.pratos[0] = novo.id;
        ui.notifications.info(t('CozinhaSalvo', { nome: novo.nome }));
        break;
      }
      case 'rolar': {
        const ator = game.actors.get(e.cozinheiro);
        const pericia = oficioDeCozinheiro(ator);
        if (!ator || !pericia) return ui.notifications.warn(t('CozinhaSemOficio'));
        const total = totalDaRolagem(await ator.rollPericia(pericia, { event: new MouseEvent('click'), message: true }));
        if (total !== null) e.teste = { total, nome: ator.name };
        break;
      }
      case 'postar': return this.postar();
      default: return;
    }
    this.render();
  }

  async postar() {
    const r = this.resultado();
    if (!r) return;
    const nomes = nomesPericias();
    const cozinheiro = game.actors.get(this.estado.cozinheiro);
    const teste = this.estado.teste;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: cozinheiro }),
      content: `<div class="t20g-prato-chat">
          <h3><i class="fa-solid fa-bowl-food"></i> ${esc(r.nome)}</h3>
          <ul>${r.efeitos.map((ef) => `<li>${esc(textoDoEfeito(ef, nomes))}</li>`).join('')}</ul>
          <div class="t20g-prato-meta">${esc(t('CozinhaChatMeta', { dias: r.dias }))}${teste ? ` · ${esc(t('CozinhaChatTeste', { total: teste.total, cd: r.cd }))}` : ''}</div>
          <button type="button" class="t20g-prato-comer"><i class="fa-solid fa-utensils"></i> ${esc(t('CozinhaComer'))}</button>
        </div>`,
      flags: { [MODULE_ID]: { [FLAG_PRATO]: { nome: r.nome, efeitos: r.efeitos, dias: r.dias } } }
    });
  }
}

let painel = null;
export function abrirCozinha() {
  painel ??= new PainelCozinha();
  return painel.render({ force: true });
}

/* ─── Comer ──────────────────────────────────────────────────────────────── */

function comensal() {
  return canvas?.tokens?.controlled?.[0]?.actor ?? game.user.character ?? null;
}

async function comer(prato) {
  const ator = comensal();
  if (!ator) return ui.notifications.warn(t('CozinhaSemComensal'));
  if (!ator.isOwner) return ui.notifications.warn(t('CozinhaSemPermissao', { nome: ator.name }));
  const limite = ator.items.some((i) => /^bom de garfo\b/i.test(i.name?.trim() ?? '')) ? 2 : 1;
  const atuais = ator.effects.filter((ef) => ef.getFlag(MODULE_ID, FLAG_PRATO));
  if (atuais.length >= limite) {
    const trocar = await foundry.applications.api.DialogV2.confirm({
      window: { title: t('CozinhaTrocarTitulo') },
      content: `<p>${esc(t('CozinhaTrocar', { nome: ator.name, prato: atuais[0].name }))}</p>`,
      rejectClose: false
    }).catch(() => false);
    if (!trocar) return;
    await atuais[0].delete();
  }
  const nomes = nomesPericias();
  const descricao = prato.efeitos.map((ef) => `<p>${esc(textoDoEfeito(ef, nomes))}</p>`).join('');
  await ator.createEmbeddedDocuments('ActiveEffect', [{
    name: t('CozinhaEfeitoNome', { nome: prato.nome }),
    img: 'icons/svg/regen.svg',
    description: descricao,
    changes: mudancasDoEfeito(prato.efeitos),
    duration: { seconds: 86400 * (Number(prato.dias) || 1), startTime: game.time.worldTime },
    flags: { [MODULE_ID]: { [FLAG_PRATO]: true } }
  }]);
  const pv = prato.efeitos.find((ef) => ef.tipo === 'pvTemp')?.valor ?? 0;
  const pm = prato.efeitos.find((ef) => ef.tipo === 'pmTemp')?.valor ?? 0;
  const mudancas = {};
  // Temporários não se somam: fica o maior.
  if (pv) mudancas['system.attributes.pv.temp'] = Math.max(Number(ator.system?.attributes?.pv?.temp) || 0, pv);
  if (pm) mudancas['system.attributes.pm.temp'] = Math.max(Number(ator.system?.attributes?.pm?.temp) || 0, pm);
  if (Object.keys(mudancas).length) await ator.update(mudancas);
  ui.notifications.info(t('CozinhaComeu', { nome: ator.name, prato: prato.nome }));
}

Hooks.on('renderChatMessageHTML', (message, html) => {
  const prato = message.getFlag?.(MODULE_ID, FLAG_PRATO);
  if (!prato) return;
  const raiz = html?.querySelector ? html : html?.[0];
  raiz?.querySelector('.t20g-prato-comer')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    comer(prato).catch((err) => console.error(`${MODULE_ID} | Comer prato`, err));
  });
});

/* ─── Botão nos controles ────────────────────────────────────────────────── */

Hooks.on('getSceneControlButtons', (controles) => {
  if (!ativo()) return;
  const tokens = controles.tokens;
  if (!tokens?.tools) return;
  tokens.tools['t20g-cozinha'] = {
    name: 't20g-cozinha',
    order: Object.keys(tokens.tools).length + 10,
    title: 'T20HaydGMTools.CozinhaTitulo',
    icon: 'fa-solid fa-utensils',
    button: true,
    // Só onChange: o v13 chama onChange E o onClick quando os dois existem.
    onChange: () => abrirCozinha()
  };
});

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, SETTING, {
    name: 'T20HaydGMTools.SettingCulinariaName',
    hint: 'T20HaydGMTools.SettingCulinariaHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true,
    onChange: () => ui.controls?.render?.()
  });
  game.settings.register(MODULE_ID, SETTING_PRATOS, { scope: 'world', config: false, type: Array, default: [] });
});
