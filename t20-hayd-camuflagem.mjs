/**
 * T20 Hayd GMTools | Camuflagem leve e total
 *
 * Um botão no HUD do token marca a camuflagem dele: nenhuma, leve ou total
 * (clique avança, botão direito limpa). Todo cartão de ataque feito contra
 * um alvo camuflado (ou invisível, ou por um atacante cego) leva o d10 da
 * chance de falha, rolado uma vez na criação do cartão: todos veem o mesmo
 * resultado. A regra está em scripts/camuflagem.mjs.
 */

import { FLAG_CAMUFLAGEM, FLAG_FALHAS, chanceDeFalha, falhou, proximoEstado } from './scripts/camuflagem.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING = 'camuflagem';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function ativo() {
  try { return !!game.settings.get(MODULE_ID, SETTING); }
  catch { return false; }
}

const ICONES = { '': 'fa-cloud', leve: 'fa-smog', total: 'fa-eye-slash' };

/* ─── Botão no HUD ────────────────────────────────────────────────────────── */

Hooks.on('renderTokenHUD', (hud, html) => {
  if (!ativo()) return;
  const el = html?.querySelector ? html : (html?.[0] ?? null);
  const token = hud?.document;
  const coluna = el?.querySelector('.col.left');
  if (!token || !coluna || coluna.querySelector('.t20g-hud-camuflagem')) return;

  const estado = token.getFlag(MODULE_ID, FLAG_CAMUFLAGEM) ?? '';
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = `control-icon t20g-hud-camuflagem${estado ? ' active' : ''}`;
  botao.innerHTML = `<i class="fa-solid ${ICONES[estado] ?? ICONES['']}" inert></i>`;
  botao.dataset.tooltip = `${t('CamuflagemHud')}: ${t(`CamuflagemEstado.${estado || 'nenhuma'}`)}`;

  const gravar = async (valor) => {
    if (valor) await token.setFlag(MODULE_ID, FLAG_CAMUFLAGEM, valor);
    else await token.unsetFlag(MODULE_ID, FLAG_CAMUFLAGEM);
    hud.render();
  };
  botao.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    gravar(proximoEstado(estado));
  });
  botao.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    gravar('');
  });
  coluna.appendChild(botao);
});

/* ─── d10 no cartão de ataque ────────────────────────────────────────────── */

function temFaro(ator) {
  if (!ator) return false;
  return ator.items?.some((item) => /^faro\b/i.test(item.name?.trim() ?? ''))
    || /\bfaro\b/i.test(String(ator.system?.tracos?.sentidos?.value ?? ator.system?.tracos?.sentidos ?? ''));
}

function d10() {
  return Math.ceil(CONFIG.Dice.randomUniform() * 10) || 1;
}

Hooks.on('preCreateChatMessage', (message) => {
  if (!ativo() || !game.user.targets.size) return;
  const rolls = message.rolls ?? [];
  if (!rolls.some((r) => r.options?.type === 'attack')) return;

  const atacante = ChatMessage.getSpeakerActor(message.speaker);
  const atacanteCego = !!atacante?.statuses?.has('cego');
  const faro = temFaro(atacante);

  const falhas = [];
  for (const alvo of game.user.targets) {
    const camuflagem = alvo.document.getFlag(MODULE_ID, FLAG_CAMUFLAGEM) ?? '';
    const alvoInvisivel = !!alvo.actor?.statuses?.has('invisivel');
    const { chance, motivo } = chanceDeFalha({ camuflagem, alvoInvisivel, atacanteCego, faro });
    if (!chance) continue;
    const dado = d10();
    falhas.push({ nome: alvo.document.name, chance, motivo, d10: dado, falhou: falhou(dado, chance) });
  }
  if (falhas.length) message.updateSource({ [`flags.${MODULE_ID}.${FLAG_FALHAS}`]: falhas });
});

Hooks.on('renderChatMessageHTML', (message, html) => {
  const falhas = message.getFlag?.(MODULE_ID, FLAG_FALHAS);
  if (!falhas?.length) return;
  const raiz = html?.querySelector ? html : html?.[0];
  const card = raiz?.querySelector?.('.chat-card') ?? raiz?.querySelector?.('.message-content');
  if (!card || card.querySelector('.t20g-falha')) return;

  const bloco = document.createElement('div');
  bloco.className = 't20g-falha';
  bloco.innerHTML = falhas.map((f) => {
    const origem = t(`CamuflagemMotivo.${f.motivo}`);
    const resultado = f.falhou ? t('CamuflagemErra') : t('CamuflagemPassa');
    return `<div class="t20g-falha-linha ${f.falhou ? 't20g-falha-erra' : 't20g-falha-passa'}">
        <i class="fa-solid ${f.falhou ? 'fa-cloud-bolt' : 'fa-crosshairs'}"></i>
        <span>${esc(t('CamuflagemLinha', { nome: f.nome, origem, chance: f.chance }))}</span>
        <span class="t20g-falha-dado">d10: ${Number(f.d10)}</span>
        <strong>${esc(resultado)}</strong>
      </div>`;
  }).join('');
  const primeiraRolagem = card.querySelector('.roll, .dice-roll');
  if (primeiraRolagem) primeiraRolagem.before(bloco);
  else card.appendChild(bloco);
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
