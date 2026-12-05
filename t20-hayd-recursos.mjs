/**
 * T20 Hayd GMTools | Extrair recursos de criaturas
 *
 * Botão "Extrair recursos" na linha Tesouro da ficha de ameaças (a do sistema
 * e a Ficha de Ameaça da UI) e no HUD do token (só Mestre). A janela mostra o
 * que a criatura pode render: o recurso natural pela Tabela 3-5 (Ameaças de
 * Arton, p. 401), escolhido ou sorteado, e os recursos especiais escritos na
 * ficha ("(CD 17 para extrair)").
 *
 * O Mestre rola na hora ou posta o teste no chat. No cartão, o dono do
 * personagem (ou o Mestre) escolhe a perícia e rola. A perícia é livre:
 * Sobrevivência vem marcada, mas o jogador pode trocar (Ofício, ou outra que
 * o Mestre aceite). No sucesso, o recurso entra no inventário como tesouro,
 * com quantidade pelo tamanho e valor pelo patamar; na falha, estraga. Quem
 * cria o item e registra o resultado é o Mestre conectado.
 *
 * A regra está em scripts/recursos.mjs.
 */

import {
  QUALIDADE_POR_PATAMAR, VALOR_POR_PATAMAR, cdDeExtracao, patamarDoNd, recursoDoD6, recursosDoTexto,
  quantidadeDoNome, recursosPossiveis, unidadesPorTamanho
} from './scripts/recursos.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING = 'extrairRecursos';
const FLAG = 'recursosExtraidos';
const FLAG_CARTAO = 'extracao';
const SOCKET = `module.${MODULE_ID}`;
const TIPO_SOCKET = 'resultadoExtracao';
const PERICIA_PADRAO = 'sobr';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function ativo() {
  try { return !!game.settings.get(MODULE_ID, SETTING); }
  catch { return false; }
}

function textosDaFicha(ator) {
  const partes = Object.values(foundry.utils.flattenObject(ator.system?.detalhes ?? {})).filter((v) => typeof v === 'string');
  for (const item of ator.items ?? []) {
    if (/tesouro/i.test(item.name)) partes.push(item.system?.description?.value ?? '');
  }
  return partes.join(' ');
}

function extratores() {
  const controlado = canvas?.tokens?.controlled?.map((tk) => tk.actor).filter((a) => a?.type === 'character') ?? [];
  const dosJogadores = game.actors.filter((a) => a.type === 'character' && a.hasPlayerOwner);
  return [...new Map([...controlado, ...dosJogadores].map((a) => [a.id, a])).values()];
}

/** Todas as perícias do ator; Sobrevivência e Ofícios primeiro. */
function periciasDoAtor(ator) {
  const rotulo = (chave, p) => game.i18n.localize(p?.label ?? CONFIG.T20?.pericias?.[chave]?.label ?? chave);
  const peso = (chave, nome) => (chave === PERICIA_PADRAO ? 0 : /^of[ií]cio/i.test(nome) ? 1 : 2);
  return Object.entries(ator?.system?.pericias ?? {})
    .map(([chave, p]) => ({ chave, rotulo: rotulo(chave, p), valor: Number(p?.value) || 0 }))
    .sort((a, b) => peso(a.chave, a.rotulo) - peso(b.chave, b.rotulo) || a.rotulo.localeCompare(b.rotulo));
}

function opcoesDePericia(ator, selecionada = PERICIA_PADRAO) {
  return periciasDoAtor(ator).map((p) => `<option value="${esc(p.chave)}" ${p.chave === selecionada ? 'selected' : ''}>
    ${esc(p.rotulo)} (${p.valor >= 0 ? '+' : ''}${p.valor})</option>`).join('');
}

function rotuloDaPericia(ator, chave) {
  return periciasDoAtor(ator).find((p) => p.chave === chave)?.rotulo ?? chave;
}

function totalDaRolagem(resultado) {
  if (typeof resultado?.total === 'number') return resultado.total;
  const rolagem = resultado?.rolls?.find((r) => r.dice?.[0]?.faces === 20) ?? resultado?.rolls?.[0];
  return typeof rolagem?.total === 'number' ? rolagem.total : null;
}

/* ─── Janela do Mestre ───────────────────────────────────────────────────── */

