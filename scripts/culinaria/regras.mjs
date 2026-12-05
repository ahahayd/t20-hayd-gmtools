/**
 * Regras da culinária: juntar pratos, aplicar melhorias, calcular CD e custo e
 * transformar os efeitos em mudanças de efeito ativo. Lógica pura.
 */

import { COMBINACOES, INGREDIENTES, MELHORIAS } from './dados.mjs';

const PASSOS_DADO = ['1d4', '1d6', '1d8', '1d10', '1d12'];

/** Sobe um dado em passos (1d4 → 1d6...), parando no d12. */
export function subirDado(dado, passos) {
  const i = PASSOS_DADO.indexOf(dado);
  if (i < 0) return dado;
  return PASSOS_DADO[Math.min(PASSOS_DADO.length - 1, i + Math.max(0, passos))];
}

/** Chave que diz se dois efeitos são "o mesmo bônus" (bônus iguais não se acumulam). */
function chaveDoEfeito(e) {
  switch (e.tipo) {
    case 'dano': case 'ataque': return `${e.tipo}:${e.alvo}`;
    case 'periciasAtr': return `periciasAtr:${e.chave}`;
    case 'pericia': return `pericia:${e.chave}`;
    case 'atributo': return `atributo:${e.chave ?? ''}`;
    case 'dado': return `dado:${e.texto}`;
    case 'texto': return `texto:${e.texto}`;
    default: return e.tipo;
  }
}

/** Junta os efeitos de dois pratos. Bônus iguais não se acumulam: fica o maior. */
export function juntarEfeitos(...listas) {
  const porChave = new Map();
  for (const efeito of listas.flat()) {
    const chave = chaveDoEfeito(efeito);
    const atual = porChave.get(chave);
    if (!atual || (Number(efeito.valor) || 0) > (Number(atual.valor) || 0)) porChave.set(chave, { ...efeito });
  }
  return [...porChave.values()];
}

/**
 * Aplica as melhorias escolhidas. `poderesDistincao` conta os poderes da
 * distinção Mestre Cozinheiro; `patamar` é o de quem come (cobertura de gorad).
 */
export function aplicarMelhorias(efeitos, ids = [], { poderesDistincao = 1, patamar = 1 } = {}) {
  const escolhidas = MELHORIAS.filter((m) => ids.includes(m.id));
  const numerico = escolhidas.reduce((s, m) => s + (m.numerico ?? 0), 0);
  const fator = escolhidas.reduce((f, m) => f * (m.temporarios ?? 1), 1);
  const resultado = efeitos.map((e) => {
    const novo = { ...e };
    // O +N numérico vale para TODOS os bônus fixos do prato (e dos pratos
    // juntados), inclusive o atributo do Banquete dos heróis. Deslocamento
    // fica de fora: é em metros, e o do Ensopado é uma penalidade.
    if (['dano', 'ataque', 'pericia', 'resistencia', 'defesa', 'atributo'].includes(e.tipo)) novo.valor = e.valor + numerico;
    // Deslocamento: +1,5m (um quadrado) por +1; a penalidade do Ensopado não cresce.
    if (e.tipo === 'deslocamento' && e.valor > 0) novo.valor = e.valor + 1.5 * numerico;
    // Texto: só os números marcados ({n:}, {d:}, {m:}) crescem; ver preencherMarcas.
    if (e.tipo === 'texto' && numerico && temMarcaNumerica(e.texto)) novo.extra = (e.extra ?? 0) + numerico;
    // Em dado, o +1 numérico não soma ao rolado: vira mais um dado (ver dadosComExtra).
    if (e.tipo === 'dado' && numerico) novo.extra = (e.extra ?? 0) + numerico;
    if (e.tipo === 'pvTemp' || e.tipo === 'pmTemp') {
      // O Tempero multiplica; o +1 numérico de Mestre Cuca e do Núcleo soma.
      const comTempero = escolhidas.some((m) => m.temporarios) ? Math.floor(e.valor * fator) : e.valor;
      novo.valor = comTempero + escolhidas.filter((m) => m.numerico && !m.temporarios).reduce((s, m) => s + m.numerico, 0);
    }
    return novo;
  });
  const extras = [];
  const n = Math.max(1, Number(poderesDistincao) || 1);
  for (const m of escolhidas) {
    if (m.pmPorPatamar) extras.push({ tipo: 'pmTemp', valor: m.pmPorPatamar * Math.max(1, patamar), origem: m.id });
    if (m.pvPorPoder) extras.push({ tipo: 'pvTemp', valor: m.pvPorPoder * n, origem: m.id });
    if (m.pmPorPoderExtra) extras.push({ tipo: 'pmTemp', valor: 1 + (n - 1) * m.pmPorPoderExtra, origem: m.id });
    if (m.dadoDistincao) extras.push({ tipo: 'dado', dado: subirDado('1d4', n - 1), texto: m.dadoDistincao, origem: m.id });
  }
  return [...resultado, ...somarTemporarios(extras)];
}

