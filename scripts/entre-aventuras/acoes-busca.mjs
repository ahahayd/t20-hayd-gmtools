/** Busca: três desafios e as consequências da Tabela 6-7. Livro Básico p. 278 e 279. */
import { registrarAcao } from './registro-acoes.mjs';
import { beneficioSorteado } from './acoes-treino.mjs';
import { CASTIGOS, DESAFIOS, RECOMPENSAS, cdDaBusca, consequenciaDaBusca, dinheiro, valorDaRuina } from './regras.mjs';
import { sortearMaldicao } from './aplicar.mjs';
import { listaDePericias, plural } from './texto.mjs';

const NOMES = {
  riqueza: 'Tesouro (riqueza)', item: 'Tesouro (item)', tesouro: 'Tesouro (riqueza e item)', favor: 'Favor', informacao: 'Informação', poder: 'Poder',
  'ruina-menor': 'Ruína (perda menor)', 'ruina-maior': 'Ruína (perda maior)', abalo: 'Abalo', complicacao: 'Complicação', ferimento: 'Ferimento', maldicao: 'Maldição'
};
const PROPOSITOS = {
  livre: { nome: 'O que o personagem quiser' },
  dadiva: { nome: 'Dádiva de deus menor', dica: 'Cada recompensa vira uma dádiva à escolha.' },
  vestigio: { nome: 'Vestígio familiar', dica: 'Depois da busca, falta o ritual de T$ 100.' }
};

const porNivel = (ap, nome, recurso, texto) => ap.efeito({
  nome, img: recurso === 'pm' ? 'icons/svg/daze.svg' : 'icons/svg/blood.svg', tipo: 'aventura', texto,
  mudancas: [[`system.attributes.${recurso}.bonus.nivel`, -1]]
});
const abalo = async (ctx, ap) => {
  await porNivel(ap, 'Abalo da busca', 'pm', 'Os PM máximos diminuem em 1 por nível durante a próxima aventura.');
  return `−${ctx.nivel} PM máximos na próxima aventura.`;
};

/** Cada consequência aplica o que dá na ficha e devolve a frase. */
const APLICAR = {
  riqueza: (ctx, ap) => ap.tesouro('riqueza', ctx.nivel),
  item: (ctx, ap) => ap.tesouro('item', ctx.nivel),
  tesouro: (ctx, ap) => ap.tesouro('tesouro', ctx.nivel),
  favor: () => 'um NPC ou organização deve uma ajuda, que vale por uma cena. O jogador escolhe, o Mestre aprova.',
  informacao: () => 'uma resposta que valha a pena. O jogador escolhe, o Mestre aprova.',
  poder: (ctx, ap) => beneficioSorteado(ctx, ap),
  abalo,
  complicacao: () => 'algo volta para cobrar no futuro. O Mestre define.',
  async ferimento(ctx, ap) {
    await porNivel(ap, 'Ferimento da busca', 'pv', 'Os PV máximos diminuem em 1 por nível durante a próxima aventura. Cura não remove.');
    return `−${ctx.nivel} PV máximos na próxima aventura. Cura não remove.`;
  },
  async maldicao(ctx, ap) {
    const qual = await sortearMaldicao();
    return ap.maldicao(qual, qual === 'isolamento' ? (await ctx.rolar('1d4', 'Sentido')).total : null);
  },
  'ruina-menor': (ctx, ap) => ruina(ctx, ap, false),
  'ruina-maior': (ctx, ap) => ruina(ctx, ap, true)
};
async function ruina(ctx, ap, maior) {
  const valor = valorDaRuina(ctx.nivel, maior);
  if (await ap.pagar(valor)) return `perdeu ${dinheiro(valor)}. Pode entregar itens desse valor no lugar, combinando com o Mestre.`;
  return `não tinha ${dinheiro(valor)} para perder e sofre um Abalo: ${await abalo(ctx, ap)}`;
}

const quantas = (ctx) => consequenciaDaBusca(ctx.res.filter((r) => r.ok).length, ctx.op.ousada);