async function abrirExtracao(criatura) {
  if (!game.user.isGM) return;
  const nd = criatura.system?.attributes?.nd;
  const tipo = criatura.system?.detalhes?.tipo ?? 'mon';
  const tamanho = criatura.system?.tracos?.tamanho ?? 'med';
  const patamar = patamarDoNd(nd);
  const cdNatural = cdDeExtracao(nd);
  const unidades = unidadesPorTamanho(tamanho);
  const especiais = recursosDoTexto(textosDaFicha(criatura));
  const candidatos = extratores();
  if (!candidatos.length) return ui.notifications.warn(t('RecursoSemPersonagem'));

  const opcoesNaturais = recursosPossiveis(tipo).map((r) =>
    `<option value="natural:${r}">${esc(t(`Recurso.${r}`))} (CD ${cdNatural})</option>`).join('');
  const opcoesEspeciais = especiais.map((e, i) =>
    `<option value="especial:${i}">${esc(e.nome)} (CD ${e.cd})</option>`).join('');
  const opcoesExtrator = candidatos.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('');
  const tipoNome = game.i18n.localize(CONFIG.T20?.creatureTypes?.[tipo] ?? tipo);

  const conteudo = `<p>${esc(t('RecursoResumo', {
    nome: criatura.name, tipo: tipoNome, nd: nd ?? '-', unidades, valor: VALOR_POR_PATAMAR[patamar],
    qualidade: t(`RecursoQualidade.${QUALIDADE_POR_PATAMAR[patamar]}`)
  }))}</p>
    ${unidades ? '' : `<p class="t20g-perigo-aviso">${esc(t('RecursoMinusculo'))}</p>`}
    <div class="form-group"><label>${esc(t('RecursoQual'))}</label>
      <div class="form-fields"><select name="recurso">
        ${opcoesEspeciais ? `<optgroup label="${esc(t('RecursoEspeciais'))}">${opcoesEspeciais}</optgroup>` : ''}
        <optgroup label="${esc(t('RecursoNaturais'))}">${opcoesNaturais}</optgroup>
      </select>
      <button type="button" class="t20g-recurso-sortear" data-tooltip="${esc(t('RecursoSortear'))}"><i class="fa-solid fa-dice"></i></button></div>
    </div>
    <div class="form-group"><label>${esc(t('RecursoQuem'))}</label>
      <div class="form-fields"><select name="extrator">${opcoesExtrator}</select></div></div>
    <div class="form-group"><label>${esc(t('RecursoPericia'))}</label>
      <div class="form-fields"><select name="pericia"></select></div></div>
    <p class="hint">${esc(t('RecursoDica'))}</p>`;

  const ler = (botao, modo) => ({
    modo,
    recurso: botao.form.elements.recurso.value,
    extrator: botao.form.elements.extrator.value,
    pericia: botao.form.elements.pericia.value
  });
  const escolha = await foundry.applications.api.DialogV2.wait({
    window: { title: t('RecursoTitulo', { nome: criatura.name }), icon: 'fa-solid fa-scissors' },
    position: { width: 480 },
    content: conteudo,
    buttons: [
      { action: 'rolar', label: t('RecursoRolarAgora'), icon: 'fa-solid fa-dice-d20', default: true, callback: (_e, b) => ler(b, 'rolar') },
      { action: 'postar', label: t('RecursoPostar'), icon: 'fa-solid fa-comment-dots', callback: (_e, b) => ler(b, 'postar') },
      { action: 'cancelar', label: game.i18n.localize('Cancel'), callback: () => null }
    ],
    render: (_evento, dialogo) => {
      const raiz = dialogo.element;
      const extrator = raiz.querySelector('select[name=extrator]');
      const pericia = raiz.querySelector('select[name=pericia]');
      const preencher = () => { pericia.innerHTML = opcoesDePericia(game.actors.get(extrator.value)); };
      extrator.addEventListener('change', preencher);
      preencher();
      raiz.querySelector('.t20g-recurso-sortear')?.addEventListener('click', async () => {
        const d6 = (await new Roll('1d6').evaluate()).total;
        const sorteado = recursoDoD6(tipo, d6);
        raiz.querySelector('select[name=recurso]').value = `natural:${sorteado}`;
        ui.notifications.info(t('RecursoSorteado', { d6, recurso: t(`Recurso.${sorteado}`) }));
      });
    },
    rejectClose: false
  }).catch(() => null);
  if (!escolha?.extrator) return;

  const extrator = game.actors.get(escolha.extrator);
  const [origem, chave] = escolha.recurso.split(':');
  const especial = origem === 'especial' ? especiais[Number(chave)] : null;
  const quantidade = especial ? 1 : Math.max(1, unidades);
  // "2d4 postas de kraken": a quantidade sai do dado no sucesso; o item leva só o nome.
  const doNome = especial ? quantidadeDoNome(especial.nome) : null;
  const qualidade = t(`RecursoQualidade.${QUALIDADE_POR_PATAMAR[patamar]}`);
  const dados = {
    criaturaUuid: criatura.uuid,
    criatura: criatura.name,
    extratorId: extrator.id,
    cd: especial?.cd ?? cdNatural,
    nome: doNome?.nome || (especial?.nome ?? t('RecursoNomeItem', { recurso: t(`Recurso.${chave}`), criatura: criatura.name })),
    quantidade,
    formulaQtd: doNome?.formula ?? null,
    preco: especial ? 0 : VALOR_POR_PATAMAR[patamar],
    tipo: especial ? 'especial' : chave,
    patamar,
    descricao: especial
      ? `<p>${esc(t('RecursoDescricaoEspecial', { criatura: criatura.name }))}</p>`
      : `<p>${esc(t(`RecursoUso.${chave}`))}</p><p>${esc(t('RecursoDescricaoNatural', {
        criatura: criatura.name, nd: nd ?? '-', valor: VALOR_POR_PATAMAR[patamar], qualidade
      }))}</p>`,
    pericia: escolha.pericia || PERICIA_PADRAO,
    total: null,
    sucesso: null
  };

  if (escolha.modo === 'postar') {
    return ChatMessage.create({
      content: `<p>${esc(t('RecursoCartaoTitulo', { nome: extrator.name, criatura: criatura.name }))}</p>`,
      speaker: ChatMessage.getSpeaker({ actor: extrator }),
      flags: { [MODULE_ID]: { [FLAG_CARTAO]: dados } }
    });
  }
  const total = totalDaRolagem(await extrator.rollPericia(dados.pericia, { event: new MouseEvent('click'), message: true }));
  if (total === null) return;
  return resolver({ ...dados, total });
}

