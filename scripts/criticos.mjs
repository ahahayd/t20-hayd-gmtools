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
 * severidade 1-3, 4-6, 7-8, 9-10, 11-12 e 13+.
 */
/*
 * Cada célula diz o texto e o que aplicar no alvo (`acoes`):
 *  - status:      condição do sistema, com duração em rodadas quando há
 *                 (número ou fórmula, rolada na hora);
 *  - ferimento:   complicação de ferimento (Maneta, Vagaroso, Caolho, Cego,
 *                 Surdo) com gravidade leve, grave ou permanente;
 *  - efeito:      efeito descritivo, sem condição do sistema;
 *  - instantaneo: acontece na hora (derrubar o item...), nada fica no alvo;
 *  - sorteio:     role um dado: par aplica uma ação, ímpar a outra.
 */
const S = (status, rodadas) => ({ tipo: 'status', status, ...(rodadas ? { rodadas } : {}) });
const F = (efeito, gravidade) => ({ tipo: 'ferimento', efeito, gravidade });
const T = (nome, rodadas) => ({ tipo: 'efeito', nome, ...(rodadas ? { rodadas } : {}) });
const I = (nome) => ({ tipo: 'instantaneo', nome });
const D = (par, impar) => ({ tipo: 'sorteio', par, impar });
const C = (texto, ...acoes) => ({ texto, acoes, status: acoes.find((a) => a.tipo === 'status')?.status });

