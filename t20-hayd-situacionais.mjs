/**
 * T20 Hayd GMTools | Investida e Posição elevada na janela de uso
 *
 * Mesmo molde do Flanqueando: uma linha de efeito de uso com id fixo. Até a
 * primeira janela de uso de uma arma em que o efeito vale, ele só existe em
 * memória; a partir dela fica na ficha, e o jogador pode editá-lo (um poder
 * que aumenta o bônus da investida, por exemplo). Apagado, volta ao padrão na
 * janela seguinte.
 *
 * - Investida (LB p. 235): +2 no ataque corpo a corpo, vem desmarcada. O −2
 *   na Defesa até o próximo turno fica por conta do jogador.
 * - Posição elevada (LB p. 239): +2 no ataque à distância. Com disparo ou
 *   arremesso, vem marcada quando o token está mais alto que todos os alvos.
 *
 * A regra está em scripts/situacionais.mjs.
 */

import {
  ID_EFEITO_ELEVADA, ID_EFEITO_INVESTIDA, dadosDoEfeitoDeElevada, dadosDoEfeitoDeInvestida,
  ehCorpoACorpo, ehSoADistancia, estaElevado, podeSerADistancia
} from './scripts/situacionais.mjs';
import {
  garantirLista, montarLinhaVirtual, registrarEfeitoVirtual, registrarFiltroDeEfeito
} from './t20-hayd-manobra.mjs';
import { ID_EFEITO_FLANCO } from './scripts/flanco.mjs';
import { paraOSistema } from './scripts/versao.mjs';

const MODULE_ID = 't20-hayd-gmtools';

const t = (chave) => game.i18n.localize(`T20HaydGMTools.${chave}`);

function ligado(setting) {
  try { return !!game.settings.get(MODULE_ID, setting); }
  catch { return false; }
}

function tokenDe(ator) {
  return ator.token?.object
    ?? canvas.tokens?.controlled.find((o) => o.actor === ator)
    ?? ator.getActiveTokens()[0];
}

function elevadoContraOsAlvos(item) {
  const token = canvas.ready ? tokenDe(item.actor) : null;
  if (!token) return false;
  return estaElevado(token.document.elevation, [...game.user.targets].map((alvo) => alvo.document.elevation));
}

const EFEITOS = [
  {
    id: ID_EFEITO_INVESTIDA,
    setting: 'investida',
    nome: 'Investida',
    dados: dadosDoEfeitoDeInvestida,
    usa: (item) => ehCorpoACorpo(item.system?.proposito),
    marcado: () => false
  },
  {
    id: ID_EFEITO_ELEVADA,
    setting: 'posicaoElevada',
    nome: 'PosicaoElevada',
    dados: dadosDoEfeitoDeElevada,
    usa: (item) => podeSerADistancia(item.system?.proposito),
    marcado: (item) => ehSoADistancia(item.system?.proposito) && elevadoContraOsAlvos(item)
  }
];

function vale(def, item) {
  return ligado(def.setting) && item?.type === 'arma' && !!item.actor && def.usa(item);
}

function dadosDoEfeito(def, ator) {
  return paraOSistema(def.dados({ nome: t(def.nome), origem: ator.uuid }));
}

for (const def of EFEITOS) {
  registrarEfeitoVirtual((item) => (vale(def, item) && !item.actor.effects.has(def.id)
    ? new CONFIG.ActiveEffect.documentClass(dadosDoEfeito(def, item.actor), { parent: item.actor })
    : null));
  registrarFiltroDeEfeito((efeito, item) => efeito.id !== def.id || vale(def, item));
}

const criando = new Set();

/** Grava o efeito na ficha. Quem não pode gravar segue com o efeito em memória. */
async function garantirEfeito(def, ator) {
  if (!['character', 'npc'].includes(ator.type) || ator.effects.has(def.id)) return;
  // Token não vinculado herda do ator do mundo: é lá que o Mestre edita.
  const dono = ator.isToken ? game.actors.get(ator.id) : ator;
  const chave = `${def.id}:${dono?.uuid}`;
  if (!dono?.isOwner || dono.pack || dono.effects.has(def.id) || criando.has(chave)) return;
  criando.add(chave);
  try {
    await dono.createEmbeddedDocuments('ActiveEffect', [dadosDoEfeito(def, dono)], { keepId: true });
  } finally {
    criando.delete(chave);
  }
}

Hooks.on('renderAbilityUseDialog', (app, html) => {
  const raiz = html?.[0] ?? html;
  const form = raiz?.querySelector?.('#ability-use-form') ?? raiz;
  const item = app?.item;
  if (!form?.querySelector || !item) return;
  const efeitos = item.applicableOnUseEffects ?? item.validOnUseEffects ?? [];

  for (const def of EFEITOS) {
    if (!vale(def, item)) continue;
    garantirEfeito(def, item.actor).catch((err) =>
      console.error(`${MODULE_ID} | Falha ao gravar o efeito ${def.nome}`, err));
    const efeito = efeitos.find((ef) => ef.id === def.id);
    if (!efeito) continue;

    const lista = garantirLista(form, true);
    const linha = form.querySelector(`input[name="aprs.${def.id}.aplica"]`)?.closest('li')
      ?? montarLinhaVirtual(efeito);
    const caixa = linha.querySelector('input[type=checkbox]');
    if (caixa) caixa.checked = caixa.defaultChecked = def.marcado(item);
    // Logo abaixo do flanco (ou da manobra), junto das outras situações de combate.
    const ancora = lista.querySelector(`input[name="aprs.${ID_EFEITO_FLANCO}.aplica"]`)?.closest('li')
      ?? [...lista.querySelectorAll('.t20g-manobra-filha')].at(-1)
      ?? lista.querySelector('.t20g-manobra') ?? lista.querySelector('.items-header');
    const ultimaSituacao = [...lista.querySelectorAll('li.t20g-situacional')].at(-1);
    linha.classList.add('t20g-situacional');
    (ultimaSituacao ?? ancora)?.after(linha);
  }
});

Hooks.once('init', () => {
  for (const [chave, nome] of [['investida', 'Investida'], ['posicaoElevada', 'Elevada']]) {
    game.settings.register(MODULE_ID, chave, {
      name: `T20HaydGMTools.Setting${nome}Name`,
      hint: `T20HaydGMTools.Setting${nome}Hint`,
      scope: 'world',
      config: true,
      type: Boolean,
      default: false
    });
  }
});
