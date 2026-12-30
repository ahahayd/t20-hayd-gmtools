/** Busca: três desafios e as consequências da Tabela 6-7. Livro Básico p. 278 e 279. */
import { registrarAcao } from './registro-acoes.mjs';
import { NOMES as BENEFICIOS, beneficioSorteado, beneficiosQueFaltam, darBeneficio } from './acoes-treino.mjs';
import { CASTIGOS, DESAFIOS, MALDICOES, RECOMPENSAS, acertarGanhos, cdDaBusca, consequenciaDaBusca, dinheiro, juntarFeitos, valorDaRuina } from './regras.mjs';
import { Aplicador, sortearMaldicao } from './aplicar.mjs';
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

const MALDICAO = { debilidade: 'Debilidade', doenca: 'Doença', fraqueza: 'Fraqueza', isolamento: 'Isolamento' };
const SEM_ITEM = 'o item não foi encontrado: coloque-o na ficha.';
const doItem = async (ap, uuid) => (await ap.item(uuid))?.name ?? SEM_ITEM;

/** Poder: o que o Mestre arrastou, o benefício que ele marcou ou um sorteado. */
async function poder(ctx, ap, e) {
  if (!e.item) return e.beneficio && e.beneficio !== 'sortear' ? darBeneficio(ctx, ap, e.beneficio) : beneficioSorteado(ctx, ap);
  const marca = e.fica ? null : { tipo: 'treino', nivel: ctx.nivel, beneficio: 'habilidade' };
  const criado = await ap.item(e.item, marca, { categoria: 'Busca', nivel: ctx.nivel });
  return criado ? `${criado.name}.${e.fica ? '' : ' Vale até subir de nível.'}` : SEM_ITEM;
}

