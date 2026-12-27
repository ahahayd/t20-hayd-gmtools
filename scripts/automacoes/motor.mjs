/**
 * t20-hayd-gmtools | Automações de poderes
 *
 * Poderes com funcionamento específico que o sistema não automatiza. O botão
 * "Automação" no topo da ficha do item escolhe qual comportamento aquele item
 * terá; o módulo cuida do resto (efeitos de uso, botões no chat, contadores).
 *
 * Automações com contador (ex.: Sangue dos Inimigos) mantêm um Efeito Ativo
 * "de uso" na ficha do ator, com o valor acumulado no nome e nas mudanças —
 * assim o bônus aparece pronto na janela de rolagem de ataques e do poder.
 */

import {
  MODULE_ID,
  automacoesAtivas,
  souResponsavelPeloAtor,
  podeControlar,
  rolandoDoCartao,
  souGmAtivo
} from './runtime.mjs';
import { IndiceAtoresAutomacoes } from './indice-atores.mjs';
import { atalhoDeMenu } from '../atalho-menu.mjs';
import { AUTOMACOES } from './catalogo.mjs';
import {
  idAutomacao,
  definicaoDe,
  valorContador,
  automacoesPara,
  rotuloTipo
} from './estado.mjs';
import { registrarHooksAutomacoes } from './hooks.mjs';
import {
  efeitoPorChave, efeitosPorChave, efeitoEmDia, textoDasMudancas, descricaoDeUso,
  criarEfeitoDoPoder, efeitosLegadosNoAtor
} from './efeitos.mjs';
import { ehV14, paraOSistema, mudancasV14, opcoesDeRoll, apagarChave, usoDe } from '../versao.mjs';
import { criarBotao } from './ui.mjs';
import { aura as auras } from './aura/index.mjs';
import { engenhocas } from './engenhocas/index.mjs';
import { venenos } from './venenos/index.mjs';
import { configurarModelo, limparModelo } from './aura/modelo-ui.mjs';
import { danoContinuo } from './dano-continuo/index.mjs';
import { amizade, FLAG_AMIZADE } from './amizade/index.mjs';
import { escriba } from './escriba-arcano.mjs';
import {
  grimorio, marcarMagiaNaoPreparada, injetarAvisoNaoPreparada, marcarMagiaNova,
  aoMudarMagia, antesDeMudarMagia, garantirPreparo, injetarNaFichaDoSistema
} from './grimorio-mago.mjs';
import { ocultarContagemDe } from './segredos.mjs';
import { sugerirAutomacoes, normalizarNome } from './sugestao.mjs';
import { abrirDistribuicao } from './seta-infalivel.mjs';
import { recebeBonus, somarNaRolagem } from './bonus-no-cartao.mjs';
import { estadoDoAtaque, rolagemDeAtaque } from '../ataque.mjs';
import { alvosNoLugarDaSelecao, testesCitados, passouNoTeste } from './resistencia.mjs';
import { encaixes } from './encaixes.mjs';
import {
  GP_CARREGADO,
  GP_SEQUENCIAL,
  passoSequencial,
  GP_EFEITOS,
  GP_ELEMENTOS,
  GP_ALCANCES,
  rotuloDano,
  rotuloAlcance
} from './golpe-pessoal/catalogo.mjs';
import {
  idCombateAtual,
  historicoDoCombate,
  contagemNaRodada,
  criarEntrada,
  criarEntradaValor
} from './combinacoes/historico.mjs';
import {
  marcaAplicacao,
  normalizarRegistroCondicoes,
  aplicacaoExpirada
} from './combinacoes/duracao.mjs';
import {
  normalizarEstudo,
  bonusDoEstudo,
  registrarEstudo,
  desfazerEstudo
} from './estudar-adversario.mjs';
import * as ocultarUso from '../janela-uso-ocultar.mjs';
import { envolverMetodo } from '../envolver.mjs';
import { registrarConfiguracaoDica, sugestaoPendente } from './dica-automacao.mjs';
import {
  PROGRESSAO_MARCA,
  nivelDaMarca,
  aumentosDisponiveis,
  normalizarConfig,
  normalizarMarca,
  dadoDaMarca,
  formulaDaMarca,
  bonusDeEspreitar,
  bonusDePontoFraco,
  aplicarPassosNasPartes,
  indiceDaMarca
} from './marca-da-presa.mjs';

const { DialogV2 } = foundry.applications.api;

/** Flag no ITEM: id da automação escolhida. */
const FLAG_AUTOMACAO = 'automacao';
/** Flag no ITEM: valor acumulado do contador. */
const FLAG_CONTADOR = 'contador';
/** Flag no EFEITO do ator: id do item que o originou. */
const FLAG_ORIGEM = 'automacaoOrigem';
/** Flag no ITEM: o uso suspenso foi usado e vale até o próximo turno (Combate Defensivo). */
const FLAG_USO_ATIVO = 'usoAtivo';

/* ─── Catálogo de automações ─────────────────────────────────────────────── */

/**
 * Cada automação descreve para quais tipos de item serve e, quando é do tipo
 * "contador", como o bônus vira mudanças no efeito de uso.
 *
 * contador.limite(ator) → teto do acumulado (null = sem teto)
 * contador.changes(n)   → mudanças do Efeito Ativo para o valor n
 * contador.alvos        → flags tormenta20 que definem onde o efeito aparece
 *                         (attack = rolagens de arma, power = poderes, ...)
 */
/**
 * Efeito de uso que este item mantém (ou undefined): dentro do próprio poder
 * no v14, na ficha do ator no v13.
 */
function efeitoDoItem(item) {
  const lista = ehV14() ? item.effects : item.actor?.effects;
  return lista?.find((ef) => ef.getFlag(MODULE_ID, FLAG_ORIGEM) === item.id);
}

/**
 * Todos os efeitos mantidos por um item — o principal e os extras. No v14
 * moram no poder e, se sobrou algum do formato antigo, também na ficha.
 */
function efeitosDoItem(ator, itemId) {
  const daChave = (ef) => {
    const chave = ef.getFlag(MODULE_ID, FLAG_ORIGEM);
    return chave === itemId || (typeof chave === 'string' && chave.startsWith(`${itemId}:`));
  };
  const lista = ehV14()
    ? [...(ator?.items?.get(itemId)?.effects ?? []), ...(ator?.effects ?? [])]
    : [...(ator?.effects ?? [])];
  return lista.filter(daChave);
}

/** "Sequência +2: +2 no ataque, +2 no dano.": o que o efeito de uso diz no v14. */
function textoDoContador(def, valor) {
  return `${def.contador.rotulo ?? 'Contador'} +${valor}: ${textoDasMudancas(def.contador.changes(valor))}.`;
}

/**
 * Cria, atualiza ou remove o efeito de uso conforme o contador do item.
 * Contador zerado (ou automação desligada) remove o efeito.
 */
async function sincronizarEfeito(item) {
  const ator = item.actor;
  if (!ator) return;

  const def = definicaoDe(item);

  // Combinações têm sincronização própria (contagem por oponente)
  if (def?.combinacao) return sincronizarCombinacoes(ator);
  // O Golpe Pessoal monta os efeitos a partir do golpe salvo no item
  if (def?.golpe) return sincronizarGolpe(item);
  // A marca depende da presa mirada; os de uso suspenso, só do poder
  if (def?.marca || def?.espreitar || def?.pontoFraco) return sincronizarMarca(ator);
  if (def?.usoSuspenso) return sincronizarUsoSuspenso(item);
  if (def?.amizade) return amizade.sincronizar(ator);

  const valor = valorContador(item);
  const efeito = efeitoDoItem(item);

  if (!def?.contador || valor <= 0) {
    if (efeito) await efeito.delete();
    return;
  }

  // v14 (padrão do Tormenta20 1.6): título = nome do poder; a descrição diz
  // o que o efeito faz (é ela que aparece na janela de uso e no chat).
  const dados = {
    name: ehV14() ? item.name : `${item.name}: +${valor}`,
    img: item.img,
    ...(ehV14() ? {
      description: descricaoDeUso(textoDoContador(def, valor))
    } : {}),
    disabled: false,
    changes: def.contador.changes(valor),
    flags: {
      tormenta20: { onuse: true, custo: '0', ...def.contador.alvos },
      [MODULE_ID]: { [FLAG_ORIGEM]: item.id }
    }
  };

  if (efeito) {
    if (!efeitoEmDia(efeito, dados)) await efeito.update(paraOSistema(dados));
  } else {
    await criarEfeitoDoPoder(item, dados);
  }
}

/**
 * Ajusta o contador (delta) ou zera (delta === null), respeitando o limite.
 * O efeito de uso é sincronizado em seguida.
 *
 * `message`: o cartão em que a pessoa clicou. Em contadores retroativos, um
 * cartão de ataque recebe o bônus na hora (ver corrigirCartaoDoContador).
 */
async function ajustarContador(item, delta, message = null) {
  const def = definicaoDe(item);
  // Ações com teto por cena usam o contador só para guardar a contagem: zerar pode
  if (!def?.contador && !(delta === null && def?.acao?.limiteCena)) return;

  const atual = valorContador(item);
  let novo;
  if (delta === null) {
    novo = 0;
  } else {
    const limite = def.contador.limite?.(item.actor);
    const teto = Number.isFinite(limite) ? limite : Infinity;
    novo = Math.min(Math.max(atual + delta, 0), teto);
    if (novo === atual) {
      const aviso = delta > 0
        ? game.i18n.format('T20HaydGMTools.AutoNoLimite', {
          nome: def.nome, valor: teto, limite: def.contador.limiteTexto ?? 'sem limite'
        })
        : game.i18n.format('T20HaydGMTools.AutoNoMinimo', { nome: def.nome });
      return ui.notifications.info(aviso);
    }
  }
  if (novo === atual) return;

  // O cartão vai nas opções da gravação: o hook de `updateItem` roda em todos
  // os clientes, e quem corrige a mensagem é o responsável por ela.
  const noCartao = delta !== null && def?.contador?.retroativo && rolagemDeAtaque(message);
  await item.update(
    { [`flags.${MODULE_ID}.${FLAG_CONTADOR}`]: novo },
    noCartao ? { t20gCartao: { mensagem: message.id, antes: atual } } : {}
  );
  await sincronizarEfeito(item);
}

/** Define diretamente um contador comum e mantém efeito/chat sincronizados. */
async function definirContador(item, valor) {
  const def = definicaoDe(item);
  if (!def?.contador) return false;

  const limite = def.contador.limite?.(item.actor);
  const teto = Number.isFinite(limite) ? Math.max(0, Math.trunc(limite)) : Infinity;
  const novo = Math.min(Math.max(Math.trunc(Number(valor) || 0), 0), teto);
  if (novo === valorContador(item)) return false;

  await item.setFlag(MODULE_ID, FLAG_CONTADOR, novo);
  await sincronizarEfeito(item);
  atualizarRotulos(item);
  return true;
}

/* ─── Botão e diálogo na ficha do item ───────────────────────────────────── */

/** Diálogo de escolha da automação para um item. */
export async function abrirDialogoAutomacao(item) {
  const disponiveis = automacoesPara(item);
  const atual = idAutomacao(item);

  if (!disponiveis.length) {
    // O botão aparece em todo item; quando ainda não há automação para o tipo,
    // explica em vez de abrir um seletor vazio.
    return DialogV2.prompt({
      window: { title: game.i18n.localize('T20HaydGMTools.AutoTitulo'), icon: 'fa-solid fa-wand-magic-sparkles' },
      position: { width: 420 },
      content: `<div class="t20g-auto-dialogo">
        <p>${game.i18n.format('T20HaydGMTools.AutoSemOpcoes', { tipo: rotuloTipo(item) })}</p>
        <p class="notes">${game.i18n.localize('T20HaydGMTools.AutoSemOpcoesDica')}</p>
      </div>`,
      ok: { label: game.i18n.localize('T20HaydGMTools.AutoEntendi'), icon: 'fa-solid fa-check' },
      rejectClose: false
    }).catch(() => null);
  }

  // O nome do item quase sempre é o do poder que se quer automatizar; o que
  // casar vai para um grupo próprio no topo, para não caçar na lista inteira.
  const sugeridas = sugerirAutomacoes(item.name, disponiveis);
  const sugeridasIds = new Set(sugeridas.map((a) => a.id));

  // Sem automação salva, a sugestão já vem marcada: no caso mais comum, abrir
  // e salvar basta.
  const marcado = atual ?? sugeridas[0]?.id ?? '';

  const rotuloDaCategoria = (id) => {
    const cat = CATEGORIAS.find((c) => c.id === id);
    return cat ? game.i18n.localize(cat.rotulo) : '';
  };

  /**
   * Uma linha por automação. `data-busca` já vem normalizado (sem acento, sem
   * caixa) para o filtro ser uma comparação simples, e inclui a classe: digitar
   * "paladino" acha as três auras.
   */
  const linha = (a) => `
    <label class="t20g-auto-item" data-busca="${normalizarNome(`${a.nome} ${rotuloDaCategoria(a.categoria)}`)}">
      <input type="radio" name="automacao" value="${a.id}" ${marcado === a.id ? 'checked' : ''}>
      <i class="${a.icone ?? 'fa-solid fa-wand-magic-sparkles'}"></i>
      <span class="t20g-auto-nome">${a.nome}</span>
      <span class="t20g-auto-como notes">${a.comoUsar ?? ''}</span>
    </label>`;

  const grupo = (rotulo, lista) => (lista.length
    ? `<div class="t20g-auto-grupo"><h4>${rotulo}</h4>${lista.map(linha).join('')}</div>`
    : '');

  const fora = (a) => !sugeridasIds.has(a.id);
  const categorizadas = new Set(CATEGORIAS.map((c) => c.id));

  const grupos = [
    grupo(game.i18n.localize('T20HaydGMTools.AutoSugeridas'), sugeridas),
    ...CATEGORIAS.map((c) => grupo(
      game.i18n.localize(c.rotulo),
      disponiveis.filter((a) => a.categoria === c.id && fora(a))
    )),
    // Categoria nova no catálogo sem entrada em CATEGORIAS não pode sumir daqui
    grupo(game.i18n.localize('T20HaydGMTools.AutoDemais'),
      disponiveis.filter((a) => !categorizadas.has(a.categoria) && fora(a)))
  ].join('');

  const escolha = await DialogV2.wait({
    window: { title: game.i18n.localize('T20HaydGMTools.AutoTitulo'), icon: 'fa-solid fa-wand-magic-sparkles' },
    position: { width: 420 },
    content: `
      <div class="t20g-auto-dialogo">
        <p class="notes">${game.i18n.localize('T20HaydGMTools.AutoAjuda')}</p>
        <div class="t20g-auto-busca">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="search" name="busca" autocomplete="off"
            placeholder="${game.i18n.localize('T20HaydGMTools.AutoBuscar')}">
          <span class="t20g-auto-contagem"></span>
        </div>
        <div class="t20g-auto-lista">
          ${grupos}
          <p class="t20g-auto-vazio notes" hidden>${game.i18n.localize('T20HaydGMTools.AutoBuscaVazia')}</p>
        </div>
        <label class="t20g-auto-item t20g-auto-nenhuma">
          <input type="radio" name="automacao" value="" ${marcado ? '' : 'checked'}>
          <i class="fa-solid fa-ban"></i>
          <span class="t20g-auto-nome">${game.i18n.localize('T20HaydGMTools.AutoNenhuma')}</span>
        </label>
      </div>`,
    buttons: [
      {
        action: 'salvar',
        label: game.i18n.localize('T20HaydGMTools.AutoSalvar'),
        icon: 'fa-solid fa-check',
        default: true,
        callback: (ev, botao) => botao.form.elements.automacao.value
      },
      { action: 'cancelar', label: game.i18n.localize('T20HaydGMTools.AutoCancelar'), icon: 'fa-solid fa-xmark' }
    ],
    render: (ev, dialogo) => {
      const el = dialogo.element;
      const busca = el.querySelector('input[name="busca"]');
      const itens = [...el.querySelectorAll('.t20g-auto-lista .t20g-auto-item')];
      const gruposEl = [...el.querySelectorAll('.t20g-auto-grupo')];
      const vazio = el.querySelector('.t20g-auto-vazio');
      const contagem = el.querySelector('.t20g-auto-contagem');
      const todos = [...itens, el.querySelector('.t20g-auto-nenhuma')];

      const marcarSelecionado = () => {
        for (const item of todos) {
          item.classList.toggle('t20g-selecionado', !!item.querySelector('input')?.checked);
        }
      };

      const filtrar = () => {
        const termo = normalizarNome(busca.value);
        let visiveis = 0;
        for (const item of itens) {
          const cabe = !termo || item.dataset.busca.includes(termo);
          item.hidden = !cabe;
          if (cabe) visiveis += 1;
        }
        // Título de grupo sem nenhuma linha visível só ocupa espaço
        for (const g of gruposEl) g.hidden = !g.querySelector('.t20g-auto-item:not([hidden])');
        vazio.hidden = visiveis > 0;
        contagem.textContent = game.i18n.format('T20HaydGMTools.AutoContagem',
          { n: visiveis, total: itens.length });
      };

      busca.addEventListener('input', filtrar);
      busca.addEventListener('keydown', (evento) => {
        if (evento.key !== 'Enter') return;
        // Enter marca o primeiro da lista filtrada em vez de salvar: quem
        // digitou já mirou nele, e salvar aqui gravaria a escolha anterior.
        evento.preventDefault();
        const primeiro = itens.find((i) => !i.hidden)?.querySelector('input');
        if (primeiro) { primeiro.checked = true; marcarSelecionado(); }
      });
      el.addEventListener('change', marcarSelecionado);

      filtrar();
      marcarSelecionado();
      busca.focus();

      // Abrir já com a escolha atual à vista, mesmo lá embaixo na lista
      el.querySelector('.t20g-auto-lista .t20g-selecionado')
        ?.scrollIntoView({ block: 'center' });
    },
    rejectClose: false
  });

  if (typeof escolha !== 'string') return; // cancelado

  // Veneno: sem dano e duração não há o que ligar. Escolher de novo o veneno
  // já ligado é como se edita a configuração dele.
  if (AUTOMACOES[escolha]?.veneno && !(await venenos.configurar(item))) return;
  // Modelo de Aura: mesmo esquema — escolher de novo abre o montador.
  if (AUTOMACOES[escolha]?.auraModelo && !(await configurarModelo(item))) return;
  // Modelo de dano contínuo: idem.
  if (AUTOMACOES[escolha]?.danoContinuoModelo && !(await danoContinuo.configurar(item))) return;

  if (escolha === (atual ?? '')) return;   // sem mudança

  if (!escolha) {
    // Desligar: remove todos os efeitos mantidos e limpa o contador
    for (const ef of efeitosDoItem(item.actor, item.id)) await ef.delete();
    await item.unsetFlag(MODULE_ID, FLAG_AUTOMACAO);
    await item.unsetFlag(MODULE_ID, FLAG_CONTADOR);
    await item.unsetFlag(MODULE_ID, FLAG_GOLPE);
    await item.unsetFlag(MODULE_ID, FLAG_USO_ATIVO);
    await item.unsetFlag(MODULE_ID, FLAG_AMIZADE);
    await venenos.limparConfig(item);
    await limparModelo(item);
    await danoContinuo.limparConfig(item);
    await danoContinuo.aoPerderItem(item, game.user.id);
    // Sem nenhuma Marca da Presa automatizada, as presas marcadas perdem o
    // sentido (e o Mestre tira os efeitos visuais delas).
    if (item.actor && !poderesDeMarca(item.actor).length && item.actor.getFlag(MODULE_ID, FLAG_MARCA)) {
      await item.actor.unsetFlag(MODULE_ID, FLAG_MARCA);
    }
    // O Espreitar vive da marca: sem ela, o bônus sai da ficha.
    if (poderesDeEspreitar(item.actor).length || poderesDePontoFraco(item.actor).length) await sincronizarMarca(item.actor);
    engenhocas.agendarSincronizacao(item.actor);
    return ui.notifications.info(game.i18n.localize('T20HaydGMTools.AutoRemovida'));
  }

  await gravarAutomacao(item, escolha);
  ui.notifications.info(
    game.i18n.format('T20HaydGMTools.AutoAplicada', { nome: AUTOMACOES[escolha].nome })
  );

  // Automações que substituem a mecânica do poder oferecem apagar os efeitos
  // que vieram no próprio item (passivos e de uso do compêndio).
  await sugerirApagarEfeitosOriginais(item, AUTOMACOES[escolha]);

  // O Golpe Pessoal não faz nada até ser montado — já abre o construtor
  if (AUTOMACOES[escolha].golpe && !golpeDoItem(item)) await abrirConstrutorGolpe(item);
}

/** Grava a automação no item e monta o que ela mantém na ficha. */
async function gravarAutomacao(item, id) {
  await item.setFlag(MODULE_ID, FLAG_AUTOMACAO, id);
  await sincronizarEfeito(item);
  engenhocas.agendarSincronizacao(item.actor);
}

/** Automações que só ligam depois de configuradas, no diálogo de sempre. */
const configuraAntes = (def) => !!(def.veneno || def.auraModelo || def.danoContinuoModelo);

/**
 * Liga, em cada item, a automação que bate com o nome dele. Item que já tem
 * automação fica como está, então repetir não muda nada.
 *
 * As perguntas vêm depois, com tudo já ligado: uma só para os efeitos
 * originais de todos os poderes, e o diálogo próprio de cada um que pede
 * escolha. Devolve quantas automações foram ligadas.
 */
export async function ligarSugeridas(itens) {
  const ligados = [];
  const comEscolha = [];
  for (const item of itens) {
    const def = sugestaoPendente(item);
    if (!def) continue;
    if (configuraAntes(def)) { comEscolha.push(item); continue; }
    try {
      await gravarAutomacao(item, def.id);
      ligados.push(item);
    } catch (err) {
      console.error(`${MODULE_ID} | Falha ao ligar a automação de ${item.name}`, err);
      ui.notifications.error(game.i18n.format('T20HaydGMTools.Varredura.Falhou', { nome: item.name }));
    }
  }
  if (ligados.length) {
    ui.notifications.info(ligados.length === 1
      ? game.i18n.format('T20HaydGMTools.AutoAplicada', { nome: definicaoDe(ligados[0]).nome })
      : game.i18n.format('T20HaydGMTools.Varredura.Ligadas', { n: ligados.length }));
  }

  await oferecerApagarOriginais(ligados.filter((item) => definicaoDe(item)?.apagarEfeitos));
  for (const item of ligados) {
    if (definicaoDe(item)?.golpe && !golpeDoItem(item)) await abrirConstrutorGolpe(item);
  }
  let total = ligados.length;
  for (const item of comEscolha) {
    await abrirDialogoAutomacao(item);
    if (idAutomacao(item)) total += 1;
  }
  return total;
}

/**
 * Oferece apagar os Efeitos Ativos do próprio item (os que vieram do compêndio:
 * passivos e "de uso") quando a automação ligada já cuida dessa mecânica —
 * mantê-los junto costuma duplicar ou conflitar o bônus.
 *
 * Sempre opt-in: mostra a lista e só apaga se o usuário confirmar. Não toca nos
 * efeitos que o módulo cria na ficha do ator (esses são geridos por
 * sincronizarEfeito e vivem no ator, não no item).
 */
async function sugerirApagarEfeitosOriginais(item, def) {
  if (!def?.apagarEfeitos) return;
  await oferecerApagarOriginais([item]);
}

/** Efeitos que vieram com o poder: os do próprio item e as cópias na ficha. */
export function efeitosOriginais(item) {
  // v13: o Tormenta20 1.5 liga o legacyTransferral, então criar o item copiou
  // os efeitos "transfer" dele para a ficha do ator — e apagar os do item não
  // apaga essas cópias. Elas entram na mesma lista (as do módulo, não).
  const copias = ehV14() ? [] : [...(item.actor?.effects ?? [])].filter((ef) =>
    ef.origin === item.uuid && !ef.getFlag(MODULE_ID, FLAG_ORIGEM));
  // v14: os efeitos de uso da própria automação moram dentro do poder e já
  // foram criados neste ponto — eles não são "originais".
  const efeitos = [...(item.effects ?? [])].filter((ef) => !ef.getFlag(MODULE_ID, FLAG_ORIGEM));
  return { efeitos, copias };
}

/**
 * A pergunta em si. Com um poder, a lista dos efeitos dele; com vários, uma
 * pergunta só, com uma caixa por poder para poupar os que devem ficar.
 */
export async function oferecerApagarOriginais(itens) {
  const grupos = itens.map((item) => ({ item, ...efeitosOriginais(item) }))
    .filter((g) => g.efeitos.length || g.copias.length);
  if (!grupos.length) return;
  const varios = grupos.length > 1;

  const nomeSeguro = (t) => foundry.utils.escapeHTML?.(String(t ?? '')) ?? String(t ?? '');
  // Linha igual aparece uma vez: no v13 a cópia da ficha repete o efeito do poder.
  const linhasDe = ({ efeitos, copias }) => [...new Set([...efeitos, ...copias]
    .map((ef) => {
      // v14: "de uso" mora em system.onuse; v13: flag tormenta20.onuse.
      const onuse = ehV14() ? ef.system?.onuse : ef.getFlag?.('tormenta20', 'onuse');
      const tag = onuse
        ? game.i18n.localize('T20HaydGMTools.AutoApagarTagUso')
        : game.i18n.localize('T20HaydGMTools.AutoApagarTagPassivo');
      return `<li><i class="fa-solid fa-bolt"></i> ${nomeSeguro(ef.name)} <span class="notes">(${tag})</span></li>`;
    }))].join('');
  const lista = varios
    ? `<div class="t20g-auto-poderes">${grupos.map((g) => `<label>
        <input type="checkbox" name="poder" value="${g.item.id}" checked>
        <img src="${nomeSeguro(g.item.img)}" alt=""><b>${nomeSeguro(g.item.name)}</b>
        <ul>${linhasDe(g)}</ul></label>`).join('')}</div>`
    : `<ul class="t20g-auto-efeitos">${linhasDe(grupos[0])}</ul>`;

  let marcados = null;
  const resposta = await DialogV2.wait({
    window: {
      title: game.i18n.localize('T20HaydGMTools.AutoApagarTitulo'),
      icon: 'fa-solid fa-broom'
    },
    position: { width: 460 },
    content: `
      <div class="t20g-auto-dialogo">
        <p>${varios ? game.i18n.localize('T20HaydGMTools.Varredura.ApagarVarios')
    : game.i18n.format('T20HaydGMTools.AutoApagarIntro', { nome: definicaoDe(grupos[0].item)?.nome ?? nomeSeguro(grupos[0].item.name) })}</p>
        ${lista}
        <p class="notes">${game.i18n.localize('T20HaydGMTools.AutoApagarDica')}</p>
      </div>`,
    buttons: [
      {
        action: 'apagar',
        label: game.i18n.localize('T20HaydGMTools.AutoApagarConfirmar'),
        icon: 'fa-solid fa-trash',
        default: true,
        callback: (ev, botao) => {
          marcados = varios
            ? new Set([...botao.form.querySelectorAll('[name="poder"]:checked')].map((el) => el.value))
            : null;
          return 'apagar';
        }
      },
      {
        action: 'manter',
        label: game.i18n.localize('T20HaydGMTools.AutoApagarManter'),
        icon: 'fa-solid fa-xmark'
      }
    ],
    rejectClose: false
  });

  if (resposta !== 'apagar') return;

  let apagados = 0;
  for (const { item } of grupos) {
    if (marcados && !marcados.has(item.id)) continue;
    // Lidos de novo: algum pode ter sumido com a pergunta aberta.
    const { efeitos, copias } = efeitosOriginais(item);
    if (efeitos.length) await item.deleteEmbeddedDocuments('ActiveEffect', efeitos.map((ef) => ef.id));
    if (copias.length) await item.actor.deleteEmbeddedDocuments('ActiveEffect', copias.map((ef) => ef.id));
    apagados += efeitos.length + copias.length;
  }
  if (apagados) ui.notifications.info(game.i18n.format('T20HaydGMTools.AutoApagados', { n: apagados }));
}

/* ─── Automações de ação (recuperação de recursos) ───────────────────────── */

/**
 * Executa a ação de uma automação: recupera PV/PM no ator e anuncia no chat.
 * Respeita os máximos da ficha — a mensagem informa o que de fato entrou.
 */
async function executarAcao(item) {
  const def = definicaoDe(item);
  const ator = item.actor;
  if (!def?.acao || !ator) return;

  const attrs = ator.system?.attributes ?? {};
  const recuperar = (chave, quanto) => {
    if (!quanto) return { ganho: 0 };
    const atual = Number(attrs[chave]?.value) || 0;
    const max = Number(attrs[chave]?.max);
    const novo = Number.isFinite(max) ? Math.min(atual + quanto, max) : atual + quanto;
    return { ganho: Math.max(0, novo - atual), novo };
  };

  const pv = recuperar('pv', def.acao.pv);
  const pm = recuperar('pm', def.acao.pm);

  // PM temporários não têm máximo na ficha; o teto, quando existe, é por cena
  // (Golpe Mágico) e a contagem fica no contador do próprio item.
  let pmTemp = 0;
  let limite = null;
  let naCena = 0;
  if (def.acao.pmTemp) {
    pmTemp = def.acao.pmTemp;
    if (def.acao.limiteCena) {
      limite = limiteDaAcao(item);
      naCena = valorContador(item);
      pmTemp = Math.max(0, Math.min(pmTemp, limite - naCena));
    }
  }

  const update = {};
  if (pv.ganho) update['system.attributes.pv.value'] = pv.novo;
  if (pm.ganho) update['system.attributes.pm.value'] = pm.novo;
  if (pmTemp) update['system.attributes.pm.temp'] = (Number(attrs.pm?.temp) || 0) + pmTemp;
  if (Object.keys(update).length) await ator.update(update);
  if (pmTemp && limite !== null) {
    naCena += pmTemp;
    await item.setFlag(MODULE_ID, FLAG_CONTADOR, naCena);
  }

  let texto;
  if (def.acao.pmTemp) {
    texto = pmTemp
      ? game.i18n.format('T20HaydGMTools.AutoRecebeuPmTemp', {
        ator: ator.name,
        valor: pmTemp,
        poder: item.name,
        cena: limite !== null
          ? ` (${game.i18n.format('T20HaydGMTools.AutoPmTempNaCena', { atual: naCena, limite })})`
          : ''
      })
      : game.i18n.format('T20HaydGMTools.AutoPmTempNoLimite', { ator: ator.name, poder: item.name, limite });
  } else {
    const partes = [];
    if (def.acao.pv) partes.push(`<b>${pv.ganho}</b> PV`);
    if (def.acao.pm) partes.push(`<b>${pm.ganho}</b> PM`);
    const nada = !pv.ganho && !pm.ganho;
    texto = game.i18n.format(nada ? 'T20HaydGMTools.AutoRecuperouNada' : 'T20HaydGMTools.AutoRecuperou', {
      ator: ator.name,
      valores: partes.join(' e '),
      poder: item.name
    });
  }

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: ator }),
    content: `<div class="t20g-auto-chat">
      <i class="${def.icone ?? 'fa-solid fa-bolt'}"></i>
      ${texto}
    </div>`
  });
}

/** Limite manual do teto por cena (0 = automático), gravado no poder. */
const FLAG_LIMITE_ACAO = 'limiteCena';

function limiteManualDaAcao(item) {
  return Math.max(0, Math.trunc(Number(item?.getFlag?.(MODULE_ID, FLAG_LIMITE_ACAO)) || 0));
}

/** Teto por cena: o valor manual de Gerenciar automações ou o automático do catálogo. */
function limiteDaAcao(item) {
  const def = definicaoDe(item);
  if (!def?.acao?.limiteCena) return null;
  return limiteManualDaAcao(item) || def.acao.limiteCena(item.actor);
}

/** Texto "x/limite PM nesta cena" das ações com teto por cena. */
function resumoPmTempCena(item) {
  const limite = limiteDaAcao(item);
  if (limite === null) return null;
  return game.i18n.format('T20HaydGMTools.AutoPmTempNaCena', {
    atual: valorContador(item),
    limite
  });
}

/* ─── Combinações Desarmadas (contagem por oponente) ─────────────────────── */

/** Flag no ATOR: { [tokenIdDoOponente]: [{ r: rodada, d: incremento }, ...] } */
const FLAG_COMBINACOES = 'combinacoes';

/** Poderes do ator que são Combinações (com efeito de uso). */
function poderesDeCombinacao(ator) {
  return ator?.items?.filter((i) => definicaoDe(i)?.combinacao) ?? [];
}

/**
 * Reaproveitado pelos caminhos quentes de alvo e turno. A lista só é
 * reconstruída quando um item muda ou quando a cena do canvas é trocada.
 */
const indiceCombinacoes = new IndiceAtoresAutomacoes(
  (ator) => poderesDeCombinacao(ator).length > 0
);

/** +2 se o ator tem Mestre das Combinações; senão +1. */
function incrementoDaContagem(ator) {
  const temMestre = ator?.items?.some((i) => definicaoDe(i)?.marcador === 'incremento2');
  return temMestre ? 2 : 1;
}

/** Rodada atual do combate (0 fora de combate — aí nada expira). */
function rodadaAtual() {
  return Number(game.combat?.round) || 0;
}

/** Combatente que representa o ator, inclusive quando ele vem de token não vinculado. */
function combatenteDoAtor(combate, ator) {
  if (!combate || !ator) return null;
  return [...(combate.combatants ?? [])].find((combatente) =>
    combatente.actor === ator
    || combatente.actor?.uuid === ator.uuid
    || combatente.actor?.id === ator.id
    || combatente.actorId === ator.id
    || combatente.token?.actor === ator
    || (ator.token?.id && combatente.tokenId === ator.token.id)
  ) ?? null;
}

/** Marca uma aplicação na posição atual da iniciativa de quem usou o poder. */
function marcaAplicacaoAtual(ator) {
  const combate = game.combat;
  return marcaAplicacao(idCombateAtual(), rodadaAtual(), {
    turno: Number.isFinite(Number(combate?.turn)) ? Number(combate.turn) : null,
    combatente: combatenteDoAtor(combate, ator)?.id ?? null
  });
}

/**
 * Tokens mirados pelo usuário (os oponentes da contagem).
 *
 * A contagem é individual por inimigo, então com mais de um alvo marcado cada
 * um é tratado separadamente — escolher "o primeiro" fazia o valor pular entre
 * oponentes conforme a ordem da seleção mudava.
 */
function alvosMirados() {
  return [...(game.user?.targets ?? [])].filter((t) => t?.id);
}

/** Flag na MENSAGEM: quem estava na mira de quem rolou. */
const FLAG_ALVOS = 'alvosDaRolagem';

