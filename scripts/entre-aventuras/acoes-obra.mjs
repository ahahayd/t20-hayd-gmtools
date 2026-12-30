/**
 * Bases, domínios e negócios. As obras e as ações de domínio são feitas nas
 * fichas do T20 Hayd Bases e Domínios; aqui fica só o que o personagem fez.
 * Heróis de Arton, cap. 3; negócios: Fim dos Tempos, Arco 2.
 */
import { acompanhar, apiDe, basesDe, dominiosDe, haNegocios, negociosDe, temBasesEDominios, todosOsDominios } from './estruturas.mjs';
import { slotDe } from './estado.mjs';
import { registrarAcao } from './registro-acoes.mjs';

const baseDe = (ctx) => basesDe(ctx.ator).find((b) => b.uuid === ctx.op.base) ?? null;
const semAcesso = (doc) => (doc && !doc.isOwner ? `${doc.name}: quem abre a obra é o Mestre.` : null);
/** Onde os testes são feitos: na ficha do outro módulo ou, sem ele, na mesa. */
const aviso = (comModulo, semModulo) => ({ id: 'onde', tipo: 'aviso', texto: temBasesEDominios() ? comModulo : semModulo });

registrarAcao({
  id: 'obra', categoria: 'obra', ordem: 40, nome: 'Obra da base', icone: 'fa-solid fa-trowel-bricks',
  porFora: true,
  resumo: 'Constrói, amplia, conserta ou administra a base.',
  regra: 'Cada obra gasta a ação e o custo dela, e pede um teste de Nobreza ou de outra perícia que o Mestre aceite. Outros personagens podem usar a própria ação para ajudar. Se falhar, dá para tentar de novo pagando outra vez.',
  fonte: 'Heróis de Arton, cap. 3',
  campos(ctx) {
    const bases = basesDe(ctx.ator);
    return [
      ...(bases.length ? [{ id: 'base', tipo: 'select', rotulo: 'Base', padrao: bases[0].uuid, opcoes: bases.map((b) => ({ valor: b.uuid, rotulo: b.name })) }] : []),
      { id: 'descricao', tipo: 'area', rotulo: 'A obra', padrao: '', exemplo: 'Construir uma forja no porão' },
      aviso('A obra, com o custo e os testes, é feita na ficha da base, com o T20 Hayd Bases e Domínios.', 'As obras, com o custo e os testes, ficam no T20 Hayd Bases e Domínios, que não está ativo. Sem ele, façam os testes por fora.')
    ];
  },
  conta: (ctx) => ctx.ajudas().filter((a) => a.em === 'obra' && a.bonus).map((a) => ({ rotulo: `Ajuda de ${a.ator.name}`, valor: `+${a.bonus}` })),
  validar: (ctx) => (String(ctx.op.descricao).trim() ? null : 'Diga qual é a obra.'),
  atalhos: (ctx) => { const b = baseDe(ctx); return b?.isOwner ? [{ id: 'base', icone: 'fa-solid fa-trowel-bricks', rotulo: `Abrir ${b.name}`, fazer: () => b.sheet.render(true) }] : []; },
  esperaMestre: true,
  concluir: async (ctx) => ({ tom: 'neutro', titulo: baseDe(ctx) ? `Trabalhou em ${baseDe(ctx).name}` : 'Trabalhou na base', linhas: [ctx.op.descricao] }),
  escolha: (ctx) => ctx.op.descricao || baseDe(ctx)?.name || 'escolhendo a obra'
});

/* ─── Empreendimento, sem gastar a ação ──────────────────────────────────── */

const empreendimentosDe = (ctx) => basesDe(ctx.ator).filter((b) => b.system.tipo === 'empreendimento');
const empresaDe = (ctx) => empreendimentosDe(ctx).find((b) => b.uuid === ctx.op.base) ?? null;

registrarAcao({
  extra: true, id: 'renda', categoria: 'obra', ordem: 43, nome: 'Renda do empreendimento', icone: 'fa-solid fa-sack-dollar',
  resumo: 'Um residente cuida das contas da base.',
  regra: 'Uma vez por intervalo entre aventuras, um residente testa Inteligência mais os cômodos que a base pode ter, e ela rende o resultado em TO. Quem gasta a ação administrando recebe o dobro.',
  fonte: 'Heróis de Arton, tipos de bases',
  exige: (ctx) => (empreendimentosDe(ctx).length ? null : 'Morar numa base do tipo Empreendimento'),
  campos(ctx) {
    const lista = empreendimentosDe(ctx);
    return lista.length > 1 ? [{ id: 'base', tipo: 'select', rotulo: 'Base', padrao: lista[0].uuid, opcoes: lista.map((b) => ({ valor: b.uuid, rotulo: b.name })) }] : [{ id: 'base', tipo: 'fixo', padrao: lista[0]?.uuid ?? '' }];
  },
  validar(ctx) {
    // É uma vez por base.
    const outro = ctx.outros().find((a) => { const s = slotDe(a, ctx.slot); return s?.op?.base === ctx.op.base && s.estado !== 'rascunho'; });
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
      aviso('As duas ações são feitas na ficha do domínio, na aba Turno, com o T20 Hayd Bases e Domínios.', 'As ações de domínio ficam no T20 Hayd Bases e Domínios, que não está ativo. Sem ele, façam os testes por fora.')
    ];
  },
  validar: (ctx) => (String(ctx.op.descricao).trim() ? null : 'Diga quais são as duas ações.'),
  atalhos: (ctx) => { const d = dominioDe(ctx); return d?.isOwner ? [{ id: 'dominio', icone: 'fa-solid fa-chess-rook', rotulo: `Abrir ${d.name}`, fazer: () => d.sheet.render(true) }] : []; },
  esperaMestre: true,
  concluir: async (ctx) => ({ tom: 'neutro', titulo: dominioDe(ctx) ? `Governou ${dominioDe(ctx).name}` : 'Governou o domínio', linhas: [ctx.op.descricao] }),
  escolha: (ctx) => ctx.op.descricao || dominioDe(ctx)?.name || 'escolhendo as ações'
});
