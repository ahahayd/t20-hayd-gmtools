/**
 * Efeitos críticos, ataques mirados e falhas críticas (HdA pp. 297-303,
 * regras opcionais). Lógica pura.
 *
 * Aqui fica só a mecânica da Tabela 4-4 (a condição de cada célula). A
 * Tabela 4-6 (falhas críticas) não é reproduzida: o módulo rola o d100 e
 * aponta a página, ou sorteia de uma Tabela de Rolagem do mundo.
 */

export const PARTES = ['perna', 'tronco', 'braco', 'cabeca'];
export const COLUNAS = ['corte', 'impacto', 'perfuracao', 'energia'];
const ENERGIA = ['acido', 'eletricidade', 'essencia', 'fogo', 'frio', 'psiquico', 'trevas', 'luz'];

/** Ataque mirado: −5 em membros e tronco, −10 na cabeça. */
export const PENALIDADE_MIRADO = { perna: -5, tronco: -5, braco: -5, cabeca: -10 };

/**
 * Tabela 4-4, por coluna de dano e parte do corpo, nas linhas de
 * severidade 1-3, 4-6, 7-8, 9-10, 11-12 e 13+. Cada célula: texto curto e,
 * quando há, a condição do sistema (`status`).
 */
const C = (texto, status) => ({ texto, status });
export const TABELA_CRITICOS = {
  corte: {
    perna: [C('Sangrando', 'sangrando'), C('Caído', 'caido'), C('Lento', 'lento'), C('Vagaroso (leve)'), C('Vagaroso (grave)'), C('Vagaroso (permanente); perna decepada')],
    tronco: [C('Sangrando', 'sangrando'), C('Sangrando', 'sangrando'), C('Vulnerável', 'vulneravel'), C('Fraco', 'fraco'), C('Debilitado', 'debilitado'), C('Morto', 'morto')],
    braco: [C('Sangrando', 'sangrando'), C('Derruba o que está segurando'), C('Vulnerável', 'vulneravel'), C('Maneta (leve)'), C('Maneta (grave)'), C('Maneta (permanente); braço decepado')],
    cabeca: [C('Sangrando', 'sangrando'), C('Cego por 1d4 rodadas', 'cego'), C('Atordoado por 1 rodada', 'atordoado'), C('Caolho (leve)'), C('Caolho (grave)'), C('Morto', 'morto')]
  },
  impacto: {
    perna: [C('Caído', 'caido'), C('Perde a próxima ação de movimento'), C('Enredado', 'enredado'), C('Vagaroso (leve)'), C('Vagaroso (grave)'), C('Vagaroso (permanente)')],
    tronco: [C('Vulnerável', 'vulneravel'), C('Indefeso por 1 rodada', 'indefeso'), C('Fraco', 'fraco'), C('Enjoado', 'enjoado'), C('Debilitado', 'debilitado'), C('Morto', 'morto')],
    braco: [C('Derruba o que está segurando'), C('Perde a próxima ação de movimento'), C('Vulnerável', 'vulneravel'), C('Maneta (leve)'), C('Maneta (grave)'), C('Maneta (permanente)')],
    cabeca: [C('Vulnerável', 'vulneravel'), C('Alquebrado', 'alquebrado'), C('Atordoado por 1 rodada', 'atordoado'), C('Role 1 dado: par, Cego (leve); ímpar, Surdo (leve)'), C('Role 1 dado: par, Cego (permanente); ímpar, Surdo (permanente)'), C('Morto', 'morto')]
  },
  perfuracao: {
    perna: [C('Sangrando', 'sangrando'), C('Sangrando', 'sangrando'), C('Caído', 'caido'), C('Vagaroso (leve)'), C('Vagaroso (grave)'), C('Vagaroso (permanente)')],
    tronco: [C('Sangrando', 'sangrando'), C('Vulnerável', 'vulneravel'), C('Fraco', 'fraco'), C('Sangrando', 'sangrando'), C('Debilitado e indefeso por 1 rodada', 'debilitado'), C('Morto', 'morto')],
    braco: [C('Sangrando', 'sangrando'), C('Derruba o que está segurando'), C('Vulnerável', 'vulneravel'), C('Sangrando', 'sangrando'), C('Maneta (grave)'), C('Maneta (permanente)')],
    cabeca: [C('Sangrando', 'sangrando'), C('Abalado por 1 rodada e sangrando', 'abalado'), C('Frustrado', 'frustrado'), C('Cego (grave)', 'cego'), C('Cego (permanente)', 'cego'), C('Morto', 'morto')]
  },
  energia: {
    perna: [C('Caído', 'caido'), C('Vulnerável', 'vulneravel'), C('Desprevenido por 1 rodada', 'desprevenido'), C('Vagaroso (leve)'), C('Vagaroso (grave)'), C('Vagaroso (permanente)')],
    tronco: [C('Sobrecarregado por 1d6 rodadas'), C('Vulnerável', 'vulneravel'), C('Engolfado por energia (como em chamas, com o tipo de dano do ataque)', 'em-chamas'), C('Um item vestido aleatório é destruído'), C('Enjoado', 'enjoado'), C('Morto', 'morto')],
    braco: [C('Derruba o que está segurando'), C('Vulnerabilidade ao tipo de dano por 1 rodada'), C('Não pode usar o braço por 1 rodada'), C('Maneta (leve)'), C('Maneta (grave)'), C('Maneta (permanente)')],
    cabeca: [C('Ofuscado', 'ofuscado'), C('Alquebrado', 'alquebrado'), C('Cego', 'cego'), C('Pasmo por 1 rodada'), C('Confuso', 'confuso'), C('Morto', 'morto')]
  }
};