/** Cada consequência aplica o que dá na ficha e devolve a frase. `e` é o que o Mestre escolheu, se escolheu. */
const APLICAR = {
  riqueza: (ctx, ap) => ap.tesouro('riqueza', ctx.nivel),
  item: (ctx, ap, e) => (e.item ? doItem(ap, e.item) : ap.tesouro('item', ctx.nivel)),
  tesouro: async (ctx, ap, e) => (e.item ? `${await ap.tesouro('riqueza', ctx.nivel)}, ${await doItem(ap, e.item)}` : ap.tesouro('tesouro', ctx.nivel)),
  favor: (ctx, ap, e) => e.texto || 'um NPC ou organização deve uma ajuda, que vale por uma cena. O jogador escolhe, o Mestre aprova.',
  informacao: (ctx, ap, e) => e.texto || 'uma resposta que valha a pena. O jogador escolhe, o Mestre aprova.',
  poder,
  abalo,
  complicacao: (ctx, ap, e) => e.texto || 'algo volta para cobrar no futuro. O Mestre define.',
  async ferimento(ctx, ap) {
    await porNivel(ap, 'Ferimento da busca', 'pv', 'Os PV máximos diminuem em 1 por nível durante a próxima aventura. Cura não remove.');
    return `−${ctx.nivel} PV máximos na próxima aventura. Cura não remove.`;
  },
  async maldicao(ctx, ap, e) {
    const qual = MALDICOES.includes(e.maldicao) ? e.maldicao : await sortearMaldicao();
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
/** De que lado da Tabela 6-7 a busca caiu e quantos resultados ela dá. As dádivas não vêm da tabela. */
function sorte(ctx) {
  const { castigos, recompensas } = quantas(ctx);
  if (castigos) return { lado: 'castigo', n: castigos };
  return { lado: 'recompensa', n: ctx.op.proposito === 'dadiva' ? 0 : recompensas };
}

const tabelaDe = (lado) => (lado === 'castigo' ? CASTIGOS : RECOMPENSAS);
/** Um resultado da tabela, rolado ou escolhido, com a anotação do que ele pôs na ficha. */
async function darGanho(ctx, lado, escolha) {
  const e = typeof escolha === 'string' ? { qual: escolha } : escolha ?? {};
  const escolhido = tabelaDe(lado).includes(e.qual) && e.qual;
  const d6 = escolhido ? null : (await ctx.rolar('1d6', lado === 'castigo' ? 'Castigo' : 'Recompensa')).total;
  const qual = escolhido || tabelaDe(lado)[d6];
  const ap = new Aplicador(ctx.ator);
  try {
    return { lado, qual, d6, texto: await APLICAR[qual](ctx, ap, escolhido ? e : {}), feito: ap.feito };
  } catch (erro) { await ap.desfazer(); throw erro; }
}
const fraseDe = (g) => `${g.d6 ? `D6: ${g.d6}. ` : ''}${NOMES[g.qual]}: ${g.texto}`;

registrarAcao({
  semTroca: true,
  mestreDecide: true,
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
    const { lado, n } = sorte(ctx);
    const faltam = n - acertarGanhos(ctx.dados.ganhos, lado, n).ficam.length;
    return faltam ? { mestre: true, ganhos: true, lado, titulo: lado === 'castigo' ? 'Escolha o castigo' : faltam > 1 ? 'Escolha as recompensas' : 'Escolha a recompensa', quantas: faltam } : null;
  },
  /** O que o Mestre preenche para escolher um resultado. `atual` é o que ele está trocando. */
  camposDoGanho(ctx, lado, e, atual = null) {
    const campos = [{ id: 'qual', tipo: 'select', rotulo: lado === 'castigo' ? 'Castigo' : 'Recompensa', opcoes: [{ valor: 'rolar', rotulo: 'Rolar 1d6 na Tabela 6-7' }, ...tabelaDe(lado).filter(Boolean).map((valor) => ({ valor, rotulo: NOMES[valor] }))] }];
    if (['item', 'tesouro'].includes(e.qual)) campos.push({ id: 'item', tipo: 'item', rotulo: 'Item', dica: 'Arraste um item para cá, ou deixe vazio para rolar na tabela de tesouros.' });
    if (e.qual === 'poder') {
      if (!e.item) campos.push({ id: 'beneficio', tipo: 'select', rotulo: 'Benefício', opcoes: [{ valor: 'sortear', rotulo: 'Sortear' }, ...beneficiosQueFaltam(ctx, [...(atual?.feito.efeitos ?? []), ...(atual?.feito.itens ?? [])]).map((valor) => ({ valor, rotulo: BENEFICIOS[valor] }))] });
      campos.push({ id: 'item', tipo: 'item', rotulo: e.item ? 'Poder' : 'Ou um poder específico', dica: 'Arraste um poder para cá: ele vai direto para a ficha.' });
      if (e.item) campos.push({ id: 'fica', tipo: 'caixa', rotulo: 'Continua na ficha depois de subir de nível', dica: 'Pelo livro, a recompensa é um benefício de treinamento, que acaba ao subir de nível.' });
    }
    if (e.qual === 'maldicao') campos.push({ id: 'maldicao', tipo: 'select', rotulo: 'Qual', opcoes: [{ valor: 'sortear', rotulo: 'Sortear' }, ...MALDICOES.map((valor) => ({ valor, rotulo: MALDICAO[valor] }))] });
    if (['favor', 'informacao', 'complicacao'].includes(e.qual)) campos.push({ id: 'texto', tipo: 'area', rotulo: 'Qual', exemplo: { favor: 'O capitão do porto leva o grupo até Collen.', informacao: 'O covil fica sob o moinho velho.', complicacao: 'O dono da relíquia descobriu quem a levou.' }[e.qual] });
    return campos;
  },
  async trocarGanho(ctx, indice, escolha) {
    const ganhos = foundry.utils.deepClone(ctx.dados.ganhos);
    const velho = ganhos[indice];
    await new Aplicador(ctx.ator, velho.feito).desfazer();
    ganhos[indice] = await darGanho(ctx, velho.lado, escolha);
    return ganhos;
  },
  async concluir(ctx, ap) {
    const { consegue, recompensas } = quantas(ctx);
    const { lado, n } = sorte(ctx);
    const titulo = consegue ? 'Conseguiu o que queria' : 'Não conseguiu o que queria';
    const { ficam: ganhos, saem } = acertarGanhos(ctx.dados.ganhos, lado, n);
    for (const g of saem) await new Aplicador(ctx.ator, g.feito).desfazer();
    const anotar = () => { ap.feito = juntarFeitos(ganhos.map((g) => g.feito)); };
    anotar();
    for (const escolha of Array.from({ length: n - ganhos.length }, (_, i) => ctx.dados.decisao?.[i])) {
      ganhos.push(await darGanho(ctx, lado, escolha));
      anotar();
    }
    Object.assign(ctx.dados, { ganhos, decisao: null });
    if (consegue && ctx.op.proposito === 'dadiva') return { tom: 'bom', titulo, linhas: [`Recebe ${plural(recompensas, 'dádiva', 'dádivas')} à escolha, se cumprir os pré-requisitos.`] };
    if (!n) return { tom: 'neutro', titulo, linhas: ['Um sucesso: sem castigo.'] };
    return { tom: lado === 'castigo' ? 'ruim' : 'bom', titulo, linhas: [...ganhos.map(fraseDe), ...(consegue && ctx.op.proposito === 'vestigio' ? ['Falta o ritual de T$ 100 para despertar o vestígio.'] : [])] };
  },
  escolha: (ctx) => String(ctx.op.objetivo || 'ainda escrevendo').slice(0, 140)
});
