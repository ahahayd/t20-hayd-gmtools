/**
 * Parceiros na ficha: leitura e gravação das flags, e a sincronização dos
 * efeitos e poderes que eles dão. Só mexe em documentos com a marca do módulo.
 */

import { registrarErro } from './registro.mjs';
import {
  FLAG, MODULE_ID, chaveDoUso, comFerimento, completarParceiro, copiaEmprestada, gastarUso, limiteDeParceiros, planejar, resumoDe,
  usosRestantes, zerarUsos
} from './regras.mjs';
import { descreverOpcao, descreverRolagem, t } from './texto.mjs';
import { apagarChave, paraOSistema } from '../versao.mjs';

const FLAG_LISTA = 'parceiros';
const FLAG_USOS = 'parceirosUsos';
const FLAG_AJUSTE = 'parceirosAjuste';
/** Marca os efeitos que vêm dentro de um poder concedido (o v13 os copia para a ficha). */
const FLAG_COPIA = 'parceiroPoder';

export const marcaDe = (doc) => doc?.flags?.[MODULE_ID]?.[FLAG] ?? null;

/* ─── Leitura ────────────────────────────────────────────────────────────── */

export function parceirosDe(ator) {
  return (ator?.getFlag?.(MODULE_ID, FLAG_LISTA) ?? []).map(completarParceiro);
}

export const parceiroDe = (ator, id) => parceirosDe(ator).find((p) => p.id === id) ?? null;

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Nível do personagem; ameaças usam o ND. */
export function nivelDoAtor(ator) {
  const a = ator?.system?.attributes ?? {};
  return Number(a.nivel?.value) || Number(a.nd?.value ?? a.nd) || 1;
}

/** Poderes e magias da própria ficha, sem os que vieram de parceiros. */
const nomesDaFicha = (ator) => (ator?.items?.contents ?? [])
  .filter((i) => ['poder', 'magia'].includes(i.type) && !marcaDe(i)).map((i) => i.name);

export function limiteDe(ator) {
  return limiteDeParceiros({
    nivel: nivelDoAtor(ator), poderes: nomesDaFicha(ator), ajuste: ator?.getFlag?.(MODULE_ID, FLAG_AJUSTE) ?? 0
  });
}

export const temPoder = (ator, nome) => nomesDaFicha(ator).some((n) => semAcento(n) === semAcento(nome));
export const contextoDeEvolucao = (ator) => ({ nivel: nivelDoAtor(ator), poderes: nomesDaFicha(ator) });

export function planoDe(ator, lista = parceirosDe(ator)) {
  return planejar(lista, {
    limite: limiteDe(ator).total,
    tamanho: ator?.system?.tracos?.tamanho ?? 'med',
    ginete: temPoder(ator, 'Ginete'),
    nomesNaFicha: nomesDaFicha(ator),
    descrever: (b, nivel) => descreverRolagem(b, nivel),
    descreverOpcao,
    rotulo: t
  });
}

/* ─── Sincronização ──────────────────────────────────────────────────────── */

const filas = new Map();

/** Uma gravação por vez em cada ficha, na ordem em que foram pedidas. */
function enfileirar(ator, tarefa) {
  const anterior = filas.get(ator.uuid) ?? Promise.resolve();
  const atual = anterior.catch(() => {}).then(tarefa);
  filas.set(ator.uuid, atual);
  return atual.finally(() => { if (filas.get(ator.uuid) === atual) filas.delete(ator.uuid); });
}

const comResumo = (dados, resumo = resumoDe(dados)) => {
  const saida = foundry.utils.deepClone(dados);
  saida.flags[MODULE_ID][FLAG].resumo = resumo;
  return saida;
};