/** Coluna da tabela pelo tipo de dano do sistema. */
export function colunaDoDano(tipo) {
  if (['corte', 'impacto', 'perfuracao'].includes(tipo)) return tipo;
  if (ENERGIA.includes(tipo)) return 'energia';
  return null;
}

/** Tabela 4-3: d10 da localização. */
export function parteDoD10(d10) {
  if (d10 <= 2) return 'perna';
  if (d10 <= 7) return 'tronco';
  if (d10 <= 9) return 'braco';
  return 'cabeca';
}

/** Lado do membro, para o texto (1 e 8: direito; 2 e 9: esquerdo). */
export function ladoDoD10(d10) {
  if (d10 === 1 || d10 === 8) return 'direito';
  if (d10 === 2 || d10 === 9) return 'esquerdo';
  return '';
}

/** Modificador da severidade pelo multiplicador de crítico. */
export function modificadorDeSeveridade(multiplicador) {
  const x = Number(multiplicador) || 2;
  if (x >= 5) return 4;
  if (x === 4) return 3;
  if (x === 3) return 2;
  return 0;
}

/** Linha da tabela (0 a 5) para uma severidade. */
export function linhaDaSeveridade(severidade) {
  if (severidade <= 3) return 0;
  if (severidade <= 6) return 1;
  if (severidade <= 8) return 2;
  if (severidade <= 10) return 3;
  if (severidade <= 12) return 4;
  return 5;
}

/** Efeito da célula e os das severidades menores (cumulativos). */
export function efeitoCritico({ coluna, parte, linha }) {
  const celulas = TABELA_CRITICOS[coluna]?.[parte];
  if (!celulas) return null;
  return { principal: celulas[linha], anteriores: celulas.slice(0, linha) };
}

/**
 * Ataque mirado que acerta e causa dano: o efeito da menor severidade da
 * parte; num crítico, a severidade seguinte (sem a regra de Efeitos Críticos).
 */
export function efeitoMirado({ coluna, parte, critico }) {
  return efeitoCritico({ coluna, parte, linha: critico ? 1 : 0 });
}

/** O d20 do ataque deu 1 natural? */
export function ehUmNatural(dado) {
  if (!dado || dado.faces !== 20) return false;
  const resultado = dado.results?.find((r) => r.active !== false)?.result ?? dado.total;
  return resultado === 1;
}
