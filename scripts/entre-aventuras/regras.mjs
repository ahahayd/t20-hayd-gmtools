/**
 * Tempo entre aventuras: contas puras (sem Foundry), testadas em Node.
 * Livro Básico p. 276 a 279; Ofício p. 121; dinheiro inicial p. 140.
 */

export const MODULE_ID = 't20-hayd-gmtools';

/** Quanto tempo uma ação ocupa. O mês de jogo tem 4 semanas de trabalho. */
export const DURACOES = {
  mes: { nome: 'Um mês', curto: 'Mês', meses: 1, dias: 30 },
  estacao: { nome: 'Uma estação', curto: 'Estação', meses: 3, dias: 90 },
  ano: { nome: 'Um ano', curto: 'Ano', meses: 12, dias: 360 }
};
export const SEMANAS_POR_MES = 4;

export const meioNivel = (nivel) => Math.floor((Number(nivel) || 0) / 2);

/* ─── Trabalho ───────────────────────────────────────────────────────────── */

export const CD_SUSTENTO = 15;
export const CD_APRESENTACAO = 20;

/** T$ 1 por semana, mais T$ 1 por ponto acima da CD. */
export const ganhoDeSustento = (total, cd = CD_SUSTENTO) => (total >= cd ? 1 + (total - cd) : 0);

/** Atuação: T$ 1d6, mais 1d6 para cada 5 pontos acima da CD. */
export const dadosDaApresentacao = (total, cd = CD_APRESENTACAO) => (total >= cd ? 1 + Math.floor((total - cd) / 5) : 0);

/**
 * Quantos testes de sustento cabem no período e quantas semanas cada um vale.
 * `por`: 'semana' (um teste por semana) ou 'mes' (um teste vale as 4 semanas).
 * Em períodos longos é sempre um por mês, senão um ano pediria 48 rolagens.
 */
export function testesDeSustento(duracao, por = 'semana') {
  const { meses } = DURACOES[duracao] ?? DURACOES.mes;
  if (meses > 1 || por === 'mes') return { testes: meses, semanas: SEMANAS_POR_MES };
  return { testes: SEMANAS_POR_MES, semanas: 1 };
}

export const TIPOS_FABRICAR = {
  consumivel: { nome: 'Consumível', dias: 1 },
  comum: { nome: 'Não consumível comum', dias: 7 },
  especial: { nome: 'Superior ou mágico', dias: 30 }
};

/**
 * Um lote de fabricação: `testes` itens (ou pares, no caso do consumível feito
 * em dobro). `cabem` é quantos testes o período comporta.
 */
export function planoDeFabricar({ tipo = 'comum', preco = 0, quantidade = 1, dobro = false, genio = false, celeridade = false, dias = 30, ajudas = 0 }) {
  const base = TIPOS_FABRICAR[tipo] ?? TIPOS_FABRICAR.comum;
  const porItem = tipo === 'especial' && genio ? 7 : base.dias;
  const emDobro = dobro && tipo === 'consumivel';
  // Quem ajuda soma o próprio tempo ao do artesão.
  const vagas = Math.max(0, Math.floor((dias * (1 + ajudas)) / porItem) * (celeridade ? 2 : 1));
  const testes = Math.max(1, Math.trunc(Number(quantidade) || 1));
  const unidades = testes * (emDobro ? 2 : 1);
  const lotes = celeridade ? Math.ceil(testes / 2) : testes;
  return {
    testes, unidades, cabem: vagas, passou: testes > vagas,
    dias: Math.ceil((lotes * porItem) / (1 + ajudas)), penalidade: emDobro ? -5 : 0,
    custo: Math.round(((Number(preco) || 0) / 3) * unidades * 10) / 10
  };
}

/* ─── Treinamento ────────────────────────────────────────────────────────── */

export const BENEFICIOS = ['pv', 'pm', 'habilidade', 'pericias'];

/** Os benefícios que ainda dá para receber: um de cada, e perícias só com o próximo nível par. */
export function beneficiosLivres(nivel, recebidos = []) {
  return BENEFICIOS.filter((b) => !recebidos.includes(b) && (b !== 'pericias' || (nivel + 1) % 2 === 0));
}

export const cdDeTreino = (nivel, base = 10) => base + meioNivel(nivel);
export const custoDoTreino = (nivel) => 100 * nivel;

/* ─── Busca ──────────────────────────────────────────────────────────────── */

/** Tabela 6-6: 2d12 → perícia do terceiro desafio. */
export const DESAFIOS = {
  2: ['mist', 'Decifrar uma runa'], 3: ['ades', 'Acalmar uma fera'], 4: ['conh', 'Traduzir um texto antigo'],
  5: ['enga', 'Participar de uma intriga'], 6: ['cura', 'Tratar um veneno'], 7: ['inic', 'Perseguir um bandido'],
  8: ['inti', 'Negociar com um criminoso'], 9: ['inve', 'Descobrir uma localização'], 10: ['refl', 'Evitar um desmoronamento'],
  11: ['atle', 'Escalar um penhasco'], 12: ['perc', 'Evitar uma emboscada'], 13: ['sobr', 'Atravessar os ermos'],
  14: ['fort', 'Tolerar clima ruim'], 15: ['dipl', 'Negociar com um mercador'], 16: ['furt', 'Infiltrar-se num lugar'],
  17: ['acro', 'Atravessar uma ravina'], 18: ['intu', 'Elucidar um enigma'], 19: ['vont', 'Resistir a uma maldição'],
  20: ['luta', 'Defender-se de um monstro'], 21: ['joga', 'Apostar com as fadas'], 22: ['nobr', 'Participar de um baile'],
  23: ['reli', 'Entender um presságio'], 24: ['guer', 'Atravessar um campo de batalha']
};

