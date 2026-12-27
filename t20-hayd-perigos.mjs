/**
 * T20 Hayd GMTools | Perigos complexos: importador e monitor
 *
 * - Importador: cole o bloco do perigo como está no livro (nome, ND,
 *   Objetivo, Efeito e as ações). Ele preenche a ficha de Perigo Complexo do
 *   sistema e guarda as ações (perícia, CD, sucessos exigidos) para o monitor.
 *   Fica dentro da ficha de Perigo Complexo (crie a ficha pelo diretório de atores).
 * - Monitor: painel para acompanhar o perigo, sem nada automático. Rodada,
 *   contador de sucessos (com meta), as ações (com CD, sucessos exigidos,
 *   contador próprio e quem declarou) e os participantes. O Mestre pode
 *   ocultar ações secretas e ativar o perigo para os jogadores: aí aparece um
 *   botão na aba de Combate, e cada jogador declara a ação e rola o teste
 *   (escolhe a perícia e abre a janela de uso do sistema).
 *
 * O estado do monitor fica na própria ficha do perigo (flag), então dá para
 * fechar e reabrir no meio da cena. A leitura do texto está em
 * scripts/perigos.mjs.
 */

import { acoesEmHtml, chaveDoTeste, lerPerigo } from './scripts/perigos.mjs';
import { getPartyFolderIds, getPartyMembers } from './t20-hayd-management.mjs';
import { tokensDaCena } from './scripts/versao.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING = 'perigosComplexos';
const FLAG = 'perigo';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function ativo() {
  try { return !!game.settings.get(MODULE_ID, SETTING); }
  catch { return false; }
}

/* ─── Importador ─────────────────────────────────────────────────────────── */

function resumoDaLeitura(perigo) {
  if (!perigo) return `<p class="t20g-perigo-aviso">${esc(t('PerigoLeituraVazia'))}</p>`;
  const acoes = perigo.acoes.map((a) => `<li><strong>${esc(a.nome)}</strong> (${esc(a.testeTexto)})${a.sucessosExigidos ? ` · ${esc(t('PerigoExige', { n: a.sucessosExigidos }))}` : ''}</li>`).join('');
  return `<p><strong>${esc(perigo.nome)}</strong>${perigo.nd ? ` · ND ${esc(perigo.nd)}` : ''}${perigo.rodadas ? ` · ${esc(t('PerigoRodadas', { n: perigo.rodadas }))}` : ''}</p>
    <p><em>${esc(t('PerigoObjetivo'))}:</em> ${esc(perigo.objetivo || '-')}</p>
    <ul class="t20g-perigo-acoes-previa">${acoes || `<li>${esc(t('PerigoSemAcoes'))}</li>`}</ul>
    <p class="t20g-perigo-previa-extras">${esc(t('PerigoPreviaExtras', {
      metas: [perigo.metaSucessos ? t('PerigoPreviaMeta', { n: perigo.metaSucessos }) : '', perigo.maxFalhas ? t('PerigoPreviaFalhas', { n: perigo.maxFalhas }) : ''].filter(Boolean).join(', ') || '—',
      efeitos: perigo.efeitosRodada?.length ?? 0,
      danos: perigo.danos?.length ?? 0
    }))}</p>`;
}

function dadosDaFicha(perigo) {
  return {
    name: perigo.nome || t('PerigoNovo'),
    'system.attributes.nd': perigo.nd,
    'system.detalhes.goal': `<p>${esc(perigo.objetivo)}</p>`,
    'system.detalhes.effects': `${perigo.descricao ? `<p><em>${esc(perigo.descricao)}</em></p>` : ''}<p>${esc(perigo.efeito)}</p>`,
    'system.detalhes.actions': acoesEmHtml(perigo.acoes, esc),
    [`flags.${MODULE_ID}.${FLAG}`]: estadoInicial(perigo)
  };
}

function estadoInicial(perigo) {
  return {
    estrutura: { rodadas: perigo.rodadas, acoes: perigo.acoes },
    rodada: 1,
    participantes: [],
    declaracoes: [],
    historico: [],
    maxRodadas: perigo.rodadas ?? null,
    contador: { valor: 0, meta: perigo.metaSucessos ?? null },
    contadorFalhas: { valor: 0, meta: perigo.maxFalhas ?? null },
    efeitosRodada: perigo.efeitosRodada ?? [],
    danos: perigo.danos ?? [],
    notas: perigo.notas ?? ''
  };
}

/** Abre o importador. Com `ator`, atualiza aquela ficha; sem, cria uma nova. */
export async function importarPerigo(ator = null) {
  let lido = null;
  const resposta = await foundry.applications.api.DialogV2.wait({
    window: { title: t('PerigoImportarTitulo'), icon: 'fa-solid fa-paste' },
    classes: ['t20g-perigo-importar'],
    position: { width: 620 },
    content: `<p class="hint">${esc(t('PerigoImportarDica'))}</p>
      <textarea name="texto" rows="14" placeholder="${esc(t('PerigoImportarExemplo'))}"></textarea>
      <div class="t20g-perigo-previa">${resumoDaLeitura(null)}</div>`,
    buttons: [
      { action: 'importar', label: t('PerigoImportar'), icon: 'fa-solid fa-file-import', default: true, callback: () => lido },
      { action: 'cancelar', label: game.i18n.localize('Cancel'), callback: () => false }
    ],
    render: (_evento, dialogo) => {
      const raiz = dialogo.element;
      const area = raiz.querySelector('textarea');
      const previa = raiz.querySelector('.t20g-perigo-previa');
      area.addEventListener('input', () => {
        lido = lerPerigo(area.value);
        previa.innerHTML = resumoDaLeitura(lido);
      });
    },
    rejectClose: false
  }).catch(() => null);
  if (!resposta) return null;

  const dados = dadosDaFicha(resposta);
  if (ator) {
    await ator.update(dados);
    ator.sheet?.render(false);
    return ator;
  }
  const criado = await Actor.implementation.create({ name: dados.name, type: 'hazard', img: 'icons/svg/hazard.svg' });
  await criado.update(dados);
  criado.sheet?.render(true);
  return criado;
}

/* ─── Monitor ────────────────────────────────────────────────────────────── */

const SETTING_ATIVO = 'perigoAtivo';
const SOCKET = `module.${MODULE_ID}`;
const TIPO_SOCKET = 'perigoDeclarar';
const TIPO_EXIBIR = 'perigoExibir';

function estadoDe(ator) {
  const salvo = ator.getFlag(MODULE_ID, FLAG);
  let estado;
  if (salvo?.estrutura) estado = foundry.utils.deepClone(salvo);
  else {
    // Ficha sem importação: tenta ler o que já está nos campos da ficha.
    const texto = [ator.name, ator.system?.attributes?.nd ? `ND ${ator.system.attributes.nd}` : '',
      `Objetivo ${htmlParaTexto(ator.system?.detalhes?.goal)}`, `Efeito ${htmlParaTexto(ator.system?.detalhes?.effects)}`,
      htmlParaTexto(ator.system?.detalhes?.actions, true)].join('\n');
    estado = estadoInicial(lerPerigo(texto) ?? { acoes: [], rodadas: null });
  }
  // Campos novos, com padrão para fichas antigas.
  estado.contador ??= { valor: 0, meta: null };
  estado.contadorFalhas ??= { valor: 0, meta: null };
  estado.notas ??= '';
  estado.participantes ??= [];
  // Declarações e histórico em listas: chaves com o uuid (que tem pontos) viravam níveis ao salvar.
  if (!Array.isArray(estado.declaracoes)) estado.declaracoes = [];
  if (!Array.isArray(estado.historico)) estado.historico = [];
  if (!Array.isArray(estado.danos)) estado.danos = [];
  if (!Array.isArray(estado.efeitosRodada)) estado.efeitosRodada = [];
  return estado;
}

/** Índices das ações que o participante declarou nesta rodada. */
const acoesDeclaradas = (estado, uuid) => estado.declaracoes.find((d) => d.ator === uuid)?.acoes ?? [];

/** Acrescenta ou tira uma ação declarada de um participante. */
function mudarDeclaracao(estado, uuid, indice, modo) {
  let registro = estado.declaracoes.find((d) => d.ator === uuid);
  if (!registro) {
    registro = { ator: uuid, acoes: [] };
    estado.declaracoes.push(registro);
  }
  if (modo === 'tirar') {
    registro.acoes = registro.acoes.filter((i) => i !== indice);
    registro.resultados = (registro.resultados ?? []).filter((r) => r.acao !== indice);
  } else if (!registro.acoes.includes(indice)) registro.acoes.push(indice);
  estado.declaracoes = estado.declaracoes.filter((d) => d.acoes.length);
}

/** Resultado do teste de uma ação declarada (lista, não objeto: setFlag não apaga chaves). */
function definirResultado(registro, indice, { total, cd = null, msg = null }) {
  registro.resultados = (registro.resultados ?? []).filter((r) => r.acao !== indice);
  if (Number.isFinite(total)) registro.resultados.push({ acao: indice, total, cd, msg });
}

const resultadoDe = (registro, indice) => registro?.resultados?.find((r) => r.acao === indice) ?? null;

