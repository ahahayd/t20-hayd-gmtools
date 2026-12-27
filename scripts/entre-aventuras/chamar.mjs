/** Chamar os jogadores: abrir a janela na tela deles e fazer o botão da barraca brilhar. */
import { contexto } from './contexto.mjs';
import { participantes, periodo, slotsDe } from './estado.mjs';
import { faltamTestes, pendenciaDe } from './jogo.mjs';

const ABRIR = 'entreAventurasAbrir';
const BOTAO = 't20g-entre-aventuras';
let socket = null;

export function registrarSocketDaChamada(s, abrir) {
  socket = s;
  s.register(ABRIR, async (id) => {
    // O período chega por outro caminho: espera um instante se a janela for chamada antes dele.
    for (let i = 0; i < 20 && periodo()?.id !== id; i++) await new Promise((ok) => { setTimeout(ok, 100); });
    if (!game.user.isGM && participantes().some((a) => a.isOwner)) abrir();
  });
}

/** Abre a janela para os jogadores do período que estão conectados. Devolve quantos. */
export async function mostrarAosJogadores() {
  const p = periodo();
  if (!p || !socket || !game.user.isGM) return 0;
  const quem = game.users.filter((u) => u.active && !u.isGM && participantes(p).some((a) => a.testUserPermission(u, 'OWNER'))).map((u) => u.id);
  if (quem.length) await socket.executeForUsers(ABRIR, quem, p.id);
  return quem.length;
}

/** Há algo que este jogador possa fazer agora: escolher, rolar ou decidir. */
export function esperaPorMim() {
  if (game.user.isGM || !periodo()) return false;
  return participantes().filter((a) => a.isOwner).some((ator) => slotsDe().some((slot) => {
    const ctx = contexto(ator, slot);
    if (!ctx || ctx.estado === 'rascunho') return true;
    if (ctx.estado === 'decidir') return !ctx.def.decisao?.(ctx)?.mestre;
    return ctx.estado === 'confirmada' && !pendenciaDe(ctx) && !(ctx.def.esperaMestre && !faltamTestes(ctx));
  }));
}

/** Com outra camada aberta, quem brilha é a dos tokens, onde o botão mora. */
export function atualizarBrilho() {
  const barra = document.getElementById('scene-controls');
  if (!barra) return;
  const alvo = esperaPorMim() ? barra.querySelector(`[data-tool="${BOTAO}"]`) ?? barra.querySelector('[data-control="tokens"]') : null;
  for (const b of barra.querySelectorAll('.t20g-ea-chama')) if (b !== alvo) b.classList.remove('t20g-ea-chama');
  alvo?.classList.add('t20g-ea-chama');
}
