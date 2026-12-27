/**
 * Ações que o Mestre cria. Cada uma é um punhado de escolhas guardado nas
 * regras da mesa; daqui sai a mesma definição que as ações do livro usam.
 */
import { CATEGORIAS, acaoPorId, registrarAcao, retirarAcao, todasAsAcoes } from './registro-acoes.mjs';
import { regrasCruas } from './estado.mjs';
import { dinheiro } from './regras.mjs';
import { listaDePericias, norm, plural } from './texto.mjs';

export const ICONES = ['fa-hourglass-half', 'fa-hammer', 'fa-coins', 'fa-scroll', 'fa-book-open', 'fa-graduation-cap', 'fa-flask-vial', 'fa-wand-sparkles', 'fa-hand-fist', 'fa-shield-halved', 'fa-skull', 'fa-ghost', 'fa-place-of-worship', 'fa-hands-praying', 'fa-dragon', 'fa-paw', 'fa-horse', 'fa-fish', 'fa-seedling', 'fa-tree', 'fa-mountain', 'fa-map', 'fa-ship', 'fa-city', 'fa-crown', 'fa-landmark', 'fa-people-group', 'fa-heart', 'fa-champagne-glasses', 'fa-music', 'fa-palette', 'fa-dice', 'fa-bed', 'fa-bowl-food', 'fa-gem'];

export const criadaNova = () => ({
  id: '', nome: '', icone: ICONES[0], categoria: 'especial', resumo: '', regra: '', extra: false, requisito: '', custo: 0,
  testes: 0, pericia: '', cd: 20, minimo: 1, porMes: false, mestre: false, ganho: 'nada', formula: '', moeda: 'tp', item: '', itemDados: null, bom: '', ruim: ''
});

/** O formulário da criação, em partes. */
export const partesDaCriada = (c) => [
  ['A ação', [
    { id: 'nome', tipo: 'texto', rotulo: 'Nome', exemplo: 'Patrulhar as muralhas' },
    { id: 'categoria', tipo: 'select', rotulo: 'Aparece em', opcoes: Object.entries(CATEGORIAS).map(([valor, k]) => ({ valor, rotulo: k.nome })) },
    { id: 'resumo', tipo: 'texto', largo: true, rotulo: 'Uma frase', exemplo: 'Protege a cidade e ouve o que se fala nas ruas.' },
    { id: 'regra', tipo: 'area', rotulo: 'Como funciona', exemplo: 'As regras, para o jogador ler antes de escolher.' }
  ]],
  ['Quem pode', [
    { id: 'requisito', tipo: 'texto', rotulo: 'Precisa ter na ficha', exemplo: 'Nome do poder ou item', dica: 'Em branco, qualquer um pode.' },
    { id: 'custo', tipo: 'numero', min: 0, rotulo: 'Custo (T$)' },
    { id: 'extra', tipo: 'caixa', rotulo: 'É um extra: não gasta a ação', dica: 'Uma vez por período.' }
  ]],
  ['Testes', [
    { id: 'testes', tipo: 'numero', min: 0, max: 12, rotulo: 'Quantos testes', dica: 'Zero para uma ação sem rolagem.' },
    ...(c.testes ? [
      { id: 'pericia', tipo: 'select', rotulo: 'Perícia', opcoes: [{ valor: '', rotulo: 'O jogador escolhe' }, ...listaDePericias()] },
      { id: 'cd', tipo: 'numero', min: 0, rotulo: 'CD' },
      { id: 'minimo', tipo: 'numero', min: 1, max: 12, rotulo: 'Sucessos para dar certo' },
      { id: 'porMes', tipo: 'caixa', rotulo: 'Repetir os testes a cada mês do período' }
    ] : []),
    { id: 'mestre', tipo: 'caixa', rotulo: 'O Mestre conta como terminou' }
  ]],
  ['Se der certo', [
    { id: 'ganho', tipo: 'select', rotulo: 'Dinheiro', opcoes: [{ valor: 'nada', rotulo: 'Nenhum' }, { valor: 'fixo', rotulo: 'Um valor ou dados' }, ...(c.testes ? [{ valor: 'sucesso', rotulo: 'Por sucesso' }, { valor: 'resultado', rotulo: 'O total de cada teste que passou' }] : [])] },
    ...(['fixo', 'sucesso'].includes(c.ganho) ? [{ id: 'formula', tipo: 'texto', rotulo: 'Quanto', exemplo: '2d6 * 10' }] : []),
    ...(c.ganho !== 'nada' ? [{ id: 'moeda', tipo: 'select', rotulo: 'Em', opcoes: [{ valor: 'tp', rotulo: 'T$' }, { valor: 'to', rotulo: 'TO' }] }] : []),
    { id: 'item', tipo: 'item', rotulo: 'Item ou poder que entra na ficha', dica: 'Arraste para cá, se houver.' },
    { id: 'bom', tipo: 'area', rotulo: 'O que acontece', exemplo: 'O capitão da guarda passa a confiar no personagem.' }
  ]],
  ...(c.testes ? [['Se der errado', [{ id: 'ruim', tipo: 'area', rotulo: 'O que acontece', exemplo: 'Ganha um inimigo entre os guardas.' }]]] : [])
];