/** Etiqueta do resultado. O Mestre vê verde/vermelho contra a CD do momento do teste. */
function htmlResultado(resultado, gm, dados) {
  if (!resultado || !Number.isFinite(resultado.total)) return '';
  const cd = Number(resultado.cd);
  const classe = gm && Number.isFinite(cd) && cd > 0 ? (resultado.total >= cd ? ' passou' : ' falhou') : '';
  const editar = gm ? ` data-acao="${dados.acao}" ${dados.ator ? `data-ator="${dados.ator}"` : ''} data-i="${dados.i}" data-tooltip="${esc(t('PerigoResultadoEditarDica'))}"` : ` data-tooltip="${esc(t('PerigoResultadoDica'))}"`;
  return `<span class="t20g-pg-resultado${classe}${gm ? ' editavel' : ''}"${editar}><i class="fa-solid fa-dice-d20"></i> ${resultado.total}</span>`;
}

/**
 * Pede um número ao Mestre (vazio = sem resultado). Devolve { valor } ao salvar
 * e null ao cancelar ou fechar (o DialogV2 devolve o nome do botão quando o
 * callback não devolve nada, por isso o objeto).
 */
async function pedirResultado(titulo, valor) {
  return foundry.applications.api.DialogV2.wait({
    window: { title: titulo, icon: 'fa-solid fa-dice-d20' },
    position: { width: 300 },
    content: `<div class="form-group"><label>${esc(t('PerigoResultadoCampo'))}</label><div class="form-fields">
      <input type="number" name="total" value="${valor ?? ''}" autofocus></div></div>`,
    buttons: [
      { action: 'ok', label: game.i18n.localize('Save'), icon: 'fa-solid fa-check', default: true,
        callback: (_e, b) => { const v = b.form.elements.total.value.trim(); return { valor: v === '' ? null : Number(v) }; } },
      { action: 'cancelar', label: game.i18n.localize('Cancel'), callback: () => false }
    ],
    rejectClose: false
  }).then((r) => (r && typeof r === 'object' ? r : null)).catch(() => null);
}

function htmlParaTexto(html, comQuebras = false) {
  const div = document.createElement('div');
  div.innerHTML = String(html ?? '').replace(/<\/p>/gi, comQuebras ? '\n' : ' ');
  return div.textContent.trim();
}

function participantesPadrao() {
  return [...new Set(tokensDaCena().map((tk) => tk.actor).filter((a) => a?.type === 'character' && a.hasPlayerOwner).map((a) => a.uuid))];
}

function tabelas() {
  return { pericias: CONFIG.T20?.pericias ?? {}, atributos: CONFIG.T20?.atributos ?? {} };
}

const perigoAtivoUuid = () => {
  try { return game.settings.get(MODULE_ID, SETTING_ATIVO) || ''; }
  catch { return ''; }
};

/**
 * Escolha da perícia para rolar a ação: a da ação vem marcada, mas vale
 * qualquer perícia ou atributo. Depois abre a janela de uso do sistema.
 */
/** Teste pedido pelo painel, à espera da mensagem do sistema (para marcar a ação). */
let testePendente = null;

async function rolarAcao(ator, acao, perigo = null, indice = null) {
  const daAcao = testesDaAcao(acao);
  const sugerido = daAcao[0] ?? null;
  const ehDaAcao = (tipo, chave) => daAcao.some((x) => x.tipo === tipo && x.chave === chave);
  const pericias = Object.entries(ator.system?.pericias ?? {})
    .map(([chave, p]) => ({ chave, rotulo: game.i18n.localize(p?.label ?? CONFIG.T20?.pericias?.[chave]?.label ?? chave), valor: Number(p?.value) || 0 }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo));
  const atributos = Object.entries(CONFIG.T20?.atributos ?? {}).map(([chave, rotulo]) => ({ chave, rotulo: game.i18n.localize(rotulo?.label ?? rotulo) }));
  const marcado = (tipo, chave) => (sugerido?.tipo === tipo && sugerido.chave === chave ? 'selected' : '');
  const opcaoPericia = (p) => `<option value="pericia:${p.chave}" ${marcado('pericia', p.chave)}>${esc(p.rotulo)} (${p.valor >= 0 ? '+' : ''}${p.valor})</option>`;
  const opcaoAtributo = (a) => `<option value="atributo:${a.chave}" ${marcado('atributo', a.chave)}>${esc(a.rotulo)}</option>`;
  // Primeiro os testes da ação, na ordem da ação; depois as listas completas sem eles.
  const primeiros = daAcao.map(({ tipo, chave }) => (tipo === 'atributo'
    ? opcaoAtributo(atributos.find((a) => a.chave === chave) ?? { chave, rotulo: rotuloDoTeste({ tipo, chave }) })
    : opcaoPericia(pericias.find((p) => p.chave === chave) ?? { chave, rotulo: rotuloDoTeste({ tipo, chave }), valor: 0 }))).join('');
  const opcoes = `${primeiros ? `<optgroup label="${esc(t('PerigoTestesDaAcaoGrupo'))}">${primeiros}</optgroup>` : ''}
    <optgroup label="${esc(t('PerigoPericias'))}">${pericias.filter((p) => !ehDaAcao('pericia', p.chave)).map(opcaoPericia).join('')}</optgroup>
    <optgroup label="${esc(t('PerigoAtributos'))}">${atributos.filter((a) => !ehDaAcao('atributo', a.chave)).map(opcaoAtributo).join('')}</optgroup>`;
  // A CD é segredo do Mestre no painel: o jogador vê só o nome do teste.
  const dicaDoTeste = game.user.isGM ? acao?.testeTexto : (daAcao.map(rotuloDoTeste).join(' / ') || '');
  const escolha = await foundry.applications.api.DialogV2.wait({
    window: { title: t('PerigoRolarTitulo', { acao: acao?.nome ?? '' }), icon: 'fa-solid fa-dice-d20' },
    position: { width: 380 },
    content: `<div class="form-group"><label>${esc(t('PerigoTeste'))}</label><div class="form-fields"><select name="teste">${opcoes}</select></div></div>
      ${dicaDoTeste ? `<p class="hint">${esc(t('PerigoTesteDaAcao', { teste: dicaDoTeste }))}</p>` : ''}`,
    buttons: [
      { action: 'rolar', label: t('PerigoRolar'), icon: 'fa-solid fa-dice-d20', default: true, callback: (_e, b) => b.form.elements.teste.value },
      { action: 'cancelar', label: game.i18n.localize('Cancel'), callback: () => false }
    ],
    rejectClose: false
  }).catch(() => null);
  if (!escolha) return;
  const [tipo, chave] = escolha.split(':');
  // Uuids e índice vão na mensagem: o Mestre conectado grava o resultado no painel.
  testePendente = { atorId: ator.id, acao: acao?.nome ?? '', perigo: perigo?.name ?? '', quando: Date.now(),
    perigoUuid: perigo?.uuid ?? null, atorUuid: ator.uuid, indice };
  const opcoesRolagem = { event: new MouseEvent('click') };
  if (tipo === 'atributo') await ator.rollAtributo(chave, opcoesRolagem);
  else await ator.rollPericia(chave, opcoesRolagem);
}

/** Testes da ação: os que o Mestre escolheu; sem escolha, os lidos do texto do livro. */
function testesDaAcao(acao) {
  if (Array.isArray(acao?.testes)) return acao.testes;
  return (acao?.pericias ?? []).map((p) => chaveDoTeste(p, tabelas())).filter(Boolean);
}

function rotuloDoTeste({ tipo, chave }) {
  const fonte = tipo === 'atributo' ? CONFIG.T20?.atributos?.[chave] : CONFIG.T20?.pericias?.[chave];
  return game.i18n.localize(fonte?.label ?? fonte ?? chave);
}

/**
 * Formulário do Mestre para uma ação: nome, descrições, testes (qualquer
 * perícia ou atributo), sem teste, CD, aumento da CD por rodada e sucessos
 * exigidos. Devolve a ação nova, 'apagar', ou null (cancelado).
 */
