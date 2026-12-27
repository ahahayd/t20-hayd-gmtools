/**
 * T20 Hayd GMTools | Manobra Quebrar: o dano vai para um item do alvo
 *
 * Quando o dano aplicado vem de um cartão marcado como "Manobra: Quebrar",
 * em vez de ir para o personagem abre um painel com os itens dele. O item
 * escolhido perde PV (descontada a RD), e o chat diz quanto ele sofreu e
 * quanto sobrou. A gravação leva `danoNoItem`: com o T20 Hayd Itens ativo,
 * o item que chega a 0 PV fica destruído.
 *
 * PV e RD são os campos do próprio sistema (`system.pv`, `system.rd`). Item
 * que ainda não tem PV recebe o valor da Tabela 5-4 (LB p. 239) na hora,
 * e o painel deixa corrigir antes de aplicar.
 */

import { FLAG_RESPOSTA, FLAG_TIPO, danoNoObjeto, estatisticasDeObjeto } from './scripts/manobra.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const ITENS = 't20-hayd-itens';
const OPCOES = { danoNoItem: true };
const SETTING = 'manobraUso';
const SOCKET = `module.${MODULE_ID}`;
const TIPO_SOCKET = 'quebrarItem';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function ativo() {
  try { return !!game.settings.get(MODULE_ID, SETTING); }
  catch { return false; }
}

/** Cartão de Quebrar que contém esta rolagem (a mesma instância ou a mesma fórmula e total). */
function cartaoDeQuebrar(aplicada) {
  // Quem ajusta o dano antes de aplicar manda uma cópia que aponta para a rolagem do cartão.
  const rolagem = aplicada?.original ?? aplicada;
  if (!rolagem) return null;
  const recentes = game.messages.contents.slice(-80).reverse();
  for (const mensagem of recentes) {
    if (mensagem.getFlag(MODULE_ID, FLAG_TIPO) !== 'quebrar') continue;
    if (mensagem.getFlag(MODULE_ID, FLAG_RESPOSTA)) continue;
    const rolls = mensagem.rolls ?? [];
    if (rolls.includes(rolagem)) return mensagem;
    if (rolls.some((r) => r.formula === rolagem.formula && r.total === rolagem.total && r.options?.type !== 'attack')) {
      return mensagem;
    }
  }
  return null;
}

const FISICOS = ['arma', 'equipamento', 'consumivel', 'tesouro'];

function estatisticasPadrao(item) {
  return estatisticasDeObjeto({
    tipoItem: item.type,
    empunhadura: item.system?.empunhadura,
    tipoEquip: item.system?.tipo,
    nome: item.name,
    bonusDefesa: Number(item.system?.armadura?.value) || 0
  });
}

/** PV atual, PV máximo e RD do item; os do sistema quando preenchidos, senão os da tabela. */
function estadoDoItem(item) {
  const pvMax = Number(item.system?.pv?.max) || 0;
  // 0 de 3 é o valor de fábrica do sistema: ninguém preencheu os PV ainda.
  const deFabrica = pvMax === 3 && !Number(item.system.pv.value) && !item.flags?.[ITENS]?.condicao;
  if (pvMax > 0 && !deFabrica) {
    return { pv: Number(item.system.pv.value) || 0, max: pvMax, rd: Number(item.system?.rd) || 0, daTabela: false };
  }
  const padrao = estatisticasPadrao(item);
  return { pv: padrao?.pv ?? 0, max: padrao?.pv ?? 0, rd: padrao?.rd ?? 0, daTabela: !!padrao };
}

function empunhado(item) {
  const equipado = item.system?.equipado;
  return equipado === true || Number(equipado) > 0;
}

/** Itens que a manobra pode atingir: os empunhados e vestidos primeiro. */
function itensDoAlvo(ator, todos) {
  return ator.items
    .filter((item) => FISICOS.includes(item.type))
    // O ataque com o escudo é o próprio escudo, que já está na lista.
    .filter((item) => !ator.items.has(item.flags?.[ITENS]?.armaDoEscudo))
    .filter((item) => todos || (empunhado(item) && (item.type === 'arma' || ['escudo', 'leve', 'pesada'].includes(item.system?.tipo))))
    .sort((a, b) => Number(empunhado(b)) - Number(empunhado(a)) || a.name.localeCompare(b.name));
}

function linhaDoItem(item, marcado) {
  const { pv, max, rd } = estadoDoItem(item);
  return `<li class="t20g-quebrar-item" data-item-id="${item.id}">
      <label class="t20g-quebrar-escolha">
        <input type="radio" name="quebrarAlvo" value="${item.id}" ${marcado ? 'checked' : ''}>
        <img src="${esc(item.img)}" alt=""> <span>${esc(item.name)}</span>
      </label>
      <span class="t20g-quebrar-campos">
        <label>${esc(t('QuebrarPV'))} <input type="number" name="pv-${item.id}" value="${pv}" min="0" step="1"></label>
        <label>/ <input type="number" name="max-${item.id}" value="${max}" min="0" step="1"></label>
        <label>${esc(t('QuebrarRD'))} <input type="number" name="rd-${item.id}" value="${rd}" min="0" step="1"></label>
      </span>
    </li>`;
}

/**
 * Painel da escolha. Devolve `{ item, pv, max, rd }`, `'personagem'` para
 * aplicar o dano normalmente, ou `null` (cancelado).
 */
