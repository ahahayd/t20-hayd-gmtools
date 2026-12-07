/**
 * Idades Variadas (Heróis de Arton, pp. 288-291, regra opcional). Lógica pura.
 *
 * Sete faixas etárias; "jovem" é a padrão e não muda nada. As outras mexem em
 * atributos, dão níveis extras e pedem complicações de idade. Estas regras
 * substituem os modificadores de envelhecimento do Livro Básico (p. 108).
 */

export const FAIXAS_ETARIAS = [
  {
    id: 'crianca', rotulo: 'Criança', de: 9, ate: 12, atributos: { for: -2, con: -1, sab: -1 }, niveis: 0, complicacoes: 0,
    especiais: ['Tamanho Menor: uma categoria de tamanho abaixo da raça.', 'Protegido dos Deuses: +2 na Defesa e +5 em testes de resistência.', 'Sem Origem: não recebe benefícios de origem.']
  },
  {
    id: 'adolescente', rotulo: 'Adolescente', de: 13, ate: 17, atributos: { sab: -1 }, niveis: 0, complicacoes: 0,
    especiais: ['Ímpeto Juvenil: +3 PM.', 'Origem em Construção: só um benefício de origem (ou uma perícia de classe a menos).']
  },
  { id: 'jovem', rotulo: 'Jovem', de: 18, ate: 24, atributos: {}, niveis: 0, complicacoes: 0, especiais: [] },
  {
    id: 'adulto', rotulo: 'Adulto', de: 25, ate: 39, atributos: {}, niveis: 0, complicacoes: 0, complicacoesOpcionais: 1,
    especiais: ['Já Vi Coisas (opcional): um poder geral extra, em troca de uma complicação de idade.']
  },
  {
    id: 'maduro', rotulo: 'Maduro', de: 40, ate: 59, atributos: {}, niveis: 1, complicacoes: 2,
    especiais: ['Veterano Calejado: começa com 1 nível a mais que o grupo.']
  },
  {
    id: 'velho', rotulo: 'Velho', de: 60, ate: 79, atributos: { for: -1, des: -1, con: -1 }, niveis: 2, complicacoes: 3,
    especiais: ['Ai Minhas Costas: começa com 2 níveis a mais que o grupo.', 'Não pode escolher Aumento de Atributo para Força, Destreza ou Constituição.']
  },
  {
    id: 'anciao', rotulo: 'Ancião', de: 80, ate: Infinity, atributos: { for: -2, des: -2, con: -2 }, niveis: 3, complicacoes: 4,
    especiais: ['O Inverno da Vida: começa com 3 níveis a mais que o grupo.', 'Não pode escolher Aumento de Atributo para Força, Destreza ou Constituição.']
  }
];

const LONGEVOS_X2 = /\b(an[aã]o|an[oõ]es|meio-elf|qareen)/i;
const LONGEVOS_X5 = /\b(dahllan|duende|eiradaan|elf[oa]|golem|osteon|s[aá]tir|s[ií]lfide)/i;
const CURTOS = /\b(goblin|trog)/i;

/**
 * Multiplicadores das faixas pela raça: longevos só a partir de adulto
 * (x2 ou x5); goblins e trogs em todas as faixas (x0,7).
 */
export function multiplicadorDaRaca(nomeDaRaca = '') {
  const nome = String(nomeDaRaca);
  if (CURTOS.test(nome)) return { todas: 0.7, adulto: 0.7 };
  if (/meio-elf/i.test(nome) || LONGEVOS_X2.test(nome)) return { todas: 1, adulto: 2 };
  if (LONGEVOS_X5.test(nome)) return { todas: 1, adulto: 5 };
  return { todas: 1, adulto: 1 };
}

/** Faixa etária de uma idade em anos, para a raça. */
export function faixaPorIdade(anos, nomeDaRaca = '', regra = 'hda') {
  const idade = Number(anos);
  if (!Number.isFinite(idade) || idade <= 0) return null;
  if (regra === 'lb') {
    const mult = multiplicadorLB(nomeDaRaca);
    let escolhida = FAIXAS_LB[0];
    for (const f of FAIXAS_LB) if (idade >= f.de * mult) escolhida = f;
    return escolhida.id;
  }
  const { todas, adulto } = multiplicadorDaRaca(nomeDaRaca);
  const limite = (f) => (['adulto', 'maduro', 'velho', 'anciao'].includes(f.id) ? f.de * adulto : f.de * todas);
  let escolhida = FAIXAS_ETARIAS[0];
  for (const f of FAIXAS_ETARIAS) if (idade >= Math.round(limite(f))) escolhida = f;
  return escolhida.id;
}

