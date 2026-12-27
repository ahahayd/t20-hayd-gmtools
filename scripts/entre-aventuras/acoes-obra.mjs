/**
 * Bases, domínios e negócios. Com o T20 Hayd Bases e Domínios ligado e uma
 * base, um negócio ou um domínio na mão, a obra abre na janela dele. Sem o
 * módulo, a mesma ação funciona com os números digitados.
 * Heróis de Arton, cap. 3; negócios: Fim dos Tempos, Arco 2.
 */
import { acompanhar, apiDe, basesDe, dominiosDe, haNegocios, negociosDe, todosOsDominios } from './estruturas.mjs';
import { slotDe, slotsDe } from './estado.mjs';
import { registrarAcao } from './registro-acoes.mjs';
import { dinheiro } from './regras.mjs';
import { listaDePericias } from './texto.mjs';

const TIPOS = {
  adquirir: { nome: 'Adquirir uma base', custo: 1000, cd: 20, dica: 'T$ 1.000 e CD 20. A base começa no porte mínimo.' },
  comodo: { nome: 'Construir um cômodo', custo: 1000, cd: 20, comodos: 'Cômodos que a base pode ter', dica: 'T$ 1.000 e CD 20 + os cômodos que a base pode ter.' },
  porte: { nome: 'Aumentar o porte', custo: 2000, cd: 20, comodos: 'Cômodos do novo porte', dica: 'A diferença de preço entre os portes e CD 20 + os cômodos do novo porte.' },
  reforma: { nome: 'Mudar o tipo da base', custo: 500, cd: 20, comodos: 'Cômodos da base', dica: 'Metade do custo de construção e CD 20 + os cômodos que ela tem.' },
  reparo: { nome: 'Reparar um cômodo', custo: 500, semTeste: true, dica: 'Metade do custo do cômodo, sem teste.' },
  empreendimento: { nome: 'Administrar o empreendimento', custo: 0, comodos: 'Cômodos que a base pode ter', dica: 'Inteligência + os cômodos que a base pode ter, em TO. Dedicando a ação, em dobro.' }
};

const baseDe = (ctx) => basesDe(ctx.ator).find((b) => b.uuid === ctx.op.base) ?? null;
const definicaoDe = (base, key) => apiDe('bases')?.catalogo?.obterComodos?.(base)?.[key] ?? null;
const ajudasDaObra = (ctx) => ctx.ajudas().filter((a) => a.em === 'obra' && a.bonus).map((a) => ({ rotulo: `Ajuda de ${a.ator.name}`, valor: a.bonus }));
const semAcesso = (doc) => (doc && !doc.isOwner ? `${doc.name}: quem abre a obra é o Mestre.` : null);