export function faltaNaCriada(c) {
  if (!String(c.nome).trim()) return 'Dê um nome à ação.';
  if (['fixo', 'sucesso'].includes(c.ganho) && !Roll.validate(String(c.formula))) return 'Escreva quanto rende: um número ou dados.';
  return null;
}

/** De escolhas guardadas para uma ação de verdade. */
export function acaoDaCriada(c) {
  const quantos = (ctx) => Math.min(24, c.testes * (c.porMes ? ctx.meses : 1));
  return {
    id: c.id, categoria: c.categoria in CATEGORIAS ? c.categoria : 'especial', ordem: 80, nome: c.nome, icone: `fa-solid ${c.icone}`,
    criada: true, homebrew: true, paga: c.ganho !== 'nada', extra: !!c.extra, resumo: c.resumo || 'Criada pelo Mestre.', regra: c.regra, fonte: 'Criada pelo Mestre desta mesa',
    deUmaVez: c.testes > 3, esperaMestre: !!c.mestre,
    exige: (ctx) => (!c.requisito || ctx.ator.items.some((i) => norm(i.name).includes(norm(c.requisito))) ? null : c.requisito),
    campos: (ctx) => [
      ...(c.testes && !c.pericia ? [{ id: 'pericia', tipo: 'select', rotulo: 'Perícia', padrao: 'inve', opcoes: listaDePericias(ctx.ator) }] : []),
      { id: 'descricao', tipo: 'area', rotulo: 'Detalhes', padrao: '', exemplo: 'Como o personagem faz isso' },
      ...(c.mestre && !c.testes && ctx.mestre ? [{ id: 'certo', tipo: 'caixa', mestre: true, padrao: true, rotulo: 'Deu certo' }] : []),
      ...(c.mestre && (ctx.mestre || ctx.op.desfecho) ? [{ id: 'desfecho', tipo: 'area', mestre: true, rotulo: 'Como terminou', padrao: '' }] : [])
    ],
    conta: () => [...(c.custo ? [{ rotulo: 'Custo', valor: dinheiro(c.custo) }] : []), ...(c.testes ? [{ rotulo: 'CD', valor: String(c.cd) }, { rotulo: 'Sucessos', valor: `pelo menos ${c.minimo}` }] : [])],
    async iniciar(ctx, ap) {
      if (!c.custo || await ap.pagar(c.custo)) return { custo: c.custo };
      ui.notifications.warn(`Custa ${dinheiro(c.custo)}.`);
      return false;
    },
    testes: (ctx) => Array.from({ length: quantos(ctx) }, (_, i) => ({
      id: `c${i}`, rotulo: quantos(ctx) > 1 ? `${i + 1}º teste` : c.nome, dia: Math.round((ctx.dias * (i + 1)) / quantos(ctx)), tipo: 'pericia', chave: c.pericia || ctx.op.pericia, cd: c.cd, bonus: []
    })),
    async concluir(ctx, ap) {
      const passou = ctx.res.filter((r) => r.ok);
      const certo = c.testes ? passou.length >= c.minimo : ctx.op.certo !== false;
      const linhas = [certo ? c.bom : c.ruim, ctx.op.desfecho];
      let ganho = 0;
      if (certo && c.ganho === 'fixo') ganho = (await ctx.rolar(c.formula, c.nome)).total;
      if (certo && c.ganho === 'resultado') ganho = passou.reduce((s, r) => s + r.total, 0);
      if (certo && c.ganho === 'sucesso') for (let i = 0; i < passou.length; i++) ganho += (await ctx.rolar(c.formula, c.nome)).total;
      ganho = Math.max(0, ganho);
      const recebeu = await ap.ganhar(ganho, c.moeda);
      if (certo && c.itemDados) linhas.push(`Recebeu ${(await ap.item(c.itemDados))?.name ?? 'o item'}.`);
      if (c.testes > 1) linhas.push(`${plural(passou.length, 'sucesso', 'sucessos')} em ${ctx.res.length}.`);
      if (c.custo) linhas.push(`Pagou ${dinheiro(c.custo)}.`);
      return { tom: certo ? 'bom' : 'ruim', titulo: recebeu ? `Ganhou ${recebeu}` : certo ? 'Deu certo' : 'Não deu certo', linhas };
    },
    escolha: (ctx) => ctx.op.descricao || c.resumo || c.nome
  };
}

export const criadas = () => Object.values(regrasCruas().criadas ?? {}).filter((c) => c?.id);

/** Deixa o registro igual ao que está guardado nas regras da mesa. */
export function sincronizarCriadas() {
  const lista = criadas();
  for (const def of todasAsAcoes()) if (def.criada && !lista.some((c) => c.id === def.id)) retirarAcao(def.id);
  for (const c of lista) if (!acaoPorId(c.id) || acaoPorId(c.id).criada) registrarAcao(acaoDaCriada({ ...criadaNova(), ...c }));
}
