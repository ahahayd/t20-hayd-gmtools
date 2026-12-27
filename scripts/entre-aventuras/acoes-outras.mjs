/** Ajudar, as ações que vêm de poderes, itens e distinções, e a ação livre. */
import { registrarAcao } from './registro-acoes.mjs';
import { dinheiro } from './regras.mjs';
import { listaDePericias, plural } from './texto.mjs';

/* ─── Ajudar ─────────────────────────────────────────────────────────────── */

const EM = { obra: 'Na obra da base', fabricar: 'Na fabricação (Mão Amiga)', outra: 'Em outra coisa' };
const maoAmiga = (ctx) => !!ctx.poder(/^mao amiga/);
const alvoDe = (ctx) => ctx.outros().find((a) => a.uuid === ctx.op.alvo) ?? null;

registrarAcao({
  id: 'ajudar', categoria: 'especial', ordem: 50, nome: 'Ajudar alguém', icone: 'fa-solid fa-handshake-angle',
  resumo: 'Gasta a própria ação na de outro personagem.',
  regra: 'Um teste contra CD 10 dá +1 ao teste de quem você ajuda, e mais +1 a cada 10 pontos acima da CD. Com o poder Mão Amiga, o seu tempo soma ao de quem está fabricando.',
  fonte: 'Livro Básico (Ajudar); Heróis de Arton (Mão Amiga)',
  exige: (ctx) => (ctx.outros().length ? null : 'Outro personagem no período'),
  campos(ctx) {
    const outros = ctx.outros();
    return [
      { id: 'alvo', tipo: 'select', rotulo: 'Quem', padrao: outros[0]?.uuid ?? '', opcoes: outros.map((a) => ({ valor: a.uuid, rotulo: a.name })) },
      { id: 'em', tipo: 'select', rotulo: 'Em quê', padrao: 'obra', opcoes: Object.entries(EM).filter(([k]) => k !== 'fabricar' || maoAmiga(ctx)).map(([valor, rotulo]) => ({ valor, rotulo })) },
      ...(ctx.op.em === 'fabricar' ? [] : [{ id: 'pericia', tipo: 'select', rotulo: 'Perícia', padrao: 'nobr', opcoes: listaDePericias(ctx.ator) }]),
      ...(ctx.op.em === 'outra' ? [{ id: 'descricao', tipo: 'texto', rotulo: 'O que vai fazer', padrao: '' }] : [])
    ];
  },
  testes: (ctx) => (ctx.op.em === 'fabricar' ? [] : [{ id: 'j', rotulo: 'Ajuda', dia: ctx.dias, tipo: 'pericia', chave: ctx.op.pericia, cd: 10, bonus: [] }]),
  aoTestar(ctx, r) { r.valor = r.ok ? 1 + Math.floor((r.total - 10) / 10) : 0; r.nota = r.valor ? `+${r.valor}` : 'não ajudou'; ctx.dados.bonus = r.valor; },
  async concluir(ctx) {
    const nome = alvoDe(ctx)?.name ?? 'o companheiro';
    if (ctx.op.em === 'fabricar') return { tom: 'bom', titulo: `Trabalhou com ${nome}`, linhas: ['O tempo dos dois se soma na fabricação.'] };
    const bonus = ctx.res[0]?.valor ?? 0;
    return { tom: bonus ? 'bom' : 'neutro', titulo: bonus ? `Ajudou ${nome}: +${bonus} no teste` : `Tentou ajudar ${nome}, sem efeito`, linhas: ctx.op.descricao ? [ctx.op.descricao] : [] };
  },
  escolha: (ctx) => `${alvoDe(ctx)?.name ?? ''}, ${EM[ctx.op.em]?.toLowerCase().replace('mão amiga', 'Mão Amiga') ?? ''}`
});

/* ─── De poderes, itens e livros ─────────────────────────────────────────── */

/** Ação sem conta própria: descreve, paga se tiver custo, e o resultado é um texto. */
const simples = ({ custo = 0, titulo, linhas = [], ...def }) => registrarAcao({
  categoria: 'especial', ordem: 60, ...def,
  campos: (ctx) => [...(def.campos?.(ctx) ?? []), { id: 'descricao', tipo: 'area', rotulo: 'Detalhes', padrao: '', exemplo: def.exemplo ?? '' }],
  conta: (ctx) => def.conta?.(ctx) ?? (custo ? [{ rotulo: 'Custo', valor: dinheiro(custo) }] : []),
  async iniciar(ctx, ap) {
    if (!custo || await ap.pagar(custo)) return { custo };
    ui.notifications.warn(`Custa ${dinheiro(custo)}.`);
    return false;
  },
  testes: () => [],
  concluir: def.concluir ?? (async (ctx) => ({ tom: 'bom', titulo, linhas: [...linhas, ...(ctx.op.descricao ? [ctx.op.descricao] : []), ...(custo ? [`Pagou ${dinheiro(custo)}.`] : [])] })),
  escolha: (ctx) => def.escolha?.(ctx) ?? (ctx.op.descricao || def.resumo)
});

