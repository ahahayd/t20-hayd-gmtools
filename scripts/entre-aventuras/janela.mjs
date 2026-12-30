/**
 * A janela do tempo entre aventuras. O jogador vê a própria ação; o Mestre vê
 * a mesa inteira e pode entrar na de qualquer um.
 */
import { deslizar } from '../parceiros/deslizar.mjs';
import { registrarErro } from '../parceiros/registro.mjs';
import { efeitosMarcados } from './aplicar.mjs';
import { beneficiosAtuais } from './acoes-treino.mjs';
import { espacos } from './cartao.mjs';
import { mostrarAosJogadores } from './chamar.mjs';
import { camposDe, contexto, contextoDe, nivelDe } from './contexto.mjs';
import { ICONES, criadaNova, criadas, faltaNaCriada, partesDaCriada } from './criadas.mjs';
import { abrirDiario, temDiario } from './diario.mjs';
import {
  CAMINHO, GERAIS, acaoLigada, chaveDaLiga, substitutaDe, usaOriginal, versaoEmUso, ajustesDe, apagarCriada, deCampanha, ehEspacoExtra, ehExtra, espacoDoExtra, extrasDe, historicoDe, memoriaDe, participantes, periodo, regrasGerais, restaurarRegras, salvarRegra, slotDe, slotsDe
} from './estado.mjs';
import { htmlDaTabela, htmlDoCampo, valorDoCampo } from './formulario.mjs';
import * as jogo from './jogo.mjs';
import { abrirPeriodo, editarParticipantes, emAberto, encerrarPeriodo, gruposPossiveis } from './mestre.mjs';
import { mercados } from './mercados.mjs';
import { CATEGORIAS, acaoPorId, todasAsAcoes } from './registro-acoes.mjs';
import { dominiosDe } from './estruturas.mjs';
import { DURACOES, PADROES, dinheiro, totalEmTS } from './regras.mjs';
import { esc, plural, rotuloAtributo, sinal } from './texto.mjs';

const ID = 't20g-entre-aventuras';
const TONS = { bom: ['fa-check', 'Concluída'], ruim: ['fa-triangle-exclamation', 'Concluída'], neutro: ['fa-check', 'Concluída'] };
const icone = (i) => `<i class="${esc(i)}" aria-hidden="true"></i>`;
const botao = (acao, rotulo, { i = '', cls = '', dados = {}, travado = false, dica = '' } = {}) => `<button type="button" class="t20g-btn ${cls}" data-acao="${acao}" ${Object.entries(dados).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')} ${travado ? 'disabled' : ''} ${dica ? `data-tooltip="${esc(dica)}"` : ''}>${i ? `<i class="fa-solid ${i}" aria-hidden="true"></i> ` : ''}${esc(rotulo)}</button>`;

const USO = 'Segure Shift para usar poderes no teste';
const HOMEBREW = '<span class="t20g-ea-homebrew" data-tooltip="Regra da casa, fora dos livros oficiais"><i class="fa-solid fa-flask" aria-hidden="true"></i>Homebrew</span>';
const selo = (def) => (def.homebrew ? HOMEBREW : '');

/** Personagens do período que este usuário controla: o do perfil dele primeiro. */
const meus = () => participantes().filter((a) => a.isOwner).sort((a, b) => (b === game.user.character) - (a === game.user.character));
const donoOnline = (ator) => game.users.some((u) => u.active && !u.isGM && ator.testUserPermission(u, 'OWNER'));

/** O céu do topo: a lua atravessa o mês conforme as ações terminam. */
const CEU = '<span class="t20g-ea-paisagem" aria-hidden="true"></span>';

