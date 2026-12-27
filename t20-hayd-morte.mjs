/**
 * T20 Hayd GMTools | Morte, lesões e Desafiando a Morte
 *
 * Regras opcionais do Heróis de Arton para personagens de jogadores, todas
 * desligadas por padrão (configurações do mundo):
 *
 * - Lesões: ao cair a 0 PV ou menos, −2 cumulativo em perícias; o descanso em
 *   condição normal ou melhor tira uma (duas com cuidados prolongados).
 * - Ferimento permanente: no lugar da lesão, −1 num atributo sorteado.
 * - Morte Alternativa: sem PV negativos; com 0 PV o personagem fica
 *   inconsciente e moribundo, e um cartão pede o teste de Constituição no
 *   início do turno e ao sofrer dano (Tabela 4-5 aplicada sozinha).
 * - Desafiando a Morte: botão de caveira no HUD do token. Quem não desafia e
 *   chega ao limite de PV negativos fica fora de jogo até a próxima cena.
 * - Marcar Morto no limite de PV negativos (regra padrão).
 *
 * Com o Zapera ligado ("Condições automáticas em 0 PV"), as condições de 0 PV
 * são dele. Na Morte Alternativa o Sangrando que ele aplica é retirado, porque
 * a regra troca o sangramento pelo moribundo.
 *
 * Quem reage às mudanças de PV é o Mestre conectado (uma vez só por mudança).
 * A regra está em scripts/morte.mjs.
 */

import {
  FLAG_MORIBUNDO, ID_EFEITO_DESAFIANDO, ID_EFEITO_FORA, ID_EFEITO_LESOES, ID_EFEITO_MORIBUNDO, atributoDoD6, caiuA0,
  CHAVE_LESAO, DURACAO_LESAO, STATUS_LESAO, cdDeMorte, dadosDoFerimentoPermanente, lesoesRecuperadas, limiteDeMorte, mudancaDasLesoes,
  novaPenalidade, patamar, penalidadeDasLesoes,
  resultadoDoTesteDeMorte
} from './scripts/morte.mjs';
import { FLAG_LIMITE } from './scripts/limite-pm.mjs';
import { comCondicoesProntas, ehV14, mudancasDe, paraOSistema } from './scripts/versao.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const ZAPERA = 't20-zaperas-automations';
const FLAG_TESTE = 'testeDeMorte';
const FLAG_CENA = 'moribundoCena';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function config(chave) {
  try { return game.settings.get(MODULE_ID, chave); }
  catch { return null; }
}
const regraAlternativa = () => config('morteRegra') === 'alternativa';

function zaperaZeroPv() {
  if (!game.modules.get(ZAPERA)?.active) return false;
  try { return !!game.settings.get(ZAPERA, 'zeroPV'); }
  catch { return false; }
}

const pv = (ator) => Number(ator?.system?.attributes?.pv?.value) || 0;
const pvMax = (ator) => Number(ator?.system?.attributes?.pv?.max) || 0;
const ehPersonagem = (ator) => ator?.type === 'character';

async function mensagem(ator, html, flags = {}, { whisper } = {}) {
  return ChatMessage.create({
    content: `<div class="t20g-morte-chat">${html}</div>`,
    speaker: ChatMessage.getSpeaker({ actor: ator }),
    ...(whisper ? { whisper } : {}),
    flags: { [MODULE_ID]: flags }
  });
}

/** Donos do personagem e Mestres: quem vê os sussurros do ferimento permanente. */
const donosEMestres = (ator) => game.users.filter((u) => u.isGM || ator.testUserPermission(u, 'OWNER')).map((u) => u.id);

async function status(ator, id, ativo = true) {
  if (!!ator.statuses?.has(id) === ativo) return;
  await ator.toggleStatusEffect(id, { active: ativo }).catch(() => null);
}

/* ─── Lesões e ferimentos permanentes ────────────────────────────────────── */

/** O efeito de lesões do ator (a condição, ou o efeito antigo com id fixo). */
const efeitoDeLesoes = (ator) => ator.effects.find((e) => e.statuses?.has(STATUS_LESAO) || e.id === ID_EFEITO_LESOES);

const nomeDasLesoes = (penalidade) => t('MorteLesoesNome', { penalidade: String(penalidade).replace('-', '−') });

/**
 * Soma (ou tira, com `delta` negativo) lesões. Parte da penalidade que estiver
 * no efeito, então uma edição à mão é respeitada. Devolve a penalidade nova.
 */