/**
 * Guarda na mensagem os alvos de QUEM ROLOU, no momento em que ela nasce.
 *
 * Sem isto o cartão só conhece os alvos de QUEM OLHA: o Mestre abrindo o
 * ataque de um jogador via a própria seleção (quase sempre vazia) e não o
 * oponente que o jogador tinha mirado — a barra de Combinações/Estudo saía
 * "sem alvo" justamente para quem mais precisa da informação.
 *
 * Gravar no `preCreate` faz o dado nascer junto com a mensagem: chega pronto
 * em todos os clientes, sem uma segunda escrita e sem depender de quem estava
 * conectado na hora.
 *
 * Só os IDs são guardados — o nome é resolvido na hora de desenhar, para que
 * o metagame continue mandando em quem pode ler o quê.
 */
export function marcarAlvosDaRolagem(message) {
  const fonte = message?._source ?? {};
  const temRolagem = (fonte.rolls?.length ?? 0) > 0;
  const temCartao = String(fonte.content ?? '').includes('chat-card');
  if (!temRolagem && !temCartao) return;
  // Quem já nasceu com alvo (o dano de cada seta) fica com o dele.
  if (message.getFlag?.(MODULE_ID, FLAG_ALVOS)) return;

  const tokens = alvosMirados().map((t) => t.id);
  message.updateSource({
    [`flags.${MODULE_ID}.${FLAG_ALVOS}`]: { cena: canvas?.scene?.id ?? null, tokens }
  });
}

/** Alvos que a mensagem guardou, já sem os que sumiram da cena. */
function alvosDaMensagem(message) {
  const marca = message?.getFlag?.(MODULE_ID, FLAG_ALVOS);
  const ids = Array.isArray(marca?.tokens) ? marca.tokens : [];
  return ids
    .map((id) => ({ id, name: nomeDoToken(id, marca?.cena) }))
    .filter((alvo) => alvo.name);
}

/** A mensagem dona de uma barra já renderizada no log. */
function mensagemDaBarra(barra) {
  const id = barra?.closest?.('.chat-message')?.dataset?.messageId;
  return id ? game.messages.get(id) : null;
}

/**
 * Alvos que valem para a barra deste cartão: somente o retrato persistido na
 * mensagem. A mira atual nunca entra durante um repinte; trocar/definir o alvo
 * é uma ação explícita do botão da própria barra.
 */
function alvosDaBarra(message) {
  return alvosDaMensagem(message);
}

/** Autor do cartão e Mestres podem substituir o alvo persistido. */
function podeTrocarAlvoDaMensagem(message, ator) {
  return podeControlar(ator) && (game.user.isGM || message?.isAuthor);
}

/** Linha compartilhada por Combinações e Estudo para definir/trocar o alvo. */
function montarLinhaTrocaAlvo(message, ator, alvos, campoAcao) {
  if (!podeTrocarAlvoDaMensagem(message, ator)) return null;

  const linha = document.createElement('div');
  linha.className = 't20g-auto-linha';
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 't20g-auto-btn t20g-auto-btn-largo';
  botao.dataset[campoAcao] = 'trocar-alvo';
  botao.dataset.actorId = ator.id;
  botao.dataset.tooltip = game.i18n.localize('T20HaydGMTools.CombTrocarAlvoDica');
  const icone = document.createElement('i');
  icone.className = 'fa-solid fa-crosshairs';
  const chave = alvos.length ? 'T20HaydGMTools.CombTrocarAlvo' : 'T20HaydGMTools.CombDefinirAlvo';
  botao.append(icone, ` ${game.i18n.localize(chave)}`);
  linha.appendChild(botao);
  return linha;
}

/** Substitui o alvo do cartão pela única criatura atualmente mirada. */
async function trocarAlvoDaMensagem(message, ator) {
  // O DOM não é fronteira de permissão: cobre botão antigo ou forjado.
  if (!podeTrocarAlvoDaMensagem(message, ator)) return false;

  const alvos = alvosMirados();
  if (alvos.length !== 1) {
    ui.notifications.warn(game.i18n.localize('T20HaydGMTools.CombAlvoUnico'));
    return false;
  }

  // O alvo do cartão e o alvo do dano retroativo são dois estados
  // persistentes diferentes. Migre o segundo antes de redesenhar a barra;
  // assim Boca do Estômago passa a acompanhar o novo oponente e o bônus já
  // exibido é recalculado mesmo se a rolagem nasceu sem alvo.
  await migrarRetroativasParaAlvoDaMensagem(message, ator, alvos[0].id);
  await message.setFlag(MODULE_ID, FLAG_ALVOS, {
    cena: canvas?.scene?.id ?? null,
    tokens: [alvos[0].id]
  });
  return true;
}

/** Maior contagem entre uma lista de oponentes, com o token correspondente. */
function maiorContagemEntre(ator, tokens) {
  let melhor = { valor: 0, token: null };
  for (const token of tokens) {
    const valor = contagemAtual(ator, token.id);
    if (valor > melhor.valor || !melhor.token) melhor = { valor, token };
  }
  return melhor;
}

/** Maior contagem entre os oponentes mirados, com o token correspondente. */
function maiorContagemMirada(ator) {
  return maiorContagemEntre(ator, alvosMirados());
}

/** Histórico de acertos do ator contra um oponente. */
function historicoCombinacao(ator, chaveAlvo) {
  const tudo = ator?.getFlag?.(MODULE_ID, FLAG_COMBINACOES) ?? {};
  const lista = tudo[chaveAlvo];
  return Array.isArray(lista) ? lista : [];
}

/**
 * Contagem derivada do histórico para uma rodada.
 *
 * A contagem zera quando passa uma rodada inteira sem acerto de Combinação.
 * Como o valor é SEMPRE recalculado a partir do histórico (e não guardado
 * pronto), voltar o combate para uma rodada anterior devolve o valor correto
 * daquela rodada — nada é perdido ao avançar sem querer.
 */
/** Contagem atual do ator contra o oponente mirado. */
function contagemAtual(ator, chaveAlvo) {
  if (!chaveAlvo) return 0;
  return contagemNaRodada(historicoCombinacao(ator, chaveAlvo), rodadaAtual());
}

/**
 * Ids de token que representam este ator (para saber "quem sou eu" na mesa).
 * Tokens não vinculados têm ator próprio (`actor.token`); os vinculados podem
 * ter vários tokens na cena.
 */
function tokensDoAtor(destino) {
  const ids = new Set();
  if (destino?.token?.id) ids.add(destino.token.id);
  else if (destino?.id) {
    for (const t of canvas?.scene?.tokens ?? []) {
      if (t.actorId === destino.id) ids.add(t.id);
    }
  }
  return ids;
}

/**
 * Maior contagem de Combinações que alguém tem contra este ator.
 *
 * Usado para saber quanto vale a penalidade que este ator está sofrendo
 * quando o efeito é (re)aplicado nele.
 */
function contagemContraAtor(destino) {
  const ids = tokensDoAtor(destino);
  if (!ids.size) return 0;

  const rodada = rodadaAtual();
  let maior = 0;
  for (const ator of indiceCombinacoes.listar()) {
    // Acesso direto à flag: getRollData roda em toda rolagem
    const tudo = ator.flags?.[MODULE_ID]?.[FLAG_COMBINACOES];
    if (!tudo) continue;
    for (const id of ids) {
      const valor = contagemNaRodada(tudo[id] ?? [], rodada);
      if (valor > maior) maior = valor;
    }
  }
  return maior;
}

/**
 * Contagem que ESTE ator tem contra quem está mirando.
 * Com vários alvos marcados vale a maior — é o valor exposto em @combinacoes.
 */
function contagemDoAtorMirando(ator) {
  return maiorContagemMirada(ator).valor;
}

/** Grava o histórico de um oponente (removendo a entrada vazia). */
async function gravarHistorico(ator, chaveAlvo, historico) {
  const tudo = foundry.utils.deepClone(ator.getFlag(MODULE_ID, FLAG_COMBINACOES) ?? {});
  // ATENÇÃO: setFlag faz MERGE. Apagar a chave do objeto não a remove no banco
  // — o valor antigo voltaria e a contagem nunca chegaria a zero. Por isso a
  // lista vazia é gravada explicitamente, e a remoção usa a sintaxe "-=".
  if (historico?.length) {
    tudo[chaveAlvo] = historico;
    await ator.setFlag(MODULE_ID, FLAG_COMBINACOES, tudo);
    return;
  }
  delete tudo[chaveAlvo];
  await ator.update({
    ...apagarChave(`flags.${MODULE_ID}.${FLAG_COMBINACOES}.${chaveAlvo}`)
  });
}

/** Registra um acerto de Combinação (soma +1 ou +2 na rodada atual). */
async function somarCombinacao(ator, chaveAlvo) {
  const historico = [
    ...historicoDoCombate(historicoCombinacao(ator, chaveAlvo)),
    criarEntrada(rodadaAtual(), incrementoDaContagem(ator))
  ];
  await gravarHistorico(ator, chaveAlvo, historico);
  // O dano no cartão é o que a mesa está olhando: corrige ANTES de sincronizar
  // efeitos e debuffs, que são várias escritas de banco e não mudam nada na
  // tela. Deixado por último, o número só subia um ou dois segundos depois do
  // clique numa mesa online.
  await atualizarMensagensRetroativas(ator, chaveAlvo);
  await sincronizarCombinacoes(ator);
  await atualizarDebuffsAplicados(ator, chaveAlvo);
}

/** Diminui a contagem na rodada atual sem apagar o histórico anterior. */
async function subtrairCombinacao(ator, chaveAlvo) {
  const atual = contagemAtual(ator, chaveAlvo);
  if (atual <= 0) return;
  const novo = Math.max(0, atual - incrementoDaContagem(ator));
  // O marcador absoluto preserva o histórico das rodadas anteriores (inclusive
  // ao retroceder), mas não deixa um intervalo de rodadas transformar −1/−2 em
  // um salto inesperado para zero.
  const historico = [
    ...historicoDoCombate(historicoCombinacao(ator, chaveAlvo)),
    criarEntradaValor(rodadaAtual(), novo)
  ];
  await gravarHistorico(ator, chaveAlvo, historico);
  // Mesma ordem do somar: primeiro o que aparece no chat (ver somarCombinacao).
  await atualizarMensagensRetroativas(ator, chaveAlvo);
  await sincronizarCombinacoes(ator);
  await atualizarDebuffsAplicados(ator, chaveAlvo);
}

/**
 * Zera a contagem contra aquele oponente e retira o que as Combinações
 * aplicaram nele (mesma semântica do fim automático: acabou, sai tudo).
 */
async function zerarCombinacao(ator, chaveAlvo) {
  await gravarHistorico(ator, chaveAlvo, []);
  await atualizarMensagensRetroativas(ator, chaveAlvo);
  await sincronizarCombinacoes(ator);
  await removerEfeitosDaCombinacao(ator, chaveAlvo);
  await removerEfeitosProprios(ator);
}

/** Define uma contagem por inimigo e atualiza efeitos, barras e dano retroativo. */
async function definirCombinacao(ator, chaveAlvo, valor) {
  const novo = Math.max(0, Math.trunc(Number(valor) || 0));
  if (!chaveAlvo || novo === contagemAtual(ator, chaveAlvo)) return false;

  if (novo === 0) {
    await zerarCombinacao(ator, chaveAlvo);
  } else {
    const historico = [
      ...historicoDoCombate(historicoCombinacao(ator, chaveAlvo)),
      criarEntradaValor(rodadaAtual(), novo)
    ];
    await gravarHistorico(ator, chaveAlvo, historico);
    await atualizarMensagensRetroativas(ator, chaveAlvo);
    await sincronizarCombinacoes(ator);
    await atualizarDebuffsAplicados(ator, chaveAlvo);
  }
  atualizarBarrasCombinacao(ator);
  return true;
}

/**
 * Põe os efeitos de uso das Combinações em dia com a contagem do oponente
 * mirado. Os efeitos ficam SUSPENSOS (disabled) — aparecem na janela de
 * rolagem com o custo em PM, mas desmarcados, para o jogador escolher.
 */
/**
 * Fila por ator para as sincronizações não se atropelarem.
 *
 * Trocar de alvo dispara dois eventos (desmarcar o antigo, marcar o novo) e as
 * duas sincronizações corriam em paralelo: se a do valor ANTIGO terminasse por
 * último, ela sobrescrevia o efeito e a fórmula ficava presa no valor errado.
 */
const _filaSincronizacao = new Map();

function sincronizarCombinacoes(ator) {
  if (!ator?.id) return Promise.resolve();
  const anterior = _filaSincronizacao.get(ator.id) ?? Promise.resolve();
  const proxima = anterior
    .catch(() => {})
    .then(() => _sincronizarCombinacoes(ator));
  _filaSincronizacao.set(ator.id, proxima);
  return proxima;
}

async function _sincronizarCombinacoes(ator) {
  if (!ator?.isOwner) return;
  const poderes = poderesDeCombinacao(ator);
  if (!poderes.length) return;

  // Com vários alvos marcados o efeito usa a maior contagem, e o nome diz
  // contra quem ela vale — para não ficar dúvida de qual oponente é.
  const { valor, token } = maiorContagemMirada(ator);
  const contra = alvosMirados().length > 1 && token ? ` vs ${token.name}` : '';

  for (const item of poderes) {
    const def = definicaoDe(item);

    // O efeito principal do poder + os extras que ele declarar (a Esquiva
    // Técnica, por exemplo, tem um segundo efeito sem custo com o +5)
    const specs = [
      {
        chave: item.id,
        // Em bônus de dados, o texto mostra os dados que a contagem concede
        // (ex.: "contagem +2: 2d6") — senão o "+2" é lido como dano fixo.
        // v14: título = nome do poder e esse texto vai na descrição.
        nome: ehV14() ? item.name : `${item.name} (${valor > 0 ? `contagem +${valor}` : 'contagem 0'}`
          + `${def.combinacao.retroativo?.dados && valor > 0
            ? `: ${valor}d${def.combinacao.retroativo.dados}` : ''}${contra})`,
        descricao: ehV14() ? descricaoDeUso(
          `Contagem ${valor > 0 ? `+${valor}` : '0'}${def.combinacao.retroativo?.dados && valor > 0
            ? ` (${valor}d${def.combinacao.retroativo.dados})` : ''}${contra}:`,
          `${textoDasMudancas(def.combinacao.changes(valor)) || 'sem bônus'}.`
        ) : undefined,
        custo: String(def.combinacao.custo),
        // v14: o efeito mora no poder; "power" o faria aparecer ao rolar
        // qualquer outro poder. v13: o efeito fica na ficha do ator.
        alvos: { attack: true, ...(ehV14() ? {} : { power: true }), ...(def.combinacao.alvosExtra ?? {}) },
        itens: def.combinacao.itens,
        changes: def.combinacao.changes(valor)
      },
      ...(def.combinacao.efeitosExtra ?? []).map((extra) => ({
        chave: `${item.id}:${extra.sufixo}`,
        nome: ehV14() ? item.name : extra.nome,
        descricao: ehV14() ? descricaoDeUso(`${extra.nome}.`) : undefined,
        custo: String(extra.custo ?? 0),
        alvos: extra.alvos ?? (ehV14() ? { attack: true } : { attack: true, power: true }),
        itens: extra.itens,
        changes: extra.changes(valor)
      }))
    ];

    for (const spec of specs) {
      const efeito = efeitoPorChave(ator, spec.chave);
      const dados = {
        name: spec.nome,
        img: item.img,
        ...(spec.descricao !== undefined ? { description: spec.descricao } : {}),
        disabled: true, // suspenso: só é marcado quando o jogador escolher
        changes: spec.changes,
        flags: {
          tormenta20: {
            onuse: true,
            ...spec.alvos,
            custo: spec.custo,
            ...(spec.itens ? { items: spec.itens } : {})
          },
          [MODULE_ID]: { [FLAG_ORIGEM]: spec.chave }
        }
      };

      if (efeito) {
        if (!efeitoEmDia(efeito, dados)) await efeito.update(paraOSistema(dados));
      } else {
        await criarEfeitoDoPoder(item, dados);
      }
    }
  }
}

/** Atualiza as barras de combinações já renderizadas no chat. */
function atualizarBarrasCombinacao(ator) {
  const seletor = `.t20g-comb-barra[data-actor-id="${CSS.escape(ator.id)}"]`;
  for (const barra of document.querySelectorAll(seletor)) {
    // A mensagem sai do próprio log: é dela que vêm os alvos da rolagem, que
    // não podem se perder num repinte disparado por outra pessoa.
    const nova = montarBarraCombinacoes(ator, {
      completo: barra.dataset.completo === '1',
      message: mensagemDaBarra(barra)
    });
    if (!nova) { barra.remove(); continue; }
    // Mudanças de contagem repintam todas as barras do log; quando o resultado
    // é idêntico, trocar o nó só causaria relayout à toa.
    if (nova.outerHTML === barra.outerHTML) continue;
    barra.replaceWith(nova);
  }
}


/* --- Aviso de contagem encerrada ---------------------------------------- */

/** Nome de um token ainda presente na cena ou no encontro atual. */
function nomeDoToken(tokenId, cenaId = null) {
  if (!tokenId) return null;
  const naCenaDaMensagem = cenaId ? game.scenes?.get(cenaId)?.tokens?.get(tokenId) : null;
  if (naCenaDaMensagem) return naCenaDaMensagem.name;
  const naCena = canvas?.scene?.tokens?.get(tokenId);
  if (naCena) return naCena.name;
  for (const combatente of game.combat?.combatants ?? []) {
    if (combatente.tokenId === tokenId) return combatente.token?.name ?? combatente.name;
  }
  return null;
}

/**
 * Anuncia no chat as contagens que acabaram de expirar por passar uma rodada
 * sem acerto de Combinação.
 *
 * Roda só no Mestre ativo: o hook de combate dispara em todos os clientes e
 * uma mensagem por cliente viraria spam.
 */
