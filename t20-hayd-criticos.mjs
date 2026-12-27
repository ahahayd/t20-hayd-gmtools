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
  FERIMENTOS, GRAVIDADES, PENALIDADE_MIRADO, colunaDoDano, efeitoCritico, efeitoMirado, ladoDoD10,
  decidirEfeitos, linhaDaSeveridade, modificadorDeSeveridade, ordemDaGravidade, parteDoD10, parteMiradaDe, temEfeitos
} from './scripts/criticos.mjs';
import { estadoDoAtaque } from './scripts/ataque.mjs';
import { garantirLista, montarLinhaVirtual, registrarEfeitoVirtual } from './t20-hayd-manobra.mjs';
import { depoisDo3D } from './scripts/dados-3d.mjs';
import { efeitosDoUso, ehV14, mudancasDe, opcaoDeModo, paraOSistema, usoNaMensagem } from './scripts/versao.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const FLAG = 'criticos';
/** No ataque: o que vai para a mensagem seguinte. Na mensagem seguinte: de qual ataque ela veio. */
const FLAG_PENDENTE = 'criticosPendentes';
const FLAG_DE = 'criticosDe';

/** Mensagem seguinte de um ataque: efeito crítico, ataque mirado e falha crítica, com os botões. */
async function criarMensagemSeguinte(ataque, dados) {
  return ChatMessage.create({
    speaker: ataque.speaker,
    whisper: ataque.whisper ?? [],
    blind: ataque.blind ?? false,
    content: '<div class="t20g-criticos-mensagem"></div>',
    flags: { [MODULE_ID]: { [FLAG]: dados, [FLAG_DE]: ataque.id } }
  });
}

const mensagemSeguinte = (ataque) => game.messages.find((m) => m.getFlag(MODULE_ID, FLAG_DE) === ataque.id);

// Quem atacou cria a mensagem seguinte assim que o resultado do ataque aparece.
Hooks.on('createChatMessage', async (message, _opcoes, userId) => {
  if (userId !== game.user.id) return;
  const dados = message.getFlag?.(MODULE_ID, FLAG_PENDENTE);
  if (!dados) return;
  const total = estadoDoAtaque(message)?.rolagem.total;
  await depoisDo3D(message);
  // Rolagem refeita nesse meio-tempo: o gancho de atualização, abaixo, já cuidou dela.
  if (!game.messages.has(message.id) || mensagemSeguinte(message) || estadoDoAtaque(message)?.rolagem.total !== total) return;
  await criarMensagemSeguinte(message, dados);
});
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
  const item = ator?.items?.get(id);
  let mult = Number(item?.system?.criticoX) || 2;
  // Efeitos de uso aplicados no ataque (ex.: aprimoramento Maciço, +1 no multiplicador).
  const usados = message.flags?.tormenta20?.onUseEffects ?? [];
  if (!item || !usados.length) return mult;
  for (const ef of efeitosDoUso(item)) {
    const changes = mudancasDe(ef).filter((ch) => ch.key === 'criticoX');
    if (!changes.length) continue;
    const uso = usoNaMensagem(usados, ef, item);
    if (!uso) continue;
    const qtd = Number(uso.qty) || 1;
    for (const ch of changes) {
      const v = String(ch.value ?? '').trim();
      if (v.startsWith('=')) mult = Number(v.slice(1)) || mult;
      else mult += (Number(v) || 0) * qtd;
    }
  }
  return mult;
}

Hooks.on('preCreateChatMessage', (message) => {
  const rolls = message.rolls ?? [];
  const estado = estadoDoAtaque(message);
  if (!estado) return;
  const { critico, umNatural: um } = estado;
  // Alvos do ataque, para quem precisar deles depois (fortificação após rerrolagem).
  message.updateSource({ [`flags.${MODULE_ID}.alvosAtaque`]: [...game.user.targets].map((alvo) => alvo.document.uuid) });

  let parteMirada = null;
  const atorId = ChatMessage.getSpeakerActor(message.speaker)?.id;
  if (miradoPendente && miradoPendente.atorId === atorId && Date.now() - miradoPendente.quando < VALIDADE_MS) {
    parteMirada = miradoPendente.parte;
  }
  miradoPendente = null;

  const dados = {
    alvos: [...game.user.targets].map((alvo) => alvo.document.uuid),
    coluna: colunaDoDano(tipoDeDano(rolls)),
    ...decidirEfeitos({
      critico, umNatural: um, parteMirada,
      efeitosCriticos: !!config('efeitosCriticos'), falhasCriticas: !!config('falhasCriticas'),
      mod: modificadorDeSeveridade(multiplicadorDoItem(message))
    })
  };
  // Vai para uma mensagem logo depois do ataque (o cartão de ataque fica limpo).
  if (temEfeitos(dados)) message.updateSource({ [`flags.${MODULE_ID}.${FLAG_PENDENTE}`]: dados });
});