async function somarLesoes(ator, delta) {
  let efeito = efeitoDeLesoes(ator);
  const atual = penalidadeDasLesoes(efeito);
  const nova = novaPenalidade(atual, delta);
  if (nova === atual && efeito) return atual;
  if (!nova) {
    await efeito?.delete();
    return 0;
  }
  if (!efeito) {
    const criado = CONFIG.statusEffects.some((s) => s.id === STATUS_LESAO)
      ? await ator.toggleStatusEffect(STATUS_LESAO, { active: true })
      : (await ator.createEmbeddedDocuments('ActiveEffect', [{ name: nomeDasLesoes(nova), img: 'icons/svg/blood.svg', statuses: [STATUS_LESAO], duration: { ...DURACAO_LESAO } }]))[0];
    efeito = criado?.update ? criado : efeitoDeLesoes(ator);
  }
  const outras = mudancasDe(efeito.toObject()).filter((c) => c.key !== CHAVE_LESAO);
  // Efeito antigo, sem duração: vira temporário. Duração editada à mão fica como está.
  const { duration } = efeito._source;
  const duracao = (ehV14() ? duration?.value : duration?.rounds) ? {} : { duration: { ...DURACAO_LESAO } };
  await efeito.update(paraOSistema({ name: nomeDasLesoes(nova), changes: [...outras, mudancaDasLesoes(nova)], statuses: [STATUS_LESAO], ...duracao }));
  return nova;
}

const FLAG_FERIMENTO = 'ferimentoPendente';

/**
 * Ferimento permanente: um sussurro para o dono e o Mestre, com o botão para
 * rolar o d6 do atributo. Nada é aplicado antes da rolagem.
 */
async function ferimentoPermanente(ator) {
  await mensagem(ator, `<i class="fa-solid fa-bone"></i> ${esc(t('MorteFerimentoPendente', { nome: ator.name }))}
    <button type="button" class="t20g-morte-ferimento"><i class="fa-solid fa-dice"></i> ${esc(t('MorteFerimentoRolar'))}</button>`,
  { [FLAG_FERIMENTO]: { actorUuid: ator.uuid } }, { whisper: donosEMestres(ator) });
}

/** Efeito do ferimento que veio desta mensagem (se já foi rolado). */
const ferimentoDaMensagem = (ator, mensagemId) => ator?.effects?.find((e) => e.getFlag(MODULE_ID, 'ferimentoMensagem') === mensagemId);

/**
 * Rola o d6 (de verdade: espera o Dice So Nice terminar) e só então aplica o
 * −1 no atributo. O efeito guarda de qual mensagem veio, para não aplicar duas vezes.
 */
async function rolarFerimento(message, dados) {
  const ator = await fromUuid(dados.actorUuid);
  if (!ator?.isOwner) return ui.notifications.warn(t('MorteTesteSemPermissao'));
  if (ferimentoDaMensagem(ator, message.id)) return null;
  const rolagem = await new Roll('1d6').evaluate();
  if (game.dice3d) await game.dice3d.showForRoll(rolagem, game.user, true, message.whisper?.length ? message.whisper : null, false);
  if (ferimentoDaMensagem(ator, message.id)) return null;
  const atributo = atributoDoD6(rolagem.total);
  const nomeAtributo = game.i18n.localize(CONFIG.T20?.atributos?.[atributo] ?? atributo);
  const efeito = dadosDoFerimentoPermanente({ nome: t('MorteFerimentoNome', { atributo: nomeAtributo }), atributo });
  efeito.flags[MODULE_ID].ferimentoMensagem = message.id;
  await ator.createEmbeddedDocuments('ActiveEffect', [efeito]);
  await mensagem(ator, `<i class="fa-solid fa-bone"></i> ${esc(t('MorteFerimentoChat', { nome: ator.name, d6: rolagem.total, atributo: nomeAtributo }))}`,
    {}, { whisper: donosEMestres(ator) });
  return nomeAtributo;
}

/** Lesão da regra, ou ferimento permanente quando a mesa usa a variante. */
async function ferir(ator) {
  if (config('morteFerimentoPermanente')) return ferimentoPermanente(ator);
  const penalidade = await somarLesoes(ator, 1);
  await mensagem(ator, `<i class="fa-solid fa-droplet"></i> ${esc(t('MorteLesaoChat', { nome: ator.name, penalidade: String(penalidade).replace('-', '−') }))}`);
  return penalidade;
}

/* ─── Morte Alternativa ──────────────────────────────────────────────────── */