class EntreAventurasApp extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: ID, classes: ['t20g-ui', 't20g-parceiros', 't20g-entreav'],
    window: { icon: 'fa-solid fa-campground', title: 'Entre aventuras', resizable: true },
    position: { width: 980, height: 760 }
  };

  constructor() {
    super();
    this.pills = new Map();
    this.aba = game.user.isGM ? 'mesa' : 'minha';
    this.aberto = null; // { uuid, slot }: a ação aberta
    this.expandidas = new Set();
    this.escolhas = new Set(); // opções marcadas numa decisão
    this.ganhos = { de: '', lista: {} }; // o que o Mestre está escolhendo para cada recompensa ou castigo
    this.novo = { nome: '', duracao: 'mes', acoes: 1, fora: new Set(), grupo: null, mostrar: true, mercado: null };
    this.criando = null; // a ação que o Mestre está criando ou mudando
    this.gravando = null; // o último campo, a caminho da ficha
    // Com o botão do mouse apertado, espera: trocar o HTML no meio do clique faria o clique se perder.
    this.redesenhar = foundry.utils.debounce(() => { if (!this.rendered) return; if (this.apertado) this.redesenhar(); else this.render(); }, 60);
  }

  /* ─── Quem e o quê ─────────────────────────────────────────────────────── */

  get foco() {
    const lista = game.user.isGM ? participantes() : meus();
    const ator = lista.find((a) => a.uuid === this.aberto?.uuid) ?? (game.user.isGM ? null : lista[0]);
    if (!ator) return null;
    const slots = slotsDe();
    const slot = [...slots, ...extrasDe(ator)].includes(this.aberto?.slot) ? this.aberto.slot : slots.find((s) => slotDe(ator, s)?.estado !== 'concluida') ?? slots[0];
    return { ator, slot };
  }

  async _renderHTML() {
    const p = periodo();
    const abas = game.user.isGM
      ? [['mesa', p ? 'A mesa' : 'Abrir'], ['regras', 'Regras da mesa'], ['historico', 'Histórico']]
      : [['minha', 'Minha ação'], ...(p && regrasGerais().verOutros ? [['grupo', 'O grupo']] : []), ['historico', 'Histórico']];
    if (!abas.some(([a]) => a === this.aba)) this.aba = abas[0][0];
    const corpo = {
      mesa: () => (!p ? this.htmlAbrir() : this.foco ? this.htmlDaFicha() : this.htmlDaMesa()),
      minha: () => (!p ? this.htmlFechado() : this.foco ? this.htmlDaFicha() : this.htmlDeFora()),
      grupo: () => this.htmlDaMesa(), regras: () => this.htmlDasRegras(), historico: () => this.htmlDoHistorico()
    }[this.aba]();
    return `${this.htmlDoTopo(p)}
      <nav class="t20g-ea-nav"><div class="t20g-parc-seletor" data-pill="aba" role="tablist">${abas.map(([v, r]) => `<button type="button" role="tab" aria-selected="${v === this.aba}" class="${v === this.aba ? 'ativo' : ''}" data-acao="aba" data-valor="${v}">${esc(r)}</button>`).join('')}</div>
        <span class="t20g-ea-nav-acoes">${temDiario() ? botao('diario', 'Diário', { i: 'fa-book-open', cls: 't20g-btn--fantasma t20g-btn--pequeno' }) : ''}
        ${p && game.user.isGM ? botao('mostrar', 'Mostrar aos jogadores', { i: 'fa-display', cls: 't20g-btn--fantasma t20g-btn--pequeno', dica: 'Abre esta janela na tela de quem está conectado' }) + botao('encerrar', 'Encerrar', { i: 'fa-flag-checkered', cls: 't20g-btn--pequeno' }) : ''}</span></nav>
      <div class="t20g-ea-corpo t20g-rola" data-aba="${this.aba}">${corpo}</div>`;
  }

  htmlDoTopo(p) {
    // Sempre a mesma conta, seja qual for a aba ou a ficha aberta: a lua só anda quando uma ação anda.
    const lista = p ? espacos().filter((e) => game.user.isGM || e.ator.isOwner) : [];
    const prontas = lista.filter((e) => e.ctx?.estado === 'concluida').length;
    const parte = (e) => { const c = e.ctx; if (!c) return 0; if (c.estado === 'concluida') return 1; const n = jogo.testesDe(c).length; return n ? c.res.length / (n + 1) : 0; };
    this.progresso = lista.length ? lista.reduce((s, e) => s + parte(e), 0) / lista.length : 0;
    const linha = p ? `${DURACOES[p.duracao]?.nome ?? ''}${lista.length > 1 ? `, ${prontas} de ${lista.length} ações concluídas` : ''}` : 'Nenhum período aberto agora';
    return `<header class="t20g-ea-ceu">${CEU}<span class="t20g-ea-lua" style="--lua: ${this.progresso}" aria-hidden="true"></span><span class="t20g-ea-acampamento" aria-hidden="true"></span><div><h2>${esc(p?.nome ?? 'Entre aventuras')}</h2><p>${esc(linha)}</p></div></header>`;
  }

  /* ─── Sem período ──────────────────────────────────────────────────────── */

  htmlFechado() {
    return `<div class="t20g-vazio"><i class="fa-solid fa-campground"></i><p class="t20g-vazio__titulo">O grupo está em aventura</p>
      <p class="t20g-vazio__texto">Quando o Mestre abrir um tempo entre aventuras, você escolhe aqui o que o seu personagem faz.</p></div>`;
  }

  htmlDeFora() {
    return '<div class="t20g-vazio"><i class="fa-solid fa-user-slash"></i><p class="t20g-vazio__titulo">Você não tem personagem neste período</p><p class="t20g-vazio__texto">Peça ao Mestre para incluir a sua ficha.</p></div>';
  }

  htmlAbrir() {
    const grupos = gruposPossiveis();
    if (!grupos.length) return '<div class="t20g-vazio"><i class="fa-solid fa-users-slash"></i><p class="t20g-vazio__titulo">Nenhum personagem encontrado</p><p class="t20g-vazio__texto">Crie um grupo na Ficha do Grupo ou dê a posse das fichas aos jogadores.</p></div>';
    const g = grupos.find((x) => x.id === this.novo.grupo) ?? grupos[0];
    const n = g.membros.filter((a) => !this.novo.fora.has(a.uuid)).length;
    const praca = regrasGerais().mercado ? mercados() : [];
    return `<section class="t20g-ea-abrir" data-form="novo">
      <div class="t20g-ea-campos">
        ${htmlDoCampo({ id: 'nome', tipo: 'texto', rotulo: 'Nome', exemplo: 'Inverno em Valkaria' }, this.novo.nome)}
        ${htmlDoCampo({ id: 'duracao', tipo: 'select', rotulo: 'Cada ação dura', opcoes: Object.entries(DURACOES).map(([valor, d]) => ({ valor, rotulo: d.curto })) }, this.novo.duracao)}
        ${htmlDoCampo({ id: 'acoes', tipo: 'select', rotulo: 'Ações por personagem', opcoes: [1, 2, 3, 4].map((v) => ({ valor: String(v), rotulo: String(v) })) }, String(this.novo.acoes))}
        ${praca.length ? htmlDoCampo({ id: 'mercado', tipo: 'select', rotulo: 'Cidade', dica: 'O dinheiro que ganharem sai do caixa deste mercado.', opcoes: [...praca.map((a) => ({ valor: a.uuid, rotulo: a.name })), { valor: '', rotulo: 'Outro lugar' }] }, this.novo.mercado ?? praca[0].uuid) : ''}
        ${grupos.length > 1 ? htmlDoCampo({ id: 'grupo', tipo: 'select', rotulo: 'Grupo', opcoes: grupos.map((x) => ({ valor: x.id, rotulo: x.nome })) }, g.id) : ''}
      </div>
      <div class="t20g-ea-gente">${this.htmlDaGente(g.membros, (a) => !this.novo.fora.has(a.uuid), 'por-novo')}</div>
      ${htmlDoCampo({ id: 'mostrar', tipo: 'caixa', rotulo: 'Abrir esta janela na tela dos jogadores' }, this.novo.mostrar)}
      <footer>${botao('abrir', `Abrir para ${plural(n, 'personagem', 'personagens')}`, { i: 'fa-campground', cls: 't20g-btn--primario', travado: !n })}<p class="t20g-apoio">Um aviso vai para o chat. Abalos, ferimentos e maldições do período passado acabam agora.</p></footer>
    </section>`;
  }

  htmlDaGente(membros, dentro, acao) {
    return membros.map((a) => `<button type="button" class="t20g-ea-pessoa ${dentro(a) ? 'dentro' : ''}" aria-pressed="${dentro(a)}" data-acao="${acao}" data-uuid="${esc(a.uuid)}"><img src="${esc(a.img)}" alt=""><span>${esc(a.name)}</span><i class="fa-solid ${dentro(a) ? 'fa-check' : 'fa-plus'}" aria-hidden="true"></i></button>`).join('');
  }

  /* ─── A mesa ───────────────────────────────────────────────────────────── */

  htmlDaMesa() {
    const gm = game.user.isGM;
    const lista = participantes();
    const faltam = gm ? [...new Map(gruposPossiveis().flatMap((g) => g.membros).map((a) => [a.uuid, a])).values()].filter((a) => !lista.includes(a)) : [];
    return `<div class="t20g-ea-mesa">${lista.map((ator) => this.htmlDoMembro(ator, gm)).join('')}</div>
      ${faltam.length ? `<details class="t20g-ea-mais" data-lembra="faltam" ${this.expandidas.has('faltam') ? 'open' : ''}><summary>Incluir mais alguém</summary><div class="t20g-ea-gente">${this.htmlDaGente(faltam, () => false, 'incluir')}</div></details>` : ''}`;
  }

  situacao(ctx) {
    if (!ctx) return ['', 'fa-ellipsis', 'Escolhendo'];
    if (ctx.estado === 'rascunho') return ['', 'fa-pen', 'Escolhendo'];
    if (ctx.estado === 'concluida') { const [i, r] = TONS[ctx.fim?.tom] ?? TONS.neutro; return [{ bom: 't20g-chip--sucesso', ruim: 't20g-chip--perigo' }[ctx.fim?.tom] ?? '', i, r]; }
    const decisao = ctx.estado === 'decidir' ? ctx.def.decisao?.(ctx) : null;
    if (decisao && !decisao.mestre) return ['t20g-chip--accent', 'fa-hand-pointer', 'Falta decidir'];
    if (jogo.pendenciaDe(ctx) || decisao || (ctx.def.esperaMestre && !jogo.faltamTestes(ctx))) return ['t20g-chip--aviso', 'fa-hand', 'Espera o Mestre'];
    if (ctx.def.aberta?.(ctx)) return ['t20g-chip--accent', 'fa-hammer', 'Em andamento'];
    return ['t20g-chip--accent', 'fa-dice-d20', ctx.def.externo?.(ctx) ? 'Pronta' : ctx.res.length ? 'Rolando' : 'Pronta para rolar'];
  }

  htmlDoMembro(ator, gm) {
    return `<article class="t20g-ea-membro" data-ator="${esc(ator.uuid)}">
      <header><img src="${esc(ator.img)}" alt=""><div><strong>${esc(ator.name)}</strong><small>${nivelDe(ator)}º nível${gm ? `, ${dinheiro(Math.floor(totalEmTS(ator.system.dinheiro)))}` : ''}</small></div>
        ${gm ? `<span class="t20g-ea-ligado ${donoOnline(ator) ? 'sim' : ''}" data-tooltip="${donoOnline(ator) ? 'Jogador conectado' : 'Jogador fora: você pode escolher por ele'}"></span>
          ${botao('excluir', '', { i: 'fa-user-minus', cls: 't20g-btn--icone t20g-btn--fantasma', dica: 'Tirar do período' })}` : ''}</header>
      ${[...slotsDe(), ...extrasDe(ator)].map((slot) => this.htmlDaEscolha(ator, slot, gm)).join('')}
    </article>`;
  }

  htmlDaEscolha(ator, slot, gm) {
    const ctx = contexto(ator, slot);
    const [tom, i, rotulo] = this.situacao(ctx);
    const meuJogo = gm || ator.isOwner;
    const testes = ctx ? jogo.testesDe(ctx) : [];
    const pontos = testes.length > 1 || ctx?.res.length ? `<span class="t20g-ea-pontos">${testes.map((_, n) => `<i class="${ctx.res[n] ? (ctx.res[n].ok ? 'ok' : 'falha') : ''}"></i>`).join('')}</span>` : '';
    const texto = ctx?.fim ? ctx.fim.titulo : ctx ? ctx.def.escolha?.(ctx) ?? ctx.def.resumo : 'Ainda não escolheu';
    const doMestre = gm && ctx && ['rascunho', 'confirmada'].includes(ctx.estado) ? (ctx.def.campos?.(ctx) ?? []).filter((c) => c.mestre && !ctx.op[c.id] && c.tipo === 'select') : [];
    return `<div class="t20g-ea-escolha" data-slot="${slot}">
      <button type="button" class="t20g-ea-linha" data-acao="entrar" ${meuJogo ? '' : 'disabled'}>
        ${icone(ctx?.def.icone ?? 'fa-regular fa-circle-question')}<span><b>${esc(ctx?.def.nome ?? 'Sem ação')}</b><small>${esc(texto)}</small></span>
        ${pontos}<span class="t20g-chip ${tom}"><i class="fa-solid ${i}"></i>${esc(rotulo)}</span></button>
      ${doMestre.length || (gm && ctx) ? `<div class="t20g-ea-mestre">${doMestre.map((c) => htmlDoCampo(c, ctx.op[c.id])).join('')}${this.botoes(ctx, true)}</div>` : ''}
    </div>`;
  }

  /* ─── Uma ficha ────────────────────────────────────────────────────────── */

  htmlDaFicha() {
    const { ator, slot } = this.foco;
    const lista = game.user.isGM ? [] : meus();
    const slots = slotsDe();
    const ganhos = beneficiosAtuais(ator);
    const penas = efeitosMarcados(ator, 'aventura');
    const custo = regrasGerais().custoDeVida;
    const ctx = contexto(ator, slot);
    return `<div class="t20g-ea-ficha" data-ator="${esc(ator.uuid)}" data-slot="${slot}">
      <aside>
        ${game.user.isGM ? botao('voltar', 'Ver a mesa', { i: 'fa-arrow-left', cls: 't20g-btn--fantasma t20g-btn--pequeno' }) : ''}
        <img src="${esc(ator.img)}" alt=""><div class="t20g-ea-quem"><strong>${esc(ator.name)}</strong><small>${nivelDe(ator)}º nível</small><small>${dinheiro(Math.floor(totalEmTS(ator.system.dinheiro) * 10) / 10)}</small></div>
        ${lista.length > 1 ? `<div class="t20g-ea-troca">${lista.map((a) => `<button type="button" class="${a === ator ? 'ativo' : ''}" data-acao="ator" data-uuid="${esc(a.uuid)}" data-tooltip="${esc(a.name)}" aria-label="${esc(a.name)}"><img src="${esc(a.img)}" alt=""></button>`).join('')}</div>` : ''}
        ${slots.length > 1 ? `<div class="t20g-ea-slots">${slots.map((s, n) => { const c = contexto(ator, s); return `<button type="button" class="${s === slot ? 'ativo' : ''}" data-acao="slot" data-valor="${s}">${icone(c?.def.icone ?? 'fa-regular fa-circle')}<span>${n + 1}ª ação</span></button>`; }).join('')}</div>` : ''}
        ${ganhos.length ? `<div class="t20g-ea-marcas"><span class="t20g-ea-rotulo">Até o próximo nível</span>${ganhos.map((g) => `<p>${esc(g.doc.name.replace(/^Treinamento: /, ''))}</p>`).join('')}</div>` : ''}
        ${penas.length ? `<div class="t20g-ea-marcas ruins"><span class="t20g-ea-rotulo">Na próxima aventura</span>${penas.map((e) => `<p>${esc(e.name)}</p>`).join('')}</div>` : ''}
        ${custo ? `<div class="t20g-ea-vida" data-form="vida"><span class="t20g-ea-rotulo">Custo de vida</span><select class="t20g-campo" data-campo="padrao" aria-label="Custo de vida">${Object.entries(PADROES).map(([k, v]) => `<option value="${k}" ${k === (memoriaDe(ator, 'padrao') ?? 'medio') ? 'selected' : ''}>${esc(v.nome)}: ${dinheiro(v.custo)} por mês</option>`).join('')}</select></div>` : ''}
      </aside>
      <main>${this.htmlDoLembrete(ator, ctx)}${ctx ? this.htmlDaAcao(ctx) : this.htmlDoCatalogo(ator, slot)}${ehEspacoExtra(slot) ? '' : this.htmlDosExtras(ator)}</main>
    </div>`;
  }

  /** O turno de domínio acontece mesmo que o regente gaste a ação em outra coisa. */
  htmlDoLembrete(ator, ctx) {
    return dominiosDe(ator).map((d) => `<p class="t20g-ea-lembrete">${icone('fa-solid fa-chess-rook')}<span><b>${esc(d.name)} tem um turno de domínio.</b> Não esqueça dos eventos e dos impostos: eles não gastam a sua ação.</span>${d.isOwner && ctx?.def.id !== 'dominio' ? botao('dominio', 'Abrir domínio', { cls: 't20g-btn--fantasma t20g-btn--pequeno', dados: { uuid: d.uuid } }) : ''}</p>`).join('');
  }

  /** Tudo que a mesa usa e a ficha pode fazer. O que depende de um poder ou item que ela não tem nem aparece. */
  opcoesDe(ator, slot = 'a0') {
    return todasAsAcoes().filter((d) => !d.oculta && acaoLigada(d)).map((def) => ({ def, extra: ehExtra(def), motivo: def.exige?.(contextoDe(ator, def, {}, slot)) ?? null })).filter((l) => !l.motivo || l.def.trocavel);
  }

  htmlDaOpcao({ def, motivo, extra }) {
    const trava = motivo && !game.user.isGM && !def.trocavel;
    return `<button type="button" class="t20g-ea-opcao" data-acao="${extra ? 'extra' : 'escolher'}" data-id="${esc(def.id)}" ${trava ? 'disabled' : ''}>
        ${icone(def.icone)}<span><b>${esc(def.nome)}</b>${selo(def)}<small>${esc(def.resumo)}</small>${motivo ? `<em>${icone('fa-solid fa-lock')} ${esc(motivo)}${def.trocavel ? ', ou um poder que troque a perícia' : ''}</em>` : ''}</span></button>`;
  }

  /** O que dá para fazer além da ação, uma vez por período. */
  htmlDosExtras(ator) {
    const feitos = extrasDe(ator);
    const lista = this.opcoesDe(ator).filter((l) => l.extra && !l.motivo && !feitos.includes(espacoDoExtra(l.def.id)));
    if (!lista.length && !feitos.length) return '';
    const comecados = feitos.map((slot) => { const ctx = contexto(ator, slot); if (!ctx) return ''; const [tom, i, rotulo] = this.situacao(ctx);
      return `<button type="button" class="t20g-ea-opcao" data-acao="slot" data-valor="${esc(slot)}">${icone(ctx.def.icone)}<span><b>${esc(ctx.def.nome)}</b>${selo(ctx.def)}<small>${esc(ctx.fim?.titulo ?? ctx.def.resumo)}</small><span class="t20g-chip ${tom}"><i class="fa-solid ${i}" aria-hidden="true"></i>${esc(rotulo)}</span></span></button>`; });
    return `<section class="t20g-ea-categoria t20g-ea-extras"><h4>Além da ação, uma vez no período</h4><div>${comecados.join('')}${lista.map((l) => this.htmlDaOpcao(l)).join('')}</div></section>`;
  }

  htmlDoCatalogo(ator, slot) {
    const lista = this.opcoesDe(ator, slot);
    const cartao = (l) => this.htmlDaOpcao(l);
    const pode = lista.filter((l) => !l.motivo && !l.extra);
    const naoPode = lista.filter((l) => l.motivo);
    return `<h3 class="t20g-ea-pergunta">O que ${esc(ator.name)} vai fazer?</h3>
      <div class="t20g-ea-catalogo">${Object.entries(CATEGORIAS).map(([k, c]) => { const l = pode.filter((x) => x.def.categoria === k); return l.length ? `<section class="t20g-ea-categoria" style="--n: ${Math.min(3, l.length)}"><h4>${esc(c.nome)}</h4><div>${l.map(cartao).join('')}</div></section>` : ''; }).join('')}</div>
      ${naoPode.length ? `<details class="t20g-ea-mais" data-lembra="presas" ${this.expandidas.has('presas') ? 'open' : ''}><summary>Pedem um treinamento que a ficha não tem (${naoPode.length})</summary><section class="t20g-ea-categoria"><div>${naoPode.map(cartao).join('')}</div></section></details>` : ''}`;
  }

  htmlDaAcao(ctx) {
    const { def, estado, fim } = ctx;
    const campos = [...camposDe(ctx).filter((c) => c.tipo !== 'fixo' && !(fim && c.tipo === 'aviso')), ...jogo.camposDeTroca(ctx).filter((c) => !fim || c.valor !== c.id.slice(7))];
    const extra = ehEspacoExtra(ctx.slot);
    const testes = jogo.testesDe(ctx);
    const conta = estado === 'concluida' ? [] : def.conta?.(ctx) ?? [];
    const pend = jogo.pendenciaDe(ctx) ?? (def.esperaMestre && !game.user.isGM && estado === 'confirmada' && !jogo.faltamTestes(ctx) ? 'Agora é com o Mestre: ele diz como isso termina.' : null);
    // Só a conferência do que falta é mostrada antes; as opções já resolvidas não ocupam a tela no fim.
    const formulario = campos.length ? `<div class="t20g-ea-campos" data-form="acao">${campos.map((c) => htmlDoCampo(c, c.valor ?? ctx.op[c.id], { travado: !jogo.podeMudar(ctx, c) || (c.mestre && !game.user.isGM) })).join('')}
        ${game.user.isGM && testes.length && estado !== 'concluida' ? htmlDoCampo({ id: 'bonusMestre', tipo: 'numero', rotulo: 'Bônus do Mestre', dica: 'Soma em todos os testes que faltam.' }, ctx.op.bonusMestre ?? 0) : ''}</div>` : '';
    return `${extra ? botao('slot', 'Voltar para a ação', { i: 'fa-arrow-left', cls: 't20g-btn--fantasma t20g-btn--pequeno t20g-ea-volta', dados: { valor: slotsDe()[0] } }) : ''}<header class="t20g-ea-titulo">${icone(def.icone)}<div><h3>${esc(def.nome)}${selo(def)}</h3><p>${esc(def.resumo)}${extra ? ' Não gasta a ação.' : ''}</p></div>
        ${estado === 'rascunho' ? botao('limpar', extra ? 'Desistir' : 'Trocar', { i: extra ? 'fa-xmark' : 'fa-rotate-left', cls: 't20g-btn--fantasma t20g-btn--pequeno' }) : ''}</header>
      <details class="t20g-ea-mais t20g-ea-regra" data-lembra="regra" ${this.expandidas.has('regra') ? 'open' : ''}><summary>Como funciona</summary><p>${esc(def.regra ?? '')}</p>${def.fonte ? `<small>${esc(def.fonte)}</small>` : ''}${def.ler ? botao('ler', 'Ler a regra completa', { i: 'fa-book-open', cls: 't20g-btn--pequeno' }) : ''}</details>
      ${fim ? `<section class="t20g-ea-resultado ${fim.tom}"><strong>${esc(fim.titulo)}</strong>${fim.linhas.map((l, i) => this.htmlDoGanho(ctx, l, i)).join('')}</section>` : ''}
      ${testes.length ? this.htmlDaTrilha(ctx, testes) : ''}
      ${estado === 'decidir' ? this.htmlDaDecisao(ctx) : ''}
      ${fim && formulario ? `<details class="t20g-ea-mais" data-lembra="escolhas" ${this.expandidas.has('escolhas') ? 'open' : ''}><summary>O que foi escolhido</summary>${formulario}</details>` : formulario}
      ${pend ? `<p class="t20g-ea-aviso">${icone('fa-solid fa-hourglass-half')} ${esc(pend)}</p>` : ''}
      <footer class="t20g-ea-pe">${conta.length ? `<dl class="t20g-ea-conta">${conta.map((c) => `<div><dt>${esc(c.rotulo)}</dt><dd>${esc(c.valor)}</dd></div>`).join('')}</dl>` : ''}${(def.atalhos?.(ctx) ?? []).filter(() => estado !== 'concluida').map((a) => botao('atalho', a.rotulo, { i: a.icone.replace('fa-solid ', ''), cls: a.confirma ? 't20g-btn--primario' : '', dados: { id: a.id } })).join('')}${this.botoes(ctx)}</footer>`;
  }

  htmlDaTrilha(ctx, testes) {
    const nome = (t) => (t.tipo === 'atributo' ? rotuloAtributo(t.chave) : t.chave ? ctx.pericia(t.chave) : '');
    const valor = (t) => { const v = t.tipo === 'atributo' ? ctx.ator.system.atributos?.[t.chave]?.value : ctx.ator.system.pericias?.[t.chave]?.value; return Number(v) || 0; };
    const somaDe = (t) => valor(t) + (t.bonus ?? []).reduce((s, b) => s + (b?.valor ?? 0), 0);
    const proximo = ctx.estado === 'confirmada' && !jogo.pendenciaDe(ctx) && jogo.faltamTestes(ctx) ? ctx.res.length : -1;
    return `<ol class="t20g-ea-trilha ${testes.length > 6 ? 'longa' : ''}">${testes.map((t, i) => {
      const r = ctx.res[i];
      const partes = r ? [`d20: ${r.d ?? '?'}`, ...r.bonus.map((b) => `${b.rotulo} ${sinal(b.valor)}`), r.contra ? `${r.contra}: ${r.cd}` : r.cd !== null ? `CD ${r.cd}` : ''] : [`${nome(t)} ${sinal(valor(t))}`, ...(t.bonus ?? []).map((b) => `${b.rotulo} ${sinal(b.valor)}`)];
      const corrige = r && game.user.isGM && ctx.estado === 'confirmada';
      const alvo = t.oposto ? t.oposto.rotulo : t.cd !== null && t.cd !== undefined ? `CD ${t.cd}` : '';
      return `<li class="${r ? (r.ok ? 'ok' : 'falha') : ''} ${i === proximo ? 'agora' : ''}" data-tooltip="${esc(partes.filter(Boolean).join(', '))}">
        <small>Dia ${t.dia}</small><span class="t20g-ea-no">${r ? (corrige ? `<button type="button" data-acao="corrigir" data-valor="${i}" aria-label="Corrigir o resultado">${r.total}</button>` : r.total) : t.chave ? sinal(somaDe(t)) : '?'}</span>
        <b>${esc(t.rotulo)}</b><em>${esc(r?.nota ?? (t.dica || alvo))}</em>${r && ctx.def.mestreDecide && game.user.isGM ? botao('virar', r.ok ? 'Virar falha' : 'Virar sucesso', { i: 'fa-right-left', cls: 't20g-btn--fantasma t20g-btn--pequeno t20g-ea-virar', dados: { valor: i } }) : ''}</li>`;
    }).join('')}</ol>`;
  }

  /** O que o Mestre está escolhendo nesta ação. Muda de ficha ou de ação, começa do zero. */
  editor(ctx) {
    const de = `${ctx.ator.uuid}|${ctx.slot}|${ctx.estado}`;
    if (this.ganhos.de !== de) this.ganhos = { de, lista: {} };
    return this.ganhos.lista;
  }

  htmlDoEditor(ctx, lado, i, atual = null) {
    const e = this.editor(ctx)[i] ?? { qual: 'rolar' };
    return `<div class="t20g-ea-campos t20g-ea-editor" data-form="ganho" data-id="${i}" data-lado="${lado}" data-solta="ganho">${ctx.def.camposDoGanho(ctx, lado, e, atual).map((c) => htmlDoCampo(c, e[c.id] ?? '')).join('')}</div>`;
  }

  /** Uma linha do resultado. Nas que vieram da tabela, o Mestre pode trocar o que o personagem obteve. */
  htmlDoGanho(ctx, linha, i) {
    const g = game.user.isGM && ctx.def.mestreDecide ? ctx.dados.ganhos?.[i] : null;
    if (!g) return `<p>${esc(linha)}</p>`;
    if (!this.editor(ctx)[i]) return `<div class="t20g-ea-ganho"><p>${esc(linha)}</p>${botao('trocar-ganho', 'Trocar', { i: 'fa-pen', cls: 't20g-btn--fantasma t20g-btn--pequeno', dados: { valor: i }, dica: 'Escolher o que o personagem obteve' })}</div>`;
    return `<div class="t20g-ea-ganho aberto"><p>${esc(linha)}</p>${this.htmlDoEditor(ctx, g.lado, i, g)}<footer>${botao('largar-ganho', 'Cancelar', { cls: 't20g-btn--fantasma t20g-btn--pequeno', dados: { valor: i } })}${botao('dar-ganho', 'Aplicar', { i: 'fa-check', cls: 't20g-btn--primario t20g-btn--pequeno', dados: { valor: i }, dica: 'Tira da ficha o que veio antes e põe isto no lugar' })}</footer></div>`;
  }

  htmlDaDecisao(ctx) {
    const d = ctx.def.decisao(ctx);
    if (d.mestre && !game.user.isGM) return '<p class="t20g-ea-aviso"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i> O Mestre está escolhendo o que acontece.</p>';
    if (d.ganhos) return `<section class="t20g-ea-decisao"><strong>${esc(d.titulo)}</strong>${Array.from({ length: d.quantas }, (_, i) => this.htmlDoEditor(ctx, d.lado, i)).join('')}${botao('dar-ganhos', 'Aplicar', { i: 'fa-check', cls: 't20g-btn--primario' })}</section>`;
    return `<section class="t20g-ea-decisao"><strong>${esc(d.titulo)}${d.quantas > 1 ? `: ${d.quantas}` : ''}</strong>${d.texto ? `<p>${esc(d.texto)}</p>` : ''}<div>${d.opcoes.map((o) => `<button type="button" class="t20g-parc-tipo ${this.escolhas.has(o.valor) ? 'ativo' : ''}" aria-pressed="${this.escolhas.has(o.valor)}" data-acao="marcar" data-valor="${esc(o.valor)}">${esc(o.rotulo)}</button>`).join('')}</div>
      ${botao('decidir', 'Aplicar', { i: 'fa-check', cls: 't20g-btn--primario', travado: this.escolhas.size !== d.quantas })}</section>`;
  }

  /** Os botões do momento. No quadro do Mestre (`curto`), só o que destrava a mesa. */
  botoes(ctx, curto = false) {
    if (!ctx) return '';
    const gm = game.user.isGM;
    const p = curto ? ' t20g-btn--pequeno' : '';
    const { def, estado } = ctx;
    if (estado === 'concluida') return gm && !def.oculta ? botao('refazer', 'Refazer', { i: 'fa-rotate-left', cls: `t20g-btn--fantasma${p}`, dica: 'Tira da ficha tudo que esta ação deu e reabre a escolha' }) : '';
    if (estado === 'rascunho') {
      // O atalho que confirma já faz o papel do botão.
      if (curto || def.atalhos?.(ctx).some((a) => a.confirma)) return '';
      const falta = def.validar?.(ctx);
      return `${falta ? `<span class="t20g-apoio">${esc(falta)}</span>` : ''}${botao('confirmar', 'Confirmar escolha', { i: 'fa-check', cls: 't20g-btn--primario', travado: !!falta })}`;
    }
    if (estado === 'decidir') return curto ? botao('entrar', def.decisao(ctx).titulo, { i: 'fa-hand-pointer', cls: 't20g-btn--primario t20g-btn--pequeno' }) : '';
    if (gm && jogo.faltaAprovar(ctx)) return botao('aprovar', 'Aprovar', { i: 'fa-thumbs-up', cls: `t20g-btn--primario${p}` });
    if (jogo.pendenciaDe(ctx)) {
      // A obra que só o Mestre abre: a pendência é dele mesmo, resolvida pelo botão.
      return '';
    }
    const externo = def.externo?.(ctx);
    if (externo) return `${botao('externo', externo.rotulo, { i: externo.icone.replace('fa-solid ', ''), cls: `t20g-btn--primario${p}` })}`;
    const faltam = jogo.faltamTestes(ctx);
    const re = def.rerrolar?.(ctx);
    const partes = [];
    if (re) partes.push(botao('rerrolar', re.rotulo, { i: 'fa-arrows-rotate', cls: p, dica: re.dica }));
    if (faltam) {
      if (def.podeParar && ctx.res.length) partes.push(botao('parar', 'Encerrar aqui', { i: 'fa-door-open', cls: p }));
      if (faltam > 1 && (def.deUmaVez || curto)) partes.push(botao('todos', `Rolar ${faltam}`, { i: 'fa-dice', dica: USO, cls: p + (curto || def.deUmaVez === 'escolha' ? '' : ' t20g-btn--primario') }));
      if (!curto && !(def.deUmaVez === true && faltam > 1)) partes.push(botao('rolar', `Rolar ${jogo.testesDe(ctx)[ctx.res.length].rotulo.replace(/^(\p{L})/u, (l) => l.toLowerCase())}`.replace(/^Rolar (\d)/, 'Rolar o $1'), { i: 'fa-dice-d20', cls: 't20g-btn--primario', dica: USO }));
      if (curto && faltam === 1) partes.push(botao('rolar', 'Rolar', { i: 'fa-dice-d20', cls: p }));
    } else if (gm || !def.esperaMestre) partes.push(botao('parar', re ? 'Ficar com este' : 'Concluir', { i: 'fa-check', cls: `t20g-btn--primario${p}` }));
    if (gm && !curto) partes.unshift(botao('refazer', 'Reabrir', { i: 'fa-rotate-left', cls: 't20g-btn--fantasma', dica: 'Devolve o que foi pago e volta para a escolha' }));
    return partes.join('');
  }

  /* ─── Regras e histórico ───────────────────────────────────────────────── */

  htmlDasRegras() {
    if (this.criando) return this.htmlDaCriacao();
    const gerais = regrasGerais();
    const minhas = criadas();
    return `<div class="t20g-ea-regras"><section data-form="geral"><h4>Geral</h4>${GERAIS.map((g) => htmlDoCampo(g, gerais[g.id])).join('')}</section>
      <section><header><h4>Criadas por você</h4>${botao('criar', 'Criar ação', { i: 'fa-plus', cls: 't20g-btn--pequeno' })}</header>
        ${minhas.length ? minhas.map((c) => { const def = acaoPorId(c.id); if (!def) return ''; const ligada = acaoLigada(def); return `<div class="t20g-ea-regra-acao ${ligada ? '' : 'desligada'}" data-form="ajustes" data-id="${esc(c.id)}">
          <label class="t20g-ea-liga" data-tooltip="${ligada ? 'Os jogadores podem escolher' : 'Escondida dos jogadores'}"><input type="checkbox" data-liga ${ligada ? 'checked' : ''} aria-label="Usar ${esc(c.nome)}"></label>
          <div class="t20g-ea-sem-ajuste">${icone(def.icone)}<b>${esc(c.nome)}</b><small>${esc(c.extra ? 'Não gasta a ação' : CATEGORIAS[def.categoria].nome)}</small>${botao('editar-criada', '', { i: 'fa-pen', cls: 't20g-btn--icone t20g-btn--fantasma', dados: { id: c.id }, dica: 'Mudar' })}${botao('apagar-criada', '', { i: 'fa-trash', cls: 't20g-btn--icone t20g-btn--fantasma', dados: { id: c.id }, dica: 'Apagar' })}</div></div>`; }).join('') : '<p class="t20g-apoio">Invente uma ação da sua mesa: testes, custo, dinheiro e itens entram na ficha como nas dos livros.</p>'}</section>
      ${[['Ações prontas', '', (d) => !deCampanha(d)], ['De campanhas específicas', 'Vêm de aventuras prontas. Os jogadores só veem as que você ligar.', deCampanha]].map(([titulo, apoio, cabe]) => `<section><h4>${titulo}</h4>${apoio ? `<p class="t20g-apoio">${apoio}</p>` : ''}${todasAsAcoes().filter((d) => !d.oculta && !d.criada && !d.acompanha && versaoEmUso(d) && cabe(d)).map((def) => {
    const ajustes = ajustesDe(def);
    const ligada = acaoLigada(def);
    const corpo = (def.ajustes ?? []).map((a) => (a.tipo === 'tabela' ? htmlDaTabela(a, ajustes[a.id]) : htmlDoCampo(a, ajustes[a.id]))).join('');
    const nova = substitutaDe(def);
    const trocas = [nova?.substitui ?? []].flat();
    // Quando a original volta, só a primeira das trocadas mostra o seletor.
    const versoes = nova && (def === nova || def.id === trocas[0]) ? `<div class="t20g-ea-versao" data-form="versao" data-id="${esc(nova.id)}">${htmlDoCampo({ id: 'versao', tipo: 'select', rotulo: 'Regra usada', opcoes: [{ valor: 'nova', rotulo: nova.versao ?? nova.nome }, { valor: 'original', rotulo: 'Livro Básico' }] }, usaOriginal(nova) ? 'original' : 'nova')}</div>` : '';
    return `<div class="t20g-ea-regra-acao ${ligada ? '' : 'desligada'}" data-form="ajustes" data-id="${esc(def.id)}">
        <label class="t20g-ea-liga" data-tooltip="${ligada ? 'Os jogadores podem escolher' : 'Escondida dos jogadores'}"><input type="checkbox" data-liga ${ligada ? 'checked' : ''} aria-label="Usar ${esc(def.nome)}"></label>
        ${corpo ? `<details data-lembra="r-${esc(def.id)}" ${this.expandidas.has(`r-${def.id}`) ? 'open' : ''}><summary>${icone(def.icone)}<b>${esc(def.nome)}</b>${selo(def)}<small>${esc(def.fonte ?? '')}</small><i class="fa-solid fa-chevron-down t20g-ea-seta" aria-hidden="true"></i></summary><div class="t20g-ea-campos">${corpo}</div>${botao('padrao', 'Voltar ao padrão', { i: 'fa-rotate-left', cls: 't20g-btn--fantasma t20g-btn--pequeno', dados: { id: def.id } })}</details>`
    : `<div class="t20g-ea-sem-ajuste">${icone(def.icone)}<b>${esc(def.nome)}</b>${selo(def)}<small>${esc(def.fonte ?? '')}</small></div>`}${versoes}</div>`;
  }).join('')}</section>`).join('')}</div>`;
  }

  /** A oficina do Mestre: o formulário e, em cima, o cartão como os jogadores vão ver. */
  htmlDaCriacao() {
    const c = this.criando;
    const falta = faltaNaCriada(c);
    return `<div class="t20g-ea-criar" data-form="criada">
      <header>${botao('sair-da-criacao', 'Regras da mesa', { i: 'fa-arrow-left', cls: 't20g-btn--fantasma t20g-btn--pequeno' })}<h3>${c.id ? 'Mudar a ação' : 'Nova ação'}</h3></header>
      <div class="t20g-ea-previa"><div class="t20g-ea-opcao">${icone(`fa-solid ${c.icone}`)}<span><b>${esc(c.nome || 'Nome da ação')}</b>${HOMEBREW}<small>${esc(c.resumo || 'A frase aparece aqui.')}</small></span></div>
        <div class="t20g-ea-icones" role="radiogroup" aria-label="Ícone">${ICONES.map((i) => `<button type="button" role="radio" aria-checked="${i === c.icone}" class="${i === c.icone ? 'ativo' : ''}" data-acao="opcao" data-id="icone" data-valor="${i}" aria-label="${i.slice(3)}"><i class="fa-solid ${i}"></i></button>`).join('')}</div></div>
      ${partesDaCriada(c).map(([titulo, campos]) => `<section><h4>${esc(titulo)}</h4><div class="t20g-ea-campos">${campos.map((x) => htmlDoCampo(x, x.id === 'item' && !c.itemDados ? '' : c[x.id])).join('')}</div></section>`).join('')}
      <footer class="t20g-ea-pe">${falta ? `<span class="t20g-apoio">${esc(falta)}</span>` : ''}${botao('salvar-criada', 'Guardar', { i: 'fa-check', cls: 't20g-btn--primario', travado: !!falta })}</footer></div>`;
  }

  htmlDoHistorico() {
    const atores = game.user.isGM ? [...new Map([...participantes(), ...gruposPossiveis().flatMap((g) => g.membros)].map((a) => [a.uuid, a])).values()] : game.actors.filter((a) => a.type === 'character' && a.isOwner);
    const com = atores.map((ator) => ({ ator, lista: historicoDe(ator) })).filter((x) => x.lista.length);
    if (!com.length) return '<div class="t20g-vazio"><i class="fa-solid fa-hourglass"></i><p class="t20g-vazio__titulo">Nada por aqui ainda</p><p class="t20g-vazio__texto">O que cada personagem fez aparece quando o período é encerrado.</p></div>';
    return `<div class="t20g-ea-historico">${com.map(({ ator, lista }) => `<section><header><img src="${esc(ator.img)}" alt=""><strong>${esc(ator.name)}</strong></header><ol>${lista.map((h) => `
      <li class="${esc(h.tom)}">${icone(h.icone)}<div><b>${esc(h.titulo)}</b><small>${esc(h.acao)}, ${esc(h.periodo)}</small>${(h.linhas ?? []).map((l) => `<p>${esc(l)}</p>`).join('')}</div></li>`).join('')}</ol></section>`).join('')}</div>`;
  }

  /* ─── Desenho ──────────────────────────────────────────────────────────── */

  _replaceHTML(html, conteudo) {
    const topo = conteudo.querySelector('.t20g-ea-corpo')?.scrollTop ?? 0;
    const mesma = this.tela === this.chaveDaTela();
    const ativo = conteudo.contains(document.activeElement) ? document.activeElement : null;
    const foco = ativo && this.chaveDoFoco(ativo);
    const digitado = ativo?.matches('textarea, input[type="text"], input[type="number"]') ? { valor: ativo.value, de: ativo.type === 'number' ? null : [ativo.selectionStart, ativo.selectionEnd] } : null;
    // O topo não é refeito: a lua fica onde está e a fogueira não recomeça a cada clique.
    const novo = document.createElement('template');
    novo.innerHTML = html;
    const ceu = conteudo.querySelector('.t20g-ea-ceu');
    if (ceu) {
      const outro = novo.content.querySelector('.t20g-ea-ceu');
      for (const t of ['h2', 'p']) ceu.querySelector(t).textContent = outro.querySelector(t).textContent;
      outro.remove();
      while (ceu.nextSibling) ceu.nextSibling.remove();
      while (ceu.previousSibling) ceu.previousSibling.remove();
      conteudo.append(novo.content);
    } else conteudo.replaceChildren(novo.content);
    if (mesma) conteudo.querySelector('.t20g-ea-corpo').scrollTop = topo;
    else conteudo.querySelector('.t20g-ea-corpo').classList.add('entrando');
    this.tela = this.chaveDaTela();
    const volta = foco && [...conteudo.querySelectorAll('button, input, select, textarea, summary')].find((el) => this.chaveDoFoco(el) === foco);
    if (volta) {
      // Quem está digitando não perde o texto quando a janela muda por outro motivo.
      // Posto por código, o texto não avisa que mudou ao sair do campo: fica marcado para ser guardado.
      if (digitado && volta.value !== digitado.valor) { volta.value = digitado.valor; volta.dataset.porGuardar = ''; }
      volta.focus({ preventScroll: true });
      if (digitado?.de) volta.setSelectionRange(...digitado.de);
    }
  }

  chaveDaTela() { const f = this.foco; return [this.aba, !!this.criando, periodo()?.id, f?.ator.uuid, f?.slot, f && slotDe(f.ator, f.slot)?.acao].join('|'); }

  chaveDoFoco(el) {
    const { acao, valor, id, uuid, campo, tabela, linha, coluna } = el.dataset;
    return [el.tagName, acao, valor, id, uuid, campo, tabela, linha, coluna, el.closest('[data-form]')?.dataset.form, el.closest('[data-form]')?.dataset.id, el.closest('[data-ator]')?.dataset.ator, el.closest('[data-slot]')?.dataset.slot].join('|');
  }

  async _onRender(contextoDoRender, opcoes) {
    await super._onRender(contextoDoRender, opcoes);
    deslizar(this.element, this.pills);
    this.element.querySelector('.t20g-ea-lua').style.setProperty('--lua', this.progresso);
  }

  async _onFirstRender(contextoDoRender, opcoes) {
    await super._onFirstRender(contextoDoRender, opcoes);
    const el = this.element;
    el.addEventListener('click', (ev) => {
      const alvo = ev.target.closest('[data-acao]');
      if (alvo && !alvo.disabled) this.agir(alvo, ev).catch(registrarErro('resolver a ação entre aventuras'));
    });
    el.addEventListener('pointerdown', () => {
      this.apertado = true;
      const soltar = () => { this.apertado = false; for (const t of ['pointerup', 'pointercancel']) window.removeEventListener(t, soltar, true); };
      for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, soltar, true);
    });
    const guardar = (campo) => { delete campo.dataset.porGuardar; this.gravando = this.mudou(campo).catch(registrarErro('guardar a escolha')); };
    el.addEventListener('change', (ev) => guardar(ev.target));
    el.addEventListener('focusout', (ev) => { if (ev.target.isConnected && ev.target.dataset?.porGuardar !== undefined) guardar(ev.target); });
    // `toggle` não borbulha: só a captura vê.
    el.addEventListener('toggle', (ev) => { const k = ev.target.dataset?.lembra; if (k) this.expandidas[ev.target.open ? 'add' : 'delete'](k); }, true);
    el.addEventListener('dragover', (ev) => { const z = ev.target.closest('[data-solta]'); if (z) { ev.preventDefault(); z.classList.add('sobre'); } });
    el.addEventListener('dragleave', (ev) => ev.target.closest?.('[data-solta]')?.classList.remove('sobre'));
    el.addEventListener('drop', (ev) => { const z = ev.target.closest('[data-solta]'); if (z) { ev.preventDefault(); this.soltou(ev, z.dataset.solta).catch(registrarErro('receber o item')); } });
    const doPeriodo = (ator) => participantes().includes(ator) || this.aba === 'historico';
    this.ganchos = [
      ['updateActor', (a) => doPeriodo(a) && this.redesenhar()],
      ...['createItem', 'updateItem', 'deleteItem', 'createActiveEffect', 'deleteActiveEffect'].map((h) => [h, (d) => { const a = d.actor ?? d.parent; if (a?.documentName === 'Actor' && doPeriodo(a)) this.redesenhar(); }]),
      ['userConnected', this.redesenhar], ['createJournalEntry', this.redesenhar], ['deleteJournalEntry', this.redesenhar]
    ].map(([nome, fn]) => [nome, Hooks.on(nome, fn)]);
  }

  _onClose(opcoes) {
    super._onClose(opcoes);
    for (const [nome, id] of this.ganchos ?? []) Hooks.off(nome, id);
    this.tela = null;
  }

  /* ─── Cliques e campos ─────────────────────────────────────────────────── */

  lugarDe(el) {
    const ator = fromUuidSync(el.closest('[data-ator]')?.dataset.ator ?? '');
    return ator ? { ator, slot: el.closest('[data-slot]')?.dataset.slot ?? 'a0' } : null;
  }

  async agir(el, ev) {
    const { acao, valor, id, uuid, tabela, linha } = el.dataset;
    const l = this.lugarDe(el);
    // Quem clica direto do campo que estava escrevendo: primeiro o texto chega na ficha.
    await this.gravando;
    const daMesa = {
      aba: () => { this.aba = valor; if (valor === 'mesa') this.aberto = null; return this.render(); },
      diario: () => abrirDiario(),
      dominio: () => fromUuidSync(uuid)?.sheet.render(true),
      voltar: () => { this.aberto = null; return this.render(); },
      ator: () => { this.aberto = { uuid }; return this.render(); },
      slot: () => { this.aberto = { uuid: l.ator.uuid, slot: valor }; return this.render(); },
      entrar: () => { this.aberto = { uuid: l.ator.uuid, slot: l.slot }; this.aba = game.user.isGM ? 'mesa' : 'minha'; this.escolhas.clear(); return this.render(); },
      'por-novo': () => { const { fora } = this.novo; if (fora.has(uuid)) fora.delete(uuid); else fora.add(uuid); return this.render(); },
      incluir: () => editarParticipantes([...periodo().participantes, uuid]),
      excluir: () => this.excluir(l.ator),
      abrir: () => this.abrirNovo(),
      mostrar: () => this.mostrar(),
      criar: () => { this.criando = criadaNova(); return this.render(); },
      'editar-criada': () => { this.criando = { ...criadaNova(), ...foundry.utils.deepClone(criadas().find((c) => c.id === id)) }; return this.render(); },
      'sair-da-criacao': () => { this.criando = null; return this.render(); },
      'salvar-criada': () => this.salvarCriada(), 'apagar-criada': () => this.apagarCriada(id),
      encerrar: () => this.encerrar(),
      padrao: () => restaurarRegras(id),
      'por-linha': () => this.mudarTabela(el, tabela, (linhas, a) => linhas.push(Object.fromEntries(a.colunas.map((c) => [c.id, c.opcoes?.[0]?.valor ?? (c.tipo === 'numero' ? 0 : '')])))),
      'tirar-linha': () => this.mudarTabela(el, tabela, (linhas) => linhas.splice(Number(linha), 1)),
      opcao: () => this.gravarCampo(el, id, valor),
      marcar: () => { if (this.escolhas.has(valor)) this.escolhas.delete(valor); else this.escolhas.add(valor); return this.render(); }
    }[acao];
    if (daMesa) return daMesa();
    const form = el.closest('[data-form="ganho"]');
    if (acao === 'tirar-item' && form) return this.gravarCampo(el, id, '');
    if (acao === 'tirar-item' && this.criando) { Object.assign(this.criando, { item: '', itemDados: null }); return this.render(); }
    if (!l || jogo.ocupado(l.ator, l.slot)) return undefined;
    const { ator, slot } = l;
    const ctx = contexto(ator, slot);
    const doJogo = {
      extra: () => this.abrirExtra(ator, id),
      escolher: () => jogo.escolherAcao(ator, slot, id), limpar: () => jogo.limparEscolha(ator, slot), confirmar: () => jogo.confirmar(ator, slot), aprovar: () => jogo.aprovar(ator, slot),
      rolar: () => jogo.rolar(ator, slot, { comJanela: ev.shiftKey }), todos: () => jogo.rolar(ator, slot, { todos: true, comJanela: ev.shiftKey }), rerrolar: () => jogo.rerrolar(ator, slot),
      parar: () => jogo.parar(ator, slot), externo: () => jogo.fazerFora(ator, slot), refazer: () => this.refazer(ctx),
      decidir: () => jogo.decidir(ator, slot, [...this.escolhas]).then(() => this.escolhas.clear()),
      corrigir: () => this.corrigir(ctx, Number(valor)), 'tirar-item': () => jogo.mudarOpcao(ator, slot, { [id]: '' }),
      ler: () => ctx.def.ler?.(),
      virar: () => jogo.virarTeste(ator, slot, Number(valor)),
      'trocar-ganho': () => { this.editor(ctx)[valor] = this.doGanho(ctx.dados.ganhos[valor]); },
      'largar-ganho': () => { delete this.editor(ctx)[valor]; },
      'dar-ganho': () => { const e = this.editor(ctx)[valor]; delete this.editor(ctx)[valor]; return jogo.trocarGanho(ator, slot, Number(valor), e); },
      'dar-ganhos': () => { const lista = this.editor(ctx); return jogo.decidir(ator, slot, Array.from({ length: ctx.def.decisao(ctx).quantas }, (_, i) => lista[i] ?? { qual: 'rolar' })); },
      atalho: () => this.abrirAtalho(ctx, id)
    }[acao];
    await doJogo?.();
    return this.render();
  }

  /** O editor abre no que o personagem já tem: é só mudar o que interessa. */
  doGanho(g) { return { qual: g.qual }; }

  /** Atalho que confirma: quem ainda está escolhendo confirma a ação no mesmo clique. */
  async abrirAtalho(ctx, id) {
    const achar = (c) => c.def.atalhos(c).find((a) => a.id === id);
    if (achar(ctx)?.confirma && ctx.estado === 'rascunho') {
      await jogo.confirmar(ctx.ator, ctx.slot);
      ctx = contexto(ctx.ator, ctx.slot);
      const falta = jogo.pendenciaDe(ctx);
      if (falta) { ui.notifications.info(falta); return; }
      if (ctx.estado !== 'confirmada') return;
    }
    await achar(ctx)?.fazer();
  }

  async mudou(el) {
    if (el.dataset.liga !== undefined) return salvarRegra(`acoes.${chaveDaLiga(acaoPorId(el.closest('[data-id]').dataset.id))}.ligada`, el.checked);
    if (el.dataset.tabela) return this.mudarTabela(el, el.dataset.tabela, (linhas) => { linhas[Number(el.dataset.linha)][el.dataset.coluna] = valorDoCampo(el); });
    if (el.dataset.campo) return this.gravarCampo(el, el.dataset.campo, valorDoCampo(el));
    return undefined;
  }

  /** Cada formulário guarda num lugar: a escolha na ficha, as regras no mundo, o período novo na janela. */
  async gravarCampo(el, campo, valor) {
    const form = el.closest('[data-form]');
    const tipo = form?.dataset.form ?? 'acao';
    if (tipo === 'novo') { this.novo[campo] = valor; return this.redesenhar(); }
    if (tipo === 'criada') { this.criando[campo] = valor; return this.redesenhar(); }
    if (tipo === 'ganho') {
      const onde = this.lugarDe(el);
      const lista = this.editor(contexto(onde.ator, onde.slot));
      lista[form.dataset.id] = { ...(lista[form.dataset.id] ?? { qual: 'rolar' }), [campo]: valor, ...(campo === 'qual' ? { item: '' } : {}) };
      return this.render();
    }
    if (tipo === 'geral') return salvarRegra(`geral.${campo}`, valor);
    if (tipo === 'versao') return salvarRegra(`acoes.${form.dataset.id}.original`, valor === 'original');
    if (tipo === 'ajustes') return salvarRegra(`acoes.${form.dataset.id}.ajustes.${campo}`, valor);
    const l = this.lugarDe(el);
    if (!l) return undefined;
    if (tipo === 'vida') return l.ator.update({ [`${CAMINHO}.memoria.padrao`]: valor });
    await jogo.mudarOpcao(l.ator, l.slot, { [campo]: valor });
    return this.redesenhar();
  }

  async mudarTabela(el, tabela, fazer) {
    const id = el.closest('[data-id]').dataset.id;
    const def = acaoPorId(id);
    const linhas = foundry.utils.deepClone(ajustesDe(def)[tabela]);
    fazer(linhas, def.ajustes.find((a) => a.id === tabela));
    return salvarRegra(`acoes.${id}.ajustes.${tabela}`, linhas);
  }

  async soltou(ev, campo) {
    const { ator, slot } = this.foco ?? {};
    const daCriacao = this.aba === 'regras' && this.criando;
    const dados = foundry.applications.ux.TextEditor.implementation.getDragEventData(ev);
    const item = dados?.type === 'Item' && dados.uuid ? await fromUuid(dados.uuid) : null;
    if (daCriacao && item) { Object.assign(this.criando, { item: item.uuid, itemDados: item.toObject() }); this.render(); return; }
    if (!ator || !item) return;
    const editor = ev.target.closest('[data-form="ganho"]');
    if (editor) { this.soltouNoGanho(contexto(ator, slot), editor.dataset, item); return; }
    const def = contexto(ator, slot)?.def;
    const c = def?.campos(contexto(ator, slot)).find((x) => x.id === campo);
    await jogo.mudarOpcao(ator, slot, { [campo]: item.uuid, ...(c?.preenche?.(item) ?? {}) });
  }

  /** Um poder solto vira a recompensa Poder; o resto, Item, ou o item do Tesouro completo. */
  soltouNoGanho(ctx, { id, lado }, item) {
    if (lado === 'castigo' || item.type === 'classe') return;
    const lista = this.editor(ctx);
    const antes = lista[id]?.qual;
    const qual = ['poder', 'magia'].includes(item.type) ? 'poder' : antes === 'tesouro' ? 'tesouro' : 'item';
    lista[id] = { qual, item: item.uuid };
    this.render();
  }

  /* ─── Mestre ───────────────────────────────────────────────────────────── */

  async abrirNovo() {
    const grupos = gruposPossiveis();
    const g = grupos.find((x) => x.id === this.novo.grupo) ?? grupos[0];
    const uuids = g.membros.filter((a) => !this.novo.fora.has(a.uuid)).map((a) => a.uuid);
    await abrirPeriodo({ ...this.novo, mercado: this.novo.mercado ?? (regrasGerais().mercado ? mercados()[0]?.uuid : null) ?? null, acoes: Number(this.novo.acoes), participantes: uuids });
    this.novo.nome = '';
    if (this.novo.mostrar) await mostrarAosJogadores();
    return this.render();
  }

  async mostrar() {
    const n = await mostrarAosJogadores();
    if (n) ui.notifications.info(`Janela aberta para ${plural(n, 'jogador', 'jogadores')}.`);
    else ui.notifications.warn('Nenhum jogador deste período está conectado.');
  }

  async abrirExtra(ator, id) {
    const slot = espacoDoExtra(id);
    if (!slotDe(ator, slot)) await jogo.escolherAcao(ator, slot, id);
    this.aberto = { uuid: ator.uuid, slot };
  }

  async salvarCriada() {
    const c = this.criando;
    if (faltaNaCriada(c)) return;
    c.id ||= `casa-${foundry.utils.randomID()}`;
    this.criando = null;
    await salvarRegra(`criadas.${c.id}`, c);
    this.render();
  }

  async apagarCriada(id) {
    const c = criadas().find((x) => x.id === id);
    const usando = participantes().filter((a) => [...slotsDe(), ...extrasDe(a)].some((s) => slotDe(a, s)?.acao === id));
    if (usando.length) { ui.notifications.warn(`${c.nome} está em uso por ${usando.map((a) => a.name).join(', ')}. Encerre o período ou troque a escolha antes.`); return; }
    if (await this.perguntar('Apagar a ação', `<strong>${esc(c.nome)}</strong> some das opções. O histórico das fichas continua.`, 'Apagar')) await apagarCriada(id);
  }

  perguntar(titulo, texto, sim) {
    return foundry.applications.api.DialogV2.confirm({ window: { title: titulo, icon: 'fa-solid fa-campground' }, content: `<div class="t20g-ea-dialogo"><p>${texto}</p></div>`, yes: { label: sim }, no: { label: 'Cancelar' }, rejectClose: false });
  }

  async encerrar() {
    const faltam = [...new Set(emAberto().map((e) => e.ator.name))];
    const texto = faltam.length ? `Ainda não terminaram: <strong>${faltam.map(esc).join(', ')}</strong>. Essas ações se perdem.` : 'Os resultados vão para o histórico de cada ficha.';
    if (!await this.perguntar('Encerrar o período', texto, 'Encerrar')) return;
    await encerrarPeriodo();
    this.aberto = null;
  }

  async excluir(ator) {
    if ([...slotsDe(), ...extrasDe(ator)].some((s) => ['confirmada', 'decidir', 'concluida'].includes(slotDe(ator, s)?.estado))
      && !await this.perguntar('Tirar do período', `${esc(ator.name)} já tem uma ação confirmada. O que entrou na ficha continua lá.`, 'Tirar')) return;
    await editarParticipantes(periodo().participantes.filter((u) => u !== ator.uuid));
  }

  async refazer(ctx) {
    if (ctx.estado === 'concluida' && !await this.perguntar('Refazer a ação', `Tudo que <strong>${esc(ctx.def.nome)}</strong> deu ou tirou de ${esc(ctx.ator.name)} volta como era: dinheiro, efeitos e itens.${ctx.def.porFora ? ' O que foi feito na janela do outro módulo continua valendo.' : ''}`, 'Refazer')) return;
    await jogo.refazer(ctx.ator, ctx.slot);
  }

  async corrigir(ctx, indice) {
    const total = await foundry.applications.api.DialogV2.prompt({
      window: { title: 'Corrigir o resultado', icon: 'fa-solid fa-dice-d20' }, rejectClose: false,
      content: `<div class="t20g-ea-dialogo"><label>Total do teste<input type="number" name="total" value="${ctx.res[indice].total}" autofocus></label></div>`,
      ok: { label: 'Corrigir', callback: (_ev, b) => b.form.elements.total.valueAsNumber }
    });
    if (Number.isFinite(total)) await jogo.corrigirTeste(ctx.ator, ctx.slot, indice, total);
  }
}

export function abrirEntreAventuras({ ator = null, slot = null } = {}) {
  let app = foundry.applications.instances.get(ID);
  if (!app) app = new EntreAventurasApp();
  if (ator) { app.aberto = { uuid: ator.uuid, slot }; app.aba = game.user.isGM ? 'mesa' : 'minha'; }
  app.render({ force: true });
  if (app.rendered) app.bringToFront();
  return app;
}

export const redesenharEntreAventuras = () => foundry.applications.instances.get(ID)?.redesenhar();
