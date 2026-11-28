/**
 * T20 Hayd GMTools | Efeitos críticos, ataques mirados e falhas críticas
 *
 * Regras opcionais do Heróis de Arton (pp. 297-303), cada uma com sua chave
 * nas configurações (todas desligadas por padrão):
 *
 * - Ataques mirados: linha "Ataque mirado" na janela de uso de armas, com a
 *   parte do corpo (−5 em membros e tronco, −10 na cabeça). O cartão mostra o
 *   efeito que o ataque impõe se acertar e causar dano.
 * - Efeitos críticos: num acerto crítico, o cartão rola o d10 da localização e
 *   o d10 da severidade (+ o modificador do multiplicador) e mostra a célula da
 *   Tabela 4-4 e as cumulativas. O Mestre aplica a condição com um clique.
 * - Falhas críticas: no 1 natural, o cartão rola o d100 da Tabela 4-6. Com uma
 *   Tabela de Rolagem do mundo configurada, o resultado dela vai para o chat.
 *
 * A regra está em scripts/criticos.mjs.
 */

import {
  PENALIDADE_MIRADO, colunaDoDano, efeitoCritico, efeitoMirado, ehUmNatural, ladoDoD10, linhaDaSeveridade,
  modificadorDeSeveridade, parteDoD10
} from './scripts/criticos.mjs';
import { rolagemDeAtaque } from './scripts/ataque.mjs';
import { ehCritico } from './scripts/fortificacao.mjs';
import { garantirLista, montarLinhaVirtual, registrarEfeitoVirtual } from './t20-hayd-manobra.mjs';
import { paraOSistema } from './scripts/versao.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const FLAG = 'criticos';
const ID_MEMBRO = 't20gMiradoMembro';
const ID_CABECA = 't20gMiradoCabeca';
const VALIDADE_MS = 15000;

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function config(chave) {
  try { return game.settings.get(MODULE_ID, chave); }
  catch { return null; }
}

const aleatorio = (faces) => Math.ceil(CONFIG.Dice.randomUniform() * faces) || 1;

/* ─── Ataque mirado na janela de uso ─────────────────────────────────────── */

function efeitoMiradoVirtual(item, id, penalidade, nome) {
  return new CONFIG.ActiveEffect.documentClass(paraOSistema({
    _id: id,
    name: nome,
    img: 'icons/svg/target.svg',
    origin: item.actor.uuid,
    disabled: true,
    changes: [{ key: 'ataque', mode: 2, value: String(penalidade), priority: 20 }],
    flags: { tormenta20: { onuse: true, attack: true, custo: '' } }
  }), { parent: item.actor });
}

const usaMirado = (item) => !!config('ataquesMirados') && item?.type === 'arma' && !!item.actor;

registrarEfeitoVirtual((item) => (usaMirado(item)
  ? efeitoMiradoVirtual(item, ID_MEMBRO, PENALIDADE_MIRADO.tronco, t('MiradoEfeitoMembro')) : null));
registrarEfeitoVirtual((item) => (usaMirado(item)
  ? efeitoMiradoVirtual(item, ID_CABECA, PENALIDADE_MIRADO.cabeca, t('MiradoEfeitoCabeca')) : null));

let miradoPendente = null;

Hooks.once('setup', () => {
  const Dialogo = game.tormenta20?.applications?.AbilityUseDialog;
  if (!Dialogo || Dialogo._t20gMirado) return;
  const original = Dialogo.create;
  Dialogo.create = async function (item, ...resto) {
    const usoReal = !item?._t20gPreview;
    if (usoReal) miradoPendente = null;
    const configuracao = await original.call(this, item, ...resto);
    const parte = configuracao?.t20gMirado;
    if (usoReal && parte && PENALIDADE_MIRADO[parte] !== undefined) {
      miradoPendente = { parte, quando: Date.now(), atorId: item?.actor?.id };
    }
    return configuracao;
  };
  Dialogo._t20gMirado = true;
});