async function editarAcao(acao = null) {
  const atuais = new Set(testesDaAcao(acao).map((x) => `${x.tipo}:${x.chave}`));
  const caixa = (tipo, chave) => `<label class="t20g-pg-teste-opcao"><input type="checkbox" name="teste" value="${tipo}:${chave}" ${atuais.has(`${tipo}:${chave}`) ? 'checked' : ''}> ${esc(rotuloDoTeste({ tipo, chave }))}</label>`;
  const pericias = Object.keys(CONFIG.T20?.pericias ?? {}).sort((a, b) => rotuloDoTeste({ tipo: 'pericia', chave: a }).localeCompare(rotuloDoTeste({ tipo: 'pericia', chave: b })));
  const atributos = Object.keys(CONFIG.T20?.atributos ?? {});
  const lerFormulario = (form) => {
    const testes = [...form.querySelectorAll('input[name=teste]:checked')].map((c) => {
      const [tipo, chave] = c.value.split(':');
      return { tipo, chave };
    });
    // Os testes que a ação já tinha ficam na ordem do livro; os novos vão para o fim.
    const ordem = [...atuais];
    const lugar = ({ tipo, chave }) => { const i = ordem.indexOf(`${tipo}:${chave}`); return i < 0 ? ordem.length : i; };
    testes.sort((a, b) => lugar(a) - lugar(b));
    const semTeste = form.elements.semTeste.checked;
    return {
      ...(acao ?? {}),
      nome: form.elements.nome.value.trim() || t('PerigoAcaoNova'),
      texto: form.elements.texto.value.trim(),
      textoJogadores: form.elements.textoJogadores.value.trim(),
      testes,
      pericias: testes.map(rotuloDoTeste),
      testeTexto: semTeste ? t('PerigoSemTeste') : testes.map(rotuloDoTeste).join(' ou '),
      semTeste,
      cd: Number(form.elements.cd.value) || null,
      aumentoCd: Number(form.elements.aumentoCd.value) || null,
      sucessosExigidos: Number(form.elements.exigidos.value) || null
    };
  };
  const botoes = [
    { action: 'salvar', label: game.i18n.localize('Save'), icon: 'fa-solid fa-floppy-disk', default: true, callback: (_e, b) => lerFormulario(b.form) },
    ...(acao ? [{ action: 'apagar', label: t('PerigoApagarAcao'), icon: 'fa-solid fa-trash', callback: () => 'apagar' }] : []),
    { action: 'cancelar', label: game.i18n.localize('Cancel'), callback: () => false }
  ];
  return foundry.applications.api.DialogV2.wait({
    window: { title: acao ? t('PerigoEditarAcao', { nome: acao.nome }) : t('PerigoAcaoNova'), icon: 'fa-solid fa-pen' },
    classes: ['t20g-pg-editor'],
    position: { width: 640 },
    content: `<div class="t20g-pg-editor-corpo"><div class="form-group"><label>${esc(t('PerigoCampoNome'))}</label><div class="form-fields"><input type="text" name="nome" value="${esc(acao?.nome ?? '')}"></div></div>
      <div class="form-group stacked"><label>${esc(t('PerigoCampoTexto'))}</label><textarea name="texto" rows="3">${esc(acao?.texto ?? '')}</textarea></div>
      <div class="form-group stacked"><label>${esc(t('PerigoCampoTextoJogadores'))}</label><textarea name="textoJogadores" rows="3" placeholder="${esc(t('PerigoCampoTextoJogadoresDica'))}">${esc(acao?.textoJogadores ?? '')}</textarea></div>
      <div class="form-group"><label>${esc(t('PerigoCampoCd'))}</label><div class="form-fields"><input type="number" name="cd" min="0" value="${acao?.cd ?? ''}" placeholder="—"></div></div>
      <div class="form-group"><label>${esc(t('PerigoCampoAumentoCd'))}</label><div class="form-fields"><input type="number" name="aumentoCd" value="${acao?.aumentoCd ?? ''}" placeholder="—"></div>
        <p class="hint">${esc(t('PerigoCampoAumentoCdDica'))}</p></div>
      <div class="form-group"><label>${esc(t('PerigoCampoExigidos'))}</label><div class="form-fields"><input type="number" name="exigidos" min="0" value="${acao?.sucessosExigidos ?? ''}" placeholder="—"></div></div>
      <div class="form-group"><label>${esc(t('PerigoCampoSemTeste'))}</label><div class="form-fields"><input type="checkbox" name="semTeste" ${acao?.semTeste ? 'checked' : ''}></div></div>
      <fieldset class="t20g-pg-testes"><legend>${esc(t('PerigoPericias'))}</legend>${pericias.map((k) => caixa('pericia', k)).join('')}</fieldset>
      <fieldset class="t20g-pg-testes"><legend>${esc(t('PerigoAtributos'))}</legend>${atributos.map((k) => caixa('atributo', k)).join('')}</fieldset></div>`,
    buttons: botoes,
    rejectClose: false
  }).catch(() => null);
}

/** Grupos configurados na Gestão de Grupos (vazio se o mundo não usa grupos). */
function grupos() {
  try { return getPartyFolderIds(); }
  catch { return []; }
}

/** Tipos de dano do sistema, para a aba Danos. */
function tiposDeDano() {
  return Object.entries(CONFIG.T20?.damageTypes ?? {}).map(([chave, v]) => ({ chave, rotulo: game.i18n.localize(v?.label ?? v) }));
}

const abertos = new Map();

/**
 * Tipo do dano em cada dado e número da fórmula, como o T20 lê
 * ("2d6+4" → "2d6[acido]+4[acido]"). Fórmula que já traz tipo ou @dados fica como está.
 */