/** PV e PM temporários de fontes diferentes do mesmo prato se somam numa linha. */
function somarTemporarios(lista) {
  const fora = lista.filter((e) => e.tipo !== 'pvTemp' && e.tipo !== 'pmTemp');
  const soma = (tipo) => lista.filter((e) => e.tipo === tipo).reduce((s, e) => s + e.valor, 0);
  const pv = soma('pvTemp');
  const pm = soma('pmTemp');
  return [...fora, ...(pv ? [{ tipo: 'pvTemp', valor: pv, extra: true }] : []), ...(pm ? [{ tipo: 'pmTemp', valor: pm, extra: true }] : [])];
}

/** PV/PM temporários totais (o prato e as melhorias) num número só por tipo. */
export function consolidarTemporarios(efeitos) {
  const outros = efeitos.filter((e) => e.tipo !== 'pvTemp' && e.tipo !== 'pmTemp');
  const pv = efeitos.filter((e) => e.tipo === 'pvTemp').reduce((s, e) => s + e.valor, 0);
  const pm = efeitos.filter((e) => e.tipo === 'pmTemp').reduce((s, e) => s + e.valor, 0);
  return [...outros, ...(pv ? [{ tipo: 'pvTemp', valor: pv }] : []), ...(pm ? [{ tipo: 'pmTemp', valor: pm }] : [])];
}

/** Quantos pratos cabem num preparo: um, mais um por poder de juntar pratos. */
export function pratosPermitidos(combinacoes = []) {
  return 1 + COMBINACOES.filter((c) => combinacoes.includes(c.id)).length;
}

/**
 * Poderes gastos para juntar `quantos` pratos: um por prato além do primeiro,
 * preferindo os que não aumentam a CD (o Ás da Cozinha, +5, fica por último).
 */
export function poderesUsados(combinacoes = [], quantos = 1) {
  return COMBINACOES.filter((c) => combinacoes.includes(c.id))
    .sort((a, b) => (a.cdExtra ?? 0) - (b.cdExtra ?? 0))
    .slice(0, Math.max(0, quantos - 1));
}

/**
 * Valores do prato na regra em uso. Com a Culinária Avançada, os pratos da
 * Tabela 4-8 usam a receita dela; o resto (e todos, na regra básica) usa a
 * regra do Livro Básico: CD 15 e matéria-prima a 1/3 do preço (p. 162 e a
 * regra geral de fabricação). Pratos do Mestre ficam como foram cadastrados.
 */
export function valoresDoPrato(prato, avancada = false) {
  if (prato.fonte === 'custom') return prato;
  if (avancada && prato.ingredientes?.length) return prato;
  const preco = prato.precoBasico ?? prato.preco ?? 0;
  return { ...prato, cd: prato.cdBasica ?? 15, custo: Math.round((preco / 3) * 10) / 10, preco, ingredientes: [] };
}

/** Pratos que existem na regra em uso, já com os valores dela. */
export function pratosDisponiveis(pratos, avancada = false) {
  return pratos.filter((p) => avancada || !p.avancada).map((p) => valoresDoPrato(p, avancada));
}

/**
 * CD e custo do preparo: a CD do prato mais difícil (+5 se o Ás da Cozinha
 * entrou na junção) e o custo de todos os pratos. `combinacao` (um id só) é
 * o formato antigo, aceito ainda.
 */