Hooks.on('renderAbilityUseDialog', (app, html) => {
  const item = app?.item;
  if (!usaMirado(item)) return;
  const raiz = html?.[0] ?? html;
  const form = raiz?.querySelector?.('#ability-use-form') ?? raiz;
  if (!form?.querySelector || form.querySelector('.t20g-mirado')) return;
  const efeitos = item.applicableOnUseEffects ?? item.validOnUseEffects ?? [];
  const lista = garantirLista(form, true);

  const linhaDe = (id) => {
    let linha = form.querySelector(`input[name="aprs.${id}.aplica"]`)?.closest('li');
    if (!linha) {
      const efeito = efeitos.find((ef) => ef.id === id);
      if (!efeito) return null;
      linha = montarLinhaVirtual(efeito);
      lista.appendChild(linha);
    }
    linha.classList.add('t20g-oculto');
    const caixa = linha.querySelector('input[type=checkbox]');
    if (caixa) caixa.checked = caixa.defaultChecked = false;
    return caixa;
  };
  const membro = linhaDe(ID_MEMBRO);
  const cabeca = linhaDe(ID_CABECA);
  if (!membro || !cabeca) return;

  const opcoes = Object.entries(PENALIDADE_MIRADO).map(([parte, penalidade]) =>
    `<option value="${parte}">${esc(t(`MiradoParte.${parte}`))} (${penalidade})</option>`).join('');
  const linha = document.createElement('li');
  linha.className = 'item flexrow t20g-mirado';
  linha.innerHTML = `<div class="item-cost flexrow"><i class="fa-solid fa-crosshairs"></i></div>
    <h4 class="item-name" style="flex: 2">${esc(t('MiradoRotulo'))}
      <select class="t20g-mirado-parte"><option value="">${esc(t('MiradoNenhum'))}</option>${opcoes}</select></h4>
    <input type="hidden" name="t20gMirado" value="">`;
  const situacao = [...lista.querySelectorAll('li.t20g-situacional')].at(-1);
  (situacao ?? lista.querySelector('.items-header'))?.after(linha);

  const seletor = linha.querySelector('select');
  seletor.addEventListener('change', () => {
    const parte = seletor.value;
    membro.checked = !!parte && parte !== 'cabeca';
    cabeca.checked = parte === 'cabeca';
    linha.querySelector('input[name=t20gMirado]').value = parte;
    membro.dispatchEvent(new Event('change', { bubbles: true }));
  });
});

/* ─── Cartão: crítico, mirado e falha crítica ────────────────────────────── */

function tipoDeDano(rolls) {
  const dano = rolls.find((r) => r.options?.type === 'damage');
  const termo = dano?.terms?.find((termo) => termo.options?.flavor);
  return termo?.options?.flavor ?? dano?.terms?.[0]?.options?.flavor ?? null;
}

function multiplicadorDoItem(message) {
  const ator = ChatMessage.getSpeakerActor(message.speaker);
  const id = String(message.content ?? '').match(/data-item-id="([^"]+)"/)?.[1];
  return Number(ator?.items?.get(id)?.system?.criticoX) || 2;
}

Hooks.on('preCreateChatMessage', (message) => {
  const rolls = message.rolls ?? [];
  const ataque = rolagemDeAtaque(message);
  if (!ataque) return;
  const dado = ataque.dice?.[0];
  const critico = ehCritico(dado);
  const um = ehUmNatural(dado);

  let parteMirada = null;
  const atorId = ChatMessage.getSpeakerActor(message.speaker)?.id;
  if (miradoPendente && miradoPendente.atorId === atorId && Date.now() - miradoPendente.quando < VALIDADE_MS) {
    parteMirada = miradoPendente.parte;
  }
  miradoPendente = null;

  const coluna = colunaDoDano(tipoDeDano(rolls));
  const dados = { alvos: [...game.user.targets].map((alvo) => alvo.document.uuid), coluna };

  if (critico && config('efeitosCriticos')) {
    const d10Local = parteMirada ? null : aleatorio(10);
    const parte = parteMirada ?? parteDoD10(d10Local);
    const d10Sev = aleatorio(10);
    const mod = modificadorDeSeveridade(multiplicadorDoItem(message));
    dados.critico = { parte, d10Local, lado: d10Local ? ladoDoD10(d10Local) : '', d10Sev, mod, linha: linhaDaSeveridade(d10Sev + mod) };
  } else if (parteMirada) {
    dados.mirado = { parte: parteMirada, critico };
  }
  if (um && config('falhasCriticas')) dados.falha = { d100: null };
  if (dados.critico || dados.mirado || dados.falha) message.updateSource({ [`flags.${MODULE_ID}.${FLAG}`]: dados });
});

/**
 * Resultados da tabela para o d100 do cartão. Resultado que aponta para outra
 * Tabela de Rolagem (inclusive a própria, como em "role duas vezes") é
 * sorteado nela, do mesmo jeito que o Foundry faz num sorteio normal.
 */
async function resultadosDaFalha(tabela, d100) {
  const finais = [];
  for (const resultado of tabela.getResultsForRoll(d100)) {
    const ehTabela = resultado.type === 'document' && foundry.utils.parseUuid(resultado.documentUuid ?? '')?.type === 'RollTable';
    const interna = ehTabela ? await fromUuid(resultado.documentUuid).catch(() => null) : null;
    if (interna) finais.push(...(await interna.roll({ _depth: 1 })).results);
    else finais.push(resultado);
  }
  return finais;
}

function modoDaMensagem(message) {
  if (message.blind) return 'blindroll';
  return message.whisper?.length ? 'gmroll' : 'publicroll';
}