function formulaComTipo(formula, tipo) {
  if (!tipo || /[[@]/.test(formula)) return formula;
  return String(formula).replace(/\d*d\d+(?:[a-z]+\d*)*|\d+(?:\.\d+)?/gi, (termo) => `${termo}[${tipo}]`);
}

/**
 * Rola um dano do perigo como dano do sistema: o cartão do T20, com o tipo
 * em cada termo ("2d6[acido]+4[acido]") e os botões de aplicar.
 */
async function rolarDanoDoPerigo(perigo, dano) {
  if (!dano?.formula) return ui.notifications.warn(t('PerigoDanoSemFormula'));
  const nome = dano.nome || perigo?.name || '';
  const tipo = tiposDeDano().find((tp) => tp.chave === dano.tipo)?.rotulo;
  let rolagem;
  // Sem `title`: com ele o sistema não acha a rolagem ao aplicar e ignora a RD do tipo.
  try { rolagem = await new Roll(formulaComTipo(dano.formula, dano.tipo), {}, { type: 'damage' }).evaluate(); }
  catch { return ui.notifications.warn(t('PerigoDanoFormulaInvalida', { formula: dano.formula })); }
  await rolagem.toMessage({
    speaker: perigo ? ChatMessage.getSpeaker({ actor: perigo }) : ChatMessage.getSpeaker(),
    flavor: `${nome}${tipo ? ` (${tipo})` : ''}`
  });
}

/** Sobe (sentido 1) ou desce (−1) a CD das ações que crescem a cada rodada. */
function ajustarCds(acoes, sentido) {
  for (const a of acoes) {
    if (a.aumentoCd && a.cd !== null && a.cd !== '' && Number.isFinite(Number(a.cd))) a.cd = Number(a.cd) + sentido * Number(a.aumentoCd);
  }
}

class MonitorDePerigo extends foundry.applications.api.ApplicationV2 {
  constructor(ator, opcoes = {}) {
    super({ id: `t20g-perigo-${ator.id}`, ...opcoes });
    this.ator = ator;
    this.aba = 'painel';
  }

  static DEFAULT_OPTIONS = {
    classes: ['t20g-perigo-monitor', 't20g-ui'],
    window: { icon: 'fa-solid fa-triangle-exclamation', resizable: true },
    position: { width: 720, height: 'auto' }
  };

  get title() {
    return t('PerigoMonitorTitulo', { nome: this.ator.name });
  }

  get estado() {
    return estadoDe(this.ator);
  }

  async salvar(estado) {
    await this.ator.setFlag(MODULE_ID, FLAG, estado);
  }

  async _renderHTML() {
    const gm = game.user.isGM;
    const estado = this.estado;
    // Só na primeira vez: depois disso a lista é a que o Mestre deixou (inclusive vazia).
    if (!estado.participantesDefinidos && !estado.participantes.length && gm) estado.participantes = participantesPadrao();
    const div = document.createElement('div');
    div.className = 't20g-pg';
    const nd = this.ator.system?.attributes?.nd;
    const abas = gm ? `<nav class="t20g-pg-abas">
        <a data-acao="aba" data-i="painel" class="${this.aba === 'painel' ? 'ativa' : ''}"><i class="fa-solid fa-list-check"></i> ${esc(t('PerigoAbaPainel'))}</a>
        <a data-acao="aba" data-i="danos" class="${this.aba === 'danos' ? 'ativa' : ''}"><i class="fa-solid fa-burst"></i> ${esc(t('PerigoAbaDanos'))}</a>
      </nav>` : '';
    const topo = `<header class="t20g-pg-topo">
        <div class="t20g-pg-titulo">
          <h2 class="t20g-titulo">${esc(this.ator.name)}</h2>
          ${nd ? `<span class="t20g-chip">ND ${esc(nd)}</span>` : ''}
        </div>
        ${gm ? `<div class="t20g-pg-controles">
            <label class="t20g-pg-ativo" data-tooltip="${esc(t('PerigoAtivoDica'))}">
              <input type="checkbox" data-ativo ${perigoAtivoUuid() === this.ator.uuid ? 'checked' : ''}> ${esc(t('PerigoAtivo'))}</label>
            <button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="exibir" data-tooltip="${esc(t('PerigoExibirDica'))}">
              <i class="fa-solid fa-display"></i> ${esc(t('PerigoExibir'))}</button>
          </div>` : ''}
      </header>`;
    div.innerHTML = topo + abas + (gm && this.aba === 'danos' ? this.htmlDanos(estado) : await this.htmlPainel(estado));
    return div;
  }

  async htmlPainel(estado) {
    const gm = game.user.isGM;
    const acoes = estado.estrutura.acoes ?? [];
    const visiveis = acoes.map((a, i) => ({ ...a, i })).filter((a) => gm || !a.oculta);
    const atores = (await Promise.all(estado.participantes.map((uuid) => fromUuid(uuid).catch(() => null)))).filter(Boolean);
    // Máximo de rodadas: só um lembrete do Mestre (o importado vem preenchido); jogadores não veem.
    const total = estado.maxRodadas ?? estado.estrutura.rodadas ?? null;

    // O que os jogadores veem de cada contador: tudo, só o valor atual (padrão) ou nada.
    const placar = (tipo, rotulo, dados) => {
      const visivel = dados.visivel ?? 'atual';
      if (!gm && visivel === 'nada') return '';
      const meta = dados.meta && (gm || visivel === 'tudo') ? `<small> / ${dados.meta}</small>` : '';
      return `<section class="t20g-pg-placar t20g-pg-placar--${tipo}">
        <span class="t20g-rotulo">${esc(rotulo)}</span>
        <span class="t20g-pg-placar-valor">${Number(dados.valor) || 0}${meta}</span>
        ${gm ? `<label class="t20g-pg-visivel" data-tooltip="${esc(t('PerigoVisivelDica'))}"><i class="fa-solid ${visivel === 'nada' ? 'fa-eye-slash' : 'fa-eye'}"></i>
            <select class="t20g-campo" data-visivel="${tipo}">
              ${['atual', 'nada', 'tudo'].map((v) => `<option value="${v}" ${v === visivel ? 'selected' : ''}>${esc(t(`PerigoVisivel_${tipo}_${v}`))}</option>`).join('')}
            </select></label>` : ''}
        ${gm ? `<span class="t20g-stepper t20g-pg-contador">
            <button type="button" data-acao="${tipo}Menos" aria-label="−1"><i class="fa-solid fa-minus"></i></button>
            <button type="button" data-acao="${tipo}Mais" aria-label="+1"><i class="fa-solid fa-plus"></i></button>
          </span>
          <label class="t20g-pg-meta">${esc(t(tipo === 'falhas' ? 'PerigoMaximo' : 'PerigoMeta'))} <input type="number" min="0" data-meta="${tipo}" value="${dados.meta ?? ''}" placeholder="—"></label>` : ''}
      </section>`;
    };
    const placarRodada = `<section class="t20g-pg-placar t20g-pg-placar--rodada">
        <span class="t20g-rotulo">${esc(t('PerigoRodadaRotulo'))}</span>
        <span class="t20g-pg-placar-valor">${estado.rodada}${gm && total ? `<small> / ${total}</small>` : ''}</span>
        ${gm ? `<span class="t20g-stepper t20g-pg-contador">
            <button type="button" data-acao="rodadaMenos" aria-label="−1"><i class="fa-solid fa-minus"></i></button>
            <button type="button" data-acao="rodadaMais" aria-label="+1"><i class="fa-solid fa-plus"></i></button>
          </span>
          <label class="t20g-pg-meta" data-tooltip="${esc(t('PerigoMaxRodadasDica'))}">${esc(t('PerigoMaximo'))} <input type="text" data-meta="rodadas" value="${esc(total ?? '')}" placeholder="—"></label>
          <button type="button" class="t20g-btn t20g-btn--pequeno t20g-btn--primario t20g-pg-nova-rodada" data-acao="novaRodada" data-tooltip="${esc(t('PerigoNovaRodadaDica'))}">
            <i class="fa-solid fa-forward"></i> ${esc(t('PerigoNovaRodada'))}</button>` : ''}
      </section>`;

    // Jogadores veem a versão escrita para eles, se houver.
    const textoDe = (a) => (gm ? a.texto : (a.textoJogadores || a.texto)) ?? '';
    const quemDeclarou = (i) => atores.filter((ator) => acoesDeclaradas(estado, ator.uuid).includes(i));
    const cartoes = visiveis.map((a) => `<article class="t20g-pg-acao${a.oculta ? ' oculta' : ''}">
        <header>
          <span class="t20g-pg-acao-nome">${esc(a.nome)}</span>
          ${gm ? `<span class="t20g-pg-acao-ferramentas"><a data-acao="editarAcao" data-i="${a.i}" data-tooltip="${esc(t('PerigoEditarDica'))}"><i class="fa-solid fa-pen"></i></a>
            <label class="t20g-pg-ocultar" data-tooltip="${esc(t('PerigoOcultarDica'))}"><input type="checkbox" data-ocultar="${a.i}" ${a.oculta ? 'checked' : ''}> <i class="fa-solid fa-eye-slash"></i></label></span>` : ''}
        </header>
        <div class="t20g-pg-acao-chips">
          <span class="t20g-chip">${esc(a.semTeste ? t('PerigoSemTeste') : (testesDaAcao(a).map(rotuloDoTeste).join(' / ') || a.testeTexto || t('PerigoSemTeste')))}</span>
          ${!a.semTeste && gm ? `<label class="t20g-chip t20g-pg-cd">CD <input type="number" data-cd="${a.i}" value="${a.cd ?? ''}" min="0" placeholder="—"></label>` : ''}
          ${gm && a.aumentoCd ? `<span class="t20g-chip t20g-chip--aviso" data-tooltip="${esc(t('PerigoCampoAumentoCdDica'))}"><i class="fa-solid fa-arrow-trend-up"></i> ${esc(t('PerigoAumentoCdChip', { n: a.aumentoCd }))}</span>` : ''}
          ${a.sucessosExigidos ? `<span class="t20g-chip t20g-chip--accent" data-tooltip="${esc(t('PerigoExige', { n: a.sucessosExigidos }))}"><i class="fa-solid fa-flag-checkered"></i> ${a.sucessosExigidos}</span>` : ''}
        </div>
        ${textoDe(a) ? `<p class="t20g-pg-acao-texto" data-tooltip="${esc(textoDe(a))}" data-tooltip-direction="UP">${esc(textoDe(a))}</p>` : ''}
        ${gm && a.textoJogadores ? `<p class="t20g-pg-acao-versao" data-tooltip="${esc(a.textoJogadores)}"><i class="fa-solid fa-user-pen"></i> ${esc(t('PerigoVersaoJogadores'))}</p>` : ''}
        ${quemDeclarou(a.i).length ? `<footer class="t20g-pg-acao-quem">${quemDeclarou(a.i).map((ator) => `<img src="${esc(ator.img)}" alt="" data-tooltip="${esc(ator.name)}">`).join('')}</footer>` : ''}
      </article>`).join('');

    const linhas = atores.map((ator) => {
      const pode = gm || ator.isOwner;
      const declaradas = acoesDeclaradas(estado, ator.uuid).filter((i) => acoes[i] && (gm || !acoes[i].oculta));
      const registro = estado.declaracoes.find((d) => d.ator === ator.uuid);
      const etiquetas = declaradas.map((i) => `<span class="t20g-chip t20g-pg-decl">${esc(acoes[i].nome)}
          ${htmlResultado(resultadoDe(registro, i), gm, { acao: 'editarResultado', ator: ator.uuid, i })}
          ${pode ? `<button type="button" class="t20g-btn t20g-btn--pequeno t20g-btn--primario t20g-pg-rolar" data-acao="rolar" data-ator="${ator.uuid}" data-i="${i}"><i class="fa-solid fa-dice-d20"></i> ${esc(t('PerigoRolar'))}</button>
            <a data-acao="tirarAcao" data-ator="${ator.uuid}" data-i="${i}" data-tooltip="${esc(t('PerigoTirarAcao'))}"><i class="fa-solid fa-xmark"></i></a>` : ''}</span>`).join('');
      const livres = visiveis.filter((a) => !declaradas.includes(a.i));
      return `<li class="t20g-pg-quem">
          <img class="t20g-miniatura" src="${esc(ator.img)}" alt="">
          <span class="t20g-pg-nome">${esc(ator.name)}</span>
          <span class="t20g-pg-declaradas">${etiquetas || `<em class="t20g-pg-nenhuma">${esc(t('PerigoNenhumaAcao'))}</em>`}</span>
          ${pode && livres.length ? `<select class="t20g-campo t20g-pg-mais" data-declarar="${ator.uuid}"><option value="">${esc(t('PerigoSemAcao'))}</option>
            ${livres.map((a) => `<option value="${a.i}">${esc(a.nome)}</option>`).join('')}</select>` : ''}
          ${gm ? `<button type="button" class="t20g-btn t20g-btn--icone t20g-btn--fantasma t20g-btn--pequeno t20g-pg-remover" data-acao="remover" data-ator="${ator.uuid}" data-tooltip="${esc(t('PerigoRemover'))}"><i class="fa-solid fa-xmark"></i></button>` : ''}
        </li>`;
    }).join('');

    // Mais recente primeiro; os índices originais vão no botão de editar o resultado.
    const historico = estado.historico.map((rodada, h) => ({ rodada, h })).reverse().map(({ rodada, h }) => `<li><b>${esc(t('PerigoRodada', { n: rodada.rodada }))}</b>
        <ul>${rodada.escolhas.map((e, ei) => `<li>${esc(e.nome)}: ${e.acoes.map((a, ai) => (a.oculta && !gm
          ? esc(t('PerigoAcaoOculta'))
          : `${esc(a.nome)} ${htmlResultado(a, gm, { acao: 'editarHistorico', i: `${h}-${ei}-${ai}` })}`)).join(', ')}</li>`).join('')
          || `<li><em>${esc(t('PerigoNinguemAgiu'))}</em></li>`}</ul></li>`).join('');

    const objetivo = htmlParaTexto(this.ator.system?.detalhes?.goal);
    const efeito = htmlParaTexto(this.ator.system?.detalhes?.effects);
    return `
      ${objetivo || efeito ? `<details class="t20g-pg-detalhes"><summary>${esc(t('PerigoObjetivoEfeito'))}</summary>
        ${objetivo ? `<p><span class="t20g-rotulo">${esc(t('PerigoObjetivo'))}</span> ${esc(objetivo)}</p>` : ''}
        ${efeito ? `<p><span class="t20g-rotulo">${esc(t('PerigoEfeito'))}</span> ${esc(efeito)}</p>` : ''}
      </details>` : ''}
      <div class="t20g-pg-placares">
        ${placarRodada}
        ${placar('sucessos', t('PerigoContador'), estado.contador)}
        ${placar('falhas', t('PerigoContadorFalhas'), estado.contadorFalhas)}
      </div>
      ${gm ? `<section class="t20g-pg-notas">
          <h3 class="t20g-rotulo t20g-pg-secao"><span><i class="fa-solid fa-note-sticky"></i> ${esc(t('PerigoNotas'))}</span></h3>
          <textarea data-notas placeholder="${esc(t('PerigoNotasDica'))}">${esc(estado.notas)}</textarea>
        </section>` : ''}
      <section>
        <h3 class="t20g-rotulo t20g-pg-secao">${esc(t('PerigoAcoes'))}
          ${gm ? `<button type="button" class="t20g-btn t20g-btn--pequeno t20g-btn--fantasma t20g-pg-nova" data-acao="novaAcao"><i class="fa-solid fa-plus"></i> ${esc(t('PerigoAcaoNova'))}</button>` : ''}</h3>
        ${visiveis.length ? `<div class="t20g-pg-acoes">${cartoes}</div>` : `<p class="t20g-apoio">${esc(t('PerigoSemAcoesMonitor'))}</p>`}
      </section>
      <section>
        <h3 class="t20g-rotulo t20g-pg-secao">${esc(t('PerigoParticipantes'))}</h3>
        ${linhas ? `<ul class="t20g-pg-participantes">${linhas}</ul>` : `<p class="t20g-apoio">${esc(t('PerigoSemParticipantes'))}</p>`}
        ${gm ? `<p class="t20g-apoio t20g-pg-arraste"><i class="fa-solid fa-hand-pointer"></i> ${esc(t('PerigoArrasteDica'))}</p>` : ''}
      </section>
      <details class="t20g-pg-historico">
        <summary><i class="fa-solid fa-clock-rotate-left"></i> ${esc(t('PerigoHistorico'))} (${estado.historico.length})</summary>
        ${historico ? `<ol>${historico}</ol>` : `<p class="t20g-apoio">${esc(t('PerigoHistoricoVazio'))}</p>`}
        ${gm && historico ? `<button type="button" class="t20g-btn t20g-btn--pequeno t20g-btn--fantasma t20g-pg-limpar-historico" data-acao="limparHistorico"><i class="fa-solid fa-broom"></i> ${esc(t('PerigoLimparHistorico'))}</button>` : ''}
      </details>
      ${gm ? `<footer class="t20g-pg-rodape">
        ${grupos().length
          ? `<button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="grupo"><i class="fa-solid fa-users"></i> ${esc(t('PerigoSelecionarGrupo'))}</button>`
          : `<button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="adicionar"><i class="fa-solid fa-user-plus"></i> ${esc(t('PerigoAdicionar'))}</button>`}
        <button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="importar"><i class="fa-solid fa-paste"></i> ${esc(t('PerigoImportar'))}</button>
        <span class="t20g-cresce"></span>
        <button type="button" class="t20g-btn t20g-btn--pequeno t20g-btn--fantasma" data-acao="zerar"><i class="fa-solid fa-rotate-left"></i> ${esc(t('PerigoZerar'))}</button>
      </footer>` : ''}`;
  }

  /** Aba Danos (só o Mestre): danos do perigo com fórmula e tipo, cada um com botão de rolar. */
  htmlDanos(estado) {
    const tipos = tiposDeDano();
    const linhas = estado.danos.map((d, i) => `<li class="t20g-pg-dano">
        <input type="text" class="t20g-campo" data-dano="nome" data-i="${i}" value="${esc(d.nome)}" placeholder="${esc(t('PerigoDanoNome'))}">
        <input type="text" class="t20g-campo t20g-pg-dano-formula" data-dano="formula" data-i="${i}" value="${esc(d.formula)}" placeholder="2d6+3">
        <select class="t20g-campo" data-dano="tipo" data-i="${i}"><option value="">—</option>
          ${tipos.map((tp) => `<option value="${tp.chave}" ${tp.chave === d.tipo ? 'selected' : ''}>${esc(tp.rotulo)}</option>`).join('')}</select>
        <button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="rolarDano" data-i="${i}"><i class="fa-solid fa-dice"></i> ${esc(t('PerigoDanoRolar'))}</button>
        <button type="button" class="t20g-btn t20g-btn--icone t20g-btn--fantasma t20g-btn--pequeno" data-acao="apagarDano" data-i="${i}" data-tooltip="${esc(t('PerigoDanoApagar'))}"><i class="fa-solid fa-trash"></i></button>
      </li>`).join('');
    const efeitos = estado.efeitosRodada.map((e, i) => `<li class="t20g-pg-dano t20g-pg-efeito-rodada">
        <select class="t20g-campo" data-efeito="momento" data-i="${i}">
          <option value="inicio" ${e.momento === 'inicio' ? 'selected' : ''}>${esc(t('PerigoMomentoInicio'))}</option>
          <option value="fim" ${e.momento !== 'inicio' ? 'selected' : ''}>${esc(t('PerigoMomentoFim'))}</option></select>
        <input type="text" class="t20g-campo" data-efeito="texto" data-i="${i}" value="${esc(e.texto)}" placeholder="${esc(t('PerigoEfeitoTexto'))}">
        <input type="text" class="t20g-campo t20g-pg-dano-formula" data-efeito="formula" data-i="${i}" value="${esc(e.formula)}" placeholder="${esc(t('PerigoEfeitoFormula'))}">
        <select class="t20g-campo" data-efeito="tipo" data-i="${i}"><option value="">—</option>
          ${tipos.map((tp) => `<option value="${tp.chave}" ${tp.chave === e.tipo ? 'selected' : ''}>${esc(tp.rotulo)}</option>`).join('')}</select>
        <button type="button" class="t20g-btn t20g-btn--icone t20g-btn--fantasma t20g-btn--pequeno" data-acao="apagarEfeito" data-i="${i}" data-tooltip="${esc(t('PerigoDanoApagar'))}"><i class="fa-solid fa-trash"></i></button>
      </li>`).join('');
    return `<section class="t20g-pg-danos">
        <h3 class="t20g-rotulo t20g-pg-secao">${esc(t('PerigoDanosTitulo'))}</h3>
        <p class="t20g-apoio">${esc(t('PerigoDanosAjuda'))}</p>
        ${linhas ? `<ul>${linhas}</ul>` : `<p class="t20g-apoio">${esc(t('PerigoDanosVazio'))}</p>`}
        <button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="novoDano"><i class="fa-solid fa-plus"></i> ${esc(t('PerigoDanoNovo'))}</button>
      </section>
      <section class="t20g-pg-danos">
        <h3 class="t20g-rotulo t20g-pg-secao">${esc(t('PerigoEfeitosRodada'))}</h3>
        <p class="t20g-apoio">${esc(t('PerigoEfeitosRodadaAjuda'))}</p>
        ${efeitos ? `<ul>${efeitos}</ul>` : `<p class="t20g-apoio">${esc(t('PerigoEfeitosRodadaVazio'))}</p>`}
        <button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="novoEfeito"><i class="fa-solid fa-plus"></i> ${esc(t('PerigoEfeitoNovo'))}</button>
      </section>`;
  }

  _replaceHTML(resultado, conteudo) {
    conteudo.replaceChildren(resultado);
    // Arrastar personagens do diretório de atores para dentro da janela: entram um a um.
    if (game.user.isGM && !this._arrasteLigado) {
      this._arrasteLigado = true;
      this.element.addEventListener('dragover', (ev) => ev.preventDefault());
      this.element.addEventListener('drop', (ev) => this.aoSoltar(ev).catch((err) => console.error(`${MODULE_ID} | Monitor de perigo`, err)));
    }
    const erro = (err) => console.error(`${MODULE_ID} | Monitor de perigo`, err);
    conteudo.querySelectorAll('[data-acao]').forEach((el) => el.addEventListener('click', (ev) => {
      ev.preventDefault();
      this.agir(el.dataset).catch(erro);
    }));
    conteudo.querySelectorAll('select[data-declarar]').forEach((el) => el.addEventListener('change', () => {
      if (el.value === '') return;
      this.declarar(el.dataset.declarar, Number(el.value), 'acrescentar').catch(erro);
    }));
    if (!game.user.isGM) return;
    conteudo.querySelectorAll('input[data-cd]').forEach((el) => el.addEventListener('change', async () => {
      const estado = this.estado;
      const acao = estado.estrutura.acoes[Number(el.dataset.cd)];
      if (acao) acao.cd = Number(el.value) || null;
      await this.salvar(estado);
    }));
    conteudo.querySelectorAll('input[data-ocultar]').forEach((el) => el.addEventListener('change', async () => {
      const estado = this.estado;
      const acao = estado.estrutura.acoes[Number(el.dataset.ocultar)];
      if (acao) acao.oculta = el.checked;
      await this.salvar(estado);
    }));
    conteudo.querySelectorAll('input[data-meta]').forEach((el) => el.addEventListener('change', async () => {
      const estado = this.estado;
      if (el.dataset.meta === 'rodadas') estado.maxRodadas = el.value.trim() || null;
      else (el.dataset.meta === 'falhas' ? estado.contadorFalhas : estado.contador).meta = Number(el.value) || null;
      await this.salvar(estado);
    }));
    conteudo.querySelectorAll('select[data-visivel]').forEach((el) => el.addEventListener('change', async () => {
      const estado = this.estado;
      (el.dataset.visivel === 'falhas' ? estado.contadorFalhas : estado.contador).visivel = el.value;
      await this.salvar(estado);
    }));
    conteudo.querySelector('input[data-ativo]')?.addEventListener('change', (ev) => {
      const ligado = ev.currentTarget.checked;
      game.settings.set(MODULE_ID, SETTING_ATIVO, ligado ? this.ator.uuid : '').catch(erro);
      // Efeitos de início de rodada já valem na rodada em que o perigo começa.
      if (ligado) this.lembrarEfeitos(this.estado, null, { soInicio: true }).catch(erro);
    });
    conteudo.querySelector('textarea[data-notas]')?.addEventListener('change', async (ev) => {
      const estado = this.estado;
      estado.notas = ev.currentTarget.value;
      await this.salvar(estado);
    });
    conteudo.querySelectorAll('[data-efeito]').forEach((el) => el.addEventListener('change', async () => {
      const estado = this.estado;
      const efeito = estado.efeitosRodada[Number(el.dataset.i)];
      if (!efeito) return;
      efeito[el.dataset.efeito] = el.value.trim();
      await this.salvar(estado);
    }));
    conteudo.querySelectorAll('[data-dano]').forEach((el) => el.addEventListener('change', async () => {
      const estado = this.estado;
      const dano = estado.danos[Number(el.dataset.i)];
      if (!dano) return;
      dano[el.dataset.dano] = el.value.trim();
      await this.salvar(estado);
    }));
  }

  /** Ator (ou token) solto na janela vira participante. */
  async aoSoltar(ev) {
    ev.preventDefault();
    const dados = foundry.applications.ux.TextEditor.implementation.getDragEventData(ev);
    if (!['Actor', 'Token'].includes(dados?.type) || !dados.uuid) return;
    const doc = await fromUuid(dados.uuid).catch(() => null);
    const ator = doc?.documentName === 'Token' ? doc.actor : doc;
    if (!ator || ator.documentName !== 'Actor') return;
    const estado = this.estado;
    if (estado.participantes.includes(ator.uuid)) return;
    estado.participantes.push(ator.uuid);
    estado.participantesDefinidos = true;
    await this.salvar(estado);
  }

  /** Acrescenta ou tira uma ação declarada. Jogador manda pelo Mestre conectado. */
  async declarar(atorUuid, indice, modo) {
    if (game.user.isGM) {
      const estado = this.estado;
      mudarDeclaracao(estado, atorUuid, indice, modo);
      return this.salvar(estado);
    }
    if (!game.users.activeGM) return ui.notifications.warn(t('ChanceSemMestre'));
    game.socket.emit(SOCKET, { tipo: TIPO_SOCKET, perigo: this.ator.uuid, ator: atorUuid, acao: indice, modo, userId: game.user.id });
  }

  async agir({ acao, ator: uuid, i }) {
    if (acao === 'rolar') {
      const ator = await fromUuid(uuid);
      if (!ator || !(game.user.isGM || ator.isOwner)) return;
      return rolarAcao(ator, this.estado.estrutura.acoes[Number(i)], this.ator, Number(i));
    }
    if (acao === 'tirarAcao') return this.declarar(uuid, Number(i), 'tirar');
    if (!game.user.isGM) return;
    if (acao === 'editarResultado') return this.editarResultado(uuid, Number(i));
    if (acao === 'editarHistorico') return this.editarHistorico(i);
    if (acao === 'aba') {
      this.aba = i;
      return this.render();
    }
    const estado = this.estado;
    if (!estado.participantesDefinidos && !estado.participantes.length) estado.participantes = participantesPadrao();
    estado.participantesDefinidos = true;
    const acoes = estado.estrutura.acoes ?? [];
    switch (acao) {
      case 'sucessosMais': {
        estado.contador.valor = (Number(estado.contador.valor) || 0) + 1;
        // Chegou à meta: o perigo sai da aba de Combate.
        const meta = Number(estado.contador.meta);
        if (meta && estado.contador.valor >= meta && perigoAtivoUuid() === this.ator.uuid) {
          await game.settings.set(MODULE_ID, SETTING_ATIVO, '');
          ui.notifications.info(t('PerigoMetaAtingida', { nome: this.ator.name }));
        }
        break;
      }
      case 'sucessosMenos': estado.contador.valor = Math.max(0, (Number(estado.contador.valor) || 0) - 1); break;
      case 'falhasMais': estado.contadorFalhas.valor = (Number(estado.contadorFalhas.valor) || 0) + 1; break;
      case 'falhasMenos': estado.contadorFalhas.valor = Math.max(0, (Number(estado.contadorFalhas.valor) || 0) - 1); break;
      // Mexer na rodada à mão também sobe/desce as CDs crescentes.
      case 'rodadaMais': estado.rodada += 1; ajustarCds(acoes, 1); break;
      case 'rodadaMenos': if (estado.rodada > 1) { estado.rodada -= 1; ajustarCds(acoes, -1); } break;
      case 'novaRodada': {
        // O que cada um fez vai para o histórico; as escolhas zeram; CDs crescentes sobem.
        const nomes = new Map((await Promise.all(estado.participantes.map((u) => fromUuid(u).catch(() => null)))).filter(Boolean).map((a) => [a.uuid, a.name]));
        estado.historico.push({
          rodada: estado.rodada,
          escolhas: estado.declaracoes.filter((d) => nomes.has(d.ator)).map((d) => ({
            nome: nomes.get(d.ator),
            acoes: d.acoes.filter((x) => acoes[x]).map((x) => {
              const r = resultadoDe(d, x);
              return { nome: acoes[x].nome, oculta: !!acoes[x].oculta, total: r?.total ?? null, cd: r?.cd ?? null, msg: r?.msg ?? null };
            })
          }))
        });
        estado.declaracoes = [];
        // Testes que chegarem depois disto são de rodadas passadas.
        estado.rodadaDesde = Date.now();
        const terminou = estado.rodada;
        estado.rodada += 1;
        ajustarCds(acoes, 1);
        await this.lembrarEfeitos(estado, terminou);
        break;
      }
      case 'remover':
        estado.participantes = estado.participantes.filter((p) => p !== uuid);
        estado.declaracoes = estado.declaracoes.filter((d) => d.ator !== uuid);
        break;
      case 'grupo': {
        const ids = grupos();
        let escolhido = ids[0];
        if (ids.length > 1) {
          escolhido = await foundry.applications.api.DialogV2.wait({
            window: { title: t('PerigoSelecionarGrupo'), icon: 'fa-solid fa-users' },
            position: { width: 340 },
            content: `<div class="form-group"><label>${esc(t('PerigoGrupo'))}</label><div class="form-fields"><select name="grupo">
              ${ids.map((id) => `<option value="${id}">${esc(game.folders.get(id)?.name ?? id)}</option>`).join('')}</select></div></div>`,
            buttons: [
              { action: 'ok', label: t('PerigoSelecionarGrupo'), icon: 'fa-solid fa-users', default: true, callback: (_e, b) => b.form.elements.grupo.value },
              { action: 'cancelar', label: game.i18n.localize('Cancel'), callback: () => false }
            ],
            rejectClose: false
          }).catch(() => null);
        }
        if (!escolhido) return;
        const membros = getPartyMembers(escolhido).map((a) => a.uuid);
        if (!membros.length) return ui.notifications.warn(t('PerigoGrupoVazio'));
        estado.participantes = [...new Set([...estado.participantes, ...membros])];
        break;
      }
      case 'adicionar': {
        const novos = (canvas?.tokens?.controlled ?? []).map((tk) => tk.actor?.uuid).filter(Boolean);
        if (!novos.length) return ui.notifications.warn(t('PerigoSelecione'));
        estado.participantes = [...new Set([...estado.participantes, ...novos])];
        break;
      }
      case 'zerar': {
        const confirmado = await foundry.applications.api.DialogV2.confirm({
          window: { title: t('PerigoZerar') }, content: `<p>${esc(t('PerigoZerarConfirmar'))}</p>`, rejectClose: false
        }).catch(() => false);
        if (!confirmado) return;
        estado.rodada = 1;
        estado.contador.valor = 0;
        estado.contadorFalhas.valor = 0;
        estado.declaracoes = [];
        estado.historico = [];
        estado.rodadaDesde = Date.now();
        break;
      }
      case 'limparHistorico': {
        const confirmado = await foundry.applications.api.DialogV2.confirm({
          window: { title: t('PerigoLimparHistorico') }, content: `<p>${esc(t('PerigoLimparHistoricoConfirmar'))}</p>`, rejectClose: false
        }).catch(() => false);
        if (!confirmado) return;
        estado.historico = [];
        break;
      }
      case 'editarAcao': {
        const indice = Number(i);
        const resposta = await editarAcao(acoes[indice]);
        if (!resposta) return;
        const atual = this.estado;
        if (resposta === 'apagar') {
          atual.estrutura.acoes.splice(indice, 1);
          // Declarações apontam por índice: as seguintes descem uma posição.
          for (const d of atual.declaracoes) {
            d.acoes = d.acoes.filter((x) => x !== indice).map((x) => (x > indice ? x - 1 : x));
            d.resultados = (d.resultados ?? []).filter((r) => r.acao !== indice).map((r) => (r.acao > indice ? { ...r, acao: r.acao - 1 } : r));
          }
          atual.declaracoes = atual.declaracoes.filter((d) => d.acoes.length);
        } else atual.estrutura.acoes[indice] = resposta;
        return this.salvar(atual);
      }
      case 'exibir': return exibirParaJogadores(this.ator);
      case 'novaAcao': {
        const resposta = await editarAcao(null);
        if (!resposta || resposta === 'apagar') return;
        const atual = this.estado;
        atual.estrutura.acoes.push(resposta);
        return this.salvar(atual);
      }
      case 'novoDano': estado.danos.push({ nome: '', formula: '', tipo: '' }); break;
      case 'novoEfeito': estado.efeitosRodada.push({ momento: 'fim', texto: '', formula: '', tipo: '' }); break;
      case 'apagarEfeito': estado.efeitosRodada.splice(Number(i), 1); break;
      case 'apagarDano': estado.danos.splice(Number(i), 1); break;
      case 'rolarDano': return this.rolarDano(estado.danos[Number(i)]);
      case 'importar':
        await importarPerigo(this.ator);
        return this.render();
      default: return;
    }
    await this.salvar(estado);
  }

  /** Mestre corrige o resultado de um teste da rodada atual. */
  async editarResultado(atorUuid, indice) {
    const estado = this.estado;
    const registro = estado.declaracoes.find((d) => d.ator === atorUuid);
    const acao = estado.estrutura.acoes[indice];
    if (!registro || !acao) return;
    const atual = resultadoDe(registro, indice);
    const resposta = await pedirResultado(t('PerigoResultadoTitulo', { acao: acao.nome }), atual?.total);
    if (!resposta) return;
    const { valor } = resposta;
    definirResultado(registro, indice, { total: valor, cd: atual?.cd ?? acao.cd ?? null, msg: atual?.msg ?? null });
    await this.salvar(estado);
  }

  /** Mestre corrige um resultado do histórico ("rodada-escolha-ação"). */
  async editarHistorico(chave) {
    const [h, e, a] = String(chave).split('-').map(Number);
    const estado = this.estado;
    const item = estado.historico[h]?.escolhas?.[e]?.acoes?.[a];
    if (!item) return;
    const resposta = await pedirResultado(t('PerigoResultadoTitulo', { acao: item.nome }), item.total);
    if (!resposta) return;
    const { valor } = resposta;
    item.total = valor;
    await this.salvar(estado);
  }

  /**
   * Lembrete para o Mestre na Nova rodada: os efeitos do fim da rodada que
   * terminou e do início da seguinte. Dano com fórmula vira botão de rolar.
   */
  async lembrarEfeitos(estado, terminou, { soInicio = false } = {}) {
    const tipos = tiposDeDano();
    const linha = (e) => {
      const tipo = tipos.find((tp) => tp.chave === e.tipo)?.rotulo;
      // Botão que rola como dano do sistema (com tipo), no lugar de [[/r]].
      const botao = e.formula ? ` <button type="button" class="t20g-pg-lembrete-rolar" data-pg-dano data-formula="${esc(e.formula)}" data-tipo="${esc(e.tipo ?? '')}"
        data-nome="${esc(e.texto || this.ator.name)}"><i class="fa-solid fa-dice"></i> ${esc(e.formula)}${tipo ? ` ${esc(tipo)}` : ''}</button>` : '';
      return `<li>${esc(e.texto || t('PerigoEfeitoSemTexto'))}${botao}</li>`;
    };
    // Ao ativar o perigo não há rodada terminando: só o início da rodada atual.
    const fins = soInicio ? [] : estado.efeitosRodada.filter((e) => e.momento !== 'inicio');
    const inicios = estado.efeitosRodada.filter((e) => e.momento === 'inicio');
    if (!fins.length && !inicios.length) return;
    const partes = [];
    if (fins.length) partes.push(`<p><b>${esc(t('PerigoLembreteFim', { n: terminou }))}</b></p><ul>${fins.map(linha).join('')}</ul>`);
    if (inicios.length) partes.push(`<p><b>${esc(t('PerigoLembreteInicio', { n: estado.rodada }))}</b></p><ul>${inicios.map(linha).join('')}</ul>`);
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.ator }),
      whisper: game.users.filter((u) => u.isGM).map((u) => u.id),
      flags: { [MODULE_ID]: { perigoLembrete: this.ator.uuid } },
      content: `<div class="t20g-pg-lembrete"><header><i class="fa-solid fa-hourglass-half"></i> ${esc(this.ator.name)}</header>${partes.join('')}</div>`
    });
  }

  /**
   * Rola um dano da aba Danos como dano do sistema: o cartão do T20, com o
   * tipo em cada termo ("2d6[acido]+4[acido]") e os botões de aplicar.
   */
  async rolarDano(dano) {
    return rolarDanoDoPerigo(this.ator, dano);
  }

  _onClose(opcoes) {
    abertos.delete(this.ator.id);
    super._onClose?.(opcoes);
  }
}