function cenaAtual() {
  return game.combat?.id ?? canvas?.scene?.id ?? '';
}

/** Contadores da cena (vezes que ficou moribundo e testes feitos). */
function contadores(ator) {
  const salvo = ator.getFlag(MODULE_ID, FLAG_CENA);
  if (!salvo || salvo.cena !== cenaAtual()) return { cena: cenaAtual(), vezes: 0, testes: 0 };
  return salvo;
}

async function ficarMoribundo(ator) {
  if (ator.effects.has(ID_EFEITO_MORIBUNDO)) return;
  const conta = contadores(ator);
  conta.vezes += 1;
  await ator.setFlag(MODULE_ID, FLAG_CENA, conta);
  await ator.createEmbeddedDocuments('ActiveEffect', [{
    _id: ID_EFEITO_MORIBUNDO,
    name: t('MorteMoribundo'),
    img: 'icons/svg/skull.svg',
    statuses: [FLAG_MORIBUNDO],
    flags: { [MODULE_ID]: { [FLAG_MORIBUNDO]: true } }
  }], { keepId: true });
  if (!zaperaZeroPv()) {
    await status(ator, 'inconsciente');
    await status(ator, 'caido');
  }
  await pedirTeste(ator, 'MorteMoribundoChat');
}

async function sairDeMoribundo(ator) {
  await ator.effects.get(ID_EFEITO_MORIBUNDO)?.delete();
}

/** Cartão com o botão do teste de Constituição. */
async function pedirTeste(ator, motivo = 'MorteTesteTurno') {
  const conta = contadores(ator);
  const cd = cdDeMorte({ vezes: Math.max(1, conta.vezes), testes: conta.testes });
  const id = foundry.utils.randomID();
  await mensagem(ator, `<p><i class="fa-solid fa-skull"></i> ${esc(t(motivo, { nome: ator.name, cd }))}</p>
    <button type="button" class="t20g-morte-teste" data-pedido="${id}"><i class="fa-solid fa-dice-d20"></i> ${esc(t('MorteTesteBotao', { cd }))}</button>`,
  { [FLAG_TESTE]: { actorUuid: ator.uuid, cd, pedido: id } });
  await ator.effects.get(ID_EFEITO_MORIBUNDO)?.setFlag(MODULE_ID, 'pedido', id);
}

function totalDaRolagem(resultado) {
  if (!resultado) return null;
  if (typeof resultado.total === 'number') return resultado.total;
  const rolagem = resultado.rolls?.find((r) => r.dice?.[0]?.faces === 20) ?? resultado.rolls?.[0];
  return typeof rolagem?.total === 'number' ? rolagem.total : null;
}

async function fazerTeste(ator, dados) {
  const efeito = ator.effects.get(ID_EFEITO_MORIBUNDO);
  if (!efeito || efeito.getFlag(MODULE_ID, 'pedido') !== dados.pedido) {
    return ui.notifications.info(t('MorteTesteJaFeito'));
  }
  // Fecha o pedido antes de rolar: dois cliques não viram dois testes.
  await efeito.setFlag(MODULE_ID, 'pedido', null);
  const resultado = await ator.rollAtributo('con', { event: new MouseEvent('click'), message: true });
  const total = totalDaRolagem(resultado);
  if (total === null) {
    await efeito.setFlag(MODULE_ID, 'pedido', dados.pedido);
    return;
  }
  const conta = contadores(ator);
  conta.testes += 1;
  await ator.setFlag(MODULE_ID, FLAG_CENA, conta);
  await aplicarResultado(ator, resultadoDoTesteDeMorte(total, dados.cd), total, dados.cd);
}

async function aplicarResultado(ator, resultado, total, cd) {
  const linha = (chave, extra = {}) => mensagem(ator,
    `<i class="fa-solid fa-heart-pulse"></i> ${esc(t(chave, { nome: ator.name, total, cd, ...extra }))}`);
  switch (resultado) {
    case 'morre':
      await sairDeMoribundo(ator);
      await status(ator, 'morto');
      return linha('MorteResultadoMorre');
    case 'lesao':
      await linha('MorteResultadoLesao');
      return ferir(ator);
    case 'continua':
      return linha('MorteResultadoContinua');
    case 'acordaHoras': {
      // Acorda só daqui a 1d4 horas: fica com 0 PV e inconsciente, sem testes; o 1 PV o Mestre
      // põe quando ele acordar (pôr agora acordaria o personagem na hora, pelas condições de 0 PV).
      const horas = (await new Roll('1d4').evaluate()).total;
      await sairDeMoribundo(ator);
      return linha('MorteResultadoAcordaHoras', { horas });
    }
    case 'acorda':
      await sairDeMoribundo(ator);
      await ator.update({ 'system.attributes.pv.value': 1 }, { t20gMorteInterno: true });
      await status(ator, 'inconsciente', false);
      return linha('MorteResultadoAcorda');
    default:
      return null;
  }
}

