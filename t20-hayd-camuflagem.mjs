/**
 * T20 Hayd GMTools | Camuflagem leve e total
 *
 * O botão no HUD do token abre uma janelinha com uma régua de três posições
 * (sem camuflagem, leve, total): arrasta o pino, clica num rótulo ou usa as
 * setas do teclado. Botão direito no HUD limpa. Quando alguém ataca um alvo
 * camuflado (ou invisível, ou o atacante está cego), sai no chat um aviso
 * logo depois do ataque, com um botão por alvo para rolar o d10 da chance de
 * falha. A regra está em
 * scripts/camuflagem.mjs.
 */

import { ESTADOS_CAMUFLAGEM, FLAG_CAMUFLAGEM, chanceDeFalha, falhou } from './scripts/camuflagem.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING = 'camuflagem';
const FLAG_ALERTA = 'alertaCamuflagem';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function ativo() {
  try { return !!game.settings.get(MODULE_ID, SETTING); }
  catch { return false; }
}

const ICONES = { '': 'fa-cloud', leve: 'fa-smog', total: 'fa-eye-slash' };
const estadoDe = (token) => token?.getFlag(MODULE_ID, FLAG_CAMUFLAGEM) ?? '';

async function gravarEstado(token, valor) {
  if (!token?.isOwner) return ui.notifications.warn(t('CamuflagemSemPermissao'));
  if (valor) await token.setFlag(MODULE_ID, FLAG_CAMUFLAGEM, valor);
  else await token.unsetFlag(MODULE_ID, FLAG_CAMUFLAGEM);
}

/* ─── Janela da régua ─────────────────────────────────────────────────────── */

