/**
 * Parceiros (LB p. 260): regras puras, sem Foundry.
 *
 * Um parceiro é um objeto guardado na ficha de quem ele ajuda:
 *   { id, nome, img, preset, tipos[], nivel: 0|1|2, emCena, montaria, montado,
 *     contaNoLimite, peso, animal, beneficios[], emprestadoPara, emprestadoDe,
 *     vulneravel, ferido, morto }
 *
 * Cada benefício guarda os valores dos TRÊS níveis de uma vez, e o que vai para
 * a ficha é sempre refeito a partir deles. É por isso que trocar de nível não
 * deixa sobra: nada é somado por cima do que já estava lá.
 *
 * Tipos de benefício:
 *   bonus    sempre ativo                     { chave, valores[3], quando }
 *   rolagem  linha na janela de uso           { onde, filtro, mudancas[{chave, valores}], custo[3], limite }
 *   acao     vira um poder na ficha           { niveis[3], execucao, custo[3], formula[3], area, opcoes[], limite }
 *   poder    entrega um poder ou magia        { niveis[3], uuid | dados, seTiver }
 *   texto    lembrete, sem automação          { textos[3] }
 */

import { normalizarArea } from './area.mjs';

export const MODULE_ID = 't20-hayd-gmtools';
/** Marca nos efeitos e itens criados por um parceiro. */
export const FLAG = 'parceiro';
export const NIVEIS = ['iniciante', 'veterano', 'mestre'];
export const TIPOS_DE_BENEFICIO = ['bonus', 'rolagem', 'acao', 'poder', 'texto'];
export const PERIODOS = ['turno', 'rodada', 'cena', 'dia', 'aventura'];

const RESISTENCIAS = ['fort', 'refl', 'vont'];

/* ─── Valores por nível ──────────────────────────────────────────────────── */

/** Um valor só vale nos três níveis; a lista fica como está (vazio = não tem). */
export function porNivel(valor) {
  const lista = Array.isArray(valor) ? valor : [valor, valor, valor];
  return [0, 1, 2].map((i) => {
    const v = lista[i];
    return v === undefined || v === null || v === false ? '' : (v === true ? true : String(v));
  });
}

export const temNivel = (niveis, nivel) => {
  const v = (niveis ?? [true, true, true])[nivel];
  return !(v === undefined || v === null || v === false || v === '');
};

const numero = (valor) => {
  const texto = String(valor ?? '').trim().replace(',', '.');
  return /^[+-]?\d+(\.\d+)?$/.test(texto) ? Number(texto) : null;
};

/** Média de "2d8+3" (soma simples de dados e números); null se tiver outra coisa. */
export function mediaDaFormula(formula) {
  const texto = String(formula ?? '').toLowerCase().replace(/\[[^\]]*\]/g, '').replace(/\s+/g, '');
  if (!texto) return null;
  let total = 0;
  let resto = texto;
  while (resto) {
    const m = resto.match(/^([+-]?)(\d*d\d+|\d+(?:[.,]\d+)?)/);
    if (!m) return null;
    const sinal = m[1] === '-' ? -1 : 1;
    if (m[2].includes('d')) {
      const [qtd, faces] = m[2].split('d');
      total += sinal * (Number(qtd) || 1) * (Number(faces) + 1) / 2;
    } else total += sinal * Number(m[2].replace(',', '.'));
    resto = resto.slice(m[0].length);
  }
  return total;
}

/* ─── Bônus sempre ativos ────────────────────────────────────────────────── */

/**
 * Chaves de bônus, em "átomos": dois bônus disputam quando dividem um átomo
 * (o +2 em resistências de um e o +2 em Vontade de outro são o mesmo bônus).
 */
const MUDANCAS = {
  defesa: () => ['system.attributes.defesa.bonus', 2],
  resistencias: () => ['system.modificadores.pericias.resistencia', 2],
  'pericias': () => ['system.modificadores.pericias.geral', 2],
  'ataque': () => ['system.modificadores.ataque.geral', 2],
  'ataque.cac': () => ['system.modificadores.ataque.cac', 2],
  'ataque.ad': () => ['system.modificadores.ataque.ad', 2],
  'dano': () => ['system.modificadores.dano.geral', 2],
  'dano.cac': () => ['system.modificadores.dano.cac', 2],
  'dano.ad': () => ['system.modificadores.dano.ad', 2],
  'dano.mag': () => ['system.modificadores.dano.mag', 2],
  carga: () => ['system.attributes.carga.bonus', 2],
  vestidos: () => ['system.equipamentos.limiteVestido', 2],
  'desloc.todos': () => ['system.attributes.movement.*.bonus', 2]
};

