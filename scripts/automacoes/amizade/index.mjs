/**
 * Poder da Amizade — integração com o Foundry.
 *
 * O poder guarda quem é o melhor amigo e mantém até três efeitos:
 *  - `item.id:vinculo` — efeito de uso, +2 em testes de perícia. Vem marcado
 *    enquanto os dois estão em alcance médio e se vendo;
 *  - `item.id:custo` — efeito de uso, −1 PM. Vem marcado com o amigo na mira;
 *  - `item.id:luto` — passivo, −1 PM máximo por nível depois que ele morre.
 *
 * Os dois de uso existem sempre: o automático só marca e desmarca quando a
 * situação muda, e no resto do tempo vale a escolha do jogador.
 */
import { MODULE_ID, podeControlar, souResponsavelPeloAtor } from '../runtime.mjs';
import { definicaoDe } from '../estado.mjs';
import { IndiceAtoresAutomacoes } from '../indice-atores.mjs';
import { criarEfeitoDoPoder, descricaoDeUso, efeitoEmDia, efeitoPorChave, efeitosPorChave } from '../efeitos.mjs';
import { criarBotao } from '../ui.mjs';
import { ehV14, paraOSistema, tokensDaCena, usoDe } from '../../versao.mjs';
import { pisoBloqueia, tokenDentroDaAura } from '../aura/alcance.mjs';
import {
  ALCANCE, BONUS, CUSTO, normalizarEstado, seVeem, ehTeatroDaMente, deveLigar, habilidadesComCusto
} from './regras.mjs';

/** Flag no ITEM: `{ amigo, luto }`. */
export const FLAG_AMIZADE = 'amizade';
/** Flag no EFEITO: última situação que o automático gravou. */
const FLAG_AUTO = 'amizadeAuto';
const FLAG_ORIGEM = 'automacaoOrigem';
const ESPERA_MS = 80;

