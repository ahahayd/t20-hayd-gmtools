/**
 * O dinheiro que os personagens ganham sai de algum lugar: o caixa de um
 * Mercado do T20 Hayd Loja, que faz as vezes da cidade. Vendedor não conta.
 */
import { regrasGerais } from './estado.mjs';
import { tirarDoCaixa } from './regras.mjs';

const LOJA = 't20-hayd-loja';
const PAGAR = 'entreAventurasMercado';
const SEM_CARTAO = { t20lojaInterno: true };
const configDe = (a) => a.flags?.[LOJA]?.mercador ?? {};
const ehMercado = (a) => a?.type === `${LOJA}.mercador` && configDe(a).estilo !== 'vendedor';
const semLimite = (a) => configDe(a).caixaIlimitado ?? configDe(a).comunidade === 'metropole';
const naCena = (a) => [canvas?.scene, game.scenes?.active].some((c) => c?.tokens.some((t) => t.actorId === a.id));

export const mercados = () => (game.modules.get(LOJA)?.active ? game.actors.filter((a) => ehMercado(a) && configDe(a).ativo !== false).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) : []);
/** O jogador só vê os que a loja também mostraria, e o do período. */
const conhecidos = (p) => mercados().filter((a) => game.user.isGM || a.uuid === p?.mercado || configDe(a).sempreAMostra || naCena(a) || a.testUserPermission(game.user, 'LIMITED'));

export const paga = (ctx) => regrasGerais().mercado && (typeof ctx.def.paga === 'function' ? !!ctx.def.paga(ctx) : !!ctx.def.paga);

/** O campo que toda ação que dá dinheiro ganha. */
export function campoDoMercado(ctx) {
  if (!paga(ctx)) return [];
  const lista = conhecidos(ctx.periodo);
  const escolhido = fromUuidSync(ctx.op.mercado || '');
  if (escolhido && ehMercado(escolhido) && !lista.includes(escolhido)) lista.push(escolhido);
  if (!lista.length) return [{ id: 'semMercado', tipo: 'aviso', texto: 'O que o personagem ganhar deve ser descontado do dinheiro da cidade. Com o T20 Hayd Loja e um Mercado no mundo, isso é automático.' }];
  const padrao = lista.some((a) => a.uuid === ctx.periodo?.mercado) ? ctx.periodo.mercado : ctx.periodo?.mercado === '' ? '' : lista[0].uuid;
  return [{ id: 'mercado', tipo: 'select', rotulo: 'Cidade', dica: 'O dinheiro sai do caixa deste mercado.', padrao, opcoes: [...lista.map((a) => ({ valor: a.uuid, rotulo: a.name })), { valor: '', rotulo: 'Outro lugar' }] }];
}

/* ─── Caixa ──────────────────────────────────────────────────────────────── */

let socket = null;
let fila = Promise.resolve();

/** Tira (ou devolve, se negativo) e diz quanto saiu, em cobre. Um pedido por vez. */
function mexer(uuid, cobre) {
  const agora = fila.then(async () => {
    const ator = await fromUuid(uuid);
    if (!ehMercado(ator) || !Number.isFinite(cobre)) return 0;
    if (semLimite(ator)) return cobre;
    const { moedas, pago } = tirarDoCaixa(ator.system.dinheiro, cobre);
    if (pago) await ator.update(Object.fromEntries(Object.entries(moedas).map(([m, v]) => [`system.dinheiro.${m}`, v])), SEM_CARTAO);
    return pago;
  });
  fila = agora.catch(() => 0);
  return agora;
}

export function registrarSocketDoMercado(s) {
  socket = s;
  s.register(PAGAR, (uuid, cobre) => (cobre > 0 ? mexer(uuid, cobre) : 0));
}

/** null: não havia Mestre conectado para mexer no caixa. */
export async function tirarDoMercado(uuid, cobre) {
  if (game.user.isGM) return mexer(uuid, cobre);
  return socket && game.users.activeGM ? socket.executeAsGM(PAGAR, uuid, cobre) : null;
}
export const devolverAoMercado = (uuid, cobre) => mexer(uuid, -cobre);