const COMPOSTAS = {
  resistencias: RESISTENCIAS.map((p) => `pericia.${p}`),
  ataque: ['ataque.cac', 'ataque.ad'],
  dano: ['dano.cac', 'dano.ad']
};

/** Uma chave de bônus -> a mudança do efeito; null quando falta escolher. */
export function mudancaDoBonus(chave, valor, { modo } = {}) {
  const v = String(valor);
  const [grupo, alvo] = String(chave ?? '').split(/\.(.*)/s);
  if (MUDANCAS[chave]) { const [key, mode] = MUDANCAS[chave](); return { key, mode, value: v }; }
  if (!alvo) return null;
  switch (grupo) {
    case 'pericia': return { key: `system.pericias.${alvo}.bonus`, mode: 2, value: v };
    case 'atributo': return { key: `system.atributos.${alvo}.bonus`, mode: 2, value: v };
    case 'desloc': return { key: `system.attributes.movement.${alvo}.base`, mode: 5, value: v };
    case 'rd': return { key: `system.tracos.resistencias.${alvo}.bonus`, mode: 2, value: v };
    case 'sentido': return { key: 'system.attributes.sentidos.value', mode: 2, value: alvo };
    // Chave escrita à mão, para quem conhece os efeitos do sistema.
    case 'livre': return { key: alvo, mode: Number(modo ?? 2), value: v };
    default: return null;
  }
}

export const atomosDoBonus = (chave) => COMPOSTAS[chave] ?? [chave];

/** Bônus que não se somam nem se comparam por número (ver no escuro, por exemplo). */
const grandeza = (chave, valor) => (String(chave).startsWith('sentido.') ? 1 : mediaDaFormula(valor));

/* ─── Limite de parceiros (LB p. 260) ────────────────────────────────────── */

/** 1 até o 4º nível, 2 do 5º ao 16º, 3 a partir do 17º. */
export const limitePorNivel = (nivel) => (nivel >= 17 ? 3 : nivel >= 5 ? 2 : 1);

const semAcento = (texto) => String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Poderes que mexem no limite, pelo nome na ficha. */
const PODERES_DO_LIMITE = {
  'coracao grande': (nivel) => (nivel >= 11 ? 2 : 1),
  comitiva: (nivel) => (nivel >= 11 ? 2 : 1),
  'alto rei': () => 2
};

export function limiteDeParceiros({ nivel = 1, poderes = [], ajuste = 0 } = {}) {
  const fontes = [];
  for (const nome of new Set(poderes.map(semAcento))) {
    const extra = PODERES_DO_LIMITE[nome]?.(nivel);
    if (extra) fontes.push({ nome: poderes.find((p) => semAcento(p) === nome), extra });
  }
  const base = limitePorNivel(nivel);
  const total = base + fontes.reduce((s, f) => s + f.extra, 0) + (Number(ajuste) || 0);
  return { base, fontes, ajuste: Number(ajuste) || 0, total: Math.max(0, total) };
}

/**
 * Quem está dando benefício. A ordem da lista é a de prioridade; o que não cabe
 * no limite continua em cena (pode ser passado adiante), mas não dá nada.
 */
export function separarPorLimite(parceiros, limite) {
  let ocupado = 0;
  const ativos = [];
  const alemDoLimite = [];
  for (const p of parceiros) {
    if (!p.emCena || p.emprestadoPara) continue;
    if (p.contaNoLimite === false) { ativos.push(p); continue; }
    const peso = Number(p.peso) || 1;
    if (ocupado + peso <= limite) { ocupado += peso; ativos.push(p); } else alemDoLimite.push(p);
  }
  return { ativos, alemDoLimite, ocupado };
}

/* ─── Evolução por habilidade ────────────────────────────────────────────── */

/** Níveis em que cada habilidade melhora o parceiro (veterano, mestre). */
export const EVOLUCOES = {
  companheiro: [7, 15],
  montaria: [1, 11]
};