/** Quem rola os d10 do efeito crítico: quem atacou, pelo botão, ou o sistema sozinho. */
const rolagemCriticoAutomatica = () => config('efeitosCriticosRolagem') === 'auto';

/**
 * Rola os d10 do efeito crítico: localização (menos no ataque mirado, que já
 * tem a parte) e severidade. São rolagens de verdade: o Dice So Nice anima e,
 * no modo do jogador, a entrada manual de dados vale.
 */
async function rolarCritico(message, { automatico = false } = {}) {
  const dados = message.getFlag(MODULE_ID, FLAG);
  const c = dados?.critico;
  if (!c || Number.isFinite(c.d10Sev) || !message.isOwner) return;
  const opcoes = automatico ? { allowInteractive: false } : {};
  const rolagens = [];
  let { parte, d10Local, lado } = c;
  if (!c.mirado) {
    const local = await new Roll('1d10').evaluate(opcoes);
    rolagens.push(local);
    d10Local = local.total;
    parte = parteDoD10(d10Local);
    lado = ladoDoD10(d10Local);
  }
  const severidade = await new Roll('1d10').evaluate(opcoes);
  rolagens.push(severidade);
  if (game.dice3d) {
    const sussurro = message.whisper?.length ? message.whisper : null;
    await Promise.all(rolagens.map((r) => game.dice3d.showForRoll(r, game.user, true, sussurro, message.blind)));
  }
  const d10Sev = severidade.total;
  await message.setFlag(MODULE_ID, FLAG, {
    ...dados,
    critico: { ...c, parte, d10Local, lado, d10Sev, linha: linhaDaSeveridade(d10Sev + c.mod) }
  });
}

/*
 * Rolagem refeita depois de criada (rerrolagem, resultado inserido à mão): o
 * crítico e a falha crítica são recalculados. Roda no cliente de quem mudou.
 */
Hooks.on('updateChatMessage', async (message, mudancas, _opcoes, userId) => {
  if (userId !== game.user.id || !('rolls' in mudancas)) return;
  const estado = estadoDoAtaque(message);
  if (!estado) return;
  // Cartões antigos guardavam no próprio ataque; os novos, na mensagem seguinte.
  const seguinte = message.getFlag(MODULE_ID, FLAG) ? message : mensagemSeguinte(message);
  const atuais = seguinte?.getFlag(MODULE_ID, FLAG) ?? message.getFlag(MODULE_ID, FLAG_PENDENTE) ?? {};
  // Mesma regra da criação, com o que já foi rolado preservado.
  const novos = {
    alvos: atuais.alvos ?? message.getFlag(MODULE_ID, 'alvosAtaque') ?? [],
    coluna: atuais.coluna ?? colunaDoDano(tipoDeDano(message.rolls ?? [])),
    ...decidirEfeitos({
      critico: estado.critico, umNatural: estado.umNatural, parteMirada: parteMiradaDe(atuais),
      efeitosCriticos: !!config('efeitosCriticos'), falhasCriticas: !!config('falhasCriticas'),
      mod: modificadorDeSeveridade(multiplicadorDoItem(message)), anterior: atuais
    })
  };
  if (JSON.stringify(novos) === JSON.stringify(atuais) && seguinte) return;
  const temAlgo = temEfeitos(novos);
  if (!seguinte) {
    if (temAlgo) await criarMensagemSeguinte(message, novos);
    return;
  }
  if (!temAlgo && seguinte !== message) return seguinte.delete();
  await seguinte.unsetFlag(MODULE_ID, FLAG);
  if (temAlgo) await seguinte.setFlag(MODULE_ID, FLAG, novos);
  if (novos.critico && !atuais.critico && rolagemCriticoAutomatica()) await rolarCritico(seguinte, { automatico: true });
});

