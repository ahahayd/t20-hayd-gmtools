/**
 * Regras do marcador "Manobra" da janela de uso.
 *
 * Lógica pura, fora do arquivo que fala com o Foundry: mesmo padrão de
 * custo-pm.mjs.
 */

const MODULE_ID = 't20-hayd-gmtools';

export const FLAG_MANOBRA = 'manobra';

/** Id fixo do efeito de tamanho: o formulário da janela e a prévia casam por ele. */
export const ID_EFEITO_TAMANHO = 't20gManobraTaman';

export const FLAG_TAMANHO = 'manobraTamanho';
export const TAMANHOS = ['min', 'peq', 'med', 'gra', 'eno', 'col'];

/** Modificador de manobra por tamanho. */
const MODIFICADOR_POR_TAMANHO = { min: -5, peq: -2, gra: 2, eno: 5, col: 10 };

export function modificadorDeManobra(tamanho) {
  return MODIFICADOR_POR_TAMANHO[tamanho] ?? 0;
}

export function ehEfeitoDeManobra(efeito) {
  return !!efeito?.flags?.[MODULE_ID]?.[FLAG_MANOBRA];
}

/**
 * Dados do efeito de uso do tamanho, no formato do v13 (ver `paraOSistema`).
 * Sem `disabled`: quando a Manobra é marcada, o tamanho já vem aplicado.
 *
 */
export function dadosDoEfeitoDeTamanho({ tamanho, nome, origem }) {
  const modificador = modificadorDeManobra(tamanho);
  return {
    _id: ID_EFEITO_TAMANHO,
    name: nome,
    img: 'icons/svg/upgrade.svg',
    origin: origem,
    disabled: false,
    changes: modificador ? [{ key: 'ataque', mode: 2, value: String(modificador), priority: 20 }] : [],
    flags: { tormenta20: { onuse: true, attack: true, custo: '' } }
  };
}

export function unicosPorId(efeitos) {
  const vistos = new Set();
  return efeitos.filter((efeito) => !vistos.has(efeito.id) && vistos.add(efeito.id));
}

/* ─── Tipo da manobra e teste oposto ─────────────────────────────────────── */

/** Manobras do Livro Básico (p. 234). Escolher o tipo é opcional. */
export const TIPOS_MANOBRA = ['agarrar', 'derrubar', 'desarmar', 'empurrar', 'quebrar'];
export const FLAG_TIPO = 'manobraTipo';
/** No cartão do teste oposto: id da mensagem da manobra que ele responde. */
export const FLAG_RESPOSTA = 'manobraResposta';

/** O valor do campo escondido da janela: '' (sem manobra), '1' (sem tipo) ou o tipo. */
export function tipoDoCampo(valor) {
  const texto = String(valor ?? '');
  return TIPOS_MANOBRA.includes(texto) ? texto : null;
}

/**
 * Teste oposto (LB p. 234): empate vence o maior bônus; bônus iguais, rola de novo.
 * `diferenca` é sempre a vantagem do atacante (negativa quando ele perde).
 */
export function resultadoOposto({ atacante, defensor, bonusAtacante = 0, bonusDefensor = 0 }) {
  const diferenca = atacante - defensor;
  if (diferenca > 0) return { vencedor: 'atacante', diferenca };
  if (diferenca < 0) return { vencedor: 'defensor', diferenca };
  if (bonusAtacante > bonusDefensor) return { vencedor: 'atacante', diferenca };
  if (bonusAtacante < bonusDefensor) return { vencedor: 'defensor', diferenca };
  return { vencedor: 'repetir', diferenca };
}

/** Empurrar: 1,5 m e mais 1,5 m a cada 5 pontos de diferença. */
export function quadradosEmpurrados(diferenca) {
  if (diferenca < 0) return 0;
  return 1 + Math.floor(diferenca / 5);
}

/**
 * Quadrados que o alvo é empurrado quando o atacante vence. Derrubar e
 * desarmar empurram um quadrado (o alvo ou o item) ao vencer por 5 ou mais.
 */
export function empurraoDaManobra(tipo, diferenca) {
  if (diferenca < 0) return 0;
  if (tipo === 'empurrar') return quadradosEmpurrados(diferenca);
  if (tipo === 'derrubar' || tipo === 'desarmar') return diferenca >= 5 ? 1 : 0;
  return 0;
}

/* ─── Quebrar: estatísticas de objetos (LB p. 239, Tabela 5-4) ──────────── */

const MADEIRA = /\b(clava|bord[aã]o|tacape|porrete|cajado|arco|azagaia|bumerangue|zarabatana|funda|bast[aã]o|chicote)\b/i;
const PV_POR_EMPUNHADURA = { leve: 2, uma: 5, duas: 10 };

/**
 * PV e RD de um item comum pela Tabela 5-4. Devolve `null` para o que a
 * tabela não cobre (o Mestre preenche à mão).
 */
export function estatisticasDeObjeto({ tipoItem, empunhadura, tipoEquip, nome = '', bonusDefesa = 0 }) {
  if (tipoItem === 'arma') {
    const pv = PV_POR_EMPUNHADURA[empunhadura];
    if (!pv) return null;
    return { pv, rd: MADEIRA.test(nome) ? 5 : 10 };
  }
  if (tipoItem === 'equipamento') {
    if (tipoEquip === 'leve') return { pv: 20, rd: 5 };
    if (tipoEquip === 'pesada') return { pv: 40, rd: 10 };
    if (tipoEquip === 'escudo') {
      const pesado = /pesad/i.test(nome) || (!/leve/i.test(nome) && bonusDefesa >= 2);
      return pesado ? { pv: 20, rd: 10 } : { pv: 10, rd: 5 };
    }
  }
  return null;
}

/** Dano num objeto: a RD dele reduz, e o PV não passa de zero. */
export function danoNoObjeto({ pv, rd = 0, dano }) {
  const sofrido = Math.max(0, Math.floor(dano) - Math.max(0, rd));
  return { sofrido, restante: Math.max(0, pv - sofrido) };
}
