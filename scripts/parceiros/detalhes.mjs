/**
 * A situação de cada parceiro agora: o que ele dá, o que está valendo, os usos
 * que restam e o que dá para acionar. A janela e as outras fichas leem daqui.
 */

import { limiteDe, marcaDe, parceirosDe, planoDe, restantes } from './estado.mjs';
import { regraLigada } from './vulneraveis.mjs';
import { ICONE_DO_TIPO, beneficiosNoNivel, descreverLimite, esc, rotuloNivel, rotuloTipo, t } from './texto.mjs';

/** O poder que o benefício pôs na ficha, se pôs. */
export const itemDoBeneficio = (ator, id, beneficio) => ator.items.find((i) => {
  const m = marcaDe(i);
  return m?.item && m.id === id && m.beneficio === beneficio;
}) ?? null;

export function detalharBeneficios(ator, p, lista, plano) {
  const ativo = plano.ativos.some((x) => x.id === p.id);
  return beneficiosNoNivel(p).map(({ ben, texto }) => {
    const perdido = plano.perdidos.find((x) => x.parceiro === p.id && x.beneficio === ben.id && x.tudo);
    const parado = ben.quando === 'montado' && !p.montado;
    const restam = ben.limite ? restantes(ator, { id: p.id, beneficio: ben.id, limite: ben.limite }) : Infinity;
    const nota = perdido ? t('ValeODe', { nome: lista.find((x) => x.id === perdido.para)?.nome ?? '' }) : parado ? t('SoMontado') : '';
    return {
      id: ben.id, tipo: ben.tipo, icone: ICONE_DO_TIPO[ben.tipo], texto, nota,
      vale: ativo && !perdido && !parado,
      usos: Number.isFinite(restam)
        ? { restam, total: Math.max(1, Number(ben.limite.vezes) || 1), gasto: !restam, dica: `${descreverLimite(ben.limite)}. ${t('DevolverUso')}` } : null,
      usavel: ['acao', 'poder'].includes(ben.tipo) && ativo && !perdido && !parado && !!itemDoBeneficio(ator, p.id, ben.id)
    };
  });
}

/** Todos os parceiros da ficha; os que estão valendo primeiro. */
export function detalharParceiros(ator) {
  const lista = parceirosDe(ator);
  if (!lista.length) return [];
  const plano = planoDe(ator, lista);
  const tem = (grupo, p) => grupo.some((x) => x.id === p.id);
  const peso = (p) => (p.ativo ? 0 : p.alemDoLimite ? 1 : p.emprestadoPara ? 2 : p.morto ? 4 : 3);
  return lista.map((p) => ({
    id: p.id, nome: p.nome, img: p.img, nivel: p.nivel, rotuloNivel: p.semNivel ? '' : rotuloNivel(p.nivel),
    tipos: p.tipos, rotuloTipos: p.tipos.map(rotuloTipo).join(', '), nota: p.nota ?? '',
    emCena: !!p.emCena && !p.emprestadoPara, ativo: tem(plano.ativos, p), alemDoLimite: tem(plano.alemDoLimite, p),
    montado: !!p.montado, montavel: !!p.montaria && !!p.emCena && !p.emprestadoPara && p.nivel >= (p.montaria.desde ?? 0),
    emprestadoDe: p.emprestadoDe ?? null, emprestadoPara: p.emprestadoPara ?? null,
    vulneravel: !!p.vulneravel && regraLigada(), ferido: !!p.ferido, morto: !!p.morto,
    beneficios: detalharBeneficios(ator, p, lista, plano)
  })).sort((a, b) => peso(a) - peso(b));
}

/** Onde e como o parceiro está, em poucas palavras ("Em cena, ferido"). */
export function situacaoDe(p) {
  if (p.emprestadoPara) return t('ComFulano', { nome: p.emprestadoPara.nome });
  return [
    p.morto ? t('Vuln.morto') : p.alemDoLimite ? t('AlemDoLimite') : p.emCena ? t('EmCena') : t('ForaDeCena'),
    p.ferido && !p.morto ? t('Vuln.ferido') : '', p.montado ? t('Montado') : '',
    p.emprestadoDe ? t('DeFulano', { nome: p.emprestadoDe.nome }) : ''
  ].filter(Boolean).join(' · ');
}

/** Dica com o que o parceiro faz, para quem só está olhando. */
export const dicaDe = (p) => `<div class="t20g-parc-dica"><strong>${esc(p.nome)}</strong>
  <span>${esc([p.rotuloNivel, p.rotuloTipos].filter(Boolean).join(' · '))}</span><span>${esc(situacaoDe(p))}</span>
  ${p.beneficios.length ? `<ul>${p.beneficios.map((b) => `<li>${esc(b.texto)}</li>`).join('')}</ul>` : ''}</div>`;

/** Quantas vagas estão ocupadas e quantas a ficha tem. */
export const vagasDe = (ator) => ({ ocupadas: planoDe(ator).ocupado, total: limiteDe(ator).total });