/*
 * Verde do crítico: o destaque do sistema depende da margem gravada no dado,
 * que a rolagem refeita perde. Marca o total do ataque (e o bloco da UI).
 */
Hooks.on('renderChatMessageHTML', (message, html) => {
  const estado = estadoDoAtaque(message);
  if (!estado?.critico && !estado?.umNatural) return;
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  const indice = (message.rolls ?? []).indexOf(estado.rolagem);
  const total = raiz?.querySelectorAll?.('.dice-total')?.[indice];
  if (!total) return;
  const classes = estado.critico ? ['success', 'critical'] : ['failure', 'fumble'];
  total.classList.add(...classes);
  total.closest('.t20a-rolagem')?.classList.add(estado.critico ? 't20a-rolagem--critico' : 't20a-rolagem--falha');
});

// Modo automático: quem atacou rola assim que o cartão aparece.
Hooks.on('createChatMessage', (message, _opcoes, userId) => {
  if (userId !== game.user.id || !rolagemCriticoAutomatica()) return;
  const c = message.getFlag?.(MODULE_ID, FLAG)?.critico;
  if (!c || Number.isFinite(c.d10Sev)) return;
  rolarCritico(message, { automatico: true }).catch((err) => console.error(`${MODULE_ID} | Falha ao rolar o efeito crítico`, err));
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
    messageOptions: opcaoDeModo(modoDaMensagem(message))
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
    }, opcaoDeModo(modoDaMensagem(message)));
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

/** O efeito da célula e, antes dele, os das severidades menores, que também valem. */
function efeitosHtml(efeito) {
  const anteriores = [...new Set(efeito.anteriores.map((c) => c.texto))].filter((tx) => tx !== efeito.principal.texto);
  return `${celulaHtml(efeito.principal)}${anteriores.length
    ? `<div class="t20g-critico-anteriores">${esc(t('CriticoCumulativos'))}: ${anteriores.map(esc).join(', ')}</div>` : ''}`;
}

/**
 * Botão do Mestre: aplica tudo o que o efeito impõe, de uma vez. Vale para os
 * alvos do ataque; sem eles, para os tokens que o Mestre marcar na hora.
 */
function botaoAplicarTudo(acoes, alvos, indice) {
  if (!game.user.isGM || !acoes?.some((a) => a.tipo !== 'instantaneo')) return '';
  const dica = alvos?.length ? t('CriticoAplicarDicaAlvos', { n: alvos.length }) : t('CriticoAplicarDicaMarcados');
  return `<button type="button" class="t20g-critico-aplicar" data-acoes="${indice}" data-tooltip="${esc(dica)}">
      <i class="fa-solid fa-person-falling-burst"></i> ${esc(t('CriticoAplicarTudo'))}</button>`;
}

const condicaoDoSistema = (id) => CONFIG.statusEffects?.find((s) => s.id === id);

async function rodadasDe(valor) {
  if (!valor) return null;
  if (typeof valor === 'number') return valor;
  return (await new Roll(String(valor)).evaluate({ allowInteractive: false })).total;
}

/** Duração em rodadas, contando a partir da rodada atual do combate. */
function duracao(rodadas) {
  // No v14 o começo é marcado pelo próprio Foundry quando o efeito nasce.
  if (ehV14()) return { value: rodadas, units: 'rounds', expiry: 'turnStart' };
  return { rounds: rodadas, startRound: game.combat?.round ?? null, startTurn: game.combat?.turn ?? null, combat: game.combat?.id ?? null };
}

async function aplicarStatus(ator, id, rodadasBrutas) {
  const condicao = condicaoDoSistema(id);
  if (!condicao) return null;
  const nome = game.i18n.localize(condicao.name ?? id);
  const rodadas = await rodadasDe(rodadasBrutas);
  if (ator.statuses?.has(id)) return nome;
  const efeito = await ator.toggleStatusEffect(id, { active: true });
  if (rodadas && efeito?.update) {
    // No v13 toda condição vem marcada como "da cena", e a marca escondia as rodadas.
    await efeito.update({ duration: duracao(rodadas), ...(ehV14() ? {} : { 'flags.tormenta20.durationScene': false }) });
  }
  return rodadas ? `${nome} (${rodadas} ${t('CriticoRodadas')})` : nome;
}