registrarAcao({
  paga: (ctx) => !baseDe(ctx) && ctx.op.tipo === 'empreendimento', id: 'obra', categoria: 'obra', ordem: 40, nome: 'Obra da base', icone: 'fa-solid fa-trowel-bricks',
  resumo: 'Constrói, amplia, conserta ou administra a base.',
  regra: 'Cada obra gasta a ação e o custo dela, e pede um teste de Nobreza ou de outra perícia que o Mestre aceite. Outros personagens podem usar a própria ação para ajudar. Se falhar, dá para tentar de novo pagando outra vez.',
  fonte: 'Heróis de Arton, cap. 3',
  campos(ctx) {
    const bases = basesDe(ctx.ator);
    const base = baseDe(ctx);
    const tipo = TIPOS[ctx.op.tipo] ?? TIPOS.comodo;
    const campos = [];
    if (bases.length) campos.push({ id: 'base', tipo: 'select', rotulo: 'Base', padrao: bases[0].uuid, opcoes: [...bases.map((b) => ({ valor: b.uuid, rotulo: b.name })), { valor: '', rotulo: 'Outra (números à mão)' }] });
    campos.push({ id: 'tipo', tipo: 'select', rotulo: 'Obra', padrao: bases.length ? 'comodo' : 'adquirir', dica: tipo.dica,
      opcoes: Object.entries(TIPOS).filter(([k]) => !base || (k !== 'adquirir' && (k !== 'empreendimento' || base.system.tipo === 'empreendimento'))).map(([valor, t]) => ({ valor, rotulo: t.nome })) });
    if (base) {
      if (ctx.op.tipo === 'comodo') {
        const todos = apiDe('bases')?.catalogo?.obterComodos?.(base) ?? {};
        const valida = apiDe('bases')?.acoes?.validarComodo;
        const opcoes = Object.entries(todos).filter(([k]) => !valida?.(base, k)).map(([valor, d]) => ({ valor, rotulo: d.nome })).sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
        campos.push({ id: 'comodo', tipo: 'select', rotulo: 'Cômodo', padrao: opcoes[0]?.valor ?? '', opcoes, dica: definicaoDe(base, ctx.op.comodo)?.beneficio });
      }
      if (ctx.op.tipo === 'reparo') {
        const quebrados = base.system.comodos.filter((c) => c.danificado).map((c) => ({ valor: c.id, rotulo: definicaoDe(base, c.key)?.nome ?? c.key }));
        campos.push({ id: 'quebrado', tipo: 'select', rotulo: 'Cômodo danificado', padrao: quebrados[0]?.valor ?? '', opcoes: quebrados });
      }
      return campos;
    }
    campos.push({ id: 'nome', tipo: 'texto', rotulo: 'O que vai ser feito', padrao: '', exemplo: 'Forja no porão' });
    if (ctx.op.tipo !== 'empreendimento') campos.push({ id: 'custo', tipo: 'numero', rotulo: 'Custo (T$)', padrao: tipo.custo, min: 0 }, { id: 'dividido', tipo: 'caixa', padrao: false, rotulo: 'O grupo já pagou: não tirar da minha ficha' });
    if (tipo.comodos) campos.push({ id: 'comodos', tipo: 'numero', rotulo: tipo.comodos, padrao: 3, min: 0, max: 40 });
    if (!tipo.semTeste && ctx.op.tipo !== 'empreendimento') campos.push({ id: 'pericia', tipo: 'select', rotulo: 'Perícia', padrao: 'nobr', opcoes: listaDePericias(ctx.ator), dica: 'Outra que não Nobreza precisa da aprovação do Mestre.' });
    return campos;
  },
  validar(ctx) {
    if (!baseDe(ctx)) return ctx.op.tipo === 'empreendimento' || String(ctx.op.nome).trim() ? null : 'Diga o que vai ser feito.';
    if (ctx.op.tipo === 'comodo' && !ctx.op.comodo) return 'A base não tem espaço ou pré-requisito para outro cômodo.';
    if (ctx.op.tipo === 'reparo' && !ctx.op.quebrado) return 'Nenhum cômodo da base está danificado.';
    return null;
  },
  pendente: (ctx) => semAcesso(baseDe(ctx)),
  externo(ctx) {
    const base = baseDe(ctx);
    const acoes = apiDe('bases')?.acoes;
    if (!base || !acoes) return null;
    const fazer = {
      comodo: () => acoes.acaoConstruirComodo(base, ctx.op.comodo), porte: () => acoes.acaoAumentarPorte(base), reforma: () => acoes.acaoReformar(base),
      reparo: () => acoes.acaoRepararComodo(base, ctx.op.quebrado), empreendimento: () => acoes.acaoEmpreendimento(base)
    }[ctx.op.tipo];
    return fazer ? { rotulo: `Abrir em ${base.name}`, icone: 'fa-solid fa-trowel-bricks', fazer: () => acompanhar(base, fazer) } : null;
  },
  async iniciar(ctx, ap) {
    if (baseDe(ctx) || ctx.op.tipo === 'empreendimento' || ctx.op.dividido) return { custo: 0 };
    if (await ap.pagar(ctx.op.custo)) return { custo: ctx.op.custo };
    ui.notifications.warn(`A obra custa ${dinheiro(ctx.op.custo)}.`);
    return false;
  },
  testes(ctx) {
    if (baseDe(ctx)) return [];
    const tipo = TIPOS[ctx.op.tipo];
    if (tipo.semTeste) return [];
    if (ctx.op.tipo === 'empreendimento') return [{ id: 'o', rotulo: 'Administração', dia: ctx.dias, tipo: 'atributo', chave: 'int', cd: null, bonus: [{ rotulo: 'Cômodos', valor: ctx.op.comodos }] }];
    return [{ id: 'o', rotulo: tipo.nome, dia: ctx.dias, tipo: 'pericia', chave: ctx.op.pericia, cd: tipo.cd + (tipo.comodos ? ctx.op.comodos : 0), bonus: ajudasDaObra(ctx) }];
  },
  async concluir(ctx, ap) {
    const base = baseDe(ctx);
    const tipo = TIPOS[ctx.op.tipo];
    if (base) {
      const nome = ctx.op.tipo === 'comodo' ? definicaoDe(base, ctx.op.comodo)?.nome : null;
      return { tom: 'neutro', titulo: nome ? `${tipo.nome}: ${nome}` : tipo.nome, linhas: [`O resultado está no cartão de ${base.name}.`] };
    }
    if (ctx.op.tipo === 'empreendimento') {
      const to = Math.max(0, ctx.res[0]?.total ?? 0) * 2;
      return { tom: 'bom', titulo: `O empreendimento rendeu ${await ap.ganhar(to, 'to') || 'nada'}`, linhas: [] };
    }
    const deu = tipo.semTeste || ctx.res[0]?.ok;
    return { tom: deu ? 'bom' : 'ruim', titulo: `${ctx.op.nome}: ${deu ? 'obra concluída' : 'a obra não deu certo'}`,
      linhas: [...(ctx.dados.custo ? [`Gastou ${dinheiro(ctx.dados.custo)}.`] : []), ...(deu ? [] : ['Dá para tentar de novo com outra ação e o mesmo custo.'])] };
  },
  escolha(ctx) {
    const base = baseDe(ctx);
    if (!base) return ctx.op.nome || TIPOS[ctx.op.tipo].nome;
    return `${ctx.op.tipo === 'comodo' ? definicaoDe(base, ctx.op.comodo)?.nome ?? TIPOS.comodo.nome : TIPOS[ctx.op.tipo].nome}, em ${base.name}`;
  }
});