registrarAcao({
  semTroca: true,
  id: 'busca', categoria: 'busca', ordem: 30, nome: 'Busca', icone: 'fa-solid fa-compass',
  resumo: 'Vai atrás de algo que importa para o personagem.',
  regra: 'Conte o que o personagem quer e como vai atrás. São três desafios contra CD 20 + metade do nível: você escolhe a primeira perícia, o Mestre a segunda, e 2d12 sorteiam a terceira. Com dois sucessos, consegue e ganha uma recompensa; com três, duas. Sem nenhum, sofre um castigo. Habilidades que dão bônus ou trocam a perícia não valem em buscas; usos criativos delas e boas ideias, sim: podem render de +2 a +5 num teste.',
  fonte: 'Livro Básico, p. 278',
  ajustes: [
    { id: 'consequencia', tipo: 'select', padrao: 'rolar', rotulo: 'Recompensas e castigos', opcoes: [{ valor: 'rolar', rotulo: 'Rolar na Tabela 6-7' }, { valor: 'escolher', rotulo: 'O Mestre escolhe' }] },
    { id: 'ousada', tipo: 'caixa', padrao: false, rotulo: 'Permitir busca ousada', dica: 'Variante do Livro Básico, p. 278: CD +5 e uma recompensa a mais com dois ou três sucessos.' },
    { id: 'cd', tipo: 'numero', padrao: 20, min: 0, rotulo: 'CD antes da metade do nível' }
  ],
  campos(ctx) {
    const pericias = listaDePericias(ctx.ator);
    const { op, dados } = ctx;
    return [
      { id: 'objetivo', tipo: 'area', rotulo: 'O que procura e como', padrao: '', exemplo: 'Achar o covil do vampiro que matou minha família, perguntando nas aldeias do sul.' },
      { id: 'proposito', tipo: 'select', rotulo: 'Objetivo', padrao: 'livre', dica: PROPOSITOS[op.proposito]?.dica, opcoes: Object.entries(PROPOSITOS).map(([valor, p]) => ({ valor, rotulo: p.nome })) },
      { id: 'primeira', tipo: 'select', rotulo: '1ª perícia (jogador)', padrao: 'inve', opcoes: pericias },
      { id: 'segunda', tipo: 'select', mestre: true, rotulo: '2ª perícia (Mestre)', padrao: '', opcoes: [{ valor: '', rotulo: 'O Mestre escolhe' }, ...pericias] },
      ...(ctx.ajustes.ousada ? [{ id: 'ousada', tipo: 'caixa', padrao: false, rotulo: 'Busca ousada: CD +5 e uma recompensa a mais' }] : []),
      ...(ctx.mestre || op.criativo ? [
        { id: 'criativo', tipo: 'numero', mestre: true, padrao: 0, min: 0, max: 5, rotulo: 'Bônus por uma boa ideia', dica: 'De +2 a +5, num teste só.' },
        ...(op.criativo ? [{ id: 'criativoEm', tipo: 'select', mestre: true, padrao: '0', rotulo: 'No teste', opcoes: ['1º', '2º', '3º'].map((rotulo, i) => ({ valor: String(i), rotulo })) }] : [])
      ] : []),
      ...(dados.terceira ? [{ id: 'desafio', tipo: 'aviso', texto: `2d12 deu ${dados.terceira}: ${ctx.pericia(DESAFIOS[dados.terceira][0])}. ${DESAFIOS[dados.terceira][1]}, por exemplo.` }] : []),
      { id: 'habilidades', tipo: 'aviso', texto: 'Pelo livro, habilidades que dão bônus ou trocam a perícia não valem em buscas (Livro Básico, p. 278).' }
    ];
  },
  conta(ctx) {
    const e = ctx.estruturas('busca');
    return [{ rotulo: 'CD', valor: String(cdDaBusca(ctx.nivel, ctx.op.ousada, ctx.ajustes.cd)) }, ...(e ? [{ rotulo: e.rotulo, valor: `+${e.valor}` }] : [])];
  },
  validar: (ctx) => (String(ctx.op.objetivo).trim() ? null : 'Conte o que o personagem procura.'),
  pendente: (ctx) => (ctx.op.segunda ? null : 'O Mestre escolhe a segunda perícia.'),
  iniciar: async (ctx) => ({ terceira: (await ctx.rolar('2d12', 'Terceiro desafio')).total }),
  testes(ctx) {
    const { op, dados } = ctx;
    const e = ctx.estruturas('busca');
    const terceira = DESAFIOS[dados.terceira];
    const chaves = [op.primeira, op.segunda, terceira?.[0]];
    return chaves.map((chave, i) => ({
      id: `b${i}`, rotulo: chave ? ctx.pericia(chave) : ['', 'Escolha do Mestre', '2d12 na Tabela 6-6'][i], dica: i === 2 && terceira ? terceira[1] : '',
      dia: Math.round((ctx.dias * (i + 1)) / 3), tipo: 'pericia', chave, cd: cdDaBusca(ctx.nivel, op.ousada, ctx.ajustes.cd),
      bonus: [...(e ? [e] : []), ...(op.criativo && Number(op.criativoEm) === i ? [{ rotulo: 'Boa ideia', valor: op.criativo }] : [])]
    }));
  },
  decisao(ctx) {
    if (ctx.ajustes.consequencia !== 'escolher') return null;
    const { castigos, recompensas } = quantas(ctx);
    if ((!castigos && !recompensas) || (recompensas && ctx.op.proposito === 'dadiva')) return null;
    const lista = castigos ? CASTIGOS : RECOMPENSAS;
    return { mestre: true, titulo: castigos ? 'Escolha o castigo' : 'Escolha as recompensas', quantas: castigos || recompensas, opcoes: lista.filter(Boolean).map((valor) => ({ valor, rotulo: NOMES[valor] })) };
  },
  async concluir(ctx, ap) {
    const { consegue, castigos, recompensas } = quantas(ctx);
    const titulo = consegue ? 'Conseguiu o que queria' : 'Não conseguiu o que queria';
    if (!castigos && !recompensas) return { tom: 'neutro', titulo, linhas: ['Um sucesso: sem castigo.'] };
    if (recompensas && ctx.op.proposito === 'dadiva') return { tom: 'bom', titulo, linhas: [`Recebe ${plural(recompensas, 'dádiva', 'dádivas')} à escolha, se cumprir os pré-requisitos.`] };
    const tabela = castigos ? CASTIGOS : RECOMPENSAS;
    const linhas = [];
    for (let i = 0; i < (castigos || recompensas); i++) {
      const qual = ctx.dados.decisao?.[i] ?? tabela[(await ctx.rolar('1d6', castigos ? 'Castigo' : 'Recompensa')).total];
      linhas.push(`${NOMES[qual]}: ${await APLICAR[qual](ctx, ap)}`);
    }
    if (consegue && ctx.op.proposito === 'vestigio') linhas.push('Falta o ritual de T$ 100 para despertar o vestígio.');
    return { tom: castigos ? 'ruim' : 'bom', titulo, linhas };
  },
  escolha: (ctx) => String(ctx.op.objetivo || 'ainda escrevendo').slice(0, 140)
});