export const cdDaBusca = (nivel, ousada = false, base = 20) => base + meioNivel(nivel) + (ousada ? 5 : 0);

/** Tabela 6-7: o que a quantidade de sucessos dá. */
export function consequenciaDaBusca(sucessos, ousada = false) {
  const recompensas = sucessos >= 3 ? 2 : sucessos === 2 ? 1 : 0;
  return {
    consegue: sucessos >= 2,
    castigos: sucessos <= 0 ? 1 : 0,
    recompensas: recompensas + (ousada && recompensas ? 1 : 0)
  };
}

export const RECOMPENSAS = [null, 'riqueza', 'favor', 'item', 'informacao', 'tesouro', 'poder'];
export const CASTIGOS = [null, 'ruina-menor', 'abalo', 'complicacao', 'ferimento', 'maldicao', 'ruina-maior'];
export const MALDICOES = ['debilidade', 'doenca', 'fraqueza', 'isolamento'];

/** Tabela 3-1: dinheiro inicial por nível (no 1º, 4d6: vale a média). */
const DINHEIRO = [0, 14, 300, 600, 1000, 2000, 3000, 5000, 7000, 10000, 13000, 19000, 27000, 36000, 49000, 66000, 88000, 110000, 150000, 200000, 260000];
export const dinheiroInicial = (nivel) => DINHEIRO[Math.min(20, Math.max(1, Math.trunc(nivel) || 1))];
export const valorDaRuina = (nivel, maior = false) => Math.floor(dinheiroInicial(nivel) / (maior ? 2 : 4));

/* ─── Custo de vida ──────────────────────────────────────────────────────── */

export const PADROES = {
  pobre: { nome: 'Pobre', custo: 10, descanso: 'ruim' },
  medio: { nome: 'Médio', custo: 50, descanso: 'normal' },
  rico: { nome: 'Rico', custo: 100, descanso: 'confortável' },
  luxuoso: { nome: 'Luxuoso', custo: 200, descanso: 'luxuosa' }
};

/* ─── Bases, domínios e negócios ─────────────────────────────────────────── */

/** Bônus de estruturas não se somam: vale o maior. */
export const melhorBonus = (lista) => lista.reduce((m, b) => (b && b.valor > (m?.valor ?? 0) ? b : m), null);

/* ─── Carteira ───────────────────────────────────────────────────────────── */

const VALOR = { tc: 1, tp: 10, to: 100, tl: 1000 };
const MOEDAS = ['tc', 'tp', 'to', 'tl'];
const limpa = (d) => Object.fromEntries(MOEDAS.map((m) => [m, Number(d?.[m]) || 0]));

/** Tudo que há na carteira, em T$. */
export const totalEmTS = (d) => MOEDAS.reduce((s, m) => s + limpa(d)[m] * VALOR[m], 0) / 10;

/**
 * Paga `valor` em T$: gasta primeiro as moedas menores e troca uma maior se
 * faltar. Devolve a carteira nova, ou null se não houver saldo.
 */
export function pagar(d, valor) {
  const c = limpa(d);
  let resta = Math.round(valor * 10);
  if (resta <= 0) return c;
  if (Math.round(totalEmTS(c) * 10) < resta) return null;
  for (const m of MOEDAS) {
    const usa = Math.min(Math.floor(c[m]), Math.floor(resta / VALOR[m]));
    c[m] -= usa;
    resta -= usa * VALOR[m];
  }
  if (resta > 0) {
    // As menores acabaram antes de fechar a conta: quebra a primeira que cobre o resto.
    const maior = MOEDAS.find((m) => c[m] >= 1 && VALOR[m] >= resta);
    if (!maior) return null;
    c[maior] -= 1;
    let troco = VALOR[maior] - resta;
    for (const m of ['to', 'tp', 'tc']) { c[m] += Math.floor(troco / VALOR[m]); troco %= VALOR[m]; }
  }
  return c;
}

export const dinheiro = (valor, moeda = 'tp') => {
  const n = Number(valor).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  return moeda === 'to' ? `TO ${n}` : `T$ ${n}`;
};

/**
 * Tira `cobre` de uma bolsa, até onde ela tem; negativo devolve. O ouro, a
 * prata e o cobre se redistribuem; a platina só é trocada se faltar.
 */
export function tirarDoCaixa(bolsa, cobre) {
  const n = (m) => Math.max(0, Number(bolsa?.[m]) || 0);
  const soltas = Math.round(n('to') * 100 + n('tp') * 10 + n('tc'));
  const pago = Math.min(Math.round(cobre), soltas + n('tl') * 1000);
  if (cobre < 0) return { pago, moedas: { tl: n('tl'), to: n('to') + Math.floor(-pago / 100), tp: n('tp') + Math.floor((-pago % 100) / 10), tc: n('tc') + (-pago % 10) } };
  let tl = n('tl');
  let resto = soltas - pago;
  if (resto < 0) { const trocar = Math.ceil(-resto / 1000); tl -= trocar; resto += trocar * 1000; }
  return { pago, moedas: { tl, to: Math.floor(resto / 100), tp: Math.floor((resto % 100) / 10), tc: resto % 10 } };
}
