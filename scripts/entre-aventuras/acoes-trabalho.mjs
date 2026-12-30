/** Trabalho: sustento, apresentações e fabricação. Livro Básico p. 121, 276 e 277. */
import { atualizarCartao } from './cartao.mjs';
import { contexto } from './contexto.mjs';
import { gravarSlot, periodo } from './estado.mjs';
import { registrarAcao } from './registro-acoes.mjs';
import {
  CD_APRESENTACAO, CD_SUSTENTO, dadosDaApresentacao, diasDeFabricar, dinheiro, ganhoDeSustento, testesDeSustento
} from './regras.mjs';
import { ATRIBUTOS, melhorAtributo, plural, rotuloAtributo } from './texto.mjs';

const SEM_INSTRUMENTOS = { rotulo: 'Sem instrumentos', valor: -5 };
const instrumentos = { id: 'instrumentos', tipo: 'caixa', padrao: true, rotulo: 'Tenho os instrumentos do ofício', dica: 'Sem eles, −5 no teste.' };
const LUGARES = [['aldeia', 'Aldeia', 10], ['vila', 'Vila', 5], ['cidade', 'Cidade', 2]];

/* ─── Sustento ───────────────────────────────────────────────────────────── */

const PUNGA = 'ladi', LEITE = 'enga';
/** De um dia: Punguista e Tirar Leite de Pedra. */
const rapido = (ctx) => ctx.op.forma === PUNGA || ctx.op.forma === LEITE;
const ehOficio = (ctx) => ctx.oficios().includes(ctx.op.forma);
const moedaDe = (ctx) => (ehOficio(ctx) && ctx.op.abaco ? 'to' : 'tp');
const temAbaco = (ctx) => !!ctx.item(/abaco/) && ctx.treinado('conh');

function formasDeSustento(ctx) {
  const formas = ctx.oficios().map((k) => ({ valor: k, rotulo: ctx.pericia(k) }));
  if (ctx.poder(/^punguista/)) formas.push({ valor: PUNGA, rotulo: 'Ladinagem (Punguista)' });
  if (ctx.poder(/tirar leite de pedra/)) formas.push({ valor: LEITE, rotulo: 'Enganação (Tirar Leite de Pedra)' });
  const vara = ctx.item(/vara de pesca/);
  for (const k of ['ades', 'cura', 'sobr']) {
    if (ctx.ajustes.outras || (k === 'sobr' && vara)) formas.push({ valor: k, rotulo: ctx.pericia(k) + (k === 'sobr' && vara ? ' (vara de pesca)' : '') });
  }
  formas.push({ valor: 'atributo', rotulo: 'Sem treinamento (teste de atributo)' });
  return formas;
}