/** Poder ou magia do compêndio: pelo endereço e, se mudou de lugar, pelo nome. */
async function acharPoder(ben) {
  if (ben.dados) return ben.dados;
  const doc = ben.uuid ? await fromUuid(ben.uuid).catch(() => null) : null;
  if (doc) return doc.toObject();
  const tipos = ben.especie === 'magia' ? ['magia'] : ['poder', 'magia'];
  for (const pack of game.packs) {
    if (pack.documentName !== 'Item') continue;
    const indice = await pack.getIndex();
    const achado = indice.find((i) => tipos.includes(i.type) && semAcento(i.name) === semAcento(ben.nome));
    if (achado) return (await pack.getDocument(achado._id))?.toObject() ?? null;
  }
  return null;
}

async function montarPoder({ _id, parceiro, beneficio: b, flags }) {
  const dados = await acharPoder(b);
  if (!dados) return null;
  const item = foundry.utils.deepClone(dados);
  delete item.folder; delete item.sort; delete item.ownership; delete item._stats;
  item._id = _id;
  item.flags = foundry.utils.mergeObject(item.flags ?? {}, foundry.utils.deepClone(flags));
  if (b.ajuste?.atributo && item.system?.resistencia) item.system.resistencia.atributo = b.ajuste.atributo;
  if (item.type === 'poder') item.system.subtipo = parceiro.nome;
  item.effects = (item.effects ?? []).map((e) => foundry.utils.mergeObject(e, { flags: { [MODULE_ID]: { [FLAG_COPIA]: parceiro.id } } }));
  return item;
}

/** Deixa a coleção igual ao que o plano pede. Devolve true se gravou algo. */
async function igualar(ator, tipo, existentes, desejados) {
  const porId = new Map(desejados.map((d) => [d._id, d]));
  const resumo = (d) => d.flags[MODULE_ID][FLAG].resumo;
  const apagar = existentes.filter((doc) => !porId.has(doc.id) || marcaDe(doc).resumo !== resumo(porId.get(doc.id))).map((doc) => doc.id);
  const ficam = new Set(existentes.map((d) => d.id).filter((id) => !apagar.includes(id)));
  const criar = [];
  for (const d of desejados) {
    if (ficam.has(d._id)) continue;
    const pronto = d.montar ? await d.montar() : d;
    if (pronto) criar.push(pronto);
  }
  if (apagar.length) await ator.deleteEmbeddedDocuments(tipo, apagar);
  if (criar.length) await ator.createEmbeddedDocuments(tipo, criar, { keepId: true });
  return !!(apagar.length || criar.length);
}

/**
 * No v13 o Foundry copia para a ficha os efeitos dos itens, e apaga as cópias,
 * sem esperar ninguém. Aqui a gente espera e recolhe o que sobrou de uma troca rápida.
 */
async function acertarCopias(ator) {
  if (!CONFIG.ActiveEffect.legacyTransferral) return;
  const dono = (e) => String(e.origin ?? '').split('.').pop();
  const copias = () => ator.effects.filter((e) => e.flags?.[MODULE_ID]?.[FLAG_COPIA]);
  const esperadas = () => ator.items.filter((i) => marcaDe(i)?.item)
    .reduce((n, i) => n + i.effects.filter((e) => e.transfer && e.flags?.[MODULE_ID]?.[FLAG_COPIA]).length, 0);
  for (let i = 0; i < 20 && copias().length !== esperadas(); i++) await new Promise((ok) => setTimeout(ok, 50));
  const orfas = copias().filter((e) => !ator.items.has(dono(e))).map((e) => e.id);
  if (orfas.length) await ator.deleteEmbeddedDocuments('ActiveEffect', orfas);
}

async function aplicarPlano(ator) {
  const plano = planoDe(ator);
  const efeitos = plano.efeitos.map((e) => {
    const d = comResumo({ ...e, origin: ator.uuid });
    return paraOSistema(d);
  });
  const itens = plano.itens.map((i) => {
    const d = comResumo(i);
    d.effects = d.effects.map((e) => paraOSistema(e));
    return d;
  });
  const poderes = plano.poderes.map((p) => {
    const flags = foundry.utils.deepClone(p.flags);
    const { uuid, dados, ajuste, nome, limite } = p.beneficio;
    flags[MODULE_ID][FLAG].resumo = resumoDe({ uuid, dados, ajuste, nome, limite, de: p.parceiro.nome });
    return { _id: p._id, flags, montar: () => montarPoder({ ...p, flags }) };
  });
  // Um de cada vez: no v13 os efeitos de um item podem ser copiados para a ficha.
  await igualar(ator, 'ActiveEffect', ator.effects.filter((e) => marcaDe(e) && !marcaDe(e).item), efeitos);
  const mudou = await igualar(ator, 'Item', ator.items.filter((i) => marcaDe(i)?.item), [...itens, ...poderes]);
  if (mudou) await acertarCopias(ator);
  return plano;
}

