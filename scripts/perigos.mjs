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

const ACAO = /(^|\n|\. )([A-ZÀ-Ý][^\n().]{1,48}?) \(([^()\n]{2,80})\)\.?[ \n]/g;
const EH_TESTE = /\bCD\b|\bvaria\b|nenhum teste|sem teste|\bDefesa \d+/i;

/** Abreviações de resistência usadas nos cabeçalhos ("Von CD 15"). */
const ABREVIACOES = { von: 'Vontade', ref: 'Reflexos', fort: 'Fortitude' };

/** "Atletismo CD 20" → { pericias: ['Atletismo'], cd: 20 }. */
export function lerTeste(conteudo) {
  const texto = String(conteudo ?? '').trim();
  if (/nenhum teste|sem teste/i.test(texto)) return { pericias: [], cd: null, semTeste: true };
  const defesa = texto.match(/^Defesa\s+(\d+)/i);
  if (defesa) return { pericias: [], cd: Number(defesa[1]), semTeste: false };
  const cd = Number(texto.match(/CD\s*(\d+)/i)?.[1]) || null;
  const antes = texto.split(/,?\s*CD\b/i)[0];
  const pericias = antes.split(/\s*(?:,|\bou\b|\be\b|\/)\s*/i)
    .map((p) => p.trim())
    .map((p) => ABREVIACOES[semAcento(p)] ?? p)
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
    // Frases como "Um teste de Fortitude (CD 20) reduz..." não são ações; no meio da linha, só nomes curtos.
    if (/\bteste\b/i.test(achado[2])) continue;
    if (achado[1] === '. ' && achado[2].trim().split(/\s+/).length > 4) continue;
    marcas.push({ inicio: achado.index + achado[1].length, fimCabecalho: ACAO.lastIndex, nome: achado[2].trim(), teste: achado[3] });
    // O espaço final foi consumido: a próxima busca começa nele.
    ACAO.lastIndex -= 1;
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
      aumentoCd: aumentoDaCd(descricaoAcao),
      contaDobro: /por 10 ou mais[^.]*dois sucessos|dois sucessos[^.]*por 10 ou mais/i.test(descricaoAcao)
    });
  }

  const fimObjetivo = iEfeito > iObjetivo ? iEfeito : (marcas[0]?.inicio ?? corpo.length);
  const objetivo = iObjetivo >= 0 ? corpo.slice(iObjetivo, fimObjetivo).replace(/^\n?Objetivo\.?\s*/, '').trim() : '';
  const efeito = iEfeito >= 0
    ? corpo.slice(iEfeito, marcas[0]?.inicio ?? corpo.length).replace(/^\n?Efeitos?\.?\s*/, '').trim()
    : '';
  if (!nome && !objetivo) return null;
  const metas = metasDoTexto(`${objetivo} ${efeito}`);
  return {
    nome: nome.trim(),
    nd: nd.trim(),
    descricao: descricao.replace(/\n/g, ' '),
    objetivo: objetivo.replace(/\n/g, ' '),
    efeito: efeito.replace(/\n/g, ' '),
    rodadas: rodadasDoEfeito(objetivo) ?? rodadasDoEfeito(efeito),
    metaSucessos: metas.sucessos,
    maxFalhas: metas.falhas,
    efeitosRodada: efeitosDeRodada(efeito),
    danos: [
      ...danosDoTexto(efeito, 'Efeito'),
      ...acoes.flatMap((a) => danosDoTexto(a.texto, a.nome))
    ].filter((d, i, todos) => todos.findIndex((x) => x.nome === d.nome && x.formula === d.formula && x.tipo === d.tipo) === i),
    notas: notaInicial(`${objetivo}\n${efeito}`),
    acoes
  };
}

/** "exige acumular três sucessos" → 3. */
export function sucessosExigidos(texto) {
  const m = semAcento(texto).match(/(?:exige|exigem|acumular|acumule)[^.]*?\b(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez) sucessos?/);
  return m ? numeroPorExtenso(m[1]) : null;
}

/** "tem cinco rodadas" → 5; "dura 1d6+6 rodadas" → "1d6+6". */
export function rodadasDoEfeito(texto) {
  const m = semAcento(texto).match(/\b(\d+d\d+(?:\s*[+-]\s*\d+)?|\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez) rodadas?\b/);
  if (!m) return null;
  return /d/.test(m[1]) ? m[1].replace(/\s+/g, '') : numeroPorExtenso(m[1]);
}

const PALAVRA_NUMERO = '(\\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)';

/**
 * Metas do perigo: "acumular 6 sucessos", "acumular 5 avanços", "acumula 7
 * perdões" (sucessos); "acumular três falhas", "atingir três falhas" (falhas).
 */