export function cdECusto({ pratos, combinacoes = [], combinacao = '', melhorias = [] }) {
  const escolhidas = MELHORIAS.filter((m) => melhorias.includes(m.id));
  const poderes = poderesUsados(combinacao ? [combinacao] : combinacoes, pratos.length);
  const extraCombinacao = Math.max(0, ...poderes.map((c) => c.cdExtra ?? 0));
  const cdBase = Math.max(...pratos.map((p) => p.cd));
  const cd = cdBase + extraCombinacao + escolhidas.reduce((s, m) => s + (m.cd ?? 0), 0);
  const custo = pratos.reduce((s, p) => s + p.custo, 0) + escolhidas.reduce((s, m) => s + (m.custo ?? 0), 0);
  return { cd, custo };
}

/* ─── Ingredientes (Culinária Avançada) ──────────────────────────────────── */

/**
 * O que um preparo gasta: os ingredientes de cada prato da Tabela 4-8
 * (somados: juntar pratos gasta os de todos, HdA p. 309) e das melhorias que
 * pedem ingrediente (o Tempero especial é uma porção de Especiarias). Prato
 * sem receita (fora da tabela ou criado na mesa) e melhoria sem ingrediente
 * (cobertura de gorad) entram em `dinheiro`, em T$.
 */
export function gastoDoPreparo({ pratos = [], melhorias = [] }) {
  const ingredientes = {};
  let dinheiro = 0;
  const somar = (lista) => { for (const nome of lista) ingredientes[nome] = (ingredientes[nome] ?? 0) + 1; };
  for (const p of pratos) {
    if (p.ingredientes?.length) somar(p.ingredientes);
    else dinheiro += Number(p.custo) || 0;
  }
  for (const m of MELHORIAS.filter((x) => melhorias.includes(x.id))) {
    if (m.ingredientes?.length) somar(m.ingredientes);
    else dinheiro += m.custo ?? 0;
  }
  return { ingredientes, dinheiro: Math.round(dinheiro * 10) / 10 };
}

/** Nome comparável: sem acento, sem caixa e sem espaço sobrando. */
export const chaveDoIngrediente = (nome = '') => String(nome).normalize('NFD').replace(/[̀-ͯ]/g, '')
  .trim().toLowerCase().replace(/\s+/g, ' ');

/** Nome oficial (da Tabela 4-7) de um item, ou null se não for ingrediente. */
const PELA_CHAVE = new Map(Object.keys(INGREDIENTES).map((nome) => [chaveDoIngrediente(nome), nome]));
export const ingredienteDoNome = (nome) => PELA_CHAVE.get(chaveDoIngrediente(nome)) ?? null;

/**
 * Quanto falta de cada ingrediente. `estoque` é { nome: quantidade } do
 * inventário (nome com ou sem acento, em qualquer caixa).
 */
export function ingredientesQueFaltam(necessarios = {}, estoque = {}) {
  const tem = {};
  for (const [nome, qtd] of Object.entries(estoque)) {
    const chave = chaveDoIngrediente(nome);
    tem[chave] = (tem[chave] ?? 0) + (Number(qtd) || 0);
  }
  const faltam = {};
  for (const [nome, qtd] of Object.entries(necessarios)) {
    const falta = qtd - (tem[chaveDoIngrediente(nome)] ?? 0);
    if (falta > 0) faltam[nome] = falta;
  }
  return faltam;
}

/** Preço em T$ de uma lista { nome: quantidade } na Feira (Tabela 4-7). */
export function precoNaFeira(lista = {}) {
  return Object.entries(lista).reduce((s, [nome, qtd]) => s + (INGREDIENTES[nome] ?? 0) * qtd, 0);
}

/**
 * Como tirar `quantos` unidades das pilhas do inventário ([{ id, qtd }]),
 * esvaziando primeiro as menores. Devolve as pilhas a atualizar e a apagar,
 * ou null se não houver o bastante.
 */
export function baixaNasPilhas(pilhas = [], quantos = 0) {
  const total = pilhas.reduce((s, p) => s + (Number(p.qtd) || 0), 0);
  if (total < quantos) return null;
  const atualizar = [];
  const apagar = [];
  let resta = quantos;
  for (const p of [...pilhas].sort((a, b) => (Number(a.qtd) || 0) - (Number(b.qtd) || 0))) {
    if (resta <= 0) break;
    const qtd = Number(p.qtd) || 0;
    if (qtd <= resta) { apagar.push(p.id); resta -= qtd; }
    else { atualizar.push({ id: p.id, qtd: qtd - resta }); resta = 0; }
  }
  return { atualizar, apagar };
}

