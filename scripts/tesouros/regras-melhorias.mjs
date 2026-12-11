/**
 * t20-hayd-tesouros | regras-melhorias.mjs
 * Regras de combinação das melhorias (itens superiores, Tabela 8-5) e dos
 * encantos (itens mágicos), conferidas no Tormenta20, Heróis de Arton e
 * Deuses de Arton.
 *
 * - Nada se repete no mesmo item (nem "Material especial").
 * - Pré-requisito: sem ele no item, a melhoria/encanto entra JUNTO com ele e
 *   ocupa uma vaga a mais; com ele já rolado antes, ocupa só a própria.
 *   Pré-requisito rolado depois de quem já o inclui é repetição.
 * - Exclusões: uma arma não pode ser maciça e precisa, um item não pode ser
 *   reforçado e delicado, um esotérico khalmyrita não pode ser nímbico...
 * - "Pré-requisito: outro encanto" (Implacável, Majestoso, Pulverizante): o
 *   item precisa ter mais algum encanto; sem nenhum ainda, só entra se
 *   sobrar vaga para outro.
 * - Encantos que contam como dois por si só (Animado, Densa...) ocupam duas.
 * - Não cabe no que sobrou → rolar de novo.
 *
 * Funções puras: nada aqui toca em documentos nem rola dados.
 */

/**
 * Pré-requisitos das melhorias, pela chave (slug). Mais de uma opção =
 * qualquer uma serve (Deslumbrante: banhada a ouro OU cravejada de gemas).
 */
export const PRE_REQUISITOS = {
  // Tormenta20
  atroz: ['cruel'],
  pungente: ['certeira'],
  'sob-medida': ['ajustada'],
  // Heróis de Arton
  farpada: ['cruel'],
  balistico: ['reforcada'],
  deslumbrante: ['banhada-a-ouro', 'cravejada-de-gemas'],
  potencializador: ['canalizador'],
  // Deuses de Arton (fora da Tabela 8-5; vale para tabelas homebrew)
  devotado: ['inscrito']
};

/** Melhorias que não podem estar no mesmo item. */
export const EXCLUSOES_MELHORIAS = [
  ['macica', 'precisa'],          // Tormenta20
  ['reforcada', 'delicada'],      // Tormenta20
  ['brasonado', 'discreta'],      // Heróis de Arton (armas/armaduras)
  ['brasonado', 'discreto']       // Heróis de Arton (esotéricos)
];

/** Pré-requisitos dos encantos, pela chave (slug). */
export const PRE_REQUISITOS_ENCANTOS = {
  // Armas
  cronal: ['formidavel'],
  energetica: ['formidavel'],
  magnifica: ['formidavel'],
  manafaga: ['formidavel'],
  lancinante: ['dilacerante'],
  sepulcral: ['tumular'],
  reflexiva: ['cristalina'],
  // Armaduras e escudos
  anulador: ['abascanto'],
  estigio: ['abencoado'],
  guardiao: ['defensor']
};

/** Encantos com "Pré-requisito: outro encanto" (esotéricos, Heróis de Arton). */
export const PEDEM_OUTRO_ENCANTO = ['implacavel', 'majestoso', 'pulverizante'];

/** Encantos que não podem estar no mesmo item. */
export const EXCLUSOES_ENCANTOS = [
  ['khalmyrita', 'nimbico'],
  ['pulverizante', 'contido']
];

const REGRAS_MELHORIAS = { preRequisitos: PRE_REQUISITOS, exclusoes: EXCLUSOES_MELHORIAS, pedemOutro: [] };
const REGRAS_ENCANTOS = {
  preRequisitos: PRE_REQUISITOS_ENCANTOS, exclusoes: EXCLUSOES_ENCANTOS, pedemOutro: PEDEM_OUTRO_ENCANTO
};

/**
 * Decide o que fazer com uma melhoria/encanto recém-rolado.
 *
 * @param {string[]} chaves     chaves já presentes no item
 * @param {string}   chave      chave do que foi rolado
 * @param {number}   restantes  vagas que ainda sobram no item
 * @param {object}   regras     preRequisitos, exclusoes, pedemOutro
 * @param {boolean}  contaDuas  marcado na tabela como "conta como dois"
 * @returns {{ rolarDeNovo: true, motivo: string }
 *          | { rolarDeNovo: false, custo: number, preRequisito: string[]|null }}
 *   `preRequisito`: opções de chave que precisam entrar junto (uma delas;
 *   nenhuma está no item ainda). `custo` já inclui a vaga dele.
 */
function avaliar(chaves, chave, restantes, regras, contaDuas) {
  const presentes = new Set(chaves);
  const rolarDeNovo = (motivo) => ({ rolarDeNovo: true, motivo });

  if (presentes.has(chave)) return rolarDeNovo('repetida');

  // Pré-requisito de algo que já está no item: veio incluso nele
  for (const [dono, requisitos] of Object.entries(regras.preRequisitos)) {
    if (presentes.has(dono) && requisitos.includes(chave)) return rolarDeNovo('inclusa');
  }

  const excluidas = (k) => regras.exclusoes
    .filter((par) => par.includes(k))
    .map((par) => (par[0] === k ? par[1] : par[0]));
  if (excluidas(chave).some((k) => presentes.has(k))) return rolarDeNovo('exclusiva');

  const requisitos = regras.preRequisitos[chave];
  const pedeOutro = regras.pedemOutro.includes(chave);
  // "Conta como dois" na tabela é, quase sempre, o pré-requisito embutido;
  // só ocupa duas vagas por si mesmo quem não tem pré-requisito nenhum.
  const proprio = contaDuas && !requisitos && !pedeOutro ? 2 : 1;

  let preRequisito = null;
  let custo = proprio;
  if (requisitos && !requisitos.some((r) => presentes.has(r))) {
    // O pré-requisito que entraria junto não pode bater numa exclusão
    const possiveis = requisitos.filter((r) => !excluidas(r).some((k) => presentes.has(k)));
    if (!possiveis.length) return rolarDeNovo('exclusiva');
    preRequisito = possiveis;
    custo += 1;
  }

  // Sem nenhum outro encanto ainda, precisa sobrar vaga para um
  const reserva = pedeOutro && presentes.size === 0 ? 1 : 0;
  if (restantes < custo + reserva) return rolarDeNovo('sem-espaco');
  return { rolarDeNovo: false, custo, preRequisito };
}

/** Melhoria de item superior. */
export function avaliarMelhoria(chaves, chave, restantes) {
  return avaliar(chaves, chave, restantes, REGRAS_MELHORIAS, false);
}

/** Encanto de item mágico (`contaDuas` = marcado assim na tabela). */
export function avaliarEncanto(chaves, chave, restantes, contaDuas = false) {
  return avaliar(chaves, chave, restantes, REGRAS_ENCANTOS, contaDuas);
}
