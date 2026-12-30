/**
 * Bases, domínios e negócios do T20 Hayd Bases e Domínios, se ele estiver
 * ligado. Tudo aqui devolve lista vazia sem o módulo.
 */
const MODULO = 't20-hayd-bases-e-dominios';
const modulo = () => { const m = game.modules.get(MODULO); return m?.active ? m : null; };

export const temBasesEDominios = () => !!modulo();
export const apiDe = (qual) => modulo()?.api?.[qual] ?? null;
const atores = (tipo) => (modulo() ? game.actors.filter((a) => a.type === tipo || a.type === `${MODULO}.${tipo}`) : []);
const inclui = (lista, ator) => [...(lista ?? [])].some((r) => r.uuid === ator.uuid);

export const basesDe = (ator) => atores('base-hayd').filter((b) => inclui(b.system.residentes, ator));
export const negociosDe = (ator) => atores('negocio').filter((n) => inclui(n.system.frequentadores, ator));
export const haNegocios = () => atores('negocio').length > 0;
export const dominiosDe = (ator) => atores('dominio').filter((d) => d.system.regenteUuid === ator.uuid);
export const todosOsDominios = () => atores('dominio');

const comodoVale = (base, key) => base.system.comodos?.some((c) => c.key === key && c.ativo !== false && !c.danificado);
const temMobilia = (base, key) => {
  const sala = base.system.comodos?.find((c) => c.key === 'sala-de-mapas')?.id;
  return base.system.mobilias?.some((m) => m.key === key && m.ativo !== false && (!m.comodoId || m.comodoId === sala));
};

/** Bônus de cada estrutura em 'treino' ou 'busca'. Não se somam: quem usa pega o maior. */
export function estruturasDe(ator, qual) {
  const lista = [];
  for (const base of basesDe(ator)) {
    if (qual === 'treino' && comodoVale(base, 'sala-de-perigo')) lista.push({ rotulo: 'Sala de Perigo', valor: 2 });
    if (qual === 'busca' && comodoVale(base, 'sala-de-mapas')) {
      const mapa = temMobilia(base, 'mapa-mundi');
      lista.push({ rotulo: mapa ? 'Sala de Mapas e Mapa-Múndi' : 'Sala de Mapas', valor: mapa ? 3 : 2 });
    }
  }
  for (const n of negociosDe(ator)) {
    if (qual === 'treino' && n.system.temBeneficio?.('integracao')) lista.push({ rotulo: 'Integração', valor: 2 });
    if (qual === 'busca' && n.system.temBeneficio?.('plano-de-carreira')) lista.push({ rotulo: 'Plano de Carreira', valor: 2 });
  }
  return lista;
}

/**
 * Chama uma ação do outro módulo e diz se ela foi até o fim: a prova é o cartão
 * que ele manda ao chat em nome da base ou do negócio (cancelar não manda nada).
 */
export async function acompanhar(documento, fazer) {
  let cartao = null;
  const id = Hooks.on('createChatMessage', (m) => { if (m.author?.id === game.user.id && m.speaker?.alias === documento.name) cartao = m; });
  try { await fazer(); } finally { Hooks.off('createChatMessage', id); }
  return cartao;
}