const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.Amizade.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.Amizade.${chave}`));

const poderes = (ator) => ator?.items?.filter((i) => definicaoDe(i)?.amizade) ?? [];
const indice = new IndiceAtoresAutomacoes((ator) => poderes(ator).length > 0);

const estadoDe = (item) => normalizarEstado(item?.getFlag?.(MODULE_ID, FLAG_AMIZADE));
const nomeDoAmigo = (id) => game.actors?.get(id)?.name ?? t('Sumiu');
const nivelDe = (ator) => Math.max(0, Number(ator?.system?.attributes?.nivel?.value) || 0);

/* ─── Situação na mesa ───────────────────────────────────────────────────── */

const tokensDe = (atorId) => tokensDaCena()
  .filter((tk) => (tk.document?.actorId ?? tk.actor?.id) === atorId);

function estaoSeVendo(ator, { amigo, luto }) {
  const cena = canvas?.ready ? canvas.scene : null;
  // Pelo id do ator: vale também para token não vinculado ao personagem
  const meus = cena ? tokensDe(ator.id) : [];
  const dele = cena ? tokensDe(amigo) : [];
  const visiveis = dele.filter((tk) => !tk.document.hidden);
  return seVeem({
    luto,
    condicoes: [ator.statuses, (visiveis[0]?.actor ?? game.actors?.get(amigo))?.statuses],
    teatro: !cena || ehTeatroDaMente({
      semGrade: cena.grid?.type === CONST.GRID_TYPES.GRIDLESS,
      visaoDeToken: cena.tokenVision
    }),
    meus: meus.length,
    dele: dele.length,
    algumParAlcanca: () => meus.some((a) => visiveis.some((b) =>
      tokenDentroDaAura(a, b, { bloqueavel: true }, ALCANCE) && !pisoBloqueia(a, b)))
  });
}

const amigoMirado = ({ amigo, luto }) => !luto
  && [...(game.user?.targets ?? [])].some((tk) => (tk.document?.actorId ?? tk.actor?.id) === amigo);

/* ─── Efeitos ────────────────────────────────────────────────────────────── */

function nomesComCusto(ator) {
  return habilidadesComCusto([...ator.items].map((i) => ({
    nome: i.name,
    tipo: i.type,
    custo: i.system?.ativacao?.custo,
    custosDeUso: [...(i.effects ?? [])].map((ef) => usoDe(ef)).filter((u) => u.onuse).map((u) => u.custo)
  })));
}

/** Os dois efeitos de uso, com o que cada um faz e quando vem marcado. */
const VINCULOS = {
  vinculo: {
    icone: 'fa-solid fa-eye',
    situacao: estaoSeVendo,
    dados: (item, amigo) => ({
      nome: t('EfeitoVinculo', { poder: item.name, amigo }),
      descricao: t('DescricaoVinculo', { bonus: BONUS, amigo }),
      changes: definicaoDe(item).amizade.changes(BONUS),
      uso: { custo: '0', ...definicaoDe(item).amizade.alvos }
    })
  },
  custo: {
    icone: 'fa-solid fa-bullseye',
    situacao: (_ator, estado) => amigoMirado(estado),
    dados: (item, amigo) => {
      const nomes = nomesComCusto(item.actor);
      // v13: a lista de nomes restringe os tipos marcados. v14: nome e tipo são
      // alternativas, então vai só a lista.
      const uso = ehV14() ? { items: nomes } : { items: nomes.join(';'), power: true, spell: true };
      return {
        nome: t('EfeitoCusto', { poder: item.name, amigo }),
        descricao: t('DescricaoCusto', { amigo }),
        changes: [],
        uso: { custo: String(CUSTO), ...uso },
        semUso: !nomes.length
      };
    }
  }
};

const chaveDe = (item, qual) => `${item.id}:${qual}`;

async function apagar(ator, chave) {
  for (const ef of efeitosPorChave(ator, chave)) await ef.delete();
}

async function sincronizarVinculo(ator, item, estado, qual, { forcar } = {}) {
  const chave = chaveDe(item, qual);
  if (!estado.amigo) return apagar(ator, chave);
  const spec = VINCULOS[qual];
  const { nome, descricao, changes, uso, semUso } = spec.dados(item, nomeDoAmigo(estado.amigo));
  if (semUso) return apagar(ator, chave);

  const efeito = efeitoPorChave(ator, chave);
  const situacao = !!spec.situacao(ator, estado);
  const auto = efeito?.getFlag(MODULE_ID, FLAG_AUTO);
  const ligado = typeof forcar === 'boolean' ? forcar
    : deveLigar({ situacao, auto, ligadoAgora: efeito && usoDe(efeito).automatico });
  const dados = {
    // v14 (padrão do Tormenta20 1.6): título curto, e a descrição diz o que faz
    name: ehV14() ? item.name : nome,
    img: item.img,
    ...(ehV14() ? { description: descricaoDeUso(descricao) } : {}),
    disabled: !ligado,
    changes,
    flags: {
      tormenta20: { onuse: true, ...uso },
      [MODULE_ID]: { [FLAG_ORIGEM]: chave, [FLAG_AUTO]: situacao }
    }
  };
  if (!efeito) return criarEfeitoDoPoder(item, dados);
  if (auto !== situacao || !efeitoEmDia(efeito, dados)) return efeito.update(paraOSistema(dados));
}

/** −1 PM máximo por nível. Fórmula com @nivel: acompanha quem sobe de nível. */
async function sincronizarLuto(ator, item, { luto }) {
  const chave = chaveDe(item, 'luto');
  const efeito = efeitoPorChave(ator, chave);
  if (!luto) return efeito && apagar(ator, chave);
  if (efeito) return;
  // Personagem com PM calculado soma em `bonus.total`; ficha com PM escrito à
  // mão (e ameaça) não lê esse campo, então a mudança vai no próprio máximo.
  const calculado = ator.type === 'character' && !ator.getFlag('tormenta20', 'lvlconfig')?.manual;
  await criarEfeitoDoPoder(item, {
    name: t('EfeitoLuto', { poder: item.name }),
    img: item.img,
    disabled: false,
    transfer: true,
    changes: [calculado
      ? { key: 'system.attributes.pm.bonus.total', mode: 2, value: '-@nivel', priority: 20 }
      : { key: 'system.attributes.pm.max', mode: 2, value: String(-nivelDe(ator)), priority: 20 }],
    flags: { tormenta20: { onuse: false }, [MODULE_ID]: { [FLAG_ORIGEM]: chave } }
  });
  const pm = ator.system?.attributes?.pm;
  if (pm && Number(pm.value) > Number(pm.max)) {
    await ator.update({ 'system.attributes.pm.value': Math.max(0, Number(pm.max)) });
  }
}

/** Fila por ator: mira, movimento e clique chegam juntos e não podem se atropelar. */
const filas = new Map();
function naFila(ator, tarefa) {
  const proxima = (filas.get(ator.uuid) ?? Promise.resolve()).catch(() => {}).then(tarefa);
  filas.set(ator.uuid, proxima);
  return proxima;
}

/**
 * Põe os efeitos em dia. `so` limita a um dos efeitos de uso: antes de rolar, só
 * a mira interessa, porque a cena aberta de quem rola pode não ser a do dono.
 */
function sincronizar(ator, { so = null, forcar } = {}) {
  if (!ator?.isOwner) return Promise.resolve();
  return naFila(ator, async () => {
    const [principal, ...repetidos] = poderes(ator);
    for (const item of repetidos) {
      for (const qual of ['vinculo', 'custo', 'luto']) await apagar(ator, chaveDe(item, qual));
    }
    if (!principal) return;
    const estado = estadoDe(principal);
    for (const qual of so ? [so] : ['vinculo', 'custo']) {
      await sincronizarVinculo(ator, principal, estado, qual, { forcar });
    }
    if (!so) await sincronizarLuto(ator, principal, estado);
  });
}

const falhou = (err) => console.error(`${MODULE_ID} | Falha no Poder da Amizade`, err);

/** Atores que este cliente deve manter em dia. */
const meusAtores = () => indice.listar().filter((ator) => souResponsavelPeloAtor(ator));

let _espera = null;
/** Algo mudou na cena ou nas fichas. Junta as mudanças próximas numa passada só. */
function agendar() {
  if (_espera || !indice.listar().length) return;
  _espera = setTimeout(() => {
    _espera = null;
    for (const ator of meusAtores()) sincronizar(ator).catch(falhou);
  }, ESPERA_MS);
}

/** O usuário mudou a mira. */
function aoMirar() {
  return Promise.all(meusAtores().map((ator) => sincronizar(ator, { so: 'custo' })));
}

/** Efeito de +2 do ator: o v13 precisa dele à mão quando rola sem janela. */
function efeitoDePericia(ator) {
  const item = poderes(ator)[0];
  return item ? efeitoPorChave(ator, chaveDe(item, 'vinculo')) ?? null : null;
}

/**
 * v14: sem a janela de uso, o Tormenta20 1.6 confunde custo −1 com "truque"
 * (`custo + 1 === 0`) e a magia sai de graça. Como texto a conta dele dá certo;
 * vale só na memória, durante a rolagem, para qualquer efeito de –1 PM.
 */
async function comCustoLegivel(item, tarefa) {
  const usos = ehV14() && item?.type === 'magia'
    ? (item._allApplicableOnUseEffects?.() ?? []).map((ef) => ef.system.abilityUse).filter((uso) => uso.custo === -1)
    : [];
  if (!usos.length) return tarefa();
  for (const uso of usos) uso.custo = '-1';
  try { return await tarefa(); }
  finally { for (const uso of usos) uso.custo = -1; }
}

/* ─── Escolhas do jogador ────────────────────────────────────────────────── */

/** Quem pode ser o amigo: o grupo do personagem ou, sem grupo, os PJs da mesa. */
function candidatos(ator) {
  const grupo = game.modules.get(MODULE_ID)?.api?.party?.membrosDoGrupo?.(ator) ?? [];
  const lista = grupo.some((a) => a.id !== ator.id)
    ? grupo
    : game.actors.filter((a) => a.type === 'character' && a.hasPlayerOwner);
  return lista.filter((a) => a.id !== ator.id);
}

async function gravar(item, mudancas) {
  const novo = normalizarEstado({ ...estadoDe(item), ...mudancas });
  await item.setFlag(MODULE_ID, FLAG_AMIZADE, novo);
  await sincronizar(item.actor);
}

async function entrarEmLuto(item) {
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: item.name, icon: 'fa-solid fa-heart-crack' },
    content: `<p>${t('ConfirmarLuto', {
      amigo: foundry.utils.escapeHTML(nomeDoAmigo(estadoDe(item).amigo)), n: nivelDe(item.actor)
    })}</p>`,
    rejectClose: false
  });
  if (ok) await gravar(item, { luto: true });
}

/* ─── Barra no cartão do poder ───────────────────────────────────────────── */

const rotulo = (icone, ...partes) => {
  const el = document.createElement('div');
  el.className = 't20g-auto-rotulo';
  const i = document.createElement('i');
  i.className = icone;
  el.append(i, ' ', ...partes);
  return el;
};
const negrito = (texto) => Object.assign(document.createElement('b'), { textContent: texto });
const linhaDe = (...partes) => {
  const el = document.createElement('div');
  el.className = 't20g-auto-linha';
  el.append(...partes);
  return el;
};

function botaoDeEscolha(item, { id, nome, img, atual }) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 't20g-amizade-opcao';
  b.dataset.amizade = 'escolher';
  b.dataset.amigo = id;
  b.setAttribute('aria-pressed', String(!!atual));
  if (img) b.append(Object.assign(document.createElement('img'), { src: img, alt: '' }));
  else b.append(Object.assign(document.createElement('i'), { className: 'fa-solid fa-user-slash' }));
  b.append(Object.assign(document.createElement('span'), { textContent: nome }));
  return b;
}

function montarBarra(item, { escolhendo = false } = {}) {
  const ator = item.actor;
  const controla = podeControlar(ator);
  const { amigo, luto } = estadoDe(item);
  const barra = document.createElement('footer');
  barra.className = 't20g-auto-barra t20g-amizade-barra';
  barra.dataset.itemUuid = item.uuid;

  const botao = (acao, icone, dica) => criarBotao(item, acao, icone, dica, { dataset: { amizade: acao } });
  const topo = linhaDe(rotulo(definicaoDe(item).icone, `${t('MelhorAmigo')}: `,
    negrito(amigo ? nomeDoAmigo(amigo) : t('Ninguem'))));
  barra.append(topo);
  if (!controla) {
    if (luto) barra.append(linhaDe(rotulo('fa-solid fa-heart-crack', t('Luto', { n: nivelDe(ator) }))));
    return barra;
  }

  const abrir = escolhendo || !amigo;
  if (amigo) {
    const trocar = botao('trocar', 'fa-user-pen', t(luto ? 'TrocarLuto' : 'Trocar'));
    trocar.setAttribute('aria-expanded', String(abrir));
    topo.append(trocar);
    if (!luto) topo.append(botao('luto', 'fa-heart-crack', t('Morreu', { n: nivelDe(ator) })));
  }

  if (abrir) {
    if (amigo) barra.dataset.escolhendo = '1';
    const lista = document.createElement('div');
    lista.className = 't20g-amizade-lista';
    const opcoes = candidatos(ator);
    lista.append(...opcoes.map((a) => botaoDeEscolha(item, { id: a.id, nome: a.name, img: a.img, atual: a.id === amigo })));
    if (amigo) lista.append(botaoDeEscolha(item, { id: '', nome: t('Ninguem') }));
    if (!opcoes.length) lista.append(t('SemGrupo'));
    barra.append(lista);
  }

  if (luto) {
    const fim = criarBotao(item, 'fimLuto', 'fa-heart', t('FimLutoDica'), { largo: true, dataset: { amizade: 'fimLuto' } });
    fim.append(` ${t('FimLuto')}`);
    barra.append(linhaDe(rotulo('fa-solid fa-heart-crack', t('Luto', { n: nivelDe(ator) })), fim));
  } else if (amigo) {
    const chaves = Object.entries(VINCULOS).map(([qual, spec]) => {
      const efeito = efeitoPorChave(ator, chaveDe(item, qual));
      if (!efeito) return null;
      const ligado = usoDe(efeito).automatico;
      const b = criarBotao(item, qual, spec.icone, t(ligado ? `Desligar.${qual}` : `Ligar.${qual}`),
        { largo: true, dataset: { amizade: 'alternar', qual } });
      b.classList.add('t20g-amizade-chave');
      b.setAttribute('aria-pressed', String(ligado));
      b.append(` ${t(`Chave.${qual}`)}`);
      return b;
    }).filter(Boolean);
    if (chaves.length) barra.append(linhaDe(...chaves));
  }

  barra.addEventListener('click', (ev) => {
    const alvo = ev.target.closest?.('[data-amizade]');
    if (!alvo) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (podeControlar(item.actor)) aoClicar(item, barra, alvo).catch(falhou);
  });
  return barra;
}

async function aoClicar(item, barra, botao) {
  const ator = item.actor;
  const { amizade: acao, amigo, qual } = botao.dataset;
  if (acao === 'trocar') {
    barra.replaceWith(montarBarra(item, { escolhendo: !barra.dataset.escolhendo }));
    return;
  }
  botao.disabled = true;
  try {
    // Amigo novo (ou o mesmo de volta) encerra o luto: é outra aventura
    if (acao === 'escolher') {
      delete barra.dataset.escolhendo;
      await gravar(item, { amigo: amigo || null, luto: false });
    } else if (acao === 'luto') await entrarEmLuto(item);
    else if (acao === 'fimLuto') await gravar(item, { luto: false });
    else if (acao === 'alternar') {
      await sincronizar(ator, { so: qual, forcar: botao.getAttribute('aria-pressed') !== 'true' });
    }
  } finally {
    botao.disabled = false;
    atualizarBarras(ator);
  }
}

/** Redesenha as barras do poder que já estão no chat. */
function atualizarBarras(ator) {
  const item = poderes(ator)[0];
  if (!item) return;
  for (const barra of document.querySelectorAll(`.t20g-amizade-barra[data-item-uuid="${CSS.escape(item.uuid)}"]`)) {
    const nova = montarBarra(item, { escolhendo: !!barra.dataset.escolhendo });
    if (nova.outerHTML !== barra.outerHTML) barra.replaceWith(nova);
  }
}

/** Efeito criado, mudado ou apagado: as chaves do cartão acompanham. */
function aoMudarEfeito(efeito) {
  if (typeof efeito?.getFlag?.(MODULE_ID, FLAG_ORIGEM) !== 'string') return;
  const pai = efeito.parent;
  const ator = pai?.documentName === 'Item' ? pai.actor : pai;
  if (ator && poderes(ator).length) atualizarBarras(ator);
}

export const amizade = {
  indice, poderes, sincronizar, agendar, aoMirar, aoMudarEfeito,
  montarBarra, atualizarBarras, efeitoDePericia, comCustoLegivel
};