/** Nível que a habilidade já permite, ou null se ele não evolui sozinho. */
export function nivelSugerido(evolucao, { nivel = 1, poderes = [] } = {}) {
  if (evolucao === 'melhorAmigo') {
    const tem = new Set(poderes.map(semAcento));
    return tem.has('amigo mestre') ? 2 : tem.has('amigo veterano') ? 1 : 0;
  }
  const marcos = EVOLUCOES[evolucao];
  if (!marcos) return null;
  return nivel >= marcos[1] ? 2 : nivel >= marcos[0] ? 1 : 0;
}

/* ─── Limites de uso ─────────────────────────────────────────────────────── */

/**
 * Momento em que um uso foi gasto. Turno e rodada se comparam com o combate
 * atual, então "zeram" sozinhos sem ninguém gravar nada; cena, dia e aventura
 * zeram por evento (`periodosQueZeram`).
 */
export function marcaDoUso(periodo, combate) {
  if (periodo !== 'turno' && periodo !== 'rodada') return periodo;
  if (!combate?.id || !(combate.round > 0)) return null;
  const rodada = `${combate.id}:${combate.round}`;
  return periodo === 'rodada' ? rodada : `${rodada}:${combate.turn ?? 0}`;
}

/** Quantos usos restam. Sem limite (ou fora de combate, para rodada): Infinity. */
export function usosRestantes(limite, registro, combate) {
  if (!limite?.periodo) return Infinity;
  const marca = marcaDoUso(limite.periodo, combate);
  if (marca === null) return Infinity;
  const vezes = Math.max(1, Number(limite.vezes) || 1);
  return registro?.marca === marca ? Math.max(0, vezes - (registro.gastos || 0)) : vezes;
}

/** Registro depois de gastar um uso; null quando não há o que contar. */
export function gastarUso(limite, registro, combate) {
  if (!limite?.periodo) return null;
  const marca = marcaDoUso(limite.periodo, combate);
  if (marca === null) return null;
  return { marca, gastos: (registro?.marca === marca ? registro.gastos || 0 : 0) + 1 };
}

/** O que volta quando a cena acaba, quando o personagem descansa e na aventura nova. */
export const periodosQueZeram = {
  cena: ['turno', 'rodada', 'cena'],
  dia: ['turno', 'rodada', 'cena', 'dia'],
  aventura: PERIODOS
};

/** Registros que ficam depois do evento. */
export function zerarUsos(usos, evento) {
  const zeram = new Set(periodosQueZeram[evento] ?? []);
  return Object.fromEntries(Object.entries(usos ?? {})
    .filter(([, r]) => !zeram.has(PERIODOS.includes(r.marca) ? r.marca : 'rodada')));
}

export const chaveDoUso = (parceiroId, beneficioId) => `${parceiroId}-${beneficioId}`;

/* ─── Montaria ───────────────────────────────────────────────────────────── */

const FURTIVIDADE_POR_TAMANHO = { min: 5, peq: 2, med: 0, gra: -2, eno: -5, col: -10 };
const ORDEM_DE_TAMANHO = ['min', 'peq', 'med', 'gra', 'eno', 'col'];

/** Montado, vale o modificador de Furtividade do tamanho da montaria. */
export function furtividadeMontado(tamanhoCavaleiro, tamanhoMontaria) {
  return (FURTIVIDADE_POR_TAMANHO[tamanhoMontaria] ?? 0) - (FURTIVIDADE_POR_TAMANHO[tamanhoCavaleiro] ?? 0);
}

/** Só dá para montar em criatura maior que você. */
export const podeMontar = (tamanhoCavaleiro, tamanhoMontaria) =>
  ORDEM_DE_TAMANHO.indexOf(tamanhoMontaria) > ORDEM_DE_TAMANHO.indexOf(tamanhoCavaleiro || 'med');

/* ─── O que vai para a ficha ─────────────────────────────────────────────── */

/** Id estável de 16 letras a partir de um texto: o mesmo benefício, o mesmo id. */
export function idEstavel(texto) {
  const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let saida = '';
  for (let volta = 0; saida.length < 16; volta++) {
    let h = 2166136261 ^ (volta * 16777619);
    for (const c of `${volta}|${texto}`) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
    for (let i = 0; i < 5 && saida.length < 16; i++) { saida += letras[h % 62]; h = Math.floor(h / 62); }
  }
  return saida;
}

