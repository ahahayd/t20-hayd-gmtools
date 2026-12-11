/**
 * t20-hayd-tesouros | regras-melhorias.mjs
 * Regras de combinação das melhorias de itens superiores (Tabela 8-5).
 *
 * - Nenhuma melhoria se repete no mesmo item (nem "Material especial").
 * - Melhorias com pré-requisito (Atroz ← Cruel, Pungente ← Certeira...)
 *   contam como duas: sem o pré-requisito no item, entram as DUAS e o custo é
 *   2; com ele já rolado antes, entra só a nova e o custo é 1.
 * - Pré-requisito rolado depois da melhoria que já o inclui é repetição.
 * - Não cabe no orçamento que sobrou → rolar de novo.
 *
 * Funções puras: nada aqui toca em documentos nem rola dados.
 */

/**
 * Pré-requisitos, pela chave (slug) da melhoria, conferidos no Tormenta20,
 * Heróis de Arton e Deuses de Arton. Mais de uma opção = qualquer uma serve
 * (Deslumbrante: banhada a ouro OU cravejada de gemas).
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

/**
 * Decide o que fazer com uma melhoria recém-rolada.
 *
 * @param {string[]} chaves     chaves já presentes no item
 * @param {string}   chave      chave da melhoria rolada
 * @param {number}   restantes  melhorias que ainda cabem no item
 * @returns {{ rolarDeNovo: true, motivo: string }
 *          | { rolarDeNovo: false, custo: number, preRequisito: string[]|null }}
 *   `preRequisito`: opções de chave que precisam entrar junto (uma delas;
 *   nenhuma está no item ainda).
 */
export function avaliarMelhoria(chaves, chave, restantes) {
  const presentes = new Set(chaves);
  if (presentes.has(chave)) return { rolarDeNovo: true, motivo: 'repetida' };

  // Pré-requisito de uma melhoria que já está no item: já veio incluso nela
  for (const [melhoria, requisitos] of Object.entries(PRE_REQUISITOS)) {
    if (presentes.has(melhoria) && requisitos.includes(chave)) {
      return { rolarDeNovo: true, motivo: 'inclusa' };
    }
  }

  const requisitos = PRE_REQUISITOS[chave];
  if (!requisitos) {
    return restantes >= 1
      ? { rolarDeNovo: false, custo: 1, preRequisito: null }
      : { rolarDeNovo: true, motivo: 'sem-espaco' };
  }

  if (requisitos.some((r) => presentes.has(r))) {
    return restantes >= 1
      ? { rolarDeNovo: false, custo: 1, preRequisito: null }
      : { rolarDeNovo: true, motivo: 'sem-espaco' };
  }
  return restantes >= 2
    ? { rolarDeNovo: false, custo: 2, preRequisito: requisitos }
    : { rolarDeNovo: true, motivo: 'sem-espaco' };
}