/* ─── Empreendimento, sem gastar a ação ──────────────────────────────────── */

const empreendimentosDe = (ctx) => basesDe(ctx.ator).filter((b) => b.system.tipo === 'empreendimento');
const empresaDe = (ctx) => empreendimentosDe(ctx).find((b) => b.uuid === ctx.op.base) ?? null;

registrarAcao({
  extra: true, id: 'renda', categoria: 'obra', ordem: 43, nome: 'Renda do empreendimento', icone: 'fa-solid fa-sack-dollar',
  resumo: 'Um residente cuida das contas da base.',
  regra: 'Uma vez por intervalo entre aventuras, um residente testa Inteligência mais os cômodos que a base pode ter, e ela rende o resultado em TO. Quem gasta a ação administrando recebe o dobro: nesse caso, use Obra da base no lugar deste extra.',
  fonte: 'Heróis de Arton, tipos de bases',
  exige: (ctx) => (empreendimentosDe(ctx).length ? null : 'Morar numa base do tipo Empreendimento'),
  campos(ctx) {
    const lista = empreendimentosDe(ctx);
    return lista.length > 1 ? [{ id: 'base', tipo: 'select', rotulo: 'Base', padrao: lista[0].uuid, opcoes: lista.map((b) => ({ valor: b.uuid, rotulo: b.name })) }] : [{ id: 'base', tipo: 'fixo', padrao: lista[0]?.uuid ?? '' }];
  },
  validar(ctx) {
    // É uma vez por base, somando quem gastou a ação para administrar.
    const cuidou = (a, slot) => { const s = slotDe(a, slot); return s?.op?.base === ctx.op.base && s.estado !== 'rascunho' && (slot === ctx.slot ? a !== ctx.ator : s.acao === 'obra' && s.op.tipo === 'empreendimento'); };
    const outro = [ctx.ator, ...ctx.outros()].find((a) => [ctx.slot, ...slotsDe()].some((s) => cuidou(a, s)));
    return outro ? `${outro.name} já cuidou disso neste período.` : null;
  },
  pendente: (ctx) => semAcesso(empresaDe(ctx)),
  externo(ctx) {
    const base = empresaDe(ctx);
    const acoes = apiDe('bases')?.acoes;
    return base && acoes ? { rotulo: `Rolar em ${base.name}`, icone: 'fa-solid fa-sack-dollar', fazer: () => acompanhar(base, () => acoes.acaoEmpreendimento(base)) } : null;
  },
  concluir: async (ctx) => ({ tom: 'bom', titulo: `Cuidou das contas${empresaDe(ctx) ? ` de ${empresaDe(ctx).name}` : ''}`, linhas: ['O resultado está no cartão da base.'] }),
  escolha: (ctx) => empresaDe(ctx)?.name ?? ''
});

