/** O que só o Mestre faz: abrir e encerrar o período. */
import { apagarChave } from '../versao.mjs';
import { getPartyFolderIds, getPartyMembers } from '../../t20-hayd-management.mjs';
import { Aplicador, efeitosMarcados } from './aplicar.mjs';
import { espacosComExtras, publicarConvite } from './cartao.mjs';
import { escreverDiario } from './diario.mjs';
import { CAMINHO, PERIODO, ehEspacoExtra, historicoDe, marcasDe, memoriaDe, mesesDo, participantes, periodo, regrasGerais, slotNovo } from './estado.mjs';
import { DURACOES, MODULE_ID, PADROES, dinheiro } from './regras.mjs';

const LIMITE_HISTORICO = 36;

/** Os grupos da Ficha do Grupo e, sem nenhum, os personagens dos jogadores. */
export function gruposPossiveis() {
  const grupos = getPartyFolderIds().map((id) => ({ id, nome: game.folders.get(id)?.name ?? '', membros: getPartyMembers(id).filter((a) => a.type === 'character') })).filter((g) => g.membros.length);
  if (grupos.length) return grupos;
  const membros = game.actors.filter((a) => a.type === 'character' && a.hasPlayerOwner);
  return membros.length ? [{ id: '', nome: 'Personagens dos jogadores', membros }] : [];
}

export async function abrirPeriodo({ nome, duracao = 'mes', acoes = 1, participantes: uuids = [], mercado = null, avisar = true }) {
  if (!game.user.isGM || periodo()) return null;
  const numero = (game.settings.get(MODULE_ID, PERIODO)?.numero ?? 0) + 1;
  const p = { id: foundry.utils.randomID(), aberto: true, numero, nome: nome?.trim() || `Entre aventuras ${numero}`, duracao, acoes: Math.min(4, Math.max(1, Math.trunc(acoes) || 1)), participantes: uuids, mercado, quando: Date.now() };
  // Primeiro as fichas, depois o mundo: quando a janela dos jogadores abre, elas já estão prontas.
  for (const ator of participantes(p)) {
    // A aventura passou: abalos, ferimentos e maldições da busca anterior acabam.
    const velhos = efeitosMarcados(ator, 'aventura').map((e) => e.id);
    if (velhos.length) await ator.deleteEmbeddedDocuments('ActiveEffect', velhos);
    const motivo = marcasDe(ator).perdeAcao;
    await ator.update({ ...apagarChave(`${CAMINHO}.acoes`) });
    await ator.update({
      [`${CAMINHO}.periodo`]: p.id, [`${CAMINHO}.marcas.perdeAcao`]: '',
      ...(motivo ? { [`${CAMINHO}.acoes.a0`]: { ...slotNovo('perdida'), estado: 'concluida', fim: { tom: 'ruim', titulo: 'Perdeu esta ação', linhas: [motivo] } } } : {})
    });
  }
  await game.settings.set(MODULE_ID, PERIODO, p);
  if (avisar) await publicarConvite(p, `${DURACOES[duracao].nome}, ${p.acoes === 1 ? 'uma ação' : `${p.acoes} ações`} para cada personagem.`);
  return p;
}

export async function editarParticipantes(uuids) {
  const p = periodo();
  if (p && game.user.isGM) await game.settings.set(MODULE_ID, PERIODO, { ...p, participantes: uuids });
}

/** O que se perde se encerrar agora. Extra que ninguém confirmou não conta. */
export const emAberto = () => espacosComExtras().filter((e) => e.ctx?.estado !== 'concluida' && !(ehEspacoExtra(e.slot) && (!e.ctx || e.ctx.estado === 'rascunho')));
export const padraoDe = (ator) => PADROES[memoriaDe(ator, 'padrao')] ?? PADROES.medio;

/** Guarda os resultados no histórico de cada ficha, cobra o custo de vida e fecha. */
export async function encerrarPeriodo() {
  const p = periodo();
  if (!p || !game.user.isGM) return;
  await escreverDiario(p);
  const cobrar = regrasGerais().custoDeVida;
  for (const ator of participantes(p)) {
    const feitas = espacosComExtras(p).filter((e) => e.ator === ator && e.ctx?.fim).map(({ ctx }) => ({ periodo: p.nome, acao: ctx.def.nome, icone: ctx.def.icone, tom: ctx.fim.tom, titulo: ctx.fim.titulo, linhas: ctx.fim.linhas }));
    if (cobrar) {
      const padrao = padraoDe(ator);
      const valor = padrao.custo * mesesDo(p);
      const pagou = await new Aplicador(ator).pagar(valor);
      feitas.push({ periodo: p.nome, acao: 'Custo de vida', icone: 'fa-solid fa-bed', tom: pagou ? 'neutro' : 'ruim', titulo: pagou ? `${padrao.nome}: ${dinheiro(valor)}` : `Faltou dinheiro para viver como ${padrao.nome.toLowerCase()}`, linhas: pagou ? [`Condição de descanso ${padrao.descanso}.`] : [`Custava ${dinheiro(valor)}. Decida como o personagem se virou.`] });
    }
    await ator.update({ ...apagarChave(`${CAMINHO}.acoes`), [`${CAMINHO}.historico`]: [...feitas, ...historicoDe(ator)].slice(0, LIMITE_HISTORICO) });
  }
  await game.settings.set(MODULE_ID, PERIODO, { ...p, aberto: false });
}
