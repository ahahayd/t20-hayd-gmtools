/**
 * Regras da culinária: juntar pratos, aplicar melhorias, calcular CD e custo e
 * transformar os efeitos em mudanças de efeito ativo. Lógica pura.
 */

import { COMBINACOES, MELHORIAS } from './dados.mjs';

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
    if (['dano', 'ataque', 'pericia', 'resistencia', 'defesa'].includes(e.tipo)) novo.valor = e.valor + numerico;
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

const formulaDoDado = (e) => `${e.dado}${e.extra ? `+${e.extra}` : ''}`;

/** Mudanças de efeito ativo para os efeitos que o sistema entende. */
export function mudancasDoEfeito(efeitos) {
  const mudancas = [];
  const add = (key, valor) => mudancas.push({ key, mode: 2, value: String(valor), priority: 20 });
  for (const e of efeitos) {
    // atributos.X.bonus soma no atributo sem entrar na conta de PV/PM.
    if (e.tipo === 'atributo') { if (e.chave) add(`system.atributos.${e.chave}.bonus`, e.valor); continue; }
    if (e.tipo === 'dado') { for (const a of e.alvos ?? []) add(`system.modificadores.pericias.atr.${a}`, formulaDoDado(e)); continue; }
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
    case 'dado': return `+${e.dado}${e.extra ? `+${e.extra}` : ''} ${e.texto}`;
    default: return e.habilidade ? `${e.texto ?? ''} Habilidade: ${e.habilidade}.` : (e.texto ?? '');
  }
}
