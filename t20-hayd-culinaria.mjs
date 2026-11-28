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
 * Visual: a janela é uma cozinha (styles/cozinha.css, assets/cozinha/). À
 * esquerda, o fogão de tijolos com o cardápio numa lousa e a fornalha acesa;
 * à direita, as fichas de receita pregadas na parede e o balcão embaixo. O
 * fogão é montado uma vez só: os renders seguintes trocam apenas os blocos
 * marcados com `data-slot`, para o fogo não reiniciar e a rolagem não pular.
 *
 * Regras em scripts/culinaria/.
 */

import { COMBINACOES, ICONE_PADRAO, MELHORIAS, PRATOS } from './scripts/culinaria/dados.mjs';
import {
  aplicarEscolhas, aplicarMelhorias, cdECusto, consolidarTemporarios, diasDeDuracao, escolhasPendentes, juntarEfeitos,
  mudancasDoEfeito, pratosDisponiveis, pratosPermitidos, textoDoEfeito
} from './scripts/culinaria/regras.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING = 'culinaria';
const SETTING_PRATOS = 'culinariaPratos';
const SETTING_AVANCADA = 'culinariaAvancada';
const FLAG_PRATO = 'prato';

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
    cozinheiro: '', teste: null, verMonstruosos: null, verCriador: false,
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

  resultado() {
    this.ajustarPratos();
    const usados = this.estado.pratos.slice(0, this.espacos()).filter(Boolean).map((id) => this.pratoPorId(id)).filter(Boolean);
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
        <div class="t20g-coz-lousa">
          <header class="t20g-coz-lousa-titulo"><i class="fa-solid fa-utensils"></i> ${esc(t('CozinhaCardapio'))}</header>
          ${lista}
        </div>
        <div class="t20g-coz-faixa" aria-hidden="true">
          <div class="t20g-coz-panela">${vapor}</div>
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

  htmlDaLista() {
    const e = this.estado;
    const busca = e.busca.toLowerCase();
    const lista = todosOsPratos().filter((p) => !busca || p.nome.toLowerCase().includes(busca)
      || p.efeitos.some((ef) => texto(ef).toLowerCase().includes(busca)));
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
    return `<div class="t20g-cozinha-lista" data-slot="lista">
        <label class="t20g-coz-busca"><i class="fa-solid fa-magnifying-glass"></i>
          <input type="search" data-campo-estado="busca" value="${esc(e.busca)}" placeholder="${esc(t('CozinhaBuscar'))}"></label>
        ${itens ? `<ul>${itens}</ul>` : `<p class="t20g-coz-vazio">${esc(t('CozinhaVazio'))}</p>`}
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

    // O varal mora dentro da área que rola: é peça da parede como as fichas,
    // e as pontas dos utensílios descem por cima da primeira ficha.
    return `<div class="t20g-cozinha-preparo" data-slot="preparo">
        <div class="t20g-coz-varal" aria-hidden="true"></div>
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
          ${teste ? `<div class="t20g-cozinha-teste ${teste}"><i class="fa-solid ${teste === 'ok' ? 'fa-circle-check' : 'fa-circle-xmark'}"></i>
            ${esc(t(teste === 'ok' ? 'CozinhaTesteOk' : 'CozinhaTesteFalha', { total: e.teste.total, cd: r.cd, nome: e.teste.nome }))}</div>` : ''}
        </article>` : ''}

        <details class="t20g-coz-ficha t20g-cozinha-criador" data-detalhe="verCriador" ${e.verCriador || e.pratos.includes('__criador') ? 'open' : ''}>
          <summary class="t20g-coz-ficha-titulo"><i class="fa-solid fa-pen-ruler"></i> ${esc(t('CozinhaCriador'))}</summary>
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

  htmlDoBalcao(cozinheiros) {
    const e = this.estado;
    return `<div class="t20g-coz-balcao" data-slot="balcao">
        <label class="t20g-coz-cozinheiro"><span>${esc(t('CozinhaCozinheiro'))}</span>
          <select data-campo-estado="cozinheiro">
            ${cozinheiros.map((a) => `<option value="${a.id}" ${a.id === e.cozinheiro ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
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
    div.innerHTML = `${this.htmlDoFogao(this.htmlDaLista())}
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
        lista: atual.querySelector('.t20g-cozinha-lista ul')?.scrollTop ?? 0,
        preparo: atual.querySelector('.t20g-cozinha-preparo')?.scrollTop ?? 0
      };
      for (const novo of resultado.querySelectorAll('[data-slot]')) {
        atual.querySelector(`[data-slot="${novo.dataset.slot}"]`)?.replaceWith(novo);
      }
      const ul = atual.querySelector('.t20g-cozinha-lista ul');
      if (ul) ul.scrollTop = rolagem.lista;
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

  async agir({ acao, prato, i }) {
    const e = this.estado;
    switch (acao) {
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
        const total = totalDaRolagem(await ator.rollPericia(pericia, { event: new MouseEvent('click'), message: true }));
        if (total !== null) e.teste = { total, nome: ator.name };
        break;
      }
      case 'postar': return this.postar();
      default: return;
    }
    this.render();
  }

  async postar() {
    const r = this.resultado();
    if (!r) return;
    const cozinheiro = game.actors.get(this.estado.cozinheiro);
    const teste = this.estado.teste;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: cozinheiro }),
      content: `<div class="t20g-prato-chat">
          <header><img src="${esc(r.icone)}" alt=""><h3>${esc(r.nome)}</h3></header>
          <ul>${r.efeitos.map((ef) => `<li>${esc(texto(ef))}</li>`).join('')}</ul>
          <div class="t20g-prato-meta">${esc(t('CozinhaChatMeta', { dias: r.dias }))}${teste ? ` · ${esc(t('CozinhaChatTeste', { total: teste.total, cd: r.cd }))}` : ''}</div>
          <button type="button" class="t20g-prato-comer"><i class="fa-solid fa-utensils"></i> ${esc(t('CozinhaComer'))}</button>
        </div>`,
      flags: { [MODULE_ID]: { [FLAG_PRATO]: { nome: r.nome, icone: r.icone, efeitos: r.efeitos, dias: r.dias } } }
    });
  }
}

let painel = null;
export function abrirCozinha() {
  painel ??= new PainelCozinha();
  return painel.render({ force: true });
}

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
    default: false,
    onChange: () => ui.controls?.render?.()
  });
  game.settings.register(MODULE_ID, SETTING_PRATOS, {
    scope: 'world', config: false, type: Array, default: [],
    onChange: () => foundry.applications.instances?.get('t20g-cozinha')?.render()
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