/** Complicação de ferimento: um efeito na ficha, com a gravidade e como sai; a de gravidade menor é trocada. */
async function aplicarFerimento(ator, { efeito: chave, gravidade }) {
  const def = FERIMENTOS[chave];
  if (!def) return null;
  const nome = `${def.nome} (${gravidade})`;
  const existente = ator.effects.find((e) => e.getFlag(MODULE_ID, 'ferimento')?.efeito === chave);
  const atual = existente?.getFlag(MODULE_ID, 'ferimento')?.gravidade;
  if (existente && ordemDaGravidade(atual) >= ordemDaGravidade(gravidade)) return existente.name;
  if (existente) await existente.delete();
  await ator.createEmbeddedDocuments('ActiveEffect', [paraOSistema({
    name: nome,
    img: def.img,
    origin: ator.uuid,
    description: `<p>${def.texto}</p><p><em>${GRAVIDADES[gravidade] ?? ''}</em></p>`,
    changes: def.mudancas,
    // Temporário de 999 rodadas: fica entre os efeitos temporários e com ícone no token.
    duration: { rounds: 999 },
    flags: { [MODULE_ID]: { ferimento: { efeito: chave, gravidade } } }
  })]);
  if (def.status) await aplicarStatus(ator, def.status);
  return nome;
}

/** Efeito sem condição do sistema (vulnerabilidade ao tipo de dano, braço inutilizado...). */
async function aplicarEfeitoSolto(ator, { nome, rodadas: rodadasBrutas }) {
  const rodadas = await rodadasDe(rodadasBrutas);
  if (ator.effects.some((e) => e.name === nome)) return nome;
  await ator.createEmbeddedDocuments('ActiveEffect', [paraOSistema({
    name: nome,
    img: 'icons/svg/daze.svg',
    origin: ator.uuid,
    ...(rodadas ? { duration: duracao(rodadas) } : {}),
    flags: { [MODULE_ID]: { efeitoCritico: true } }
  })]);
  return rodadas ? `${nome} (${rodadas} ${t('CriticoRodadas')})` : nome;
}

/** Aplica nos alvos tudo o que o efeito impõe e avisa o que foi feito. */
async function aplicarTudo(acoes, alvos) {
  const resumo = [];
  for (const uuid of alvos ?? []) {
    const ator = (await fromUuid(uuid))?.actor;
    if (!ator) continue;
    const feitos = [];
    for (let acao of acoes) {
      if (acao.tipo === 'sorteio') {
        const dado = (await new Roll('1d6').evaluate({ allowInteractive: false })).total;
        acao = dado % 2 === 0 ? acao.par : acao.impar;
        feitos.push(`d6 ${dado}`);
      }
      if (acao.tipo === 'status') feitos.push(await aplicarStatus(ator, acao.status, acao.rodadas));
      else if (acao.tipo === 'ferimento') feitos.push(await aplicarFerimento(ator, acao));
      else if (acao.tipo === 'efeito') feitos.push(await aplicarEfeitoSolto(ator, acao));
    }
    const lista = feitos.filter(Boolean);
    if (lista.length) resumo.push(`${ator.name}: ${lista.join(', ')}`);
  }
  if (resumo.length) ui.notifications.info(t('CriticoAplicado', { lista: resumo.join(' · ') }));
}