/* ─── Resultado (sempre no Mestre) ───────────────────────────────────────── */

/** Cria o item no sucesso, marca a criatura e diz no chat. `mensagem`: o cartão a atualizar, se houver. */
async function resolver(dados, mensagem = null) {
  const extrator = game.actors.get(dados.extratorId);
  if (!extrator) return;
  const sucesso = dados.total >= dados.cd;
  const criatura = await fromUuid(dados.criaturaUuid);
  if (criatura) await criatura.setFlag(MODULE_ID, FLAG, true);

  if (sucesso) {
    if (dados.formulaQtd) {
      const f = dados.formulaQtd;
      dados = { ...dados, quantidade: /d/i.test(f) ? (await new Roll(f).evaluate()).total : Number(f) };
    }
    await extrator.createEmbeddedDocuments('Item', [{
      name: dados.nome,
      type: 'tesouro',
      img: 'icons/svg/item-bag.svg',
      system: { qtd: dados.quantidade, preco: dados.preco, description: { value: dados.descricao } },
      flags: { [MODULE_ID]: { recurso: { tipo: dados.tipo, patamar: dados.patamar, criatura: dados.criatura } } }
    }]);
  }
  if (mensagem) {
    return mensagem.setFlag(MODULE_ID, FLAG_CARTAO, { ...dados, sucesso });
  }
  const texto = sucesso
    ? t('RecursoSucesso', { nome: extrator.name, recurso: dados.nome, quantidade: dados.quantidade, total: dados.total, cd: dados.cd })
    : t('RecursoFalhou', { nome: extrator.name, recurso: dados.nome, total: dados.total, cd: dados.cd });
  return ChatMessage.create({
    content: `<div class="t20g-morte-chat"><i class="fa-solid ${sucesso ? 'fa-scissors' : 'fa-trash'}"></i> ${esc(texto)}</div>`,
    speaker: ChatMessage.getSpeaker({ actor: extrator })
  });
}

/* ─── Cartão do teste no chat ────────────────────────────────────────────── */