export const TABELA_CRITICOS = {
  corte: {
    perna: [C('Sangrando', S('sangrando')), C('Caído', S('caido')), C('Lento', S('lento')),
      C('Vagaroso (leve)', F('vagaroso', 'leve')), C('Vagaroso (grave)', F('vagaroso', 'grave')),
      C('Vagaroso (permanente); perna decepada', F('vagaroso', 'permanente'))],
    tronco: [C('Sangrando', S('sangrando')), C('Sangrando', S('sangrando')), C('Vulnerável', S('vulneravel')),
      C('Fraco', S('fraco')), C('Debilitado', S('debilitado')), C('Morto', S('morto'))],
    braco: [C('Sangrando', S('sangrando')), C('Derruba o que está segurando', I('Derruba o que está segurando')),
      C('Vulnerável', S('vulneravel')), C('Maneta (leve)', F('maneta', 'leve')), C('Maneta (grave)', F('maneta', 'grave')),
      C('Maneta (permanente); braço decepado', F('maneta', 'permanente'))],
    cabeca: [C('Sangrando', S('sangrando')), C('Cego por 1d4 rodadas', S('cego', '1d4')),
      C('Atordoado por 1 rodada', S('atordoado', 1)), C('Caolho (leve)', F('caolho', 'leve')),
      C('Caolho (grave)', F('caolho', 'grave')), C('Morto', S('morto'))]
  },
  impacto: {
    perna: [C('Caído', S('caido')), C('Perde a próxima ação de movimento', I('Perde a próxima ação de movimento')),
      C('Enredado', S('enredado')), C('Vagaroso (leve)', F('vagaroso', 'leve')), C('Vagaroso (grave)', F('vagaroso', 'grave')),
      C('Vagaroso (permanente); joelho estilhaçado', F('vagaroso', 'permanente'))],
    tronco: [C('Vulnerável', S('vulneravel')), C('Indefeso por 1 rodada', S('indefeso', 1)), C('Fraco', S('fraco')),
      C('Enjoado', S('enjoado')), C('Debilitado', S('debilitado')), C('Morto', S('morto'))],
    braco: [C('Derruba o que está segurando', I('Derruba o que está segurando')),
      C('Perde a próxima ação de movimento', I('Perde a próxima ação de movimento')), C('Vulnerável', S('vulneravel')),
      C('Maneta (leve)', F('maneta', 'leve')), C('Maneta (grave)', F('maneta', 'grave')),
      C('Maneta (permanente); ombro ou cotovelo estilhaçado', F('maneta', 'permanente'))],
    cabeca: [C('Vulnerável', S('vulneravel')), C('Alquebrado', S('alquebrado')), C('Atordoado por 1 rodada', S('atordoado', 1)),
      C('Role 1 dado: par, Cego (leve); ímpar, Surdo (leve)', D(F('cego', 'leve'), F('surdo', 'leve'))),
      C('Role 1 dado: par, Cego (permanente); ímpar, Surdo (permanente)', D(F('cego', 'permanente'), F('surdo', 'permanente'))),
      C('Morto', S('morto'))]
  },
  perfuracao: {
    perna: [C('Sangrando', S('sangrando')), C('Sangrando', S('sangrando')), C('Caído', S('caido')),
      C('Vagaroso (leve)', F('vagaroso', 'leve')), C('Vagaroso (grave)', F('vagaroso', 'grave')),
      C('Vagaroso (permanente)', F('vagaroso', 'permanente'))],
    tronco: [C('Sangrando', S('sangrando')), C('Vulnerável', S('vulneravel')), C('Fraco', S('fraco')),
      C('Sangrando', S('sangrando')), C('Debilitado e indefeso por 1 rodada', S('debilitado'), S('indefeso', 1)), C('Morto', S('morto'))],
    braco: [C('Sangrando', S('sangrando')), C('Derruba o que está segurando', I('Derruba o que está segurando')),
      C('Vulnerável', S('vulneravel')), C('Sangrando', S('sangrando')), C('Maneta (grave)', F('maneta', 'grave')),
      C('Maneta (permanente)', F('maneta', 'permanente'))],
    cabeca: [C('Sangrando', S('sangrando')), C('Abalado por 1 rodada e sangrando', S('abalado', 1), S('sangrando')),
      C('Frustrado', S('frustrado')), C('Cego (grave)', F('cego', 'grave')), C('Cego (permanente)', F('cego', 'permanente')),
      C('Morto', S('morto'))]
  },
  energia: {
    perna: [C('Caído', S('caido')), C('Vulnerável', S('vulneravel')), C('Desprevenido por 1 rodada', S('desprevenido', 1)),
      C('Vagaroso (leve)', F('vagaroso', 'leve')), C('Vagaroso (grave)', F('vagaroso', 'grave')),
      C('Vagaroso (permanente)', F('vagaroso', 'permanente'))],
    tronco: [C('Sobrecarregado por 1d6 rodadas', S('sobrecarregado', '1d6')), C('Vulnerável', S('vulneravel')),
      C('Engolfado por energia (como em chamas, com o tipo de dano do ataque)', S('emchamas')),
      C('Um item vestido aleatório é destruído', I('Um item vestido aleatório é destruído')), C('Enjoado', S('enjoado')),
      C('Morto', S('morto'))],
    braco: [C('Derruba o que está segurando', I('Derruba o que está segurando')),
      C('Vulnerabilidade ao tipo de dano por 1 rodada', T('Vulnerabilidade ao tipo de dano do ataque', 1)),
      C('Não pode usar o braço por 1 rodada', T('Braço inutilizado', 1)), C('Maneta (leve)', F('maneta', 'leve')),
      C('Maneta (grave)', F('maneta', 'grave')), C('Maneta (permanente)', F('maneta', 'permanente'))],
    cabeca: [C('Ofuscado', S('ofuscado')), C('Alquebrado', S('alquebrado')), C('Cego', S('cego')),
      C('Pasmo por 1 rodada', S('pasmo', 1)), C('Confuso', S('confuso')), C('Morto', S('morto'))]
  }
};

/** Complicações de ferimento (HdA p. 282) que os efeitos críticos impõem. */
const pericia = (chave, valor) => ({ key: `system.pericias.${chave}.bonus`, mode: 2, value: String(valor), priority: 20 });
export const FERIMENTOS = {
  maneta: { nome: 'Maneta', texto: 'Só pode empunhar um item (e não pode usar armas de duas mãos).', img: 'icons/svg/card-hand.svg', mudancas: [] },
  vagaroso: { nome: 'Vagaroso', texto: 'Fica lento: deslocamentos pela metade, sem correr nem fazer investidas.', status: 'lento', img: 'icons/svg/leg.svg', mudancas: [] },
  caolho: {
    nome: 'Caolho', texto: '−2 em Iniciativa, Percepção, Pontaria e Reflexos; fica flanqueado por dois ou mais oponentes em corpo a corpo.',
    img: 'icons/svg/eye.svg', mudancas: [pericia('inic', -2), pericia('perc', -2), pericia('pont', -2), pericia('refl', -2)]
  },
  cego: { nome: 'Cego', texto: 'Fica cego enquanto o ferimento durar.', status: 'cego', img: 'icons/svg/blind.svg', mudancas: [] },
  surdo: { nome: 'Surdo', texto: 'Fica surdo enquanto o ferimento durar.', status: 'surdo', img: 'icons/svg/deaf.svg', mudancas: [] }
};