/** Resumo do conteúdo, para saber se o documento da ficha está em dia. */
export const resumoDe = (dados) => idEstavel(JSON.stringify(dados));

const ATOMOS_DE_ONDE = {
  arma: ['cac', 'dist'], cac: ['cac'], dist: ['dist'], magia: ['magia'], pericia: ['pericia'],
  atributo: ['atributo'], poder: ['poder'], consumivel: ['consumivel']
};

/** Usos do sistema (flags do efeito) para cada lugar onde a linha aparece. */
const USO_DE_ONDE = {
  arma: 'attack', cac: 'attack', dist: 'attack', magia: 'spell', pericia: 'skill',
  atributo: 'ability', poder: 'power', consumivel: 'consumable'
};

/**
 * Grupos em que duas linhas de parceiros não se somam: o mesmo tipo de bônus no
 * mesmo tipo de rolagem. A janela de uso só deixa marcar uma de cada grupo.
 */
export function gruposDaRolagem(ben) {
  if (ben.acumula) return [];
  const filtro = ben.filtro ? JSON.stringify(ben.filtro) : '';
  const chaves = (ben.mudancas ?? []).map((m) => (m.chave === 'danoDados' ? 'dano' : m.chave));
  if (porNivel(ben.custo).some((c) => numero(c) < 0)) chaves.push('custo');
  return (ATOMOS_DE_ONDE[ben.onde] ?? [ben.onde])
    .flatMap((onde) => chaves.map((chave) => `${onde}|${chave}|${filtro}`));
}

function mudancaDaRolagem({ chave, tipo }, valor) {
  const v = String(valor);
  switch (chave) {
    // "+1 dado do mesmo tipo": o sistema soma um dado igual ao da própria rolagem.
    case 'danoDados': return { key: 'dano', mode: 2, value: `${numero(v) ?? 1}d` };
    case 'dano': return { key: 'dano', mode: 2, value: tipo ? `${v}[${tipo}]` : v };
    case 'passos': return { key: 'passos', mode: 0, value: v };
    // Margem de ameaça 1 maior = o crítico começa um número antes.
    case 'margem': return { key: 'criticoM', mode: 2, value: String(-Math.abs(numero(v) ?? 0)) };
    case 'multiplicador': return { key: 'criticoX', mode: 2, value: v };
    case 'cd': return { key: 'cd', mode: 2, value: v };
    case 'ignoraRD': return { key: 'ignoraRD', mode: 2, value: v };
    case 'alcance': return { key: 'alcance', mode: 5, value: v };
    case 'condicao': return { key: 'condicao', mode: 0, value: v };
    // Rola dois dados e fica com o melhor.
    case 'melhor2': return { key: 'roll', mode: 0, value: 'kh' };
    case 'ataque': case 'roll': return { key: chave, mode: 2, value: v };
    default: return null;
  }
}

const flagsDeUso = (uso, { custo = '', aumenta = false, itens = '' } = {}) => ({
  onuse: true, durationScene: false, self: false, attack: false, skill: false, ability: false,
  power: false, spell: false, consumable: false, items: itens, aumenta, custo: String(custo ?? ''),
  [uso]: true
});

const marca = (parceiro, ben, extra = {}) => ({
  [MODULE_ID]: { [FLAG]: { id: parceiro.id, beneficio: ben?.id ?? '', ...extra } }
});

function efeitoDaRolagem(parceiro, ben, mudancas, custo, nome) {
  return {
    _id: idEstavel(`${parceiro.id}|${ben.id}`),
    name: nome,
    img: ben.img || parceiro.img,
    // Perícia e atributo sem janela não passam pelo filtro: lá só a janela marca.
    disabled: !ben.auto || ['pericia', 'atributo'].includes(ben.onde),
    transfer: false,
    changes: mudancas.map((m) => ({ ...m, priority: 20 })),
    flags: {
      tormenta20: flagsDeUso(USO_DE_ONDE[ben.onde] ?? 'attack', { custo }),
      ...marca(parceiro, ben, {
        onde: ben.onde, auto: !!ben.auto, filtro: ben.filtro ?? null, limite: ben.limite ?? null, grupos: gruposDaRolagem(ben)
      })
    }
  };
}