registrarAcao({
  paga: true, id: 'sustento', categoria: 'trabalho', ordem: 10, nome: 'Trabalhar', icone: 'fa-solid fa-hammer',
  deUmaVez: true,
  resumo: 'Ganha dinheiro com um ofício ou outra perícia.',
  regra: 'Cada teste contra CD 15 rende T$ 1, mais T$ 1 por ponto acima da CD, por semana de trabalho. Com um ábaco e treinamento em Conhecimento, o Ofício paga em TO no lugar de T$. Punguista e Tirar Leite de Pedra levam só um dia por teste.',
  fonte: 'Livro Básico, p. 121 e 276; Heróis de Arton (ábaco)',
  ajustes: [
    { id: 'por', tipo: 'select', padrao: 'semana', rotulo: 'Testes no mês', opcoes: [{ valor: 'semana', rotulo: 'Um por semana (4)' }, { valor: 'mes', rotulo: 'Um só, valendo as 4 semanas' }] },
    { id: 'cd', tipo: 'numero', padrao: CD_SUSTENTO, min: 1, rotulo: 'CD do sustento' },
    { id: 'outras', tipo: 'caixa', padrao: false, rotulo: 'Aceitar Adestramento, Cura e Sobrevivência', dica: 'O livro deixa a critério do Mestre.' },
    { id: 'golpes', tipo: 'numero', padrao: 4, min: 1, max: 30, rotulo: 'Golpes de um dia por mês', dica: 'Limite para Punguista e Tirar Leite de Pedra, que levam um dia por teste.' }
  ],
  campos(ctx) {
    const { op } = ctx;
    const campos = [{ id: 'forma', tipo: 'select', largo: true, rotulo: 'Como trabalha', opcoes: formasDeSustento(ctx), padrao: formasDeSustento(ctx)[0].valor }];
    if (op.forma === 'atributo') campos.push({ id: 'atributo', tipo: 'select', rotulo: 'Atributo', padrao: melhorAtributo(ctx.ator), opcoes: ATRIBUTOS.map((a) => ({ valor: a, rotulo: rotuloAtributo(a) })) });
    if (ehOficio(ctx)) {
      campos.push(instrumentos);
      if (temAbaco(ctx) || (ctx.mestre && op.abaco)) campos.push({ id: 'abaco', tipo: 'caixa', padrao: temAbaco(ctx), rotulo: 'Usar o ábaco: recebe em TO' });
      else if (ctx.item(/abaco/)) campos.push({ id: 'semAbaco', tipo: 'aviso', texto: 'O ábaco só funciona para quem é treinado em Conhecimento.' });
    }
    if (rapido(ctx)) campos.push({ id: 'vezes', tipo: 'numero', padrao: 1, min: 1, max: ctx.ajustes.golpes * ctx.meses, rotulo: 'Quantos golpes', dica: 'Um dia cada.' });
    if (op.forma === LEITE) campos.push({ id: 'lugar', tipo: 'select', rotulo: 'Onde', padrao: 'vila', opcoes: LUGARES.map(([valor, rotulo, b]) => ({ valor, rotulo: `${rotulo} (+${b})` })) });
    return campos;
  },
  testes(ctx) {
    const { op, ajustes } = ctx;
    const n = rapido(ctx) ? { testes: op.vezes, semanas: 1 } : testesDeSustento(ctx.duracao, ajustes.por);
    const bonus = [];
    if (ehOficio(ctx) && !op.instrumentos) bonus.push(SEM_INSTRUMENTOS);
    if (op.forma === LEITE) { const [, nome, v] = LUGARES.find(([l]) => l === op.lugar) ?? LUGARES[1]; bonus.push({ rotulo: nome, valor: v }); }
    return Array.from({ length: n.testes }, (_, i) => ({
      id: `s${i}`, rotulo: rapido(ctx) ? `${i + 1}º golpe` : n.semanas > 1 ? `${i + 1}º mês` : `${i + 1}ª semana`,
      dia: rapido(ctx) ? i + 1 : (i + 1) * 7 * n.semanas, tipo: op.forma === 'atributo' ? 'atributo' : 'pericia',
      chave: op.forma === 'atributo' ? op.atributo : op.forma, cd: ajustes.cd, bonus, semanas: n.semanas
    }));
  },
  aoTestar(ctx, r) {
    // Desmascarado: não importa o total.
    if (r.d === 1 && ctx.op.forma === LEITE) r.ok = false;
    r.valor = !r.ok ? 0 : ganhoDeSustento(r.total, r.cd) * (ctx.teste.semanas ?? 1) * (ctx.op.forma === PUNGA ? 2 : 1);
    r.nota = r.valor ? dinheiro(r.valor, moedaDe(ctx)) : 'nada';
    if (!r.ok && ctx.op.forma === PUNGA) r.nota = 'problemas com a lei';
    if (r.d === 1 && ctx.op.forma === LEITE) r.nota = 'desmascarado';
  },
  parou: (ctx) => ctx.op.forma === LEITE && ctx.res.some((r) => !r.ok),
  async concluir(ctx, ap) {
    const total = ctx.res.reduce((s, r) => s + (r.valor ?? 0), 0);
    const moeda = moedaDe(ctx);
    const ganho = await ap.ganhar(total, moeda);
    const falhas = ctx.res.filter((r) => !r.ok).length;
    const linhas = [];
    if (ctx.op.forma === PUNGA && falhas) linhas.push(`${plural(falhas, 'golpe falhou', 'golpes falharam')}: pode haver problemas com a lei, a critério do Mestre.`);
    if (ctx.op.forma === LEITE && falhas) linhas.push(ctx.res.some((r) => r.d === 1) ? 'Foi desmascarado pela população.' : 'Não pode tentar de novo na mesma comunidade durante um mês.');
    return { tom: total ? 'bom' : 'neutro', titulo: ganho ? `Ganhou ${ganho}` : 'Não ganhou nada', linhas };
  },
  escolha: (ctx) => (ctx.op.forma === 'atributo' ? rotuloAtributo(ctx.op.atributo) : ctx.pericia(ctx.op.forma)) + (moedaDe(ctx) === 'to' ? ', em TO' : '')
});