/**
 * Envelhecimento do Livro Básico (p. 108), a alternativa às Idades Variadas:
 * só troca atributos físicos por mentais, sem complicações nem níveis extras.
 * Os modificadores são cumulativos (velho = For/Des/Con −3, Int/Sab/Car +2).
 */
export const FAIXAS_LB = [
  { id: 'jovem', rotulo: 'Jovem', de: 0, ate: 44, atributos: {}, niveis: 0, complicacoes: 0, especiais: [] },
  {
    id: 'maduro', rotulo: 'Maduro', de: 45, ate: 69, atributos: { for: -1, des: -1, con: -1, int: 1, sab: 1, car: 1 },
    niveis: 0, complicacoes: 0, especiais: ['Envelhecimento (Livro Básico, p. 108).']
  },
  {
    id: 'velho', rotulo: 'Velho', de: 70, ate: Infinity, atributos: { for: -3, des: -3, con: -3, int: 2, sab: 2, car: 2 },
    niveis: 0, complicacoes: 0, especiais: ['Envelhecimento (Livro Básico, p. 108). Longevidade máxima: 70 + 2d20 anos.']
  }
];

/** Regras de idade: 'hda' (Idades Variadas, Heróis de Arton) ou 'lb' (Envelhecimento, Livro Básico). */
export const faixasDaRegra = (regra = 'hda') => (regra === 'lb' ? FAIXAS_LB : FAIXAS_ETARIAS);

/** Raças longevas do Livro Básico (p. 108): categorias de envelhecimento x2 ou x5. */
function multiplicadorLB(nomeDaRaca = '') {
  const nome = String(nomeDaRaca);
  if (/\b(an[aã]o|an[oõ]es|qareen)/i.test(nome)) return 2;
  if (/\b(dahllan|elf[oa]s?\b|golem|osteon|s[ií]lfide)/i.test(nome) && !/meio-elf/i.test(nome)) return 5;
  return 1;
}

export function faixa(id, regra = 'hda') {
  const lista = faixasDaRegra(regra);
  return lista.find((f) => f.id === id) ?? lista.find((f) => f.id === 'jovem');
}

const M = (key, value) => ({ key, mode: 2, value: String(value), priority: 20 });
const pericia = (chave, valor) => M(`system.pericias.${chave}.bonus`, valor);