/* ─── Desafiando a Morte ─────────────────────────────────────────────────── */

async function desafiarAMorte(ator) {
  if (ator.effects.has(ID_EFEITO_DESAFIANDO)) return ui.notifications.info(t('MorteDesafiandoJa', { nome: ator.name }));
  const confirmado = await foundry.applications.api.DialogV2.confirm({
    window: { title: t('MorteDesafiandoTitulo'), icon: 'fa-solid fa-skull' },
    content: `<p>${esc(t('MorteDesafiandoConfirmar'))}</p>`,
    rejectClose: false
  }).catch(() => false);
  if (!confirmado) return;
  const nivel = Number(ator.system?.attributes?.nivel?.value) || 1;
  const rolagem = await new Roll(`${2 * patamar(nivel)}d6`).evaluate();
  await ator.createEmbeddedDocuments('ActiveEffect', [paraOSistema({
    _id: ID_EFEITO_DESAFIANDO,
    name: t('MorteDesafiandoNome'),
    img: 'icons/svg/skull.svg',
    changes: [{ key: `flags.${MODULE_ID}.${FLAG_LIMITE}.geral`, mode: 2, value: '2', priority: 20 }],
    flags: { tormenta20: { durationScene: true } }
  })], { keepId: true });
  // PM temporários não se somam: fica o maior.
  const atual = Number(ator.system?.attributes?.pm?.temp) || 0;
  await ator.update({ 'system.attributes.pm.temp': Math.max(atual, rolagem.total) });
  await rolagem.toMessage({
    speaker: ChatMessage.getSpeaker({ actor: ator }),
    flavor: t('MorteDesafiandoChat', { nome: ator.name, pm: rolagem.total })
  });
}

Hooks.on('renderTokenHUD', (hud, html) => {
  if (!config('morteDesafiando')) return;
  const ator = hud?.document?.actor;
  const el = html?.querySelector ? html : (html?.[0] ?? null);
  const coluna = el?.querySelector('.col.right');
  if (!ehPersonagem(ator) || !ator.isOwner || !coluna || coluna.querySelector('.t20g-hud-desafiando')) return;
  const ativo = ator.effects.has(ID_EFEITO_DESAFIANDO);
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = `control-icon t20g-hud-desafiando${ativo ? ' active' : ''}`;
  botao.innerHTML = '<i class="fa-solid fa-skull" inert></i>';
  botao.dataset.tooltip = t(ativo ? 'MorteDesafiandoAtivo' : 'MorteDesafiandoTitulo');
  botao.addEventListener('click', async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    await desafiarAMorte(ator);
    hud.render();
  });
  coluna.appendChild(botao);
});

/* ─── Reação às mudanças de PV ───────────────────────────────────────────── */

Hooks.on('preUpdateActor', (ator, mudancas, opcoes) => {
  if (!ehPersonagem(ator) || opcoes.t20gMorteInterno) return;
  const novo = foundry.utils.getProperty(mudancas, 'system.attributes.pv.value');
  if (novo === undefined) return;
  opcoes.t20gPvAntes = pv(ator);
  if (!regraAlternativa()) return;
  // Dano em quem já está moribundo pede um teste novo. Com 0 PV a atualização
  // vira nada (não há PV negativos), então o pedido sai daqui mesmo.
  if (ator.effects.has(ID_EFEITO_MORIBUNDO) && Number(novo) < pv(ator) && ator.isOwner) {
    setTimeout(() => pedirTeste(ator, 'MorteTesteDano').catch((err) => console.error(`${MODULE_ID} | Teste de morte`, err)), 0);
  } else if (pv(ator) <= 0 && Number(novo) < pv(ator) && ator.isOwner) {
    // Já a 0 PV e fora de perigo (esperando acordar): dano o deixa moribundo de novo. Com 0 PV a
    // atualização vira nada, então o updateActor não veria a queda.
    setTimeout(() => ficarMoribundo(ator).catch((err) => console.error(`${MODULE_ID} | Moribundo`, err)), 0);
  }
  // Morte Alternativa: não há PV negativos.
  if (Number(novo) < 0) foundry.utils.setProperty(mudancas, 'system.attributes.pv.value', 0);
});