class JanelaCamuflagem extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes: ['t20g-camuflagem-janela'],
    window: { icon: 'fa-solid fa-smog', minimizable: false, resizable: false },
    position: { width: 420, height: 'auto' }
  };

  static abertas = new Map();

  /** Abre (ou fecha, se já aberta) a janela do token. */
  static alternar(token) {
    const aberta = this.abertas.get(token.uuid);
    if (aberta) return aberta.close();
    const janela = new this(token);
    this.abertas.set(token.uuid, janela);
    return janela.render({ force: true });
  }

  constructor(token) {
    super({ id: `t20g-camuflagem-${token.id}` });
    this.token = token;
  }

  get title() {
    return `${t('CamuflagemTitulo')}: ${this.token.name}`;
  }

  async _renderHTML() {
    const indice = Math.max(0, ESTADOS_CAMUFLAGEM.indexOf(estadoDe(this.token)));
    const ultimo = ESTADOS_CAMUFLAGEM.length - 1;
    const pontos = ESTADOS_CAMUFLAGEM.map((_, i) => `<span class="t20g-cam-ponto" style="left: ${(i / ultimo) * 100}%"></span>`).join('');
    const rotulos = ESTADOS_CAMUFLAGEM.map((estado, i) => `<div class="t20g-cam-rotulo" role="button" tabindex="-1" data-indice="${i}">
        <i class="fa-solid ${ICONES[estado]}"></i>
        <span class="t20g-cam-nome">${esc(t(`CamuflagemRegua.${estado || 'nenhuma'}`))}</span>
        <span class="t20g-cam-chance">${esc(t(`CamuflagemReguaChance.${estado || 'nenhuma'}`))}</span>
      </div>`).join('');
    const corpo = document.createElement('div');
    corpo.className = 't20g-cam-corpo';
    corpo.innerHTML = `<div class="t20g-cam-regua">
        <div class="t20g-cam-linha"><div class="t20g-cam-preenchido"></div></div>
        ${pontos}
        <div class="t20g-cam-pino" role="slider" tabindex="0" aria-label="${esc(t('CamuflagemTitulo'))}"
          aria-valuemin="0" aria-valuemax="${ultimo}" aria-valuenow="${indice}"></div>
      </div>
      <div class="t20g-cam-rotulos">${rotulos}</div>
      <p class="t20g-cam-dica">${esc(t('CamuflagemReguaDica'))}</p>`;
    this.#mostrar(corpo, indice / ultimo, indice);
    return corpo;
  }

  _replaceHTML(resultado, conteudo) {
    conteudo.replaceChildren(resultado);
  }

  /** Põe o pino em `fracao` (0 a 1) e marca o rótulo `indice`. */
  #mostrar(raiz, fracao, indice) {
    raiz.style.setProperty('--t20g-cam-pos', `${fracao * 100}%`);
    raiz.querySelector('.t20g-cam-pino')?.setAttribute('aria-valuenow', String(indice));
    raiz.querySelectorAll('.t20g-cam-rotulo').forEach((r) => r.classList.toggle('ativo', Number(r.dataset.indice) === indice));
  }

  #escolher(indice) {
    const ultimo = ESTADOS_CAMUFLAGEM.length - 1;
    const i = Math.min(ultimo, Math.max(0, indice));
    this.#mostrar(this.element.querySelector('.t20g-cam-corpo'), i / ultimo, i);
    if (ESTADOS_CAMUFLAGEM[i] !== estadoDe(this.token)) gravarEstado(this.token, ESTADOS_CAMUFLAGEM[i]);
  }

  _onRender() {
    const corpo = this.element.querySelector('.t20g-cam-corpo');
    const regua = corpo.querySelector('.t20g-cam-regua');
    const pino = corpo.querySelector('.t20g-cam-pino');
    const ultimo = ESTADOS_CAMUFLAGEM.length - 1;
    const fracaoDe = (ev) => {
      const caixa = regua.getBoundingClientRect();
      return Math.min(1, Math.max(0, (ev.clientX - caixa.left) / caixa.width));
    };

    // Arrastar: o pino acompanha o mouse e, ao soltar, encaixa na posição mais próxima.
    regua.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      regua.setPointerCapture(ev.pointerId);
      corpo.classList.add('arrastando');
      const mover = (e) => {
        const f = fracaoDe(e);
        this.#mostrar(corpo, f, Math.round(f * ultimo));
      };
      const soltar = (e) => {
        regua.removeEventListener('pointermove', mover);
        regua.removeEventListener('pointerup', soltar);
        regua.removeEventListener('pointercancel', soltar);
        corpo.classList.remove('arrastando');
        this.#escolher(Math.round(fracaoDe(e) * ultimo));
        pino.focus();
      };
      mover(ev);
      regua.addEventListener('pointermove', mover);
      regua.addEventListener('pointerup', soltar);
      regua.addEventListener('pointercancel', soltar);
    });
    pino.addEventListener('keydown', (ev) => {
      const atual = Number(pino.getAttribute('aria-valuenow')) || 0;
      const passo = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[ev.key];
      if (passo) { ev.preventDefault(); this.#escolher(atual + passo); }
      else if (ev.key === 'Home') { ev.preventDefault(); this.#escolher(0); }
      else if (ev.key === 'End') { ev.preventDefault(); this.#escolher(ultimo); }
    });
    corpo.querySelectorAll('.t20g-cam-rotulo').forEach((r) => r.addEventListener('click', () => this.#escolher(Number(r.dataset.indice))));
  }

  _onClose(opcoes) {
    super._onClose?.(opcoes);
    JanelaCamuflagem.abertas.delete(this.token.uuid);
  }
}

/* ─── Botão no HUD ────────────────────────────────────────────────────────── */

Hooks.on('renderTokenHUD', (hud, html) => {
  if (!ativo()) return;
  const el = html?.querySelector ? html : (html?.[0] ?? null);
  const token = hud?.document;
  const coluna = el?.querySelector('.col.left');
  if (!token || !coluna || coluna.querySelector('.t20g-hud-camuflagem')) return;

  const estado = estadoDe(token);
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = `control-icon t20g-hud-camuflagem${estado ? ' active' : ''}`;
  botao.innerHTML = `<i class="fa-solid ${ICONES[estado] ?? ICONES['']}" inert></i>`;
  botao.dataset.tooltip = `${t('CamuflagemHud')}: ${t(`CamuflagemEstado.${estado || 'nenhuma'}`)}`;

  botao.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    JanelaCamuflagem.alternar(token);
  });
  botao.addEventListener('contextmenu', async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    await gravarEstado(token, '');
  });
  coluna.appendChild(botao);
});

// Mudou a camuflagem (aqui ou em outro cliente): HUD e janela acompanham.
Hooks.on('updateToken', (token, mudancas) => {
  if (!foundry.utils.hasProperty(mudancas, `flags.${MODULE_ID}`)) return;
  JanelaCamuflagem.abertas.get(token.uuid)?.render();
  if (canvas.tokens?.hud?.document === token) canvas.tokens.hud.render();
});

/* ─── Aviso no chat com o botão do d10 ───────────────────────────────────── */

function temFaro(ator) {
  if (!ator) return false;
  return ator.items?.some((item) => /^faro\b/i.test(item.name?.trim() ?? ''))
    || /\bfaro\b/i.test(String(ator.system?.tracos?.sentidos?.value ?? ator.system?.tracos?.sentidos ?? ''));
}

function ehAtaque(message) {
  return (message.rolls ?? []).some((r) => r.options?.type === 'attack');
}