/** Um aprimoramento de ação, no formato dos aprimoramentos de magia. */
function efeitoDaOpcao(parceiro, ben, opcao, i, resumo) {
  const mudancas = [];
  const muda = (key, value, mode = 5) => { if (value !== undefined && value !== null && value !== '') mudancas.push({ key, mode, value: String(value), priority: 20 }); };
  if (opcao.dano) muda('dano', opcao.dano, opcao.modoDano === 'soma' ? 2 : 5);
  muda('tipoDano', opcao.tipoDano);
  muda('execucao', opcao.execucao);
  muda('alcance', opcao.alcance);
  if (opcao.area) muda('area', normalizarArea(opcao.area) || opcao.area);
  muda('duracao', opcao.duracao);
  muda('cd', opcao.cd, 2);
  muda('condicao', opcao.condicao, 0);
  // Mudanças copiadas de um aprimoramento de magia ou poder.
  for (const m of opcao.mudancas ?? []) mudancas.push({ key: m.key, mode: Number(m.mode ?? 2), value: String(m.value), priority: 20 });
  return {
    _id: idEstavel(`${parceiro.id}|${ben.id}|op${i}`),
    name: opcao.nome || resumo(opcao),
    img: ben.img || parceiro.img,
    disabled: true,
    transfer: false,
    changes: mudancas,
    flags: {
      tormenta20: flagsDeUso('self', { custo: opcao.custo ?? '', aumenta: !!opcao.aumenta }),
      ...marca(parceiro, ben, { opcao: i, exclusiva: opcao.exclusiva === false || opcao.aumenta ? '' : (opcao.grupo || 'opcao') })
    }
  };
}

function itemDaAcao(parceiro, ben, nivel, resumo) {
  const formula = porNivel(ben.formula)[nivel];
  const custo = numero(porNivel(ben.custo)[nivel]) ?? 0;
  const area = normalizarArea(ben.area);
  const efeitos = (ben.opcoes ?? [])
    .map((op, i) => ({ op, i }))
    .filter(({ op }) => nivel >= (Number(op.nivel) || 0) && nivel <= (op.ateNivel ?? 2))
    .map(({ op, i }) => efeitoDaOpcao(parceiro, ben, op, i, resumo));
  if (ben.efeito?.condicao) {
    // Condição que a ação sempre aplica: aprimoramento sem custo que já vem marcado.
    efeitos.push({
      ...efeitoDaOpcao(parceiro, ben, { condicao: ben.efeito.condicao, nome: ben.efeito.nome || ben.efeito.condicao, exclusiva: false }, 90, resumo),
      disabled: false
    });
  }
  if (ben.efeito?.mudancas?.length) {
    // Efeito para entregar a quem é ajudado (aparece no cartão para aplicar).
    efeitos.push({
      _id: idEstavel(`${parceiro.id}|${ben.id}|ef`),
      name: ben.efeito.nome || ben.nome,
      img: ben.img || parceiro.img,
      disabled: false,
      transfer: false,
      duration: ben.efeito.rodadas ? { rounds: Number(ben.efeito.rodadas) } : {},
      changes: ben.efeito.mudancas
        .map((m) => mudancaDoBonus(m.chave, m.valor)).filter(Boolean).map((m) => ({ ...m, priority: 20 })),
      flags: { tormenta20: ben.efeito.rodadas ? {} : { durationScene: true }, ...marca(parceiro, ben) }
    });
  }
  return {
    _id: idEstavel(`${parceiro.id}|${ben.id}`),
    name: ben.nome || parceiro.nome,
    type: 'poder',
    img: ben.img || parceiro.img,
    system: {
      description: { value: ben.descricao ? `<p>${ben.descricao}</p>` : '' },
      tipo: 'geral',
      subtipo: parceiro.nome,
      ativacao: { execucao: ben.execucao || 'action', custo, qtd: '', condicao: '', special: '' },
      duracao: { value: Number(ben.duracaoValor) || 0, units: ben.duracao || 'inst', special: '' },
      alcance: ben.alcance || 'none',
      area,
      efeito: ben.efeitoTexto || (ben.area && !area ? ben.area : ''),
      resistencia: ben.resistencia?.pericia
        ? { pericia: ben.resistencia.pericia, atributo: ben.resistencia.atributo || '', bonus: Number(ben.resistencia.bonus) || 0, txt: ben.resistencia.txt || '' }
        : { pericia: '', atributo: '', bonus: 0, txt: '' },
      rolls: formula
        ? [{ name: ben.tipoDano?.startsWith('cura') ? 'Cura' : 'Dano', key: 'dano0', type: 'dano', parts: [[formula, ben.tipoDano || '', '']], versatil: '', adaptavel: '' }]
        : []
    },
    effects: efeitos,
    flags: marca(parceiro, ben, { limite: ben.limite ?? null, item: true })
  };
}