function podeRolar(dados, usuario) {
  if (usuario.isGM) return true;
  return !!game.actors.get(dados.extratorId)?.testUserPermission(usuario, 'OWNER');
}

async function rolarDoCartao(mensagem, pericia) {
  const dados = mensagem.getFlag(MODULE_ID, FLAG_CARTAO);
  const extrator = game.actors.get(dados?.extratorId);
  if (!dados || Number.isFinite(dados.total) || !extrator || !podeRolar(dados, game.user)) return;
  const total = totalDaRolagem(await extrator.rollPericia(pericia, { event: new MouseEvent('click'), message: true }));
  if (total === null) return;
  if (game.user.isGM) return resolver({ ...dados, pericia, total }, mensagem);
  if (!game.users.activeGM) return ui.notifications.warn(t('ChanceSemMestre'));
  game.socket.emit(SOCKET, { tipo: TIPO_SOCKET, messageId: mensagem.id, pericia, total, userId: game.user.id });
}

Hooks.on('renderChatMessageHTML', (mensagem, html) => {
  const dados = mensagem.getFlag?.(MODULE_ID, FLAG_CARTAO);
  if (!dados) return;
  const raiz = html?.querySelector ? html : html?.[0];
  const conteudo = raiz?.querySelector?.('.message-content');
  if (!conteudo) return;

  const extrator = game.actors.get(dados.extratorId);
  const nomeExtrator = extrator?.name ?? mensagem.speaker?.alias ?? '';
  const gm = game.user.isGM;
  const rolado = Number.isFinite(dados.total);
  let corpo;
  if (rolado) {
    const estado = dados.sucesso ? 'passa' : 'erra';
    corpo = `<div class="t20g-camuflagem-linha t20g-camuflagem-${estado}">
        <div class="t20g-camuflagem-alvo"><i class="fa-solid ${dados.sucesso ? 'fa-scissors' : 'fa-trash'}"></i>
          <span><b>${esc(nomeExtrator)}</b> · ${esc(rotuloDaPericia(extrator, dados.pericia))}: <b>${Number(dados.total)}</b></span>
          <small>${esc(dados.sucesso ? t('RecursoCartaoSucesso', { quantidade: dados.quantidade, recurso: dados.nome }) : t('RecursoCartaoFalha', { recurso: dados.nome }))}</small></div>
      </div>`;
  } else if (extrator && podeRolar(dados, game.user)) {
    corpo = `<div class="t20g-recurso-cartao-acao">
        <select name="pericia">${opcoesDePericia(extrator, dados.pericia)}</select>
        <button type="button" class="t20g-recurso-rolar"><i class="fa-solid fa-dice-d20"></i> ${esc(t('RecursoRolarCartao'))}</button>
      </div>
      <p class="t20g-recurso-cartao-dica">${esc(t('RecursoCartaoDica'))}</p>`;
  } else {
    corpo = `<p class="t20g-recurso-cartao-dica"><em>${esc(t('RecursoCartaoAguardando', { nome: nomeExtrator }))}</em></p>`;
  }
  conteudo.innerHTML = `<div class="t20g-camuflagem-alerta t20g-recurso-cartao">
      <header><i class="fa-solid fa-scissors"></i> ${esc(t('RecursoCartaoCabecalho'))}</header>
      <div class="t20g-recurso-cartao-resumo"><b>${esc(dados.nome)}</b>${gm ? ` <span class="t20g-recurso-cd">CD ${Number(dados.cd)}</span>` : ''}</div>
      ${corpo}
    </div>`;
  conteudo.querySelector('.t20g-recurso-rolar')?.addEventListener('click', async (ev) => {
    ev.preventDefault();
    const botao = ev.currentTarget;
    botao.disabled = true;
    try { await rolarDoCartao(mensagem, conteudo.querySelector('select[name=pericia]')?.value || PERICIA_PADRAO); }
    catch (err) {
      console.error(`${MODULE_ID} | Extrair recursos`, err);
      botao.disabled = false;
    }
  });
});