simples({
  id: 'engenhocas', nome: 'Manutenção Precária', icone: 'fa-solid fa-gears', resumo: 'Fabrica várias engenhocas que duram uma aventura.',
  regra: 'Fabrica 1d3 engenhocas, mais uma por poder da distinção, com os custos e testes de sempre. Elas não contam no limite e param de funcionar no fim da próxima aventura.', fonte: 'Heróis de Arton, p. 159',
  exige: (ctx) => (ctx.poder(/manutencao precaria/) ? null : 'Poder Manutenção Precária'),
  campos: () => [{ id: 'poderes', tipo: 'numero', rotulo: 'Poderes da distinção', padrao: 1, min: 1, max: 12 }],
  async concluir(ctx) {
    const d = (await ctx.rolar('1d3', 'Manutenção Precária')).total;
    return { tom: 'bom', titulo: `Pode fabricar ${plural(d + ctx.op.poderes, 'engenhoca', 'engenhocas')}`, linhas: [`1d3 deu ${d}, mais ${ctx.op.poderes} pelos poderes. Pague e teste cada uma; todas param no fim da próxima aventura.`] };
  },
  escolha: (ctx) => `1d3 + ${ctx.op.poderes} engenhocas`
});

simples({
  extra: true, id: 'banquete', nome: 'Banquete de Aventureiros', icone: 'fa-solid fa-drumstick-bite', resumo: 'Cozinha para o grupo começar bem a próxima aventura.',
  regra: 'Uma vez por tempo entre aventuras, sem gastar a ação. Gasta um ingrediente monstruoso por poder da distinção. Quem come recebe essa quantidade de dados de auxílio d6 para testes de perícia na próxima aventura, ou d8 com três ou mais ingredientes diferentes.', fonte: 'Heróis de Arton, p. 189',
  exige: (ctx) => (ctx.poder(/banquete de aventureiros/) ? null : 'Poder Banquete de Aventureiros'),
  campos: () => [{ id: 'dados', tipo: 'numero', rotulo: 'Ingredientes gastos', padrao: 3, min: 1, max: 12 }, { id: 'variados', tipo: 'caixa', padrao: false, rotulo: 'Três ou mais ingredientes diferentes: d8' }],
  concluir: async (ctx) => ({ tom: 'bom', titulo: `Cada convidado tem ${plural(ctx.op.dados, 'dado', 'dados')} de auxílio (${ctx.op.variados ? 'd8' : 'd6'})`, linhas: ['Cada dado soma num teste de perícia da próxima aventura. Tire os ingredientes da ficha.'] }),
  escolha: (ctx) => `${ctx.op.dados}${ctx.op.variados ? 'd8' : 'd6'} para cada um`
});

simples({
  id: 'tomo', nome: 'Estudar o Tomo da Técnica Definitiva', icone: 'fa-solid fa-book-open-reader', resumo: 'O Golpe Pessoal ganha efeitos de graça.',
  regra: 'Depois do estudo, um Golpe Pessoal recebe novos efeitos num total de até 2 PM, fora do limite de construção e sem aumentar o custo.', fonte: 'Heróis de Arton',
  exige: (ctx) => (ctx.item(/tomo da tecnica definitiva/) ? null : 'Tomo da Técnica Definitiva'),
  titulo: 'O Golpe Pessoal melhorou', linhas: ['Acrescente efeitos de até 2 PM ao golpe, sem aumentar o custo.'], exemplo: 'Quais efeitos entram no golpe'
});

simples({
  id: 'sitio', nome: 'Criar um sítio sagrado', icone: 'fa-solid fa-tree', resumo: 'O ermitão faz um novo refúgio.',
  regra: 'Se o sítio sagrado foi destruído, o ermitão perde todos os PM e só volta a recuperá-los depois de criar outro, o que gasta esta ação.', fonte: 'Heróis de Arton, ermitão',
  exige: (ctx) => (ctx.poder(/sitio sagrado/) ? null : 'Sítio sagrado (ermitão)'), titulo: 'O novo sítio sagrado está pronto', linhas: ['Volta a recuperar PM.'], exemplo: 'Onde fica'
});