// Só no cliente de quem atacou: é ele quem tem os alvos marcados.
Hooks.on('createChatMessage', async (message, _opcoes, userId) => {
  if (userId !== game.user.id || !ativo() || !game.user.targets.size || !ehAtaque(message)) return;

  const atacante = ChatMessage.getSpeakerActor(message.speaker);
  const atacanteCego = !!atacante?.statuses?.has('cego');
  const faro = temFaro(atacante);

  const linhas = [];
  for (const alvo of game.user.targets) {
    const camuflagem = estadoDe(alvo.document);
    const alvoInvisivel = !!alvo.actor?.statuses?.has('invisivel');
    const { chance, motivo } = chanceDeFalha({ camuflagem, alvoInvisivel, atacanteCego, faro });
    if (chance) linhas.push({ nome: alvo.document.name, chance, motivo, d10: null, falhou: null });
  }
  if (!linhas.length) return;

  const resumo = linhas.map((l) => t('CamuflagemLinha', { nome: l.nome, origem: t(`CamuflagemMotivo.${l.motivo}`), chance: l.chance })).join('; ');
  await ChatMessage.create({
    speaker: message.speaker,
    whisper: message.whisper ?? [],
    blind: message.blind ?? false,
    content: `<p>${esc(t('CamuflagemAlertaTitulo'))}: ${esc(resumo)}</p>`,
    flags: { [MODULE_ID]: { [FLAG_ALERTA]: { ataque: message.id, linhas } } }
  });
});

function faixaDoD10(chance) {
  const ate = Math.round(chance / 10);
  return ate === 1 ? '1' : `1–${ate}`;
}

function linhaDoAlerta(linha, indice, podeRolar) {
  const origem = t(`CamuflagemMotivo.${linha.motivo}`);
  const rolado = Number.isFinite(linha.d10);
  const estado = !rolado ? 'pendente' : (linha.falhou ? 'erra' : 'passa');
  let acao;
  if (rolado) {
    acao = `<span class="t20g-camuflagem-dado">d10: ${Number(linha.d10)}</span>
      <strong>${esc(linha.falhou ? t('CamuflagemErra') : t('CamuflagemPassa'))}</strong>`;
  } else if (podeRolar) {
    acao = `<button type="button" class="t20g-camuflagem-rolar" data-indice="${indice}">
        <i class="fa-solid fa-dice"></i> ${esc(t('CamuflagemRolar'))}</button>`;
  } else {
    acao = `<em>${esc(t('CamuflagemAguardando'))}</em>`;
  }
  return `<div class="t20g-camuflagem-linha t20g-camuflagem-${estado}">
      <div class="t20g-camuflagem-alvo">
        <i class="fa-solid ${rolado ? (linha.falhou ? 'fa-cloud-bolt' : 'fa-crosshairs') : (ICONES[linha.motivo] ?? 'fa-eye-low-vision')}"></i>
        <span><b>${esc(linha.nome)}</b> · ${esc(origem)}</span>
        <small>${esc(t('CamuflagemRegra', { chance: linha.chance, faixa: faixaDoD10(linha.chance) }))}</small>
      </div>
      <div class="t20g-camuflagem-acao">${acao}</div>
    </div>`;
}

async function rolarFalha(message, indice) {
  const dados = foundry.utils.deepClone(message.getFlag(MODULE_ID, FLAG_ALERTA));
  const linha = dados?.linhas?.[indice];
  if (!linha || Number.isFinite(linha.d10)) return;
  const rolagem = await new Roll('1d10').evaluate();
  if (game.dice3d) {
    await game.dice3d.showForRoll(rolagem, game.user, true, message.whisper?.length ? message.whisper : null, message.blind);
  }
  linha.d10 = rolagem.total;
  linha.falhou = falhou(rolagem.total, linha.chance);
  await message.setFlag(MODULE_ID, FLAG_ALERTA, dados);
}

Hooks.on('renderChatMessageHTML', (message, html) => {
  const dados = message.getFlag?.(MODULE_ID, FLAG_ALERTA);
  if (!dados?.linhas?.length) return;
  const raiz = html?.querySelector ? html : html?.[0];
  const conteudo = raiz?.querySelector?.('.message-content');
  if (!conteudo) return;

  const podeRolar = message.isOwner;
  conteudo.innerHTML = `<div class="t20g-camuflagem-alerta">
      <header><i class="fa-solid fa-smog"></i> ${esc(t('CamuflagemAlertaTitulo'))}</header>
      ${dados.linhas.map((linha, i) => linhaDoAlerta(linha, i, podeRolar)).join('')}
    </div>`;
  conteudo.querySelectorAll('.t20g-camuflagem-rolar').forEach((botao) => botao.addEventListener('click', async (ev) => {
    ev.preventDefault();
    botao.disabled = true;
    try { await rolarFalha(message, Number(botao.dataset.indice)); }
    catch (err) {
      console.error(`${MODULE_ID} | Falha ao rolar a chance de falha`, err);
      botao.disabled = false;
    }
  }));
});

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, SETTING, {
    name: 'T20HaydGMTools.SettingCamuflagemName',
    hint: 'T20HaydGMTools.SettingCamuflagemHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true
  });
});