async function anunciarContagensEncerradas(rodadaVelha, rodadaNova) {
  if (!game.user.isGM || game.user !== game.users.activeGM) return;
  if (!(rodadaNova > rodadaVelha)) return;

  const encerradas = [];
  for (const ator of indiceCombinacoes.listar()) {
    const tudo = ator.getFlag(MODULE_ID, FLAG_COMBINACOES) ?? {};
    for (const [tokenId, historico] of Object.entries(tudo)) {
      if (!Array.isArray(historico) || !historico.length) continue;
      const oponente = nomeDoToken(tokenId);
      if (!oponente) continue; // token removido: não anuncia inimigo fantasma
      const antes = contagemNaRodada(historico, rodadaVelha);
      const agora = contagemNaRodada(historico, rodadaNova);
      if (antes > 0 && agora === 0) {
        encerradas.push({ ator, tokenId, oponente, valor: antes });
      }
    }
  }
  if (!encerradas.length) return;

  // A contagem acabou: tira da criatura o que aquelas Combinações aplicaram
  // (penalidades e condições) e, se o personagem ficou sem contagem nenhuma,
  // também o que ele aplicou em si mesmo.
  let removidos = 0;
  const atoresTocados = new Set();
  for (const { ator, tokenId } of encerradas) {
    try {
      removidos += await removerEfeitosDaCombinacao(ator, tokenId);
      atoresTocados.add(ator);
    } catch (err) {
      console.error(`${MODULE_ID} | Falha ao remover efeitos da combinação encerrada`, err);
    }
  }
  for (const ator of atoresTocados) {
    try { removidos += await removerEfeitosProprios(ator); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao remover efeitos próprios`, err); }
  }

  const linhas = encerradas
    .map(({ ator, oponente, valor }) =>
      `<li>${game.i18n.format('T20HaydGMTools.CombEncerradaItem', {
        ator: ator.name,
        oponente: oponente ?? game.i18n.localize('T20HaydGMTools.CombOponenteDesconhecido'),
        valor
      })}</li>`)
    .join('');

  await ChatMessage.create({
    speaker: { alias: 'T20 Hayd GMTools' },
    content: `<div class="t20g-auto-fimcena">
      <p><b><i class="fa-solid fa-hand-fist"></i>
        ${game.i18n.localize('T20HaydGMTools.CombEncerradaTitulo')}</b></p>
      <p>${game.i18n.localize('T20HaydGMTools.CombEncerradaTexto')}</p>
      <ul>${linhas}</ul>
      ${removidos ? `<p class="notes">${game.i18n.format('T20HaydGMTools.CombEfeitosRemovidos',
        { total: removidos })}</p>` : ''}
    </div>`
  });
}

const FLAG_RETROCESSO_COMBATE = 'retrocessoCombinacoes';

function mensagensDeRetrocesso(combateId) {
  return [...(game.messages ?? [])].filter((mensagem) =>
    mensagem.getFlag?.(MODULE_ID, FLAG_RETROCESSO_COMBATE)?.combate === combateId
  );
}

async function apagarMensagensRetrocesso(combateId, rodadaAtual = Infinity) {
  for (const mensagem of mensagensDeRetrocesso(combateId)) {
    const dados = mensagem.getFlag(MODULE_ID, FLAG_RETROCESSO_COMBATE);
    if (Number(rodadaAtual) >= Number(dados?.origem ?? 0)) await mensagem.delete();
  }
}

/** Publica um resumo quando voltar rodadas altera alguma contagem. */
async function anunciarRetrocessoCombinacoes(combate, rodadaVelha, rodadaNova) {
  if (!game.user.isGM || game.user !== game.users.activeGM) return;
  if (!(rodadaNova < rodadaVelha) || !combate?.id) return;

  // Mantém apenas o aviso correspondente ao estado de retrocesso atual.
  for (const mensagem of mensagensDeRetrocesso(combate.id)) await mensagem.delete();

  const alteradas = [];
  for (const ator of indiceCombinacoes.listar()) {
    const tudo = ator.getFlag(MODULE_ID, FLAG_COMBINACOES) ?? {};
    for (const [tokenId, historico] of Object.entries(tudo)) {
      const antes = contagemNaRodada(historico, rodadaVelha, combate.id);
      const agora = contagemNaRodada(historico, rodadaNova, combate.id);
      if (antes === agora) continue;
      const oponente = nomeDoToken(tokenId);
      if (!oponente) continue;
      alteradas.push({ ator: ator.name, oponente, antes, agora });
    }
  }
  if (!alteradas.length) return;

  const linhas = alteradas.map((d) => `<li>${game.i18n.format(
    'T20HaydGMTools.CombRetroItem', d
  )}</li>`).join('');
  await ChatMessage.create({
    speaker: { alias: 'T20 Hayd GMTools' },
    content: `<div class="t20g-auto-fimcena">
      <p><b><i class="fa-solid fa-clock-rotate-left"></i>
        ${game.i18n.localize('T20HaydGMTools.CombRetroTitulo')}</b></p>
      <p>${game.i18n.format('T20HaydGMTools.CombRetroTexto', {
        origem: rodadaVelha, destino: rodadaNova
      })}</p><ul>${linhas}</ul>
    </div>`,
    flags: {
      [MODULE_ID]: {
        [FLAG_RETROCESSO_COMBATE]: {
          combate: combate.id, origem: rodadaVelha, destino: rodadaNova
        }
      }
    }
  });
}

/* --- Correção retroativa da última mensagem ------------------------------ */

/**
 * Flag no ATOR: a mensagem "viva" de cada combinação retroativa —
 * { [itemId]: { mensagem, alvo, valor, indiceRoll, indiceTermo } }.
 *
 * Só a mensagem mais recente de cada poder é acompanhada: ao rolar de novo, o
 * registro é substituído e a mensagem anterior congela no valor que tinha.
 */
const FLAG_RETRO = 'msgRetroativa';

function registrosRetroativos(ator) {
  return ator?.getFlag?.(MODULE_ID, FLAG_RETRO) ?? {};
}

/**
 * Transfere para outro oponente os bônus retroativos que vivem neste cartão.
 *
 * A troca explícita de alvo é executada pelo autor da mensagem ou pelo GM,
 * portanto este caminho pode corrigir a mensagem imediatamente sem esperar a
 * eleição usada pelos hooks. O registro do ator também é migrado para que os
 * próximos cliques de contagem continuem atualizando o mesmo cartão.
 */
async function migrarRetroativasParaAlvoDaMensagem(message, ator, chaveAlvo) {
  const registros = foundry.utils.deepClone(registrosRetroativos(ator));
  const relacionados = Object.entries(registros)
    .filter(([, reg]) => reg.mensagem === message.id);
  if (!relacionados.length) return;

  const valorAtual = contagemAtual(ator, chaveAlvo);
  for (const [itemId, reg] of relacionados) {
    // Mesmo quando os dois alvos têm a mesma contagem, reencontrar o termo
    // deixa indiceRoll/indiceTermo prontos para a próxima alteração. Em dados,
    // trocar pela mesma quantidade preserva todos os resultados existentes.
    const posicao = await reescreverBonusNaMensagem(message, reg, valorAtual);
    registros[itemId] = {
      ...reg,
      alvo: chaveAlvo,
      ...(posicao ? { valor: valorAtual, ...posicao } : {})
    };
  }

  await ator.setFlag(MODULE_ID, FLAG_RETRO, registros);
}

/** É um termo numérico avaliado com este valor? */
function ehNumerico(termo, valor) {
  return !!termo && termo.class !== 'OperatorTerm' && termo.operator === undefined
    && !Array.isArray(termo.results)
    && Number(termo.number) === Number(valor);
}

/** É um grupo de dados com estas faces e esta quantidade? */
function ehDadoDe(termo, faces, quantidade) {
  return !!termo && Array.isArray(termo.results)
    && Number(termo.faces) === Number(faces)
    && Number(termo.number) === Number(quantidade);
}

/** Soma dos resultados ativos de um termo de dados. */
function somaDoTermo(termo) {
  return (termo.results ?? [])
    .filter((r) => r.active !== false)
    .reduce((s, r) => s + (Number(r.result) || 0), 0);
}

/**
 * Ajusta um bônus em DADOS já rolado para uma nova quantidade.
 *
 * Aumentar rola só os dados que faltam (os que já saíram são preservados);
 * diminuir descarta os últimos. Zero vira um termo numérico "+0", que é o
 * marcador usado para reencontrar o bônus se a contagem voltar a subir.
 *
 * @returns {{antes: number, depois: number}|null}
 */
async function trocarDadosDoTermo(termos, indice, faces, novaQtd) {
  const termo = termos[indice];
  if (!termo) return null;
  const flavor = termo.options?.flavor ?? '';
  const ehDado = Array.isArray(termo.results);
  const antes = ehDado ? somaDoTermo(termo) : (Number(termo.number) || 0);
  const qtdAtual = ehDado ? (termo.results ?? []).length : 0;

  if (novaQtd <= 0) {
    termos[indice] = {
      class: 'NumericTerm', number: 0, evaluated: true, options: { flavor }
    };
    return { antes, depois: 0 };
  }

  let resultados = ehDado ? [...termo.results] : [];
  if (novaQtd > qtdAtual) {
    // Rola apenas os dados adicionais
    const extra = await new Roll(`${novaQtd - qtdAtual}d${faces}`).evaluate();
    const novos = extra.dice[0]?.results ?? [];
    resultados = resultados.concat(novos.map((r) => ({ result: r.result, active: true })));
  } else if (novaQtd < qtdAtual) {
    resultados = resultados.slice(0, novaQtd);
  }

  termos[indice] = {
    class: 'Die',
    number: novaQtd,
    faces,
    modifiers: termo.modifiers ?? [],
    results: resultados,
    evaluated: true,
    options: { flavor }
  };
  return { antes, depois: somaDoTermo(termos[indice]) };
}

/**
 * Reescreve o bônus da combinação numa mensagem já postada.
 * Mexe direto no JSON das rolagens (sem re-rolar nada): troca o valor do termo
 * e ajusta o total pela diferença.
 */
async function reescreverBonusNaMensagem(message, registro, novoValor) {
  const brutos = message.toObject().rolls ?? [];
  if (!brutos.length) return null;

  const dados = brutos.map((r) => (typeof r === 'string' ? JSON.parse(r) : foundry.utils.deepClone(r)));
  let iRoll = registro.indiceRoll ?? dados.findIndex((d) => d.options?.type === 'damage');
  if (iRoll < 0 || !dados[iRoll]) iRoll = dados.length - 1;
  const roll = dados[iRoll];
  const termos = roll?.terms ?? [];

  // Bônus em DADOS (Chute Circular): o termo é Nd6 quando a contagem é > 0,
  // e um "+0" quando é 0 — a busca aceita as duas formas.
  const faces = Number(registro.dados) || 0;
  const combina = (termo) => (faces
    ? (ehDadoDe(termo, faces, registro.valor) || ehNumerico(termo, 0) && registro.valor === 0)
    : ehNumerico(termo, registro.valor));

  // Índice já conhecido; se não bater mais, procura de trás para frente
  // (o bônus da combinação é adicionado por último na fórmula)
  let iTermo = registro.indiceTermo;
  if (!combina(termos[iTermo])) {
    iTermo = -1;
    for (let i = termos.length - 1; i >= 0; i--) {
      if (combina(termos[i])) { iTermo = i; break; }
    }
  }
  if (iTermo < 0) {
    // A limpeza dos "+ 0" (Fontes da rolagem, ligada por padrão) apaga o
    // marcador que a contagem 0 deixa na fórmula. Com o bônus valendo 0 no
    // cartão, pôr o termo de volta no fim é exato: o total não muda e daqui
    // em diante ele é corrigido como qualquer outro. Com valor diferente de
    // 0 não dá para saber qual termo é o bônus: não mexe.
    if (registro.valor !== 0 || !termos.length) return null;
    const flavor = termos.find((t) => t?.options?.flavor)?.options?.flavor ?? '';
    termos.push(
      { class: 'OperatorTerm', operator: '+', evaluated: true, options: {} },
      { class: 'NumericTerm', number: 0, evaluated: true, options: { flavor } }
    );
    iTermo = termos.length - 1;
  }

  let antigo;
  if (faces) {
    const troca = await trocarDadosDoTermo(termos, iTermo, faces, novoValor);
    if (!troca) return null;
    antigo = troca.antes;
    roll.total = (Number(roll.total) || 0) - troca.antes + troca.depois;
  } else {
    antigo = Number(termos[iTermo].number) || 0;
    termos[iTermo].number = novoValor;
    roll.total = (Number(roll.total) || 0) - antigo + novoValor;
  }

  const atualizacao = { rolls: dados.map((d) => JSON.stringify(d)) };

  // O cartão guarda o HTML da rolagem já renderizado: mexer só no JSON muda o
  // valor por baixo, mas a tela continua mostrando o número antigo. Por isso a
  // rolagem é re-renderizada e o bloco correspondente é trocado no conteúdo.
  const conteudo = await reescreverHtmlDaRolagem(message.content, roll, iRoll, antigo, novoValor);
  if (conteudo) atualizacao.content = conteudo;

  await message.update(atualizacao);
  return { indiceRoll: iRoll, indiceTermo: iTermo };
}

/** Redesenha uma rolagem dentro do documento do cartão. False se não achar o bloco. */
async function trocarBlocoDaRolagem(doc, dadosRoll, indice) {
  const blocos = doc.querySelectorAll('div.dice-roll');
  const bloco = blocos[indice] ?? (blocos.length === 1 ? blocos[0] : null);
  if (!bloco) return false;

  const roll = Roll.fromData(foundry.utils.deepClone(dadosRoll));
  const html = await roll.render();
  const novoBloco = new DOMParser().parseFromString(html, 'text/html')
    .querySelector('div.dice-roll');
  if (!novoBloco) return false;
  bloco.replaceWith(doc.importNode(novoBloco, true));
  return true;
}

/**
 * Troca, no HTML do cartão, o bloco da rolagem alterada por uma renderização
 * nova (fórmula, detalhamento e total). Devolve null se não achar o bloco —
 * aí o conteúdo fica como está, sem risco de corromper a mensagem.
 */
async function reescreverHtmlDaRolagem(conteudo, dadosRoll, indice, antigo, novo) {
  if (!conteudo) return null;
  try {
    const doc = new DOMParser().parseFromString(conteudo, 'text/html');
    if (!await trocarBlocoDaRolagem(doc, dadosRoll, indice)) return null;

    // Mantém o rótulo do aprimoramento coerente ("contagem +2" → "+3")
    let saida = doc.body.innerHTML;
    const rotuloAntigo = `(contagem +${antigo})`;
    if (saida.includes(rotuloAntigo)) {
      saida = saida.replaceAll(rotuloAntigo, `(contagem +${novo})`);
    }
    // v14: o cartão mostra a descrição do efeito de uso
    // ("Contagem +2 (2d6): +2d6 no dano."), não o título.
    if (ehV14()) {
      const velho = `Contagem +${antigo}`;
      if (saida.includes(velho)) {
        saida = saida
          .replaceAll(velho, `Contagem +${novo}`)
          .replace(new RegExp(`\\(${antigo}d(\\d+)\\)`, 'g'), `(${novo}d$1)`)
          .replace(new RegExp(`\\+${antigo}(d\\d+)? no dano`, 'g'), (_m, d) => `+${novo}${d ?? ''} no dano`);
      }
    }
    return saida;
  } catch (err) {
    console.warn(`${MODULE_ID} | Não foi possível redesenhar a rolagem no cartão`, err);
    return null;
  }
}

/**
 * Quem grava a correção retroativa desta mensagem.
 *
 * Corrigir exige permissão na MENSAGEM, não na ficha: outro dono do
 * personagem (ou o Mestre) pode clicar no "+", mas quem edita o cartão é o
 * autor dele. Antes o clique de quem não era autor nem Mestre simplesmente
 * não atualizava nada, e o dano ficava no valor velho até alguém rolar de
 * novo.
 *
 * Exatamente um cliente responde em cada caso: o autor enquanto estiver
 * conectado; o Mestre ativo quando ele não estiver. Sem isso os dois
 * escreveriam a mesma correção em cima da outra.
 */
function podeCorrigirMensagem(message) {
  if (message?.author?.active) return message.isAuthor;
  return game.user.isGM && game.user === game.users.activeGM;
}

/**
 * Põe a última mensagem de cada combinação retroativa em dia com a contagem.
 * Chamado sempre que a contagem daquele oponente muda.
 */
async function atualizarMensagensRetroativas(ator, chaveAlvo) {
  const registros = foundry.utils.deepClone(registrosRetroativos(ator));
  if (foundry.utils.isEmpty(registros)) return;

  const valorAtual = contagemAtual(ator, chaveAlvo);
  let mudou = false;

  for (const [itemId, reg] of Object.entries(registros)) {
    if (reg.alvo !== chaveAlvo) continue;          // outro oponente: não mexe
    if (reg.valor === valorAtual) continue;

    const message = game.messages.get(reg.mensagem);
    if (!message) { delete registros[itemId]; mudou = true; continue; }
    if (!podeCorrigirMensagem(message)) continue;

    const posicao = await reescreverBonusNaMensagem(message, reg, valorAtual);
    if (!posicao) continue;

    registros[itemId] = { ...reg, valor: valorAtual, ...posicao };
    mudou = true;
  }

  if (mudou) await ator.setFlag(MODULE_ID, FLAG_RETRO, registros);
}

/**
 * Põe TODAS as mensagens retroativas do ator em dia, sem saber qual oponente
 * mudou.
 *
 * É o caminho de quem NÃO clicou: a contagem muda na ficha, o hook de
 * `updateActor` roda em todos os clientes e o responsável por cada mensagem
 * (ver podeCorrigirMensagem) corrige a sua. Sem isto, o dano retroativo só
 * acertava quando quem clicou por acaso era o autor do cartão.
 */
export async function corrigirRetroativasDoAtor(ator) {
  const registros = registrosRetroativos(ator);
  const alvos = new Set(Object.values(registros).map((reg) => reg.alvo ?? null));
  for (const alvo of alvos) await atualizarMensagensRetroativas(ator, alvo);
}

/**
 * Marca a mensagem recém-criada como a "viva" daquela combinação — a anterior
 * para de ser atualizada a partir daqui.
 */
async function registrarMensagemRetroativa(message) {
  const ator = message.getSpeakerActor?.() ?? (message.speaker?.actor
    ? game.actors.get(message.speaker.actor) : null);
  if (!ator?.isOwner) return;
  if (!message.rolls?.length) return;

  const combinacoes = poderesDeCombinacao(ator).filter((i) => definicaoDe(i).combinacao.retroativo);
  if (!combinacoes.length) return;

  // Só conta se a combinação foi de fato marcada nesta rolagem
  const conteudo = message.content ?? '';
  const usadas = combinacoes.filter((i) => conteudo.includes(i.name));
  if (!usadas.length) return;

  // Registra contra o mesmo oponente que o efeito usou (a maior contagem
  // entre os alvos), senão a correção nunca casaria com vários alvos mirados.
  // A lista sai exclusivamente da mensagem: vazio significa zero e alvo nulo,
  // nunca "escolha agora algum oponente que tenha uma contagem".
  const doCartao = alvosDaMensagem(message);
  const { valor, token: alvo } = maiorContagemEntre(ator, doCartao);
  const registros = foundry.utils.deepClone(registrosRetroativos(ator));
  for (const item of usadas) {
    // `retroativo` pode ser true (bônus numérico) ou { dados: N } (Nd6)
    const modo = definicaoDe(item).combinacao.retroativo;
    // setFlag faz MERGE: sem zerar as posições, o registro novo herdava
    // indiceRoll/indiceTermo da mensagem anterior e procurava o bônus no
    // lugar errado.
    registros[item.id] = {
      mensagem: message.id,
      alvo: alvo?.id ?? null,
      valor,
      dados: modo?.dados ?? null,
      indiceRoll: null,
      indiceTermo: null
    };
  }
  await ator.setFlag(MODULE_ID, FLAG_RETRO, registros);
}

/* --- Contador que vale para o próprio ataque (Sequência Especial) -------- */

/**
 * Flag na MENSAGEM: quanto de cada contador retroativo já está somado neste
 * cartão, { [itemId]: valor }. Nasce com a mensagem e acompanha os cliques.
 */
const FLAG_NO_CARTAO = 'contadoresNoCartao';

/** O efeito de uso deste poder foi aplicado na rolagem do cartão? */
function contadorAplicadoNoCartao(message, item) {
  const usados = message?.flags?.tormenta20?.onUseEffects ?? [];
  // Conforme a versão do sistema, a descrição é o nome do poder ou começa por ele.
  return usados.some((e) => String(e?.description ?? '').startsWith(item.name));
}

/** Anota, no cliente de quem rolou, quanto dos contadores entrou no ataque. */
export function marcarContadoresDoCartao(message) {
  if (!rolagemDeAtaque(message)) return;
  const ator = ChatMessage.getSpeakerActor(message.speaker);
  const itens = (ator?.items ?? []).filter((i) => definicaoDe(i)?.contador?.retroativo);
  if (!itens.length) return;
  message.updateSource({
    [`flags.${MODULE_ID}.${FLAG_NO_CARTAO}`]: Object.fromEntries(
      itens.map((i) => [i.id, contadorAplicadoNoCartao(message, i) ? valorContador(i) : 0]))
  });
}

/**
 * Lancinante na versão padrão multiplica também os bônus numéricos do dano
 * crítico: o que entra depois da rolagem precisa valer o mesmo.
 */
function multiplicadorDoBonusNoDano(message, ator) {
  const arma = message.flags?.tormenta20?.itemData ?? {};
  if (!estadoDoAtaque(message)?.critico) return 1;
  const idArma = String(message.content ?? '').match(/data-item-id="([^"]+)"/)?.[1];
  const lancinante = Object.values(arma.upgrades ?? {}).includes('lancinating')
    || [...(ator?.items?.get(idArma)?.effects ?? [])].some((e) => e.system?.identifier === 'lancinating');
  if (!lancinante || game.settings.get('tormenta20', 'lancinatingVersion') === 'revised') return 1;
  return Number(arma.criticoX) || 2;
}

/**
 * Leva o contador para o teste de ataque e o dano do cartão em que a pessoa
 * clicou: a regra dá o bônus no ataque que faz a sequência subir, e o clique
 * só acontece depois da rolagem.
 *
 * Chamado em todos os clientes; só o responsável pela mensagem grava.
 */
async function corrigirCartaoDoContador(item, { mensagem, antes } = {}) {
  const def = definicaoDe(item);
  const message = game.messages.get(mensagem);
  if (!def?.contador?.retroativo || !message || !podeCorrigirMensagem(message)) return;

  // Cartão anterior a esta flag: o que valia antes do clique, se foi usado.
  const noCartao = message.getFlag(MODULE_ID, FLAG_NO_CARTAO)?.[item.id]
    ?? (contadorAplicadoNoCartao(message, item) ? Number(antes) || 0 : 0);
  const valor = valorContador(item);
  if (valor === noCartao) return;

  const chaves = new Set(def.contador.changes(valor).map((c) => c.key));
  const vezesNoDano = multiplicadorDoBonusNoDano(message, item.actor);
  const doc = new DOMParser().parseFromString(message.content ?? '', 'text/html');
  const dados = message.toObject().rolls
    .map((r) => (typeof r === 'string' ? JSON.parse(r) : foundry.utils.deepClone(r)));

  for (const [i, roll] of dados.entries()) {
    const ehDano = roll.options?.type === 'damage';
    if (!recebeBonus(roll) || !chaves.has(ehDano ? 'dano' : 'ataque')) continue;
    const diferenca = (valor - noCartao) * (ehDano ? vezesNoDano : 1);
    if (!somarNaRolagem(roll, item.id, diferenca, item.name)) continue;
    // O sistema guarda a fórmula do dano sem os tipos entre colchetes.
    const comTipos = String(roll.formula ?? '').includes('[');
    const formula = Roll.fromData(foundry.utils.deepClone(roll)).resetFormula();
    roll.formula = comTipos ? formula : formula.replace(/\[[^\]]*\]/g, '');
    await trocarBlocoDaRolagem(doc, roll, i);
  }

  // v14: o cartão repete a descrição do efeito, com o valor.
  const conteudo = doc.body.innerHTML
    .replaceAll(textoDoContador(def, noCartao), textoDoContador(def, valor));
  await message.update({
    rolls: dados.map((d) => JSON.stringify(d)),
    content: conteudo,
    [`flags.${MODULE_ID}.${FLAG_NO_CARTAO}.${item.id}`]: valor
  });
}

/* --- Efeitos que a Combinação aplica no oponente (ou em si) ------------- */

/** Flag no EFEITO aplicado: de quem veio, de qual poder e contra qual token. */
const FLAG_DEBUFF = 'combDebuff';

/**
 * Todos os efeitos que uma Combinação mantém num destino, na ordem da ficha.
 *
 * Devolve lista, e não o primeiro achado, porque dois efeitos iguais SOMAM na
 * ficha — a penalidade sairia dobrada. Quem chama fica com o primeiro e apaga
 * o resto.
 *
 * `alvo: null` é o efeito aplicado no próprio personagem (o bônus de Defesa do
 * Um-Dois), que não pertence a um oponente específico.
 */
function efeitosDeCombinacao(destino, { ator, item, alvo }) {
  return (destino?.effects ?? []).filter((ef) => {
    const d = ef.getFlag(MODULE_ID, FLAG_DEBUFF);
    if (!d || d.ator !== ator || d.item !== item) return false;
    return alvo ? d.alvo === alvo : !d.alvo;
  });
}

/**
 * Flag no ATOR que aplicou: condições que o módulo ligou, para poder desligar
 * exatamente as mesmas depois — { [tokenId|'proprio']: { [itemId]: [cond…] } }.
 * Condições não são efeitos do módulo (são status do sistema), então sem esse
 * registro não haveria como saber quais foram postas por uma Combinação.
 */
const FLAG_CONDICOES = 'condicoesDeCombinacao';

/** Ator de um token pelo id (procura na cena atual e depois nas demais). */
function atorDoToken(tokenId) {
  if (!tokenId) return null;
  const naCena = canvas?.scene?.tokens?.get(tokenId);
  if (naCena?.actor) return naCena.actor;
  for (const cena of game.scenes ?? []) {
    const token = cena.tokens.get(tokenId);
    if (token?.actor) return token.actor;
  }
  return null;
}

/** Registra as condições ligadas por um poder, para desfazer depois. */
async function registrarCondicoes(ator, chave, itemId, condicoes) {
  if (!condicoes?.length) return;
  const tudo = foundry.utils.deepClone(ator.getFlag(MODULE_ID, FLAG_CONDICOES) ?? {});
  const alvo = chave ?? 'proprio';
  tudo[alvo] = {
    ...(tudo[alvo] ?? {}),
    [itemId]: {
      condicoes: [...condicoes],
      ...marcaAplicacaoAtual(ator)
    }
  };
  await ator.setFlag(MODULE_ID, FLAG_CONDICOES, tudo);
}

/**
 * Encerra somente as aplicações feitas em rodadas anteriores.
 * A contagem continuar subindo não renova automaticamente Chute no Joelho,
 * Um-Dois ou qualquer outra condição: o poder precisa ser aplicado de novo.
 */
async function expirarAplicacoesCombinacao(combate, anterior = {}) {
  if (!game.user.isGM || game.user !== game.users.activeGM) return 0;
  const combateId = combate?.id;
  const rodada = Number(combate?.round) || 0;
  if (!combateId) return 0;

  let removidos = 0;

  for (const destino of atoresComEfeitos()) {
    for (const efeito of [...(destino.effects ?? [])]) {
      const marca = efeito.getFlag(MODULE_ID, FLAG_DEBUFF);
      const origem = indiceCombinacoes.listar().find((ator) => ator.id === marca?.ator);
      const combatenteEsperado = combatenteDoAtor(combate, origem)?.id ?? null;
      if (!marca || !aplicacaoExpirada(marca, combateId, rodada, {
        ...anterior, combatenteEsperado
      })) continue;
      await efeito.delete();
      removidos++;
    }
  }

  for (const origem of indiceCombinacoes.listar()) {
    const tudo = origem.getFlag(MODULE_ID, FLAG_CONDICOES) ?? {};
    for (const [chave, porItem] of Object.entries(tudo)) {
      for (const [itemId, registro] of Object.entries(porItem ?? {})) {
        const combatenteEsperado = combatenteDoAtor(combate, origem)?.id ?? null;
        if (!aplicacaoExpirada(registro, combateId, rodada, {
          ...anterior, combatenteEsperado
        })) continue;
        const destino = chave === 'proprio' ? origem : atorDoToken(chave);
        if (destino) {
          for (const cond of normalizarRegistroCondicoes(registro).condicoes) {
            try { await destino.toggleStatusEffect(cond, { active: false }); removidos++; }
            catch (err) { console.warn(`${MODULE_ID} | Condição "${cond}" não removida`, err); }
          }
        }
        await origem.update({
          ...apagarChave(`flags.${MODULE_ID}.${FLAG_CONDICOES}.${chave}.${itemId}`)
        });
      }
    }
  }
  return removidos;
}

/**
 * Retira tudo que as Combinações deste ator puseram num oponente: os efeitos
 * numéricos criados pelo módulo e as condições que ele ligou.
 *
 * Usado quando a contagem acaba — por expirar sozinha ou por ser zerada —,
 * para os debuffs não ficarem pendurados na criatura.
 */
async function removerEfeitosDaCombinacao(ator, chaveAlvo) {
  if (!ator) return 0;
  let removidos = 0;

  // 1) Efeitos numéricos criados pelo módulo
  for (const destino of atoresComEfeitos()) {
    if (!destino.isOwner && !game.user.isGM) continue;
    for (const efeito of [...(destino.effects ?? [])]) {
      const d = efeito.getFlag(MODULE_ID, FLAG_DEBUFF);
      if (!d || d.ator !== ator.id) continue;
      if ((d.alvo ?? null) !== (chaveAlvo ?? null)) continue;
      await efeito.delete();
      removidos++;
    }
  }

  // 2) Condições do sistema que o módulo ligou
  const tudo = foundry.utils.deepClone(ator.getFlag(MODULE_ID, FLAG_CONDICOES) ?? {});
  const chave = chaveAlvo ?? 'proprio';
  const porItem = tudo[chave];
  if (porItem) {
    const destino = chaveAlvo ? atorDoToken(chaveAlvo) : ator;
    if (destino && (destino.isOwner || game.user.isGM)) {
      for (const registro of Object.values(porItem)) {
        for (const cond of normalizarRegistroCondicoes(registro).condicoes) {
          try { await destino.toggleStatusEffect(cond, { active: false }); removidos++; }
          catch (err) { console.warn(`${MODULE_ID} | Condição "${cond}" não removida`, err); }
        }
      }
    }
    await ator.update({
      ...apagarChave(`flags.${MODULE_ID}.${FLAG_CONDICOES}.${chave}`)
    });
  }

  return removidos;
}

/**
 * Se o personagem não tem mais nenhuma contagem viva, tira também o que as
 * Combinações aplicaram nele mesmo (o bônus de Defesa do Um-Dois).
 */
async function removerEfeitosProprios(ator) {
  const tudo = ator.getFlag(MODULE_ID, FLAG_COMBINACOES) ?? {};
  const rodada = rodadaAtual();
  const aindaVivo = Object.values(tudo).some((h) => contagemNaRodada(h ?? [], rodada) > 0);
  if (aindaVivo) return 0;
  return removerEfeitosDaCombinacao(ator, null);
}

/**
 * Combinações que aparecem como aprimoramento aplicado neste cartão.
 * O sistema lista os efeitos de uso marcados em `.card-upgrades`, então dá
 * para mostrar só os botões da combinação que o jogador realmente usou.
 */
function combinacoesUsadasNoCard(card, ator, itemDoCard) {
  const combinacoes = poderesDeCombinacao(ator);
  const texto = card.querySelector('.card-upgrades')?.textContent ?? '';
  const usadas = combinacoes.filter((i) => texto.includes(i.name));
  // No cartão do próprio poder, ele conta como usado
  if (itemDoCard && combinacoes.some((i) => i.id === itemDoCard.id)
      && !usadas.some((i) => i.id === itemDoCard.id)) {
    usadas.push(itemDoCard);
  }
  return usadas;
}

/** Destinos do efeito: o próprio personagem, ou cada oponente mirado. */
function destinosDoEfeito(item, spec) {
  if (spec.alvo === 'proprio') {
    return item.actor ? [{ ator: item.actor, token: null, chave: null }] : [];
  }
  return alvosMirados()
    .filter((t) => t.actor)
    .map((t) => ({ ator: t.actor, token: t, chave: t.id }));
}


/**
 * Aplica (ou atualiza) o efeito da combinação em cada destino, com as
 * condições e as penalidades proporcionais à contagem daquele oponente.
 *
 * Com vários inimigos mirados, cada um recebe o efeito com a SUA contagem —
 * a contagem é individual por oponente.
 */
async function aplicarEfeitoCombinacao(item) {
  const def = definicaoDe(item);
  const spec = def?.combinacao?.efeitoAlvo;
  if (!spec) return;

  const destinos = destinosDoEfeito(item, spec);
  if (!destinos.length) {
    return ui.notifications.warn(game.i18n.localize('T20HaydGMTools.CombPrecisaAlvo'));
  }

  const aplicados = [];
  for (const { ator: destino, token, chave } of destinos) {
    if (!destino.isOwner && !game.user.isGM) {
      ui.notifications.warn(game.i18n.localize('T20HaydGMTools.CombSemPermissao'));
      continue;
    }

    // Contagem do oponente deste destino (para "próprio", a maior mirada)
    const valor = chave
      ? contagemAtual(item.actor, chave)
      : maiorContagemMirada(item.actor).valor;
    const changes = spec.changes?.(valor) ?? [];

    // Condições do sistema (enjoado, lento, vulnerável, caído…)
    const ligadas = [];
    for (const cond of spec.condicoes ?? []) {
      try {
        await destino.toggleStatusEffect(cond, { active: true });
        ligadas.push(cond);
      } catch (err) {
        console.warn(`${MODULE_ID} | Condição "${cond}" não aplicada`, err);
      }
    }
    // Guarda o que foi ligado, para desligar quando a contagem acabar
    await registrarCondicoes(item.actor, chave, item.id, ligadas);

    // Efeito numérico próprio, atualizado se já existir
    const marca = {
      ator: item.actor.id,
      item: item.id,
      alvo: chave,
      ...marcaAplicacaoAtual(item.actor)
    };
    // Pode haver mais de um se algo saiu do previsto (dois clientes aplicando
    // ao mesmo tempo, token trocado). Dois efeitos iguais SOMAM na ficha e a
    // penalidade sai dobrada, então sobra só um.
    const iguais = efeitosDeCombinacao(destino, marca);
    const existente = iguais[0];
    for (const extra of iguais.slice(1)) await extra.delete();

    if (!changes.length) {
      if (existente) await existente.delete();
    } else {
      const dados = {
        // Bônus em si mesmo usa "+"; penalidade no oponente usa "−"
        name: `${item.name} (${valor > 0 ? `${chave ? '−' : '+'}${valor}` : '0'})`,
        img: item.img,
        disabled: false,
        changes,
        duration: { rounds: spec.rodadas ?? 1 },
        flags: {
          tormenta20: { onuse: false, custo: '0' },
          [MODULE_ID]: { [FLAG_DEBUFF]: marca }
        }
      };
      if (existente) await existente.update(paraOSistema(dados));
      else await destino.createEmbeddedDocuments('ActiveEffect', [paraOSistema({ ...dados, origin: item.uuid })]);
    }

    aplicados.push(token?.name ?? destino.name);
  }

  if (!aplicados.length) return;
  const nomes = (spec.condicoes ?? []).join(', ');
  ui.notifications.info(game.i18n.format('T20HaydGMTools.CombEfeitoAplicado', {
    poder: item.name,
    alvo: aplicados.join(', '),
    extra: nomes ? ` (${nomes})` : ''
  }));
}


/**
 * Põe em dia os efeitos já aplicados que dependem da contagem — chamado
 * sempre que a contagem muda, para o debuff acompanhar o número de acertos.
 */
async function atualizarDebuffsAplicados(ator, chaveAlvo) {
  const valorDoAlvo = contagemAtual(ator, chaveAlvo);
  // Efeitos aplicados no PRÓPRIO personagem (Um-Dois) ficam registrados com
  // alvo nulo — eles seguem a maior contagem entre os oponentes mirados, e não
  // um oponente específico. Sem isso, o bônus de Defesa só mudava ao reaplicar.
  const valorProprio = maiorContagemMirada(ator).valor;

  for (const item of poderesDeCombinacao(ator)) {
    const spec = definicaoDe(item)?.combinacao?.efeitoAlvo;
    if (!spec?.changes) continue;
    const proprio = spec.alvo === 'proprio';
    const valor = proprio ? valorProprio : valorDoAlvo;

    for (const destino of atoresComEfeitos()) {
      if (!destino.isOwner && !game.user.isGM) continue;
      const iguais = efeitosDeCombinacao(destino, {
        ator: ator.id, item: item.id, alvo: proprio ? null : chaveAlvo
      });
      const efeito = iguais[0];
      if (!efeito) continue;
      // Duplicatas somariam na ficha; deixa uma só antes de atualizar o valor
      for (const extra of iguais.slice(1)) await extra.delete();

      const changes = spec.changes(valor);
      if (!changes.length) { await efeito.delete(); continue; }
      const sinal = proprio ? '+' : '−';
      await efeito.update({ name: `${item.name} (${sinal}${valor})`, ...(ehV14() ? { 'system.changes': mudancasV14(changes) } : { changes }) });
    }
  }
}

/**
 * Refaz TODOS os efeitos de Combinação já aplicados por este personagem,
 * cada um com a contagem atual do oponente em que ele está.
 *
 * É a rede de segurança: a atualização automática cobre o caso normal, mas
 * este botão garante o acerto depois de qualquer coisa fora do previsto
 * (combate reiniciado, token trocado, efeito aplicado por outro cliente).
 *
 * @returns {Promise<number>} quantos efeitos foram refeitos
 */
async function reaplicarEfeitosCombinacao(ator) {
  const poderes = poderesDeCombinacao(ator).filter((i) => definicaoDe(i)?.combinacao?.efeitoAlvo);
  if (!poderes.length) return 0;

  let refeitos = 0;
  for (const destino of atoresComEfeitos()) {
    if (!destino.isOwner && !game.user.isGM) continue;
    for (const efeito of [...(destino.effects ?? [])]) {
      const marca = efeito.getFlag(MODULE_ID, FLAG_DEBUFF);
      if (!marca || marca.ator !== ator.id) continue;

      const item = poderes.find((i) => i.id === marca.item);
      if (!item) continue;
      const spec = definicaoDe(item).combinacao.efeitoAlvo;

      // Contagem do oponente onde o efeito está (ou a maior mirada, para
      // efeitos aplicados no próprio personagem)
      const valor = marca.alvo
        ? contagemAtual(ator, marca.alvo)
        : maiorContagemMirada(ator).valor;
      const changes = spec.changes?.(valor) ?? [];

      if (!changes.length) await efeito.delete();
      else {
        const sinal = marca.alvo ? '−' : '+';
        await efeito.update({ name: `${item.name} (${sinal}${valor})`, ...(ehV14() ? { 'system.changes': mudancasV14(changes) } : { changes }) });
      }
      refeitos++;
    }
  }
  return refeitos;
}

/**
 * Atores que podem carregar efeitos aplicados.
 *
 * Inclui os atores do mundo E os atores sintéticos dos tokens não vinculados
 * — que são a maioria dos inimigos e NÃO aparecem em `game.actors`. Sem isso,
 * o debuff aplicado num goblin nunca era reencontrado para ser atualizado.
 */
function atoresComEfeitos() {
  const lista = new Set(game.actors);
  for (const cena of game.scenes ?? []) {
    for (const token of cena.tokens ?? []) {
      if (token.actor) lista.add(token.actor);
    }
  }
  return lista;
}

/** Barra com o botão de aplicar o efeito da combinação usada. */
function montarBarraEfeitoAlvo(item) {
  const def = definicaoDe(item);
  const spec = def.combinacao.efeitoAlvo;

  const barra = document.createElement('footer');
  barra.className = 't20g-auto-barra';

  const linha = document.createElement('div');
  linha.className = 't20g-auto-linha';

  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 't20g-auto-btn t20g-auto-btn-largo';
  botao.dataset.acaoEfeito = item.id;
  botao.dataset.tooltip = spec.dica ?? '';
  const i = document.createElement('i');
  i.className = spec.icone ?? 'fa-solid fa-bolt';
  botao.append(i, ` ${spec.rotulo}`);

  linha.appendChild(botao);
  barra.appendChild(linha);
  return barra;
}

/* ─── Teste de Resistência automático ────────────────────────────────────── */

/** Flag na MENSAGEM do teste: CD e resultado, só para o Mestre ver. */
const FLAG_RESIST = 'resistenciaResultado';

/** A resistência do item ou, se ele não declara nenhuma, a que o cartão guardou (`pedirResistencia`). */
function resistenciaDe(item, message) {
  const doItem = item?.system?.resistencia;
  return doItem?.txt ? doItem : message?.flags?.[MODULE_ID]?.resistencia ?? {};
}

/** Texto da resistência que um cartão de item pede, ou "". */
export const resistenciaDoCartao = (message) => String(
  message?.flags?.[MODULE_ID]?.resistencia?.txt || message?.flags?.tormenta20?.itemData?.resistencia?.txt || '');

/** Tokens que o cartão guardou como alvos. */
function alvosDoCartao(cartao) {
  if (encaixes.alvosDoCartao) return encaixes.alvosDoCartao(cartao);
  const { cena, tokens = [] } = cartao?.flags?.[MODULE_ID]?.[FLAG_ALVOS] ?? {};
  return tokens.map((id) => game.scenes.get(cena)?.tokens.get(id)).filter((t) => t?.actor);
}

/**
 * Para outros módulos, no preCreateChatMessage: o cartão deste item pede um
 * teste que o item em si não declara (encanto de armadura, por exemplo).
 */
export function pedirResistencia(message, { txt, cd }) {
  message.updateSource({ [`flags.${MODULE_ID}.resistencia`]: { txt, cd } });
  encaixes.aoPedirResistencia?.(message);
}

/** Dos alvos, os que cabem a quem clicou: ao Mestre, só as ameaças (personagens rolam os próprios testes). */
const alvosParaTestar = (cartao) => alvosDoCartao(cartao)
  .filter((t) => t.actor.isOwner && !(game.user.isGM && t.actor.hasPlayerOwner));

/**
 * Rola o teste de resistência nos tokens selecionados no momento do clique
 * (ou nos alvos do cartão: ver `alvosNoLugarDaSelecao`).
 * Vários rolam todos juntos, sem esperar um pelo outro.
 */
async function rolarTesteResistencia(item, chave, ev, cartao = null, alvos = null, janela = null) {
  alvos ??= alvosNoLugarDaSelecao({
    selecionados: canvas?.tokens?.controlled ?? [], autor: item?.actor ?? null, doCartao: alvosParaTestar(cartao)
  });
  const selecionados = (alvos ?? canvas?.tokens?.controlled ?? [])
    .map((t) => t.actor)
    .filter((a) => a?.isOwner);
  // Sem nada selecionado no canvas, cai pro personagem vinculado do próprio
  // usuário (game.user.character) — é o caminho comum do jogador, que quase
  // nunca seleciona o próprio token pra reagir a um teste de resistência.
  // Pedir seleção é o ÚLTIMO recurso, só quando nem isso existe.
  const atores = selecionados.length ? selecionados : [game.user?.character].filter(Boolean);
  if (!atores.length) {
    return ui.notifications.warn(game.i18n.localize('T20HaydGMTools.ResistSemAlvo'));
  }

  const { cd: cdPedida, txt = '' } = resistenciaDe(item, cartao);
  const cd = Number(cdPedida) || 0;
  // Fixado antes das janelas: a seleção pode mudar enquanto elas estão abertas.
  const tokens = new Map(atores.map((ator) => [ator,
    alvos?.find((t) => t.actor === ator)
      ?? canvas?.tokens?.controlled?.find((t) => t.actor === ator)?.document
      ?? ator.token ?? ator.getActiveTokens(true, true)[0] ?? null]));

  if (encaixes.prepararTeste) {
    const pronto = await encaixes.prepararTeste({ atores, nome: tokens.get(atores[0])?.name ?? atores[0].name, chave, ev, janela });
    if (!pronto) return;
    ({ chave, ev } = pronto);
  }

  await Promise.all(atores.map(async (ator) => {
    let mensagem;
    rolandoDoCartao.add(ator.uuid);
    try {
      mensagem = await ator.rollPericia(chave, { event: ev });
    } catch (err) {
      // Erro aqui é a causa mais provável de "não aparece nada no chat":
      // sem isto, uma falha no rollPericia nativo (ex.: um campo que só
      // existe na ficha completa, ausente numa Ameaça/Personagem do Mestre)
      // desaparecia em silêncio, sem aviso nenhum pro Mestre.
      console.error(`${MODULE_ID} | Falha ao rolar resistência de ${ator.name}`, err);
      ui.notifications.error(
        game.i18n.format('T20HaydGMTools.ResistFalhaRolar', { nome: ator.name })
      );
      return;
    } finally {
      rolandoDoCartao.delete(ator.uuid);
    }
    // `rollPericia` devolve undefined se o jogador cancelar o diálogo — e a
    // CD só existe quando a resistência tem atributo configurado.
    if (!mensagem) return;
    const token = tokens.get(ator);
    // Quem testou contra qual cartão.
    const origem = cartao ? {
      mensagem: encaixes.cartaoDoTeste?.(cartao) ?? cartao.id,
      ator: ator.uuid, token: token?.id ?? null, cena: token?.parent?.id ?? null, lote: alvos?.length > 1,
      pericia: ator.system?.pericias?.[chave]?.label ?? null
    } : null;
    try {
      if (cd) await anotarResultadoResistencia(mensagem, { cd, txt, origem });
      // Sem CD não há veredito, mas o alvo e o total interessam ao Mestre.
      else if (origem) await mensagem.setFlag(MODULE_ID, FLAG_RESIST, { cd: 0, passou: null, origem });
    } catch (err) {
      // A rolagem já está no chat; só a nota de veredito falhou — não
      // esconde o que já funcionou atrás de um aviso.
      console.error(`${MODULE_ID} | Falha ao anotar o resultado da resistência de ${ator.name}`, err);
    }
  }));
}

/**
 * Acrescenta ao cartão do teste (já criado por `rollPericia`) se bateu a CD
 * da habilidade — visível só para o Mestre (a marca `data-gm-only` some para
 * quem não é Mestre, ver `renderChatMessageHTML` em hooks.mjs). O total
 * rolado continua público para todo mundo; isto só anota o veredito ao lado.
 */
export async function anotarResultadoResistencia(message, { cd, txt, origem = null }) {
  const total = Number(message.rolls?.[0]?.total);
  if (!Number.isFinite(total)) return;
  const passou = passouNoTeste(total, cd);
  const esc = foundry.utils.escapeHTML;

  const wrapper = document.createElement('div');
  wrapper.innerHTML = message.content;
  const alvo = wrapper.querySelector('.tormenta20.chat-card') ?? wrapper;
  alvo.insertAdjacentHTML('beforeend', `
    <p class="t20g-resist-veredito" data-gm-only="1">
      <i class="fa-solid ${passou ? 'fa-shield-halved' : 'fa-skull'}"></i>
      <b>${passou
    ? game.i18n.localize('T20HaydGMTools.ResistSucesso')
    : game.i18n.localize('T20HaydGMTools.ResistFracasso')}</b>
      — CD: ${cd}${txt ? ` <span class="t20g-resist-texto">(${esc(txt)})</span>` : ''}
    </p>`);

  await message.update({
    content: wrapper.innerHTML,
    [`flags.${MODULE_ID}.${FLAG_RESIST}`]: { total, cd, passou, ...(origem ? { origem } : {}) }
  });
}

/**
 * Botão(ões) de rolar o teste de resistência, largo e no rodapé como o
 * "Colocar Área de Efeito" nativo — no cartão da PRÓPRIA magia/poder que cita
 * Reflexos, Fortitude ou Vontade em `system.resistencia.txt`.
 *
 * Não é uma automação configurável: é inferida do próprio texto, igual ao
 * Engenhoqueiro ser inferido de `system.tipo === "eng"`. Por isso fica FORA
 * de `injetarControlesAutomacao`, que corta cedo quando o item não tem
 * nenhuma automação configurada — uma Bola de Fogo comum nunca teria uma.
 */
/**
 * Último elemento NATIVO do cartão (não injetado por nós) — é depois dele que
 * o botão de resistência entra, nunca no fim do cartão. Na prática costuma
 * ser o footer do "Colocar Área de Efeito" ou o de aplicar efeitos, mas
 * funciona igual sem os dois (toque, alvo único...): cai no último elemento
 * antes de qualquer `.t20g-auto-barra`, que é a marca de tudo que os domínios
 * deste módulo acrescentam.
 */
function ultimoElementoNativo(card) {
  const filhos = [...card.children];
  for (let i = filhos.length - 1; i >= 0; i--) {
    if (!filhos[i].classList.contains('t20g-auto-barra')) return filhos[i];
  }
  return null;
}

/**
 * Os testes que um cartão pede, prontos para rolar em tokens escolhidos (e não
 * na seleção do mapa).
 */
export function testesDoCartao(message) {
  if (!automacoesAtivas()) return [];
  const wrapper = document.createElement('div');
  wrapper.innerHTML = message.content;
  const card = wrapper.querySelector('.chat-card.item-card');
  const item = card ? atorDoCard(card, message)?.items?.get(card.dataset.itemId) : null;
  const resistencia = item ? resistenciaDe(item, message) : {};
  return testesCitados(resistencia.txt).map(({ chave, rotulo }) => ({
    chave,
    rotulo,
    // A do item: a que vai gravada no cartão ainda não foi calculada.
    cd: Number(resistencia.cd) || 0,
    rolar: (tokens, ev, janela) => rolarTesteResistencia(item, chave, ev, message, tokens, janela)
  }));
}

export function injetarBotaoResistencia(message, html) {
  if (!automacoesAtivas()) return;
  const container = html?.querySelector ? html : (html?.[0] ?? null);
  const card = container?.querySelector?.('.chat-card.item-card');
  if (!card || card.querySelector('.t20g-resist-barra')) return;

  const ator = atorDoCard(card, message);
  const item = ator?.items?.get(card.dataset.itemId);
  const testes = item ? testesCitados(resistenciaDe(item, message).txt) : [];
  if (!testes.length) return;

  // Fica junto do "Colocar Área de Efeito" nativo, não junto das automações
  // específicas de item (Aparatos, contadores…) — não tem nada a ver com
  // elas. `ancora` avança a cada teste, pra dois testes citados no mesmo
  // texto ficarem em ordem, um embaixo do outro.
  let ancora = ultimoElementoNativo(card);

  for (const { chave, rotulo } of testes) {
    const barra = document.createElement('footer');
    barra.className = 't20g-auto-barra t20g-resist-barra';
    const linha = document.createElement('div');
    linha.className = 't20g-auto-linha';

    const botao = criarBotao(item, 'resistencia', 'fa-dice-d20', null,
      { largo: true, dataset: { chave } });
    botao.append(` ${game.i18n.format('T20HaydGMTools.ResistBotao', { teste: rotulo })}`);
    const dica = encaixes.dicaDoBotao?.();
    if (dica) botao.dataset.tooltip = dica;

    botao.addEventListener('click', async (ev) => {
      ev.preventDefault();
      botao.disabled = true;
      try { await rolarTesteResistencia(item, chave, ev, message); }
      catch (err) { console.error(`${MODULE_ID} | Falha ao rolar teste de resistência`, err); }
      finally { botao.disabled = false; }
    });

    linha.appendChild(botao);
    barra.appendChild(linha);
    if (ancora) ancora.insertAdjacentElement('afterend', barra);
    else card.appendChild(barra);
    ancora = barra;
  }
}

/**
 * Barra de contagem das Combinações: UMA linha por oponente mirado.
 *
 * A contagem é individual por inimigo, então com vários alvos marcados cada um
 * ganha a própria linha e os próprios botões — nada de adivinhar "o alvo".
 */
function montarBarraCombinacoes(ator, { completo, message }) {
  const controla = podeControlar(ator);
  // O alvo do cartão é o que QUEM ROLOU mirou, congelado na mensagem. A mira
  // atual só é lida quando alguém aciona explicitamente "trocar alvo".
  const alvos = alvosDaBarra(message);

  // Espectador sem nada registrado não precisa de barra nenhuma no cartão.
  if (!controla && !alvos.length) return null;

  const barra = document.createElement('footer');
  barra.className = 't20g-auto-barra t20g-comb-barra';
  barra.dataset.actorId = ator.id;
  barra.dataset.completo = completo ? '1' : '0';

  if (!alvos.length) {
    const linha = document.createElement('div');
    linha.className = 't20g-auto-linha';
    const rotulo = document.createElement('div');
    rotulo.className = 't20g-auto-rotulo';
    const icone = document.createElement('i');
    icone.className = 'fa-solid fa-hand-fist';
    rotulo.append(icone, ` ${game.i18n.localize('T20HaydGMTools.CombContagem')}`);
    const dica = document.createElement('span');
    dica.className = 't20g-comb-alvo';
    dica.textContent = game.i18n.localize('T20HaydGMTools.CombSemAlvo');
    rotulo.appendChild(dica);
    linha.appendChild(rotulo);
    barra.appendChild(linha);
  } else for (const alvo of alvos) {
    const valor = contagemAtual(ator, alvo.id);

    const linha = document.createElement('div');
    linha.className = 't20g-auto-linha';

    const rotulo = document.createElement('div');
    rotulo.className = 't20g-auto-rotulo';
    const icone = document.createElement('i');
    icone.className = 'fa-solid fa-hand-fist';
    rotulo.append(icone, ` ${game.i18n.localize('T20HaydGMTools.CombContagem')}: `);
    const numero = document.createElement('b');
    numero.textContent = `+${valor}`;
    rotulo.appendChild(numero);
    const nomeAlvo = document.createElement('span');
    nomeAlvo.className = 't20g-comb-alvo';
    nomeAlvo.textContent = game.i18n.format('T20HaydGMTools.CombVs', { alvo: alvo.name });
    rotulo.appendChild(nomeAlvo);
    linha.appendChild(rotulo);

    const botao = (acao, ic, dica) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 't20g-auto-btn';
      b.dataset.acaoComb = acao;
      b.dataset.actorId = ator.id;
      b.dataset.tokenId = alvo.id;   // cada linha age no SEU oponente
      b.dataset.tooltip = dica;
      const i = document.createElement('i');
      i.className = `fa-solid ${ic}`;
      b.appendChild(i);
      return b;
    };

    if (podeControlar(ator)) {
      linha.appendChild(botao('menos', 'fa-minus',
        game.i18n.format('T20HaydGMTools.CombDiminuirAlvo', { alvo: alvo.name })));
      linha.appendChild(botao('mais', 'fa-plus',
        game.i18n.format('T20HaydGMTools.CombAumentarAlvo',
          { valor: incrementoDaContagem(ator), alvo: alvo.name })));
      if (completo) {
        linha.appendChild(botao('zerar', 'fa-rotate-left',
          game.i18n.format('T20HaydGMTools.CombZerarAlvo', { alvo: alvo.name })));
      }
    }
    barra.appendChild(linha);
  }

  // O autor da rolagem e o Mestre podem corrigir/definir o alvo do cartão.
  // A mudança é gravada na mensagem, portanto todos os clientes veem o mesmo
  // oponente; apenas mudar a mira local não altera nada.
  const linhaAlvo = montarLinhaTrocaAlvo(message, ator, alvos, 'acaoComb');
  if (linhaAlvo) barra.appendChild(linhaAlvo);

  // Botão de segurança: refaz os efeitos já aplicados nas criaturas com a
  // contagem atual de cada uma.
  if (completo && podeControlar(ator)) {
    const rodape = document.createElement('div');
    rodape.className = 't20g-auto-linha';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 't20g-auto-btn t20g-auto-btn-largo';
    b.dataset.acaoComb = 'reaplicar';
    b.dataset.actorId = ator.id;
    b.dataset.tooltip = game.i18n.localize('T20HaydGMTools.CombReaplicarDica');
    const i = document.createElement('i');
    i.className = 'fa-solid fa-arrows-rotate';
    b.append(i, ` ${game.i18n.localize('T20HaydGMTools.CombReaplicar')}`);
    rodape.appendChild(b);
    barra.appendChild(rodape);
  }

  return barra;
}


/* ─── Estudar o Adversário ───────────────────────────────────────────────── */

/** Flag no ATOR: `{ [tokenId]: { n, r, c } }` — ver estudar-adversario.mjs. */
const FLAG_ESTUDO = 'estudarAdversario';

/** Poderes do ator com a automação de estudo. */
function poderesDeEstudo(ator) {
  return ator?.items?.filter((i) => definicaoDe(i)?.estudo) ?? [];
}

const indiceEstudo = new IndiceAtoresAutomacoes(
  (ator) => poderesDeEstudo(ator).length > 0
);

/** Registro do ator contra um oponente, já normalizado. */
function registroEstudo(ator, chaveAlvo) {
  const tudo = ator?.getFlag?.(MODULE_ID, FLAG_ESTUDO) ?? {};
  return normalizarEstudo(tudo[chaveAlvo]);
}

/** Pontos acumulados contra um oponente. */
function contagemEstudo(ator, chaveAlvo) {
  return chaveAlvo ? registroEstudo(ator, chaveAlvo).n : 0;
}

/** Maior estudo entre os oponentes mirados, com o token correspondente. */
function maiorEstudoMirado(ator) {
  let melhor = { valor: 0, token: null };
  for (const token of alvosMirados()) {
    const valor = contagemEstudo(ator, token.id);
    if (valor > melhor.valor || !melhor.token) melhor = { valor, token };
  }
  return melhor;
}

/** Grava (ou remove) o registro de um oponente. */
async function gravarEstudo(ator, chaveAlvo, registro) {
  const tudo = foundry.utils.deepClone(ator.getFlag(MODULE_ID, FLAG_ESTUDO) ?? {});
  if (registro) {
    tudo[chaveAlvo] = registro;
    await ator.setFlag(MODULE_ID, FLAG_ESTUDO, tudo);
    return;
  }
  // setFlag faz MERGE: apagar a chave do objeto não a remove no banco.
  delete tudo[chaveAlvo];
  await ator.update({
    ...apagarChave(`flags.${MODULE_ID}.${FLAG_ESTUDO}.${chaveAlvo}`)
  });
}

/** Registra um ataque errado contra o oponente. */
async function somarEstudo(ator, chaveAlvo) {
  await gravarEstudo(ator, chaveAlvo, registrarEstudo(registroEstudo(ator, chaveAlvo)));
  await sincronizarEstudo(ator);
}

/** Desfaz o último ponto contra aquele oponente. */
async function subtrairEstudo(ator, chaveAlvo) {
  const atual = registroEstudo(ator, chaveAlvo);
  if (atual.n <= 0) {
    return ui.notifications.info(game.i18n.localize('T20HaydGMTools.EstudoNoMinimo'));
  }
  await gravarEstudo(ator, chaveAlvo, desfazerEstudo(atual));
  await sincronizarEstudo(ator);
}

/** Zera o estudo contra aquele oponente. */
async function zerarEstudo(ator, chaveAlvo) {
  await gravarEstudo(ator, chaveAlvo, null);
  await sincronizarEstudo(ator);
}

/** Define diretamente os pontos de Estudo de um inimigo e repinta seus cartões. */
async function definirEstudo(ator, chaveAlvo, valor) {
  const novo = Math.max(0, Math.trunc(Number(valor) || 0));
  if (!chaveAlvo || novo === contagemEstudo(ator, chaveAlvo)) return false;

  await gravarEstudo(ator, chaveAlvo, novo > 0 ? { n: novo } : null);
  await sincronizarEstudo(ator);
  atualizarBarrasEstudo(ator);
  return true;
}

/**
 * Fila por ator, pelo mesmo motivo das Combinações: trocar de alvo dispara
 * duas sincronizações e a do valor antigo não pode terminar por último.
 */
const _filaEstudo = new Map();

function sincronizarEstudo(ator) {
  if (!ator?.id) return Promise.resolve();
  const anterior = _filaEstudo.get(ator.id) ?? Promise.resolve();
  const proxima = anterior.catch(() => {}).then(() => _sincronizarEstudo(ator));
  _filaEstudo.set(ator.id, proxima);
  return proxima;
}

/**
 * Põe o efeito de uso em dia com o oponente mirado.
 *
 * Diferente das Combinações, o efeito vem LIGADO: o bônus é automático contra
 * aquele alvo, não uma escolha do jogador. Sem alvo mirado (ou com contagem
 * zero) o efeito sai da ficha, para não sugerir um bônus que não existe.
 */
async function _sincronizarEstudo(ator) {
  if (!ator?.isOwner) return;
  const poderes = poderesDeEstudo(ator);
  if (!poderes.length) return;

  const { valor, token } = maiorEstudoMirado(ator);
  const contra = token ? ` vs ${token.name}` : '';

  for (const item of poderes) {
    const def = definicaoDe(item);
    const changes = def.estudo.changes(valor);
    const efeito = efeitoPorChave(ator, item.id);

    if (!changes.length) {
      if (efeito) await efeito.delete();
      continue;
    }

    const dados = {
      name: ehV14() ? item.name : `${item.name} (+${bonusDoEstudo(valor)}${contra})`,
      img: item.img,
      ...(ehV14() ? { description: descricaoDeUso(`Estudo +${bonusDoEstudo(valor)}${contra}:`, `${textoDasMudancas(changes)}.`) } : {}),
      disabled: false,
      changes,
      flags: {
        tormenta20: { onuse: true, ...def.estudo.alvos },
        [MODULE_ID]: { [FLAG_ORIGEM]: item.id }
      }
    };

    if (efeito) {
      if (!efeitoEmDia(efeito, dados)) await efeito.update(paraOSistema(dados));
    } else {
      await criarEfeitoDoPoder(item, dados);
    }
  }
}

/** Atualiza as barras de estudo já renderizadas no chat. */
function atualizarBarrasEstudo(ator) {
  const seletor = `.t20g-estudo-barra[data-actor-id="${CSS.escape(ator.id)}"]`;
  for (const barra of document.querySelectorAll(seletor)) {
    const item = ator.items.get(barra.dataset.itemId);
    if (!item) continue;
    const nova = montarBarraEstudo(item, {
      completo: barra.dataset.completo === '1',
      message: mensagemDaBarra(barra)
    });
    if (!nova) { barra.remove(); continue; }
    if (nova.outerHTML === barra.outerHTML) continue;
    barra.replaceWith(nova);
  }
}

/** Estudos ainda acesos, por ator e oponente (para o lembrete de fim de cena). */
function estudosAcesos() {
  const acesos = [];
  for (const ator of indiceEstudo.listar()) {
    const tudo = ator.getFlag(MODULE_ID, FLAG_ESTUDO) ?? {};
    for (const [tokenId, registro] of Object.entries(tudo)) {
      const { n } = normalizarEstudo(registro);
      if (n <= 0) continue;
      // Oponente que saiu da mesa não entra no aviso — só na limpeza.
      const oponente = nomeDoToken(tokenId);
      if (!oponente) continue;
      acesos.push({ ator, tokenId, valor: n, oponente });
    }
  }
  return acesos;
}

/** Todos os registros persistidos, inclusive de tokens que já saíram da cena. */
function estudosRegistrados() {
  const registros = [];
  for (const ator of indiceEstudo.listar()) {
    const tudo = ator.getFlag(MODULE_ID, FLAG_ESTUDO) ?? {};
    for (const tokenId of Object.keys(tudo)) registros.push({ ator, tokenId });
  }
  return registros;
}

/**
 * Barra da contagem de estudo: uma linha por alvo persistido no cartão.
 *
 * O rótulo usa o nome e o ícone do próprio poder, como nas automações de
 * contador (Sangue dos Inimigos e afins) — é assim que o jogador reconhece
 * de onde vem o bônus no cartão.
 */
function montarBarraEstudo(item, { completo, message }) {
  const ator = item.actor;
  const def = definicaoDe(item);
  const controla = podeControlar(ator);
  // Mesma regra da barra de Combinações: o alvo vem da rolagem e permanece
  // congelado na mensagem até uma troca explícita no cartão.
  const alvos = alvosDaBarra(message);

  if (!controla && !alvos.length) return null;

  const barra = document.createElement('footer');
  barra.className = 't20g-auto-barra t20g-estudo-barra';
  barra.dataset.actorId = ator.id;
  barra.dataset.itemId = item.id;
  barra.dataset.completo = completo ? '1' : '0';

  const cabecalho = (linha) => {
    const rotulo = document.createElement('div');
    rotulo.className = 't20g-auto-rotulo';
    const icone = document.createElement('i');
    icone.className = def.icone ?? 'fa-solid fa-wand-magic-sparkles';
    rotulo.append(icone, ` ${item.name}`);
    linha.appendChild(rotulo);
    return rotulo;
  };

  if (!alvos.length) {
    const linha = document.createElement('div');
    linha.className = 't20g-auto-linha';
    const rotulo = cabecalho(linha);
    const dica = document.createElement('span');
    dica.className = 't20g-comb-alvo';
    dica.textContent = game.i18n.localize('T20HaydGMTools.CombSemAlvo');
    rotulo.appendChild(dica);
    barra.appendChild(linha);
  } else for (const alvo of alvos) {
    const valor = contagemEstudo(ator, alvo.id);

    const linha = document.createElement('div');
    linha.className = 't20g-auto-linha';
    const rotulo = cabecalho(linha);
    rotulo.append(': ');
    const numero = document.createElement('b');
    // O que interessa na mesa é o bônus, não a quantidade de pontos.
    numero.textContent = `+${bonusDoEstudo(valor)}`;
    rotulo.appendChild(numero);
    const nomeAlvo = document.createElement('span');
    nomeAlvo.className = 't20g-comb-alvo';
    nomeAlvo.textContent = game.i18n.format('T20HaydGMTools.CombVs', { alvo: alvo.name });
    rotulo.appendChild(nomeAlvo);

    const botao = (acao, ic, dica) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 't20g-auto-btn';
      b.dataset.acaoEstudo = acao;
      b.dataset.actorId = ator.id;
      b.dataset.tokenId = alvo.id;
      b.dataset.tooltip = dica;
      const i = document.createElement('i');
      i.className = `fa-solid ${ic}`;
      b.appendChild(i);
      return b;
    };

    if (podeControlar(ator)) {
      linha.appendChild(botao('menos', 'fa-minus',
        game.i18n.format('T20HaydGMTools.EstudoDiminuirAlvo', { alvo: alvo.name })));
      linha.appendChild(botao('mais', 'fa-plus',
        game.i18n.format('T20HaydGMTools.EstudoAumentarAlvo', { alvo: alvo.name })));
      if (completo) {
        linha.appendChild(botao('zerar', 'fa-rotate-left',
          game.i18n.format('T20HaydGMTools.EstudoZerarAlvo', { alvo: alvo.name })));
      }
    }
    barra.appendChild(linha);
  }

  const linhaAlvo = montarLinhaTrocaAlvo(message, ator, alvos, 'acaoEstudo');
  if (linhaAlvo) barra.appendChild(linhaAlvo);

  return barra;
}

/* ─── Marca da Presa (Caçador) ───────────────────────────────────────────── */

/** Flag no ATOR: `{ [tokenId]: { item, aumentos, dobrado } }` — presas marcadas. */
const FLAG_MARCA = 'marcaDaPresa';
/** Flag no ITEM: `{ base, passos, nivel }` — ajustes do jogador (homebrew). */
const FLAG_MARCA_CONFIG = 'marcaConfig';
/** Flag no EFEITO visual da presa: `{ ator, token }`. */
const FLAG_MARCA_VISUAL = 'marcaVisual';

/** Poderes com a automação da marca. Só o primeiro gera bônus. */
function poderesDeMarca(ator) {
  return ator?.items?.filter((i) => definicaoDe(i)?.marca) ?? [];
}

/** Poderes "Inimigo de" do ator (dobram a marca contra o tipo escolhido). */
function poderesInimigo(ator) {
  return ator?.items?.filter((i) => definicaoDe(i)?.marcador === 'inimigo') ?? [];
}

/** Poderes Espreitar do ator. Só o primeiro gera bônus. */
function poderesDeEspreitar(ator) {
  return ator?.items?.filter((i) => definicaoDe(i)?.espreitar) ?? [];
}

/** Poderes Ponto Fraco do ator. Só o primeiro gera bônus. */
function poderesDePontoFraco(ator) {
  return ator?.items?.filter((i) => definicaoDe(i)?.pontoFraco) ?? [];
}

const indiceMarca = new IndiceAtoresAutomacoes(
  (ator) => poderesDeMarca(ator).length > 0
);

function configDaMarca(item) {
  return normalizarConfig(item?.getFlag?.(MODULE_ID, FLAG_MARCA_CONFIG));
}

/** Nível que conta para a marca (o da configuração vence) e a tabela da classe. */
function nivelDaMarcaDoAtor(ator, item) {
  const classes = (ator?.items ?? [])
    .filter((i) => i.type === 'classe')
    .map((i) => ({ nome: i.name, nivel: i.system?.niveis }));
  const { nivel: automatico, tabela } = nivelDaMarca(classes);
  const cfg = configDaMarca(item);
  return { nivel: cfg.nivel || automatico || 1, automatico, tabela };
}

/** Dado da marca (sem o dobro) para uma quantidade de PM extras. */
function dadoDaMarcaDoAtor(ator, item, aumentos) {
  const { tabela } = nivelDaMarcaDoAtor(ator, item);
  return dadoDaMarca({ aumentos, config: configDaMarca(item), tabela });
}

function registroMarca(ator, tokenId) {
  const tudo = ator?.getFlag?.(MODULE_ID, FLAG_MARCA) ?? {};
  return tokenId ? normalizarMarca(tudo[tokenId]) : null;
}

/**
 * Dado (antes do dobro), fórmula e bônus do Espreitar (0 sem o poder) que a
 * marca contra um token vale agora.
 */
function valorDaMarca(ator, tokenId) {
  const registro = registroMarca(ator, tokenId);
  const item = poderesDeMarca(ator)[0];
  if (!registro || !item) return null;
  const dado = dadoDaMarcaDoAtor(ator, item, registro.aumentos);
  return {
    registro,
    dado,
    formula: formulaDaMarca(dado, { dobrado: registro.dobrado }),
    espreitar: poderesDeEspreitar(ator).length ? bonusDeEspreitar(registro) : 0,
    pontoFraco: poderesDePontoFraco(ator).length ? bonusDePontoFraco(registro) : 0
  };
}

/** Primeira presa marcada entre os tokens mirados. */
function marcaMirada(ator) {
  for (const token of alvosMirados()) {
    const valor = valorDaMarca(ator, token.id);
    if (valor) return { token, ...valor };
  }
  return null;
}

/** Fila por ator, pelo mesmo motivo das Combinações e do Estudo. */
const _filaMarca = new Map();

function sincronizarMarca(ator) {
  if (!ator?.id) return Promise.resolve();
  const anterior = _filaMarca.get(ator.id) ?? Promise.resolve();
  const proxima = anterior.catch(() => {}).then(() => _sincronizarMarca(ator));
  _filaMarca.set(ator.id, proxima);
  return proxima;
}

/**
 * Efeito de uso LIGADO com o dado da presa mirada (como no Estudo: o bônus é
 * automático contra ela). Sem presa mirada o efeito sai da ficha. Com dois
 * poderes de marca na ficha, só o primeiro dá bônus — senão o dado somaria
 * duas vezes.
 */
async function _sincronizarMarca(ator) {
  if (!ator?.isOwner) return;
  const marca = marcaMirada(ator);
  await sincronizarEspreitar(ator, marca);
  await sincronizarPontoFraco(ator, marca);

  const [principal, ...repetidos] = poderesDeMarca(ator);
  for (const item of repetidos) {
    for (const ef of efeitosDoItem(ator, item.id)) await ef.delete();
  }
  if (!principal) return;

  const def = definicaoDe(principal);
  const efeito = efeitoPorChave(ator, principal.id);
  if (!marca) {
    if (efeito) await efeito.delete();
    return;
  }

  const changes = [{ key: 'dano', mode: 2, value: marca.formula, priority: 20 }];
  const dados = {
    name: ehV14() ? principal.name : `${principal.name} (${marca.formula} vs ${marca.token.name})`,
    img: principal.img,
    ...(ehV14() ? { description: descricaoDeUso(`Presa: ${marca.token.name}:`, `+${marca.formula} no dano.`) } : {}),
    disabled: false,
    changes,
    flags: {
      tormenta20: { onuse: true, custo: '0', ...def.marca.alvos },
      [MODULE_ID]: { [FLAG_ORIGEM]: principal.id }
    }
  };
  if (efeito) {
    if (!efeitoEmDia(efeito, dados)) await efeito.update(paraOSistema(dados));
  } else {
    await criarEfeitoDoPoder(principal, dados);
  }
}

/**
 * Efeito de uso LIGADO do Espreitar, no mesmo molde da marca: acompanha a presa
 * mirada e sai sem ela. Com dois poderes na ficha, só o primeiro dá bônus.
 */
async function sincronizarEspreitar(ator, marca) {
  const [principal, ...repetidos] = poderesDeEspreitar(ator);
  for (const item of repetidos) {
    for (const ef of efeitosDoItem(ator, item.id)) await ef.delete();
  }
  if (!principal) return;

  const efeito = efeitoPorChave(ator, principal.id);
  if (!marca?.espreitar) {
    if (efeito) await efeito.delete();
    return;
  }

  const { alvos, changes: mudancas } = definicaoDe(principal).espreitar;
  const changes = mudancas(marca.espreitar);
  const dados = {
    name: ehV14() ? principal.name : `${principal.name} (+${marca.espreitar} vs ${marca.token.name})`,
    img: principal.img,
    ...(ehV14() ? { description: descricaoDeUso(`Presa: ${marca.token.name}:`, `${textoDasMudancas(changes)}.`) } : {}),
    disabled: false,
    changes,
    flags: {
      tormenta20: { onuse: true, custo: '0', ...alvos },
      [MODULE_ID]: { [FLAG_ORIGEM]: principal.id }
    }
  };
  if (efeito) {
    if (!efeitoEmDia(efeito, dados)) await efeito.update(paraOSistema(dados));
  } else {
    await criarEfeitoDoPoder(principal, dados);
  }
}

/**
 * Efeito de uso LIGADO do Ponto Fraco: margem de ameaça maior contra a presa
 * mirada, no mesmo molde do Espreitar.
 */
async function sincronizarPontoFraco(ator, marca) {
  const [principal, ...repetidos] = poderesDePontoFraco(ator);
  for (const item of repetidos) {
    for (const ef of efeitosDoItem(ator, item.id)) await ef.delete();
  }
  if (!principal) return;

  const efeito = efeitoPorChave(ator, principal.id);
  if (!marca?.pontoFraco) {
    if (efeito) await efeito.delete();
    return;
  }

  const { alvos, changes: mudancas } = definicaoDe(principal).pontoFraco;
  const changes = mudancas(marca.pontoFraco);
  const dados = {
    name: ehV14() ? principal.name : `${principal.name} (+${marca.pontoFraco} ameaça vs ${marca.token.name})`,
    img: principal.img,
    ...(ehV14() ? { description: descricaoDeUso(`Presa: ${marca.token.name}:`, `+${marca.pontoFraco} na margem de ameaça.`) } : {}),
    disabled: false,
    changes,
    flags: {
      tormenta20: { onuse: true, custo: '0', ...alvos },
      [MODULE_ID]: { [FLAG_ORIGEM]: principal.id }
    }
  };
  if (efeito) {
    if (!efeitoEmDia(efeito, dados)) await efeito.update(paraOSistema(dados));
  } else {
    await criarEfeitoDoPoder(principal, dados);
  }
}

/**
 * Janela de marcar: PM extras (a tabela da classe) e, para cada poder
 * "Inimigo de", se a presa é daquele tipo. O módulo não tenta descobrir o
 * tipo da criatura — quem marca decide.
 */
async function abrirDialogoMarca(ator, item, nomeAlvo, anterior = null) {
  const { nivel, tabela } = nivelDaMarcaDoAtor(ator, item);
  const maximo = aumentosDisponiveis(nivel, tabela);
  const esc = foundry.utils.escapeHTML;
  // Remarcar a mesma presa abre com o que ela já tinha; marcar uma nova, no
  // maior bônus — é o que quase sempre se escolhe.
  const escolhido = Math.min(anterior?.aumentos ?? maximo, maximo);
  // Ajustes de Gerenciar automações mudam todos os dados da lista; sem este
  // aviso o dado parece errado para quem esqueceu que os configurou.
  const cfg = configDaMarca(item);
  const ajustes = [
    cfg.passos ? game.i18n.format('T20HaydGMTools.MarcaAvisoPassos', { n: cfg.passos }) : '',
    cfg.base !== PROGRESSAO_MARCA[0] ? game.i18n.format('T20HaydGMTools.MarcaAvisoBase', { base: cfg.base }) : ''
  ].filter(Boolean).join(' · ');
  const avisoAjustes = ajustes
    ? `<p class="t20g-marca-aviso"><i class="fa-solid fa-triangle-exclamation"></i> ${ajustes}
        <span class="notes">${game.i18n.localize('T20HaydGMTools.MarcaAvisoOnde')}</span></p>`
    : '';
  const opcoes = Array.from({ length: maximo + 1 }, (_, k) => {
    const dado = dadoDaMarcaDoAtor(ator, item, k);
    const custo = k ? game.i18n.format('T20HaydGMTools.MarcaPmExtra', { n: k }) : game.i18n.localize('T20HaydGMTools.MarcaSemPmExtra');
    return `<option value="${k}" data-dado="${dado}" ${k === escolhido ? 'selected' : ''}>${dado} — ${custo}</option>`;
  }).join('');
  const inimigos = poderesInimigo(ator).map((p, i) => `
    <label class="t20g-auto-item">
      <input type="checkbox" name="inimigo" value="${p.id}" ${anterior?.dobrado && i === 0 ? 'checked' : ''}>
      <i class="${definicaoDe(p).icone}"></i>
      <span class="t20g-auto-nome">${esc(p.name)}
        <span class="notes">— ${game.i18n.localize('T20HaydGMTools.MarcaInimigoDica')}</span></span>
    </label>`).join('');
  const temEspreitar = poderesDeEspreitar(ator).length > 0;
  const temPontoFraco = poderesDePontoFraco(ator).length > 0;

  const resposta = await DialogV2.wait({
    window: { title: game.i18n.format('T20HaydGMTools.MarcaTitulo', { alvo: nomeAlvo }), icon: 'fa-solid fa-crosshairs' },
    position: { width: 420 },
    content: `<div class="t20g-auto-dialogo t20g-marca-dialogo">
        <p>${game.i18n.format('T20HaydGMTools.MarcaIntro', { alvo: esc(nomeAlvo) })}</p>
        <label class="t20g-marca-campo">
          <span>${game.i18n.localize('T20HaydGMTools.MarcaBonus')}</span>
          <select name="aumentos">${opcoes}</select>
        </label>
        <p class="notes">${game.i18n.format('T20HaydGMTools.MarcaNivel', { nivel })}</p>
        ${avisoAjustes}
        ${inimigos ? `<div class="t20g-auto-grupo">${inimigos}</div>` : ''}
        <p class="t20g-marca-resultado">${game.i18n.localize('T20HaydGMTools.MarcaResultado')} <b></b></p>
      </div>`,
    buttons: [
      {
        action: 'marcar',
        label: game.i18n.localize('T20HaydGMTools.MarcaMarcar'),
        icon: 'fa-solid fa-crosshairs',
        default: true,
        callback: (_ev, botao) => ({
          aumentos: Number(botao.form.elements.aumentos.value) || 0,
          dobrado: [...botao.form.querySelectorAll('input[name="inimigo"]')].some((c) => c.checked)
        })
      },
      { action: 'cancelar', label: game.i18n.localize('T20HaydGMTools.AutoCancelar'), icon: 'fa-solid fa-xmark' }
    ],
    render: (_ev, dialogo) => {
      const el = dialogo.element;
      const resultado = el.querySelector('.t20g-marca-resultado b');
      const atualizar = () => {
        const select = el.querySelector('select[name="aumentos"]');
        const dado = select.selectedOptions[0]?.dataset.dado;
        const dobrado = [...el.querySelectorAll('input[name="inimigo"]')].some((c) => c.checked);
        const espreitar = temEspreitar
          ? ` · ${game.i18n.format('T20HaydGMTools.MarcaEspreitar', { n: bonusDeEspreitar({ aumentos: select.value, dobrado }) })}`
          : '';
        const pontoFraco = temPontoFraco
          ? ` · ${game.i18n.format('T20HaydGMTools.MarcaPontoFraco', { n: bonusDePontoFraco({ dobrado }) })}`
          : '';
        resultado.textContent = `+${formulaDaMarca(dado, { dobrado })}${espreitar}${pontoFraco}`;
      };
      el.addEventListener('change', atualizar);
      atualizar();
    },
    rejectClose: false
  });
  return resposta && typeof resposta === 'object' ? resposta : null;
}

/** Marca a presa: grava o registro, desconta os PM extras e liga o bônus. */
async function marcarPresa(ator, item, tokenId) {
  const nome = nomeDoToken(tokenId) ?? '?';
  const escolha = await abrirDialogoMarca(ator, item, nome, registroMarca(ator, tokenId));
  if (!escolha) return false;

  const tudo = foundry.utils.deepClone(ator.getFlag(MODULE_ID, FLAG_MARCA) ?? {});
  tudo[tokenId] = { item: item.id, aumentos: escolha.aumentos, dobrado: escolha.dobrado };
  await ator.setFlag(MODULE_ID, FLAG_MARCA, tudo);

  // O PM da marca em si o sistema já cobrou ao usar o poder; aqui só os extras.
  // Pelo spendMana do sistema: gasta os PM temporários primeiro e posta o
  // cartão de gasto, que o log de mana transforma em registro com Desfazer.
  if (escolha.aumentos > 0) {
    if (typeof ator.spendMana === 'function') {
      await ator.spendMana(escolha.aumentos, 0, false);
    } else {
      const pm = Number(ator.system?.attributes?.pm?.value) || 0;
      await ator.update({ 'system.attributes.pm.value': Math.max(0, pm - escolha.aumentos) });
    }
  }
  await sincronizarMarca(ator);
  const { formula } = valorDaMarca(ator, tokenId);
  ui.notifications.info(game.i18n.format('T20HaydGMTools.MarcaFeita', {
    alvo: nome, formula, pm: escolha.aumentos
  }));
  return true;
}

/** Tira a marca de um oponente (o efeito visual sai pelo Mestre). */
async function removerMarca(ator, tokenId) {
  if (!registroMarca(ator, tokenId)) return false;
  await ator.update({ ...apagarChave(`flags.${MODULE_ID}.${FLAG_MARCA}.${tokenId}`) });
  await sincronizarMarca(ator);
  return true;
}

/** Presas marcadas, por ator e oponente (para o lembrete de fim de cena). */
function marcasRegistradas() {
  const registros = [];
  for (const ator of indiceMarca.listar()) {
    const tudo = ator.getFlag(MODULE_ID, FLAG_MARCA) ?? {};
    for (const tokenId of Object.keys(tudo)) {
      const valor = valorDaMarca(ator, tokenId);
      registros.push({ ator, tokenId, oponente: nomeDoToken(tokenId), formula: valor?.formula ?? '' });
    }
  }
  return registros;
}

/**
 * Efeito visual "Marca da Presa de <nome>" na criatura marcada. Não muda
 * nada na ficha dela: só lembra a mesa de quem está marcado. A ficha da
 * presa quase nunca é do jogador, então quem escreve é o Mestre ativo,
 * reagindo à flag na ficha do caçador (que o jogador pode gravar).
 */
async function sincronizarMarcasVisuais() {
  if (!souGmAtivo()) return;

  const desejados = new Map();
  for (const ator of indiceMarca.listar()) {
    const item = poderesDeMarca(ator)[0];
    for (const tokenId of Object.keys(ator.getFlag(MODULE_ID, FLAG_MARCA) ?? {})) {
      desejados.set(`${ator.id}:${tokenId}`, { ator, tokenId, item });
    }
  }

  const existentes = new Set();
  for (const destino of atoresComEfeitos()) {
    for (const efeito of [...(destino.effects ?? [])]) {
      const marca = efeito.getFlag(MODULE_ID, FLAG_MARCA_VISUAL);
      if (!marca) continue;
      const chave = `${marca.ator}:${marca.token}`;
      if (desejados.has(chave) && atorDoToken(marca.token) === destino && !existentes.has(chave)) {
        existentes.add(chave);
        continue;
      }
      await efeito.delete();
    }
  }

  for (const [chave, { ator, tokenId, item }] of desejados) {
    if (existentes.has(chave)) continue;
    const destino = atorDoToken(tokenId);
    if (!destino) continue;
    await destino.createEmbeddedDocuments('ActiveEffect', [paraOSistema({
      name: game.i18n.format('T20HaydGMTools.MarcaVisual', { ator: ator.name }),
      img: item?.img ?? 'icons/svg/target.svg',
      disabled: false,
      // Ícone no token (ver a mesma escolha nas auras): no v13 o T20 só mostra
      // efeito com duração; no v14 o ícone vem de showIcon.
      ...(ehV14()
        ? { showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS, duration: { value: null, expiry: null } }
        : { duration: { rounds: 999 } }),
      changes: [],
      origin: item?.uuid,
      flags: {
        tormenta20: { onuse: false, custo: '0' },
        [MODULE_ID]: { [FLAG_MARCA_VISUAL]: { ator: ator.id, token: tokenId } }
      }
    })]);
  }
}

/** Atualiza as barras da marca já renderizadas no chat. */
function atualizarBarrasMarca(ator) {
  const seletor = `.t20g-marca-barra[data-actor-id="${CSS.escape(ator.id)}"]`;
  for (const barra of document.querySelectorAll(seletor)) {
    const item = ator.items.get(barra.dataset.itemId);
    if (!item) continue;
    const nova = montarBarraMarca(item, {
      completo: barra.dataset.completo === '1',
      message: mensagemDaBarra(barra)
    });
    if (!nova) { barra.remove(); continue; }
    if (nova.outerHTML === barra.outerHTML) continue;
    barra.replaceWith(nova);
  }
}

/**
 * Barra da marca. No cartão do próprio poder: uma linha por alvo da rolagem,
 * com Marcar/Remover, e a troca de alvo (para marcar depois). Nos cartões de
 * ataque: só as presas marcadas, para a mesa ver que o dado entrou.
 */
function montarBarraMarca(item, { completo, message }) {
  const ator = item.actor;
  const def = definicaoDe(item);
  const controla = podeControlar(ator);
  const alvos = alvosDaBarra(message);
  const linhas = completo ? alvos : alvos.filter((alvo) => registroMarca(ator, alvo.id));
  if (!completo && !linhas.length) return null;
  if (!controla && !linhas.length) return null;

  const barra = document.createElement('footer');
  barra.className = 't20g-auto-barra t20g-marca-barra';
  barra.dataset.actorId = ator.id;
  barra.dataset.itemId = item.id;
  barra.dataset.completo = completo ? '1' : '0';

  const cabecalho = (linha) => {
    const rotulo = document.createElement('div');
    rotulo.className = 't20g-auto-rotulo';
    const icone = document.createElement('i');
    icone.className = def.icone ?? 'fa-solid fa-crosshairs';
    rotulo.append(icone, ` ${item.name}`);
    linha.appendChild(rotulo);
    return rotulo;
  };

  if (!linhas.length) {
    const linha = document.createElement('div');
    linha.className = 't20g-auto-linha';
    const dica = document.createElement('span');
    dica.className = 't20g-comb-alvo';
    dica.textContent = game.i18n.localize('T20HaydGMTools.CombSemAlvo');
    cabecalho(linha).appendChild(dica);
    barra.appendChild(linha);
  } else for (const alvo of linhas) {
    const valor = valorDaMarca(ator, alvo.id);
    const linha = document.createElement('div');
    linha.className = 't20g-auto-linha';
    const rotulo = cabecalho(linha);
    rotulo.append(': ');
    const numero = document.createElement('b');
    numero.textContent = valor ? `+${valor.formula}` : game.i18n.localize('T20HaydGMTools.MarcaNaoMarcada');
    if (valor?.espreitar) {
      numero.textContent += ` · ${game.i18n.format('T20HaydGMTools.MarcaEspreitar', { n: valor.espreitar })}`;
    }
    if (valor?.pontoFraco) {
      numero.textContent += ` · ${game.i18n.format('T20HaydGMTools.MarcaPontoFraco', { n: valor.pontoFraco })}`;
    }
    rotulo.appendChild(numero);
    const nomeAlvo = document.createElement('span');
    nomeAlvo.className = 't20g-comb-alvo';
    nomeAlvo.textContent = game.i18n.format('T20HaydGMTools.CombVs', { alvo: alvo.name });
    rotulo.appendChild(nomeAlvo);

    if (controla && completo) {
      const botao = (acao, ic, dica) => criarBotao(item, acao, ic, dica, {
        dataset: { acaoMarca: acao, actorId: ator.id, tokenId: alvo.id }
      });
      linha.appendChild(botao('marcar', 'fa-crosshairs', game.i18n.format(
        valor ? 'T20HaydGMTools.MarcaRefazer' : 'T20HaydGMTools.MarcaMarcarAlvo', { alvo: alvo.name })));
      if (valor) {
        linha.appendChild(botao('remover', 'fa-xmark',
          game.i18n.format('T20HaydGMTools.MarcaRemover', { alvo: alvo.name })));
      }
    }
    barra.appendChild(linha);
  }

  if (completo) {
    const linhaAlvo = montarLinhaTrocaAlvo(message, ator, alvos, 'acaoMarca');
    if (linhaAlvo) barra.appendChild(linhaAlvo);
  }
  return barra;
}

/* ─── Efeitos de uso suspensos (Tiro de Abate, Primeiro Sangue) ──────────── */

/**
 * Efeito de uso desmarcado na janela de rolagem: o jogador marca quando o
 * poder vale (mirou; primeira rodada). O custo é o do próprio poder.
 */
async function sincronizarUsoSuspenso(item) {
  const def = definicaoDe(item);
  const ator = item.actor;
  if (!def?.usoSuspenso || !ator?.isOwner) return;
  const uso = def.usoSuspenso;
  const changes = uso.changes();
  // Combate Defensivo: depois de usado, vem marcado em todo ataque até o
  // próximo turno de quem usou.
  const ativo = !!(uso.aoUsar && item.getFlag(MODULE_ID, FLAG_USO_ATIVO));
  const dados = {
    name: item.name,
    img: item.img,
    ...(ehV14() ? { description: descricaoDeUso(uso.texto) } : {}),
    disabled: !ativo,
    changes,
    flags: {
      tormenta20: { onuse: true, custo: String(Number(item.system?.ativacao?.custo) || 0), ...uso.alvos },
      [MODULE_ID]: { [FLAG_ORIGEM]: item.id }
    }
  };
  const efeito = efeitoPorChave(ator, item.id);
  if (efeito) {
    if (!efeitoEmDia(efeito, dados)) await efeito.update(paraOSistema(dados));
  } else {
    await criarEfeitoDoPoder(item, dados);
  }
}

/**
 * Efeito do uso que vale fora da rolagem (o +5 na Defesa do Combate
 * Defensivo): mora na ficha do ator, sob a chave `item.id:aoUsar`.
 */
const chaveAoUsar = (item) => `${item.id}:aoUsar`;

/** Procura direto na ficha: no v14, `efeitosPorChave` olha dentro do poder. */
const bonusDoUso = (ator, item) => [...(ator?.effects ?? [])].filter((ef) =>
  ef.getFlag(MODULE_ID, FLAG_ORIGEM) === chaveAoUsar(item));

/** Ligou o uso num ataque: bônus na ficha e o efeito de uso passa a vir marcado. */
async function ativarUsoSuspenso(item) {
  const def = definicaoDe(item);
  const ator = item.actor;
  const aoUsar = def?.usoSuspenso?.aoUsar;
  if (!aoUsar || !ator?.isOwner || item.getFlag(MODULE_ID, FLAG_USO_ATIVO)) return;

  await item.setFlag(MODULE_ID, FLAG_USO_ATIVO, { combate: game.combat?.id ?? null, rodada: game.combat?.round ?? null });
  await sincronizarUsoSuspenso(item);
  if (!bonusDoUso(ator, item).length) {
    const dados = {
      name: `${item.name}: ${aoUsar.rotulo}`,
      img: item.img,
      disabled: false,
      changes: aoUsar.changes(),
      duration: { rounds: 1 },
      flags: { tormenta20: { onuse: false }, [MODULE_ID]: { [FLAG_ORIGEM]: chaveAoUsar(item) } },
      origin: item.uuid
    };
    await ator.createEmbeddedDocuments('ActiveEffect', [paraOSistema(dados)]);
  }
  ui.notifications.info(game.i18n.format('T20HaydGMTools.UsoAtivado', { nome: item.name, ator: ator.name, bonus: aoUsar.rotulo }));
}

/** Fim do uso: tira o bônus e o efeito de uso volta a vir desmarcado. */
async function encerrarUsoSuspenso(item, { avisar = true } = {}) {
  const ator = item?.actor;
  if (!ator?.isOwner || !item.getFlag(MODULE_ID, FLAG_USO_ATIVO)) return;
  await item.unsetFlag(MODULE_ID, FLAG_USO_ATIVO);
  for (const ef of bonusDoUso(ator, item)) await ef.delete();
  await sincronizarUsoSuspenso(item);
  if (avisar) ui.notifications.info(game.i18n.format('T20HaydGMTools.UsoEncerrado', { nome: item.name, ator: ator.name }));
}

const usosAtivos = (ator) => (ator?.items ?? []).filter((i) =>
  definicaoDe(i)?.usoSuspenso?.aoUsar && i.getFlag(MODULE_ID, FLAG_USO_ATIVO));

/** Confirmou a janela de um ataque com o efeito marcado: liga o uso. */
async function ativarUsosDaJanela(item, configuracao) {
  const ator = item?.actor;
  if (!ator?.isOwner || !item.system?.rolls?.some?.((r) => r.type === 'ataque')) return;
  const ids = idsAplicados(configuracao);
  if (!ids) return;
  for (const poder of ator.items) {
    if (!definicaoDe(poder)?.usoSuspenso?.aoUsar || poder.getFlag(MODULE_ID, FLAG_USO_ATIVO)) continue;
    const efeito = efeitoPorChave(ator, poder.id);
    if (efeito && ids.has(efeito.id)) await ativarUsoSuspenso(poder);
  }
}

/** Começou o turno de alguém: encerra os usos que duravam "até seu próximo turno". */
async function encerrarUsosNoTurno(combate) {
  const ator = combate?.combatant?.actor;
  if (!ator || !souResponsavelPeloAtor(ator)) return;
  for (const item of usosAtivos(ator)) await encerrarUsoSuspenso(item);
}

/** Combate acabou: ninguém fica com o uso preso. */
async function encerrarUsosDoCombate() {
  for (const ator of game.actors) {
    if (!souResponsavelPeloAtor(ator)) continue;
    for (const item of usosAtivos(ator)) await encerrarUsoSuspenso(item, { avisar: false });
  }
  for (const token of canvas?.scene?.tokens ?? []) {
    const ator = token.actorLink ? null : token.actor;
    if (!ator || !souResponsavelPeloAtor(ator)) continue;
    for (const item of usosAtivos(ator)) await encerrarUsoSuspenso(item, { avisar: false });
  }
}

/** Apagou o bônus à mão: o uso acaba junto (o −2 volta a vir desmarcado). */
async function aoApagarEfeitoDeUso(efeito) {
  const chave = efeito?.getFlag?.(MODULE_ID, FLAG_ORIGEM);
  if (typeof chave !== 'string' || !chave.endsWith(':aoUsar')) return;
  const ator = efeito.parent;
  if (ator?.documentName !== 'Actor' || !souResponsavelPeloAtor(ator)) return;
  const item = ator.items.get(chave.slice(0, -':aoUsar'.length));
  if (item) await encerrarUsoSuspenso(item, { avisar: false });
}

/* ─── Passos de dano e marca no crítico (na hora de rolar) ───────────────── */

/**
 * Ids dos efeitos de uso que entraram nesta rolagem. A janela de uso manda
 * `aprs.<id>.aplica` (achatado no formulário ou aninhado); sem janela não há
 * essa lista e valem os efeitos ligados — o mesmo que o sistema aplica.
 */
function idsAplicados(opcoes) {
  let achou = false;
  const ids = new Set();
  const marcar = (id, aplica) => {
    achou = true;
    if (aplica === true || Number(aplica)) ids.add(id);
  };
  if (opcoes?.aprs && typeof opcoes.aprs === 'object') {
    for (const [id, valor] of Object.entries(opcoes.aprs)) marcar(id, valor?.aplica);
  }
  for (const [chave, valor] of Object.entries(opcoes ?? {})) {
    const m = chave.match(/^aprs\.([^.]+)\.aplica$/);
    if (m) marcar(m[1], valor);
  }
  return achou ? ids : null;
}

function efeitoFoiAplicado(efeito, ids) {
  if (!efeito) return false;
  return ids ? ids.has(efeito.id) : usoDe(efeito).automatico;
}

/**
 * Reescreve as partes de dano do item antes do sistema rolar: os passos do
 * Primeiro Sangue (em todos os dados) e a marca multiplicada no crítico do
 * Tiro de Abate. Devolve a função que desfaz — a prévia rola o mesmo clone
 * duas vezes (normal e crítico) e não pode subir os passos em dobro.
 */
function prepararDanoDaMarca(item, args) {
  const ator = item?.actor;
  if (!ator || !automacoesAtivas()) return null;
  const temAlgo = ator.items.some((i) => {
    const def = definicaoDe(i);
    return def?.usoSuspenso || def?.marca;
  });
  if (!temAlgo) return null;

  const ids = idsAplicados(args?.options);
  let passos = 0;
  let multiplicaMarca = false;
  // Nomes de quem mexeu, para as fontes da rolagem dizerem o porquê
  const deQuemPassos = [];
  let deQuemMultiplica = null;
  for (const poder of ator.items) {
    const uso = definicaoDe(poder)?.usoSuspenso;
    if (!uso || !efeitoFoiAplicado(efeitoPorChave(ator, poder.id), ids)) continue;
    if (uso.passosDano) {
      passos += uso.passosDano;
      deQuemPassos.push(poder.name);
    }
    if (uso.multiplicaMarca) {
      multiplicaMarca = true;
      deQuemMultiplica ??= poder.name;
    }
  }

  const poderMarca = poderesDeMarca(ator)[0];
  const marca = poderMarca && efeitoFoiAplicado(efeitoPorChave(ator, poderMarca.id), ids)
    ? marcaMirada(ator)
    : null;
  // Mesma regra das fontes: um `critical` nas opções (a prévia manda) vence.
  const critico = !!(args?.options?.critical
    ?? (item.type === 'arma' ? item.system?.rolled?.Ataque?._critical : args?.critical));
  const multiplicador = multiplicaMarca && critico ? Math.max(2, Number(item.system?.criticoX) || 2) : 1;
  if (!passos && !(marca && multiplicador > 1)) return null;

  const notaPassos = passos
    ? game.i18n.format('T20HaydGMTools.FontePassos', { fonte: deQuemPassos.join(', '), n: passos })
    : '';
  const notaMarca = marca ? [
    marca.registro.dobrado ? game.i18n.format('T20HaydGMTools.FonteDobro', {
      fonte: poderesInimigo(ator)[0]?.name ?? 'Inimigo'
    }) : '',
    notaPassos,
    multiplicador > 1 ? `${deQuemMultiplica}: ×${multiplicador}` : ''
  ].filter(Boolean).join(', ') : '';

  // Fórmula original e o porquê de cada parte reescrita: as fontes da
  // rolagem (t20-hayd-fontes.mjs) casam pela original e citam o motivo.
  const ajustadas = new Map();
  const originais = [];
  for (const r of item.system?.rolls ?? []) {
    if (r.type !== 'dano' || !Array.isArray(r.parts)) continue;
    const indice = marca ? indiceDaMarca(r.parts, marca.formula) : -1;
    const novas = aplicarPassosNasPartes(r.parts, {
      passos,
      ehArma: item.type === 'arma',
      indiceMarca: indice,
      formulaMarca: indice >= 0
        ? formulaDaMarca(marca.dado, { passos, dobrado: marca.registro.dobrado, multiplicador })
        : null
    });
    novas.forEach((parte, i) => {
      if (r.parts[i][0] === parte[0]) return;
      // Troca por uma cópia em vez de mexer no lugar: o "dano: roll" do
      // Ataque Furtivo põe aqui o MESMO array do poder, e alterá-lo mudaria
      // o dano do próprio poder durante a rolagem.
      const original = r.parts[i];
      r.parts[i] = [...original];
      originais.push([r.parts, i, original]);
      // A marca é rotulada pelo nome do poder: no v13 o nome do efeito já
      // carrega "(2d12 vs Fulano)" e o rótulo ficaria com dois parênteses.
      ajustadas.set(r.parts[i], i === indice
        ? { original: r.parts[i][0], nota: notaMarca, fonte: poderMarca.name }
        : { original: r.parts[i][0], nota: notaPassos });
      r.parts[i][0] = parte[0];
    });
  }
  item._t20gPartesAjustadas = ajustadas;
  return () => {
    for (const [partes, i, original] of originais) partes[i] = original;
    delete item._t20gPartesAjustadas;
  };
}

/** Embrulha o rollDamage do sistema (também usado pela prévia de dano). */
function ligarPassosDeDano() {
  const proto = CONFIG.Item?.documentClass?.prototype;
  if (!proto?.rollDamage || proto._t20gPassosDeDano) return;
  // Pelo libWrapper quando ativo: o t20-hayd-itens também envolve o rollDamage.
  envolverMetodo('CONFIG.Item.documentClass.prototype.rollDamage', async function (original, args = {}, ...resto) {
    let desfazer = null;
    try { desfazer = prepararDanoDaMarca(this, args); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao aplicar passos de dano`, err); }
    try { return await original(args, ...resto); }
    finally { desfazer?.(); }
  });
  proto._t20gPassosDeDano = true;
}