/** A Tabela de Rolagem escolhida nas configurações, se houver. */
async function tabelaDeFalhas() {
  const referencia = String(config('falhasCriticasTabela') ?? '').trim();
  if (!referencia) return null;
  return (referencia.includes('.') ? await fromUuid(referencia).catch(() => null) : null)
    ?? game.tables?.getName(referencia) ?? null;
}

/** Sorteia na tabela com a rolagem dada e publica com o cartão do Foundry (que leva a rolagem: Dice So Nice anima). */
async function sortearEPostar(tabela, rolagem, message) {
  const resultados = await resultadosDaFalha(tabela, rolagem.total);
  if (!resultados.length) return false;
  await tabela.toMessage(resultados, {
    roll: rolagem,
    messageData: { speaker: message.speaker },
    messageOptions: { rollMode: modoDaMensagem(message) }
  });
  return true;
}

/**
 * Botão "Rolar falha crítica": quem atacou (ou o Mestre) rola o d100 de
 * verdade. Com a tabela visível para quem rola, o sorteio sai na hora; se ela
 * é privada, o Mestre conectado sorteia com o mesmo d100. Sem tabela, sai só
 * a rolagem com a página do livro.
 */
async function rolarFalha(message) {
  const dados = message.getFlag(MODULE_ID, FLAG);
  if (!dados?.falha || Number.isFinite(dados.falha.d100) || !message.isOwner) return;
  const rolagem = await new Roll('1d100').evaluate();
  const tabela = await tabelaDeFalhas();
  let pendente = false;
  if (tabela && (game.user.isGM || tabela.testUserPermission?.(game.user, 'OBSERVER'))) {
    await sortearEPostar(tabela, rolagem, message);
  } else if (tabela && game.users.activeGM) {
    pendente = true;
  } else {
    await rolagem.toMessage({
      speaker: message.speaker,
      flavor: `${t('FalhaCriticaTitulo', { d100: rolagem.total })} ${t('FalhaCriticaReferencia')}`
    }, { rollMode: modoDaMensagem(message) });
  }
  await message.setFlag(MODULE_ID, FLAG, { ...dados, falha: { d100: rolagem.total, rolagem: rolagem.toJSON(), pendente } });
}

// Tabela privada: o Mestre conectado sorteia com o d100 que o jogador rolou.
Hooks.on('updateChatMessage', async (message, mudancas) => {
  if (!game.user.isActiveGM) return;
  const falha = foundry.utils.getProperty(mudancas, `flags.${MODULE_ID}.${FLAG}.falha`);
  if (!falha?.pendente || !falha.rolagem) return;
  try {
    const tabela = await tabelaDeFalhas();
    if (tabela) await sortearEPostar(tabela, Roll.fromData(falha.rolagem), message);
  } catch (err) {
    console.error(`${MODULE_ID} | Falha ao sortear na tabela de falhas críticas`, err);
  }
  const atual = message.getFlag(MODULE_ID, FLAG);
  await message.setFlag(MODULE_ID, FLAG, { ...atual, falha: { ...atual.falha, pendente: false } });
});

function celulaHtml(celula, rotulo) {
  return `<span class="t20g-critico-efeito">${esc(celula.texto)}</span>${rotulo ? ` <span class="t20g-critico-rotulo">${esc(rotulo)}</span>` : ''}`;
}

function botaoAplicar(celula, alvos) {
  if (!game.user.isGM || !celula?.status || !alvos?.length) return '';
  const nome = game.tormenta20?.conditions?.[celula.status]?.name ?? celula.texto;
  return `<button type="button" class="t20g-critico-aplicar" data-status="${esc(celula.status)}">
      <i class="fa-solid fa-person-falling-burst"></i> ${esc(t('CriticoAplicar', { condicao: game.i18n.localize(nome) }))}</button>`;
}