export function sincronizar(ator) {
  if (!ator?.isOwner || ator.pack) return Promise.resolve();
  return enfileirar(ator, () => aplicarPlano(ator));
}

const pendentes = new Map();

/** Sincroniza daqui a pouco (várias mudanças seguidas viram uma gravação). */
export function agendarSincronia(ator) {
  if (!ator?.isOwner || !ator.getFlag(MODULE_ID, FLAG_LISTA)?.length) return;
  clearTimeout(pendentes.get(ator.uuid));
  pendentes.set(ator.uuid, setTimeout(() => {
    pendentes.delete(ator.uuid);
    sincronizar(ator).catch(registrarErro('sincronizar parceiros'));
  }, 150));
}

/* ─── Mudanças ───────────────────────────────────────────────────────────── */

/** Troca a lista inteira por `muda(lista)` e refaz os benefícios. */
export function mudarLista(ator, muda) {
  return enfileirar(ator, async () => {
    const lista = parceirosDe(ator);
    const nova = muda(lista) ?? lista;
    await ator.update({ [`flags.${MODULE_ID}.${FLAG_LISTA}`]: nova }, { t20gParceiros: true });
    return aplicarPlano(ator);
  });
}

export const adicionar = (ator, parceiro) => mudarLista(ator, (l) => [...l, completarParceiro(parceiro)]);
export const atualizar = (ator, id, dados) => mudarLista(ator, (l) => l.map((p) => (p.id === id ? { ...p, ...dados } : p)));
export const substituir = (ator, parceiro) => mudarLista(ator, (l) => {
  const novo = completarParceiro(parceiro);
  return l.some((p) => p.id === novo.id) ? l.map((p) => (p.id === novo.id ? novo : p)) : [...l, novo];
});
export const remover = (ator, id) => mudarLista(ator, (l) => l.filter((p) => p.id !== id));

/** Entrar em cena vai para o fim da fila; sair também desmonta. */
export const porEmCena = (ator, id, emCena) => mudarLista(ator, (l) => {
  const p = l.find((x) => x.id === id);
  if (!p || (emCena && p.morto)) return l;
  const novo = { ...p, emCena, montado: emCena ? p.montado : false };
  return emCena ? [...l.filter((x) => x.id !== id), novo] : l.map((x) => (x.id === id ? novo : x));
});

/** Marca ou desmarca Ferido e Morto. */
export const marcarFerimento = (ator, id, estado) => mudarLista(ator, (l) => l.map((p) => (p.id === id ? comFerimento(p, estado) : p)));

/** Só dá para estar em uma montaria por vez. */
export const montar = (ator, id, montado) => mudarLista(ator, (l) => l
  .map((p) => ({ ...p, montado: p.id === id ? montado : montado ? false : p.montado })));

/** Passa na frente dos outros: quem sobra fica além do limite. */
export const priorizar = (ator, id) => mudarLista(ator, (l) => {
  const p = l.find((x) => x.id === id);
  return p ? [p, ...l.filter((x) => x.id !== id)] : l;
});

export const ajustarLimite = async (ator, ajuste) => {
  await ator.update({ [`flags.${MODULE_ID}.${FLAG_AJUSTE}`]: Number(ajuste) || 0 }, { t20gParceiros: true });
  return sincronizar(ator);
};

/* ─── Passar para outro personagem (até o fim da cena) ───────────────────── */