Hooks.once('ready', () => {
  game.socket.on(SOCKET, async (pedido) => {
    if (pedido?.tipo !== TIPO_SOCKET || !game.user.isActiveGM) return;
    const mensagem = game.messages.get(pedido.messageId);
    const usuario = game.users.get(pedido.userId);
    const dados = mensagem?.getFlag(MODULE_ID, FLAG_CARTAO);
    const total = Math.floor(Number(pedido.total));
    if (!dados || !usuario || Number.isFinite(dados.total) || !Number.isFinite(total)) return;
    if (!podeRolar(dados, usuario)) return;
    const pericia = typeof pedido.pericia === 'string' ? pedido.pericia : dados.pericia;
    await resolver({ ...dados, pericia, total }, mensagem);
  });
});

/* ─── Botões: linha Tesouro das fichas e HUD ─────────────────────────────── */

function botaoDeExtrair(criatura, classe) {
  const feito = !!criatura.getFlag(MODULE_ID, FLAG);
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = `t20g-recurso-ficha ${classe}${feito ? ' feito' : ''}`;
  botao.innerHTML = `<i class="fa-solid fa-scissors"></i> ${esc(t('RecursoHud'))}`;
  botao.dataset.tooltip = t(feito ? 'RecursoFichaFeito' : 'RecursoFichaDica');
  botao.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    abrirExtracao(criatura).catch((err) => console.error(`${MODULE_ID} | Extrair recursos`, err));
  });
  return botao;
}

function linhaDeTesouro(raiz) {
  const rotulo = game.i18n.localize('T20.Treasure').trim().toLowerCase();
  const casa = (el) => el.textContent.replace(':', '').trim().toLowerCase() === rotulo;
  // Ficha de Ameaça da UI: <div class="ha-traco"><dt>…<label>Tesouro</label></dt><dd>…</dd></div>
  const daUi = [...raiz.querySelectorAll('.ha-tracos-espolio .ha-traco')].find((tr) => {
    const label = tr.querySelector('dt label');
    return label && casa(label);
  });
  if (daUi) return { alvo: daUi.querySelector('dd'), classe: 't20g-recurso-ficha-ui' };
  // Ficha do sistema (bloco de estatísticas): <div class="npc-line"><label>Tesouro: </label>Nenhum</div>
  const doSistema = [...raiz.querySelectorAll('.npc-line')].find((linha) => {
    const label = linha.querySelector(':scope > label');
    return label && casa(label);
  });
  if (doSistema) return { alvo: doSistema, classe: 't20g-recurso-ficha-sistema' };
  return null;
}

function aoRenderizarFicha(app, html) {
  if (!ativo() || !game.user.isGM) return;
  const criatura = app?.actor ?? app?.document;
  if (criatura?.type !== 'npc') return;
  const raiz = html instanceof HTMLElement ? html : (html?.[0] ?? app?.element);
  if (!raiz?.querySelector) return;
  const linha = linhaDeTesouro(raiz);
  if (!linha?.alvo || linha.alvo.querySelector('.t20g-recurso-ficha')) return;
  linha.alvo.classList.add('t20g-recurso-com-botao');
  linha.alvo.appendChild(botaoDeExtrair(criatura, linha.classe));
}

Hooks.on('renderActorSheet', aoRenderizarFicha);
Hooks.on('renderActorSheetV2', aoRenderizarFicha);

Hooks.on('renderTokenHUD', (hud, html) => {
  if (!ativo() || !game.user.isGM) return;
  const criatura = hud?.document?.actor;
  const el = html?.querySelector ? html : (html?.[0] ?? null);
  const coluna = el?.querySelector('.col.left');
  if (criatura?.type !== 'npc' || !coluna || coluna.querySelector('.t20g-hud-recursos')) return;
  const feito = !!criatura.getFlag(MODULE_ID, FLAG);
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = `control-icon t20g-hud-recursos${feito ? ' active' : ''}`;
  botao.innerHTML = '<i class="fa-solid fa-scissors" inert></i>';
  botao.dataset.tooltip = t(feito ? 'RecursoHudFeito' : 'RecursoHud');
  botao.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    abrirExtracao(criatura).catch((err) => console.error(`${MODULE_ID} | Extrair recursos`, err));
  });
  botao.addEventListener('contextmenu', async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    await criatura.unsetFlag(MODULE_ID, FLAG);
    hud.render();
  });
  coluna.appendChild(botao);
});

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, SETTING, {
    name: 'T20HaydGMTools.SettingRecursosName',
    hint: 'T20HaydGMTools.SettingRecursosHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: false
  });
});