export function abrirMonitor(ator) {
  if (!ator || ator.type !== 'hazard') return null;
  const existente = abertos.get(ator.id);
  if (existente) return existente.render({ force: true });
  const app = new MonitorDePerigo(ator);
  abertos.set(ator.id, app);
  return app.render({ force: true });
}

/**
 * Abre o painel na tela dos jogadores escolhidos: todos os conectados vêm
 * marcados, e o Mestre desmarca quem não deve ver.
 */
async function exibirParaJogadores(perigo) {
  const jogadores = game.users.filter((u) => u.active && !u.isGM);
  if (!jogadores.length) return ui.notifications.warn(t('PerigoExibirNinguem'));
  const ids = await foundry.applications.api.DialogV2.wait({
    window: { title: t('PerigoExibir'), icon: 'fa-solid fa-display' },
    position: { width: 340 },
    content: `<p class="hint">${esc(t('PerigoExibirAjuda'))}</p>
      <div class="t20g-pg-exibir">${jogadores.map((u) => `<label><input type="checkbox" name="usuario" value="${u.id}" checked>
        <span class="t20g-pg-exibir-cor" style="background:${esc(u.color?.css ?? u.color ?? '#888')}"></span> ${esc(u.name)}</label>`).join('')}</div>`,
    buttons: [
      { action: 'exibir', label: t('PerigoExibir'), icon: 'fa-solid fa-display', default: true,
        callback: (_e, b) => [...b.form.querySelectorAll('input[name=usuario]:checked')].map((c) => c.value) },
      { action: 'cancelar', label: game.i18n.localize('Cancel'), callback: () => false }
    ],
    rejectClose: false
  }).catch(() => null);
  if (!ids?.length) return;
  game.socket.emit(SOCKET, { tipo: TIPO_EXIBIR, perigo: perigo.uuid, usuarios: ids });
  ui.notifications.info(t('PerigoExibido', { n: ids.length }));
}