/* ─── Negócio ────────────────────────────────────────────────────────────── */

const negocioDe = (ctx) => negociosDe(ctx.ator).find((n) => n.uuid === ctx.op.negocio) ?? null;

registrarAcao({
  campanha: () => !haNegocios(), paga: (ctx) => !negocioDe(ctx), id: 'negocio', categoria: 'obra', ordem: 41, nome: 'Cuidar do negócio', icone: 'fa-solid fa-shop',
  resumo: 'Dedica o período ao próprio negócio.',
  regra: 'Quem dedica o mês ao negócio troca o rendimento fixo de T$ 100 por nível pelo resultado de um teste de Ofício ou Nobreza × 10 × nível do negócio. O mesmo tempo serve para criar o negócio ou aumentar o nível dele.',
  fonte: 'Fim dos Tempos, Arco 2: Valkaria',
  exige: (ctx) => (negociosDe(ctx.ator).length || ctx.mestre || ctx.ajustes.livre ? null : 'Um negócio próprio'),
  ajustes: [{ id: 'livre', tipo: 'caixa', padrao: false, rotulo: 'Mostrar mesmo sem um negócio na ficha', dica: 'Para mesas que controlam o negócio à mão.' }],
  campos(ctx) {
    const lista = negociosDe(ctx.ator);
    const campos = [];
    if (lista.length) campos.push({ id: 'negocio', tipo: 'select', rotulo: 'Negócio', padrao: lista[0].uuid, opcoes: lista.map((n) => ({ valor: n.uuid, rotulo: n.name })) });
    if (negocioDe(ctx)) campos.push({ id: 'tarefa', tipo: 'select', rotulo: 'Para', padrao: 'render', opcoes: [{ valor: 'render', rotulo: 'Render mais' }, { valor: 'nivel', rotulo: negocioDe(ctx).system.fundado ? 'Aumentar o nível' : 'Abrir o negócio' }] });
    else campos.push({ id: 'nivel', tipo: 'numero', rotulo: 'Nível do negócio', padrao: 1, min: 1, max: 20 },
      { id: 'pericia', tipo: 'select', rotulo: 'Perícia', padrao: ctx.oficios()[0] ?? 'nobr', opcoes: [...ctx.oficios(), 'nobr'].map((k) => ({ valor: k, rotulo: ctx.pericia(k) })) });
    return campos;
  },
  pendente: (ctx) => semAcesso(negocioDe(ctx)),
  externo(ctx) {
    const n = negocioDe(ctx);
    const acoes = apiDe('negocios')?.acoes;
    if (!n || !acoes) return null;
    return { rotulo: `Abrir em ${n.name}`, icone: 'fa-solid fa-shop', fazer: () => acompanhar(n, () => (ctx.op.tarefa === 'nivel' ? acoes.acaoAumentarNivel(n) : acoes.acaoRendimentos(n))) };
  },
  testes: (ctx) => (negocioDe(ctx) ? [] : [{ id: 'n', rotulo: 'Dedicação', dia: ctx.dias, tipo: 'pericia', chave: ctx.op.pericia, cd: null, bonus: [] }]),
  async concluir(ctx, ap) {
    const n = negocioDe(ctx);
    if (n) return { tom: 'neutro', titulo: ctx.op.tarefa === 'nivel' ? `Trabalhou para fazer ${n.name} crescer` : `Cuidou de ${n.name}`, linhas: ['O resultado está no cartão do negócio.'] };
    const total = Math.max(0, ctx.res[0]?.total ?? 0) * 10 * ctx.op.nivel;
    return { tom: 'bom', titulo: `O negócio rendeu ${await ap.ganhar(total) || 'nada'}`, linhas: [] };
  },
  escolha: (ctx) => negocioDe(ctx)?.name ?? `nível ${ctx.op.nivel}`
});