Hooks.on('updateActor', async (ator, mudancas, opcoes) => {
  if (!game.user.isActiveGM || !ehPersonagem(ator) || opcoes.t20gMorteInterno) return;
  if (foundry.utils.getProperty(mudancas, 'system.attributes.pv.value') === undefined) return;
  const antes = Number(opcoes.t20gPvAntes ?? NaN);
  const depois = pv(ator);
  try {
    if (depois > 0) {
      if (ator.effects.has(ID_EFEITO_MORIBUNDO)) await sairDeMoribundo(ator);
      return;
    }
    if (regraAlternativa()) {
      if (caiuA0({ antes, depois })) await ficarMoribundo(ator);
      return;
    }
    if (caiuA0({ antes, depois }) && config('morteLesoes')) await ferir(ator);
    const limite = limiteDeMorte(pvMax(ator));
    if (!(depois <= limite) || (Number.isFinite(antes) && antes <= limite)) return;
    if (config('morteDesafiando')) {
      if (ator.effects.has(ID_EFEITO_DESAFIANDO)) {
        await status(ator, 'morto');
        return await mensagem(ator, `<i class="fa-solid fa-skull"></i> ${esc(t('MorteDesafiandoMorreu', { nome: ator.name }))}`);
      }
      await status(ator, 'inconsciente');
      if (!ator.effects.has(ID_EFEITO_FORA)) {
        await ator.createEmbeddedDocuments('ActiveEffect', [paraOSistema({
          _id: ID_EFEITO_FORA, name: t('MorteForaDeJogo'), img: 'icons/svg/unconscious.svg',
          flags: { tormenta20: { durationScene: true } }
        })], { keepId: true });
      }
      await mensagem(ator, `<i class="fa-solid fa-bed"></i> ${esc(t('MorteForaDeJogoChat', { nome: ator.name }))}`);
      if (config('morteDesafiandoCruel')) await ferimentoPermanente(ator);
      return;
    }
    if (config('morteMarcarMorto')) {
      await status(ator, 'morto');
      await mensagem(ator, `<i class="fa-solid fa-skull"></i> ${esc(t('MorteLimiteChat', { nome: ator.name, limite }))}`);
    }
  } catch (err) {
    console.error(`${MODULE_ID} | Regras de morte`, err);
  }
});

// Na Morte Alternativa, o moribundo substitui o Sangrando (inclusive o do Zapera).
Hooks.on('createActiveEffect', async (efeito) => {
  if (!game.user.isActiveGM || !regraAlternativa()) return;
  const ator = efeito.parent;
  if (!ehPersonagem(ator) || pv(ator) > 0 || !efeito.statuses?.has('sangrando')) return;
  await efeito.delete().catch(() => null);
});

/* ─── Início do turno do moribundo ───────────────────────────────────────── */

Hooks.on('updateCombat', async (combate, mudancas) => {
  if (!game.user.isActiveGM || !regraAlternativa()) return;
  if (!('turn' in mudancas) && !('round' in mudancas)) return;
  const ator = combate.combatant?.actor;
  if (!ehPersonagem(ator) || !ator.effects.has(ID_EFEITO_MORIBUNDO)) return;
  await pedirTeste(ator, 'MorteTesteTurno');
});

/* ─── Descanso tira lesões ───────────────────────────────────────────────── */

/*
 * Condição "Lesão" no HUD do token e na ficha (só com a regra de Lesões
 * ligada). Ligar no HUD aplica uma lesão (−2); o valor pode ser editado no
 * efeito, e o nome acompanha a penalidade.
 */
comCondicoesProntas(() => {
  if (!config('morteLesoes') || CONFIG.statusEffects.some((s) => s.id === STATUS_LESAO)) return;
  CONFIG.statusEffects.push(paraOSistema({
    id: STATUS_LESAO,
    name: 'T20HaydGMTools.MorteLesaoCondicao',
    img: 'icons/svg/blood.svg',
    description: '<p>Penalidade em todas as perícias: −2 por lesão (Heróis de Arton, p. 304). Edite o valor no efeito para ajustar. Cada noite de sono em condição normal ou melhor tira uma lesão (duas com cuidados prolongados).</p>',
    changes: [mudancaDasLesoes(-2)],
    duration: { ...DURACAO_LESAO }
  }));
});