// Pedido do Mestre para abrir o painel nesta tela.
Hooks.once('ready', () => {
  game.socket.on(SOCKET, (pedido) => {
    if (pedido?.tipo !== TIPO_EXIBIR || !pedido.usuarios?.includes(game.user.id)) return;
    const perigo = fromUuidSync(pedido.perigo);
    if (perigo) abrirMonitor(perigo);
  });
});

// Declaração vinda de um jogador: o Mestre conectado grava, se o jogador é dono do personagem.
Hooks.once('ready', () => {
  game.socket.on(SOCKET, async (pedido) => {
    if (pedido?.tipo !== TIPO_SOCKET || !game.user.isActiveGM) return;
    const perigo = await fromUuid(pedido.perigo).catch(() => null);
    const ator = await fromUuid(pedido.ator).catch(() => null);
    const usuario = game.users.get(pedido.userId);
    if (perigo?.type !== 'hazard' || !ator || !usuario || !ator.testUserPermission(usuario, 'OWNER')) return;
    const estado = estadoDe(perigo);
    if (!estado.participantes.includes(ator.uuid)) return;
    const indice = Number(pedido.acao);
    if (!estado.estrutura.acoes[indice] || estado.estrutura.acoes[indice].oculta) return;
    mudarDeclaracao(estado, ator.uuid, indice, pedido.modo === 'tirar' ? 'tirar' : 'acrescentar');
    await perigo.setFlag(MODULE_ID, FLAG, estado);
  });
});

