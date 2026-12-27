/**
 * T20 Hayd GMTools | Cozinha: pratos especiais
 *
 * Painel (botão "Cozinha" nos controles de token, para todos) com os pratos
 * especiais dos livros, as melhorias do cozinheiro (Tempero especial, Mestre
 * Cuca, Chef Hynne, cobertura de gorad, ingredientes monstruosos), as formas
 * de juntar pratos (Ás da Cozinha, À Moda da Casa, Cozinheiro da Abadia, que
 * se acumulam: cada poder marcado permite um prato a mais)
 * e um criador de pratos. "Postar no chat" manda o prato pronto; cada jogador
 * clica em "Comer" e o efeito de 1 dia vai para o personagem dele, com os PV e
 * PM temporários. Só um prato por dia, ou dois com Bom de Garfo. Pratos com
 * escolha (o atributo do Banquete dos heróis, a habilidade do Bolo do Panteão)
 * perguntam na hora de comer.
 *
 * Com a Culinária Avançada, a lousa ganha a aba Feira (os ingredientes da
 * Tabela 4-7, pagos em T$ e guardados como consumíveis na ficha do
 * cozinheiro) e o balcão a opção "Descontar ingredientes do inventário"
 * (escolha de cada jogador). Ligada, cada teste de Ofício é um preparo: os
 * ingredientes saem do inventário (e o que faltar pode ser comprado na hora);
 * servir sem rolar também gasta. Prato sem ingredientes na tabela paga a
 * matéria-prima em T$.
 *
 * Visual: a janela é uma cozinha (styles/cozinha.css, assets/cozinha/). À
 * esquerda, o fogão de tijolos com o cardápio numa lousa e a fornalha acesa;
 * à direita, as fichas de receita pregadas na parede e o balcão embaixo. O
 * fogão é montado uma vez só: os renders seguintes trocam apenas os blocos
 * marcados com `data-slot`, para o fogo não reiniciar e a rolagem não pular.
 *
 * Regras em scripts/culinaria/.
 */