/**
 * Tudo o que os parceiros em cena põem na ficha agora.
 *
 * @param {object[]} parceiros    na ordem de prioridade
 * @param {object} contexto
 * @param {number} contexto.limite
 * @param {string} contexto.tamanho          tamanho de quem é ajudado
 * @param {boolean} contexto.ginete          tem o poder Ginete
 * @param {string[]} contexto.nomesNaFicha   poderes e magias que ele já tem (sem os dos parceiros)
 * @param {Function} contexto.descrever      (beneficio, nivel, parceiro) -> texto
 * @param {Function} contexto.descreverOpcao
 * @param {Function} contexto.rotulo         (chave, dados) -> texto traduzido
 * @returns {{ efeitos, itens, poderes, ativos, alemDoLimite, perdidos }}
 */
export function planejar(parceiros, contexto = {}) {
  const {
    limite = 1, tamanho = 'med', ginete = false, nomesNaFicha = [],
    descrever = () => '', descreverOpcao = (op) => op.nome ?? '', rotulo = (k) => k
  } = contexto;
  const { ativos, alemDoLimite, ocupado } = separarPorLimite(parceiros, limite);
  const jaTem = new Set(nomesNaFicha.map(semAcento));
  const perdidos = [];

  // Os benefícios que valem agora, cada um com seu valor deste nível.
  const vigentes = ativos.flatMap((p) => (p.beneficios ?? [])
    .filter((b) => b.quando !== 'montado' || p.montado)
    .map((b) => ({ p, b, nivel: Number(p.nivel) || 0 })));

  // Melhor bônus de cada átomo. Empate: fica com quem está na frente.
  const campeao = new Map();
  const bonus = vigentes.filter(({ b }) => b.tipo === 'bonus')
    .map((v) => ({ ...v, valor: porNivel(v.b.valores)[v.nivel] }))
    .filter(({ b, valor }) => valor !== '' && mudancaDoBonus(b.chave, valor, b));
  for (const v of bonus) {
    const peso = grandeza(v.b.chave, v.valor);
    // Penalidade, fórmula que não dá para comparar e o que o autor liberou: sempre valem.
    v.livre = v.b.acumula || peso === null || peso < 0;
    v.peso = peso;
    if (v.livre) continue;
    for (const atomo of atomosDoBonus(v.b.chave)) {
      const atual = campeao.get(atomo);
      if (!atual || peso > atual.peso) campeao.set(atomo, v);
    }
  }

  const efeitos = [];
  const porParceiro = new Map();
  for (const v of bonus) {
    const atomos = atomosDoBonus(v.b.chave);
    const ganhos = v.livre ? atomos : atomos.filter((a) => campeao.get(a) === v);
    const mudancas = ganhos.length === atomos.length
      ? [mudancaDoBonus(v.b.chave, v.valor, v.b)]
      : ganhos.map((a) => mudancaDoBonus(a, v.valor, v.b));
    if (!porParceiro.has(v.p)) porParceiro.set(v.p, []);
    porParceiro.get(v.p).push(...mudancas);
    const vencedores = [...new Set(atomos.filter((a) => !ganhos.includes(a)).map((a) => campeao.get(a)))];
    for (const w of vencedores) if (w.p !== v.p) perdidos.push({ parceiro: v.p.id, beneficio: v.b.id, para: w.p.id, tudo: !ganhos.length });
  }
  for (const p of ativos) {
    const mudancas = porParceiro.get(p) ?? [];
    if (p.montaria && p.montado) {
      const furt = p.montaria.semPenalidade ? 0 : furtividadeMontado(tamanho, p.montaria.tamanho);
      if (furt) mudancas.push(mudancaDoBonus('pericia.furt', furt));
    }
    if (mudancas.length) {
      efeitos.push({
        _id: idEstavel(p.id),
        name: p.nome,
        img: p.img,
        disabled: false,
        transfer: false,
        changes: mudancas.map((m) => ({ ...m, priority: 20 })),
        // O sistema lê flags.tormenta20 de todo efeito na virada de rodada.
        flags: { tormenta20: {}, ...marca(p, null) }
      });
    }
    if (p.montaria && p.montado && !ginete) {
      const ben = { id: 'montado', onde: 'dist', auto: true, acumula: true, mudancas: [] };
      efeitos.push(efeitoDaRolagem(p, ben, [{ key: 'ataque', mode: 2, value: '-2' }], '', rotulo('PenalidadeMontado')));
    }
  }

  // Rolagens: a escolha entre parceiros é feita na janela (uma por grupo). Aqui
  // só sai o que já está coberto por um bônus sempre ativo de outro parceiro.
  for (const { p, b, nivel } of vigentes) {
    if (b.tipo !== 'rolagem') continue;
    const custo = porNivel(b.custo)[nivel];
    const mudancas = [];
    let havia = false;
    for (const m of b.mudancas ?? []) {
      const valor = porNivel(m.valores)[nivel];
      if (valor === '') continue;
      havia = true;
      const n = numero(valor);
      let final = valor;
      if (!b.acumula && n > 0 && ['ataque', 'dano'].includes(m.chave)) {
        const cobertos = (ATOMOS_DE_ONDE[b.onde] ?? []).map((o) => ({ cac: `${m.chave}.cac`, dist: `${m.chave}.ad` })[o]).filter(Boolean)
          .map((a) => campeao.get(a)).map((c) => (c && c.p !== p ? c : null));
        const c = cobertos.length && cobertos.every(Boolean) ? cobertos.reduce((x, y) => (y.peso < x.peso ? y : x)) : null;
        if (c) {
          final = String(n - c.peso);
          if (n <= c.peso) { perdidos.push({ parceiro: p.id, beneficio: b.id, para: c.p.id, tudo: true }); continue; }
        }
      }
      const mudanca = mudancaDaRolagem(m, final);
      if (mudanca) mudancas.push(mudanca);
    }
    if (!mudancas.length && (havia || custo === '')) continue;
    efeitos.push(efeitoDaRolagem(p, b, mudancas, custo, `${p.nome}: ${b.nome || descrever(b, nivel, p)}`));
  }

  // Ações iguais (o mesmo preset duas vezes): só a do parceiro de maior nível.
  const itens = [];
  const acoes = vigentes.filter(({ b, nivel }) => b.tipo === 'acao' && temNivel(b.niveis, nivel));
  for (const v of acoes) {
    const igual = (o) => v.p.preset && o.p.preset === v.p.preset && o.b.id === v.b.id;
    const melhor = acoes.filter((o) => o === v || igual(o)).reduce((x, y) => (y.nivel > x.nivel ? y : x));
    if (melhor !== v) { perdidos.push({ parceiro: v.p.id, beneficio: v.b.id, para: melhor.p.id, tudo: true }); continue; }
    itens.push(itemDaAcao(v.p, v.b, v.nivel, descreverOpcao));
  }

  // Poderes entregues. Se a ficha já tem, vale o "se já tiver" do parceiro.
  const poderes = [];
  const entregues = new Map();
  for (const { p, b, nivel } of vigentes) {
    if (b.tipo !== 'poder' || !temNivel(b.niveis, nivel) || !b.nome) continue;
    const chave = semAcento(b.nome);
    if (entregues.has(chave)) { perdidos.push({ parceiro: p.id, beneficio: b.id, para: entregues.get(chave), tudo: true }); continue; }
    entregues.set(chave, p.id);
    if (jaTem.has(chave)) {
      const mudancas = b.seTiver?.cd ? [{ key: 'cd', mode: 2, value: String(b.seTiver.cd) }] : [];
      const custo = b.seTiver?.custo ?? '';
      if (!mudancas.length && custo === '') continue;
      const uso = b.especie === 'magia' ? 'magia' : 'poder';
      const efeito = efeitoDaRolagem(p, { ...b, onde: uso, auto: true, acumula: true, limite: null, filtro: { nome: b.nome } },
        mudancas, custo, `${p.nome}: ${b.nome}`);
      efeitos.push(efeito);
      continue;
    }
    poderes.push({
      _id: idEstavel(`${p.id}|${b.id}`),
      parceiro: p, beneficio: b,
      flags: marca(p, b, { limite: b.limite ?? null, item: true })
    });
  }

  return { efeitos, itens, poderes, ativos, alemDoLimite, ocupado, perdidos };
}

