/**
 * T20 Hayd GMTools | Otimizações do sistema Tormenta20
 *
 * A cada atualização de ator, item ou efeito, o Foundry refaz a ficha inteira
 * em TODOS os clientes conectados — não só em quem mexeu. Medido no sistema
 * 1.5.015, com um personagem de 100 itens: cerca de um quarto desse tempo é o
 * sistema interpretando fórmulas de rolagem só para somar números inteiros.
 *
 * Duas trocas, nenhuma muda resultado:
 *
 * 1. RÓTULOS DOS ITENS SOB DEMANDA. O sistema monta `item.labels` (acerto,
 *    dano, cabeçalho de magia…) de todos os itens a cada preparação, e para
 *    cada arma ou magia isso custa duas montagens completas dos dados de
 *    rolagem do ator mais duas simplificações de fórmula. Quase sempre ninguém
 *    lê: os rótulos só aparecem em ficha aberta e em cartão de chat. Aqui eles
 *    passam a ser calculados na primeira leitura, pelo MESMO método do sistema.
 *
 *    Vale só para a preparação em lote do ator. Clones e a janela de uso
 *    continuam calculando na hora: o sistema altera as rolagens do item logo
 *    depois de montar os rótulos, e adiar ali mudaria o que o cartão mostra.
 *
 * 2. PERÍCIAS POR SOMA DIRETA. Cada perícia vira uma fórmula ("@meionivel +
 *    @des + @treino + 2"), que o sistema interpreta como rolagem três vezes
 *    para chegar num número. Quando todas as parcelas são inteiros, a soma é
 *    feita direto. Havendo qualquer parcela que não seja (um dado, uma fração,
 *    uma referência desconhecida), a conta volta para o método do sistema.
 *
 *    Esta refaz um trecho do sistema, então só é ligada quando o código dele é
 *    exatamente o que foi conferido (ver ASSINATURAS_PERICIA). Numa versão do
 *    sistema que mude esse método, ela simplesmente não entra.
 */

import { adiarPropriedade, assinatura, somaInteira } from './scripts/desempenho.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const SETTING = 'desempenhoSistema';

/** `CreatureData#prepareSkill` das versões conferidas: 1.5.015 (v13) e 1.6.5 (v14). */
const ASSINATURAS_PERICIA = new Set(['1iz97h0']);

const TESTES_DE_ATAQUE = ['luta', 'pont'];

function ligado() {
  try { return game.settings.get(MODULE_ID, SETTING) !== false; }
  catch { return false; }
}

/* ─── Rótulos dos itens sob demanda ───────────────────────────────────────── */

function adiarRotulos() {
  const Ator = CONFIG.Actor?.documentClass?.prototype;
  const Item = CONFIG.Item?.documentClass?.prototype;
  if (typeof Ator?.prepareData !== 'function' || typeof Item?._prepareLabels !== 'function') return false;
  if (Item._t20gRotulosAdiados) return true;

  // Quantos atores estão no meio da preparação (um ator pode preparar outro).
  let emLote = 0;

  const prepararAtor = Ator.prepareData;
  Ator.prepareData = function (...args) {
    emLote++;
    try { return prepararAtor.apply(this, args); }
    finally { emLote--; }
  };

  // Atores cujo erro de rótulo já foi avisado nesta sessão.
  const avisados = new WeakSet();

  const montarRotulos = Item._prepareLabels;
  Item._prepareLabels = function (...args) {
    if (!emLote || !this.isOwned) return montarRotulos.apply(this, args);
    adiarPropriedade(this, 'labels', function () {
      // No sistema, um item cujo rótulo falha interrompe a preparação do ator
      // inteiro e deixa os itens seguintes pela metade (é o que acontecia com
      // ator sem atributos, como o mercador da Loja, ao ter uma arma). Aqui a
      // falha fica no próprio item, e quem lê o rótulo não é derrubado por ela.
      try { montarRotulos.call(this); }
      catch (err) {
        const dono = this.parent;
        if (dono && avisados.has(dono)) return;
        if (dono) avisados.add(dono);
        console.warn(`${MODULE_ID} | O sistema não conseguiu montar os rótulos de ${this.uuid}`, err);
      }
    });
  };

  Item._t20gRotulosAdiados = true;
  return true;
}