/** Complicações de idade (HdA pp. 290-291). `mudancas` quando o sistema dá conta; o resto fica na descrição. */
export const COMPLICACOES_IDADE = [
  { id: 'abatido', nome: 'Abatido', texto: '−2 PV por nível.', mudancas: [M('system.attributes.pv.bonus.nivel', -2)] },
  { id: 'catarata', nome: 'Catarata', texto: '−5 em Percepção e Pontaria.', mudancas: [pericia('perc', -5), pericia('pont', -5)] },
  { id: 'dedos', nome: 'Dedos Trêmulos', texto: '−2 em Luta e Pontaria; ao usar um item empunhado, 1 no 1d4 derruba o item.', mudancas: [pericia('luta', -2), pericia('pont', -2)] },
  { id: 'definhamento', nome: 'Definhamento', texto: '−5 em Fortitude e em testes de manobras de combate.', mudancas: [pericia('fort', -5)] },
  { id: 'desatento', nome: 'Desatento', texto: 'Na primeira rodada de cenas de ação, resultado ímpar num dado: surpreendido.', mudancas: [] },
  { id: 'devagar', nome: '"Devagar, Jovem!"', texto: '−3m de deslocamento; não pode correr nem fazer investidas.', mudancas: [M('system.attributes.movement.walk.bonus', -3)] },
  { id: 'gota', nome: 'Gota', texto: 'Ao testar Destreza ou perícias de Destreza, perde 1d6 PV (só recupera com descanso).', mudancas: [] },
  { id: 'juntas', nome: 'Juntas Duras', texto: '−5 em Acrobacia e Reflexos.', mudancas: [pericia('acro', -5), pericia('refl', -5)] },
  { id: 'melancolico', nome: 'Melancólico', texto: '−1 PM por nível.', mudancas: [M('system.attributes.pm.bonus.nivel', -1)] },
  { id: 'memorias', nome: 'Memórias Tristes', texto: 'No 1 natural de qualquer teste: pasmo por 1 rodada e frustrado até o fim do dia.', mudancas: [] },
  { id: 'meuTempo', nome: '"No Meu Tempo..."', texto: '−5 em Intuição e Vontade.', mudancas: [pericia('intu', -5), pericia('vont', -5)] },
  { id: 'pulmao', nome: 'Pulmão Ruim', texto: 'Testes de Fortitude para não ficar fatigado desde a primeira rodada ao correr ou prender o fôlego; fica fatigado ao fazer investida.', mudancas: [] },
  {
    id: 'rabugento', nome: 'Rabugento', texto: '−5 em testes de Carisma e perícias de Carisma, exceto Intimidação.',
    mudancas: [M('system.modificadores.atributos.car', -5), pericia('adles', -5), pericia('atua', -5), pericia('dipl', -5), pericia('enga', -5), pericia('joga', -5)]
  },
  { id: 'recurvado', nome: 'Recurvado', texto: 'Conta como um tamanho menor para alcance natural, manobras e armas que empunha.', mudancas: [] },
  { id: 'sono', nome: 'Sono Ruim', texto: 'Recuperação de PV e PM no descanso sempre uma categoria pior.', mudancas: [] },
  { id: 'teimoso', nome: 'Teimoso', texto: 'Ao falhar num teste que pode repetir, é obrigado a tentar ao menos mais uma vez.', mudancas: [] },
  { id: 'tosse', nome: 'Tosse', texto: 'Ação: 1 no 1d6 no início da rodada, atordoado por 1 rodada. Interpretação: 1 no 1d6 em perícia de Carisma, −5 no teste.', mudancas: [] },
  { id: 'turrao', nome: 'Turrão', texto: 'Não soma metade do nível em perícias não treinadas.', mudancas: [] },
  { id: 'ferida', nome: 'Velha Ferida', texto: 'Ao sofrer acerto crítico, o multiplicador aumenta em +1 e fica fraco (cumulativo).', mudancas: [] }
];

/** Quantas complicações de idade a faixa pede (adulto: só se quiser o poder extra). */
export function complicacoesExigidas(idFaixa, jaViCoisas = false, regra = 'hda') {
  const f = faixa(idFaixa, regra);
  return f.complicacoes + (jaViCoisas ? (f.complicacoesOpcionais ?? 0) : 0);
}

const TAMANHOS = ['min', 'peq', 'med', 'gra', 'eno', 'col'];

/** Efeitos ativos da faixa e das complicações escolhidas. */
export function efeitosDaIdade({ faixaId, complicacoes = [], tamanho = 'med', regra = 'hda' }) {
  const f = faixa(faixaId, regra);
  // Livro Básico: só os atributos; complicações de idade não existem nessa regra.
  if (regra === 'lb') complicacoes = [];
  const efeitos = [];
  const mudancas = Object.entries(f.atributos).map(([atr, v]) => M(`system.atributos.${atr}.value`, v));
  if (f.id === 'crianca') {
    mudancas.push(M('system.attributes.defesa.bonus', 2), M('system.modificadores.pericias.resistencia', 5));
    const menor = TAMANHOS[Math.max(0, TAMANHOS.indexOf(tamanho) - 1)];
    if (menor && menor !== tamanho) mudancas.push({ key: 'system.tracos.tamanho', mode: 5, value: menor, priority: 30 });
  }
  if (f.id === 'adolescente') mudancas.push(M('system.attributes.pm.bonus.total', 3));
  if (f.id !== 'jovem') {
    efeitos.push({
      name: `Idade: ${f.rotulo}`,
      img: 'icons/svg/clockwork.svg',
      description: f.especiais.map((s) => `<p>${s}</p>`).join(''),
      changes: mudancas,
      flags: { 't20-hayd-gmtools': { idade: f.id } }
    });
  }
  for (const id of complicacoes) {
    const c = COMPLICACOES_IDADE.find((x) => x.id === id);
    if (!c) continue;
    efeitos.push({
      name: `Complicação de idade: ${c.nome}`,
      img: 'icons/svg/bones.svg',
      description: `<p>${c.texto}</p>`,
      changes: c.mudancas,
      flags: { 't20-hayd-gmtools': { complicacaoIdade: c.id } }
    });
  }
  return efeitos;
}