/** Benefícios de um parceiro que ainda pedem uma escolha (a perícia do ajudante). */
export const escolhasPendentes = (p) => (p.beneficios ?? [])
  .filter((b) => b.tipo === 'bonus' && !mudancaDoBonus(b.chave, 1, b));

/* ─── Variante: Parceiros Vulneráveis (LB p. 262) ────────────────────────── */

export const DADOS_DO_FERIMENTO = ['d4', 'd6', 'd8'];
export const dadoDoFerimento = (p) => DADOS_DO_FERIMENTO[Number(p.nivel) || 0];

/**
 * PV que saíram por dano. Os temporários só contam quando a mudança mexe nos
 * dois (é assim que o sistema aplica dano): sozinhos, eles só acabaram.
 * Mudar o máximo junto é ajuste de ficha.
 */
export function danoSofrido(antes, mudanca) {
  if (mudanca?.value === undefined || mudanca.max !== undefined) return 0;
  const n = (v) => Number(v) || 0;
  const temporarios = mudanca.temp === undefined ? 0 : n(antes?.temp) - n(mudanca.temp);
  return Math.max(0, n(antes?.value) - n(mudanca.value) + temporarios);
}

/** Um 1 fere; outro 1, em quem já está ferido, mata. */
export function depoisDoTeste(p, resultado) {
  if (Number(resultado) !== 1) return { ferido: !!p.ferido, morto: !!p.morto, desfecho: 'ileso' };
  return p.ferido ? { ferido: true, morto: true, desfecho: 'morreu' } : { ferido: true, morto: false, desfecho: 'ferido' };
}

