/** Treinamento (Livro Básico p. 277) e o que mais se consegue treinando. */
import { ganhosDoNivel } from '../niveis/regras-niveis.mjs';
import { efeitosMarcados, marcaDe } from './aplicar.mjs';
import { registrarAcao } from './registro-acoes.mjs';
import { beneficiosLivres, cdDeTreino, custoDoTreino, dinheiro } from './regras.mjs';
import { ATRIBUTOS, melhorAtributo, plural, rotuloAtributo } from './texto.mjs';

export const NOMES = { pv: 'PV do próximo nível', pm: 'PM do próximo nível', habilidade: 'Habilidade de classe do próximo nível', pericias: '+1 em todas as perícias' };
const ICONE = { pv: 'icons/svg/regen.svg', pm: 'icons/svg/daze.svg', habilidade: 'icons/svg/book.svg', pericias: 'icons/svg/upgrade.svg' };
/** Estes trocam algo na ficha no lugar de dar um benefício, e não contam no "um de cada". */
const TROCAS = {
  trocar: { nome: 'Trocar uma habilidade por outra', sai: 'O que sai', entra: 'O que entra' },
  grupo: { nome: 'Trocar um poder de grupo sem uso', sai: 'Poder de grupo', entra: 'Novo poder de grupo' },
  complicacao: { nome: 'Superar uma complicação', sai: 'Complicação' }
};

/** Benefícios de treinamento que a ficha tem agora. */
export function beneficiosAtuais(ator) {
  return [...efeitosMarcados(ator, 'treino'), ...ator.items.filter((i) => marcaDe(i)?.tipo === 'treino')]
    .map((doc) => ({ doc, ...marcaDe(doc) }));
}
/** `menos`: ids na ficha que não contam (o benefício que o Mestre está trocando). */
const recebidos = (ator, menos = []) => beneficiosAtuais(ator).filter((b) => !menos.includes(b.doc.id)).map((b) => b.beneficio);
export const beneficiosQueFaltam = (ctx, menos) => beneficiosLivres(ctx.nivel, recebidos(ctx.ator, menos));
const classesDe = (ator) => ator.items.filter((i) => i.type === 'classe').sort((a, b) => (b.system.niveis ?? 0) - (a.system.niveis ?? 0));
const poderesDe = (ator) => ator.items.filter((i) => ['poder', 'magia'].includes(i.type)).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

const somar = (lista) => (Array.isArray(lista) ? lista : [lista]).reduce((s, v) => s + (Number(v) || 0), 0);
/** Quanto de PV e PM o próximo nível daria, pela mesma conta do sistema. */
export function ganhoDoProximoNivel(ator, idDaClasse = null) {
  const classe = ator.items.get(idDaClasse) ?? classesDe(ator)[0];
  const a = ator.system.attributes;
  const bonus = Object.fromEntries(['pv', 'pm'].map((t) => [t, { nivel: somar(a[t]?.bonus?.nivel), par: somar(a[t]?.bonus?.nivelPar), impar: somar(a[t]?.bonus?.nivelImpar) }]));
  const con = Number(ator.system.atributos?.[ator.flags?.tormenta20?.substituirCon ?? 'con']?.value) || 0;
  const porNivel = classe ? { pv: Number(classe.system.pvPorNivel) || 0, pm: Number(classe.system.pmPorNivel) || 0 } : null;
  return ganhosDoNivel({ nivel: (Number(a.nivel?.value) || 1) + 1, porNivel, con, bonus });
}

/** Dá o benefício na ficha e devolve a frase do resultado. */
export async function darBeneficio(ctx, ap, qual, { classe = null, item = null } = {}) {
  const { ator, nivel } = ctx;
  const dados = { nivel, beneficio: qual };
  if (qual === 'habilidade') {
    if (item) {
      const criado = await ap.item(item, { tipo: 'treino', ...dados });
      return `Aprendeu ${criado?.name ?? 'a habilidade'} antes da hora.`;
    }
    await ap.efeito({ nome: 'Treinamento: habilidade do próximo nível', img: ICONE.habilidade, tipo: 'treino', dados, texto: 'Uma habilidade de classe do próximo nível, à sua escolha. Vale até subir de nível.' });
    return 'Recebe uma habilidade de classe do próximo nível: coloque-a na ficha.';
  }
  if (qual === 'pericias') {
    await ap.efeito({ nome: 'Treinamento: +1 em todas as perícias', img: ICONE.pericias, tipo: 'treino', dados, texto: 'Vale até subir de nível.', mudancas: [['system.modificadores.pericias.geral', 1]] });
    return '+1 em todas as perícias.';
  }
  const n = ganhoDoProximoNivel(ator, classe)[qual] ?? 0;
  const rotulo = qual.toUpperCase();
  if (!n) return `Os ${rotulo} do próximo nível são zero: some à mão se a mesa usa outra conta.`;
  await ap.efeito({ nome: `Treinamento: +${n} ${rotulo}`, img: ICONE[qual], tipo: 'treino', dados, texto: 'Vale até subir de nível.', mudancas: [[`system.attributes.${qual}.bonus.total`, n]] });
  if (ator.flags?.tormenta20?.lvlconfig?.manual) return `+${n} ${rotulo}. A ficha usa ${rotulo} manuais: some à mão no total.`;
  await ator.update({ [`system.attributes.${qual}.value`]: (Number(ator.system.attributes[qual].value) || 0) + n });
  return `+${n} ${rotulo}.`;
}