// Editou a penalidade à mão: o nome acompanha.
Hooks.on('preUpdateActiveEffect', (efeito, mudancas) => {
  const novas = mudancas.system?.changes ?? mudancas.changes;
  if (!efeito.statuses?.has(STATUS_LESAO) || !novas || 'name' in mudancas) return;
  const penalidade = penalidadeDasLesoes({ changes: novas });
  if (penalidade) mudancas.name = nomeDasLesoes(penalidade);
});

Hooks.once('setup', () => {
  const proto = CONFIG.Actor?.documentClass?.prototype;
  if (!proto || proto._t20gMorteDescanso || typeof proto.descanso !== 'function') return;
  const original = proto.descanso;
  proto.descanso = async function (modificador = 1, modPV = 0, modPM = 0, curaCP = false, ...resto) {
    const retorno = await original.call(this, modificador, modPV, modPM, curaCP, ...resto);
    const tirar = lesoesRecuperadas({ qualidade: modificador, cuidadosProlongados: !!curaCP });
    if (tirar && efeitoDeLesoes(this) && this.isOwner) {
      const restante = await somarLesoes(this, -tirar);
      const aviso = restante
        ? t('MorteLesaoDescanso', { nome: this.name, penalidade: String(restante).replace('-', '−') })
        : t('MorteLesaoCurada', { nome: this.name });
      if (typeof retorno === 'string') return `${retorno} ${aviso}`;
      ui.notifications.info(aviso);
    }
    return retorno;
  };
  proto._t20gMorteDescanso = true;
});

/* ─── Cartão do teste ─────────────────────────────────────────────────────── */

// Botão do ferimento permanente: some quando o atributo já foi rolado.
Hooks.on('renderChatMessageHTML', (message, html) => {
  const dados = message.getFlag?.(MODULE_ID, FLAG_FERIMENTO);
  if (!dados) return;
  const raiz = html?.querySelector ? html : html?.[0];
  const botao = raiz?.querySelector('.t20g-morte-ferimento');
  if (!botao) return;
  const ator = fromUuidSync(dados.actorUuid);
  const feito = ferimentoDaMensagem(ator, message.id);
  if (feito || !ator?.isOwner) {
    botao.replaceWith(Object.assign(document.createElement('em'), {
      textContent: feito ? feito.name : t('MorteFerimentoAguardando')
    }));
    return;
  }
  botao.addEventListener('click', async (evento) => {
    evento.preventDefault();
    botao.disabled = true;
    try {
      const nome = await rolarFerimento(message, dados);
      if (nome) botao.replaceWith(Object.assign(document.createElement('em'), { textContent: t('MorteFerimentoNome', { atributo: nome }) }));
      else botao.disabled = false;
    } catch (err) {
      console.error(`${MODULE_ID} | Ferimento permanente`, err);
      botao.disabled = false;
    }
  });
});

Hooks.on('renderChatMessageHTML', (message, html) => {
  const dados = message.getFlag?.(MODULE_ID, FLAG_TESTE);
  if (!dados) return;
  const raiz = html?.querySelector ? html : html?.[0];
  const botao = raiz?.querySelector('.t20g-morte-teste');
  if (!botao) return;
  botao.addEventListener('click', async (evento) => {
    evento.preventDefault();
    const ator = await fromUuid(dados.actorUuid);
    if (!ator?.isOwner) return ui.notifications.warn(t('MorteTesteSemPermissao'));
    botao.disabled = true;
    await fazerTeste(ator, dados);
  });
});

Hooks.once('ready', () => {
  if (game.user.isActiveGM && regraAlternativa() && zaperaZeroPv()) ui.notifications.info(t('MorteAvisoZapera'));
});

Hooks.once('init', () => {
  const registrar = (chave, extra = {}) => game.settings.register(MODULE_ID, chave, {
    name: `T20HaydGMTools.Setting${chave[0].toUpperCase()}${chave.slice(1)}Name`,
    hint: `T20HaydGMTools.Setting${chave[0].toUpperCase()}${chave.slice(1)}Hint`,
    scope: 'world',
    config: true,
    type: Boolean,
    default: false,
    ...extra
  });
  registrar('morteRegra', {
    type: String,
    default: 'padrao',
    choices: { padrao: 'T20HaydGMTools.MorteRegraPadrao', alternativa: 'T20HaydGMTools.MorteRegraAlternativa' }
  });
  registrar('morteLesoes');
  registrar('morteFerimentoPermanente');
  registrar('morteDesafiando');
  registrar('morteDesafiandoCruel');
  registrar('morteMarcarMorto');
});
