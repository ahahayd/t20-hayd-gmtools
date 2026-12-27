/**
 * Dica de automação disponível.
 *
 * Quem adiciona na ficha um poder que o GMTools sabe automatizar (o nome bate
 * por inteiro com o catálogo: Engenhoqueiro, Golpe Mágico...) e ainda não
 * ligou a automação recebe:
 * - uma mensagem no chat, só para ele, com "Ativar automação" em cada poder
 *   (vários poderes de uma vez, como ao importar um personagem, saem numa
 *   mensagem só);
 * - o botão "Automações" da ficha do item brilhando.
 * No Planejador de Níveis o aviso sai na própria janela, e não no chat.
 * Ignorar não custa nada: a mensagem fica lá e o brilho some quando a
 * automação é ligada. Dá para desligar as dicas nas configurações.
 */

import { MODULE_ID, automacoesAtivas } from './runtime.mjs';
import { automacoesPara, idAutomacao } from './estado.mjs';
import { automacaoSugeridaForte } from './sugestao.mjs';

export const SETTING_DICA = 'dicaAutomacao';
const CLASSE_BOTAO = 't20g-dica-ativar';
const ESPERA_MS = 400;

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));

export function registrarConfiguracaoDica() {
  game.settings.register(MODULE_ID, SETTING_DICA, {
    name: 'T20HaydGMTools.SettingDicaAutomacaoName',
    hint: 'T20HaydGMTools.SettingDicaAutomacaoHint',
    scope: 'client',
    config: true,
    type: Boolean,
    default: true
  });
}

export function dicasLigadas() {
  if (!automacoesAtivas()) return false;
  try { return !!game.settings.get(MODULE_ID, SETTING_DICA); }
  catch { return true; }
}

/** `tipo|nome` → automação (ou null). O catálogo não muda, e uma varredura do
 *  grupo repete a mesma pergunta para centenas de itens a cada redesenho. */
const sugestoesPorNome = new Map();

/** Automação que o item poderia ligar e ainda não ligou (ou null). */
export function sugestaoPendente(item) {
  if (!item || idAutomacao(item)) return null;
  const chave = `${item.type}|${item.name}`;
  if (!sugestoesPorNome.has(chave)) {
    sugestoesPorNome.set(chave, automacaoSugeridaForte(item.name, automacoesPara(item)));
  }
  return sugestoesPorNome.get(chave);
}

/* ─── Mensagem ao adicionar na ficha ─────────────────────────────────────── */

const pendentesPorAtor = new Map(); // atorId → { ator, itens: Set, timer }

export function aoCriarItem(item, userId, opcoes) {
  // O Planejador de Níveis avisa na própria janela
  if (userId !== game.user.id || opcoes?.t20gSemDica || !dicasLigadas()) return;
  const ator = item?.parent;
  if (ator?.documentName !== 'Actor' || !item.isOwner || !sugestaoPendente(item)) return;

  const fila = pendentesPorAtor.get(ator.id) ?? { ator, itens: new Set(), timer: null };
  fila.itens.add(item.id);
  clearTimeout(fila.timer);
  fila.timer = setTimeout(() => {
    pendentesPorAtor.delete(ator.id);
    enviarDica(ator, [...fila.itens]).catch((err) =>
      console.error(`${MODULE_ID} | Falha ao enviar a dica de automação`, err));
  }, ESPERA_MS);
  pendentesPorAtor.set(ator.id, fila);
}

async function enviarDica(ator, ids) {
  const itens = ids.map((id) => ator.items.get(id)).filter((i) => i && sugestaoPendente(i));
  if (!itens.length) return;
  const linhas = itens.map((item) => `<li class="t20g-dica-linha">
      <span><b>${esc(item.name)}</b></span>
      <button type="button" class="${CLASSE_BOTAO}" data-item-uuid="${esc(item.uuid)}">
        <i class="fa-solid fa-wand-magic-sparkles"></i> ${esc(game.i18n.localize('T20HaydGMTools.DicaAtivar'))}
      </button>
    </li>`).join('');
  await ChatMessage.create({
    whisper: [game.user.id],
    speaker: { alias: 'T20 Hayd GMTools' },
    content: `<div class="t20g-dica-automacao">
      <p><i class="fa-solid fa-lightbulb"></i> ${game.i18n.format(
        itens.length === 1 ? 'T20HaydGMTools.DicaTextoUm' : 'T20HaydGMTools.DicaTextoVarios',
        { ator: esc(ator.name) })}</p>
      <ul>${linhas}</ul>
      <p class="t20g-dica-nota">${esc(game.i18n.localize('T20HaydGMTools.DicaNota'))}</p>
    </div>`
  });
}

/** Liga os botões da mensagem (e apaga os de poderes já automatizados). */
export function ligarBotoesDica(html, abrirDialogo) {
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  for (const botao of raiz?.querySelectorAll?.(`.${CLASSE_BOTAO}`) ?? []) {
    const item = fromUuidSync(botao.dataset.itemUuid);
    if (!item || idAutomacao(item)) {
      botao.disabled = true;
      botao.innerHTML = `<i class="fa-solid fa-check"></i> ${esc(game.i18n.localize(
        item ? 'T20HaydGMTools.DicaJaAtiva' : 'T20HaydGMTools.DicaSumiu'))}`;
      continue;
    }
    botao.addEventListener('click', (ev) => {
      ev.preventDefault();
      abrirDialogo(item);
    });
  }
}

/* ─── Botão "Automações" brilhando na ficha do item ──────────────────────── */

/**
 * O botão do cabeçalho tem de ter UMA classe só: as fichas v1 do Foundry acham
 * o botão clicado com `classList.contains(b.class)`, e uma classe com espaço
 * ("t20g-automacao t20g-automacao--sugerida") nunca bate — o clique quebrava
 * com "Cannot read properties of undefined (reading 'onclick')". O brilho
 * entra depois, já no HTML desenhado.
 */
export function anotarBotaoSugerido(app, html) {
  const raiz = html instanceof HTMLElement ? html : (html?.[0] ?? app?.element?.[0] ?? app?.element);
  const item = app?.document ?? app?.object;
  const botao = raiz?.closest?.('.app, .application')?.querySelector?.('.header-button.t20g-automacao')
    ?? raiz?.querySelector?.('.header-button.t20g-automacao');
  const sugerida = dicasLigadas() ? sugestaoPendente(item) : null;
  if (!botao || !sugerida) return;
  botao.classList.add('t20g-automacao--sugerida');
  botao.dataset.tooltip = game.i18n.format('T20HaydGMTools.DicaTooltip', { nome: sugerida.nome });
}

/** Automação ligada com a ficha aberta: o cabeçalho não se redesenha sozinho. */
export function apagarBrilho(item) {
  if (sugestaoPendente(item)) return;
  for (const app of Object.values(item?.apps ?? {})) {
    const raiz = app?.element?.[0] ?? app?.element;
    for (const botao of raiz?.querySelectorAll?.('.t20g-automacao--sugerida') ?? []) {
      botao.classList.remove('t20g-automacao--sugerida');
      delete botao.dataset.tooltip;
    }
  }
}