/* ─── Distribuição de projéteis entre alvos ──────────────────────────────── */

/**
 * Lê a rolagem de dano da mensagem e extrai a ESTRUTURA dela (quantos dados,
 * de quantas faces, quais bônus) — não os resultados.
 *
 * Os valores são deliberadamente descartados: as setas são roladas de novo
 * depois que o jogador decide a distribuição, para que ele não escolha o alvo
 * de cada seta já sabendo qual delas tirou o melhor dado.
 *
 * O sistema quebra a fórmula nos "+", e a parte da magia é sempre a PRIMEIRA:
 * o primeiro grupo de dados são as setas e o número logo depois é o "+1 de
 * cada seta". Tudo que vier depois é bônus de efeito (dados extras como +1d6,
 * bônus fixos de INT etc.) e NÃO é seta — nem recebe o +1 da magia.
 *
 * @returns {{base: object, fixoBase: number, extras: object[]}|null}
 */
/** Flag no ITEM: o golpe montado pelo jogador. */
const FLAG_GOLPE = 'golpe';
/** Sufixo da chave do efeito extra de Carregado. */

/** Configuração vazia — a forma canônica de um golpe. */
function golpeVazio() {
  return {
    nome: '',
    sel: {},
    elemental: Object.fromEntries(GP_ELEMENTOS.map((t) => [t, 0])),
    distante: { alcance: '' },
    magia: { uuid: '', nome: '' }
  };
}

