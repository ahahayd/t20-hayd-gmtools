/**
 * O que uma ação faz na ficha: dinheiro, efeitos, itens. Cada coisa fica
 * anotada em `feito`, para o Mestre poder refazer a ação sem sobra.
 */
import { condicaoCompleta } from '../condicoes.mjs';
import { UI_ID, uiAtivo } from '../niveis/aplicar-nivel.mjs';
import { paraOSistema } from '../versao.mjs';
import { gerarTesouro, linhaND, resolverColuna } from '../tesouros/motor.mjs';
import { sessaoAutomatica } from '../tesouros/sessao.mjs';
import { finalizarPosCriacao, itensGerados, materializarItem, totalDinheiro } from '../tesouros/distribuicao.mjs';
import { CAMINHO, marcasDe, memoriaDe } from './estado.mjs';
import { devolverAoMercado, tirarDoMercado } from './mercados.mjs';
import { MALDICOES, MODULE_ID, dinheiro, pagar, totalEmTS } from './regras.mjs';

const MARCA = 'entreAventurasEfeito';
/** Sem o cartão que a loja manda a cada mudança de dinheiro: o resultado já diz quanto foi. */
const SEM_LOJA = { [MODULE_ID]: { suppressLoja: true } };

export const marcaDe = (doc) => doc?.flags?.[MODULE_ID]?.[MARCA] ?? null;
export const efeitosMarcados = (ator, tipo) => (ator?.effects?.contents ?? []).filter((e) => { const m = marcaDe(e); return m && (!tipo || m.tipo === tipo); });

/** Apaga efeitos da ficha. Quem perde PV ou PM máximos não fica com os pontos acima do novo máximo. */
export async function tirarEfeitos(ator, ids) {
  if (!ids.length) return;
  const cabia = ['pv', 'pm'].filter((k) => { const r = ator.system.attributes?.[k]; return r && r.value <= r.max; });
  await ator.deleteEmbeddedDocuments('ActiveEffect', ids);
  const upd = {};
  for (const k of cabia) {
    const { value, max } = ator.system.attributes[k];
    if (max > 0 && value > max) upd[`system.attributes.${k}.value`] = max;
  }
  if (!foundry.utils.isEmpty(upd)) await ator.update(upd);
}

/** Condições de cada maldição de Rogar Maldição. */
const CONDICOES = { debilidade: ['esmorecido'], fraqueza: ['debilitado', 'lento'] };
const SENTIDOS = [['visão', 'cego'], ['audição', 'surdo'], ['olfato e paladar', null], ['tato', 'caido']];

export class Aplicador {
  constructor(ator, feito = {}) {
    this.ator = ator;
    this.mercado = null; // de onde sai o dinheiro ganho
    this.notas = []; // o que o resultado precisa contar além do que a ação diz
    this.feito = {
      moedas: { ...(feito.moedas ?? {}) }, efeitos: [...(feito.efeitos ?? [])], itens: [...(feito.itens ?? [])],
      removidos: [...(feito.removidos ?? [])], memoria: { ...(feito.memoria ?? {}) }, perde: !!feito.perde, mercado: feito.mercado ?? null
    };
  }

  get carteira() { return this.ator.system.dinheiro ?? {}; }
  get saldo() { return totalEmTS(this.carteira); }