async function escolherItem(ator, dano) {
  let todos = false;
  let lista = itensDoAlvo(ator, todos);
  if (!lista.length) {
    todos = true;
    lista = itensDoAlvo(ator, todos);
  }
  const corpo = (itens) => (itens.length
    ? `<ul class="t20g-quebrar-lista">${itens.map((item, i) => linhaDoItem(item, i === 0)).join('')}</ul>`
    : `<p class="t20g-quebrar-vazio">${esc(t('QuebrarSemItens', { nome: ator.name }))}</p>`);

  const conteudo = `<p class="t20g-quebrar-intro">${esc(t('QuebrarIntro', { nome: ator.name, dano }))}</p>
    <label class="t20g-quebrar-todos"><input type="checkbox" name="todos" ${todos ? 'checked' : ''}> ${esc(t('QuebrarMostrarTodos'))}</label>
    <div class="t20g-quebrar-corpo">${corpo(lista)}</div>
    <p class="hint">${esc(t('QuebrarDicaTabela'))}</p>`;

  const resposta = await foundry.applications.api.DialogV2.wait({
    window: { title: t('QuebrarTitulo'), icon: 'fa-solid fa-hammer' },
    classes: ['t20g-quebrar-janela'],
    position: { width: 480 },
    content: conteudo,
    buttons: [
      {
        action: 'item',
        label: t('QuebrarAplicarItem'),
        icon: 'fa-solid fa-hammer',
        default: true,
        callback: (_evento, botao) => {
          const form = botao.form;
          // Não usar form.elements.item: é o método item() da coleção, não o campo.
          const id = form.querySelector('input[name=quebrarAlvo]:checked')?.value;
          const item = id ? ator.items.get(id) : null;
          if (!item) return null;
          const numero = (nome) => Math.max(0, Math.floor(Number(form.elements[`${nome}-${id}`]?.value) || 0));
          return { item, pv: numero('pv'), max: numero('max'), rd: numero('rd') };
        }
      },
      { action: 'personagem', label: t('QuebrarAplicarPersonagem'), icon: 'fa-solid fa-user', callback: () => 'personagem' },
      { action: 'cancelar', label: game.i18n.localize('Cancel'), callback: () => null }
    ],
    render: (_evento, dialogo) => {
      const raiz = dialogo.element;
      raiz.querySelector('input[name=todos]')?.addEventListener('change', (evento) => {
        raiz.querySelector('.t20g-quebrar-corpo').innerHTML = corpo(itensDoAlvo(ator, evento.target.checked));
      });
    },
    rejectClose: false
  }).catch(() => null);
  return resposta ?? null;
}

/** Grava PV e RD no item. Sem permissão, o Mestre conectado grava. */
async function gravarNoItem(item, dados) {
  if (item.isOwner) return item.update(dados, OPCOES);
  if (!game.users.activeGM) {
    ui.notifications.warn(t('QuebrarSemMestre'));
    return null;
  }
  game.socket.emit(SOCKET, { tipo: TIPO_SOCKET, uuid: item.uuid, dados });
  return null;
}

async function aplicarNoItem(ator, escolha, dano) {
  const { item, pv, max, rd } = escolha;
  const { sofrido, restante } = danoNoObjeto({ pv, rd, dano });
  await gravarNoItem(item, { 'system.pv.value': restante, 'system.pv.max': Math.max(max, restante), 'system.rd': rd });

  const zerado = restante <= 0;
  const conteudo = `<div class="t20g-quebrar-chat${zerado ? ' t20g-quebrar-zerado' : ''}">
      <img src="${esc(item.img)}" alt="">
      <div>
        <strong>${esc(t('QuebrarChatTitulo', { item: item.name, nome: ator.name }))}</strong>
        <div>${esc(t('QuebrarChatDano', { sofrido, dano, rd }))}</div>
        <div>${esc(t('QuebrarChatPV', { pv: restante, max: Math.max(max, restante) }))}</div>
        ${zerado ? `<div class="t20g-quebrar-aviso"><i class="fa-solid fa-heart-crack"></i> ${esc(t('QuebrarChatZerado'))}</div>` : ''}
      </div>
    </div>`;
  await ChatMessage.create({
    content: conteudo,
    speaker: ChatMessage.getSpeaker({ user: game.user }),
    flags: { [MODULE_ID]: { quebrar: true } }
  });
}

Hooks.once('setup', () => {
  const proto = CONFIG.Actor?.documentClass?.prototype;
  if (!proto || proto._t20gQuebrar || typeof proto.applyDamageV2 !== 'function') return;
  const original = proto.applyDamageV2;
  proto.applyDamageV2 = async function (roll, multiplier = 1, ...resto) {
    if (!ativo() || !(multiplier > 0)) return original.call(this, roll, multiplier, ...resto);
    const cartao = cartaoDeQuebrar(roll);
    if (!cartao) return original.call(this, roll, multiplier, ...resto);

    const dano = Math.floor((Number(roll.total) || 0) * multiplier);
    const escolha = await escolherItem(this, dano);
    if (escolha === 'personagem') return original.call(this, roll, multiplier, ...resto);
    if (!escolha?.item) return { t20gQuebrar: 'cancelado' };
    await aplicarNoItem(this, escolha, dano);
    return { t20gQuebrar: 'item' };
  };
  proto._t20gQuebrar = true;
});

Hooks.once('ready', () => {
  game.socket.on(SOCKET, async (dados) => {
    if (dados?.tipo !== TIPO_SOCKET || !game.user.isActiveGM) return;
    const item = await fromUuid(dados.uuid);
    if (item?.documentName !== 'Item') return;
    // Só PV e RD: o canal não serve para mexer em mais nada do item.
    const numero = (valor) => Math.max(0, Math.floor(Number(valor) || 0));
    const pedido = dados.dados ?? {};
    await item.update({
      'system.pv.value': numero(pedido['system.pv.value']),
      'system.pv.max': numero(pedido['system.pv.max']),
      'system.rd': numero(pedido['system.rd'])
    }, OPCOES);
  });
});