/** Recompensa "Poder" de uma busca: um benefício sorteado entre os que faltam. */
export async function beneficioSorteado(ctx, ap) {
  const livres = beneficiosQueFaltam(ctx);
  if (!livres.length) return 'Já tem todos os benefícios do próximo nível.';
  return darBeneficio(ctx, ap, livres[(await ctx.rolar(`1d${livres.length}`, 'Benefício')).total - 1]);
}

const custoDe = (ctx) => (ctx.op.beneficio === 'complicacao' || ctx.ajustes.custo === 'pago' ? custoDoTreino(ctx.nivel) : 0);

registrarAcao({
  id: 'treinamento', categoria: 'treino', ordem: 20, nome: 'Treinamento', icone: 'fa-solid fa-dumbbell',
  resumo: 'Adianta um benefício do próximo nível.',
  regra: 'Descreva o treino e escolha um atributo ligado a ele. São três testes contra CD 10 + metade do nível; com dois sucessos, recebe um benefício do próximo nível. Cada treinamento dá um benefício diferente, e eles se desfazem ao subir de nível, quando o nível de verdade chega. Falhar só custa o tempo.',
  fonte: 'Livro Básico, p. 277; Heróis de Arton, p. 287 (complicações)',
  ajustes: [
    { id: 'custo', tipo: 'select', padrao: 'livre', rotulo: 'Para treinar, é preciso', opcoes: [{ valor: 'livre', rotulo: 'Só descrever' }, { valor: 'mestre', rotulo: 'Um mestre ou livro' }, { valor: 'pago', rotulo: 'Pagar T$ 100 por nível' }] },
    { id: 'testes', tipo: 'numero', padrao: 3, min: 1, max: 6, rotulo: 'Testes' },
    { id: 'sucessos', tipo: 'numero', padrao: 2, min: 1, max: 6, rotulo: 'Sucessos para conseguir' },
    { id: 'cd', tipo: 'numero', padrao: 10, min: 0, rotulo: 'CD antes da metade do nível' },
    { id: 'acumula', tipo: 'caixa', padrao: false, rotulo: 'Os benefícios continuam ao subir de nível', dica: 'Variante do livro: ao juntar quatro, perde todos e sobe um nível na hora.' },
    { id: 'trocar', tipo: 'caixa', padrao: true, rotulo: 'Permitir trocar uma habilidade por outra' },
    { id: 'complicacao', tipo: 'caixa', padrao: true, rotulo: 'Permitir superar complicações', dica: 'A partir do 11º nível, por T$ 100 por nível. A ação em jogo continua a critério do Mestre.' }
  ],
  campos(ctx) {
    const { op, ajustes, ator } = ctx;
    const livres = beneficiosLivres(ctx.nivel, recebidos(ator));
    const ganho = ganhoDoProximoNivel(ator, op.classe);
    const opcoes = livres.map((b) => ({ valor: b, rotulo: NOMES[b] + (ganho[b] && b !== 'pericias' ? ` (+${ganho[b]})` : '') }));
    if (ajustes.trocar) opcoes.push({ valor: 'trocar', rotulo: TROCAS.trocar.nome });
    if (ctx.poder(/^(mao amiga|poder da amizade|parede de escudos)/) || op.beneficio === 'grupo') opcoes.push({ valor: 'grupo', rotulo: TROCAS.grupo.nome });
    if (ajustes.complicacao && ctx.nivel >= 11) opcoes.push({ valor: 'complicacao', rotulo: TROCAS.complicacao.nome });
    const campos = [
      { id: 'descricao', tipo: 'area', rotulo: 'Como vai treinar', padrao: '', exemplo: 'Duelos na arena toda manhã, contra gente maior do que eu.' },
      { id: 'atributo', tipo: 'select', rotulo: 'Atributo do treino', padrao: melhorAtributo(ctx.ator), opcoes: ATRIBUTOS.map((a) => ({ valor: a, rotulo: rotuloAtributo(a) })) },
      { id: 'beneficio', tipo: 'select', rotulo: 'O que quer ganhar', padrao: opcoes[0]?.valor, opcoes }
    ];
    const classes = classesDe(ator);
    if (['pv', 'pm'].includes(op.beneficio) && classes.length > 1) campos.push({ id: 'classe', tipo: 'select', rotulo: 'Classe do próximo nível', padrao: classes[0].id, opcoes: classes.map((c) => ({ valor: c.id, rotulo: c.name })) });
    if (op.beneficio === 'habilidade') campos.push({ id: 'item', tipo: 'item', rotulo: 'Habilidade', dica: 'Arraste do compêndio para ela entrar na ficha sozinha.' });
    const troca = TROCAS[op.beneficio];
    if (troca) {
      const poderes = poderesDe(ator);
      campos.push({ id: 'sai', tipo: 'select', rotulo: troca.sai, padrao: '', opcoes: [{ valor: '', rotulo: 'Escolha' }, ...poderes.map((i) => ({ valor: i.id, rotulo: i.name }))] });
      if (troca.entra) campos.push({ id: 'item', tipo: 'item', rotulo: troca.entra, dica: 'Arraste do compêndio.' });
    }
    if (ajustes.custo === 'mestre') campos.push({ id: 'mentor', tipo: 'texto', rotulo: 'Mestre ou livro', padrao: '', exemplo: 'Quem ou o que ensina' });
    return campos;
  },
  conta(ctx) {
    const custo = custoDe(ctx);
    const e = ctx.estruturas('treino');
    return [{ rotulo: 'CD', valor: String(cdDeTreino(ctx.nivel, ctx.ajustes.cd)) }, { rotulo: 'Sucessos', valor: `${ctx.ajustes.sucessos} de ${ctx.ajustes.testes}` },
      ...(e ? [{ rotulo: e.rotulo, valor: `+${e.valor}` }] : []), ...(custo ? [{ rotulo: 'Custo', valor: dinheiro(custo) }] : [])];
  },
  validar(ctx) {
    const { op } = ctx;
    if (!op.beneficio) return 'Já recebeu todos os benefícios do próximo nível.';
    if (!String(op.descricao).trim()) return 'Descreva o treino.';
    if (ctx.ajustes.custo === 'mestre' && !String(op.mentor).trim()) return 'Diga com quem ou com o que vai treinar.';
    if (TROCAS[op.beneficio] && !op.sai) return 'Escolha o que sai da ficha.';
    if (TROCAS[op.beneficio]?.entra && !op.item) return 'Arraste o que entra no lugar.';
    return null;
  },
  async iniciar(ctx, ap) {
    const custo = custoDe(ctx);
    if (await ap.pagar(custo)) return { custo };
    ui.notifications.warn(`O treinamento custa ${dinheiro(custo)}.`);
    return false;
  },
  testes(ctx) {
    const e = ctx.estruturas('treino');
    return Array.from({ length: ctx.ajustes.testes }, (_, i) => ({
      id: `t${i}`, rotulo: `${i + 1}º teste`, dia: Math.round((ctx.dias * (i + 1)) / ctx.ajustes.testes), tipo: 'atributo', chave: ctx.op.atributo,
      cd: cdDeTreino(ctx.nivel, ctx.ajustes.cd), bonus: e ? [e] : []
    }));
  },
  async concluir(ctx, ap) {
    const sucessos = ctx.res.filter((r) => r.ok).length;
    const pago = ctx.dados.custo ? [`Pagou ${dinheiro(ctx.dados.custo)} pelo treinamento.`] : [];
    if (sucessos < ctx.ajustes.sucessos) return { tom: 'neutro', titulo: 'O treino não rendeu', linhas: [`${plural(sucessos, 'sucesso', 'sucessos')} de ${ctx.ajustes.sucessos}.`, ...pago] };
    const { op } = ctx;
    if (TROCAS[op.beneficio]) {
      const saiu = await ap.removerItem(op.sai);
      const entrou = TROCAS[op.beneficio].entra ? await ap.item(op.item) : null;
      const titulo = op.beneficio === 'complicacao' ? `Superou ${saiu?.name ?? 'a complicação'}` : `Trocou ${saiu?.name ?? 'a habilidade'} por ${entrou?.name ?? 'outra'}`;
      return { tom: 'bom', titulo, linhas: [...(op.beneficio === 'complicacao' ? ['O poder que ela deu continua na ficha.'] : []), ...pago] };
    }
    const linhas = [await darBeneficio(ctx, ap, op.beneficio, op), ...pago];
    if (ctx.ajustes.acumula && beneficiosAtuais(ctx.ator).length >= 4) linhas.push('Juntou quatro benefícios: sobe um nível agora e perde os quatro.');
    return { tom: 'bom', titulo: 'O treinamento deu certo', linhas };
  },
  escolha: (ctx) => `${rotuloAtributo(ctx.op.atributo)}, ${(NOMES[ctx.op.beneficio] ?? TROCAS[ctx.op.beneficio]?.nome ?? '').toLowerCase().replace(/\bp([vm])\b/g, (_, l) => `P${l.toUpperCase()}`)}`
});