  async #carteira(nova) {
    const upd = {};
    for (const m of ['tl', 'to', 'tp', 'tc']) {
      const antes = Number(this.carteira[m]) || 0;
      const depois = Number(nova[m] ?? antes) || 0;
      if (depois === antes) continue;
      upd[`system.dinheiro.${m}`] = depois;
      this.feito.moedas[m] = (this.feito.moedas[m] ?? 0) + depois - antes;
    }
    if (!foundry.utils.isEmpty(upd)) await this.ator.update(upd, SEM_LOJA);
  }

  /** Devolve quanto entrou na ficha, já escrito ('' se nada): a cidade pode ter menos do que se ganhou. */
  async ganhar(valor, moeda = 'tp') {
    let n = Math.max(0, Math.round(valor * 10) / 10);
    if (n && this.mercado) {
      const pedido = Math.round(n * (moeda === 'to' ? 100 : 10));
      const pago = await tirarDoMercado(this.mercado.uuid, pedido);
      if (pago === null) this.notas.push(`Sem Mestre conectado: falta descontar ${dinheiro(n, moeda)} de ${this.mercado.name}.`);
      else {
        this.feito.mercado = { uuid: this.mercado.uuid, cobre: (this.feito.mercado?.cobre ?? 0) + pago };
        if (pago < pedido) { n = pago / 10; moeda = 'tp'; this.notas.push(n > 0 ? `${this.mercado.name} só tinha ${dinheiro(n)} em caixa.` : `${this.mercado.name} está sem dinheiro em caixa.`); }
      }
    }
    if (!n) return '';
    const inteiro = Math.floor(n);
    const resto = moeda === 'tp' ? Math.round((n - inteiro) * 10) : 0;
    await this.#carteira({ ...this.carteira, [moeda]: (Number(this.carteira[moeda]) || 0) + inteiro, ...(resto ? { tc: (Number(this.carteira.tc) || 0) + resto } : {}) });
    return dinheiro(n, moeda);
  }

  /** Paga em T$. false (e nada muda) se não houver saldo. */
  async pagar(valor) {
    const nova = pagar(this.carteira, valor);
    if (!nova) return false;
    await this.#carteira(nova);
    return true;
  }

  /** Efeito na ficha. `uso`: só vale quando marcado na janela da rolagem de perícia. `tipo`: 'treino' e 'nivel' saem ao subir de nível; 'aventura' sai quando o próximo período abre. */
  async efeito({ nome, img, mudancas = [], statuses = [], texto = '', tipo, uso = false, dados = {} }) {
    const base = {
      name: nome, img, statuses, description: `<p>${texto}</p>`, disabled: uso, transfer: false,
      changes: mudancas.map(([key, value, mode = 2]) => ({ key, mode, value: String(value), priority: 20 })),
      flags: { [MODULE_ID]: { [MARCA]: { tipo, ...dados } }, ...(uso ? { tormenta20: { onuse: true, skill: true, custo: '0' } } : {}) }
    };
    const [criado] = await this.ator.createEmbeddedDocuments('ActiveEffect', [paraOSistema(base)]);
    if (criado) this.feito.efeitos.push(criado.id);
    return criado;
  }

  /** `anota`: { categoria, nivel } de onde o poder veio, no campo de origem da Ficha Hayd. */
  async item(origem, marca = null, anota = null) {
    const doc = typeof origem === 'string' ? await fromUuid(origem) : origem;
    if (!doc) return null;
    const dados = doc.toObject?.() ?? foundry.utils.deepClone(doc);
    delete dados._id;
    if (typeof origem === 'string') foundry.utils.setProperty(dados, '_stats.compendiumSource', origem);
    if (marca) foundry.utils.setProperty(dados, `flags.${MODULE_ID}.${MARCA}`, marca);
    if (anota && uiAtivo()) foundry.utils.setProperty(dados, `flags.${UI_ID}.origemPoder`, anota);
    const [criado] = await this.ator.createEmbeddedDocuments('Item', [dados]);
    if (criado) this.feito.itens.push(criado.id);
    return criado;
  }

  async removerItem(id) {
    const item = this.ator.items.get(id);
    if (!item) return null;
    this.feito.removidos.push(item.toObject());
    await item.delete();
    return item;
  }

  /** Rola a tabela de Tesouros na linha do nível: 'riqueza' (dinheiro), 'item' ou 'tesouro' (os dois). */
  async tesouro(qual, nivel) {
    const nd = String(Math.min(20, Math.max(1, nivel)));
    let tesouro;
    if (qual === 'tesouro') tesouro = await gerarTesouro(nd);
    else {
      const coluna = await resolverColuna(linhaND(nd)[qual === 'item' ? 'itens' : 'dinheiro'], sessaoAutomatica(), `ND ${nd}`);
      tesouro = { nd, dinheiro: qual === 'item' || !coluna ? [] : [coluna], itens: qual === 'item' && coluna ? [coluna] : [] };
    }
    const partes = [];
    const totais = totalDinheiro(tesouro);
    const nova = { ...this.carteira };
    for (const m of ['tl', 'to', 'tp', 'tc']) if (totais[m]) nova[m] = (Number(nova[m]) || 0) + totais[m];
    await this.#carteira(nova);
    if (totais.tl) partes.push(`${totais.tl} TL`);
    if (totais.to) partes.push(dinheiro(totais.to, 'to'));
    if (totais.tp) partes.push(dinheiro(totais.tp));
    if (totais.tc) partes.push(`${totais.tc} TC`);
    for (const node of itensGerados(tesouro)) {
      const [doc] = await this.ator.createEmbeddedDocuments('Item', [await materializarItem(node)]);
      if (!doc) continue;
      this.feito.itens.push(doc.id);
      await finalizarPosCriacao(doc);
      partes.push(this.ator.items.get(doc.id)?.name ?? doc.name);
    }
    return partes.length ? partes.join(', ') : 'nada desta vez (a tabela não deu tesouro)';
  }

  async maldicao(qual, dado = null) {
    const condicoes = { ...CONDICOES };
    const textos = {
      debilidade: 'Fica esmorecido e não pode se comunicar nem lançar magias.', fraqueza: 'Fica debilitado e lento.',
      doenca: 'Contrai uma doença à escolha do Mestre, que o afeta desde já.'
    };
    if (qual === 'isolamento') {
      const [sentido, condicao] = SENTIDOS[(dado ?? 1) - 1];
      condicoes.isolamento = condicao ? [condicao] : [];
      textos.isolamento = `Perde o uso de um sentido: ${sentido}.${sentido === 'tato' ? ' Não pode se levantar.' : sentido.startsWith('olfato') ? ' Não pode usar faro.' : ''}`;
    }
    const ids = condicoes[qual] ?? [];
    const origens = ids.map((id) => condicaoCompleta(id)).filter(Boolean);
    const nomes = { debilidade: 'Debilidade', doenca: 'Doença', fraqueza: 'Fraqueza', isolamento: 'Isolamento' };
    await this.efeito({
      nome: `Maldição: ${nomes[qual]}`, img: 'icons/svg/downgrade.svg', statuses: [...new Set(origens.flatMap((o) => o.statuses))], tipo: 'aventura', texto: `${textos[qual]} Vale durante a próxima aventura.`,
      mudancas: origens.flatMap((o) => o.changes.map((c) => [c.key, c.value, c.mode]))
    });
    return `${nomes[qual]}. ${textos[qual]}`;
  }

  memoria(chave) { return memoriaDe(this.ator, chave); }

  /** Guarda algo na ficha para os próximos períodos. */
  async lembrar(chave, valor) {
    if (!(chave in this.feito.memoria)) this.feito.memoria[chave] = this.memoria(chave) ?? null;
    await this.ator.update({ [`${CAMINHO}.memoria.${chave}`]: valor });
  }

  /** A próxima ação entre aventuras está perdida (preso, em serviço...). */
  async perderProxima(motivo) {
    this.feito.perde = true;
    await this.ator.update({ [`${CAMINHO}.marcas.perdeAcao`]: motivo });
  }

  async desfazer() {
    const f = this.feito;
    const nova = {};
    for (const [m, delta] of Object.entries(f.moedas)) if (delta) nova[`system.dinheiro.${m}`] = Math.max(0, (Number(this.carteira[m]) || 0) - delta);
    for (const [k, v] of Object.entries(f.memoria)) nova[`${CAMINHO}.memoria.${k}`] = v;
    if (f.perde && marcasDe(this.ator).perdeAcao) nova[`${CAMINHO}.marcas.perdeAcao`] = '';
    if (!foundry.utils.isEmpty(nova)) await this.ator.update(nova, SEM_LOJA);
    if (f.mercado?.cobre) await devolverAoMercado(f.mercado.uuid, f.mercado.cobre);
    const efeitos = f.efeitos.filter((id) => this.ator.effects.has(id));
    const itens = f.itens.filter((id) => this.ator.items.has(id));
    await tirarEfeitos(this.ator, efeitos);
    if (itens.length) await this.ator.deleteEmbeddedDocuments('Item', itens);
    const voltam = f.removidos.filter((d) => !this.ator.items.has(d._id));
    if (voltam.length) await this.ator.createEmbeddedDocuments('Item', voltam, { keepId: true });
  }
}

export const sortearMaldicao = async () => MALDICOES[(await new Roll('1d4').evaluate()).total - 1];

/** Efeitos e poderes de treinamento que já não valem: a ficha passou do nível em que treinou. */
export function vencidosPorNivel(ator, nivel) {
  const venceu = (doc) => { const m = marcaDe(doc); return ['treino', 'nivel'].includes(m?.tipo) && Number(m.nivel) < nivel; };
  return { efeitos: (ator.effects?.contents ?? []).filter(venceu), itens: ator.items.filter(venceu) };
}