/* ─── Perícias por soma direta ────────────────────────────────────────────── */

/** O protótipo do sistema que define `prepareSkill` (a classe das criaturas). */
function donoDePrepareSkill() {
  let proto = CONFIG.Actor?.dataModels?.character?.prototype;
  while (proto && !Object.hasOwn(proto, 'prepareSkill')) proto = Object.getPrototypeOf(proto);
  return proto ?? null;
}

/** As mesmas parcelas que o sistema junta em `prepareSkill`, na mesma ordem. */
function parcelasDaPericia(sistema, id, pericia, dados) {
  const partes = ['@meionivel', `@${pericia.atributo}`];
  if (pericia.treinado) partes.push('@treino');
  if (pericia.bonus.length) partes.push(...pericia.bonus);
  if (pericia.pda && dados.pda) partes.push('@pda');
  if (pericia.size && dados.tamanho) partes.push('@tamanho');
  if (pericia.outros) partes.push(pericia.outros);
  if (pericia.condi) partes.push(pericia.condi);

  const gerais = foundry.utils.getProperty(sistema, 'modificadores.pericias') || {};
  const tem = (lista) => !!lista?.filter(Boolean).length;
  if (tem(gerais.geral)) partes.push('@pericia');
  if (Object.keys(CONFIG.T20.resistencias).includes(id) && tem(gerais.resistencia)) partes.push('@resistencia');
  else if (!TESTES_DE_ATAQUE.includes(id) && tem(gerais.semataque)) partes.push('@semataque');
  else if (TESTES_DE_ATAQUE.includes(id) && tem(gerais.ataque)) partes.push('@ataque');
  if (gerais.atr && tem(gerais.atr[pericia.atributo])) partes.push(...gerais.atr[pericia.atributo]);
  return partes;
}

function somarPericias() {
  const Criatura = donoDePrepareSkill();
  if (!Criatura) return false;
  if (Criatura._t20gPericiasSomadas) return true;

  const original = Criatura.prepareSkill;
  if (!ASSINATURAS_PERICIA.has(assinatura(original))) return false;

  Criatura.prepareSkill = function (id, opcoes) {
    const { skillData: pericia, rollData: dados, atributo } = opcoes ?? {};
    // Só o caminho da preparação em lote, que já traz a perícia e os dados.
    if (id === 'ofic' || !pericia || !dados || atributo !== undefined) {
      return original.call(this, id, opcoes);
    }

    let soma = null;
    try { soma = somaInteira(parcelasDaPericia(this, id, pericia, dados), dados); }
    catch { /* dado fora do esperado: o sistema decide o que fazer com ele */ }
    if (soma === null) return original.call(this, id, opcoes);

    pericia.label ||= CONFIG.T20.pericias[id]?.label || id;
    pericia.value = soma;
    return pericia;
  };

  Criatura._t20gPericiasSomadas = true;
  return true;
}

/* ─── Registro ────────────────────────────────────────────────────────────── */

/** Liga o que der. As duas trocas se protegem de entrar duas vezes. */
function instalar() {
  if (game.system?.id !== 'tormenta20' || !ligado()) return null;
  return { rotulos: adiarRotulos(), pericias: somarPericias() };
}

// O Foundry prepara os documentos do mundo entre o `init` e o `setup`. O
// `init` do sistema roda antes do nosso e já deixa as classes em CONFIG, então
// ligar aqui faz a primeira preparação — a de entrada no mundo — sair otimizada.
Hooks.once('init', () => {
  game.settings.register(MODULE_ID, SETTING, {
    name: 'T20HaydGMTools.SettingDesempenhoName',
    hint: 'T20HaydGMTools.SettingDesempenhoHint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: true,
    requiresReload: true
  });
  instalar();
});

// Rede de segurança: se as classes ainda não existiam no `init`, entram agora.
Hooks.once('setup', () => {
  const estado = instalar();
  if (estado && (!estado.rotulos || !estado.pericias)) {
    console.info(`${MODULE_ID} | Otimizações do sistema: rótulos ${estado.rotulos ? 'ligados' : 'fora'}, `
      + `perícias ${estado.pericias ? 'ligadas' : 'fora'} (versão do sistema não conferida).`);
  }
});