Hooks.on('renderChatMessageHTML', (message, html) => {
  const dados = message.getFlag?.(MODULE_ID, FLAG);
  if (!dados) return;
  const raiz = html?.querySelector ? html : html?.[0];
  const card = raiz?.querySelector?.('.chat-card') ?? raiz?.querySelector?.('.message-content');
  if (!card || card.querySelector('.t20g-criticos')) return;

  const partes = [];
  // Ações de cada botão "Aplicar tudo", pelo índice no data-acoes.
  const grupos = [];
  const fortificado = (message.getFlag(MODULE_ID, 'fortificacaoCritico') ?? []);
  const todosIgnoram = fortificado.length && fortificado.every((f) => f.ignora);

  if (dados.critico && !Number.isFinite(dados.critico.d10Sev)) {
    const c = dados.critico;
    const quem = c.mirado ? t('CriticoRolarSoSeveridade') : t('CriticoRolarAmbos');
    let corpo;
    if (rolagemCriticoAutomatica()) corpo = `<em>${esc(t('CriticoRolando'))}</em>`;
    else if (message.isOwner) {
      corpo = `<button type="button" class="t20g-critico-rolar"><i class="fa-solid fa-dice"></i> ${esc(t('CriticoRolar'))}</button>
        <div class="t20g-critico-anteriores">${esc(quem)}</div>`;
    } else corpo = `<em>${esc(t('CriticoAguardando'))}</em>`;
    partes.push(`<div class="t20g-critico-linha"><i class="fa-solid fa-burst"></i>
        <strong>${esc(t('CriticoTitulo'))}${c.mirado ? ` (${esc(t(`MiradoParte.${c.parte}`))})` : ''}</strong> <div>${corpo}</div></div>`);
  } else if (dados.critico) {
    const c = dados.critico;
    const nomeParte = `${t(`MiradoParte.${c.parte}`)}${c.lado ? ` ${t(`CriticoLado.${c.lado}`)}` : ''}`;
    const efeito = dados.coluna ? efeitoCritico({ coluna: dados.coluna, parte: c.parte, linha: c.linha }) : null;
    const local = c.d10Local ? `d10 ${c.d10Local}` : t('CriticoMirado');
    const sev = `d10 ${c.d10Sev}${c.mod ? ` +${c.mod}` : ''}`;
    let corpo = efeito ? efeitosHtml(efeito) : esc(t('CriticoSemColuna'));
    if (todosIgnoram) corpo = `<s>${corpo}</s> <em>${esc(t('CriticoFortificacao'))}</em>`;
    partes.push(`<div class="t20g-critico-linha"><i class="fa-solid fa-burst"></i>
        <strong>${esc(t('CriticoTitulo'))}:</strong> ${esc(nomeParte)} (${esc(local)}), ${esc(t('CriticoSeveridade'))} ${c.d10Sev + c.mod} (${esc(sev)})
        <div>${corpo}</div>${todosIgnoram ? '' : botaoAplicarTudo(efeito?.acoes, dados.alvos, grupos.push(efeito?.acoes ?? []) - 1)}</div>`);
  }
  if (dados.mirado) {
    const efeito = dados.coluna ? efeitoMirado({ coluna: dados.coluna, parte: dados.mirado.parte, critico: dados.mirado.critico }) : null;
    partes.push(`<div class="t20g-critico-linha"><i class="fa-solid fa-crosshairs"></i>
        <strong>${esc(t('MiradoTitulo', { parte: t(`MiradoParte.${dados.mirado.parte}`) }))}:</strong>
        ${esc(t('MiradoSeAcertar'))} ${efeito ? efeitosHtml(efeito) : esc(t('CriticoSemColuna'))}
        ${botaoAplicarTudo(efeito?.acoes, dados.alvos, grupos.push(efeito?.acoes ?? []) - 1)}</div>`);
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
    botao.disabled = true;
    const alvos = dados.alvos?.length ? dados.alvos : [...game.user.targets].map((alvo) => alvo.document.uuid);
    if (!alvos.length) {
      botao.disabled = false;
      return ui.notifications.warn(t('CriticoSemAlvos'));
    }
    try { await aplicarTudo(grupos[Number(botao.dataset.acoes)] ?? [], alvos); }
    catch (err) {
      console.error(`${MODULE_ID} | Falha ao aplicar o efeito crítico`, err);
      botao.disabled = false;
    }
  }));
  bloco.querySelector('.t20g-critico-rolar')?.addEventListener('click', async (evento) => {
    evento.preventDefault();
    const botao = evento.currentTarget;
    botao.disabled = true;
    try { await rolarCritico(message); }
    catch (err) {
      console.error(`${MODULE_ID} | Falha ao rolar o efeito crítico`, err);
      botao.disabled = false;
    }
  });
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
  game.settings.register(MODULE_ID, 'efeitosCriticosRolagem', {
    name: 'T20HaydGMTools.SettingEfeitosCriticosRolagemName',
    hint: 'T20HaydGMTools.SettingEfeitosCriticosRolagemHint',
    scope: 'world',
    config: true,
    type: String,
    choices: {
      jogador: 'T20HaydGMTools.CriticoRolagemJogador',
      auto: 'T20HaydGMTools.CriticoRolagemAuto'
    },
    default: 'jogador'
  });
  game.settings.register(MODULE_ID, 'falhasCriticasTabela', {
    name: 'T20HaydGMTools.SettingFalhasCriticasTabelaName',
    hint: 'T20HaydGMTools.SettingFalhasCriticasTabelaHint',
    scope: 'world',
    config: true,
    type: String,
    default: ''
  });
});