/** Aplica as caixas Ferido e Morto: morto está ferido e fora de cena; tirar o ferido também revive. */
export function comFerimento(p, { ferido, morto }) {
  const novo = { ...p };
  if (ferido !== undefined) { novo.ferido = !!ferido; if (!ferido) novo.morto = false; }
  if (morto !== undefined) { novo.morto = !!morto; if (morto) novo.ferido = true; }
  return novo.morto ? { ...novo, emCena: false, montado: false } : novo;
}

/** Perder companheiro animal, familiar ou montaria de classe atordoa por uma rodada (LB p. 38, 62, 84). */
export const atordoaAoMorrer = (p) => (p.tipos ?? []).some((x) => ['companheiro', 'familiar'].includes(x)) || p.evolucao === 'montaria';

/* ─── Criar e copiar ─────────────────────────────────────────────────────── */

const letra = () => Math.random().toString(36).slice(2, 10);

/** Completa um parceiro com o que faltar, sem perder nada do que veio. */
export function completarParceiro(dados = {}) {
  return {
    nome: '', img: 'icons/svg/pawprint.svg', preset: '', tipos: [], nivel: 0, emCena: false,
    montaria: null, montado: false, contaNoLimite: true, peso: 1, animal: false, notas: '',
    ...structuredClone(dados),
    id: dados.id || `p${letra()}`,
    beneficios: (dados.beneficios ?? []).map((b, i) => ({ ...structuredClone(b), id: b.id || `b${i + 1}` }))
  };
}

/** Modelo guardado: sem nada do uso em jogo. */
export function comoModelo(parceiro) {
  const { emCena, montado, emprestadoPara, emprestadoDe, ferido, morto, ...resto } = structuredClone(parceiro);
  return { ...resto, nivel: 0 };
}

/** Mudou de dono de vez: sem empréstimo e desmontado. Morto não entra em cena. */
export function paraOutroDono(parceiro, { emCena = false } = {}) {
  const { emprestadoPara, emprestadoDe, ...resto } = structuredClone(parceiro);
  return { ...resto, montado: false, emCena: emCena && !resto.morto };
}

/** Cópia que vai para outro personagem até o fim da cena. */
export function copiaEmprestada(parceiro, dono) {
  const { emprestadoPara, ...resto } = structuredClone(parceiro);
  return { ...resto, emCena: true, montado: false, emprestadoDe: dono };
}