export async function passarParceiro(origem, id, destino) {
  const parceiro = parceiroDe(origem, id);
  if (!parceiro || parceiro.emprestadoPara || parceiro.emprestadoDe || origem.uuid === destino.uuid) return false;
  const copia = copiaEmprestada(parceiro, { uuid: origem.uuid, nome: origem.name });
  await atualizar(origem, id, { montado: false, emprestadoPara: { uuid: destino.uuid, nome: destino.name } });
  await mudarLista(destino, (l) => [...l.filter((p) => p.id !== id), copia]);
  return true;
}

export async function devolverParceiro(origem, id, destino) {
  // Volta como está agora: o que aconteceu com ele do lado de lá vale do lado de cá.
  const copia = destino ? parceirosDe(destino).find((p) => p.id === id && p.emprestadoDe) : null;
  const estado = copia ? { ferido: !!copia.ferido, morto: !!copia.morto } : {};
  if (destino) await mudarLista(destino, (l) => l.filter((p) => !(p.id === id && p.emprestadoDe)));
  if (origem) await mudarLista(origem, (l) => l.map((p) => (p.id === id ? comFerimento({ ...p, emprestadoPara: undefined }, estado) : p)));
  return true;
}

/* ─── Limites de uso ─────────────────────────────────────────────────────── */

const combateDe = (ator) => {
  const c = game.combat;
  return c?.started && c.combatants.some((x) => x.actor?.uuid === ator?.uuid || x.actorId === ator?.id) ? c : null;
};

const registro = (ator, marca) => ator.getFlag(MODULE_ID, FLAG_USOS)?.[chaveDoUso(marca.id, marca.beneficio)];

/** Quantos usos restam de algo marcado com `{ id, beneficio, limite }`. */
export const restantes = (ator, marca) => (marca?.limite ? usosRestantes(marca.limite, registro(ator, marca), combateDe(ator)) : Infinity);

export async function registrarUsos(ator, marcas) {
  const mudancas = {};
  for (const m of marcas) {
    const novo = gastarUso(m.limite, registro(ator, m), combateDe(ator));
    if (novo) mudancas[`flags.${MODULE_ID}.${FLAG_USOS}.${chaveDoUso(m.id, m.beneficio)}`] = novo;
  }
  if (Object.keys(mudancas).length) await ator.update(mudancas, { t20gParceiros: true });
}

export async function devolverUso(ator, marca) {
  const chave = `flags.${MODULE_ID}.${FLAG_USOS}.${chaveDoUso(marca.id, marca.beneficio)}`;
  if (registro(ator, marca)) await ator.update(apagarChave(chave), { t20gParceiros: true });
}

export async function zerarUsosDe(ator, evento) {
  const usos = ator.getFlag(MODULE_ID, FLAG_USOS);
  if (!usos) return;
  const ficam = zerarUsos(usos, evento);
  const saem = Object.keys(usos).filter((k) => !(k in ficam));
  if (!saem.length) return;
  await ator.update(Object.assign({}, ...saem.map((k) => apagarChave(`flags.${MODULE_ID}.${FLAG_USOS}.${k}`))), { t20gParceiros: true });
}

/** Todas as fichas com parceiros, contando os tokens com ficha própria. */
export function atoresComParceiros() {
  const tem = (a) => a?.getFlag?.(MODULE_ID, FLAG_LISTA)?.length || a?.getFlag?.(MODULE_ID, FLAG_USOS);
  const tokens = game.scenes.contents.flatMap((s) => s.tokens.filter((tk) => !tk.actorLink && tk.actor).map((tk) => tk.actor));
  return [...game.actors.contents, ...tokens].filter(tem);
}

/** Fim da cena: os usos por cena voltam e os parceiros emprestados também. */
export async function encerrarCena() {
  for (const ator of atoresComParceiros()) {
    await zerarUsosDe(ator, 'cena');
    for (const p of parceirosDe(ator).filter((x) => x.emprestadoPara)) {
      const destino = await fromUuid(p.emprestadoPara.uuid).catch(() => null);
      await devolverParceiro(ator, p.id, destino);
    }
  }
}
