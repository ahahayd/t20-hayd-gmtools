/**
 * Recursos naturais de criaturas (Ameaças de Arton, p. 401). Lógica pura.
 *
 * Extrair exige uma hora e um teste de Sobrevivência ou de um Ofício ligado
 * ao recurso, CD 15 + ND. Na falha, o recurso estraga. A quantidade vem do
 * tamanho; o valor e a qualidade, do patamar da criatura.
 */

export const TIPOS_RECURSO = ['carapaca', 'couro', 'fonte', 'ingrediente', 'mantimento', 'osso', 'sucata'];

/** Tabela 3-5: faixas do d6 por tipo de criatura (chaves do sistema). */
export const TABELA_RECURSOS = {
  ani: { carapaca: [1, 1], couro: [2, 3], mantimento: [4, 5], osso: [6, 6] },
  con: { carapaca: [1, 2], fonte: [3, 3], sucata: [4, 6] },
  esp: { fonte: [1, 3], ingrediente: [4, 6] },
  hum: { carapaca: [1, 1], couro: [2, 2], fonte: [3, 3], mantimento: [4, 4], osso: [5, 6] },
  mon: { carapaca: [1, 1], couro: [2, 2], fonte: [3, 3], ingrediente: [4, 4], mantimento: [5, 5], osso: [6, 6] },
  mor: { carapaca: [1, 1], fonte: [2, 3], osso: [4, 6] }
};

/** Tabela 3-6: valor por unidade como matéria-prima, por patamar. */
export const VALOR_POR_PATAMAR = { 1: 20, 2: 100, 3: 500, 4: 2500 };
export const QUALIDADE_POR_PATAMAR = { 1: 'normal', 2: 'superior', 3: 'magico', 4: 'magico' };

/** Unidades pelo tamanho: Minúsculo nada, Pequeno e Médio 1, Grande e Enorme 2, Colossal 5. */
export function unidadesPorTamanho(tamanho) {
  return { min: 0, peq: 1, med: 1, gra: 2, eno: 2, col: 5 }[tamanho] ?? 1;
}

/** ND numérico (aceita "1/2", "1/4", "S", "S+"). */
export function ndNumerico(nd) {
  const texto = String(nd ?? '').trim();
  if (/^s\+?$/i.test(texto)) return 20;
  const fracao = texto.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fracao) return Number(fracao[1]) / Number(fracao[2]);
  const n = Number(texto.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/** Patamar da ameaça pelo ND: iniciante até 4, veterano até 10, campeão até 16, lenda acima. */
export function patamarDoNd(nd) {
  const n = ndNumerico(nd);
  if (n > 16) return 4;
  if (n > 10) return 3;
  if (n > 4) return 2;
  return 1;
}

/** CD da extração: 15 + ND (frações contam como 0). */
export function cdDeExtracao(nd) {
  return 15 + Math.floor(ndNumerico(nd));
}

/** Tipo de recurso sorteado no d6 para o tipo de criatura. */
export function recursoDoD6(tipoCriatura, d6) {
  const linha = TABELA_RECURSOS[tipoCriatura] ?? TABELA_RECURSOS.mon;
  return Object.entries(linha).find(([, [de, ate]]) => d6 >= de && d6 <= ate)?.[0] ?? null;
}

/** Tipos possíveis para a criatura (para o Mestre escolher em vez de sortear). */
export function recursosPossiveis(tipoCriatura) {
  return Object.keys(TABELA_RECURSOS[tipoCriatura] ?? TABELA_RECURSOS.mon);
}

/**
 * Quantidade no começo do nome do recurso: "2d4 postas de kraken" → fórmula
 * "2d4" e nome "postas de kraken"; "3 dentes" → "3". Sem número, fórmula null.
 */
export function quantidadeDoNome(nome) {
  const m = String(nome ?? '').match(/^(\d+d\d+(?:\s*[+-]\s*\d+)?|\d+)\s+(.+)$/i);
  if (!m) return { formula: null, nome: String(nome ?? '') };
  return { formula: m[1].replace(/\s+/g, ''), nome: m[2] };
}

/**
 * Recursos especiais escritos na ficha: "1d4 doses de veneno batráquio (CD 17
 * para extrair)". Devolve nome e CD de cada um.
 */
export function recursosDoTexto(texto) {
  const limpo = String(texto ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const achados = [];
  // "(CD 34 para extrair, cada posta vale T$ 20...)": o parêntese pode seguir depois de "extrair".
  const regex = /([^.;:()]*?)\s*\(CD\s*(\d+)\s+para\s+extrair[^)]*\)/gi;
  let m;
  while ((m = regex.exec(limpo))) {
    // Tira a categoria do tesouro ("Dobro, 1d6 peças...") e o "e" que liga os itens.
    const nome = m[1].trim()
      .replace(/^(tesouro\s+)?(nenhum|metade|padr[aã]o|dobro)\s*,\s*/i, '')
      .replace(/^(tesouro|e|,)\s+/i, '').replace(/^\s*(e|,)\s+/i, '').trim();
    if (nome) achados.push({ nome, cd: Number(m[2]) });
  }
  return achados;
}