export function metasDoTexto(texto) {
  const limpo = semAcento(texto);
  let sucessos = null;
  let falhas = null;
  for (const m of limpo.matchAll(new RegExp(`(?:acumul\\w*|atingir)\\s+${PALAVRA_NUMERO}\\s+(\\w+)`, 'g'))) {
    const n = numeroPorExtenso(m[1]);
    if (!n) continue;
    if (/^falhas?$/.test(m[2])) falhas ??= n;
    else if (!/^(rodadas?|pontos?|dias?)$/.test(m[2])) sucessos ??= n;
  }
  return { sucessos, falhas };
}

/** "A cada rodada a CD aumenta em +2" → 2. */
export function aumentoDaCd(texto) {
  const limpo = semAcento(texto);
  const m = limpo.match(/a cada rodada,? a cd aumenta em \+?(\d+)/) ?? limpo.match(/a cd aumenta em \+?(\d+) a cada rodada/);
  return m ? Number(m[1]) : null;
}

const TIPOS_DE_DANO = ['acido', 'corte', 'eletricidade', 'essencia', 'fogo', 'frio', 'impacto', 'luz', 'psiquico', 'perfuracao', 'trevas'];
const DADO = /\d+d\d+(?:\s*[+-]\s*\d+)?/;

/** Tipo de dano do sistema a partir do texto ("de fogo", "pontos de vida" = perda). */
function tipoDoDano(trecho) {
  const limpo = semAcento(trecho);
  if (/pontos de vida/.test(limpo)) return 'perda';
  const m = limpo.match(/dano(?: \w+)? de (\w+)/);
  return m && TIPOS_DE_DANO.includes(m[1]) ? m[1] : '';
}

/** Frases, sem quebrar "1d6+6" nem as listas "1-3)". */
function frases(texto) {
  return String(texto ?? '').split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý0-9])/).map((f) => f.trim()).filter(Boolean);
}

const INICIO = /\b(?:no|ao) in[ií]cio (?:de cada rodada|de seu turno|de cada um de seus turnos|de cada turno|da rodada)\b/i;
const FIM = /\b(?:no|ao) (?:fim|final) (?:de cada rodada|de seu turno|de cada um de seus turnos|de cada turno|da rodada)\b/i;
const ITEM_DE_TABELA = /^\d+(?:-\d+)?\)/;

/**
 * Efeitos de início e fim de rodada (ou de turno) do Efeito do perigo, com a
 * primeira fórmula de dado e o tipo de dano. Itens de tabela (1-3) ...) ficam
 * de fora: são resultados do dado, não efeitos fixos.
 */
export function efeitosDeRodada(efeito) {
  const lista = [];
  const todas = String(efeito ?? '').split('\n').filter((linha) => !ITEM_DE_TABELA.test(linha.trim())).flatMap(frases);
  for (let i = 0; i < todas.length; i += 1) {
    const frase = todas[i];
    const momento = INICIO.test(frase) ? 'inicio' : FIM.test(frase) ? 'fim' : null;
    if (!momento) continue;
    // Sem dado na frase: o dano costuma vir na seguinte ("Se falhar, sofre 4d6...").
    let texto = frase;
    if (!DADO.test(frase) && todas[i + 1] && DADO.test(todas[i + 1]) && /\b(sofre|perde)\b/i.test(todas[i + 1])) texto = `${frase} ${todas[i + 1]}`;
    const formula = texto.match(DADO)?.[0]?.replace(/\s+/g, '') ?? '';
    lista.push({ momento, texto: texto.length > 220 ? `${texto.slice(0, 217)}...` : texto, formula, tipo: formula ? tipoDoDano(texto) : '' });
  }
  return lista;
}

/**
 * Danos do texto: "4d6 pontos de dano de impacto", "perde 2d6 pontos de vida",
 * "dano 6d6+10 de corte". O nome é o título do item de tabela ("2) Chuva de
 * meteoros.") ou o `nomePadrao` (a ação, ou "Efeito").
 */
export function danosDoTexto(texto, nomePadrao = '') {
  const danos = [];
  for (const linha of String(texto ?? '').split('\n')) {
    const titulo = linha.trim().match(/^\d+(?:-\d+)?\)\s*([^.]{2,60})\./)?.[1];
    const padroes = [/(\d+d\d+(?:\s*[+-]\s*\d+)?)\s+pontos de (?:dano(?: \w+)?(?: de \w+)?|vida)/gi, /dano (\d+d\d+(?:\s*[+-]\s*\d+)?) de \w+/gi];
    for (const padrao of padroes) {
      for (const m of linha.matchAll(padrao)) {
        // O tipo vem logo depois do dado ("... pontos de dano de impacto").
        danos.push({ nome: titulo ?? nomePadrao, formula: m[1].replace(/\s+/g, ''), tipo: tipoDoDano(linha.slice(m.index, m.index + 80).split(/[.;(]/)[0]) });
      }
    }
  }
  return danos;
}

/** Teste inicial para perceber o perigo ("teste de Sobrevivência (CD 20) para perceber..."), para as notas. */
export function notaInicial(texto) {
  const frase = frases(String(texto ?? '').replace(/\n/g, ' ')).find((f) => /teste de [^.()]+\(CD \d+\) para (perceber|notar)/i.test(f));
  return frase ?? '';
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