simples({
  id: 'companheiro', nome: 'Encontrar outro companheiro', icone: 'fa-solid fa-horse', resumo: 'Substitui o irmão cavalo ou o companheiro dragão.',
  regra: 'O ginete que perdeu o irmão cavalo e o devoto que perdeu o companheiro dragão encontram outro gastando esta ação.', fonte: 'Heróis de Arton; Deuses de Arton',
  exige: (ctx) => (ctx.poder(/irmao cavalo|companheiro dragao|irmao de sela/) ? null : 'Irmão cavalo ou companheiro dragão'), titulo: 'Encontrou um novo companheiro', exemplo: 'Como é o novo companheiro'
});

simples({
  id: 'admissao', nome: 'Admissão em uma distinção', icone: 'fa-solid fa-scroll', resumo: 'Cumpre uma etapa que só o candidato pode fazer.',
  regra: 'Serve para uma parte pequena e objetiva da admissão, como construir uma máquina ou fabricar uma peça. O Mestre diz se a etapa cabe aqui e como se resolve.', fonte: 'Heróis de Arton; Deuses de Arton',
  esperaMestre: true, titulo: 'Avançou na admissão', exemplo: 'Distinção e etapa'
});

simples({
  extra: true, campanha: true, id: 'escrita', nome: 'Oficina de Escrita', icone: 'fa-solid fa-pen-nib', resumo: 'Aprende Ofício (escriba) com Junsei Chikai.',
  regra: 'No dojo de escrita de Nitamu-ra, o bairro tamuraniano de Valkaria. Por T$ 500, o personagem recebe treinamento em Ofício (escriba). O livro só pede que seja entre aventuras.', fonte: 'Guerra Artoniana, p. 79', custo: 500,
  titulo: 'Agora é treinado em Ofício (escriba)', linhas: ['Marque o treinamento na ficha.']
});

/* ─── Livre ──────────────────────────────────────────────────────────────── */

registrarAcao({
  id: 'livre', categoria: 'especial', ordem: 90, nome: 'Outra coisa', icone: 'fa-solid fa-feather-pointed',
  resumo: 'Você propõe, o Mestre diz como se resolve.',
  regra: 'O Mestre decide se há teste, a perícia, a CD e o que acontece.', fonte: 'A critério do Mestre',
  campos: (ctx) => [
    { id: 'descricao', tipo: 'area', rotulo: 'O que quer fazer', padrao: '', exemplo: 'Passar o mês cuidando do orfanato onde cresci.' },
    ...(ctx.mestre || ctx.op.quantos ? [{ id: 'quantos', tipo: 'numero', mestre: true, rotulo: 'Testes', padrao: 0, min: 0, max: 6 }] : []),
    ...(ctx.op.quantos ? [
      { id: 'pericia', tipo: 'select', mestre: true, rotulo: 'Perícia', padrao: 'inve', opcoes: listaDePericias(ctx.ator) },
      { id: 'cd', tipo: 'numero', mestre: true, rotulo: 'CD', padrao: 20, min: 0 }
    ] : []),
    ...(ctx.mestre || ctx.op.desfecho ? [{ id: 'desfecho', tipo: 'area', mestre: true, rotulo: 'O que acontece', padrao: '' }] : [])
  ],
  validar: (ctx) => (String(ctx.op.descricao).trim() ? null : 'Conte o que quer fazer.'),
  testes: (ctx) => Array.from({ length: ctx.op.quantos }, (_, i) => ({ id: `l${i}`, rotulo: `${i + 1}º teste`, dia: Math.round((ctx.dias * (i + 1)) / ctx.op.quantos), tipo: 'pericia', chave: ctx.op.pericia, cd: ctx.op.cd, bonus: [] })),
  esperaMestre: true,
  async concluir(ctx) {
    const ok = ctx.res.filter((r) => r.ok).length;
    return { tom: 'neutro', titulo: ctx.op.descricao, linhas: [...(ctx.res.length ? [`${plural(ok, 'sucesso', 'sucessos')} em ${ctx.res.length}.`] : []), ...(ctx.op.desfecho ? [ctx.op.desfecho] : [])] };
  },
  escolha: (ctx) => ctx.op.descricao || 'ainda escrevendo'
});

/** Só aparece quando algo tirou a ação do personagem (preso, cumprindo pena). */
registrarAcao({
  id: 'perdida', oculta: true, nome: 'Ação perdida', icone: 'fa-solid fa-ban',
  concluir: async () => ({ tom: 'ruim', titulo: 'Perdeu esta ação', linhas: [] })
});