/** Golpe montado no item, normalizado (ou null quando ainda não há um). */
function golpeDoItem(item) {
  const bruto = item?.getFlag?.(MODULE_ID, FLAG_GOLPE);
  if (!bruto) return null;
  const vazio = golpeVazio();
  return {
    ...vazio,
    ...bruto,
    sel: { ...bruto.sel },
    elemental: { ...vazio.elemental, ...bruto.elemental },
    distante: { ...vazio.distante, ...bruto.distante },
    magia: { ...vazio.magia, ...bruto.magia }
  };
}

/** Quantas vezes um efeito foi escolhido (0 = não escolhido). */
function gpQuantidade(cfg, ef) {
  if (ef.controle === 'elemental') {
    return GP_ELEMENTOS.reduce((soma, t) => soma + (Number(cfg.elemental[t]) || 0), 0);
  }
  if (ef.controle === 'qtd') return Math.min(Number(cfg.sel[ef.id]) || 0, ef.max ?? 1);
  return cfg.sel[ef.id] ? 1 : 0;
}

/**
 * Custo do golpe.
 *
 * Reduções não se acumulam: por mais fontes que o golpe tenha, só a maior
 * vale. O mínimo é 1 PM, como manda o poder.
 */
function custoDoGolpe(cfg) {
  let bruto = 0;
  let reducao = 0;
  for (const ef of GP_EFEITOS) {
    const n = gpQuantidade(cfg, ef);
    if (!n) continue;
    if (ef.reducao) reducao = Math.max(reducao, ef.reducao);
    else bruto += ef.custo * n;
  }
  return { bruto, reducao, total: Math.max(1, bruto - reducao) };
}

/** Efeitos escolhidos, na ordem do catálogo. */
function efeitosEscolhidos(cfg) {
  return GP_EFEITOS.filter((ef) => gpQuantidade(cfg, ef) > 0);
}

/** Nome do efeito de uso. */
function nomeDoGolpe(item, cfg) {
  const base = `Golpe Pessoal: ${cfg.nome?.trim() || item.name}`;
  // Com Sequencial o dado muda a cada acerto; sem isso na janela de rolagem o
  // jogador não teria como saber em que passo a cena está.
  return cfg.sel.sequencial ? `${base} (Sequencial ${passoSequencial(item)})` : base;
}

/** Mudanças do Efeito Ativo, na ordem do catálogo. */
function changesDoGolpe(item, cfg) {
  const changes = [];
  for (const ef of efeitosEscolhidos(cfg)) {
    if (ef.changes) changes.push(...ef.changes(cfg, item));
  }
  return changes;
}

/** Detalhe de um efeito escolhido (elemento, passos, magia, quantidade). */
function detalheDoEfeito(cfg, ef, n) {
  if (ef.controle === 'elemental') {
    return GP_ELEMENTOS.filter((t) => cfg.elemental[t] > 0)
      .map((t) => `+${2 * cfg.elemental[t]}d6 de ${rotuloDano(t).toLowerCase()}`)
      .join(', ');
  }
  if (ef.controle === 'alcance') {
    return cfg.distante.alcance ? rotuloAlcance(cfg.distante.alcance) : 'alcance não escolhido';
  }
  if (ef.controle === 'magia') return cfg.magia.nome || 'magia não escolhida';
  if (ef.controle === 'qtd' && n > 1) return `×${n}`;
  return '';
}

/** Resumo em HTML do golpe — vai na descrição do efeito e no diálogo. */
function resumoDoGolpe(item, cfg) {
  const linhas = efeitosEscolhidos(cfg).map((ef) => {
    const n = gpQuantidade(cfg, ef);
    const detalhe = detalheDoEfeito(cfg, ef, n);
    const custo = ef.reducao ? `−${ef.reducao}` : `+${ef.custo * n}`;
    return `<li><b>${ef.nome}</b>${detalhe ? ` (${detalhe})` : ''} — ${custo} PM</li>`;
  });
  const { total, reducao } = custoDoGolpe(cfg);
  const magia = cfg.sel.conjurador && cfg.magia.nome
    ? `<p>Conjurador: <b>${cfg.magia.nome}</b> — a magia cobra os PM dela na própria janela.</p>`
    : '';
  return `${linhas.length ? `<ul>${linhas.join('')}</ul>` : '<p><i>Nenhum efeito escolhido.</i></p>'}
    <p><b>Custo: ${total} PM</b>${reducao ? ` — redução aplicada: −${reducao} (só a maior vale)` : ''}.</p>
    ${magia}`;
}

/**
 * v14: o golpe numa linha, para a descrição do efeito de uso — o cartão do
 * chat do Tormenta20 1.6 lê a descrição como texto corrido, e uma lista ali
 * sairia com os itens colados.
 */
function linhaDoGolpe(cfg) {
  const partes = efeitosEscolhidos(cfg).map((ef) => {
    const detalhe = detalheDoEfeito(cfg, ef, gpQuantidade(cfg, ef));
    return `${ef.nome}${detalhe ? ` (${detalhe})` : ''}`;
  });
  const { total, reducao } = custoDoGolpe(cfg);
  return `${partes.length ? partes.join(', ') : 'nenhum efeito escolhido'}; custo ${total} PM${reducao ? ` (redução de ${reducao} aplicada)` : ''}`;
}

/* --- Efeitos de uso do golpe --------------------------------------------- */

/**
 * Cria, atualiza ou remove os efeitos de uso do golpe.
 *
 * São no máximo dois: o golpe em si e, quando o jogador escolhe Carregado, um
 * segundo efeito sem custo que só entra quando ele de fato gastou a ação
 * padrão para energizar o ataque.
 */
async function sincronizarGolpe(item) {
  const ator = item.actor;
  if (!ator) return;

  const cfg = golpeDoItem(item);
  const principais = efeitosPorChave(ator, item.id);
  const extras = efeitosPorChave(ator, `${item.id}:${GP_CARREGADO}`);
  const principal = principais[0];
  const extra = extras[0];

  // Efeitos duplicados podem surgir por uma atualização antiga interrompida
  // ou por dois clientes agindo ao mesmo tempo. Além de poluir a ficha, o
  // sistema pode mostrar a cópia desatualizada na janela de uso.
  for (const duplicado of [...principais.slice(1), ...extras.slice(1)]) {
    await duplicado.delete();
  }

  if (!cfg) {
    if (principal) await principal.delete();
    if (extra) await extra.delete();
    return;
  }

  const { total } = custoDoGolpe(cfg);
  // Sem restrição de arma: qual arma o golpe usa é combinação de mesa, e
  // amarrar isso pelo nome do item só atrapalharia na hora de rolar.
  const base = { onuse: true, attack: true, items: '' };

  // v14: título = nome do poder; a descrição começa pelo nome dado ao golpe.
  const dados = {
    name: ehV14() ? item.name : nomeDoGolpe(item, cfg),
    img: item.img,
    disabled: true, // suspenso: o jogador marca na janela de rolagem
    description: ehV14()
      ? descricaoDeUso(`${foundry.utils.escapeHTML(nomeDoGolpe(item, cfg))}:`, `${linhaDoGolpe(cfg)}.`)
      : resumoDoGolpe(item, cfg),
    changes: changesDoGolpe(item, cfg),
    flags: {
      tormenta20: { ...base, custo: String(total) },
      [MODULE_ID]: { [FLAG_ORIGEM]: item.id }
    }
  };
  if (principal) await principal.update(paraOSistema(dados));
  else await criarEfeitoDoPoder(item, dados);

  if (!cfg.sel.carregado) {
    if (extra) await extra.delete();
    return;
  }

  // O +1 PM do Carregado já está no custo do golpe, então este efeito é grátis
  const dadosExtra = {
    name: ehV14() ? item.name : `${nomeDoGolpe(item, cfg)} — Carregado`,
    img: item.img,
    disabled: true,
    description: ehV14()
      ? descricaoDeUso(`${foundry.utils.escapeHTML(nomeDoGolpe(item, cfg))} — Carregado:`, 'você gastou uma ação padrão para energizar o golpe, +2d8 de dano.')
      : 'Você gastou uma ação padrão para energizar o golpe: +2d8 de dano.',
    changes: [{ key: 'dano', mode: 2, value: '2d8', priority: 20 }],
    flags: {
      tormenta20: { ...base, custo: '0' },
      [MODULE_ID]: { [FLAG_ORIGEM]: `${item.id}:${GP_CARREGADO}` }
    }
  };
  if (extra) await extra.update(paraOSistema(dadosExtra));
  else await criarEfeitoDoPoder(item, dadosExtra);
}

/** Ajusta o contador do Sequencial (delta) ou zera (delta === null). */
async function ajustarSequencial(item, delta) {
  const atual = valorContador(item);
  const teto = GP_SEQUENCIAL.length - 1;
  const novo = delta === null ? 0 : Math.min(Math.max(atual + delta, 0), teto);
  if (novo === atual) {
    return ui.notifications.info(
      delta > 0
        ? game.i18n.format('T20HaydGMTools.GPSeqNoLimite', { dado: GP_SEQUENCIAL[teto] })
        : game.i18n.format('T20HaydGMTools.AutoNoMinimo', { nome: item.name })
    );
  }
  await item.setFlag(MODULE_ID, FLAG_CONTADOR, novo);
  await sincronizarGolpe(item);
}

/** Define diretamente o passo do Sequencial e atualiza os cartões do golpe. */
async function definirSequencial(item, valor) {
  if (!temSequencial(item)) return false;
  const teto = GP_SEQUENCIAL.length - 1;
  const novo = Math.min(Math.max(Math.trunc(Number(valor) || 0), 0), teto);
  if (novo === valorContador(item)) return false;

  await item.setFlag(MODULE_ID, FLAG_CONTADOR, novo);
  await sincronizarGolpe(item);
  atualizarBarrasGolpe(item);
  return true;
}

/* --- Conjurador: a magia sai antes do ataque ----------------------------- */

/** Evita que a janela da própria magia dispare a checagem de novo. */
let _conjurandoGolpe = false;

/** Ids dos efeitos de uso marcados na janela de rolagem. */
function efeitosMarcados(configuracao) {
  const ids = new Set();
  for (const [chave, valor] of Object.entries(configuracao ?? {})) {
    if (!valor) continue;
    const m = /^aprs\.([^.]+)\.aplica$/.exec(chave);
    if (m) ids.add(m[1]);
  }
  // A janela pode devolver o objeto já expandido, dependendo de quem chamou
  for (const [id, dados] of Object.entries(configuracao?.aprs ?? {})) {
    if (dados?.aplica) ids.add(id);
  }
  return ids;
}

/**
 * Acha a magia do Conjurador na ficha de quem vai golpear.
 *
 * Só magias que estão na ficha podem ser lançadas: o sistema precisa do ator
 * para cobrar os PM e montar o cartão. Por isso, se o UUID guardado apontar
 * para fora da ficha (um compêndio, por exemplo), procuramos pelo nome.
 */
async function magiaDoConjurador(ator, cfg) {
  const guardada = await fromUuid(cfg.magia.uuid).catch(() => null);
  if (guardada?.actor?.id === ator.id) return guardada;

  const nome = guardada?.name || cfg.magia.nome;
  return ator.items.find((i) => i.type === 'magia' && i.name === nome) ?? null;
}

/**
 * Lança as magias dos Golpes Pessoais marcados na janela de rolagem.
 *
 * Roda depois que o jogador confirma o uso e antes de o ataque ser rolado, que
 * é o que a regra pede: a magia é conjurada (cobrando os PM dela na própria
 * janela, com aprimoramentos e tudo) e só então o golpe sai.
 */
async function conjurarMagiasDoGolpe(item, configuracao) {
  const ator = item?.actor;
  if (!ator || _conjurandoGolpe) return;

  const marcados = efeitosMarcados(configuracao);
  if (!marcados.size) return;

  for (const id of marcados) {
    // O efeito marcado mora no poder (v14) ou na ficha (v13 e formato antigo).
    const efeito = ator.effects.get(id) ?? ator.items.find((i) => i.effects.has(id))?.effects.get(id);
    const chave = efeito?.getFlag(MODULE_ID, FLAG_ORIGEM);
    if (typeof chave !== 'string') continue;

    const poder = ator.items.get(chave.split(':')[0]);
    const cfg = poder && definicaoDe(poder)?.golpe ? golpeDoItem(poder) : null;
    if (!cfg?.sel?.conjurador || !cfg.magia?.uuid) continue;

    const magia = await magiaDoConjurador(ator, cfg);
    if (!magia) {
      ui.notifications.warn(
        game.i18n.format('T20HaydGMTools.GPMagiaSumiu', {
          golpe: poder.name, magia: cfg.magia.nome || '—'
        })
      );
      continue;
    }

    // A área da magia troca a mira; o ataque que vem depois é contra quem já estava marcado.
    const mira = [...game.user.targets].map((token) => token.id);
    _conjurandoGolpe = true;
    try {
      await magia.roll(opcoesDeRoll());
      if (mira.length) canvas.tokens?.setTargets(mira.filter((tokenId) => canvas.tokens.get(tokenId)));
    } catch (err) {
      console.error(`${MODULE_ID} | Falha ao conjurar a magia do Golpe Pessoal`, err);
    } finally {
      _conjurandoGolpe = false;
    }
  }
}

/**
 * Garante que efeitos cujo valor depende da mira reflitam o estado atual
 * imediatamente antes de o sistema copiar o item e montar a rolagem.
 *
 * O hook `targetToken` continua cuidando da interface normalmente; esta é a
 * barreira contra a corrida entre desmarcar o último alvo e rolar logo em
 * seguida. Sem alvo, ambas as sincronizações produzem bônus zero.
 */
async function sincronizarMiraAntesDaRolagem(item) {
  const ator = item?.actor;
  if (!ator?.isOwner) return;

  const tarefas = [];
  if (poderesDeCombinacao(ator).length) tarefas.push(sincronizarCombinacoes(ator));
  if (poderesDeEstudo(ator).length) tarefas.push(sincronizarEstudo(ator));
  if (poderesDeMarca(ator).length) tarefas.push(sincronizarMarca(ator));
  if (amizade.poderes(ator).length) tarefas.push(amizade.sincronizar(ator, { so: 'custo' }));
  await Promise.all(tarefas);
}

/** Instala a barreira também para rolagens que pulam o diálogo de uso. */
function ligarSincronizacaoDaMira() {
  const ClasseItem = CONFIG.Item?.documentClass;
  if (!ClasseItem?.prototype?.roll || ClasseItem._t20gSincronizacaoDaMira) return;

  // Pelo libWrapper quando ativo: o t20-hayd-itens também envolve o roll.
  envolverMetodo('CONFIG.Item.documentClass.prototype.roll', async function (original, ...args) {
    if (automacoesAtivas()) {
      await sincronizarMiraAntesDaRolagem(this).catch((err) =>
        console.error(`${MODULE_ID} | Falha ao preparar efeitos dependentes do alvo`, err)
      );
      return amizade.comCustoLegivel(this, () => original(...args));
    }
    return original(...args);
  });
  ClasseItem._t20gSincronizacaoDaMira = true;
}

/**
 * v13: sem a janela de uso, o `rollPericia` escolhe os efeitos ligados, mas só
 * a janela preenche `validOnUseEffects` — sem essa lista o sistema descarta
 * todos eles. O `itemData` da rolagem copia os campos da perícia, então a lista
 * entra por ali durante a rolagem. Só o Espreitar e o Poder da Amizade: são eles
 * que precisam valer nos dois caminhos. O v14 já monta a lista antes de decidir pela janela.
 */
function ligarEspreitarSemJanela() {
  const proto = CONFIG.Actor?.documentClass?.prototype;
  if (ehV14() || !proto?.rollPericia || proto._t20gEspreitarSemJanela) return;
  const original = proto.rollPericia;
  proto.rollPericia = async function (chave, opcoes) {
    const pericia = this.system?.pericias?.[chave];
    const poder = automacoesAtivas() ? poderesDeEspreitar(this)[0] : null;
    const efeitos = [
      poder ? efeitoPorChave(this, poder.id) : null,
      automacoesAtivas() ? amizade.efeitoDePericia(this) : null
    ].filter(Boolean);
    if (!pericia || !efeitos.length) return original.call(this, chave, opcoes);
    pericia.validOnUseEffects = efeitos;
    try { return await original.call(this, chave, opcoes); }
    finally { delete pericia.validOnUseEffects; }
  };
  proto._t20gEspreitarSemJanela = true;
}

/**
 * Enxerta a conjuração no fluxo de uso do sistema.
 *
 * `AbilityUseDialog.create` é o único ponto entre "o jogador confirmou o uso"
 * e "o ataque foi rolado" — depois dele o item já rola e monta o cartão. Por
 * isso o gancho é aqui, e não num hook de mensagem.
 */
function ligarConjurador() {
  const Dialogo = game.tormenta20?.applications?.AbilityUseDialog;
  if (!Dialogo || Dialogo._t20gGolpePessoal) return;

  const original = Dialogo.create;
  Dialogo.create = async function (item, ...resto) {
    const configuracao = await original.call(this, item, ...resto);
    // O wrapper permanece instalado para a configuração poder mudar sem
    // reiniciar o servidor, mas desligado devolve exatamente o fluxo original.
    // O clone do preview de dano (ver t20-hayd-preview-dano.mjs) passa direto:
    // conjurar a magia do golpe a cada tecla gastaria PM e encheria o chat.
    if (automacoesAtivas() && configuracao && !item?._t20gPreview) {
      await conjurarMagiasDoGolpe(item, configuracao).catch((err) =>
        console.error(`${MODULE_ID} | Falha ao preparar a magia do Golpe Pessoal`, err)
      );
      await ativarUsosDaJanela(item, configuracao).catch((err) =>
        console.error(`${MODULE_ID} | Falha ao ativar o Combate Defensivo`, err)
      );
    }
    return configuracao;
  };
  Dialogo._t20gGolpePessoal = true;
}

/* --- Construtor do golpe -------------------------------------------------- */

