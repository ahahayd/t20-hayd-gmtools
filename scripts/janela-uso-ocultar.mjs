/**
 * Linhas fixas da janela de uso que o jogador pode esconder (Gerenciar
 * automações): Flanqueando, Investida e Posição elevada. A escolha fica no
 * ator; escondida, a linha some e vem desmarcada, então não se aplica.
 */

import { ID_EFEITO_FLANCO } from './flanco.mjs';
import { ID_EFEITO_ELEVADA, ID_EFEITO_INVESTIDA } from './situacionais.mjs';

const MODULE_ID = 't20-hayd-gmtools';
export const FLAG_OCULTAR = 'ocultarNaJanelaDeUso';

/** Cada opção: chave gravada, id do efeito, configuração que a liga e texto. */
export const OPCOES_OCULTAR = [
  { chave: 'flanco', id: ID_EFEITO_FLANCO, setting: 'flanqueamento', rotulo: 'OcultarFlanqueando' },
  { chave: 'investida', id: ID_EFEITO_INVESTIDA, setting: 'investida', rotulo: 'OcultarInvestida' },
  { chave: 'elevada', id: ID_EFEITO_ELEVADA, setting: 'posicaoElevada', rotulo: 'OcultarElevada' }
];

const ligada = (setting) => {
  try { return !!game.settings.get(MODULE_ID, setting); }
  catch { return false; }
};

/** Opções que fazem sentido para o ator: personagem, com a regra ligada no mundo. */
export function opcoesDoAtor(ator) {
  if (ator?.type !== 'character') return [];
  return OPCOES_OCULTAR.filter((op) => ligada(op.setting));
}

/** Ids dos efeitos que o ator escondeu. */
export function idsOcultos(ator) {
  const escolha = ator?.flags?.[MODULE_ID]?.[FLAG_OCULTAR] ?? {};
  return OPCOES_OCULTAR.filter((op) => escolha[op.chave]).map((op) => op.id);
}

/** Seção do painel Gerenciar automações. */
export function htmlSecao(ator) {
  const opcoes = opcoesDoAtor(ator);
  if (!opcoes.length) return '';
  const escolha = ator.flags?.[MODULE_ID]?.[FLAG_OCULTAR] ?? {};
  const linhas = opcoes.map((op) => `<label class="t20g-contadores-linha">
      <span class="t20g-contadores-icone"><i class="fa-solid fa-eye-slash"></i></span>
      <span class="t20g-contadores-texto"><b>${game.i18n.localize(`T20HaydGMTools.${op.rotulo}`)}</b></span>
      <input type="checkbox" data-ocultar-uso="${op.chave}" ${escolha[op.chave] ? 'checked' : ''}>
    </label>`).join('');
  return `<section class="t20g-painel t20g-contadores-secao">
      <header class="t20g-painel__topo"><span class="t20g-rotulo">${game.i18n.localize('T20HaydGMTools.OcultarTitulo')}</span></header>
      <div class="t20g-painel__corpo t20g-painel__corpo--liso">
        <p class="t20g-apoio t20g-contadores-ajuda-secao">${game.i18n.localize('T20HaydGMTools.OcultarAjuda')}</p>
        ${linhas}
      </div>
    </section>`;
}

/** Lê as caixas do painel (null se a seção não estava lá). */
export function lerSecao(form) {
  const caixas = [...form.querySelectorAll('[data-ocultar-uso]')];
  if (!caixas.length) return null;
  return Object.fromEntries(caixas.map((c) => [c.dataset.ocultarUso, c.checked]));
}

/** Grava a escolha; devolve true se mudou algo. */
export async function aplicarSecao(ator, escolha) {
  if (!escolha) return false;
  const atual = ator.flags?.[MODULE_ID]?.[FLAG_OCULTAR] ?? {};
  const mudou = Object.entries(escolha).some(([chave, valor]) => !!atual[chave] !== valor);
  if (mudou) await ator.setFlag(MODULE_ID, FLAG_OCULTAR, { ...atual, ...escolha });
  return mudou;
}