// A mensagem do teste (do mesmo personagem, logo depois) leva o perigo e a ação.
Hooks.on('preCreateChatMessage', (message) => {
  if (!testePendente || Date.now() - testePendente.quando > 60000) return;
  if (ChatMessage.getSpeakerActor(message.speaker)?.id !== testePendente.atorId || !message.rolls?.length) return;
  const { acao, perigo, perigoUuid, atorUuid, indice } = testePendente;
  message.updateSource({ [`flags.${MODULE_ID}.perigoTeste`]: { acao, perigo, perigoUuid, atorUuid, indice } });
  testePendente = null;
});

/**
 * Resultado do teste no painel: o Mestre conectado grava o total na ação
 * declarada. Rerrolagem ou resultado inserido mudam as rolagens da mensagem,
 * e o painel acompanha.
 */
async function gravarResultado(message) {
  const dados = message.getFlag?.(MODULE_ID, 'perigoTeste');
  if (!game.user.isActiveGM || !dados?.perigoUuid || !dados.atorUuid || !Number.isInteger(dados.indice)) return;
  const total = message.rolls?.[0]?.total;
  if (!Number.isFinite(total)) return;
  const perigo = await fromUuid(dados.perigoUuid).catch(() => null);
  if (perigo?.type !== 'hazard') return;
  const estado = estadoDe(perigo);
  // Teste de uma rodada que já foi para o histórico: atualiza lá.
  const antigo = estado.historico.flatMap((h) => h.escolhas.flatMap((e) => e.acoes)).find((a) => a.msg === message.id);
  if (antigo) {
    antigo.total = total;
    return perigo.setFlag(MODULE_ID, FLAG, estado);
  }
  if (!estado.estrutura.acoes?.[dados.indice]) return;
  let registro = estado.declaracoes.find((d) => d.ator === dados.atorUuid);
  if (!registro || !registro.acoes.includes(dados.indice)) {
    // Mensagem de uma rodada que já passou: não mexe na rodada atual.
    if (message.timestamp < (estado.rodadaDesde ?? 0)) return;
    mudarDeclaracao(estado, dados.atorUuid, dados.indice, 'acrescentar');
    registro = estado.declaracoes.find((d) => d.ator === dados.atorUuid);
  }
  definirResultado(registro, dados.indice, { total, cd: estado.estrutura.acoes[dados.indice].cd ?? null, msg: message.id });
  await perigo.setFlag(MODULE_ID, FLAG, estado);
}