/** Linha de um efeito no construtor. */
function linhaConstrutor(ef, cfg) {
  const marcado = gpQuantidade(cfg, ef) > 0;
  const custo = ef.reducao ? `−${ef.reducao} PM` : `+${ef.custo} PM`;

  let controle;
  if (ef.controle === 'qtd') {
    controle = `<input type="number" name="ef-${ef.id}" class="t20g-gp-qtd" min="0"
      max="${ef.max}" step="1" value="${gpQuantidade(cfg, ef)}">`;
  } else if (ef.controle === 'elemental') {
    controle = '<span class="t20g-gp-semcheck"></span>';
  } else {
    controle = `<input type="checkbox" name="ef-${ef.id}" ${marcado ? 'checked' : ''}>`;
  }

  let extras = '';
  if (ef.controle === 'alcance') {
    const opcoes = GP_ALCANCES.map((a) =>
      `<option value="${a}" ${cfg.distante.alcance === a ? 'selected' : ''}>${rotuloAlcance(a)}</option>`
    ).join('');
    extras = `<div class="t20g-gp-extras">
      <label>${game.i18n.localize('T20HaydGMTools.GPAlcanceFinal')}</label>
      <select name="gp-alcance"><option value="">—</option>${opcoes}</select>
    </div>`;
  } else if (ef.controle === 'elemental') {
    extras = `<div class="t20g-gp-extras t20g-gp-elementos">
      ${GP_ELEMENTOS.map((t) => `<label>${rotuloDano(t)}
        <input type="number" name="elem-${t}" class="t20g-gp-qtd" min="0" max="9" step="1"
          value="${Number(cfg.elemental[t]) || 0}"></label>`).join('')}
    </div>`;
  } else if (ef.controle === 'magia') {
    extras = `<div class="t20g-gp-extras">
      <div class="t20g-gp-magia" data-vazio="${cfg.magia.uuid ? '0' : '1'}">
        <input type="hidden" name="gp-magia-uuid" value="${cfg.magia.uuid ?? ''}">
        <input type="hidden" name="gp-magia-nome" value="${foundry.utils.escapeHTML(cfg.magia.nome ?? '')}">
        <span class="t20g-gp-magia-nome">${cfg.magia.uuid
          ? foundry.utils.escapeHTML(cfg.magia.nome)
          : game.i18n.localize('T20HaydGMTools.GPArrasteMagia')}</span>
        <button type="button" class="t20g-gp-magia-limpar"
          data-tooltip="${game.i18n.localize('T20HaydGMTools.GPRemoverMagia')}">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
    </div>`;
  }

  return `<div class="t20g-gp-linha" data-efeito="${ef.id}">
    <div class="t20g-gp-controle">${controle}</div>
    <div class="t20g-gp-corpo">
      <div class="t20g-gp-cabeca">
        <b>${ef.nome}</b>
        <span class="t20g-gp-pm ${ef.reducao ? 't20g-gp-desconto' : ''}">${custo}</span>
      </div>
      <p class="t20g-gp-texto">${ef.texto}</p>
      ${ef.nota ? `<p class="notes">${ef.nota}</p>` : ''}
      ${extras}
    </div>
  </div>`;
}

/** Grupo de linhas com título. */
function grupoConstrutor(titulo, efeitos, cfg) {
  if (!efeitos.length) return '';
  return `<fieldset class="t20g-gp-grupo">
    <legend>${titulo}</legend>
    ${efeitos.map((ef) => linhaConstrutor(ef, cfg)).join('')}
  </fieldset>`;
}

/** Lê o formulário do construtor e devolve a configuração do golpe. */
function lerConstrutor(el) {
  const valor = (nome) => el.querySelector(`[name="${nome}"]`);
  const cfg = golpeVazio();

  cfg.nome = valor('gp-nome')?.value?.trim() ?? '';
  cfg.distante.alcance = valor('gp-alcance')?.value ?? '';
  cfg.magia.uuid = valor('gp-magia-uuid')?.value ?? '';
  cfg.magia.nome = valor('gp-magia-nome')?.value ?? '';

  for (const ef of GP_EFEITOS) {
    const campo = valor(`ef-${ef.id}`);
    if (!campo) continue;
    if (campo.type === 'checkbox') cfg.sel[ef.id] = campo.checked;
    else cfg.sel[ef.id] = Math.max(0, Number(campo.value) || 0);
  }
  for (const t of GP_ELEMENTOS) {
    cfg.elemental[t] = Math.max(0, Number(valor(`elem-${t}`)?.value) || 0);
  }
  return cfg;
}

/**
 * Janela "Montar Golpe Pessoal".
 *
 * Devolve true quando o golpe foi salvo. Tudo o que o jogador escolhe aqui
 * vira um único efeito de uso (mais o de Carregado, quando escolhido).
 */
export async function abrirConstrutorGolpe(item) {
  if (!item?.isOwner) return false;
  const cfg = golpeDoItem(item) ?? golpeVazio();

  const conteudo = `<div class="t20g-gp" data-actor-id="${item.actor?.id ?? ''}">
    <p class="notes">${game.i18n.localize('T20HaydGMTools.GPAjuda')}</p>

    <div class="form-group">
      <label>${game.i18n.localize('T20HaydGMTools.GPNome')}</label>
      <input type="text" name="gp-nome" value="${foundry.utils.escapeHTML(cfg.nome ?? '')}"
        placeholder="${game.i18n.localize('T20HaydGMTools.GPNomeDica')}">
    </div>

    ${grupoConstrutor(
      game.i18n.localize('T20HaydGMTools.GPGrupoBasico'),
      GP_EFEITOS.filter((e) => e.grupo === 'basico' && !e.reducao), cfg
    )}
    ${grupoConstrutor(
      game.i18n.localize('T20HaydGMTools.GPGrupoNovo'),
      GP_EFEITOS.filter((e) => e.grupo === 'novo' && !e.reducao), cfg
    )}
    ${grupoConstrutor(
      game.i18n.localize('T20HaydGMTools.GPGrupoReducoes'),
      GP_EFEITOS.filter((e) => e.reducao), cfg
    )}

    <div class="t20g-gp-total">
      <span class="t20g-gp-total-rotulo">${game.i18n.localize('T20HaydGMTools.GPCusto')}</span>
      <span class="t20g-gp-total-valor">1 PM</span>
      <span class="t20g-gp-total-detalhe"></span>
    </div>
  </div>`;

  const salvo = await DialogV2.wait({
    window: {
      title: game.i18n.localize('T20HaydGMTools.GPTitulo'),
      icon: 'fa-solid fa-burst'
    },
    position: { width: 620, height: 720 },
    classes: ['t20g-gp-janela'],
    content: conteudo,
    buttons: [
      {
        action: 'salvar',
        label: game.i18n.localize('T20HaydGMTools.GPSalvar'),
        icon: 'fa-solid fa-check',
        default: true,
        callback: (ev, botao) => lerConstrutor(botao.form)
      },
      {
        action: 'limpar',
        label: game.i18n.localize('T20HaydGMTools.GPLimpar'),
        icon: 'fa-solid fa-trash',
        callback: () => 'limpar'
      },
      { action: 'cancelar', label: game.i18n.localize('T20HaydGMTools.AutoCancelar'), icon: 'fa-solid fa-xmark' }
    ],
    render: (ev, dialogo) => ligarConstrutor(dialogo.element),
    rejectClose: false
  });

  // Botão sem callback devolve o próprio nome da ação
  if (!salvo || salvo === 'cancelar') return false;

  if (salvo === 'limpar') {
    await item.unsetFlag(MODULE_ID, FLAG_GOLPE);
    await item.unsetFlag(MODULE_ID, FLAG_CONTADOR);
    await sincronizarGolpe(item);
    ui.notifications.info(game.i18n.localize('T20HaydGMTools.GPLimpo'));
    return true;
  }

  if (salvo.sel.conjurador && !salvo.magia.uuid) {
    ui.notifications.warn(game.i18n.localize('T20HaydGMTools.GPSemMagia'));
  }
  if (salvo.sel.distante && !salvo.distante.alcance) {
    ui.notifications.warn(game.i18n.localize('T20HaydGMTools.GPSemAlcance'));
  }

  // setFlag mescla objetos aninhados. Ao desmarcar uma opção, uma propriedade
  // antiga poderia sobreviver dentro de `sel`, `elemental` ou `distante`.
  // Remover antes de gravar garante que a flag represente exatamente a janela.
  if (item.getFlag(MODULE_ID, FLAG_GOLPE)) {
    await item.unsetFlag(MODULE_ID, FLAG_GOLPE);
  }
  await item.setFlag(MODULE_ID, FLAG_GOLPE, salvo);
  await sincronizarGolpe(item);
  ui.notifications.info(
    game.i18n.format('T20HaydGMTools.GPSalvo', {
      nome: nomeDoGolpe(item, salvo),
      custo: custoDoGolpe(salvo).total
    })
  );
  return true;
}

/** Liga o custo ao vivo, o arrasta-e-solta da magia e os campos dependentes. */
function ligarConstrutor(el) {
  const totalValor = el.querySelector('.t20g-gp-total-valor');
  const totalDetalhe = el.querySelector('.t20g-gp-total-detalhe');

  const atualizar = () => {
    const cfg = lerConstrutor(el);
    const { total, reducao, bruto } = custoDoGolpe(cfg);
    totalValor.textContent = `${total} PM`;

    const partes = [];
    if (reducao) {
      partes.push(game.i18n.format('T20HaydGMTools.GPDetalheReducao', { bruto, reducao }));
    }
    if (cfg.sel.conjurador) partes.push(game.i18n.localize('T20HaydGMTools.GPDetalheMagia'));
    totalDetalhe.textContent = partes.join(' ');

    // O alcance final só faz sentido com o Distante marcado
    const alcance = el.querySelector('[name="gp-alcance"]');
    if (alcance) alcance.disabled = !cfg.sel.distante;
  };

  el.addEventListener('change', atualizar);
  el.addEventListener('input', atualizar);

  // Arrasta-e-solta da magia do Conjurador
  const quadro = el.querySelector('.t20g-gp-magia');
  if (quadro) {
    const uuid = quadro.querySelector('[name="gp-magia-uuid"]');
    const nome = quadro.querySelector('[name="gp-magia-nome"]');
    const rotulo = quadro.querySelector('.t20g-gp-magia-nome');

    const mostrar = () => {
      quadro.dataset.vazio = uuid.value ? '0' : '1';
      rotulo.textContent = uuid.value
        ? nome.value
        : game.i18n.localize('T20HaydGMTools.GPArrasteMagia');
      atualizar();
    };

    quadro.addEventListener('dragover', (evento) => {
      evento.preventDefault();
      quadro.classList.add('t20g-gp-magia-sobre');
    });
    quadro.addEventListener('dragleave', () => quadro.classList.remove('t20g-gp-magia-sobre'));
    quadro.addEventListener('drop', async (evento) => {
      evento.preventDefault();
      quadro.classList.remove('t20g-gp-magia-sobre');
      const dados = foundry.applications.ux.TextEditor.implementation.getDragEventData(evento);
      if (dados?.type !== 'Item') return;
      const magia = await Item.implementation.fromDropData(dados).catch(() => null);
      if (magia?.type !== 'magia') {
        return ui.notifications.warn(game.i18n.localize('T20HaydGMTools.GPSoMagia'));
      }
      // O poder limita a 1º e 2º círculos, e o sistema só conjura o que está
      // na ficha — nos dois casos avisamos, mas deixamos o Mestre decidir.
      const circulo = Number(magia.system?.circulo);
      if (circulo > 2) {
        ui.notifications.warn(
          game.i18n.format('T20HaydGMTools.GPCirculoAlto', { magia: magia.name, circulo })
        );
      }
      if (magia.actor?.id !== quadro.closest('.t20g-gp')?.dataset.actorId) {
        ui.notifications.info(
          game.i18n.format('T20HaydGMTools.GPMagiaForaDaFicha', { magia: magia.name })
        );
      }
      uuid.value = magia.uuid;
      nome.value = magia.name;
      // Escolher a magia já liga o Conjurador — ninguém arrasta por engano
      const marca = el.querySelector('[name="ef-conjurador"]');
      if (marca) marca.checked = true;
      mostrar();
    });

    quadro.querySelector('.t20g-gp-magia-limpar')?.addEventListener('click', (evento) => {
      evento.preventDefault();
      uuid.value = '';
      nome.value = '';
      mostrar();
    });

    mostrar();
  }

  atualizar();
}

/* --- Sacrifício ----------------------------------------------------------- */

/** Desconta os 10 PV do efeito Sacrifício e anuncia no chat. */
async function pagarSacrificio(item) {
  const ator = item.actor;
  if (!ator) return;

  const pv = ator.system?.attributes?.pv ?? {};
  const atual = Number(pv.value) || 0;
  const novo = atual - 10;
  await ator.update({ 'system.attributes.pv.value': novo });

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: ator }),
    content: `<div class="t20g-auto-chat">
      <i class="fa-solid fa-droplet"></i>
      ${game.i18n.format('T20HaydGMTools.GPSacrificioFeito', {
        ator: ator.name, golpe: item.name, pv: novo
      })}
    </div>`
  });
}

/* --- Barra do golpe no chat ---------------------------------------------- */

/** O golpe usa o contador do Sequencial? */
function temSequencial(item) {
  return !!golpeDoItem(item)?.sel?.sequencial;
}

/** O golpe cobra PV do próprio personagem? */
function temSacrificio(item) {
  return !!golpeDoItem(item)?.sel?.sacrificio;
}

/**
 * O Golpe Pessoal deste poder foi usado na rolagem deste cartão?
 *
 * O sistema lista os efeitos de uso aplicados em `.card-upgrades`, nomeando
 * cada um pelo item de origem — ou pelo nome do próprio efeito, quando não
 * consegue resolver a origem. Conferimos os dois, senão os controles do golpe
 * apareceriam em todo ataque do personagem, tenha ele desferido o golpe ou não.
 */
function golpeUsadoNoCard(card, item) {
  const texto = card.querySelector('.card-upgrades')?.textContent ?? '';
  if (!texto.trim()) return false;
  const nomes = [item.name, ...efeitosDoItem(item.actor, item.id).map((ef) => ef.name)];
  return nomes.some((nome) => nome && texto.includes(nome));
}

/**
 * Barra do Golpe Pessoal no cartão de chat.
 *
 * No cartão do próprio poder vem o botão de montar; nos cartões de ataque vem
 * só o contador do Sequencial, que é o que muda no meio da luta.
 */
function montarBarraGolpe(item, { completo }) {
  const def = definicaoDe(item);
  const cfg = golpeDoItem(item);

  const barra = document.createElement('footer');
  barra.className = 't20g-auto-barra t20g-gp-barra';
  barra.dataset.itemId = item.id;
  barra.dataset.completo = completo ? '1' : '0';

  if (completo && podeControlar(item.actor)) {
    const linha = document.createElement('div');
    linha.className = 't20g-auto-linha';
    const botao = criarBotao(
      item, 'montar-golpe', def.icone,
      game.i18n.localize('T20HaydGMTools.GPMontarDica'), { largo: true }
    );
    botao.append(` ${game.i18n.localize('T20HaydGMTools.GPMontar')}`);
    linha.appendChild(botao);
    barra.appendChild(linha);

    if (cfg) {
      const resumo = document.createElement('div');
      resumo.className = 't20g-gp-cartao';
      resumo.innerHTML = `<b>${nomeDoGolpe(item, cfg)}</b> — ${custoDoGolpe(cfg).total} PM`
        + `<br><span class="notes">${efeitosEscolhidos(cfg).map((e) => e.nome).join(', ')
          || game.i18n.localize('T20HaydGMTools.GPNadaEscolhido')}</span>`;
      barra.appendChild(resumo);
    }
  }

  if (cfg?.sel?.sequencial) {
    const linha = document.createElement('div');
    linha.className = 't20g-auto-linha';

    const rotulo = document.createElement('div');
    rotulo.className = 't20g-auto-rotulo';
    const icone = document.createElement('i');
    icone.className = 'fa-solid fa-arrow-trend-up';
    rotulo.append(icone, ' Sequencial: ');
    const dado = document.createElement('b');
    dado.textContent = `+${passoSequencial(item)}`;
    rotulo.appendChild(dado);
    linha.appendChild(rotulo);

    if (podeControlar(item.actor)) {
      linha.appendChild(criarBotao(item, 'gp-menos', 'fa-minus',
        game.i18n.localize('T20HaydGMTools.GPSeqDiminuir')));
      linha.appendChild(criarBotao(item, 'gp-mais', 'fa-plus',
        game.i18n.localize('T20HaydGMTools.GPSeqAumentar')));
      if (completo) {
        linha.appendChild(criarBotao(item, 'gp-zerar', 'fa-rotate-left',
          game.i18n.localize('T20HaydGMTools.AutoZerar')));
      }
    }
    barra.appendChild(linha);
  }

  if (cfg?.sel?.sacrificio && podeControlar(item.actor)) {
    const linha = document.createElement('div');
    linha.className = 't20g-auto-linha';
    const botao = criarBotao(item, 'gp-sacrificio', 'fa-solid fa-droplet',
      game.i18n.localize('T20HaydGMTools.GPSacrificioDica'), { largo: true });
    botao.append(` ${game.i18n.localize('T20HaydGMTools.GPSacrificio')}`);
    linha.appendChild(botao);
    barra.appendChild(linha);
  }

  return barra;
}

/** Refaz as barras do golpe já renderizadas no chat. */
function atualizarBarrasGolpe(item) {
  const seletor = `.t20g-gp-barra[data-item-id="${CSS.escape(item.id)}"]`;
  for (const barra of document.querySelectorAll(seletor)) {
    barra.replaceWith(montarBarraGolpe(item, { completo: barra.dataset.completo === '1' }));
  }
}

/* ─── Painel de contadores na ficha ─────────────────────────────────────── */