/* ─── Apresentações ──────────────────────────────────────────────────────── */

registrarAcao({
  paga: true, id: 'apresentacao', categoria: 'trabalho', ordem: 11, nome: 'Apresentar-se', icone: 'fa-solid fa-masks-theater',
  deUmaVez: true,
  resumo: 'Vive da própria arte, com testes de Atuação.',
  regra: 'Cada apresentação leva um dia: Atuação contra CD 20 rende T$ 1d6, mais 1d6 para cada 5 pontos acima da CD. O Mestre pode dar metade num lugar inadequado ou o dobro num especialmente bom.',
  fonte: 'Livro Básico, Atuação',
  ajustes: [
    { id: 'vezes', tipo: 'numero', padrao: 4, min: 1, max: 30, rotulo: 'Apresentações por mês' },
    { id: 'cd', tipo: 'numero', padrao: CD_APRESENTACAO, min: 1, rotulo: 'CD da apresentação' }
  ],
  trocavel: true,
  exige: (ctx) => (ctx.treinado('atua') ? null : 'Treinamento em Atuação'),
  campos: (ctx) => [
    { id: 'vezes', tipo: 'numero', padrao: ctx.ajustes.vezes, min: 1, max: ctx.ajustes.vezes * ctx.meses, rotulo: 'Quantas apresentações', dica: 'Um dia cada.' },
    { id: 'lugar', tipo: 'select', mestre: true, padrao: 'normal', rotulo: 'O lugar (Mestre)', opcoes: [{ valor: 'ruim', rotulo: 'Inadequado (metade)' }, { valor: 'normal', rotulo: 'Comum' }, { valor: 'bom', rotulo: 'Ideal (dobro)' }] }
  ],
  testes: (ctx) => Array.from({ length: ctx.op.vezes }, (_, i) => ({ id: `n${i}`, rotulo: `${i + 1}ª noite`, dia: i + 1, tipo: 'pericia', chave: 'atua', cd: ctx.ajustes.cd, bonus: [] })),
  async aoTestar(ctx, r) {
    const dados = dadosDaApresentacao(r.total, r.cd);
    const vezes = { ruim: 0.5, normal: 1, bom: 2 }[ctx.op.lugar] ?? 1;
    r.valor = dados ? Math.floor((await ctx.rolar(`${dados}d6`, 'Apresentação')).total * vezes) : 0;
    r.nota = r.valor ? `${dados}d6: ${dinheiro(r.valor)}` : 'nada';
  },
  async concluir(ctx, ap) {
    const total = ctx.res.reduce((s, r) => s + (r.valor ?? 0), 0);
    const ganho = await ap.ganhar(total);
    return { tom: ganho ? 'bom' : 'neutro', titulo: ganho ? `Ganhou ${ganho}` : total ? 'Não ganhou nada' : 'O público não gostou', linhas: [] };
  },
  escolha: (ctx) => plural(ctx.op.vezes, 'noite', 'noites')
});

/* ─── Fabricar ───────────────────────────────────────────────────────────── */

