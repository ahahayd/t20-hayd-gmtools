/** O que cada ação enxerga: a ficha, as escolhas, os resultados e as regras da mesa. */
import { patamarDe } from '../niveis/regras-niveis.mjs';
import { estruturasDe } from './estruturas.mjs';
import { ajustesDe, diasDo, memoriaDe, mesesDo, participantes, periodo, slotDe, slotsDe } from './estado.mjs';
import { campoDoMercado } from './mercados.mjs';
import { acaoPorId } from './registro-acoes.mjs';
import { melhorBonus, meioNivel } from './regras.mjs';
import { norm, rotuloPericia } from './texto.mjs';

export const nivelDe = (ator) => Number(ator?.system?.attributes?.nivel?.value) || 1;

/** Os campos da ação e, nas que dão dinheiro, o da cidade. */
export const camposDe = (ctx) => [...(ctx.def.campos?.(ctx) ?? []), ...campoDoMercado(ctx)];

/** Escolhas com o padrão de cada campo por baixo. Duas passadas: um campo pode depender do anterior. */
function comPadroes(ctx) {
  const salvas = ctx.salvas;
  for (let i = 0; i < 3; i++) {
    const op = { ...salvas };
    for (const c of camposDe(ctx)) {
      const valida = c.tipo !== 'select' || (c.opcoes ?? c.grupos?.flatMap((g) => g.opcoes))?.some((o) => o.valor === op[c.id]);
      if (op[c.id] === undefined || (!valida && op[c.id] !== '')) op[c.id] = c.padrao ?? (c.tipo === 'caixa' ? false : c.tipo === 'numero' ? 0 : '');
      if (c.tipo === 'numero') {
        const n = Number(op[c.id]) || 0;
        op[c.id] = Math.min(c.max ?? Infinity, Math.max(c.min ?? -Infinity, n));
      }
    }
    const igual = JSON.stringify(op) === JSON.stringify(ctx.op);
    ctx.op = op;
    if (igual) break;
  }
}

export function contexto(ator, slot, dados = slotDe(ator, slot), p = periodo()) {
  const def = acaoPorId(dados?.acao);
  return def ? contextoDe(ator, def, dados, slot, p) : null;
}

export function contextoDe(ator, def, dados = {}, slot = 'a0', p = periodo()) {
  const nivel = nivelDe(ator);
  const ctx = {
    ator, def, slot, periodo: p, nivel, meioNivel: meioNivel(nivel), patamar: patamarDe(nivel).id,
    estado: dados.estado ?? 'vazio', salvas: dados.op ?? {}, op: { ...(dados.op ?? {}) }, res: dados.res ?? [], dados: dados.dados ?? {}, fim: dados.fim ?? null,
    ajustes: ajustesDe(def), duracao: p?.duracao ?? 'mes', meses: mesesDo(p), dias: diasDo(p), mestre: game.user.isGM,
    poder: (re) => ator.items.find((i) => i.type === 'poder' && re.test(norm(i.name))) ?? null,
    item: (re) => ator.items.find((i) => !['poder', 'magia', 'classe'].includes(i.type) && re.test(norm(i.name))) ?? null,
    treinado: (k) => !!Number(ator.system.pericias?.[k]?.treinado),
    oficios: () => Object.entries(ator.system.pericias ?? {}).filter(([k, s]) => (k === 'ofic' || /^ofi\d$/.test(k) || CONFIG.T20.pericias?.[k]?.crafting) && Number(s?.treinado)).map(([k]) => k),
    pericia: (k) => rotuloPericia(k, ator),
    memoria: (chave) => memoriaDe(ator, chave),
    outros: () => participantes(p).filter((a) => a !== ator),
    ajudas: () => ajudasPara(ator, p),
    estruturas: (qual) => melhorBonus(estruturasDe(ator, qual)),
    async rolar(formula, rotulo = '') {
      const roll = await new Roll(formula).evaluate();
      roll.rotulo = rotulo;
      await game.dice3d?.showForRoll?.(roll, game.user, true);
      return roll;
    }
  };
  comPadroes(ctx);
  return ctx;
}

/** Quem gastou a própria ação ajudando este personagem, com o que cada um conseguiu. */
export function ajudasPara(ator, p = periodo()) {
  return participantes(p).filter((a) => a !== ator).flatMap((a) => slotsDe(p).map((s) => slotDe(a, s, p))
    .filter((s) => s?.acao === 'ajudar' && s.op?.alvo === ator.uuid && s.estado !== 'rascunho')
    .map((s) => ({ ator: a, em: s.op.em ?? 'obra', bonus: Number(s.dados?.bonus) || 0, pronto: s.estado === 'concluida' })));
}
