/**
 * Poder da Amizade — regras.
 *
 * Funções puras: nada aqui toca em documentos do Foundry.
 */

/** Alcance médio, em metros. */
export const ALCANCE = 30;
/** Bônus em testes de perícia perto do melhor amigo. */
export const BONUS = 2;
/** Mudança no custo das habilidades que têm o amigo como alvo. */
export const CUSTO = -1;

/** Condições de qualquer um dos dois que impedem trocar olhares. */
const SEM_OLHARES = ['morto', 'dead', 'inconsciente', 'cego', 'invisivel'];

/** Flag do poder, já normalizada: `{ amigo: id|null, luto: boolean }`. */
export function normalizarEstado(registro) {
  const amigo = typeof registro?.amigo === 'string' && registro.amigo ? registro.amigo : null;
  return { amigo, luto: !!(amigo && registro?.luto) };
}

/** Alguma das condições (Set ou lista de ids) impede trocar olhares? */
export function semOlhares(...condicoes) {
  return condicoes.some((lista) => [...(lista ?? [])].some((id) => SEM_OLHARES.includes(id)));
}

/**
 * Os dois estão perto e se vendo?
 *
 * Teatro da mente, ou cena sem o token de um deles: não há o que medir, então
 * vale como se estivessem se vendo e o jogador desmarca quando não for o caso.
 */
export function seVeem({ luto, condicoes = [], teatro, meus = 0, dele = 0, algumParAlcanca }) {
  if (luto || semOlhares(...condicoes)) return false;
  if (teatro || !meus || !dele) return true;
  return !!algumParAlcanca?.();
}

/** Cena de ilustração: sem grade e sem visão de token. */
export function ehTeatroDaMente({ semGrade, visaoDeToken } = {}) {
  return !!semGrade && !visaoDeToken;
}

/**
 * O efeito de uso deve vir marcado?
 *
 * O automático só fala quando a situação MUDA (`auto` é a última situação
 * gravada). Enquanto ela for a mesma, vale o que o jogador deixou.
 */
export function deveLigar({ situacao, auto, ligadoAgora }) {
  return auto === situacao ? !!ligadoAgora : !!situacao;
}

/**
 * Nomes das habilidades que gastam PM. O efeito de custo só aparece nelas:
 * oferecido em todo poder, ele abriria a janela de uso até nos gratuitos.
 *
 * `itens`: [{ nome, tipo, custo, custosDeUso: number[] }]
 */
export function habilidadesComCusto(itens = []) {
  const nomes = itens
    .filter((i) => i.tipo === 'magia'
      || (i.tipo === 'poder' && (Number(i.custo) > 0 || (i.custosDeUso ?? []).some((c) => Number(c) > 0))))
    .map((i) => String(i.nome ?? '').trim())
    .filter(Boolean);
  return [...new Set(nomes)].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