Hooks.on('createChatMessage', (message) => { gravarResultado(message).catch((err) => console.error(`${MODULE_ID} | Perigo`, err)); });
Hooks.on('updateChatMessage', (message, mudancas) => {
  if (!('rolls' in (mudancas ?? {}))) return;
  // Só a mensagem que ainda vale para a ação (outra mais nova já tomou o lugar).
  const dados = message.getFlag?.(MODULE_ID, 'perigoTeste');
  const perigo = dados?.perigoUuid ? fromUuidSync(dados.perigoUuid) : null;
  if (!perigo) return;
  const atual = estadoDe(perigo).declaracoes.find((d) => d.ator === dados.atorUuid)?.resultados?.find((r) => r.acao === dados.indice);
  if (atual?.msg && atual.msg !== message.id) return;
  gravarResultado(message).catch((err) => console.error(`${MODULE_ID} | Perigo`, err));
});

Hooks.on('renderChatMessageHTML', (message, html) => {
  const dados = message.getFlag?.(MODULE_ID, 'perigoTeste');
  if (!dados) return;
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  const conteudo = raiz?.querySelector?.('.message-content');
  if (!conteudo || conteudo.querySelector('.t20g-pg-teste-chat')) return;
  const faixa = document.createElement('div');
  faixa.className = 't20g-pg-teste-chat';
  faixa.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i>
    <span>${dados.perigo ? `<span class="t20g-pg-teste-perigo">${esc(dados.perigo)}</span>` : ''}<b>${esc(dados.acao || t('PerigoSemAcaoChat'))}</b></span>`;
  conteudo.prepend(faixa);
});

// Botões de dano do lembrete de rodada (sussurro só para o Mestre).
Hooks.on('renderChatMessageHTML', (message, html) => {
  const uuid = message.getFlag?.(MODULE_ID, 'perigoLembrete');
  if (!uuid) return;
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  raiz?.querySelectorAll?.('[data-pg-dano]').forEach((botao) => botao.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (!game.user.isGM) return;
    const { formula, tipo, nome } = botao.dataset;
    rolarDanoDoPerigo(fromUuidSync(uuid), { formula, tipo, nome }).catch((err) => console.error(`${MODULE_ID} | Perigo`, err));
  }));
});

/* Aba de Combate: com um perigo ativo, todos têm o botão para abrir o painel. */
Hooks.on('renderCombatTracker', (app, html) => {
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  if (!raiz) return;
  // A aba só redesenha partes: o botão antigo fica para trás se não for tirado aqui.
  raiz.querySelectorAll('.t20g-perigo-ativo').forEach((el) => el.remove());
  if (!ativo()) return;
  const uuid = perigoAtivoUuid();
  const perigo = uuid ? fromUuidSync(uuid) : null;
  if (!perigo) return;
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 't20g-perigo-ativo';
  botao.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> <span>${esc(t('PerigoAbrirAtivo', { nome: perigo.name }))}</span>`;
  botao.addEventListener('click', (ev) => {
    ev.preventDefault();
    abrirMonitor(perigo);
  });
  const ancora = raiz.querySelector('.combat-tracker-header') ?? raiz.querySelector('header');
  if (ancora) ancora.after(botao);
  else raiz.prepend(botao);
});

/* ─── Botões ─────────────────────────────────────────────────────────────── */

/* Dentro da ficha de Perigo Complexo: abrir o monitor e importar o texto. */
function barraNaFicha(app, html) {
  const ator = app?.actor ?? app?.document;
  if (!ativo() || !game.user.isGM || ator?.type !== 'hazard') return;
  const raiz = html instanceof HTMLElement ? html : (html?.[0] ?? app?.element);
  const corpo = raiz?.querySelector?.('.sheet-body');
  if (!corpo || corpo.querySelector('.t20g-perigo-barra')) return;
  const barra = document.createElement('div');
  barra.className = 't20g-perigo-barra';
  barra.innerHTML = `<button type="button" data-acao="monitor"><i class="fa-solid fa-list-check"></i> ${esc(t('PerigoAbrirMonitor'))}</button>
    <button type="button" data-acao="importar"><i class="fa-solid fa-paste"></i> ${esc(t('PerigoImportar'))}</button>`;
  barra.addEventListener('click', (ev) => {
    const botao = ev.target.closest('button[data-acao]');
    if (!botao) return;
    ev.preventDefault();
    if (botao.dataset.acao === 'monitor') abrirMonitor(ator);
    else importarPerigo(ator);
  });
  corpo.prepend(barra);
}
Hooks.on('renderActorSheet', barraNaFicha);
Hooks.on('renderActorSheetV2', barraNaFicha);

/** Redesenha a aba de Combate (e a janela destacada dela, se aberta). */
function redesenharAbaDeCombate() {
  ui.combat?.render();
  ui.combat?.popout?.render?.();
}

// Perigo ativo apagado: sai da aba de Combate. O Mestre limpa a configuração.
Hooks.on('deleteActor', (ator) => {
  if (ator.uuid !== perigoAtivoUuid()) return;
  abertos.get(ator.id)?.close();
  if (game.user.isActiveGM) game.settings.set(MODULE_ID, SETTING_ATIVO, '');
  else redesenharAbaDeCombate();
});

// Nome do perigo ativo mudou: o botão da aba acompanha.
Hooks.on('updateActor', (ator, mudancas) => {
  if (ator.uuid === perigoAtivoUuid() && 'name' in mudancas) redesenharAbaDeCombate();
});

// O monitor aberto acompanha mudanças feitas por outra janela.
Hooks.on('updateActor', (ator) => {
  if (ator.type === 'hazard') abertos.get(ator.id)?.render();
});

Hooks.once('init', () => {
  // Perigo ativo para os jogadores (uuid da ficha), trocado no próprio painel.
  game.settings.register(MODULE_ID, SETTING_ATIVO, {
    scope: 'world',
    config: false,
    type: String,
    default: '',
    onChange: () => {
      redesenharAbaDeCombate();
      for (const app of abertos.values()) app.render();
    }
  });
  game.settings.register(MODULE_ID, SETTING, {
    name: 'T20HaydGMTools.SettingPerigosName',
    hint: 'T20HaydGMTools.SettingPerigosHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true
  });
});
