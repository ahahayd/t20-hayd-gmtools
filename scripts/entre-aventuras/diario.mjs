/** O diário "Entre aventuras": uma página por período, reescrita pelo Mestre a cada resultado. */
import { espacosComExtras } from './cartao.mjs';
import { periodo, regrasGerais } from './estado.mjs';
import { MODULE_ID } from './regras.mjs';
import { esc } from './texto.mjs';

const MARCA = 'entreAventurasDiario';

async function diario() {
  const achado = game.journal.find((j) => j.getFlag(MODULE_ID, MARCA));
  return achado ?? JournalEntry.create({ name: 'Entre aventuras', ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER }, flags: { [MODULE_ID]: { [MARCA]: true } } });
}

const descricaoDe = (ctx) => String(ctx.op.objetivo || (ctx.def.id === 'livre' ? '' : ctx.op.descricao) || '').trim();

function htmlDaPagina(p) {
  const prontos = espacosComExtras(p).filter((e) => e.ctx?.fim);
  return prontos.map(({ ator, ctx }) => {
    const d = descricaoDe(ctx);
    // A ação livre já usa a descrição como título do resultado.
    const linhas = ctx.fim.linhas.filter((l) => l !== d);
    return `<h3>${esc(ator.name)}: ${esc(ctx.def.nome)}</h3>${d ? `<p><em>${esc(d)}</em></p>` : ''}
      <p><strong>${esc(ctx.fim.titulo)}.</strong>${linhas.length ? ` ${linhas.map(esc).join(' ')}` : ''}</p>`;
  }).join('') || '<p>Ninguém terminou a ação ainda.</p>';
}

let fila = Promise.resolve();
/** Reescreve a página do período. Só o Mestre ativo, um por vez. */
export function escreverDiario(p = periodo()) {
  if (!p || game.user !== game.users.activeGM || !regrasGerais().diario) return fila;
  fila = fila.catch(() => null).then(async () => {
    const prontos = espacosComExtras(p).some((e) => e.ctx?.fim);
    const livro = game.journal.find((j) => j.getFlag(MODULE_ID, MARCA));
    const pagina = livro?.pages.find((x) => x.getFlag(MODULE_ID, MARCA) === p.id);
    if (!prontos && !pagina) return;
    const content = htmlDaPagina(p);
    if (pagina) { if (pagina.text.content !== content) await pagina.update({ 'text.content': content }); return; }
    const alvo = livro ?? await diario();
    const sort = Math.max(0, ...alvo.pages.map((x) => x.sort)) + CONST.SORT_INTEGER_DENSITY;
    await alvo.createEmbeddedDocuments('JournalEntryPage', [{ name: p.nome, type: 'text', sort, text: { content }, flags: { [MODULE_ID]: { [MARCA]: p.id } } }]);
  });
  return fila;
}

export const abrirDiario = () => game.journal.find((j) => j.getFlag(MODULE_ID, MARCA))?.sheet.render(true);
export const temDiario = () => !!game.journal.find((j) => j.getFlag(MODULE_ID, MARCA));