/**
 * Moedas depois de pagar `tibares` (T$ = 10 TC; 1 TO = 10 T$), no mínimo de
 * peças, como a loja faz. Null se não der para pagar.
 */
export function moedasDepoisDePagar(dinheiro = {}, tibares = 0) {
  const caixa = Math.round((Number(dinheiro.to) || 0) * 100 + (Number(dinheiro.tp) || 0) * 10 + (Number(dinheiro.tc) || 0));
  const preco = Math.round((Number(tibares) || 0) * 10);
  if (preco > caixa) return null;
  if (preco <= 0) return { to: Number(dinheiro.to) || 0, tp: Number(dinheiro.tp) || 0, tc: Number(dinheiro.tc) || 0 };
  const total = caixa - preco;
  return { to: Math.floor(total / 100), tp: Math.floor((total % 100) / 10), tc: total % 10 };
}

/** Duração em dias (1, mais as melhorias que estendem). */
export function diasDeDuracao(melhorias = []) {
  return 1 + MELHORIAS.filter((m) => melhorias.includes(m.id)).reduce((s, m) => s + (m.diasExtras ?? 0), 0);
}

/**
 * Efeitos que pedem uma escolha de quem come: atributo sem `chave` (Banquete
 * dos heróis) e texto com `escolha: 'habilidade'` (Bolo do Panteão).
 */
export function escolhasPendentes(efeitos = []) {
  return efeitos.flatMap((e, indice) => {
    if (e.tipo === 'atributo' && !e.chave) return [{ indice, tipo: 'atributo' }];
    if (e.tipo === 'texto' && e.escolha === 'habilidade' && !e.habilidade) return [{ indice, tipo: 'habilidade' }];
    return [];
  });
}

/** Grava as escolhas (índice do efeito → valor escolhido) numa cópia dos efeitos. */
export function aplicarEscolhas(efeitos = [], escolhas = {}) {
  return efeitos.map((e, i) => {
    const valor = escolhas[i];
    if (!valor) return e;
    if (e.tipo === 'atributo') return { ...e, chave: valor };
    if (e.tipo === 'texto' && e.escolha === 'habilidade') return { ...e, habilidade: valor };
    return e;
  });
}

/**
 * Dado do benefício com o +N numérico das melhorias: cada +1 é mais um dado
 * do mesmo tipo (1d6 → 2d6), não +1 no resultado.
 */
export function dadosComExtra(e) {
  const m = /^(\d+)d(\d+)$/.exec(String(e.dado ?? '').trim());
  if (!m || !e.extra) return e.dado;
  return `${Number(m[1]) + e.extra}d${m[2]}`;
}

/**
 * Números marcados nos textos dos pratos, que crescem com o +N numérico das
 * melhorias: {n:5} bônus fixo (+1 por +1), {d:1d6} dado (+1 dado por +1) e
 * {m:3} metros (+1,5m por +1). O que não está marcado (custo e redução de
 * PM, por exemplo) fica igual.
 */
const RE_MARCA = /\{([ndm]):([^}]+)\}/g;
export const temMarcaNumerica = (texto = '') => /\{[ndm]:[^}]+\}/.test(texto);
export function preencherMarcas(texto = '', extra = 0) {
  return String(texto).replace(RE_MARCA, (_, tipo, valor) => {
    if (tipo === 'd') return dadosComExtra({ dado: valor, extra });
    if (tipo === 'm') return `${String(Number(valor) + 1.5 * extra).replace('.', ',')}m`;
    return /^\d+$/.test(valor) ? String(Number(valor) + extra) : valor;
  });
}

/** Benefício de dado para um teste só ("em um teste..."): o dado a mais vira mais um uso. */
const RE_UM_TESTE = /^em um teste\b/;