/** O planejador de construção do T20 Hayd Loja, se ela estiver ligada. */
const lojaAtiva = () => { const m = game.modules.get('t20-hayd-loja'); return m?.active && m.api?.abrirConstrucao ? m.api : null; };
const obrasDe = (ctx) => ctx.dados.construcoes ?? [];
const diasUsados = (ctx) => Math.round(obrasDe(ctx).reduce((s, c) => s + (Number(c.dias) || 0), 0) * 10) / 10;
const ajudantes = (ctx) => ctx.ajudas().filter((a) => a.em === 'fabricar').length;
const diasNoTotal = (ctx) => diasDeFabricar(ctx.dias, ajudantes(ctx));
const emDias = (n) => plural(Number(n).toLocaleString('pt-BR'), 'dia', 'dias');
/** "3 Bálsamo restaurador, 1 Adaga", somando o que saiu de cada construção. */
function feitosDe(ctx) {
  const soma = new Map();
  for (const i of obrasDe(ctx).flatMap((c) => c.itens ?? [])) if (i.prontas > 0) soma.set(i.nome, (soma.get(i.nome) ?? 0) + i.prontas);
  return [...soma].map(([nome, n]) => `${n} ${nome}`).join(', ');
}

registrarAcao({
  id: 'fabricar', categoria: 'trabalho', ordem: 12, nome: 'Fabricar', icone: 'fa-solid fa-screwdriver-wrench',
  porFora: true, aberta: () => !!lojaAtiva(),
  resumo: 'Faz itens pagando um terço do preço.',
  regra: 'A matéria-prima custa um terço do preço. Um consumível leva um dia, um item comum uma semana e um superior ou mágico um mês. CD 15 para itens simples, 20 para complexos; com −5, dá para fazer dois consumíveis de cada vez.',
  fonte: 'Livro Básico, p. 121 e 276',
  trocavel: true,
  exige: (ctx) => (ctx.oficios().length ? null : 'Treinamento em um Ofício'),
  campos: (ctx) => [{ id: 'onde', tipo: 'aviso', texto: lojaAtiva()
    ? 'A fabricação é feita no planejador de construção do T20 Hayd Loja: monte a lista com quantos itens quiser, ajuste a perícia e a CD de cada um e role os testes por lá. Quando terminar, volte aqui e conclua.'
    : `O planejador de fabricação fica no T20 Hayd Loja, que não está ativo. Façam os testes por fora, dentro de ${emDias(diasNoTotal(ctx))} de trabalho, e acertem os itens e o dinheiro na ficha.` }],
  conta(ctx) {
    const usados = diasUsados(ctx);
    return [{ rotulo: 'Tempo', valor: emDias(diasNoTotal(ctx)) }, ...(usados ? [{ rotulo: 'Usado', valor: emDias(usados) }] : [])];
  },
  atalhos: (ctx) => (lojaAtiva() && ctx.ator.isOwner ? [{
    id: 'loja', icone: 'fa-solid fa-hammer', rotulo: 'Planejar construção', confirma: true,
    fazer: () => lojaAtiva().abrirConstrucao(ctx.ator, { dias: diasDeFabricar(ctx.dias, ajudantes(ctx), diasUsados(ctx)), nome: ctx.periodo?.nome ?? '', periodo: ctx.periodo?.id, slot: ctx.slot })
  }] : []),
  async concluir(ctx) {
    const feitos = feitosDe(ctx);
    const usados = diasUsados(ctx);
    if (obrasDe(ctx).length) return { tom: feitos ? 'bom' : 'ruim', titulo: feitos ? `Fabricou ${feitos}` : 'Nada ficou pronto', linhas: [`Trabalhou ${usados.toLocaleString('pt-BR')} de ${emDias(diasNoTotal(ctx))}.`] };
    return { tom: 'neutro', titulo: 'Dedicou o tempo à fabricação', linhas: [] };
  },
  escolha: (ctx) => feitosDe(ctx) || `${emDias(diasNoTotal(ctx))} de trabalho`
});

/** A Loja avisa cada construção terminada: o que ficou pronto e os dias entram na ação do personagem. */
export async function anotarConstrucao({ ator, limite, itens = [], dias = 0 }) {
  if (!ator?.isOwner || !limite?.slot || limite.periodo !== periodo()?.id) return;
  const ctx = contexto(ator, limite.slot);
  if (ctx?.def.id !== 'fabricar' || ctx.estado !== 'confirmada') return;
  await gravarSlot(ator, limite.slot, { 'dados.construcoes': [...obrasDe(ctx), { itens: itens.map(({ nome, prontas }) => ({ nome, prontas })), dias }] });
  await atualizarCartao(ator, limite.slot);
}
