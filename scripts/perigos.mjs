/**
 * Perigos complexos (LB p. 320; Ameaças de Arton; Deuses de Arton): leitura
 * do texto copiado do livro e regras do monitor. Lógica pura.
 *
 * O bloco do livro segue o formato:
 *   Nome            (ou "Nome ND 4" na mesma linha)
 *   ND 4
 *   Introdução...
 *   Objetivo ...
 *   Efeito ...
 *   Ação (Perícia CD 20) texto da ação...
 *   Outra Ação (Perícia ou Perícia, CD varia) ...
 *   Mais uma (nenhum teste) ...
 */

const NUMEROS = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10
};

export function semAcento(texto) {
  return String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function numeroPorExtenso(palavra) {
  const p = semAcento(palavra);
  if (/^\d+$/.test(p)) return Number(p);
  return NUMEROS[p] ?? null;
}

/** Junta hifenização de fim de linha e espaços repetidos, mantendo as quebras. */
export function limparTexto(texto) {
  return String(texto ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/(\w)-\n(\w)/g, '$1$2')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

const ACAO = /(^|\n)([A-ZÀ-Ý][^\n()]{1,48}?) \(([^()\n]{2,80})\)[ \n]/g;
const EH_TESTE = /\bCD\b|\bvaria\b|nenhum teste|sem teste/i;

/** "Atletismo CD 20" → { pericias: ['Atletismo'], cd: 20 }. */
export function lerTeste(conteudo) {
  const texto = String(conteudo ?? '').trim();
  if (/nenhum teste|sem teste/i.test(texto)) return { pericias: [], cd: null, semTeste: true };
  const cd = Number(texto.match(/CD\s*(\d+)/i)?.[1]) || null;
  const antes = texto.split(/,?\s*CD\b/i)[0];
  const pericias = antes.split(/\s*(?:,|\bou\b|\be\b|\/)\s*/i)
    .map((p) => p.trim())
    .filter((p) => p && !/^(outras?|varia|qualquer.*)$/i.test(p));
  return { pericias, cd, semTeste: false };
}

/** Lê o bloco do perigo. Devolve `null` quando não acha nem nome nem objetivo. */
export function lerPerigo(bruto) {
  const texto = limparTexto(bruto);
  if (!texto) return null;
  const linhas = texto.split('\n');
  let nome = linhas[0];
  let nd = '';
  let inicio = 1;
  const mesmaLinha = nome.match(/^(.*?)\s+ND\s+([\d/]+|S\+?)\s*$/i);
  if (mesmaLinha) [, nome, nd] = mesmaLinha;
  else if (/^ND\s+/i.test(linhas[1] ?? '')) {
    nd = linhas[1].replace(/^ND\s+/i, '').trim();
    inicio = 2;
  }
  const corpo = linhas.slice(inicio).join('\n');

  const iObjetivo = corpo.search(/(^|\n)Objetivo\b/);
  const iEfeito = corpo.search(/(^|\n)Efeitos?\b/);
  const descricao = (iObjetivo >= 0 ? corpo.slice(0, iObjetivo) : '').trim();

  const acoes = [];
  const marcas = [];
  ACAO.lastIndex = 0;
  let achado;
  while ((achado = ACAO.exec(corpo))) {
    if (iEfeito >= 0 && achado.index < iEfeito) continue;
    if (!EH_TESTE.test(achado[3])) continue;
    marcas.push({ inicio: achado.index + achado[1].length, fimCabecalho: ACAO.lastIndex, nome: achado[2].trim(), teste: achado[3] });
  }
  for (let i = 0; i < marcas.length; i += 1) {
    const m = marcas[i];
    const fim = marcas[i + 1]?.inicio ?? corpo.length;
    const descricaoAcao = corpo.slice(m.fimCabecalho, fim).replace(/\n/g, ' ').trim();
    acoes.push({
      nome: m.nome,
      ...lerTeste(m.teste),
      testeTexto: m.teste.trim(),
      texto: descricaoAcao,
      sucessosExigidos: sucessosExigidos(descricaoAcao),
      contaDobro: /por 10 ou mais[^.]*dois sucessos|dois sucessos[^.]*por 10 ou mais/i.test(descricaoAcao)
    });
  }

  const fimObjetivo = iEfeito > iObjetivo ? iEfeito : (marcas[0]?.inicio ?? corpo.length);
  const objetivo = iObjetivo >= 0 ? corpo.slice(iObjetivo, fimObjetivo).replace(/^\n?Objetivo\s*/, '').trim() : '';
  const efeito = iEfeito >= 0
    ? corpo.slice(iEfeito, marcas[0]?.inicio ?? corpo.length).replace(/^\n?Efeitos?\s*/, '').trim()
    : '';
  if (!nome && !objetivo) return null;
  return {
    nome: nome.trim(),
    nd: nd.trim(),
    descricao: descricao.replace(/\n/g, ' '),
    objetivo: objetivo.replace(/\n/g, ' '),
    efeito: efeito.replace(/\n/g, ' '),
    rodadas: rodadasDoEfeito(efeito),
    acoes
  };
}

/** "exige acumular três sucessos" → 3. */
export function sucessosExigidos(texto) {
  const m = semAcento(texto).match(/(?:exige|exigem|acumular|acumule)[^.]*?\b(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez) sucessos?/);
  return m ? numeroPorExtenso(m[1]) : null;
}

/** "tem cinco rodadas" → 5. */
export function rodadasDoEfeito(texto) {
  const m = semAcento(texto).match(/\b(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez) rodadas?\b/);
  return m ? numeroPorExtenso(m[1]) : null;
}

/** Nome de perícia ou atributo do livro → chave do sistema. */
export function chaveDoTeste(nome, { pericias = {}, atributos = {} }) {
  const alvo = semAcento(nome).replace(/\s*\(.*\)\s*/, '').trim();
  for (const [chave, rotulo] of Object.entries(pericias)) {
    if (semAcento(typeof rotulo === 'string' ? rotulo : rotulo?.label) === alvo) return { tipo: 'pericia', chave };
  }
  for (const [chave, rotulo] of Object.entries(atributos)) {
    if (semAcento(typeof rotulo === 'string' ? rotulo : rotulo?.label) === alvo) return { tipo: 'atributo', chave };
  }
  return null;
}

/** Sucessos de um teste: 0 na falha, 1 no sucesso, 2 quando a ação conta dobro. */
export function sucessosDoTeste({ total, cd, natural20 = false, contaDobro = false }) {
  if (!(cd > 0)) return null;
  if (total < cd) return 0;
  return contaDobro && (total - cd >= 10 || natural20) ? 2 : 1;
}

/** HTML simples para os campos da ficha de perigo do sistema. */
export function acoesEmHtml(acoes, esc = (s) => s) {
  return acoes.map((a) => `<p><strong>${esc(a.nome)} (${esc(a.testeTexto)})</strong> ${esc(a.texto)}</p>`).join('');
}