/** Alvos já registrados ou atualmente mirados, sem duplicatas. */
function alvosEditaveisDoAtor(ator, flag) {
  const registros = ator?.getFlag?.(MODULE_ID, flag) ?? {};
  const ids = new Set([...Object.keys(registros), ...alvosMirados().map((token) => token.id)]);
  return [...ids].map((id) => ({
    id,
    nome: nomeDoToken(id) ?? game.i18n.format('T20HaydGMTools.ContadoresAlvoDesconhecido', { id })
  })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Estados persistentes que este painel sabe encerrar sem apagar efeitos avulsos. */
function automacoesAtivasCancelaveis(ator) {
  const poderMarca = poderesDeMarca(ator)[0];
  const marcas = poderMarca
    ? Object.keys(ator.getFlag(MODULE_ID, FLAG_MARCA) ?? {}).map((tokenId) => ({
      tipo: 'marca', chave: tokenId,
      nome: `${poderMarca.name} — ${nomeDoToken(tokenId)
        ?? game.i18n.format('T20HaydGMTools.ContadoresAlvoDesconhecido', { id: tokenId })}`,
      icone: definicaoDe(poderMarca).icone,
      detalhe: `+${valorDaMarca(ator, tokenId)?.formula ?? '?'} no dano`
    }))
    : [];
  return [...marcas, ...[...(ator?.items ?? [])].flatMap((item) => {
    const def = definicaoDe(item);
    if (!def?.aura) return [];

    const resumo = auras.resumoDaAura(item);
    // Aura permanente não se encerra pelo painel
    if (!resumo?.ativa || resumo.permanente) return [];
    return [{
      tipo: 'aura', chave: item.id, nome: item.name, icone: def.icone,
      detalhe: game.i18n.format('T20HaydGMTools.AuraAtiva', {
        raio: resumo.raio, valor: resumo.valor
      })
    }];
  })];
}

/** Descrição canônica de tudo que o usuário pode consultar/editar no painel. */
function gruposDoPainelContadores(ator) {
  const grupos = [];
  const comuns = (ator?.items ?? [])
    .filter((item) => definicaoDe(item)?.contador)
    .map((item) => {
      const def = definicaoDe(item);
      const limite = def.contador.limite?.(ator);
      const max = Number.isFinite(limite) ? Math.max(0, Math.trunc(limite)) : null;
      const detalhe = [
        def.contador.rotulo ?? '',
        max === null ? '' : game.i18n.format('T20HaydGMTools.ContadoresLimite', { valor: max })
      ].filter(Boolean).join(' — ');
      return {
        tipo: 'item', chave: item.id, nome: item.name,
        icone: def.icone, valor: valorContador(item),
        max, detalhe
      };
    });
  if (comuns.length) grupos.push({
    titulo: game.i18n.localize('T20HaydGMTools.ContadoresComuns'), linhas: comuns
  });

  const sequenciais = (ator?.items ?? [])
    .filter((item) => definicaoDe(item)?.golpe && temSequencial(item))
    .map((item) => ({
      tipo: 'sequencial', chave: item.id,
      nome: `${item.name} — ${game.i18n.localize('T20HaydGMTools.ContadoresSequencial')}`,
      icone: 'fa-solid fa-arrow-trend-up', valor: valorContador(item),
      opcoes: GP_SEQUENCIAL
    }));
  if (sequenciais.length) grupos.push({
    titulo: game.i18n.localize('T20HaydGMTools.ContadoresGolpePessoal'), linhas: sequenciais
  });

  if (poderesDeCombinacao(ator).length) {
    const alvos = alvosEditaveisDoAtor(ator, FLAG_COMBINACOES);
    grupos.push({
      titulo: game.i18n.localize('T20HaydGMTools.ContadoresCombinacoes'),
      vazio: game.i18n.localize('T20HaydGMTools.ContadoresSemAlvos'),
      linhas: alvos.map((alvo) => ({
        tipo: 'combinacao', chave: alvo.id, nome: alvo.nome,
        icone: 'fa-solid fa-hand-fist', valor: contagemAtual(ator, alvo.id), max: null,
        detalhe: game.i18n.localize('T20HaydGMTools.ContadoresPorInimigo')
      }))
    });
  }

  if (poderesDeEstudo(ator).length) {
    const alvos = alvosEditaveisDoAtor(ator, FLAG_ESTUDO);
    grupos.push({
      titulo: game.i18n.localize('T20HaydGMTools.ContadoresEstudo'),
      vazio: game.i18n.localize('T20HaydGMTools.ContadoresSemAlvos'),
      linhas: alvos.map((alvo) => {
        const valor = contagemEstudo(ator, alvo.id);
        return {
          tipo: 'estudo', chave: alvo.id, nome: alvo.nome,
          icone: 'fa-solid fa-magnifying-glass', valor, max: null,
          detalhe: game.i18n.format('T20HaydGMTools.ContadoresBonusEstudo', {
            valor: bonusDoEstudo(valor)
          })
        };
      })
    });
  }

  // Marca da Presa: ajustes de homebrew/suplementos. Base e passos deslocam a
  // tabela inteira; o nível só precisa ser preenchido quando a classe que dá
  // a marca não é reconhecida pelo nome.
  const poderMarca = poderesDeMarca(ator)[0];
  if (poderMarca) {
    const cfg = configDaMarca(poderMarca);
    const { automatico } = nivelDaMarcaDoAtor(ator, poderMarca);
    const icone = definicaoDe(poderMarca).icone;
    grupos.push({
      titulo: poderMarca.name,
      linhas: [
        {
          tipo: 'marca-base', chave: poderMarca.id, icone,
          nome: game.i18n.localize('T20HaydGMTools.MarcaCfgBase'),
          detalhe: game.i18n.localize('T20HaydGMTools.MarcaCfgBaseDica'),
          valor: PROGRESSAO_MARCA.indexOf(cfg.base), opcoes: PROGRESSAO_MARCA, semIndice: true
        },
        {
          tipo: 'marca-passos', chave: poderMarca.id, icone: 'fa-solid fa-arrow-trend-up',
          nome: game.i18n.localize('T20HaydGMTools.MarcaCfgPassos'),
          detalhe: game.i18n.localize('T20HaydGMTools.MarcaCfgPassosDica'),
          valor: cfg.passos, max: null
        },
        {
          tipo: 'marca-nivel', chave: poderMarca.id, icone: 'fa-solid fa-layer-group',
          nome: game.i18n.localize('T20HaydGMTools.MarcaCfgNivel'),
          detalhe: game.i18n.format('T20HaydGMTools.MarcaCfgNivelDica', { nivel: automatico }),
          valor: cfg.nivel, max: 20
        }
      ]
    });
  }

  // Ações com teto por cena (Golpe Mágico): limite manual e contagem da cena.
  // O limite automático vem das classes; quem pegou o poder por outra fonte
  // (ou tem homebrew) define o valor aqui.
  for (const item of ator?.items ?? []) {
    const def = definicaoDe(item);
    if (!def?.acao?.limiteCena) continue;
    const automatico = def.acao.limiteCena(ator);
    grupos.push({
      titulo: item.name,
      linhas: [
        {
          tipo: 'acao-limite', chave: item.id, icone: 'fa-solid fa-layer-group',
          nome: game.i18n.localize('T20HaydGMTools.AcaoLimiteCena'),
          detalhe: game.i18n.format('T20HaydGMTools.AcaoLimiteCenaDica', { valor: automatico }),
          valor: limiteManualDaAcao(item), max: null
        },
        {
          tipo: 'acao-cena', chave: item.id, icone: def.icone,
          nome: game.i18n.localize('T20HaydGMTools.AcaoGanhoCena'),
          detalhe: game.i18n.format('T20HaydGMTools.ContadoresLimite', { valor: limiteDaAcao(item) }),
          valor: valorContador(item), max: null
        }
      ]
    });
  }

  return grupos;
}

function temConteudoPainelContadores(ator) {
  return gruposDoPainelContadores(ator).length > 0
    || automacoesAtivasCancelaveis(ator).length > 0
    || venenos.temVenenos(ator)
    || ocultarUso.opcoesDoAtor(ator).length > 0;
}

function htmlLinhaPainelContadores(linha) {
  const esc = foundry.utils.escapeHTML;
  const atributos = `data-contador-tipo="${esc(linha.tipo)}" data-contador-chave="${esc(linha.chave)}"`
    + ` data-contador-original="${linha.valor}"`;
  const controle = linha.opcoes
    ? `<select class="t20g-campo" ${atributos}>${linha.opcoes.map((dado, indice) =>
      `<option value="${indice}" ${indice === linha.valor ? 'selected' : ''}>${linha.semIndice ? dado : `${indice} — ${dado}`}</option>`
    ).join('')}</select>`
    : `<input class="t20g-campo t20g-contadores-numero" type="number" min="0" step="1" value="${linha.valor}" ${atributos}`
      + `${linha.max === null ? '' : ` max="${linha.max}"`}>`;
  const detalhe = linha.detalhe
    ? `<small>${esc(linha.detalhe)}</small>`
    : '';
  return `<label class="t20g-contadores-linha">
      <span class="t20g-contadores-icone"><i class="${esc(linha.icone ?? 'fa-solid fa-hashtag')}"></i></span>
      <span class="t20g-contadores-texto"><b>${esc(linha.nome)}</b>${detalhe}</span>
      ${controle}
    </label>`;
}

function htmlAutomacaoAtivaPainelContadores(linha) {
  const esc = foundry.utils.escapeHTML;
  return `<div class="t20g-contadores-linha t20g-contadores-ativa">
      <span class="t20g-contadores-icone"><i class="${esc(linha.icone ?? 'fa-solid fa-wand-magic-sparkles')}"></i></span>
      <span class="t20g-contadores-texto"><b>${esc(linha.nome)}</b><small>${esc(linha.detalhe ?? '')}</small></span>
      <label class="t20g-contadores-cancelar">
        <input type="checkbox" data-automacao-cancelar-tipo="${esc(linha.tipo)}"
          data-automacao-cancelar-chave="${esc(linha.chave)}">
        <span>${game.i18n.localize('T20HaydGMTools.ContadoresCancelarAtivo')}</span>
      </label>
    </div>`;
}

function htmlPainelContadores(ator) {
  const grupos = gruposDoPainelContadores(ator);
  const ativas = automacoesAtivasCancelaveis(ator);
  const linhasDeVeneno = venenos.htmlPainel(ator);
  const secao = (titulo, ajuda, corpo) => `<section class="t20g-painel t20g-contadores-secao">
      <header class="t20g-painel__topo"><span class="t20g-rotulo">${titulo}</span></header>
      <div class="t20g-painel__corpo t20g-painel__corpo--liso">
        ${ajuda ? `<p class="t20g-apoio t20g-contadores-ajuda-secao">${ajuda}</p>` : ''}
        ${corpo}
      </div>
    </section>`;
  return `<div class="t20g-contadores-dialogo">
    <p class="t20g-apoio t20g-contadores-ajuda">${game.i18n.localize('T20HaydGMTools.ContadoresAjuda')}</p>
    ${ativas.length ? secao(
      game.i18n.localize('T20HaydGMTools.ContadoresEfeitosAtivos'),
      game.i18n.localize('T20HaydGMTools.ContadoresEfeitosAtivosAjuda'),
      ativas.map(htmlAutomacaoAtivaPainelContadores).join('')
    ) : ''}
    ${linhasDeVeneno ? secao(
      game.i18n.localize('T20HaydGMTools.VenenoPainelTitulo'),
      game.i18n.localize('T20HaydGMTools.VenenoPainelAjuda'),
      linhasDeVeneno
    ) : ''}
    ${ocultarUso.htmlSecao(ator)}
    ${grupos.map((grupo) => secao(
      foundry.utils.escapeHTML(grupo.titulo),
      '',
      grupo.linhas.length
        ? grupo.linhas.map(htmlLinhaPainelContadores).join('')
        : `<p class="t20g-apoio t20g-contadores-vazio">${grupo.vazio ?? ''}</p>`
    )).join('')}
  </div>`;
}

function lerEdicoesPainelContadores(form) {
  return [...form.querySelectorAll('[data-contador-tipo]')]
    .map((campo) => ({
      tipo: campo.dataset.contadorTipo,
      chave: campo.dataset.contadorChave,
      original: Number(campo.dataset.contadorOriginal) || 0,
      valor: Math.max(0, Math.trunc(Number(campo.value) || 0))
    }))
    .filter((edicao) => edicao.valor !== edicao.original);
}

function lerCancelamentosPainelContadores(form) {
  return [...form.querySelectorAll('[data-automacao-cancelar-tipo]:checked')]
    .map((campo) => ({
      tipo: campo.dataset.automacaoCancelarTipo,
      chave: campo.dataset.automacaoCancelarChave
    }));
}

/** Aplica apenas campos alterados, sem sobrescrever contadores intocados. */
async function aplicarEdicoesPainelContadores(ator, edicoes) {
  let total = 0;
  for (const edicao of edicoes) {
    let mudou = false;
    if (edicao.tipo === 'item') {
      const item = ator.items.get(edicao.chave);
      if (item) mudou = await definirContador(item, edicao.valor);
    } else if (edicao.tipo === 'sequencial') {
      const item = ator.items.get(edicao.chave);
      if (item) mudou = await definirSequencial(item, edicao.valor);
    } else if (edicao.tipo === 'combinacao') {
      mudou = await definirCombinacao(ator, edicao.chave, edicao.valor);
    } else if (edicao.tipo === 'estudo') {
      mudou = await definirEstudo(ator, edicao.chave, edicao.valor);
    } else if (edicao.tipo.startsWith('marca-')) {
      const item = ator.items.get(edicao.chave);
      if (item) mudou = await definirConfigMarca(item, edicao.tipo, edicao.valor);
    } else if (edicao.tipo === 'acao-limite' || edicao.tipo === 'acao-cena') {
      const item = ator.items.get(edicao.chave);
      if (item) {
        await item.setFlag(MODULE_ID,
          edicao.tipo === 'acao-limite' ? FLAG_LIMITE_ACAO : FLAG_CONTADOR, edicao.valor);
        atualizarRotulos(item);
        mudou = true;
      }
    }
    if (mudou) total++;
  }
  return total;
}

/** Grava um ajuste da Marca da Presa e põe bônus, barras e presas em dia. */
async function definirConfigMarca(item, tipo, valor) {
  const cfg = configDaMarca(item);
  if (tipo === 'marca-base') cfg.base = PROGRESSAO_MARCA[valor] ?? cfg.base;
  else if (tipo === 'marca-passos') cfg.passos = valor;
  else if (tipo === 'marca-nivel') cfg.nivel = Math.min(20, valor);
  else return false;
  await item.setFlag(MODULE_ID, FLAG_MARCA_CONFIG, normalizarConfig(cfg));
  await sincronizarMarca(item.actor);
  atualizarBarrasMarca(item.actor);
  return true;
}

/** Encerra somente estados que possuem um fluxo explicito de cancelamento. */
async function aplicarCancelamentosPainelContadores(ator, cancelamentos) {
  let total = 0;
  for (const cancelamento of cancelamentos) {
    if (cancelamento.tipo === 'marca') {
      if (await removerMarca(ator, cancelamento.chave)) total++;
      continue;
    }
    if (cancelamento.tipo !== 'aura') continue;
    const item = ator.items.get(cancelamento.chave);
    if (!item || !definicaoDe(item)?.aura || !auras.resumoDaAura(item)?.ativa) continue;
    await auras.cancelar(ator, item.id);
    total++;
  }
  return total;
}

async function abrirPainelContadores(ator) {
  if (!podeControlar(ator) || !temConteudoPainelContadores(ator)) return;

  const alteracoes = await DialogV2.wait({
    window: {
      title: game.i18n.format('T20HaydGMTools.ContadoresTitulo', { ator: ator.name }),
      icon: 'fa-solid fa-wand-magic-sparkles'
    },
    position: { width: 520 },
    classes: ['t20g-contadores-janela'],
    content: htmlPainelContadores(ator),
    rejectClose: false,
    buttons: [
      {
        action: 'salvar',
        label: game.i18n.localize('T20HaydGMTools.AutoSalvar'),
        icon: 'fa-solid fa-check',
        default: true,
        callback: (_ev, botao) => ({
          edicoes: lerEdicoesPainelContadores(botao.form),
          cancelamentos: lerCancelamentosPainelContadores(botao.form),
          edicoesVenenos: venenos.lerPainel(botao.form),
          ocultar: ocultarUso.lerSecao(botao.form)
        })
      },
      {
        action: 'cancelar',
        label: game.i18n.localize('T20HaydGMTools.AutoCancelar'),
        icon: 'fa-solid fa-xmark'
      }
    ]
  });
  if (!alteracoes || typeof alteracoes !== 'object') return;
  const { edicoes = [], cancelamentos = [], edicoesVenenos = [], ocultar = null } = alteracoes;
  const mudouOcultar = await ocultarUso.aplicarSecao(ator, ocultar);
  if (!edicoes.length && !cancelamentos.length && !edicoesVenenos.length) {
    if (mudouOcultar) ui.notifications.info(game.i18n.localize('T20HaydGMTools.OcultarSalvo'));
    return;
  }

  const total = await aplicarEdicoesPainelContadores(ator, edicoes)
    + await venenos.aplicarPainel(ator, edicoesVenenos);
  await aplicarCancelamentosPainelContadores(ator, cancelamentos);
  if (total) ui.notifications.info(
    game.i18n.format('T20HaydGMTools.ContadoresAtualizados', { total })
  );
}

function montarBotaoPainelContadores(ator) {
  const painel = document.createElement('section');
  painel.className = 't20g-contadores-ficha';
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> ${game.i18n.localize('T20HaydGMTools.ContadoresBotao')}`;
  botao.dataset.tooltip = game.i18n.localize('T20HaydGMTools.ContadoresDica');
  botao.addEventListener('click', (evento) => {
    evento.preventDefault();
    abrirPainelContadores(ator).catch((err) => {
      console.error(`${MODULE_ID} | Falha ao abrir painel de contadores`, err);
      ui.notifications.error(game.i18n.localize('T20HaydGMTools.ContadoresErro'));
    });
  });
  painel.appendChild(botao);
  return painel;
}

/** Insere o acesso antes da lista nativa da aba Efeitos. */
function injetarPainelContadores(app, html) {
  const ator = app?.actor ?? app?.document ?? app?.object;
  if (ator?.documentName !== 'Actor' || !podeControlar(ator)) return;
  if (!temConteudoPainelContadores(ator)) return;

  const root = html?.querySelector ? html : html?.[0];
  if (!root) return;
  for (const aba of root.querySelectorAll('.tab.effects[data-tab="effects"]')) {
    if (aba.querySelector(':scope > .t20g-contadores-ficha')) continue;
    const lista = aba.querySelector(':scope > ol.effects-list');
    const painel = montarBotaoPainelContadores(ator);
    if (lista) lista.before(painel);
    else aba.prepend(painel);
  }
}

/* ─── Botões no cartão de chat ───────────────────────────────────────────── */

/** Resolve o ator de um cartão de chat (suporta tokens sintéticos). */
function atorDoCard(card, message) {
  // O speaker identifica o ator EXATO que criou a mensagem. Isso importa para
  // ameaças em tokens não vinculados: o id gravado no cartão também encontra
  // o ator-base em game.actors, mas a habilidade usada pode existir (ou estar
  // modificada) somente no ator sintético daquele token. Se aceitarmos o
  // ator-base primeiro, `ator.items.get(data-item-id)` falha silenciosamente e
  // controles inferidos do item — como "Rolar Reflexos" — não são montados.
  const { token: tokenId, scene: sceneId } = message?.speaker ?? {};
  const atorDoToken = tokenId && sceneId
    ? game.scenes.get(sceneId)?.tokens.get(tokenId)?.actor
    : null;
  if (atorDoToken) return atorDoToken;

  const { actorId } = card.dataset;
  return (actorId ? game.actors.get(actorId) : null) ?? null;
}

/** Cria um botão de ação da barra. */
/**
 * Monta a barra de controles de um item no cartão.
 *
 * Nota: NÃO usa a classe `card-item-effects` do sistema — ela tem uma regra
 * que joga qualquer <span> filho para `position:absolute` num quadrado de
 * 28px, o que empurrava o rótulo por cima dos botões.
 */
function montarBarra(item, { completo }) {
  const def = definicaoDe(item);

  const barra = document.createElement('footer');
  // O id vai na BARRA, não só nos botões: sem isso o valor exibido para quem
  // não pode mexer (que não recebe botão nenhum) ficaria congelado.
  barra.className = 't20g-auto-barra t20g-contador-barra';
  barra.dataset.itemId = item.id;

  const linha = document.createElement('div');
  linha.className = 't20g-auto-linha';

  const rotulo = document.createElement('div');
  rotulo.className = 't20g-auto-rotulo';
  const icone = document.createElement('i');
  icone.className = def.icone ?? 'fa-solid fa-wand-magic-sparkles';
  rotulo.append(icone, ` ${item.name}`);

  if (def.contador) {
    rotulo.append(': ');
    const numero = document.createElement('b');
    numero.textContent = `+${valorContador(item)}`;
    rotulo.appendChild(numero);
  }

  const pmTempCena = resumoPmTempCena(item);
  if (pmTempCena) {
    rotulo.append(': ');
    const numero = document.createElement('b');
    numero.textContent = pmTempCena;
    rotulo.appendChild(numero);
  }

  if (def.grimorio) {
    const r = grimorio.resumo(item.actor);
    if (r) {
      // O nome do poder já é o título do cartão
      const numero = document.createElement('b');
      numero.textContent = `${r.preparadas}/${r.limite}`;
      rotulo.replaceChildren(icone, ' ', numero, r.preparadas === 1 ? ' magia preparada' : ' magias preparadas');
    }
  }

  if (def.engenhoqueiro) {
    const { total, inteligencia } = engenhocas.resumoPoder(item);
    rotulo.append(': ');
    const numero = document.createElement('b');
    numero.textContent = `${total} engenhoca(s) / Int ${inteligencia}`;
    rotulo.appendChild(numero);
  }

  // Aura: mostra raio e bônus atual, ligada ou não
  const resumoAura = def.aura ? auras.resumoDaAura(item) : null;
  if (resumoAura) {
    rotulo.append(': ');
    const estado = document.createElement('b');
    estado.textContent = resumoAura.ativa
      ? game.i18n.format('T20HaydGMTools.AuraAtiva', {
        raio: resumoAura.raio, valor: resumoAura.valor
      })
      : game.i18n.format('T20HaydGMTools.AuraInativa', { raio: resumoAura.raio });
    rotulo.appendChild(estado);
  }
  linha.appendChild(rotulo);

  // Sem permissão, a barra fica só com o valor — todos veem, ninguém de fora
  // mexe.
  if (!podeControlar(item.actor)) {
    barra.appendChild(linha);
    return barra;
  }

  if (def.contador) {
    linha.appendChild(
      criarBotao(item, 'menos', 'fa-minus', game.i18n.format('T20HaydGMTools.AutoDiminuir', { nome: item.name }))
    );
    linha.appendChild(
      criarBotao(item, 'mais', 'fa-plus', game.i18n.format('T20HaydGMTools.AutoAumentar', { nome: item.name }))
    );
    if (completo) {
      // Poderes que "terminam" (Sequência Especial) trocam o zerar por um
      // botão nomeado de encerrar; a ação é a mesma.
      const { encerrar } = def.contador;
      const botao = encerrar
        ? criarBotao(item, 'zerar', encerrar.icone ?? 'fa-stop', encerrar.texto, { largo: true })
        : criarBotao(item, 'zerar', 'fa-rotate-left', game.i18n.localize('T20HaydGMTools.AutoZerar'));
      if (encerrar) botao.append(` ${encerrar.texto}`);
      linha.appendChild(botao);
    }
  } else if (resumoAura?.ativa && resumoAura.permanente) {
    // Aura permanente: ativa para sempre, sem botão de cancelar.
  } else if (resumoAura) {
    const acao = resumoAura.ativa ? 'aura-cancelar' : 'aura-ativar';
    const icone = resumoAura.ativa ? 'fa-solid fa-ban' : 'fa-solid fa-sun';
    const texto = game.i18n.localize(resumoAura.ativa
      ? 'T20HaydGMTools.AuraCancelar'
      : 'T20HaydGMTools.AuraAtivar');
    const botao = criarBotao(item, acao, icone, texto, { largo: true });
    botao.append(` ${texto}`);
    linha.appendChild(botao);
  } else if (def.acao) {
    const botao = criarBotao(item, 'executar', def.acao.icone ?? 'fa-solid fa-bolt', def.acao.rotulo, { largo: true });
    botao.append(` ${def.acao.rotulo}`);
    linha.appendChild(botao);
    // Teto por cena: o cartão do próprio poder ganha o botão de zerar a contagem
    if (completo && def.acao.limiteCena) {
      linha.appendChild(
        criarBotao(item, 'zerar', 'fa-rotate-left', game.i18n.localize('T20HaydGMTools.AutoZerar'))
      );
    }
  } else if (def.escriba) {
    const botao = criarBotao(item, 'escriba', def.icone, null, { largo: true });
    botao.append(' Aprender magias');
    linha.appendChild(botao);
  } else if (def.grimorio) {
    const botao = criarBotao(item, 'grimorio', def.icone, null, { largo: true });
    botao.append(' Grimório');
    linha.appendChild(botao);
  } else if (def.distribuicao) {
    const botao = criarBotao(item, 'distribuir', def.icone, def.distribuicao.rotulo, { largo: true });
    botao.append(` ${def.distribuicao.rotulo}`);
    linha.appendChild(botao);
  }

  barra.appendChild(linha);
  return barra;
}

/**
 * Injeta os controles no cartão do chat: em cartões com rolagem de ataque e
 * no cartão do próprio poder (que também ganha o botão de zerar).
 */
export function injetarControlesAutomacao(message, html) {
  const container = html?.querySelector ? html : (html?.[0] ?? null);
  const card = container?.querySelector?.('.chat-card.item-card');
  if (!card || card.querySelector('.t20g-auto-barra')) return;

  const ator = atorDoCard(card, message);
  if (!ator) return;

  // A barra é montada para todo mundo: a contagem é informação de mesa. Só os
  // botões dependem de permissão (ver podeControlar).
  //
  // A exceção são criaturas do Mestre: o contador é um efeito ativo delas, e
  // exibi-lo entregaria o que o nível de metagame esconde.
  if (ocultarContagemDe(ator)) return;

  // Itens do ator com automação que tem controles próprios no chat
  const comControles = ator.items.filter((i) => {
    const def = definicaoDe(i);
    return def?.contador || def?.acao || def?.distribuicao || def?.golpe || def?.aura
      || def?.engenhoqueiro || def?.escriba || def?.grimorio;
  });
  const combinacoes = poderesDeCombinacao(ator);
  const estudos = poderesDeEstudo(ator);
  const marcas = poderesDeMarca(ator).slice(0, 1);
  const amizades = amizade.poderes(ator);
  if (!comControles.length && !combinacoes.length && !estudos.length && !marcas.length && !amizades.length) return;

  const itemDoCard = ator.items.get(card.dataset.itemId);
  const ehAtaque = itemDoCard?.system?.rolls?.some((r) => r.type === 'ataque') ?? false;

  for (const item of comControles) {
    const ehOProprioItem = item.id === itemDoCard?.id;
    const def = definicaoDe(item);

    // Golpe Pessoal: montar fica no cartão do poder. Nos cartões de ataque
    // entram só os controles que mudam no meio da luta, e apenas quando o
    // golpe foi mesmo desferido naquela rolagem.
    if (def.golpe) {
      const temControles = temSequencial(item) || temSacrificio(item);
      const usado = temControles && golpeUsadoNoCard(card, item);
      if (ehOProprioItem || usado) {
        card.appendChild(montarBarraGolpe(item, { completo: ehOProprioItem }));
      }
      continue;
    }

    // Aura e distribuição só fazem sentido no cartão do próprio item
    if (def.aura && !ehOProprioItem) continue;
    // Distribuição só faz sentido no cartão da própria magia (precisa da rolagem)
    if (def.distribuicao && !ehOProprioItem) continue;
    // Engenhoqueiro só resume as engenhocas — nada a ver com o ataque
    if (def.engenhoqueiro && !ehOProprioItem) continue;
    if (def.escriba && !ehOProprioItem) continue;
    if (def.grimorio && !ehOProprioItem) continue;
    if (!ehAtaque && !ehOProprioItem) continue;
    // Golpe Mágico, Iluminação: só ataques corpo a corpo
    if (def.acao?.corpoACorpo && !ehOProprioItem
      && itemDoCard?.type === 'arma' && itemDoCard.system?.proposito === 'ranged') continue;
    card.appendChild(montarBarra(item, { completo: ehOProprioItem }));
  }

  // Combinações: UMA barra por personagem (a contagem é compartilhada entre
  // todos os poderes de Combinação), mostrada em ataques e no cartão de
  // qualquer uma das combinações.
  if (combinacoes.length) {
    const noCartaoDeCombinacao = combinacoes.some((i) => i.id === itemDoCard?.id);
    if (ehAtaque || noCartaoDeCombinacao) {
      const barraComb = montarBarraCombinacoes(ator, {
        completo: noCartaoDeCombinacao, message
      });
      if (barraComb) card.appendChild(barraComb);
      // Botões para aplicar os efeitos das combinações realmente usadas.
      // São ação, não informação: só para quem pode mexer na ficha.
      if (podeControlar(ator)) {
        for (const item of combinacoesUsadasNoCard(card, ator, itemDoCard)) {
          if (definicaoDe(item).combinacao?.efeitoAlvo) {
            card.appendChild(montarBarraEfeitoAlvo(item));
          }
        }
      }
    }
  }

  // Estudar o Adversário: UMA barra por personagem, nos cartões de ataque
  // (onde o erro acontece) e no cartão do próprio poder.
  for (const item of estudos) {
    const ehOProprioItem = item.id === itemDoCard?.id;
    if (!ehAtaque && !ehOProprioItem) continue;
    const barraEstudo = montarBarraEstudo(item, { completo: ehOProprioItem, message });
    if (barraEstudo) card.appendChild(barraEstudo);
  }

  // Marca da Presa: marcar no cartão do poder (qualquer uma das cópias dele
  // na ficha); nos cartões com dano, só mostra a presa marcada.
  for (const item of marcas) {
    const noPoder = poderesDeMarca(ator).some((i) => i.id === itemDoCard?.id);
    const temDano = itemDoCard?.system?.rolls?.some((r) => r.type === 'dano') ?? false;
    if (!noPoder && !temDano) continue;
    const barraMarca = montarBarraMarca(item, { completo: noPoder, message });
    if (barraMarca) card.appendChild(barraMarca);
  }

  // Poder da Amizade: escolher o amigo e ajustar o poder, só no cartão dele.
  if (amizades.some((i) => i.id === itemDoCard?.id)) {
    card.appendChild(amizade.montarBarra(amizades[0]));
  }

  card.addEventListener('click', async (ev) => {
    const botao = ev.target.closest?.('.t20g-auto-btn');
    if (!botao) return;
    ev.preventDefault();
    ev.stopPropagation();

    // Quem só assiste não monta botão nenhum; esta guarda cobre o caso de um
    // botão antigo sobreviver a um re-render depois de perder a permissão.
    if (!podeControlar(ator)) return;

    // Combinações e Estudar o Adversário compartilham o mesmo alvo persistido
    // no cartão e, portanto, exatamente a mesma ação para defini-lo ou trocá-lo.
    if (botao.dataset.acaoComb === 'trocar-alvo'
        || botao.dataset.acaoEstudo === 'trocar-alvo'
        || botao.dataset.acaoMarca === 'trocar-alvo') {
      botao.disabled = true;
      try { await trocarAlvoDaMensagem(message, ator); }
      catch (err) {
        console.error(`${MODULE_ID} | Falha ao trocar alvo da mensagem`, err);
      } finally {
        botao.disabled = false;
      }
      return;
    }

    // Botão de aplicar o efeito de uma combinação (condições / penalidades)
    if (botao.dataset.acaoEfeito) {
      const poder = ator.items.get(botao.dataset.acaoEfeito);
      if (!poder) return;
      botao.disabled = true;
      try { await aplicarEfeitoCombinacao(poder); }
      catch (err) { console.error(`${MODULE_ID} | Falha ao aplicar efeito da combinação`, err); }
      finally { botao.disabled = false; }
      return;
    }

    // Botões da barra de Combinações (cada linha age no seu oponente)
    if (botao.dataset.acaoComb) {
      // Reaplicar não depende de alvo mirado: refaz o que já está nas criaturas
      if (botao.dataset.acaoComb === 'reaplicar') {
        botao.disabled = true;
        try {
          const total = await reaplicarEfeitosCombinacao(ator);
          ui.notifications.info(total
            ? game.i18n.format('T20HaydGMTools.CombReaplicado', { total })
            : game.i18n.localize('T20HaydGMTools.CombNadaParaReaplicar'));
        } catch (err) {
          console.error(`${MODULE_ID} | Falha ao reaplicar efeitos`, err);
        } finally {
          botao.disabled = false;
        }
        return;
      }

      const tokenId = botao.dataset.tokenId;
      if (!tokenId) return ui.notifications.warn(game.i18n.localize('T20HaydGMTools.CombPrecisaAlvo'));
      botao.disabled = true;
      try {
        const acao = botao.dataset.acaoComb;
        if (acao === 'mais') await somarCombinacao(ator, tokenId);
        else if (acao === 'menos') await subtrairCombinacao(ator, tokenId);
        else if (acao === 'zerar') await zerarCombinacao(ator, tokenId);
        atualizarBarrasCombinacao(ator);
      } catch (err) {
        console.error(`${MODULE_ID} | Falha na contagem de combinações`, err);
      } finally {
        botao.disabled = false;
      }
      return;
    }

    // Botões da barra de Estudar o Adversário (cada linha age no seu oponente)
    if (botao.dataset.acaoEstudo) {
      const tokenId = botao.dataset.tokenId;
      if (!tokenId) return ui.notifications.warn(game.i18n.localize('T20HaydGMTools.EstudoPrecisaAlvo'));
      botao.disabled = true;
      try {
        const acao = botao.dataset.acaoEstudo;
        if (acao === 'mais') await somarEstudo(ator, tokenId);
        else if (acao === 'menos') await subtrairEstudo(ator, tokenId);
        else if (acao === 'zerar') await zerarEstudo(ator, tokenId);
        atualizarBarrasEstudo(ator);
      } catch (err) {
        console.error(`${MODULE_ID} | Falha na contagem de estudo`, err);
      } finally {
        botao.disabled = false;
      }
      return;
    }

    // Botões da barra da Marca da Presa (cada linha age na sua presa)
    if (botao.dataset.acaoMarca) {
      const poder = ator.items.get(botao.dataset.itemId);
      const tokenId = botao.dataset.tokenId;
      if (!poder || !tokenId) return;
      botao.disabled = true;
      try {
        if (botao.dataset.acaoMarca === 'marcar') await marcarPresa(ator, poder, tokenId);
        else if (botao.dataset.acaoMarca === 'remover') await removerMarca(ator, tokenId);
        atualizarBarrasMarca(ator);
      } catch (err) {
        console.error(`${MODULE_ID} | Falha na Marca da Presa`, err);
      } finally {
        botao.disabled = false;
      }
      return;
    }

    const item = ator.items.get(botao.dataset.itemId);
    if (!item) return;

    botao.disabled = true;
    try {
      if (botao.dataset.acao === 'aura-ativar') {
        await auras.ativar(item);
      } else if (botao.dataset.acao === 'aura-cancelar') {
        await auras.cancelar(ator, item.id);
      } else if (botao.dataset.acao === 'executar') {
        await executarAcao(item);
        return;
      }
      if (botao.dataset.acao === 'escriba') {
        escriba.abrir(ator);
        return;
      }
      if (botao.dataset.acao === 'grimorio') {
        grimorio.abrir(ator);
        return;
      }
      if (botao.dataset.acao === 'distribuir') {
        await abrirDistribuicao(item, message);
        return;
      }
      if (botao.dataset.acao === 'montar-golpe') {
        if (await abrirConstrutorGolpe(item)) atualizarBarrasGolpe(item);
        return;
      }
      if (botao.dataset.acao === 'gp-sacrificio') {
        await pagarSacrificio(item);
        return;
      }
      const deltaGolpe = { 'gp-mais': 1, 'gp-menos': -1, 'gp-zerar': null }[botao.dataset.acao];
      if (deltaGolpe !== undefined) {
        await ajustarSequencial(item, deltaGolpe);
        atualizarBarrasGolpe(item);
        return;
      }
      const delta = { mais: 1, menos: -1, zerar: null }[botao.dataset.acao];
      if (delta === undefined) return;
      await ajustarContador(item, delta, message);
      atualizarRotulos(item);
    } catch (err) {
      console.error(`${MODULE_ID} | Falha ao executar automação`, err);
    } finally {
      botao.disabled = false;
    }
  });
}

/**
 * Atualiza o valor exibido nas barras já renderizadas no chat.
 * Mais barato (e sem piscar) do que re-renderizar o log inteiro.
 */
function atualizarRotulos(item) {
  const def = definicaoDe(item);
  // A barra do Golpe Pessoal mostra o dado do Sequencial, não um "+N"
  if (def?.golpe) return atualizarBarrasGolpe(item);
  // Golpe Mágico: repinta o "x/limite PM nesta cena"
  const pmTempCena = resumoPmTempCena(item);
  if (pmTempCena) {
    const seletorAcao = `.t20g-contador-barra[data-item-id="${CSS.escape(item.id)}"]`;
    for (const barra of document.querySelectorAll(seletorAcao)) {
      const alvo = barra.querySelector('.t20g-auto-rotulo b');
      if (alvo) alvo.textContent = pmTempCena;
    }
    return;
  }
  // Só contadores têm "+N" para repintar. Sem esta guarda, um item de outra
  // automação (Estudo, por exemplo) sobrescreveria o próprio valor com "+0".
  if (!def?.contador) return;

  const valor = valorContador(item);
  const seletor = `.t20g-contador-barra[data-item-id="${CSS.escape(item.id)}"]`;
  for (const barra of document.querySelectorAll(seletor)) {
    const alvo = barra.querySelector('.t20g-auto-rotulo b');
    if (alvo) alvo.textContent = `+${valor}`;
  }
}

/**
 * Repinta a barra da aura nos cartões já abertos no chat.
 *
 * Ligar e cancelar mexem numa FLAG do ator, não no item, então nada no chat se
 * redesenha sozinho: sem isto o botão continuaria dizendo "Ativar aura" até o
 * jogador reenviar o poder. Roda em todos os clientes, como a contagem.
 */
function atualizarBarrasAura(ator) {
  for (const item of ator?.items ?? []) {
    if (!definicaoDe(item)?.aura) continue;

    const resumo = auras.resumoDaAura(item);
    if (!resumo) continue;

    const seletor = `.t20g-contador-barra[data-item-id="${CSS.escape(item.id)}"]`;
    for (const barra of document.querySelectorAll(seletor)) {
      const estado = barra.querySelector('.t20g-auto-rotulo b');
      if (estado) {
        estado.textContent = resumo.ativa
          ? game.i18n.format('T20HaydGMTools.AuraAtiva', { raio: resumo.raio, valor: resumo.valor })
          : game.i18n.format('T20HaydGMTools.AuraInativa', { raio: resumo.raio });
      }

      const botao = barra.querySelector('.t20g-auto-btn[data-acao^="aura-"]');
      if (!botao) continue;
      // Aura permanente que acabou de ligar: o botão some, não vira "Cancelar".
      if (resumo.ativa && resumo.permanente) {
        botao.remove();
        continue;
      }

      const texto = game.i18n.localize(resumo.ativa
        ? 'T20HaydGMTools.AuraCancelar'
        : 'T20HaydGMTools.AuraAtivar');
      botao.dataset.acao = resumo.ativa ? 'aura-cancelar' : 'aura-ativar';
      botao.dataset.tooltip = texto;
      botao.replaceChildren();
      const icone = document.createElement('i');
      icone.className = resumo.ativa ? 'fa-solid fa-ban' : 'fa-solid fa-sun';
      botao.append(icone, ` ${texto}`);
      botao.disabled = false;
    }
  }
}

/* ─── Fim de turno: contadores que valem só no próprio turno ─────────────── */

/** Contadores do ator que expiram no fim do turno dele (ex.: Sequência de Golpes). */
function contadoresDeTurno(ator) {
  return (ator?.items ?? []).filter((item) => {
    const def = definicaoDe(item);
    return def?.contador?.duracao === 'turno' && valorContador(item) > 0;
  });
}

/**
 * Turno virou → zera os contadores de quem acabou de jogar.
 *
 * `combate.previous` guarda o combatente que estava ativo antes da mudança,
 * que é justamente aquele cujo turno terminou.
 */
async function encerrarContadoresDeTurno(combate) {
  const anterior = combate?.previous?.combatantId;
  if (!anterior) return;

  const ator = combate.combatants?.get?.(anterior)?.actor;
  if (!ator || !souResponsavelPeloAtor(ator)) return;

  for (const item of contadoresDeTurno(ator)) {
    const valor = valorContador(item);
    await item.setFlag(MODULE_ID, FLAG_CONTADOR, 0);
    await sincronizarEfeito(item);
    atualizarRotulos(item);
    ui.notifications.info(
      game.i18n.format('T20HaydGMTools.AutoFimTurno', {
        nome: item.name, ator: ator.name, valor
      })
    );
  }
}

/* ─── Fim de cena: lembrete para zerar contadores ────────────────────────── */

/** Todos os itens do mundo com contador aceso (valor > 0). */
function contadoresAcesos() {
  const acesos = [];
  for (const ator of game.actors) {
    for (const item of ator.items) {
      const def = definicaoDe(item);
      if (!def || valorContador(item) <= 0) continue;
      // O Sequencial do Golpe Pessoal também dura até o fim da cena
      if (def.contador || def.acao?.limiteCena || (def.golpe && temSequencial(item))) acesos.push({ ator, item });
    }
  }
  return acesos;
}

/** Contagens de Combinação ainda vivas, por ator e oponente. */
function combinacoesAcesas({ combateId = idCombateAtual(), rodada = rodadaAtual() } = {}) {
  const acesas = [];
  for (const ator of indiceCombinacoes.listar()) {
    const tudo = ator.getFlag(MODULE_ID, FLAG_COMBINACOES) ?? {};
    for (const [tokenId, historico] of Object.entries(tudo)) {
      if (!Array.isArray(historico) || !historico.length) continue;
      const oponente = nomeDoToken(tokenId);
      if (!oponente) continue;
      const valor = contagemNaRodada(historico, rodada, combateId);
      if (valor > 0) acesas.push({ ator, tokenId, valor, oponente });
    }
  }
  return acesas;
}

/** Todos os históricos persistidos, inclusive de encontros já encerrados. */
function combinacoesRegistradas() {
  const registros = [];
  for (const ator of indiceCombinacoes.listar()) {
    const tudo = ator.getFlag(MODULE_ID, FLAG_COMBINACOES) ?? {};
    for (const tokenId of Object.keys(tudo)) registros.push({ ator, tokenId });
  }
  return registros;
}

/**
 * Sugere zerar os contadores que duram "até o fim da cena".
 * Enviado como sussurro ao Mestre quando um encontro é encerrado ou a cena
 * ativa muda — os dois momentos em que a cena efetivamente acabou.
 */
async function sugerirZerarContadores(motivo, contexto = {}) {
  if (!game.user.isGM || game.user !== game.users.activeGM) return;

  const acesos = contadoresAcesos();
  const combinacoes = combinacoesAcesas(contexto);
  const estudos = estudosAcesos();
  const marcas = marcasRegistradas().filter((m) => m.oponente);
  if (!acesos.length && !combinacoes.length && !estudos.length && !marcas.length) return;

  const lista = [
    ...acesos.map(({ ator, item }) => {
      const valor = definicaoDe(item)?.golpe
        ? `Sequencial +${passoSequencial(item)}`
        : (resumoPmTempCena(item) ?? `+${valorContador(item)}`);
      return `<li><b>${ator.name}</b> — ${item.name}: <b>${valor}</b></li>`;
    }),
    ...combinacoes.map(({ ator, oponente, valor }) =>
      `<li>${game.i18n.format('T20HaydGMTools.FimCenaCombItem', {
        ator: ator.name,
        oponente: oponente ?? game.i18n.localize('T20HaydGMTools.CombOponenteDesconhecido'),
        valor
      })}</li>`),
    ...estudos.map(({ ator, oponente, valor }) =>
      `<li>${game.i18n.format('T20HaydGMTools.FimCenaEstudoItem', {
        ator: ator.name,
        oponente: oponente ?? game.i18n.localize('T20HaydGMTools.CombOponenteDesconhecido'),
        valor: bonusDoEstudo(valor)
      })}</li>`),
    ...marcas.map(({ ator, oponente, formula }) =>
      `<li>${game.i18n.format('T20HaydGMTools.FimCenaMarcaItem', { ator: ator.name, oponente, formula })}</li>`)
  ].join('');

  await ChatMessage.create({
    whisper: game.users.filter((u) => u.isGM).map((u) => u.id),
    speaker: { alias: 'T20 Hayd GMTools' },
    content: `<div class="t20g-auto-fimcena">
      <p><b><i class="fa-solid fa-hourglass-end"></i>
        ${game.i18n.localize('T20HaydGMTools.FimCenaTitulo')}</b></p>
      <p>${game.i18n.format('T20HaydGMTools.FimCenaTexto', { motivo })}</p>
      <ul>${lista}</ul>
      <button type="button" class="t20g-auto-zerar-tudo">
        <i class="fa-solid fa-rotate-left"></i>
        ${game.i18n.localize('T20HaydGMTools.FimCenaBotao')}
      </button>
    </div>`
  });
}

/** Zera todos os contadores acesos (ação do botão do lembrete). */
async function zerarTodosContadores() {
  const acesos = contadoresAcesos();
  // Limpa também históricos antigos/invisíveis. Eles não influenciam mais
  // a contagem, mas não devem permanecer crescendo nas flags do ator.
  const combinacoes = combinacoesRegistradas();
  const estudos = estudosRegistrados();
  const marcas = marcasRegistradas();
  if (!acesos.length && !combinacoes.length && !estudos.length && !marcas.length) {
    return ui.notifications.info(game.i18n.localize('T20HaydGMTools.FimCenaNada'));
  }

  for (const { item } of acesos) {
    await item.setFlag(MODULE_ID, FLAG_CONTADOR, 0);
    await sincronizarEfeito(item);
    atualizarRotulos(item);
  }

  // Combinações: limpa o histórico de cada oponente e põe os efeitos em dia
  const atoresTocados = new Set();
  for (const { ator, tokenId } of combinacoes) {
    await zerarCombinacao(ator, tokenId);
    atoresTocados.add(ator);
  }
  for (const ator of atoresTocados) atualizarBarrasCombinacao(ator);

  // Estudar o Adversário: o fim da cena é o único momento em que ele zera
  const atoresEstudo = new Set();
  for (const { ator, tokenId } of estudos) {
    await zerarEstudo(ator, tokenId);
    atoresEstudo.add(ator);
  }
  for (const ator of atoresEstudo) atualizarBarrasEstudo(ator);

  // Marca da Presa: dura até o fim da cena, então todas saem
  const atoresMarca = new Set(marcas.map(({ ator }) => ator));
  for (const ator of atoresMarca) {
    await ator.unsetFlag(MODULE_ID, FLAG_MARCA);
    await sincronizarMarca(ator);
    atualizarBarrasMarca(ator);
  }

  ui.notifications.info(
    game.i18n.format('T20HaydGMTools.FimCenaZerado', {
      total: acesos.length + combinacoes.length + estudos.length + marcas.length
    })
  );
}

/* ─── Diário de instruções ───────────────────────────────────────────────── */

const FLAG_DIARIO = 'diarioAutomacoes';

/** Página de abertura, com as instruções gerais. */
function paginaIntroducao() {
  return `
    <p>Este diário lista as automações do módulo <i>T20 Hayd GMTools</i>: poderes e magias
    com regras específicas que o sistema não resolve sozinho.</p>

    <h2>Como ligar</h2>
    <ol>
      <li>Abra a ficha do item.</li>
      <li>Clique em <b>Automação</b>, no topo da janela.</li>
      <li>Escolha a automação e salve.</li>
    </ol>
    <p>O seletor só mostra as automações que servem para aquele tipo de item. Escolher
    <b>Nenhuma</b> desliga e limpa o que ela tiver criado.</p>

    <h2>Conferindo e corrigindo contadores</h2>
    <p>Na aba <b>Efeitos</b> da ficha do personagem, use <b>Gerenciar automações</b> para
    consultar ou corrigir os contadores de cada automação e encerrar efeitos que ainda estejam
    ativos. Combinações e Estudar o Adversário aparecem separados por inimigo. Ao salvar, os
    efeitos e os cartões relacionados no chat também são atualizados.</p>

    <p class="notes">Diário gerado pelo módulo — anotações feitas aqui podem ser
    substituídas.</p>`;
}

/** Página única com as regras de Combinação, para não repetir em cada poder. */
function paginaCombinacoes() {
  return `
    <p>Poderes de Combinação são golpes que se aproveitam dos ataques anteriores contra o
    mesmo oponente. Todos funcionam da mesma forma no módulo.</p>

    <h3>A contagem</h3>
    <ul>
      <li>A contagem é <b>uma por inimigo</b> e vale para todas as suas Combinações.</li>
      <li><b>Mire o token</b> do oponente: os botões aparecem nos cartões de ataque do chat.
          Com mais de um alvo mirado, cada um tem sua linha.</li>
      <li><b>+</b> marca que você acertou uma Combinação, <b>−</b> desfaz e <i class="fa-solid fa-rotate-left"></i> zera.
          Com o poder <i>Mestre das Combinações</i>, o <b>+</b> soma 2.</li>
      <li>Se passar uma rodada sem acertar nenhuma Combinação, a contagem some sozinha e
          os efeitos aplicados saem junto.</li>
    </ul>

    <h3>Usando um poder</h3>
    <ul>
      <li>Cada Combinação vira um efeito de uso com o custo em PM já preenchido. Ele aparece
          <b>desmarcado</b> na janela de rolagem — marque o da Combinação que você está usando.</li>
      <li>Depois do ataque, o cartão traz um botão para aplicar as condições daquele poder
          (enjoado, lento, vulnerável…) no alvo mirado.</li>
      <li>Se algum efeito ficar com valor desatualizado, use <b>Reaplicar nas criaturas
          afetadas</b>, no cartão de qualquer Combinação.</li>
    </ul>

    <p class="notes">Lembretes das regras: Combinações só valem com ataques desarmados, cada
    uma pode ser usada uma vez por rodada e só uma por ataque.</p>`;
}

/** Página de uma automação — curta e direta. */
function paginaDaAutomacao(def) {
  const tipos = def.tipos
    .map((t) => game.i18n.localize(CONFIG.Item?.typeLabels?.[t] ?? t))
    .join(', ');

  // Combinações: só o que o módulo faz. A regra do poder já está na ficha, e
  // a mecânica da contagem tem página própria.
  if (def.combinacao) {
    const c = def.combinacao;
    const faz = [...(c.automatiza ?? []), ...(c.manual ?? [])];
    return `
      ${faz.length ? `<ul>${faz.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}
      <p class="notes">Como a contagem funciona está em <b>Combinações Desarmadas</b>.</p>`;
  }

  // Golpe Pessoal: a lista de efeitos é grande demais para caber no padrão
  if (def.golpe) return paginaGolpePessoal(def, tipos);

  if (def.engenhoqueiro) return engenhocas.paginaDiario();

  let comoFunciona = '';
  if (def.contador) {
    comoFunciona = `
      <ul>
        <li>Contador nos cartões de ataque: <b>+</b> aumenta, <b>−</b> diminui e, no cartão do
            próprio poder, ${def.contador.encerrar
              ? `<b>${def.contador.encerrar.texto}</b> zera`
              : '<i class="fa-solid fa-rotate-left"></i> zera'}.</li>
        <li>Limite: ${def.contador.limiteTexto ?? 'sem limite'}.</li>
        ${def.contador.retroativo ? `<li>O clique em <b>+</b> ou <b>−</b> já corrige o teste de ataque e o dano
            <b>daquele cartão</b>. Os cartões anteriores não mudam.</li>` : ''}
        <li>${def.contador.retroativo ? 'Nos ataques seguintes, o' : 'O'} bônus entra sozinho na janela de rolagem enquanto o contador estiver aceso.</li>
        <li>${def.contador.duracao === 'turno'
          ? 'Zera sozinho quando o turno do personagem acaba.'
          : 'No fim do encontro sai um aviso no chat com um botão para zerar.'}</li>
        ${def.contador.nota ? `<li>${def.contador.nota}</li>` : ''}
      </ul>`;
  } else if (def.acao) {
    const ganhos = [];
    if (def.acao.pv) ganhos.push(`<b>${def.acao.pv} PV</b>`);
    if (def.acao.pm) ganhos.push(`<b>${def.acao.pm} PM</b>`);
    comoFunciona = `
      <ul>
        <li>Botão <b>${def.acao.rotulo}</b> nos cartões de ataque${def.acao.corpoACorpo ? ' corpo a corpo' : ''} e no cartão do poder.</li>
        ${ganhos.length ? `<li>Recupera ${ganhos.join(' e ')}.</li>` : ''}
        ${def.acao.pmTemp ? `<li>Soma <b>${def.acao.pmTemp} PM temporários</b> aos que a ficha já tem.</li>` : ''}
        ${def.acao.limiteCena ? `<li>Limite por cena: ${def.acao.limiteTexto ?? 'sem limite'}. No fim do encontro sai um aviso no chat com um botão para zerar a contagem.</li>` : ''}
        <li>O ganho é anunciado no chat.</li>
      </ul>`;
  } else if (def.distribuicao) {
    const d = def.distribuicao;
    comoFunciona = `
      <ul>
        <li>Botão <b>${d.rotulo}</b> no cartão da magia.</li>
        <li>Escolha em quantos alvos as ${d.nomeProjetilPlural} vão e para onde vai cada uma.
            Bônus de dano entram como linhas separadas — pela regra, cada um vale para uma
            ${d.nomeProjetil.toLowerCase()} só.</li>
        <li>O dano de cada alvo é rolado depois que você confirma, e sai um cartão por alvo.</li>
      </ul>`;
  } else if (def.estudo) {
    comoFunciona = `
      <ul>
        <li>A contagem é separada por inimigo: mire o token do oponente para ver e mexer na
            dele.</li>
        <li>Errou o ataque? Use o <b>+</b> nos cartões de ataque; o <b>−</b> desfaz.</li>
        <li>O bônus entra sozinho na janela de rolagem sempre que aquele oponente estiver
            mirado.</li>
        <li>Não expira com o tempo: no fim do encontro sai um aviso no chat com um botão
            para zerar.</li>
      </ul>`;
  } else if (def.danoContinuo || def.danoContinuoModelo) {
    comoFunciona = `
      <ul>
        <li>Ao lançar o item${def.danoContinuo ? ' com o aprimoramento' : ''}, o dano fica embaixo
            dele na ficha: <b>nome e dado</b>, um botão de ajuste e um X para encerrar.</li>
        <li>Clicar no nome rola o dano como uma rolagem comum do chat: dá para rerolar, inserir
            resultado e aplicar dano pelo menu de clique direito.</li>
        <li>O dano repetido sai da primeira rolagem. Cada parcela dela (dado do item,
            aprimoramentos, Arcano de Batalha, campo Bônus…) vira uma linha no ajuste, para marcar,
            desmarcar e editar. Bônus que valem só na primeira rolagem vêm desmarcados.</li>
        <li>Em combate, "uma vez por rodada" pergunta antes de rolar de novo na mesma rodada; o dano
            some quando o Mestre encerra a cena.</li>
        ${def.danoContinuoModelo ? '<li>Ao escolher a automação abre a configuração: gatilho (sempre ou um aprimoramento), dano original ou fórmula própria, tipo, se os bônus se repetem, quantas vezes e lembrete. Para editar, escolha a automação de novo.</li>' : ''}
      </ul>`;
  } else if (def.auraModelo) {
    comoFunciona = `
      <ul>
        <li>Ao escolher a automação abre o montador. Para editar depois, escolha a automação de
            novo.</li>
        <li><b>Alcance:</b> raio em metros, com opção de ignorar a diagonal dobrada (a área vira
            um quadrado), ignorar paredes e alcançar tokens ocultos. Aura Poderosa não se aplica.</li>
        <li><b>Efeitos:</b> quantos quiser, cada um passivo (vale sempre na área) ou de uso (opção
            na janela de rolagem de quem está na área, nos tipos marcados). Cada efeito escolhe quem
            afeta: aliados, neutros, inimigos e você. Assim uma aura pode dar bônus aos aliados e
            penalidade aos inimigos.</li>
        <li><b>Valor:</b> número ou fórmula. <code>@car</code>, <code>@nivel</code> e afins leem
            a fonte da aura; <code>@alvo.car</code> lê quem recebe, e aí cada um ganha o seu.
            Os valores acompanham a ficha na hora.</li>
        <li><b>Condições</b> (efeitos passivos) entram em quem está na área e saem junto.</li>
        <li><b>Dano:</b> quantos quiser, cada um com fórmula, tipo, quem atinge e teste de
            resistência opcional (sucesso reduz à metade ou anula). Sai ao ativar, no início do seu
            turno (se a aura se sustenta, ao clicar em <b>Manter aura</b>) ou no do alvo. O Mestre
            rola como dano do sistema, com os botões de aplicar, e o cartão lista quem estava no
            alcance e quanto sofre.</li>
        <li><b>Aprimoramentos:</b> PM a mais escolhidos ao ativar. Cada um aprimora um campo de um
            efeito ou cria uma linha nova nele, e pode ser comprado mais de uma vez.</li>
        <li><b>Sustentar:</b> custo em PM por rodada e lembrete no início do turno, opcional.</li>
      </ul>`;
  } else if (def.aura) {
    comoFunciona = `
      <ul>
        <li>Botão <b>Ativar aura</b> no cartão do poder; o mesmo botão cancela depois.</li>
        <li>Raio de ${def.aura.raio} m.${def.aura.bloqueavel
              ? ' Paredes bloqueiam: o efeito precisa de linha de efeito.'
              : ' Paredes não bloqueiam.'}</li>
        <li>Aliados dentro recebem o bônus sozinhos; ele sai quando eles se afastam
            ou uma parede entra no caminho.</li>
        <li>O bônus acompanha o atributo atual: se ele subir durante a cena (por uma
            magia, por exemplo), o bônus sobe para todos na área.</li>
        <li>No início do seu turno, uma mensagem no chat pergunta se quer manter a aura.
            <b>Manter aura</b> desconta os ${def.aura.custo} PM. Ignorar a mensagem
            <b>não</b> encerra a aura; para encerrar, use <b>Cancelar aura</b> no cartão do poder.</li>
      </ul>`;
  } else if (def.auraModificador?.raio) {
    comoFunciona = `
      <ul><li>Com este poder na ficha, o raio da sua aura passa a ser
        ${def.auraModificador.raio} m.</li></ul>`;
  } else if (def.auraModificador?.cura) {
    comoFunciona = `
      <ul>
        <li>Com este poder na ficha, a mensagem de manter a aura ganha o botão de curar.</li>
        <li>Cura ${def.auraModificador.cura.fixo} + o atributo da fonte, em todos que
            estiverem na área naquele instante.</li>
        <li>O chat mostra quanto cada um curou, com um botão para o Mestre desfazer
            caso a caso.</li>
      </ul>`;
  } else if (def.marca) {
    comoFunciona = `
      <ul>
        <li>Mire a criatura e role o poder. No cartão, <b>Marcar</b> abre a escolha dos PM extras
            (pela tabela do Caçador: 1d4, 1d8 no 5º nível, 1d12 no 9º, 2d8 no 13º e 2d10 no 17º)
            e, se você tiver algum <i>Inimigo de</i>, se a presa é daquele tipo. Os PM extras
            saem da ficha; o PM da marca o sistema já cobrou.</li>
        <li>Para marcar depois, mire a criatura e use <b>Definir alvo</b> no cartão do poder.</li>
        <li>A presa recebe o efeito <i>Marca da Presa de (personagem)</i>, só como lembrete (o
            Mestre precisa estar conectado para ele aparecer).</li>
        <li>O dado entra sozinho no dano sempre que a presa estiver mirada.</li>
        <li>Em <b>Gerenciar automações</b> (aba Efeitos) dá para mudar o dado base, somar passos
            de outros poderes ou itens e informar o nível, se a classe não for reconhecida.
            Os passos seguem a Tabela 3-2 (Dano de Armas): 1d4 → 1d6 → 1d8 → 1d10 → 1d12 →
            3d6 → 4d6…, 2d8 → 3d8 → 4d8…, 2d10 → 3d10 → 4d10 → 4d12 (máximo).</li>
        <li>Dura até o fim da cena: no fim do encontro sai um aviso no chat com um botão para
            limpar as marcas.</li>
      </ul>`;
  } else if (def.marcador === 'inimigo') {
    comoFunciona = `
      <ul><li>Com este poder na ficha, a janela da Marca da Presa pergunta se a presa é do tipo
        escolhido. Marcando, os dados da marca dobram contra ela.</li></ul>`;
  } else if (def.pontoFraco) {
    comoFunciona = `
      <ul>
        <li>Com este poder e a Marca da Presa automatizados, a presa mirada dá +2 na margem de
            ameaça dos seus ataques. Inimigo de (Criatura) dobra o bônus (+4).</li>
        <li>O bônus entra sozinho na janela de ataque e sai quando a presa deixa de estar mirada.</li>
      </ul>`;
  } else if (def.espreitar) {
    comoFunciona = `
      <ul>
        <li>Com este poder e a Marca da Presa automatizados, a presa mirada dá +1 em testes de
            perícia, +1 por PM extra gasto na marca. Inimigo de (Criatura) dobra o bônus.</li>
        <li>O bônus entra sozinho nos testes de perícia e nos ataques com arma, e sai quando a
            presa deixa de estar mirada.</li>
        <li>Mudar os PM extras ou o Inimigo é só refazer a marca; o bônus acompanha.</li>
      </ul>`;
  } else if (def.amizade) {
    comoFunciona = `
      <ul>
        <li>Role o poder e escolha o melhor amigo no cartão. A lista traz o grupo do personagem ou,
            sem grupo, os personagens dos jogadores.</li>
        <li><b>+2 em perícias</b> (ataques incluídos): efeito de uso que vem marcado enquanto os dois
            estão em alcance médio (30 m), sem parede no caminho, e nenhum está cego, invisível,
            inconsciente ou morto.</li>
        <li>Em cena de teatro da mente (sem grade e sem visão de token), ou sem o token de um dos
            dois, conta como se estivessem se vendo.</li>
        <li><b>–1 PM</b>: efeito de uso das magias e dos poderes que gastam PM, marcado com o amigo na
            mira. O custo nunca fica abaixo de 1 PM.</li>
        <li>Os dois estão sempre na janela de uso, e dá para ligar e desligar também no cartão ou na
            ficha. A sua escolha vale até a situação mudar de novo.</li>
        <li><b>Se o amigo morrer</b>, use o coração partido no cartão: –1 PM máximo por nível, até você
            encerrar o luto ou escolher outro amigo.</li>
      </ul>`;
  } else if (def.usoSuspenso) {
    const u = def.usoSuspenso;
    comoFunciona = `
      <ul>
        <li>Cria um efeito de uso <b>desmarcado</b> na janela de rolagem; marque quando o poder
            valer.</li>
        ${u.aoUsar ? `<li>Marcado num ataque, você recebe <b>${u.aoUsar.rotulo}</b> e o efeito passa a vir
            marcado em todos os ataques. No início do seu próximo turno os dois somem sozinhos (no fim
            do combate também). Apagar o efeito de ${u.aoUsar.rotulo} na ficha encerra na hora.</li>` : ''}
        ${u.passosDano ? `<li>Todos os dados de dano sobem ${u.passosDano} passos antes do
            crítico: arma e Marca da Presa na tabela de passos de dano, os outros dados de d4
            até d12. Perda de PV não sobe.</li>` : ''}
        ${u.multiplicaMarca ? '<li>No crítico, os dados da Marca da Presa são multiplicados junto com os da arma.</li>' : ''}
      </ul>`;
  } else if (def.escriba) {
    comoFunciona = `
      <ul>
        <li>Role o poder e use <b>Aprender magias</b> no cartão (na Ficha Hayd, o botão fica na
            aba Magias).</li>
        <li>A janela lista as magias de todos os compêndios. Por padrão mostra só as arcanas dos
            círculos a que o arcanista já tem acesso e que ele ainda não conhece; os filtros
            mudam tipo, círculo e escola.</li>
        <li>Cada PM da magia custa <b>1 dia</b> de trabalho e <b>T$ 250</b> em matérias-primas
            (1º círculo: 1 dia e T$ 250; 2º: 3 dias e T$ 750; 3º: 6 dias e T$ 1.500;
            4º: 10 dias e T$ 2.500; 5º: 15 dias e T$ 3.750).</li>
        <li>Aprenda uma magia de cada vez ou monte uma lista. Ao confirmar, o dinheiro sai da
            ficha, as magias entram na ficha e o chat registra os dias de trabalho e
            as magias aprendidas.</li>
        <li>Sem dinheiro suficiente, o botão fica travado e a janela mostra quanto falta.</li>
      </ul>`;
  } else if (def.grimorio) {
    comoFunciona = `
      <ul>
        <li>Ligar a automação marca a ficha como <b>Preparar magias (para magos)</b>: o sol de
            preparar aparece na lista de magias, nas fichas do sistema e na Ficha Hayd.</li>
        <li>Ao lado da CD de magias ficam as <b>preparadas / limite</b>, com uma barra de
            progresso, e o botão <b>Grimório</b>. O cartão do poder também tem o botão.</li>
        <li>No Grimório você marca quais magias são <b>de mago</b>: as de outras fontes (raça,
            item, outra classe) não contam para a metade, não precisam ser preparadas e ficam
            sem o sol. Há opção para magias novas já entrarem como de mago ou não.</li>
        <li>O limite padrão é <b>metade</b> das magias de mago, arredondada para baixo. Os botões
            <b>+</b> e <b>−</b> ajustam o limite para poderes que o aumentam ou diminuem.</li>
        <li>Prepare pelo sol ou pelo Grimório. Passar do limite é barrado com um aviso.</li>
        <li>Filtros por nome, origem (de mago ou não), preparo, tipo, círculo e escola, todos
            combináveis, e ações em massa na lista filtrada.</li>
        <li>Lançar uma magia de mago <b>não preparada</b> não é impedido, mas o cartão no chat
            ganha a faixa vermelha <b>Magia não preparada</b>.</li>
        <li>Em combate, preparar ou esquecer uma magia é anunciado no chat.</li>
        <li>O módulo não controla o estudo de uma hora nem o uso uma vez por dia; isso fica com
            a mesa.</li>
      </ul>`;
  } else if (def.marcador === 'incremento2') {
    comoFunciona = `
      <ul><li>Com este poder na ficha, o botão <b>+</b> da contagem passa a somar 2.</li></ul>`;
  } else if (def.veneno) {
    comoFunciona = `
      <ul>
        <li>Ao escolher a automação, informe dano por rodada e duração para sucesso e para falha
            no teste de resistência. O dano é sempre perda de PV. Para mudar depois, escolha a
            automação de novo.</li>
        <li>O cartão do item traz um botão para cada resultado. Ele aplica nos tokens mirados;
            sem mira, nos alvos de quem rolou ou nos selecionados.</li>
        <li>Cada veneno conta as próprias rodadas, sem reiniciar os outros. No início do turno da
            criatura, o dano de todos sai numa rolagem só no chat, para aplicar pelos botões do
            cartão. As rodadas só correm em combate.</li>
        <li>Voltar o turno para antes da rolagem devolve a duração e rola de novo ao avançar. A
            perda de PV fica para a mesa desfazer.</li>
        <li>A condição Envenenado entra com o primeiro veneno e sai com o último. Tirá-la à mão
            encerra os venenos.</li>
        <li>Criaturas imunes não recebem o veneno, a menos que ele ignore imunidade.</li>
        <li>Em <b>Gerenciar automações</b> (aba Efeitos) dá para mudar dano, rodadas e imunidade
            de cada veneno, ou encerrá-lo.</li>
      </ul>`;
  }

  return `
    ${def.fonte ? `<p class="notes"><b>Fonte:</b> ${def.fonte}</p>` : ''}
    <p class="notes">Serve para: ${tipos}.</p>
    ${comoFunciona}`;
}

/** Página do Golpe Pessoal — traz a tabela inteira de efeitos. */
function paginaGolpePessoal(def, tipos) {
  const tabela = (efeitos) => `<table><thead><tr>
      <th>Efeito</th><th>Custo</th><th>No módulo</th>
    </tr></thead><tbody>
    ${efeitos.map((ef) => `<tr>
      <td><b>${ef.nome}</b></td>
      <td>${ef.reducao ? `−${ef.reducao} PM` : `+${ef.custo} PM`}</td>
      <td>${ef.changes
        ? 'Entra sozinho na rolagem.'
        : 'Só lembrete no efeito.'}${ef.nota ? ` ${ef.nota}` : ''}</td>
    </tr>`).join('')}
  </tbody></table>`;

  return `
    <p class="notes"><b>Fonte:</b> ${def.fonte}</p>
    <p class="notes">Serve para: ${tipos}.</p>

    <h3>Como montar</h3>
    <ol>
      <li>Ligue a automação <b>Golpe Pessoal</b> no poder.</li>
      <li>Role o poder para o chat e clique em <b>Montar Golpe Pessoal</b>.</li>
      <li>Dê um nome ao golpe e marque os efeitos.</li>
      <li>Salvar cria <b>um único efeito de uso</b>, "Golpe Pessoal: nome do golpe", com o custo
          em PM já somado. Ele aparece desmarcado na janela de rolagem de qualquer arma —
          marque-o quando for desferir o golpe.</li>
    </ol>
    <p>O módulo não prende o golpe a uma arma. Pela regra, ele só vale com a arma escolhida
    (ou com qualquer uma, se tiver <i>Qualquer Arma</i>); cabe à mesa respeitar isso na hora
    de usar.</p>
    <p>Subiu de nível? Abra o construtor de novo e refaça o golpe. Para ter dois golpes
    diferentes, coloque o poder duas vezes na ficha e monte um em cada.</p>

    <h3>Custo</h3>
    <ul>
      <li>O custo é a soma dos efeitos, com mínimo de 1 PM.</li>
      <li><b>Reduções não se acumulam</b>: com mais de uma, só a maior é aplicada.</li>
      <li>Você não pode gastar, em golpes pessoais numa mesma rodada, mais PM do que seu limite
          de PM — isso o módulo não controla.</li>
    </ul>

    <h3>Efeitos com tratamento próprio</h3>
    <ul>
      <li><b>Conjurador</b>: arraste a magia para o construtor. Ao confirmar o uso do ataque, a
          janela da magia abre <b>antes</b> da rolagem — ela cobra os PM dela ali, com os
          aprimoramentos que você escolher, e só então o golpe sai cobrando o +1 PM.</li>
      <li><b>Carregado</b>: vira um segundo efeito de uso, sem custo. Marque-o na janela de
          rolagem só se tiver gastado a ação padrão para energizar o golpe (+2d8).</li>
      <li><b>Sequencial</b>: contador nos cartões (<b>+</b>, <b>−</b>, <i class="fa-solid fa-rotate-left"></i>), subindo
          1d6 → 1d8 → 1d10 → 1d12 → 3d6 → 4d6 → 4d8 → 4d10 → 4d12. O dado atual aparece no nome
          do efeito e no cartão.</li>
      <li><b>Sacrifício</b>: botão no cartão para descontar os 10 PV.</li>
    </ul>

    <h3>Efeitos do Golpe Pessoal</h3>
    ${tabela(GP_EFEITOS.filter((e) => e.grupo === 'basico' && !e.reducao))}
    <h3>Novos Efeitos de Golpe Pessoal</h3>
    ${tabela(GP_EFEITOS.filter((e) => e.grupo === 'novo' && !e.reducao))}
    <h3>Reduções de custo</h3>
    ${tabela(GP_EFEITOS.filter((e) => e.reducao))}`;
}

/** Automações sem item próprio: funcionam sozinhas, sem o seletor da ficha. */
function paginaOutrasAutomacoes() {
  return `
    <h2>Flanquear</h2>
    <p>Se você e um aliado estiverem em lados opostos do alvo e ambos ao alcance dele, o efeito
    <b>Flanqueando</b> (+2 no ataque) já vem marcado na janela de uso de armas corpo a corpo. Vale
    para inimigos também.</p>
    <p>Com seu token selecionado e um alvo marcado, passe o mouse em um deles ou segure Alt para ver
    a linha do flanco no mapa.</p>
    <p>O efeito entra na ficha na primeira vez que você abre essa janela. Tem um poder que melhora o
    flanco? Edite o efeito e coloque o bônus lá. Em token não vinculado, ele fica na ficha do ator
    original. Se apagar, ele volta ao +2 padrão na próxima janela.</p>`;
}

/** Conteúdo completo do diário (uma página por automação). */
/**
 * Ordem das categorias no diário. A página compartilhada das Combinações
 * abre o grupo do Lutador, porque é onde a mecânica delas é explicada.
 */
const CATEGORIAS = [
  { id: 'arcanista', rotulo: 'T20HaydGMTools.DiarioCatArcanista' },
  { id: 'barbaro', rotulo: 'T20HaydGMTools.DiarioCatBarbaro' },
  { id: 'bardo', rotulo: 'T20HaydGMTools.DiarioCatBardo' },
  { id: 'cacador', rotulo: 'T20HaydGMTools.DiarioCatCacador' },
  { id: 'guerreiro', rotulo: 'T20HaydGMTools.DiarioCatGuerreiro' },
  { id: 'inventor', rotulo: 'T20HaydGMTools.DiarioCatInventor' },
  { id: 'lutador', rotulo: 'T20HaydGMTools.DiarioCatLutador', abre: paginaCombinacoes },
  { id: 'paladino', rotulo: 'T20HaydGMTools.DiarioCatPaladino' },
  { id: 'combate', rotulo: 'T20HaydGMTools.DiarioCatCombate' },
  { id: 'concedidos', rotulo: 'T20HaydGMTools.DiarioCatConcedidos' },
  { id: 'magia', rotulo: 'T20HaydGMTools.DiarioCatMagia' },
  { id: 'consumivel', rotulo: 'T20HaydGMTools.DiarioCatConsumivel' },
  { id: 'outras', rotulo: 'T20HaydGMTools.DiarioCatOutras', conteudo: paginaOutrasAutomacoes }
];

/**
 * Conteúdo de uma categoria: todos os poderes dela numa página só, cada um
 * como uma seção. A barra lateral do Foundry lista páginas, não pastas —
 * uma página por poder deixava a navegação enorme.
 */
function paginaDaCategoria(categoria) {
  // Página fixa (Outras) abre o grupo; o que houver no catálogo vem depois
  const fixa = categoria.conteudo ? categoria.conteudo() : '';

  const poderes = Object.values(AUTOMACOES)
    .filter((def) => def.categoria === categoria.id)
    .sort((a, b) =>
      (a.ordemDiario ?? Number.MAX_SAFE_INTEGER) - (b.ordemDiario ?? Number.MAX_SAFE_INTEGER)
      || a.nome.localeCompare(b.nome, 'pt-BR'));

  // O Lutador abre com a mecânica compartilhada das Combinações
  const abertura = categoria.abre
    ? `<h2>${game.i18n.localize('T20HaydGMTools.DiarioCombinacoes')}</h2>${categoria.abre()}`
    : '';

  const secoes = poderes
    .map((def) => `<h2>${def.nome}</h2>${paginaDaAutomacao(def)}`)
    .join('\n');

  return `${fixa}\n${abertura}\n${secoes}`;
}

function paginasDoDiario() {
  const paginas = [{
    name: game.i18n.localize('T20HaydGMTools.DiarioIntro'),
    type: 'text',
    title: { show: true, level: 1 },
    text: { format: 1, content: paginaIntroducao() },
    flags: { [MODULE_ID]: { pagina: 'intro' } }
  }];

  for (const categoria of CATEGORIAS) {
    paginas.push({
      name: game.i18n.localize(categoria.rotulo),
      type: 'text',
      title: { show: true, level: 1 },
      text: { format: 1, content: paginaDaCategoria(categoria) },
      flags: { [MODULE_ID]: { pagina: `cat-${categoria.id}` } }
    });
  }

  // `sort` explícito para a ordem valer também ao ATUALIZAR um diário que já
  // existe no mundo, não só na criação.
  return paginas.map((pagina, i) => ({ ...pagina, sort: (i + 1) * 100 }));
}


/**
 * Cria (ou atualiza) o diário de instruções no mundo.
 * O conteúdo vem do catálogo, então novas automações aparecem sozinhas.
 */
async function garantirDiario({ avisar = false } = {}) {
  if (!game.user.isGM) return null;

  const nome = game.i18n.localize('T20HaydGMTools.DiarioNome');
  const id = game.settings.get(MODULE_ID, FLAG_DIARIO);
  let diario = id ? game.journal.get(id) : null;
  // Se o Mestre apagou o diário, recria; se renomeou, mantém o nome dele
  if (!diario) diario = game.journal.find((j) => j.getFlag(MODULE_ID, 'diario'));

  const paginas = paginasDoDiario();

  if (!diario) {
    diario = await JournalEntry.create({
      name: nome,
      pages: paginas,
      flags: { [MODULE_ID]: { diario: true } }
    });
    if (diario) await game.settings.set(MODULE_ID, FLAG_DIARIO, diario.id);
    if (avisar) ui.notifications.info(game.i18n.localize('T20HaydGMTools.DiarioCriado'));
    return diario;
  }

  // Atualiza as páginas do módulo, preservando páginas criadas pelo Mestre
  const paraCriar = [];
  const paraAtualizar = [];
  for (const pagina of paginas) {
    const chave = pagina.flags[MODULE_ID].pagina;
    const existente = diario.pages.find((p) => p.getFlag(MODULE_ID, 'pagina') === chave);
    if (existente) paraAtualizar.push({ _id: existente.id, ...pagina });
    else paraCriar.push(pagina);
  }
  // Páginas do módulo que não existem mais na estrutura atual (uma por poder,
  // do formato antigo) viram lixo na barra lateral. Só removemos as NOSSAS:
  // páginas criadas pelo Mestre não têm a flag e ficam intactas.
  const chavesAtuais = new Set(paginas.map((p) => p.flags[MODULE_ID].pagina));
  const paraApagar = diario.pages
    .filter((p) => {
      const chave = p.getFlag(MODULE_ID, 'pagina');
      return chave && !chavesAtuais.has(chave);
    })
    .map((p) => p.id);

  if (paraAtualizar.length) await diario.updateEmbeddedDocuments('JournalEntryPage', paraAtualizar);
  if (paraCriar.length) await diario.createEmbeddedDocuments('JournalEntryPage', paraCriar);
  if (paraApagar.length) await diario.deleteEmbeddedDocuments('JournalEntryPage', paraApagar);
  if (diario.id !== id) await game.settings.set(MODULE_ID, FLAG_DIARIO, diario.id);
  if (avisar) ui.notifications.info(game.i18n.localize('T20HaydGMTools.DiarioAtualizado'));
  return diario;
}

/** Abre o diário, criando-o se necessário. */
async function abrirDiario() {
  const diario = await garantirDiario();
  if (diario) diario.sheet.render(true);
  else ui.notifications.warn(game.i18n.localize('T20HaydGMTools.DiarioSoMestre'));
}

/* ─── Hooks ──────────────────────────────────────────────────────────────── */

/**
 * Botão "Automação" no cabeçalho da ficha de item.
 *
 * A ficha do sistema é ApplicationV1, e o v13 corta a cadeia de hooks de
 * cabeçalho em `baseApplication` — que para fichas de item é "ItemSheet".
 * Ou seja: `getApplicationHeaderButtons` NÃO dispara aqui; o hook correto é
 * `getItemSheetHeaderButtons`, que cobre ItemSheetT20 e RaceSheetT20.
 */
registrarHooksAutomacoes({
  venenos,
  danoContinuo,
  grimorio: { aoMudarMagia, antesDeMudarMagia, garantirPreparo, injetarNaFichaDoSistema },
  marcarMagiaNaoPreparada,
  injetarAvisoNaoPreparada,
  marcarMagiaNova,
  abrirDialogoAutomacao,
  injetarControlesAutomacao,
  zerarTodosContadores,
  indiceCombinacoes,
  sincronizarCombinacoes,
  atualizarBarrasCombinacao,
  indiceEstudo,
  sincronizarEstudo,
  atualizarBarrasEstudo,
  indiceMarca,
  sincronizarMarca,
  atualizarBarrasMarca,
  sincronizarMarcasVisuais,
  injetarPainelContadores,
  atualizarRotulos,
  atualizarBarrasAura,
  aura: auras,
  amizade,
  encerrarContadoresDeTurno,
  encerrarUsosNoTurno,
  encerrarUsosDoCombate,
  aoApagarEfeitoDeUso,
  anunciarContagensEncerradas,
  expirarAplicacoesCombinacao,
  reaplicarEfeitosCombinacao,
  anunciarRetrocessoCombinacoes,
  apagarMensagensRetrocesso,
  registrarMensagemRetroativa,
  corrigirRetroativasDoAtor,
  marcarAlvosDaRolagem,
  marcarContadoresDoCartao,
  corrigirCartaoDoContador,
  sugerirZerarContadores,
  definicaoDe,
  valorContador,
  golpeDoItem,
  sincronizarEfeito,
  efeitosDoItem,
  engenhocas,
  injetarBotaoResistencia
});

/** Registro do diário: id do documento criado no mundo + botão nas configurações. */
Hooks.once('init', () => {
  game.settings.register(MODULE_ID, 'automacoesEnabled', {
    name: 'T20HaydGMTools.SettingAutomacoesEnabledName',
    hint: 'T20HaydGMTools.SettingAutomacoesEnabledHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true
  });
  registrarConfiguracaoDica();

  game.settings.register(MODULE_ID, FLAG_DIARIO, {
    scope: 'world',
    config: false,
    type: String,
    default: ''
  });

  game.settings.registerMenu(MODULE_ID, 'abrirDiarioAutomacoes', {
    name: 'T20HaydGMTools.DiarioMenuNome',
    label: 'T20HaydGMTools.DiarioMenuBotao',
    hint: 'T20HaydGMTools.DiarioMenuDica',
    icon: 'fa-solid fa-book-open',
    restricted: true,
    type: atalhoDeMenu(abrirDiario)
  });
});

/** Cria/atualiza o diário de instruções no mundo (uma vez por sessão, pelo GM ativo). */
/**
 * v14, uma vez por mundo: tira da ficha dos atores os efeitos de uso que as
 * automações criavam ali até o v13 e os recria dentro dos próprios poderes.
 */
async function migrarEfeitosParaOsItens() {
  const versao = game.settings.get(MODULE_ID, 'versaoEfeitosAutomacoes');
  if (versao >= 2) return;
  const atores = [...(game.actors ?? [])];
  for (const cena of game.scenes ?? []) {
    for (const token of cena.tokens) if (!token.actorLink && token.actor) atores.push(token.actor);
  }
  for (const ator of atores) {
    const legados = efeitosLegadosNoAtor(ator);
    if (!legados.length) continue;
    await ator.deleteEmbeddedDocuments('ActiveEffect', legados.map((ef) => ef.id));
    if (!automacoesAtivas()) continue;
    for (const item of ator.items) {
      if (definicaoDe(item)) await sincronizarEfeito(item).catch(() => {});
    }
    if (poderesDeEstudo(ator).length) await sincronizarEstudo(ator).catch(() => {});
    if (poderesDeMarca(ator).length) await sincronizarMarca(ator).catch(() => {});
    if (amizade.poderes(ator).length) await amizade.sincronizar(ator).catch(() => {});
  }
  await game.settings.set(MODULE_ID, 'versaoEfeitosAutomacoes', 2);
}

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, 'versaoEfeitosAutomacoes', {
    scope: 'world', config: false, type: Number, default: 1
  });
});

