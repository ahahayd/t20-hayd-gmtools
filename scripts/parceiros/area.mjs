/**
 * Área escrita em texto, do jeito das magias: "cone de 6m", "quadrado de 3 m",
 * "esfera com 6 metros de raio", "linha de 9m".
 *
 * O sistema lê esse texto para pôr o gabarito na cena, mas só entende o número
 * colado na unidade ("6m") e, no v14, trata um número no começo como a
 * QUANTIDADE de gabaritos ("6m de raio" vira seis). `normalizarArea` devolve o
 * texto na forma que as duas versões leem certo. Lógica pura.
 */

const FORMAS = [
  ['cone', /\bcone/],
  ['linha', /\b(linha|parede|muralha)/],
  ['quadrado', /\b(quadrad[oa]s?\s+(de|com)|quadrado\b|cubos?\b)/],
  ['circulo', /\b(esfera|circulo|raio|cilindro|explosao|emanacao|aura)/]
];

const NOMES = [
  [/\bparede|\bmuralha/, 'parede'], [/\blinha/, 'linha'], [/\bcone/, 'cone'],
  [/\bcubos?\b/, 'cubo'], [/\bquadrad/, 'quadrado'], [/\bcilindro/, 'cilindro'],
  [/\bcirculo/, 'círculo']
];

const LADO_DO_QUADRADO = 1.5;

const semAcento = (texto) => String(texto ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const numero = (texto) => Number(String(texto).replace(',', '.'));

/** 4.5 -> "4,5" */
export const metrosEmTexto = (valor) => String(Math.round(valor * 10) / 10).replace('.', ',');

/**
 * Lê a área. Devolve { forma, metros, nome, quantidade } ou null quando o texto
 * não descreve uma área com tamanho. `metros` é o raio no círculo, o lado no
 * quadrado e o comprimento no cone e na linha.
 */
export function lerArea(texto) {
  const limpo = semAcento(texto).trim();
  if (!limpo) return null;
  const forma = FORMAS.find(([, padrao]) => padrao.test(limpo))?.[0];
  if (!forma) return null;

  // "3 cubos de 1,5m": o número do começo só é quantidade se vier antes da forma.
  const varios = limpo.match(/^(\d+)\s+(cubos|quadrados|cones|linhas|esferas|circulos|paredes|cilindros)\s+(?=de|com)/);
  const medida = limpo.slice(varios?.[0].length ?? 0).match(/(\d+(?:[.,]\d+)?)\s*(km|metros?\b|m\b|quadrados?\b|q\b)/);
  if (!medida) return null;
  let metros = numero(medida[1]);
  if (medida[2] === 'km') metros *= 1000;
  else if (medida[2].startsWith('q')) metros *= LADO_DO_QUADRADO;
  if (forma === 'circulo' && /diametro/.test(limpo)) metros /= 2;
  if (!(metros > 0)) return null;

  const quantidade = varios ? Number(varios[1]) : 1;
  const nome = NOMES.find(([padrao]) => padrao.test(limpo))?.[1] ?? 'esfera';
  return { forma, metros: Math.round(metros * 10) / 10, nome, quantidade };
}

const PLURAL = {
  cubo: 'cubos', quadrado: 'quadrados', cone: 'cones', linha: 'linhas', parede: 'paredes',
  esfera: 'esferas', 'círculo': 'círculos', cilindro: 'cilindros'
};

/** O mesmo texto na forma que o sistema lê nas duas versões, ou '' se não der. */
export function normalizarArea(texto) {
  const area = lerArea(texto);
  if (!area) return '';
  const nome = area.quantidade > 1 ? `${area.quantidade} ${PLURAL[area.nome] ?? area.nome}` : area.nome;
  const tamanho = `${metrosEmTexto(area.metros)}m`;
  return area.forma === 'circulo' ? `${nome} de ${tamanho} de raio` : `${nome} de ${tamanho}`;
}

/**
 * Quadrados cobertos, para o desenho da prévia: matriz de { x, y } com a
 * origem em (0, 0). O cone do Tormenta tem a largura igual ao comprimento.
 */
export function quadradosDaArea(area) {
  if (!area) return [];
  const n = Math.max(1, Math.round(area.metros / LADO_DO_QUADRADO));
  const lista = [];
  if (area.forma === 'linha') for (let x = 0; x < n; x++) lista.push({ x, y: 0 });
  else if (area.forma === 'quadrado') {
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) lista.push({ x, y });
  } else if (area.forma === 'cone') {
    for (let x = 0; x < n; x++) {
      const meia = Math.floor((x + 1) / 2);
      for (let y = -meia; y <= meia; y++) lista.push({ x, y });
    }
  } else {
    for (let x = -n; x < n; x++) {
      for (let y = -n; y < n; y++) {
        if (Math.hypot(x + 0.5, y + 0.5) <= n) lista.push({ x, y });
      }
    }
  }
  return lista;
}