Hooks.on('renderChatMessageHTML', (message, html) => {
  const dados = message.getFlag?.(MODULE_ID, FLAG);
  if (!dados) return;
  const raiz = html?.querySelector ? html : html?.[0];
  const card = raiz?.querySelector?.('.chat-card') ?? raiz?.querySelector?.('.message-content');
  if (!card || card.querySelector('.t20g-criticos')) return;

  const partes = [];
  const fortificado = (message.getFlag(MODULE_ID, 'fortificacaoCritico') ?? []);
  const todosIgnoram = fortificado.length && fortificado.every((f) => f.ignora);

  if (dados.critico) {
    const c = dados.critico;
    const nomeParte = `${t(`MiradoParte.${c.parte}`)}${c.lado ? ` ${t(`CriticoLado.${c.lado}`)}` : ''}`;
    const efeito = dados.coluna ? efeitoCritico({ coluna: dados.coluna, parte: c.parte, linha: c.linha }) : null;
    const local = c.d10Local ? `d10 ${c.d10Local}` : t('CriticoMirado');
    const sev = `d10 ${c.d10Sev}${c.mod ? ` +${c.mod}` : ''}`;
    let corpo = efeito
      ? `${celulaHtml(efeito.principal)}${efeito.anteriores.length ? `<div class="t20g-critico-anteriores">${esc(t('CriticoCumulativos'))}: ${efeito.anteriores.map((e) => esc(e.texto)).join(', ')}</div>` : ''}`
      : esc(t('CriticoSemColuna'));
    if (todosIgnoram) corpo = `<s>${corpo}</s> <em>${esc(t('CriticoFortificacao'))}</em>`;
    partes.push(`<div class="t20g-critico-linha"><i class="fa-solid fa-burst"></i>
        <strong>${esc(t('CriticoTitulo'))}:</strong> ${esc(nomeParte)} (${esc(local)}), ${esc(t('CriticoSeveridade'))} ${c.d10Sev + c.mod} (${esc(sev)})
        <div>${corpo}</div>${todosIgnoram ? '' : botaoAplicar(efeito?.principal, dados.alvos)}</div>`);
  }
  if (dados.mirado) {
    const efeito = dados.coluna ? efeitoMirado({ coluna: dados.coluna, parte: dados.mirado.parte, critico: dados.mirado.critico }) : null;
    partes.push(`<div class="t20g-critico-linha"><i class="fa-solid fa-crosshairs"></i>
        <strong>${esc(t('MiradoTitulo', { parte: t(`MiradoParte.${dados.mirado.parte}`) }))}:</strong>
        ${esc(t('MiradoSeAcertar'))} ${efeito ? celulaHtml(efeito.principal) : esc(t('CriticoSemColuna'))}
        ${botaoAplicar(efeito?.principal, dados.alvos)}</div>`);
  }
  if (dados.falha) {
    const rolou = Number.isFinite(dados.falha.d100);
    let corpo;
    if (rolou) {
      corpo = `<strong>${esc(t('FalhaCriticaTitulo', { d100: dados.falha.d100 }))}</strong>
        ${config('falhasCriticasTabela') ? esc(t('FalhaCriticaNoChat')) : esc(t('FalhaCriticaReferencia'))}`;
    } else if (message.isOwner) {
      corpo = `<strong>${esc(t('FalhaCriticaPendente'))}</strong>
        <button type="button" class="t20g-falha-rolar"><i class="fa-solid fa-dice-d20"></i> ${esc(t('FalhaCriticaRolar'))}</button>`;
    } else {
      corpo = `<strong>${esc(t('FalhaCriticaPendente'))}</strong> <em>${esc(t('FalhaCriticaAguardando'))}</em>`;
    }
    partes.push(`<div class="t20g-critico-linha t20g-falha-critica"><i class="fa-solid fa-skull-crossbones"></i> ${corpo}</div>`);
  }
  if (!partes.length) return;
  const bloco = document.createElement('div');
  bloco.className = 't20g-criticos';
  bloco.innerHTML = partes.join('');
  bloco.querySelectorAll('.t20g-critico-aplicar').forEach((botao) => botao.addEventListener('click', async (evento) => {
    evento.preventDefault();
    for (const uuid of dados.alvos ?? []) {
      const ator = (await fromUuid(uuid))?.actor;
      if (ator && !ator.statuses?.has(botao.dataset.status)) await ator.toggleStatusEffect(botao.dataset.status, { active: true });
    }
    botao.disabled = true;
  }));
  bloco.querySelector('.t20g-falha-rolar')?.addEventListener('click', async (evento) => {
    evento.preventDefault();
    const botao = evento.currentTarget;
    botao.disabled = true;
    try { await rolarFalha(message); }
    catch (err) {
      console.error(`${MODULE_ID} | Falha ao rolar a falha crítica`, err);
      botao.disabled = false;
    }
  });
  const primeiraRolagem = card.querySelector('.roll, .dice-roll');
  if (primeiraRolagem) primeiraRolagem.before(bloco);
  else card.appendChild(bloco);
});

Hooks.once('init', () => {
  for (const chave of ['ataquesMirados', 'efeitosCriticos', 'falhasCriticas']) {
    game.settings.register(MODULE_ID, chave, {
      name: `T20HaydGMTools.Setting${chave[0].toUpperCase()}${chave.slice(1)}Name`,
      hint: `T20HaydGMTools.Setting${chave[0].toUpperCase()}${chave.slice(1)}Hint`,
      scope: 'world',
      config: true,
      type: Boolean,
      default: false
    });
  }
  game.settings.register(MODULE_ID, 'falhasCriticasTabela', {
    name: 'T20HaydGMTools.SettingFalhasCriticasTabelaName',
    hint: 'T20HaydGMTools.SettingFalhasCriticasTabelaHint',
    scope: 'world',
    config: true,
    type: String,
    default: ''
  });
});