/** Como cada gravidade sai (HdA p. 299). */
export const GRAVIDADES = {
  leve: 'Leve: some quando o personagem recupera PV iguais ao dobro do nível.',
  grave: 'Grave: só sai com cura mágica de PV iguais a 4× o nível, ou cirurgia (Cura CD 30, 1 dia).',
  permanente: 'Permanente: só sai com Desejo ou Intervenção Divina.'
};
const ORDEM_GRAVIDADE = { leve: 1, grave: 2, permanente: 3 };
export const ordemDaGravidade = (gravidade) => ORDEM_GRAVIDADE[gravidade] ?? 0;

/**
 * Tudo que aplicar, juntando a célula e as das severidades menores. Repetidos
 * saem uma vez só; para cada condição vale a mais severa (sem duração vence
 * com duração; no ferimento, a maior gravidade).
 */
export function acoesAcumuladas(celulas) {
  const porChave = new Map();
  for (const acao of celulas.flatMap((c) => c?.acoes ?? [])) {
    let chave;
    if (acao.tipo === 'status') chave = `status:${acao.status}`;
    else if (acao.tipo === 'ferimento') chave = `ferimento:${acao.efeito}`;
    else if (acao.tipo === 'sorteio') chave = `sorteio:${JSON.stringify(acao)}`;
    else chave = `${acao.tipo}:${acao.nome}`;
    const atual = porChave.get(chave);
    if (!atual) { porChave.set(chave, acao); continue; }
    if (acao.tipo === 'status' && atual.rodadas && !acao.rodadas) porChave.set(chave, acao);
    if (acao.tipo === 'ferimento' && ordemDaGravidade(acao.gravidade) > ordemDaGravidade(atual.gravidade)) porChave.set(chave, acao);
  }
  return [...porChave.values()];
}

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

/** Efeito da célula, os das severidades menores (cumulativos) e tudo que aplicar. */
export function efeitoCritico({ coluna, parte, linha }) {
  const celulas = TABELA_CRITICOS[coluna]?.[parte];
  if (!celulas) return null;
  const anteriores = celulas.slice(0, linha);
  return { principal: celulas[linha], anteriores, acoes: acoesAcumuladas([...anteriores, celulas[linha]]) };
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

/**
 * O que um ataque gera, pelas regras de Efeitos Críticos e Ataques Mirados
 * (independentes ou juntas, HdA pp. 297-298):
 *
 *  - Efeitos Críticos ligado e acerto crítico: efeito crítico. Rola a
 *    localização (1d10, Tabela 4-3) e a severidade (1d10 + mod). Se mirou, a
 *    localização é a parte mirada e só a severidade rola.
 *  - Mirou e não houve efeito crítico (regra desligada ou sem crítico): efeito
 *    do ataque mirado, "se acertar e causar dano": a menor severidade da parte;
 *    no crítico, a seguinte.
 *  - 1 natural: erro automático, então nada de mirado; com Falhas Críticas
 *    ligado, falha crítica.
 *
 * `anterior`: o que já existia (rerrolagem): efeito crítico ou falha já rolados
 * continuam enquanto o ataque ainda for crítico / 1 natural.
 */
export function decidirEfeitos({ critico = false, umNatural = false, parteMirada = null, efeitosCriticos = false, falhasCriticas = false, mod = 0, anterior = {} }) {
  const resultado = { parteMirada };
  if (critico && efeitosCriticos) {
    const ja = anterior.critico;
    resultado.critico = ja && Number.isFinite(ja.d10Sev)
      ? ja
      : { parte: parteMirada, mirado: !!parteMirada, d10Local: null, lado: '', d10Sev: null, mod, linha: null };
  } else if (parteMirada && !umNatural) {
    resultado.mirado = { parte: parteMirada, critico: !!critico };
  }
  if (umNatural && falhasCriticas) {
    resultado.falha = Number.isFinite(anterior.falha?.d100) ? anterior.falha : { d100: null };
  }
  return resultado;
}

/** Parte mirada guardada nos dados (inclusive no formato antigo). */
export function parteMiradaDe(dados = {}) {
  return dados.parteMirada ?? (dados.critico?.mirado ? dados.critico.parte : dados.mirado?.parte) ?? null;
}

export const temEfeitos = (dados = {}) => !!(dados.critico || dados.mirado || dados.falha);