/** Mudanças de efeito ativo para os efeitos que o sistema entende. */
export function mudancasDoEfeito(efeitos) {
  const mudancas = [];
  const add = (key, valor) => mudancas.push({ key, mode: 2, value: String(valor), priority: 20 });
  for (const e of efeitos) {
    // atributos.X.bonus soma no atributo sem entrar na conta de PV/PM.
    if (e.tipo === 'atributo') { if (e.chave) add(`system.atributos.${e.chave}.bonus`, e.valor); continue; }
    if (e.tipo === 'dado') { for (const a of e.alvos ?? []) add(`system.modificadores.pericias.atr.${a}`, dadosComExtra(e)); continue; }
    if (e.tipo === 'dano') add(`system.modificadores.dano.${e.alvo}`, e.valor);
    else if (e.tipo === 'pericias') add('system.modificadores.pericias.geral', e.valor);
    else if (e.tipo === 'periciasAtr') add(`system.modificadores.pericias.atr.${e.chave}`, e.valor);
    else if (e.tipo === 'pericia') add(`system.pericias.${e.chave}.bonus`, e.valor);
    else if (e.tipo === 'ataque') add(`system.pericias.${e.alvo === 'ad' ? 'pont' : 'luta'}.bonus`, e.valor);
    else if (e.tipo === 'resistencia') add('system.modificadores.pericias.resistencia', e.valor);
    else if (e.tipo === 'defesa') add('system.attributes.defesa.bonus', e.valor);
    else if (e.tipo === 'deslocamento') add('system.attributes.movement.walk.bonus', e.valor);
  }
  return mudancas;
}

const NOMES_PERICIA = { perc: 'Percepção', vont: 'Vontade', dipl: 'Diplomacia', fort: 'Fortitude', inic: 'Iniciativa', mist: 'Misticismo' };
const NOMES_ATRIBUTO = { for: 'Força', des: 'Destreza', con: 'Constituição', int: 'Inteligência', sab: 'Sabedoria', car: 'Carisma' };
const NOMES_ALVO = { cac: 'corpo a corpo', ad: 'à distância', mag: 'de magias' };
const sinal = (n) => (n >= 0 ? `+${n}` : `${n}`).replace('.', ',');

/** Texto curto de cada efeito, para o painel e o chat. */
export function textoDoEfeito(e, nomesPericia = NOMES_PERICIA, nomesAtributo = NOMES_ATRIBUTO) {
  switch (e.tipo) {
    case 'atributo': return e.chave
      ? `${sinal(e.valor)} em ${nomesAtributo[e.chave] ?? e.chave} (sem PV ou PM a mais)`
      : `${sinal(e.valor)} em um atributo à escolha, sem PV, PM ou perícias a mais (escolhido ao comer)`;
    case 'dano': return `${sinal(e.valor)} em rolagens de dano${NOMES_ALVO[e.alvo] ? ` ${NOMES_ALVO[e.alvo]}` : ''}`;
    case 'pericias': return `${sinal(e.valor)} em todos os testes de perícia`;
    case 'periciasAtr': return `${sinal(e.valor)} em testes de perícias de ${nomesAtributo[e.chave] ?? e.chave}`;
    case 'ataque': return `${sinal(e.valor)} em ataques ${NOMES_ALVO[e.alvo]}`;
    case 'pericia': return `${sinal(e.valor)} em ${nomesPericia[e.chave] ?? e.chave}`;
    case 'resistencia': return `${sinal(e.valor)} em testes de resistência`;
    case 'defesa': return `${sinal(e.valor)} na Defesa`;
    case 'pvTemp': return `+${e.valor} PV temporários`;
    case 'pmTemp': return `+${e.valor} PM temporários`;
    case 'deslocamento': return `${sinal(e.valor)}m no deslocamento`;
    case 'dado':
      // 2d6 num teste só = o jogador soma +1d6 em dois testes no dia.
      if (e.extra && RE_UM_TESTE.test(e.texto ?? '')) return `+${e.dado} ${e.texto.replace(RE_UM_TESTE, `em ${1 + e.extra} testes`)}`;
      return `+${dadosComExtra(e)} ${e.texto}`;
    default: {
      const corpo = preencherMarcas(e.texto ?? '', e.extra ?? 0);
      return e.habilidade ? `${corpo} Habilidade: ${e.habilidade}.` : corpo;
    }
  }
}