Hooks.once('ready', () => {
  // Fecha a corrida entre mudar a mira e rolar, inclusive sem abrir diálogo.
  ligarSincronizacaoDaMira();
  ligarEspreitarSemJanela();
  // Conjurador: a magia do Golpe Pessoal precisa sair antes do ataque
  ligarConjurador();
  // Primeiro Sangue e Tiro de Abate mexem nos dados na hora de rolar o dano
  ligarPassosDeDano();
  venenos.ligar();
  engenhocas.ligarFluxo();
  if (automacoesAtivas()) amizade.agendar();
  for (const ator of game.actors ?? []) engenhocas.agendarSincronizacao(ator);

  const mod = game.modules.get(MODULE_ID);
  if (mod) {
    mod.api = {
      ...(mod.api ?? {}),
      // Os testes que um cartão pede, para rolar em tokens escolhidos: `[{ chave, rotulo, cd, rolar(tokens, evento) }]`.
      testesDoCartao,
      pedirResistencia,
      automacoes: {
        catalogo: AUTOMACOES,
        ajustar: ajustarContador,
        sincronizar: sincronizarEfeito,
        valor: valorContador,
        abrirDialogo: abrirDialogoAutomacao,
        diario: garantirDiario,
        abrirDiario,
        ativas: automacoesAtivas,
        engenhocas,
        escriba,
        grimorio,
        // Fichas de terceiros (a Ficha Hayd, por exemplo) montam o acesso ao
        // painel com o visual delas em vez de receber o <section> injetado.
        contadores: {
          abrir: abrirPainelContadores,
          temConteudo: temConteudoPainelContadores,
          zerarTudo: zerarTodosContadores
        },
        golpePessoal: {
          efeitos: GP_EFEITOS,
          abrirConstrutor: abrirConstrutorGolpe,
          ler: golpeDoItem,
          custo: custoDoGolpe,
          sincronizar: sincronizarGolpe
        }
      }
    };
  }

  if (ehV14() && game.user === game.users.activeGM) {
    migrarEfeitosParaOsItens().catch((err) =>
      console.error(`${MODULE_ID} | Falha ao mover os efeitos das automações para os poderes`, err));
  }

  if (automacoesAtivas() && souGmAtivo()) {
    sincronizarMarcasVisuais().catch((err) =>
      console.error(`${MODULE_ID} | Falha ao sincronizar as marcas da presa`, err));
  }

  if (automacoesAtivas() && game.user.isGM && game.user === game.users.activeGM) {
    garantirDiario().catch((err) =>
      console.error(`${MODULE_ID} | Falha ao preparar o diário de automações`, err)
    );
  }
});