/* ─── Domínio ────────────────────────────────────────────────────────────── */

const dominioDe = (ctx) => todosOsDominios().find((d) => d.uuid === ctx.op.dominio) ?? null;

registrarAcao({
  id: 'dominio', categoria: 'obra', ordem: 42, nome: 'Ações de domínio', icone: 'fa-solid fa-chess-rook',
  resumo: 'O regente constrói, governa ou anima o povo.',
  regra: 'O regente faz duas ações de domínio, e elas contam como a ação dele neste período. Eventos, impostos e manutenção acontecem no turno de domínio de qualquer jeito, sem gastar a ação. Se o Mestre aceitar, outros personagens podem usar a própria ação para ajudar.',
  fonte: 'Heróis de Arton, p. 323 e 324',
  ajustes: [{ id: 'livre', tipo: 'caixa', padrao: false, rotulo: 'Mostrar para quem não é regente' }],
  exige: (ctx) => (dominiosDe(ctx.ator).length || ctx.mestre || ctx.ajustes.livre ? null : 'Ser regente de um domínio'),
  campos(ctx) {
    const lista = ctx.mestre || ctx.ajustes.livre ? todosOsDominios() : dominiosDe(ctx.ator);
    return [
      ...(lista.length ? [{ id: 'dominio', tipo: 'select', rotulo: 'Domínio', padrao: (dominiosDe(ctx.ator)[0] ?? lista[0]).uuid, opcoes: lista.map((d) => ({ valor: d.uuid, rotulo: d.name })) }] : []),
      { id: 'descricao', tipo: 'area', rotulo: 'As duas ações', padrao: '', exemplo: 'Governar e fazer um festival' },
      { id: 'onde', tipo: 'aviso', texto: 'As duas ações podem ser feitas na ficha do domínio, na aba Turno, com o T20 Hayd Bases e Domínios.' }
    ];
  },
  validar: (ctx) => (String(ctx.op.descricao).trim() ? null : 'Diga quais são as duas ações.'),
  atalhos: (ctx) => { const d = dominioDe(ctx); return d?.isOwner ? [{ id: 'dominio', icone: 'fa-solid fa-chess-rook', rotulo: `Abrir ${d.name}`, fazer: () => d.sheet.render(true) }] : []; },
  esperaMestre: true,
  concluir: async (ctx) => ({ tom: 'neutro', titulo: dominioDe(ctx) ? `Governou ${dominioDe(ctx).name}` : 'Governou o domínio', linhas: [ctx.op.descricao] }),
  escolha: (ctx) => ctx.op.descricao || dominioDe(ctx)?.name || 'escolhendo as ações'
});