import {
  COMBINACOES, ESPACOS_INGREDIENTE, ICONE_PADRAO, INGREDIENTES, MELHORIAS, PRATOS, iconeDoIngrediente
} from './scripts/culinaria/dados.mjs';
import {
  aplicarEscolhas, aplicarMelhorias, baixaNasPilhas, cdECusto, consolidarTemporarios, diasDeDuracao, escolhasPendentes,
  gastoDoPreparo, ingredienteDoNome, ingredientesQueFaltam, juntarEfeitos, moedasDepoisDePagar, mudancasDoEfeito,
  pratosDisponiveis, pratosPermitidos, precoNaFeira, textoDoEfeito
} from './scripts/culinaria/regras.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING = 'culinaria';
const SETTING_PRATOS = 'culinariaPratos';
const SETTING_AVANCADA = 'culinariaAvancada';
const SETTING_DESCONTAR = 'culinariaDescontar';
const FLAG_PRATO = 'prato';
const FLAG_INGREDIENTE = 'ingrediente';

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.${chave}`));

function ativo() {
  try { return !!game.settings.get(MODULE_ID, SETTING); }
  catch { return false; }
}

function pratosPersonalizados() {
  try { return game.settings.get(MODULE_ID, SETTING_PRATOS) ?? []; }
  catch { return []; }
}

/** Regra opcional de Culinária Avançada (HdA pp. 306-309) ligada? */
function avancada() {
  try { return !!game.settings.get(MODULE_ID, SETTING_AVANCADA); }
  catch { return false; }
}

/**
 * Pratos da regra em uso: sem a Culinária Avançada, os da Tabela 4-8 que só
 * existem nela somem e os outros usam a regra básica (CD 15). Os pratos que o
 * Mestre cadastrou aparecem sempre.
 */
const todosOsPratos = () => [
  ...pratosDisponiveis(PRATOS, avancada()),
  ...pratosPersonalizados().map((p) => ({ ...p, fonte: 'custom' }))
];

/** Melhorias da regra em uso (o Tempero especial é da Culinária Avançada). */
const melhoriasDisponiveis = () => MELHORIAS.filter((m) => avancada() || !m.avancada);

const NOMES_FONTE = { LB: 'Livro Básico', HdA: 'Heróis de Arton', AdA: 'Ameaças de Arton', DdA: 'Deuses de Arton' };

const TIPOS_CRIADOR = ['pericia', 'dano', 'ataque', 'resistencia', 'defesa', 'pvTemp', 'pmTemp', 'deslocamento', 'dado', 'texto'];

function nomesPericias() {
  return Object.fromEntries(Object.entries(CONFIG.T20?.pericias ?? {}).map(([k, v]) => [k, v?.label ?? v]));
}

function nomesAtributos() {
  return Object.fromEntries(Object.entries(CONFIG.T20?.atributos ?? {}).map(([k, v]) => [k, game.i18n.localize(v?.label ?? v)]));
}

const texto = (ef) => textoDoEfeito(ef, nomesPericias(), nomesAtributos());

function oficioDeCozinheiro(ator) {
  const pericias = ator?.system?.pericias ?? {};
  const achada = Object.entries(pericias).find(([, p]) => /cozinh/i.test(p?.label ?? ''));
  return achada?.[0] ?? (pericias.ofic ? 'ofic' : null);
}

function totalDaRolagem(resultado) {
  if (typeof resultado?.total === 'number') return resultado.total;
  const rolagem = resultado?.rolls?.find((r) => r.dice?.[0]?.faces === 20) ?? resultado?.rolls?.[0];
  return typeof rolagem?.total === 'number' ? rolagem.total : null;
}

/* ─── Ingredientes no inventário (Culinária Avançada) ───────────────────── */

/** Descontar ingredientes ao cozinhar? Escolha de cada jogador (client). */
function descontar() {
  try { return !!game.settings.get(MODULE_ID, SETTING_DESCONTAR); }
  catch { return true; }
}

/** T$ com vírgula e sem casa decimal à toa. */
const tibares = (valor) => String(Math.round((Number(valor) || 0) * 10) / 10).replace('.', ',');

/** Dinheiro do personagem em T$ (TO = 10 T$, TC = 0,1 T$). */
function bolsa(ator) {
  const d = ator?.system?.dinheiro ?? {};
  return (Number(d.to) || 0) * 10 + (Number(d.tp) || 0) + (Number(d.tc) || 0) / 10;
}

/**
 * Pilhas de cada ingrediente no inventário: { nome: [{ id, qtd }] }. Vale o
 * item comprado na Feira (marcado) e qualquer item físico com o nome de um
 * ingrediente da Tabela 4-7, com ou sem acento.
 */
function pilhasDeIngredientes(ator) {
  const pilhas = {};
  for (const item of ator?.items ?? []) {
    if (typeof item.system?.qtd !== 'number') continue;
    const nome = item.getFlag(MODULE_ID, FLAG_INGREDIENTE) ?? ingredienteDoNome(item.name);
    if (!nome || !(nome in INGREDIENTES)) continue;
    (pilhas[nome] ??= []).push({ id: item.id, qtd: item.system.qtd, marcado: !!item.getFlag(MODULE_ID, FLAG_INGREDIENTE) });
  }
  return pilhas;
}

const estoqueDeIngredientes = (ator) => Object.fromEntries(Object.entries(pilhasDeIngredientes(ator))
  .map(([nome, pilhas]) => [nome, pilhas.reduce((s, p) => s + p.qtd, 0)]));

/** "2× Farinha, Queijo" */
const listaDeIngredientes = (lista) => Object.entries(lista)
  .map(([nome, qtd]) => (qtd > 1 ? `${qtd}× ${nome}` : nome)).join(', ');

function dadosDoIngrediente(nome, qtd) {
  return {
    name: nome,
    type: 'consumivel',
    img: iconeDoIngrediente(nome),
    system: {
      tipo: 'material', qtd, preco: INGREDIENTES[nome], espacos: ESPACOS_INGREDIENTE,
      description: { value: `<p>${esc(t('CozinhaFeiraDescricao'))}</p>` }
    },
    flags: { [MODULE_ID]: { [FLAG_INGREDIENTE]: nome } }
  };
}

const atualizarMoedas = (ator, moedas) => ator.update(
  { 'system.dinheiro.to': moedas.to, 'system.dinheiro.tp': moedas.tp, 'system.dinheiro.tc': moedas.tc },
  // A loja não posta o cartão de dinheiro dela: a Feira posta o próprio.
  { t20lojaInterno: true }
);

/** Compra na Feira: paga em T$ e soma as quantidades nas pilhas do inventário. */
async function comprarIngredientes(ator, lista) {
  const itens = Object.entries(lista).filter(([nome, qtd]) => qtd > 0 && nome in INGREDIENTES);
  if (!itens.length) return true;
  if (!ator?.isOwner) { ui.notifications.warn(t('CozinhaSemPermissao', { nome: ator?.name ?? '' })); return false; }
  const preco = precoNaFeira(Object.fromEntries(itens));
  const moedas = moedasDepoisDePagar(ator.system?.dinheiro, preco);
  if (!moedas) { ui.notifications.warn(t('CozinhaFeiraSemDinheiro', { nome: ator.name, preco: tibares(preco) })); return false; }

  await atualizarMoedas(ator, moedas);
  const pilhas = pilhasDeIngredientes(ator);
  const atualizar = [];
  const criar = [];
  for (const [nome, qtd] of itens) {
    // Soma na pilha da Feira; sem ela, na primeira com o mesmo nome.
    const pilha = pilhas[nome]?.find((p) => p.marcado) ?? pilhas[nome]?.[0];
    if (pilha) atualizar.push({ _id: pilha.id, 'system.qtd': pilha.qtd + qtd });
    else criar.push(dadosDoIngrediente(nome, qtd));
  }
  if (atualizar.length) await ator.updateEmbeddedDocuments('Item', atualizar);
  if (criar.length) await ator.createEmbeddedDocuments('Item', criar);

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: ator }),
    content: `<div class="t20g-feira-chat"><i class="fa-solid fa-basket-shopping"></i>
      ${esc(t('CozinhaFeiraComprou', { lista: listaDeIngredientes(Object.fromEntries(itens)), preco: tibares(preco) }))}</div>`
  });
  return true;
}

/**
 * Tira do inventário o que o preparo gasta (e paga em T$ a parte sem
 * ingrediente). Tudo ou nada: se faltar algo, não mexe em nada.
 */
async function gastarIngredientes(ator, gasto) {
  const pilhas = pilhasDeIngredientes(ator);
  const atualizar = [];
  const apagar = [];
  for (const [nome, qtd] of Object.entries(gasto.ingredientes)) {
    const baixa = baixaNasPilhas(pilhas[nome] ?? [], qtd);
    if (!baixa) return false;
    atualizar.push(...baixa.atualizar.map((p) => ({ _id: p.id, 'system.qtd': p.qtd })));
    apagar.push(...baixa.apagar);
  }
  const moedas = gasto.dinheiro > 0 ? moedasDepoisDePagar(ator.system?.dinheiro, gasto.dinheiro) : null;
  if (gasto.dinheiro > 0 && !moedas) {
    ui.notifications.warn(t('CozinhaSemDinheiroPreparo', { nome: ator.name, preco: tibares(gasto.dinheiro) }));
    return false;
  }
  if (atualizar.length) await ator.updateEmbeddedDocuments('Item', atualizar);
  if (apagar.length) await ator.deleteEmbeddedDocuments('Item', apagar);
  if (moedas) await atualizarMoedas(ator, moedas);
  return true;
}

/** Texto do que o preparo gastou, para o aviso e o cartão do chat. */
function textoDoGasto(gasto) {
  const partes = [];
  if (Object.keys(gasto.ingredientes).length) partes.push(listaDeIngredientes(gasto.ingredientes));
  if (gasto.dinheiro > 0) partes.push(`T$ ${tibares(gasto.dinheiro)}`);
  return partes.join(' e ');
}

/** Os ingredientes monstruosos são circunstanciais: ficam num grupo recolhido. */
const ehMonstruoso = (m) => m.grupo === 'monstruoso';
const nomeDaMelhoria = (m) => (ehMonstruoso(m) ? m.nome.replace(/\s*\(ingrediente monstruoso\)/i, '') : m.nome);

/* ─── Painel ─────────────────────────────────────────────────────────────── */

class PainelCozinha extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: 't20g-cozinha',
    classes: ['t20g-cozinha'],
    window: { title: 'T20HaydGMTools.CozinhaTitulo', icon: 'fa-solid fa-utensils', resizable: true },
    position: { width: 940, height: 700 }
  };

  /** Abaixo disso o fogão e as fichas não cabem lado a lado. */
  static PISO = { width: 760, height: 560 };

  estado = {
    busca: '', pratos: ['batata'], combinacoes: [], melhorias: [], poderes: 1, patamar: 1,
    cozinheiro: '', teste: null, verMonstruosos: null, verCriador: false, filtros: [], verFiltros: false,
    // Aba da lousa (cardápio ou feira) e o preparo cujos ingredientes já saíram.
    aba: 'cardapio', gastoFeito: null,
    criador: { nome: '', cd: 20, custo: 0, icone: ICONE_PADRAO, efeitos: [{ tipo: 'pericia', chave: 'perc', valor: 2 }] }
  };

  setPosition(posicao = {}) {
    const { width, height } = PainelCozinha.PISO;
    if (typeof posicao.width === 'number') posicao.width = Math.max(posicao.width, width);
    if (typeof posicao.height === 'number') posicao.height = Math.max(posicao.height, height);
    return super.setPosition(posicao);
  }

  pratoPorId(id) {
    if (id === '__criador') return this.pratoDoCriador();
    return todosOsPratos().find((p) => p.id === id) ?? null;
  }

  pratoDoCriador() {
    const c = this.estado.criador;
    return {
      id: '__criador', nome: c.nome || t('CozinhaPratoNovo'), efeitos: c.efeitos, cd: Number(c.cd) || 15,
      custo: Number(c.custo) || 0, icone: c.icone || ICONE_PADRAO, fonte: 'custom'
    };
  }

  /** Espaços de prato: o primeiro sempre; um a mais por poder de juntar marcado. */
  espacos() {
    return pratosPermitidos(this.estado.combinacoes);
  }

  /** Corta os pratos que não cabem mais (desmarcou um poder). */
  ajustarPratos() {
    const e = this.estado;
    // Também tira pratos que deixaram de existir (regra opcional desligada, prato apagado).
    const existentes = new Set([...todosOsPratos().map((p) => p.id), '__criador']);
    e.pratos = e.pratos.slice(0, this.espacos()).map((id) => (existentes.has(id) ? id : ''));
    if (!e.pratos[0]) e.pratos[0] = todosOsPratos()[0]?.id ?? '';
    const validas = new Set(melhoriasDisponiveis().map((m) => m.id));
    e.melhorias = e.melhorias.filter((m) => validas.has(m));
  }

  pratosUsados() {
    this.ajustarPratos();
    return this.estado.pratos.slice(0, this.espacos()).filter(Boolean).map((id) => this.pratoPorId(id)).filter(Boolean);
  }

  /** O que este preparo gasta (só na Culinária Avançada). */
  gasto() {
    if (!avancada()) return null;
    const usados = this.pratosUsados();
    return usados.length ? gastoDoPreparo({ pratos: usados, melhorias: this.estado.melhorias }) : null;
  }

  /** Identifica o preparo: mudou prato, melhoria ou cozinheiro, é outro preparo. */
  assinatura() {
    const e = this.estado;
    return JSON.stringify([this.pratosUsados().map((p) => `${p.id}:${p.custo}`), [...e.melhorias].sort(), e.cozinheiro]);
  }

  /**
   * Antes de cozinhar com o desconto ligado: confere o inventário e, se
   * faltar ingrediente, oferece comprar o que falta na Feira. Devolve o gasto
   * (para descontar depois) ou null se não dá para cozinhar.
   */
  async conferirIngredientes(ator) {
    const gasto = this.gasto();
    if (!gasto) return null;
    const faltam = ingredientesQueFaltam(gasto.ingredientes, estoqueDeIngredientes(ator));
    if (Object.keys(faltam).length) {
      const preco = precoNaFeira(faltam);
      const comprar = await foundry.applications.api.DialogV2.confirm({
        window: { title: t('CozinhaFaltamTitulo'), icon: 'fa-solid fa-basket-shopping' },
        content: `<p>${esc(t('CozinhaFaltam', { nome: ator.name }))}</p>
          <ul>${Object.entries(faltam).map(([nome, qtd]) => `<li>${qtd > 1 ? `${qtd}× ` : ''}${esc(nome)} (T$ ${tibares(INGREDIENTES[nome] * qtd)})</li>`).join('')}</ul>
          <p>${esc(t('CozinhaFaltamComprar', { preco: tibares(preco) }))}</p>`,
        yes: { label: t('CozinhaFaltamSim'), icon: 'fa-solid fa-cart-shopping' },
        no: { label: t('CozinhaFaltamNao'), icon: 'fa-solid fa-xmark' },
        rejectClose: false
      }).catch(() => false);
      if (comprar !== true) return null;
      if (!await comprarIngredientes(ator, faltam)) return null;
    }
    if (gasto.dinheiro > 0 && bolsa(ator) < gasto.dinheiro) {
      ui.notifications.warn(t('CozinhaSemDinheiroPreparo', { nome: ator.name, preco: tibares(gasto.dinheiro) }));
      return null;
    }
    return gasto;
  }

  /** Desconta o gasto e lembra que este preparo já foi pago. */
  async descontarGasto(ator, gasto) {
    if (!await gastarIngredientes(ator, gasto)) return false;
    this.estado.gastoFeito = { assinatura: this.assinatura(), gasto };
    const lista = textoDoGasto(gasto);
    if (lista) ui.notifications.info(t('CozinhaGastou', { nome: ator.name, lista }));
    return true;
  }

  resultado() {
    const usados = this.pratosUsados();
    if (!usados.length) return null;
    const efeitos = consolidarTemporarios(aplicarMelhorias(juntarEfeitos(...usados.map((p) => p.efeitos)), this.estado.melhorias, {
      poderesDistincao: this.estado.poderes, patamar: this.estado.patamar
    }));
    return {
      nome: usados.map((p) => p.nome).join(' + '),
      icone: usados[0].icone || ICONE_PADRAO,
      efeitos,
      dias: diasDeDuracao(this.estado.melhorias),
      ...cdECusto({ pratos: usados, combinacoes: this.estado.combinacoes, melhorias: this.estado.melhorias })
    };
  }

  /* Fogão: a parte fixa, montada só no primeiro render. */
  htmlDoFogao(lista) {
    // Duas chamas largas de fundo, quatro línguas no meio e o miolo claro.
    const chamas = ['fundo t20g-coz-chama-f1', 'fundo t20g-coz-chama-f2', 'l1', 'l2', 'l3', 'l4', 'miolo']
      .map((c) => `<span class="t20g-coz-chama t20g-coz-chama-${c}"></span>`).join('');
    const fagulhas = [1, 2, 3, 4, 5].map((n) => `<span class="t20g-coz-fagulha t20g-coz-fagulha-${n}"></span>`).join('');
    const vapor = [1, 2, 3].map((n) => `<span class="t20g-coz-vapor t20g-coz-vapor-${n}"></span>`).join('');
    return `<section class="t20g-coz-fogao">
        <div class="t20g-coz-lousa">${lista}</div>
        <div class="t20g-coz-faixa" aria-hidden="true">
          <div class="t20g-coz-panela">${vapor}</div>
          <div class="t20g-coz-ganchos"></div>
        </div>
        <div class="t20g-coz-chapa" aria-hidden="true"></div>
        <div class="t20g-coz-fornalha" aria-hidden="true">
          <div class="t20g-coz-boca">
            <div class="t20g-coz-fogo"><span class="t20g-coz-nucleo"></span>${chamas}${fagulhas}</div>
            <div class="t20g-coz-lenha"></div>
            <div class="t20g-coz-brasas"></div>
          </div>
        </div>
        <div class="t20g-coz-soleira" aria-hidden="true"></div>
      </section>`;
  }

  /**
   * Miolo da lousa: o título e a lista. Com a Culinária Avançada, o título
   * vira duas abas de giz, Cardápio e Feira.
   */
  htmlDaLousa() {
    const e = this.estado;
    if (!avancada()) e.aba = 'cardapio';
    const aba = (id, icone, rotulo) => `<button type="button" role="tab" data-acao="aba" data-aba="${id}"
        aria-selected="${e.aba === id}" class="${e.aba === id ? 'ativo' : ''}"><i class="fa-solid ${icone}"></i> ${esc(rotulo)}</button>`;
    const titulo = avancada()
      ? `<header class="t20g-coz-lousa-titulo t20g-coz-abas" role="tablist">
          ${aba('cardapio', 'fa-utensils', t('CozinhaCardapio'))}${aba('feira', 'fa-basket-shopping', t('CozinhaFeira'))}</header>`
      : `<header class="t20g-coz-lousa-titulo"><i class="fa-solid fa-utensils"></i> ${esc(t('CozinhaCardapio'))}</header>`;
    return `<div class="t20g-coz-lousa-miolo" data-slot="lista" data-aba="${e.aba}">
        ${titulo}
        ${e.aba === 'feira' ? this.htmlDaFeira() : this.htmlDoCardapio()}
      </div>`;
  }

  /** A Feira: os ingredientes da Tabela 4-7 para o cozinheiro comprar. */
  htmlDaFeira() {
    const ator = game.actors.get(this.estado.cozinheiro);
    if (!ator) return `<div class="t20g-cozinha-lista"><p class="t20g-coz-vazio">${esc(t('CozinhaFeiraSemCozinheiro'))}</p></div>`;
    const estoque = estoqueDeIngredientes(ator);
    const pede = this.gasto()?.ingredientes ?? {};
    const faltam = ingredientesQueFaltam(pede, estoque);
    const precoFalta = precoNaFeira(faltam);
    const itens = Object.entries(INGREDIENTES).map(([nome, preco]) => {
      const tem = estoque[nome] ?? 0;
      const precisa = pede[nome] ?? 0;
      const marca = precisa ? (tem >= precisa ? 'receita' : 'receita falta') : '';
      return `<li class="${marca}">
        <img src="${esc(iconeDoIngrediente(nome))}" alt="">
        <div class="t20g-coz-item">
          <div class="t20g-cozinha-nome">${esc(nome)}</div>
          <div class="t20g-cozinha-meta"><span>T$ ${tibares(preco)}</span><span>${esc(t('CozinhaFeiraTem', { n: tem }))}</span>
            ${precisa ? `<span class="t20g-coz-feira-pede">${esc(t('CozinhaFeiraReceita', { n: precisa }))}</span>` : ''}</div>
        </div>
        <div class="t20g-coz-feira-compra">
          <input type="number" min="1" max="99" step="1" value="${Math.max(1, precisa - tem)}" data-qtd-ingrediente="${esc(nome)}"
            aria-label="${esc(t('CozinhaFeiraQtd'))}">
          <button type="button" data-acao="comprar" data-ingrediente="${esc(nome)}" data-tooltip="${esc(t('CozinhaFeiraComprar'))}"
            aria-label="${esc(`${t('CozinhaFeiraComprar')} ${nome}`)}"><i class="fa-solid fa-cart-plus"></i></button>
        </div>
      </li>`;
    }).join('');
    const receita = Object.keys(pede).length
      ? (precoFalta
        ? `<button type="button" class="t20g-coz-feira-falta" data-acao="comprarFalta"><i class="fa-solid fa-basket-shopping"></i> ${esc(t('CozinhaFeiraFalta', { preco: tibares(precoFalta) }))}</button>`
        : `<p class="t20g-coz-feira-ok"><i class="fa-solid fa-circle-check"></i> ${esc(t('CozinhaFeiraTemTudo', { nome: ator.name }))}</p>`)
      : '';
    return `<div class="t20g-cozinha-lista t20g-coz-feira">
        <div class="t20g-coz-feira-bolsa"><i class="fa-solid fa-sack-dollar"></i> ${esc(t('CozinhaFeiraBolsa', { nome: ator.name }))}
          <strong>T$ ${tibares(bolsa(ator))}</strong></div>
        ${receita}
        <ul>${itens}</ul>
        <p class="t20g-coz-feira-dica">${esc(t('CozinhaFeiraDica'))}</p>
      </div>`;
  }

  htmlDoCardapio() {
    const e = this.estado;
    const busca = e.busca.toLowerCase();
    const disponiveis = todosOsPratos();
    // Filtro da lousa: sem nada marcado, tudo; marcado, o que bate com qualquer marca.
    const passaFiltro = (p) => !e.filtros.length || e.filtros.some((f) => (f === 'avancada' ? p.avancada : p.fonte === f));
    const lista = disponiveis.filter((p) => passaFiltro(p) && (!busca || p.nome.toLowerCase().includes(busca)
      || p.efeitos.some((ef) => texto(ef).toLowerCase().includes(busca))));
    const itens = lista.map((p) => `<li data-prato="${esc(p.id)}" class="${e.pratos.includes(p.id) ? 'ativo' : ''}">
        <img src="${esc(p.icone || ICONE_PADRAO)}" alt="">
        <div class="t20g-coz-item">
          <div class="t20g-cozinha-nome">${esc(p.nome)}${p.fonte === 'custom' ? ` <i class="fa-solid fa-pen-ruler" data-tooltip="${esc(t('CozinhaPersonalizado'))}"></i>` : ''}</div>
          <div class="t20g-cozinha-beneficio">${esc(p.efeitos.map(texto).join('; '))}</div>
          <div class="t20g-cozinha-meta"><span>CD ${p.cd}</span><span>T$ ${p.custo}</span>${p.preco ? `<span>${esc(t('CozinhaPrecoPronto', { preco: p.preco }))}</span>` : ''}
            ${NOMES_FONTE[p.fonte] ? `<span class="t20g-coz-fonte" data-tooltip="${esc(NOMES_FONTE[p.fonte])}">${esc(p.fonte)}</span>` : ''}
            ${p.deus ? `<span class="t20g-coz-deus" data-tooltip="${esc(t('CozinhaSoDevotos', { deus: p.deus }))}"><i class="fa-solid fa-hands-praying"></i> ${esc(p.deus)}</span>` : ''}
            ${p.nota ? `<span class="t20g-coz-nota" data-tooltip="${esc(p.nota)}"><i class="fa-solid fa-circle-info"></i></span>` : ''}</div>
        </div>
        <div class="t20g-coz-item-acoes">
          <a data-acao="segundo" data-prato="${esc(p.id)}" data-tooltip="${esc(t('CozinhaSegundo'))}"><i class="fa-solid fa-plus"></i></a>
          ${p.fonte === 'custom' && game.user.isGM ? `<a data-acao="editar" data-prato="${esc(p.id)}" data-tooltip="${esc(t('CozinhaEditar'))}"><i class="fa-solid fa-pen"></i></a>` : ''}
          ${p.fonte === 'custom' && game.user.isGM ? `<a data-acao="apagar" data-prato="${esc(p.id)}" data-tooltip="${esc(t('CozinhaApagar'))}"><i class="fa-solid fa-trash"></i></a>` : ''}
        </div>
      </li>`).join('');
    return `<div class="t20g-cozinha-lista">
        <div class="t20g-coz-busca-linha">
          <label class="t20g-coz-busca"><i class="fa-solid fa-magnifying-glass"></i>
            <input type="search" data-campo-estado="busca" value="${esc(e.busca)}" placeholder="${esc(t('CozinhaBuscar'))}"></label>
          <button type="button" class="t20g-coz-filtro-botao ${e.filtros.length ? 'ativo' : ''}" data-acao="filtros"
            aria-expanded="${e.verFiltros}" data-tooltip="${esc(t('CozinhaFiltrar'))}"><i class="fa-solid fa-filter"></i>${e.filtros.length ? `<span>${e.filtros.length}</span>` : ''}</button>
        </div>
        ${e.verFiltros ? this.htmlDosFiltros(disponiveis) : ''}
        ${itens ? `<ul>${itens}</ul>` : `<p class="t20g-coz-vazio">${esc(t('CozinhaVazio'))}</p>`}
      </div>`;
  }

  /** Painel do filtro: livros que têm prato na lista, os criados na mesa e a Culinária Avançada. */
  htmlDosFiltros(disponiveis) {
    const e = this.estado;
    const conta = (f) => disponiveis.filter((p) => (f === 'avancada' ? p.avancada : p.fonte === f)).length;
    const opcao = (f, rotulo) => {
      const n = conta(f);
      return n ? `<label class="t20g-coz-filtro"><input type="checkbox" data-filtro="${f}" ${e.filtros.includes(f) ? 'checked' : ''}>
        <span>${esc(rotulo)}</span><small>${n}</small></label>` : '';
    };
    const livros = [...Object.entries(NOMES_FONTE).map(([f, nome]) => opcao(f, nome)), opcao('custom', t('CozinhaPersonalizados'))].join('');
    const regra = opcao('avancada', t('CozinhaFiltroAvancada'));
    return `<div class="t20g-coz-filtros">
        <div class="t20g-coz-filtros-titulo">${esc(t('CozinhaFiltroLivros'))}</div>
        <div class="t20g-coz-filtros-grade">${livros}</div>
        ${regra ? `<div class="t20g-coz-filtros-titulo">${esc(t('CozinhaFiltroRegra'))}</div><div class="t20g-coz-filtros-grade">${regra}</div>` : ''}
        <div class="t20g-coz-filtros-rodape">
          <span>${esc(t('CozinhaFiltroDica'))}</span>
          ${e.filtros.length ? `<a data-acao="limparFiltros"><i class="fa-solid fa-eraser"></i> ${esc(t('CozinhaFiltroLimpar'))}</a>` : ''}
        </div>
      </div>`;
  }

  htmlDasMelhorias(lista) {
    const marcadas = this.estado.melhorias;
    return lista.map((m) => `<label class="t20g-cozinha-melhoria" data-tooltip="${esc(`${m.dica} (${m.fonte})`)}">
        <input type="checkbox" data-melhoria="${m.id}" ${marcadas.includes(m.id) ? 'checked' : ''}> <span>${esc(nomeDaMelhoria(m))}</span></label>`).join('');
  }

  htmlDoPreparo(r) {
    const e = this.estado;
    const nomes = nomesPericias();
    const opcoesPrato = (sel, vazio) => `${vazio ? `<option value="">${esc(t('CozinhaNenhum'))}</option>` : ''}
      ${todosOsPratos().map((p) => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}
      <option value="__criador" ${sel === '__criador' ? 'selected' : ''}>${esc(t('CozinhaDoCriador'))}</option>`;

    const comuns = melhoriasDisponiveis().filter((m) => !ehMonstruoso(m));
    const monstruosos = melhoriasDisponiveis().filter(ehMonstruoso);
    const qtdMonstruosos = monstruosos.filter((m) => e.melhorias.includes(m.id)).length;
    const abrirMonstruosos = e.verMonstruosos ?? qtdMonstruosos > 0;

    const linhasCriador = e.criador.efeitos.map((ef, i) => `<div class="t20g-cozinha-criador-linha" data-i="${i}">
        <select data-campo="tipo">${TIPOS_CRIADOR.map((tp) => `<option value="${tp}" ${tp === ef.tipo ? 'selected' : ''}>${esc(t(`CozinhaTipo.${tp}`))}</option>`).join('')}</select>
        ${ef.tipo === 'pericia' ? `<select data-campo="chave">${Object.entries(nomes).map(([k, n]) => `<option value="${k}" ${k === ef.chave ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` : ''}
        ${['dano', 'ataque'].includes(ef.tipo) ? `<select data-campo="alvo">${['cac', 'ad', 'mag'].filter((a) => ef.tipo === 'dano' || a !== 'mag').map((a) => `<option value="${a}" ${a === ef.alvo ? 'selected' : ''}>${esc(t(`CozinhaAlvo.${a}`))}</option>`).join('')}</select>` : ''}
        ${ef.tipo === 'dado' ? `<input type="text" data-campo="dado" value="${esc(ef.dado ?? '1d4')}" size="4">` : ''}
        ${['dado', 'texto'].includes(ef.tipo) ? `<input type="text" data-campo="texto" value="${esc(ef.texto ?? '')}" placeholder="${esc(t('CozinhaTextoDica'))}">` : `<input type="number" data-campo="valor" value="${Number(ef.valor) || 0}" step="${ef.tipo === 'deslocamento' ? 1.5 : 1}">`}
        <a data-acao="removerEfeito" data-i="${i}"><i class="fa-solid fa-trash"></i></a>
      </div>`).join('');

    const teste = e.teste && r ? (e.teste.total >= r.cd ? 'ok' : 'falha') : null;

    return `<div class="t20g-cozinha-preparo" data-slot="preparo">
        <article class="t20g-coz-ficha">
          <h3 class="t20g-coz-ficha-titulo"><i class="fa-solid fa-scroll"></i> ${esc(t('CozinhaReceita'))}</h3>
          <div class="t20g-coz-campos">
            ${Array.from({ length: this.espacos() }, (_, i) => `<label>${esc(i ? t('CozinhaPratoN', { n: i + 1 }) : t('CozinhaPrato1'))}</label>
              <select data-espaco="${i}">${opcoesPrato(e.pratos[i] ?? '', i > 0)}</select>`).join('')}
          </div>
          <div class="t20g-coz-subtitulo" data-tooltip="${esc(t('CozinhaCombinarDica'))}">${esc(t('CozinhaCombinar'))} <i class="fa-solid fa-circle-question"></i></div>
          <div class="t20g-coz-temperos">
            ${COMBINACOES.map((c) => `<label class="t20g-cozinha-melhoria">
              <input type="checkbox" data-combinacao="${c.id}" ${e.combinacoes.includes(c.id) ? 'checked' : ''}> <span>${esc(c.nome)}</span></label>`).join('')}
          </div>
        </article>

        ${r ? `<article class="t20g-coz-ficha t20g-coz-pronto">
          <header>
            <img src="${esc(r.icone)}" alt="">
            <div><span class="t20g-coz-rotulo">${esc(t('CozinhaPratoPronto'))}</span><strong>${esc(r.nome)}</strong></div>
          </header>
          <ul class="t20g-coz-efeitos">${r.efeitos.map((ef) => `<li>${esc(texto(ef))}</li>`).join('')}</ul>
          <div class="t20g-coz-selos">
            <span><i class="fa-solid fa-bullseye"></i> CD ${r.cd}</span>
            <span><i class="fa-solid fa-coins"></i> ${esc(t('CozinhaSeloCusto', { custo: r.custo }))}</span>
            <span><i class="fa-solid fa-hourglass-half"></i> ${esc(t('CozinhaSeloDias', { dias: r.dias }))}</span>
          </div>
          ${this.htmlDosIngredientes()}
          ${teste ? `<div class="t20g-cozinha-teste ${teste}"><i class="fa-solid ${teste === 'ok' ? 'fa-circle-check' : 'fa-circle-xmark'}"></i>
            ${esc(t(teste === 'ok' ? 'CozinhaTesteOk' : 'CozinhaTesteFalha', { total: e.teste.total, cd: r.cd, nome: e.teste.nome }))}</div>` : ''}
        </article>` : ''}

        <article class="t20g-coz-ficha">
          <h3 class="t20g-coz-ficha-titulo"><i class="fa-solid fa-mortar-pestle"></i> ${esc(t('CozinhaMelhorias'))}</h3>
          <div class="t20g-coz-temperos">${this.htmlDasMelhorias(comuns)}</div>
          <label class="t20g-coz-numero">${esc(t('CozinhaPatamar'))} <input type="number" min="1" max="4" data-campo-estado="patamar" value="${e.patamar}"></label>
          <details class="t20g-coz-grupo" data-detalhe="verMonstruosos" ${abrirMonstruosos ? 'open' : ''}>
            <summary><i class="fa-solid fa-dragon"></i> ${esc(t('CozinhaMonstruosos'))}
              ${qtdMonstruosos ? `<span class="t20g-coz-contagem">${esc(t('CozinhaMarcados', { n: qtdMonstruosos }))}</span>` : ''}</summary>
            <div class="t20g-coz-temperos">${this.htmlDasMelhorias(monstruosos)}</div>
            <label class="t20g-coz-numero">${esc(t('CozinhaPoderes'))} <input type="number" min="1" max="10" data-campo-estado="poderes" value="${e.poderes}"></label>
          </details>
        </article>

        <details class="t20g-coz-ficha t20g-cozinha-criador" data-detalhe="verCriador" ${e.verCriador || e.pratos.includes('__criador') ? 'open' : ''}>
          <summary class="t20g-coz-ficha-titulo"><i class="fa-solid fa-pen-ruler"></i> ${esc(t('CozinhaCriador'))}
            <a class="t20g-coz-info" data-acao="ajudaCriador" data-tooltip="${esc(t('CozinhaAjuda.botao'))}" aria-label="${esc(t('CozinhaAjuda.botao'))}"><i class="fa-solid fa-circle-info"></i></a></summary>
          <div class="t20g-coz-criador-topo">
            <a class="t20g-coz-icone" data-acao="icone" data-tooltip="${esc(t('CozinhaIcone'))}"><img src="${esc(e.criador.icone || ICONE_PADRAO)}" alt=""></a>
            <div class="t20g-coz-campos">
              <label>${esc(t('CozinhaNome'))}</label><input type="text" data-criador="nome" value="${esc(e.criador.nome)}">
            </div>
          </div>
          <div class="t20g-cozinha-numeros">
            <label>CD <input type="number" data-criador="cd" value="${Number(e.criador.cd) || 15}"></label>
            <label>T$ <input type="number" data-criador="custo" value="${Number(e.criador.custo) || 0}"></label>
          </div>
          ${linhasCriador}
          <div class="t20g-cozinha-botoes">
            <button type="button" data-acao="novoEfeito"><i class="fa-solid fa-plus"></i> ${esc(t('CozinhaNovoEfeito'))}</button>
            <button type="button" data-acao="usarCriador"><i class="fa-solid fa-check"></i> ${esc(t('CozinhaUsar'))}</button>
            ${game.user.isGM ? `<button type="button" data-acao="salvarCriador"><i class="fa-solid fa-floppy-disk"></i> ${esc(t('CozinhaSalvar'))}</button>` : ''}
          </div>
        </details>
      </div>`;
  }

  /**
   * Ingredientes do preparo na ficha do prato, com quanto o cozinheiro tem de
   * cada um (Culinária Avançada).
   */
  htmlDosIngredientes() {
    const gasto = this.gasto();
    if (!gasto) return '';
    const ator = game.actors.get(this.estado.cozinheiro);
    const estoque = estoqueDeIngredientes(ator);
    const desconta = descontar();
    const chips = Object.entries(gasto.ingredientes).map(([nome, precisa]) => {
      const tem = estoque[nome] ?? 0;
      const estado = tem >= precisa ? 'ok' : 'falta';
      return `<li class="${desconta ? estado : ''}" data-tooltip="${esc(t('CozinhaIngredienteTem', { nome: ator?.name ?? '', tem, precisa }))}">
          <img src="${esc(iconeDoIngrediente(nome))}" alt=""> ${precisa > 1 ? `${precisa}× ` : ''}${esc(nome)}
          ${desconta ? `<small>${Math.min(tem, precisa)}/${precisa}</small>` : ''}</li>`;
    }).join('');
    return `<div class="t20g-coz-ingredientes">
        <span class="t20g-coz-rotulo">${esc(t('CozinhaIngredientes'))}</span>
        ${chips ? `<ul>${chips}</ul>` : ''}
        ${gasto.dinheiro > 0 ? `<p>${esc(t('CozinhaDinheiroExtra', { valor: tibares(gasto.dinheiro) }))}</p>` : ''}
        ${desconta ? '' : `<p class="t20g-coz-nao-desconta"><i class="fa-solid fa-circle-info"></i> ${esc(t('CozinhaNaoDesconta'))}</p>`}
      </div>`;
  }

  htmlDoBalcao(cozinheiros) {
    const e = this.estado;
    const opcaoDescontar = avancada()
      ? `<label class="t20g-coz-descontar" data-tooltip="${esc(t('CozinhaDescontarDica'))}">
          <input type="checkbox" data-descontar ${descontar() ? 'checked' : ''}> <span>${esc(t('CozinhaDescontar'))}</span></label>`
      : '';
    return `<div class="t20g-coz-balcao" data-slot="balcao">
        <div class="t20g-coz-balcao-quem">
          <label class="t20g-coz-cozinheiro"><span>${esc(t('CozinhaCozinheiro'))}</span>
            <select data-campo-estado="cozinheiro">
              ${cozinheiros.map((a) => `<option value="${a.id}" ${a.id === e.cozinheiro ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
          ${opcaoDescontar}
        </div>
        <div class="t20g-cozinha-botoes">
          <button type="button" data-acao="rolar"><i class="fa-solid fa-dice-d20"></i> ${esc(t('CozinhaRolar'))}</button>
          <button type="button" class="t20g-coz-servir" data-acao="postar"><i class="fa-solid fa-bell-concierge"></i> ${esc(t('CozinhaPostar'))}</button>
        </div>
      </div>`;
  }

  async _renderHTML() {
    const e = this.estado;
    const cozinheiros = game.actors.filter((a) => a.type === 'character' && a.isOwner);
    if (!e.cozinheiro && cozinheiros.length) e.cozinheiro = (game.user.character ?? cozinheiros[0]).id;
    const div = document.createElement('div');
    div.className = 't20g-cozinha-corpo';
    div.innerHTML = `${this.htmlDoFogao(this.htmlDaLousa())}
      <section class="t20g-coz-bancada">
        ${this.htmlDoPreparo(this.resultado())}
        ${this.htmlDoBalcao(cozinheiros)}
      </section>`;
    return div;
  }

  _replaceHTML(resultado, conteudo) {
    const foco = document.activeElement?.dataset?.campoEstado;
    const atual = conteudo.querySelector('.t20g-cozinha-corpo');
    if (atual) {
      // Troca só os blocos dinâmicos: o fogão (e o fogo) continuam onde estão.
      const rolagem = {
        aba: atual.querySelector('[data-slot="lista"]')?.dataset.aba,
        lista: atual.querySelector('.t20g-cozinha-lista ul')?.scrollTop ?? 0,
        preparo: atual.querySelector('.t20g-cozinha-preparo')?.scrollTop ?? 0
      };
      for (const novo of resultado.querySelectorAll('[data-slot]')) {
        atual.querySelector(`[data-slot="${novo.dataset.slot}"]`)?.replaceWith(novo);
      }
      // Trocou de aba (cardápio ↔ feira): a lista nova começa do topo.
      const ul = atual.querySelector('.t20g-cozinha-lista ul');
      if (ul && atual.querySelector('[data-slot="lista"]')?.dataset.aba === rolagem.aba) ul.scrollTop = rolagem.lista;
      const preparo = atual.querySelector('.t20g-cozinha-preparo');
      if (preparo) preparo.scrollTop = rolagem.preparo;
    } else {
      conteudo.replaceChildren(resultado);
    }

    const e = this.estado;
    conteudo.querySelectorAll('[data-campo-estado]').forEach((el) => el.addEventListener(el.type === 'search' ? 'input' : 'change', () => {
      const campo = el.dataset.campoEstado;
      e[campo] = el.type === 'number' ? Number(el.value) || 1 : el.value;
      if (campo !== 'busca') e.teste = null;
      this.render();
    }));
    if (foco === 'busca') {
      const busca = conteudo.querySelector('[data-campo-estado="busca"]');
      busca?.focus();
      busca?.setSelectionRange(busca.value.length, busca.value.length);
    }
    conteudo.querySelectorAll('details[data-detalhe]').forEach((el) => el.addEventListener('toggle', () => {
      e[el.dataset.detalhe] = el.open;
    }));
    conteudo.querySelectorAll('[data-combinacao]').forEach((el) => el.addEventListener('change', () => {
      const id = el.dataset.combinacao;
      e.combinacoes = el.checked ? [...new Set([...e.combinacoes, id])] : e.combinacoes.filter((c) => c !== id);
      this.ajustarPratos();
      e.teste = null;
      this.render();
    }));
    conteudo.querySelectorAll('[data-espaco]').forEach((el) => el.addEventListener('change', () => {
      e.pratos[Number(el.dataset.espaco)] = el.value;
      e.teste = null;
      this.render();
    }));
    conteudo.querySelectorAll('[data-filtro]').forEach((el) => el.addEventListener('change', () => {
      const f = el.dataset.filtro;
      e.filtros = el.checked ? [...new Set([...e.filtros, f])] : e.filtros.filter((x) => x !== f);
      this.render();
    }));
    conteudo.querySelectorAll('[data-melhoria]').forEach((el) => el.addEventListener('change', () => {
      e.melhorias = el.checked ? [...new Set([...e.melhorias, el.dataset.melhoria])] : e.melhorias.filter((m) => m !== el.dataset.melhoria);
      e.teste = null;
      this.render();
    }));
    conteudo.querySelectorAll('li[data-prato]').forEach((el) => el.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-acao]')) return;
      e.pratos[0] = el.dataset.prato;
      e.teste = null;
      this.render();
    }));
    conteudo.querySelector('[data-descontar]')?.addEventListener('change', async (ev) => {
      await game.settings.set(MODULE_ID, SETTING_DESCONTAR, ev.currentTarget.checked);
      this.render();
    });
    // Enter na quantidade da Feira compra, como clicar no carrinho.
    conteudo.querySelectorAll('[data-qtd-ingrediente]').forEach((el) => el.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      this.agir({ acao: 'comprar', ingrediente: el.dataset.qtdIngrediente }).catch((err) => console.error(`${MODULE_ID} | Feira`, err));
    }));
    conteudo.querySelectorAll('[data-criador]').forEach((el) => el.addEventListener('change', () => {
      e.criador[el.dataset.criador] = el.value;
      this.render();
    }));
    conteudo.querySelectorAll('.t20g-cozinha-criador-linha').forEach((linha) => linha.querySelectorAll('[data-campo]').forEach((el) => el.addEventListener('change', () => {
      const ef = e.criador.efeitos[Number(linha.dataset.i)];
      const campo = el.dataset.campo;
      ef[campo] = el.type === 'number' ? Number(el.value) || 0 : el.value;
      if (campo === 'tipo') Object.assign(ef, { chave: 'perc', alvo: 'cac', valor: ef.valor ?? 2, dado: '1d4', texto: ef.texto ?? '' });
      this.render();
    })));
    conteudo.querySelectorAll('[data-acao]').forEach((el) => el.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.agir(el.dataset).catch((err) => console.error(`${MODULE_ID} | Cozinha`, err));
    }));
  }

  async agir({ acao, prato, i, aba, ingrediente }) {
    const e = this.estado;
    switch (acao) {
      case 'aba': e.aba = aba === 'feira' ? 'feira' : 'cardapio'; e.verFiltros = false; break;
      case 'comprar': {
        const ator = game.actors.get(e.cozinheiro);
        const campo = this.element?.querySelector(`[data-qtd-ingrediente="${CSS.escape(ingrediente ?? '')}"]`);
        const qtd = Math.max(1, Math.min(99, Math.floor(Number(campo?.value) || 1)));
        if (!ator) return ui.notifications.warn(t('CozinhaFeiraSemCozinheiro'));
        await comprarIngredientes(ator, { [ingrediente]: qtd });
        break;
      }
      case 'comprarFalta': {
        const ator = game.actors.get(e.cozinheiro);
        if (!ator) return ui.notifications.warn(t('CozinhaFeiraSemCozinheiro'));
        await comprarIngredientes(ator, ingredientesQueFaltam(this.gasto()?.ingredientes ?? {}, estoqueDeIngredientes(ator)));
        break;
      }
      case 'segundo': {
        // Próximo espaço livre; sem espaço, falta marcar um poder de juntar.
        const livre = Array.from({ length: this.espacos() }, (_, j) => j).find((j) => j > 0 && !e.pratos[j]);
        if (livre === undefined) return ui.notifications.warn(t('CozinhaSemEspaco'));
        e.pratos[livre] = prato;
        break;
      }
      case 'novoEfeito': e.criador.efeitos.push({ tipo: 'pericia', chave: 'perc', valor: 2 }); break;
      case 'removerEfeito': e.criador.efeitos.splice(Number(i), 1); break;
      case 'usarCriador': e.pratos[0] = '__criador'; break;
      case 'filtros': e.verFiltros = !e.verFiltros; break;
      case 'ajudaCriador': return ajudaDoCriador();
      case 'limparFiltros': e.filtros = []; break;
      case 'icone': {
        const Picker = foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
        new Picker({
          type: 'image',
          current: e.criador.icone || ICONE_PADRAO,
          callback: (caminho) => { e.criador.icone = caminho; this.render(); }
        }).render(true);
        return;
      }
      case 'apagar':
        await game.settings.set(MODULE_ID, SETTING_PRATOS, pratosPersonalizados().filter((p) => p.id !== prato));
        e.pratos = e.pratos.map((id) => (id === prato ? '' : id));
        this.ajustarPratos();
        break;
      case 'editar': {
        const salvo = pratosPersonalizados().find((p) => p.id === prato);
        if (!salvo) return;
        e.criador = {
          nome: salvo.nome, cd: salvo.cd, custo: salvo.custo, icone: salvo.icone || ICONE_PADRAO,
          efeitos: foundry.utils.deepClone(salvo.efeitos ?? []), editando: salvo.id
        };
        e.pratos[0] = '__criador';
        e.verCriador = true;
        break;
      }
      case 'salvarCriador': {
        const editando = e.criador.editando && pratosPersonalizados().some((p) => p.id === e.criador.editando);
        const novo = { ...this.pratoDoCriador(), id: editando ? e.criador.editando : `custom-${foundry.utils.randomID(8)}` };
        delete novo.fonte;
        const lista = editando
          ? pratosPersonalizados().map((p) => (p.id === novo.id ? novo : p))
          : [...pratosPersonalizados(), novo];
        await game.settings.set(MODULE_ID, SETTING_PRATOS, lista);
        e.criador.editando = novo.id;
        e.pratos[0] = novo.id;
        ui.notifications.info(t(editando ? 'CozinhaAtualizado' : 'CozinhaSalvo', { nome: novo.nome }));
        break;
      }
      case 'rolar': {
        const ator = game.actors.get(e.cozinheiro);
        const pericia = oficioDeCozinheiro(ator);
        if (!ator || !pericia) return ui.notifications.warn(t('CozinhaSemOficio'));
        // Cada teste é um preparo: os ingredientes saem mesmo se o prato não sair.
        // Confere (e compra o que falta) antes; desconta só se a rolagem aconteceu.
        const gasto = descontar() ? await this.conferirIngredientes(ator) : null;
        if (descontar() && this.gasto() && !gasto) break;
        const total = totalDaRolagem(await ator.rollPericia(pericia, { event: new MouseEvent('click'), message: true }));
        if (total !== null) {
          if (gasto && !await this.descontarGasto(ator, gasto)) break;
          e.teste = { total, nome: ator.name };
        }
        break;
      }
      case 'postar': await this.postar(); break;
      default: return;
    }
    this.render();
  }

  async postar() {
    const r = this.resultado();
    if (!r) return;
    const e = this.estado;
    const cozinheiro = game.actors.get(e.cozinheiro);
    const teste = e.teste;
    // Serviu sem rolar (ou mudou a receita depois do teste): o preparo gasta agora.
    if (descontar() && this.gasto() && e.gastoFeito?.assinatura !== this.assinatura()) {
      if (!cozinheiro) return ui.notifications.warn(t('CozinhaFeiraSemCozinheiro'));
      const gasto = await this.conferirIngredientes(cozinheiro);
      if (!gasto || !await this.descontarGasto(cozinheiro, gasto)) return this.render();
    }
    const gastou = e.gastoFeito?.assinatura === this.assinatura() ? textoDoGasto(e.gastoFeito.gasto) : '';
    // Postado, o preparo acabou: servir de novo é cozinhar de novo.
    e.gastoFeito = null;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: cozinheiro }),
      content: `<div class="t20g-prato-chat">
          <header><img src="${esc(r.icone)}" alt=""><h3>${esc(r.nome)}</h3></header>
          <ul>${r.efeitos.map((ef) => `<li>${esc(texto(ef))}</li>`).join('')}</ul>
          <div class="t20g-prato-meta">${esc(t('CozinhaChatMeta', { dias: r.dias }))}${teste ? ` · ${esc(t('CozinhaChatTeste', { total: teste.total, cd: r.cd }))}` : ''}${gastou ? ` · ${esc(t('CozinhaChatGastos', { lista: gastou }))}` : ''}</div>
          <button type="button" class="t20g-prato-comer"><i class="fa-solid fa-utensils"></i> ${esc(t('CozinhaComer'))}</button>
        </div>`,
      flags: { [MODULE_ID]: { [FLAG_PRATO]: { nome: r.nome, icone: r.icone, efeitos: r.efeitos, dias: r.dias } } }
    });
  }
}

/**
 * Janela de ajuda do criador de pratos: o que cada tipo de efeito faz (o que
 * entra na ficha sozinho e o que só fica descrito), como as melhorias mexem
 * nos números e as marcas {n:}, {d:} e {m:} do texto livre.
 */
function ajudaDoCriador() {
  const a = (chave) => t(`CozinhaAjuda.${chave}`);
  const tipos = TIPOS_CRIADOR.map((tipo) => `<li><strong>${esc(t(`CozinhaTipo.${tipo}`))}</strong> ${esc(a(`tipos.${tipo}`))}</li>`).join('');
  const marca = (m) => `<li><code>${esc(a(`marcas.${m}.codigo`))}</code> ${esc(a(`marcas.${m}.texto`))}</li>`;
  return foundry.applications.api.DialogV2.prompt({
    window: { title: a('titulo'), icon: 'fa-solid fa-circle-info' },
    classes: ['t20g-coz-ajuda'],
    position: { width: 560 },
    content: `<p>${esc(a('intro'))}</p>
      <h4><i class="fa-solid fa-list"></i> ${esc(a('tiposTitulo'))}</h4>
      <ul>${tipos}</ul>
      <h4><i class="fa-solid fa-mortar-pestle"></i> ${esc(a('melhoriasTitulo'))}</h4>
      <p>${esc(a('melhorias'))}</p>
      <h4><i class="fa-solid fa-hashtag"></i> ${esc(a('marcasTitulo'))}</h4>
      <p>${esc(a('marcasIntro'))}</p>
      <ul>${['n', 'd', 'm'].map(marca).join('')}</ul>
      <p class="hint">${esc(a('marcasSem'))}</p>`,
    ok: { label: a('ok'), icon: 'fa-solid fa-check' },
    rejectClose: false
  }).catch(() => null);
}

let painel = null;
export function abrirCozinha() {
  painel ??= new PainelCozinha();
  return painel.render({ force: true });
}

/* Inventário ou dinheiro do cozinheiro mudou (compra, ficha, outro jogador):
   a Feira e a ficha do prato mostram as quantidades novas. */
const reRenderizar = foundry.utils.debounce(() => { if (painel?.rendered) painel.render(); }, 150);
const doCozinheiro = (ator) => !!ator && painel?.rendered && ator.id === painel.estado.cozinheiro;
for (const gancho of ['createItem', 'updateItem', 'deleteItem']) {
  Hooks.on(gancho, (item) => { if (doCozinheiro(item.parent)) reRenderizar(); });
}
Hooks.on('updateActor', (ator, mudancas) => { if (mudancas?.system?.dinheiro && doCozinheiro(ator)) reRenderizar(); });

/* ─── Comer ──────────────────────────────────────────────────────────────── */

function comensal() {
  return canvas?.tokens?.controlled?.[0]?.actor ?? game.user.character ?? null;
}

/**
 * Pergunta o que o prato deixa escolher (atributo do Banquete, habilidade do
 * Bolo do Panteão). Devolve os efeitos com as escolhas gravadas, ou null se
 * quem come cancelou.
 */
async function escolherAntesDeComer(ator, efeitos) {
  const pendentes = escolhasPendentes(efeitos);
  if (!pendentes.length) return efeitos;
  const atributos = nomesAtributos();
  const habilidades = [...new Set(ator.items
    .filter((i) => ['poder', 'magia'].includes(i.type) && Number(i.system?.ativacao?.custo) > 0)
    .map((i) => i.name))].sort((a, b) => a.localeCompare(b));
  const campo = (p) => {
    const nome = `escolha${p.indice}`;
    if (p.tipo === 'atributo') {
      return `<div class="form-group"><label>${esc(t('CozinhaEscolhaAtributo'))}</label>
        <select name="${nome}">${Object.entries(atributos).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></div>`;
    }
    return `<div class="form-group"><label>${esc(t('CozinhaEscolhaHabilidade'))}</label>
      ${habilidades.length
        ? `<select name="${nome}">${habilidades.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select>`
        : `<input type="text" name="${nome}" placeholder="${esc(t('CozinhaSemHabilidade'))}">`}</div>`;
  };
  const escolhas = await foundry.applications.api.DialogV2.prompt({
    window: { title: t('CozinhaEscolhaTitulo'), icon: 'fa-solid fa-utensils' },
    content: pendentes.map(campo).join(''),
    ok: {
      label: t('CozinhaComer'),
      icon: 'fa-solid fa-utensils',
      callback: (_ev, botao) => Object.fromEntries(pendentes.map((p) => [p.indice, botao.form.elements[`escolha${p.indice}`]?.value?.trim()]))
    },
    rejectClose: false
  }).catch(() => null);
  if (!escolhas) return null;
  return aplicarEscolhas(efeitos, escolhas);
}

async function comer(prato) {
  const ator = comensal();
  if (!ator) return ui.notifications.warn(t('CozinhaSemComensal'));
  if (!ator.isOwner) return ui.notifications.warn(t('CozinhaSemPermissao', { nome: ator.name }));
  const efeitos = await escolherAntesDeComer(ator, prato.efeitos ?? []);
  if (!efeitos) return;
  const limite = ator.items.some((i) => /^bom de garfo\b/i.test(i.name?.trim() ?? '')) ? 2 : 1;
  const atuais = ator.effects.filter((ef) => ef.getFlag(MODULE_ID, FLAG_PRATO));
  if (atuais.length >= limite) {
    const trocar = await foundry.applications.api.DialogV2.confirm({
      window: { title: t('CozinhaTrocarTitulo') },
      content: `<p>${esc(t('CozinhaTrocar', { nome: ator.name, prato: atuais[0].name }))}</p>`,
      rejectClose: false
    }).catch(() => false);
    if (!trocar) return;
    await atuais[0].delete();
  }
  const descricao = efeitos.map((ef) => `<p>${esc(texto(ef))}</p>`).join('');
  await ator.createEmbeddedDocuments('ActiveEffect', [{
    name: t('CozinhaEfeitoNome', { nome: prato.nome }),
    img: prato.icone || ICONE_PADRAO,
    description: descricao,
    changes: mudancasDoEfeito(efeitos),
    duration: { seconds: 86400 * (Number(prato.dias) || 1), startTime: game.time.worldTime },
    flags: { [MODULE_ID]: { [FLAG_PRATO]: true } }
  }]);
  const pv = efeitos.find((ef) => ef.tipo === 'pvTemp')?.valor ?? 0;
  const pm = efeitos.find((ef) => ef.tipo === 'pmTemp')?.valor ?? 0;
  const mudancas = {};
  // Temporários não se somam: fica o maior.
  if (pv) mudancas['system.attributes.pv.temp'] = Math.max(Number(ator.system?.attributes?.pv?.temp) || 0, pv);
  if (pm) mudancas['system.attributes.pm.temp'] = Math.max(Number(ator.system?.attributes?.pm?.temp) || 0, pm);
  if (Object.keys(mudancas).length) await ator.update(mudancas);
  ui.notifications.info(t('CozinhaComeu', { nome: ator.name, prato: prato.nome }));
}

Hooks.on('renderChatMessageHTML', (message, html) => {
  const prato = message.getFlag?.(MODULE_ID, FLAG_PRATO);
  if (!prato) return;
  const raiz = html?.querySelector ? html : html?.[0];
  raiz?.querySelector('.t20g-prato-comer')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    comer(prato).catch((err) => console.error(`${MODULE_ID} | Comer prato`, err));
  });
});

/* ─── Botão nos controles ────────────────────────────────────────────────── */

Hooks.on('getSceneControlButtons', (controles) => {
  if (!ativo()) return;
  const tokens = controles.tokens;
  if (!tokens?.tools) return;
  tokens.tools['t20g-cozinha'] = {
    name: 't20g-cozinha',
    order: Object.keys(tokens.tools).length + 10,
    title: 'T20HaydGMTools.CozinhaTitulo',
    icon: 'fa-solid fa-utensils',
    button: true,
    // Só onChange: o v13 chama onChange E o onClick quando os dois existem.
    onChange: () => abrirCozinha()
  };
});

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, SETTING, {
    name: 'T20HaydGMTools.SettingCulinariaName',
    hint: 'T20HaydGMTools.SettingCulinariaHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true,
    onChange: () => ui.controls?.render({ reset: true })
  });
  game.settings.register(MODULE_ID, SETTING_PRATOS, {
    scope: 'world', config: false, type: Array, default: [],
    onChange: () => foundry.applications.instances?.get('t20g-cozinha')?.render()
  });
  game.settings.register(MODULE_ID, SETTING_DESCONTAR, {
    scope: 'client', config: false, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, SETTING_AVANCADA, {
    name: 'T20HaydGMTools.SettingCulinariaAvancadaName',
    hint: 'T20HaydGMTools.SettingCulinariaAvancadaHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: false,
    onChange: () => foundry.applications.instances?.get('t20g-cozinha')?.render()
  });
});
