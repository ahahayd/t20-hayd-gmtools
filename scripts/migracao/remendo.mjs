import { formasDoNome, normalizar } from '../linhas-de-uso.mjs';

/**
 * No 1.6, calcular o ataque lê `system.propriedades.agi`, que só arma tem. Um
 * poder com rolagem de ataque (Agarrar, Mordida) derrubava a ficha inteira.
 */
export function darPropriedades(modelos) {
  const vazias = Object.freeze({});
  for (const Modelo of Object.values(modelos ?? {})) {
    if (!Modelo?.prototype || 'propriedades' in Modelo.prototype || Modelo.schema?.fields?.propriedades) continue;
    Object.defineProperty(Modelo.prototype, 'propriedades', { get: () => vazias, set() {}, configurable: true, enumerable: false });
  }
}

/**
 * A migração 1.6.0 do sistema também converte os compêndios dos módulos locais
 * (os de campanha, sem endereço de atualização), mas não os destranca: para em
 * 60%, não marca que terminou e recomeça toda vez que o Mestre abre o mundo.
 * Enquanto ela roda, esses compêndios ficam destrancados.
 *
 * @returns {Promise<() => Promise<void>>} tranca de novo
 */
export async function destrancarLocais(pacotes, modulos) {
  const locais = [...pacotes].filter((p) => {
    if (p.metadata?.packageType !== 'module' || !p.locked || p.config?.locked !== undefined) return false;
    const m = modulos.get(p.metadata.packageName);
    return !!m && !m.download && !m.manifest;
  });
  // Um de cada vez: todos gravam na mesma configuração do mundo.
  for (const p of locais) await p.configure({ locked: false });
  return async () => { for (const p of locais) await p.configure({ locked: true }); };
}

/**
 * O Foundry 14 troca `@con` pelo número na hora de aplicar o efeito, antes de
 * os bônus de atributo entrarem: "some a Constituição na Defesa" ignorava a
 * Constituição ganha com poder, item ou magia. Nas listas de bônus (Defesa,
 * perícias, resistências, deslocamento, carga) o sistema já resolve o texto no
 * fim, com o atributo pronto, então a fórmula entra na lista como texto.
 */
export function adiarAtributos(Efeito) {
  const original = Efeito.applyChange;
  Efeito.applyChange = function(alvo, mudanca, opcoes) {
    const { key, value, type } = mudanca;
    if (type === 'add' && typeof value === 'string' && value.includes('@') && key?.startsWith?.('system.')) {
      const lista = foundry.utils.getProperty(alvo, key);
      if (Array.isArray(lista)) {
        const nova = [...lista, value];
        if (opcoes?.modifyTarget !== false) foundry.utils.setProperty(alvo, key, nova);
        return { [key]: nova };
      }
    }
    return original.call(this, alvo, mudanca, opcoes);
  };
}

/**
 * Ao criar um efeito, o 1.6 percorre a origem dele até o ator. Se a origem é um item
 * de compêndio, o que volta é só a linha do índice, sem coleção, e a criação quebrava:
 * o efeito não nascia, e o conserto de efeitos repetidos que o sistema faz a cada
 * entrada do Mestre parava no meio.
 */
export function aceitarOrigemDeCompendio(Efeito, buscar = (uuid) => foundry.utils.fromUuidSync(uuid, { strict: false })) {
  Efeito.prototype.getAncestors = function() {
    const achados = {};
    for (const uuid of [this.origin, this._stats?.duplicateSource]) {
      let doc = uuid ? buscar(uuid) : null;
      while (doc) {
        const tipo = doc.collectionName?.replace(/s$/, '');
        if (tipo) achados[tipo] = doc;
        doc = doc.parent;
      }
    }
    return achados;
  };
}

/**
 * Efeito preso a um nome ("Raio Poderoso" só no Raio Arcano, "Golpe Covarde" só
 * na Espada longa): o 1.5 só o oferecia ali, o 1.6 oferece em todo ataque, magia
 * ou poder. Volta a valer a restrição, sem ligar para o número que o jogador põe
 * na frente do nome.
 */
export function restringirPorNome(Item) {
  const original = Item?.prototype?._allApplicableOnUseEffects;
  if (!original) return;
  Item.prototype._allApplicableOnUseEffects = function() {
    const daqui = new Set(formasDoNome(this.name).map(normalizar));
    return original.call(this).filter((efeito) => {
      const nomes = efeito.system?.abilityUse?.names;
      return efeito.parent?.id === this.id || !nomes?.size || [...nomes].some((n) => daqui.has(normalizar(n)));
    });
  };
}

/**
 * "Mostrar no Chat", no menu do item, chama o cartão sem a lista de efeitos de
 * uso, e o 1.6 a percorre sem conferir: nenhum cartão saía. Os módulos que
 * embrulham o cartão continuam vendo o pedido sem lista (não foi um uso).
 */
export function cartaoSemUso(Item) {
  const original = Item?.prototype?.displayCard;
  if (!original) return;
  Item.prototype.displayCard = function(args = {}) {
    if (Array.isArray(args.options?.onUseEffects)) return original.call(this, args);
    return original.call(this, { ...args, options: { ...args.options, onUseEffects: [] } });
  };
}

/** Bônus de uso de uma arma ou de um equipamento que está guardado, e não em uso. */
const estaGuardado = (efeito) => !!efeito?.system?.onuse && efeito.parent?.documentName === 'Item' && efeito.parent.areEffectsSuppressed === true;

/**
 * O 1.6 oferece (e, se for automático, soma) nos testes, ataques e magias o bônus
 * de uso do que está na mochila: o avental que ninguém vestiu, o cetro guardado.
 * O bônus passivo do mesmo item já não valia. Usar a própria arma guardada
 * continua oferecendo o que é dela.
 */
export function ignorarGuardados(Item, Ator) {
  const oferecidos = Item?.prototype?._allApplicableOnUseEffects;
  if (oferecidos) {
    Item.prototype._allApplicableOnUseEffects = function() {
      return oferecidos.call(this).filter((efeito) => efeito.parent?.id === this.id || !estaGuardado(efeito));
    };
  }
  const percorrer = Ator?.prototype?.traverseEmbeddedDocuments;
  if (!percorrer) return;
  Ator.prototype.traverseEmbeddedDocuments = function* (...args) {
    for (const par of percorrer.apply(this, args)) if (!estaGuardado(par[1])) yield par;
  };
}

/** Condições que o cartão do 1.6 não oferece (as três primeiras são regra do sistema). */
const FORA_DO_CARTAO = new Set(['invisivel', 'morto', 'sustentando']);
const simples = (texto) => String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const formaDaCondicao = (nome) => simples(nome).replace(/o$/, '[oa]s?').replace(/el$/, 'e(?:l|is)');

/* "Remove uma condição entre abalado, cego e...", "imune a", "não fica": o texto tira ou impede a condição. */
const TIRA = 'remov\\w+|imun\\w+|cur(?:a|e|ar|am|ando)|elimin\\w+|encerr\\w+|anul\\w+|livr\\w+|nao fi(?:ca|cam|car|cara|que|quem)|deixa(?:m|r)? de';
const LIGA = 'as?|os?|uma?|e|ou|de|d[aeo]s?|del[ea]s?|dentre|entre|contra|como|qualquer|seguintes?|ficar|estar|condic(?:ao|oes)|efeitos?'
  + '|prejudicia(?:l|is)|todos|afetando|alvos?|criaturas?|personagem|voce|nem';

/**
 * Quais condições o texto põe em jogo, como palavra inteira: "lento" não está em "violento" nem "cego"
 * em "morcego", e "em chamas" são duas palavras. A que só aparece sendo removida ou impedida não conta.
 * @param {string} texto
 * @param {{ id: string, nome: string }[]} condicoes
 */
export function condicoesCitadas(texto, condicoes) {
  const onde = simples(texto).replace(/\s+/g, ' ');
  const formas = condicoes.map(({ id, nome }) => ({ id, forma: formaDaCondicao(nome) })).filter(({ forma }) => forma);
  const tirando = new RegExp(`(?<![a-z])(?:${TIRA}) (?:(?:${LIGA}|${formas.map(({ forma }) => forma).join('|')})(?![a-z])[ ,:()]*)*$`);
  return formas.filter(({ id, forma }) => !FORA_DO_CARTAO.has(id)
    && [...onde.matchAll(new RegExp(`(?<![a-z])${forma}(?![a-z])`, 'g'))]
      .some(({ index }) => !tirando.test(onde.slice(Math.max(0, index - 400), index))))
    .map(({ id }) => id);
}

const semMarcas = (html) => simples(String(html ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/**
 * Botões de condição do cartão: só as que o texto cita, sem contar o nome dos poderes ("Ponto Fraco").
 * `automaticos` são as descrições dos bônus das automações: elas têm os próprios botões, e "Lento" ali
 * pode ser só uma opção do Golpe Pessoal.
 */
export function acertarCondicoes(html, { descricao = '', condicoes, automaticos = [] }) {
  if (!html?.includes('chat-card')) return html;
  const caixa = document.createElement('div');
  caixa.innerHTML = html;
  const cartao = caixa.querySelector('.chat-card.item-card');
  if (!cartao) return html;
  const rodape = [...cartao.querySelectorAll(':scope > footer')].find((f) => f.textContent.includes('@STATUS['));
  const proprios = automaticos.map(semMarcas).filter(Boolean);
  const usos = [...cartao.querySelectorAll('.card-upgrades li')].map((li) => li.textContent.replace(/^[\s\S]*? - /, ''))
    .filter((uso) => !proprios.some((d) => semMarcas(uso).includes(d)));
  const texto = [descricao.replace(/<[^>]+>/g, ' '), cartao.querySelector('.card-content')?.textContent, ...usos].join(' \n ');
  // A condição que já tem o botão grande de aplicar não aparece duas vezes.
  const comBotao = new Set([...cartao.querySelectorAll('.chat-apply-ae')].map((b) => semMarcas(b.textContent)));
  const repetidas = new Set(condicoes.filter(({ nome }) => comBotao.has(semMarcas(nome))).map(({ id }) => id));
  const marcas = condicoesCitadas(texto, condicoes).filter((id) => !repetidas.has(id))
    .map((id) => `@STATUS[${id}]`).join(' ');
  if ((rodape?.textContent.trim() ?? '') === marcas) return html;
  if (!marcas) rodape?.remove();
  else if (rodape) rodape.querySelector('p').textContent = marcas;
  else cartao.insertAdjacentHTML('beforeend', `<footer><p>${marcas}</p></footer>`);
  return caixa.innerHTML;
}

/** "1d6[fogo]" e "5[curapv]" valem por turno; "d*1" e "+2" são bônus que alguém deixou no lugar errado. */
export const valePorTurno = (valor) => /\d\s*d\s*\d|\[[^\]]+\]/i.test(String(valor ?? ''));

/** O que cada efeito da ficha rola no começo do turno e o 1.6 deixa passar. */
export function danosDoTurno(ator) {
  const lista = [];
  for (const efeito of ator.allApplicableEffects()) {
    if (!efeito.active || efeito.system?.onuse) continue;
    // Cópia do efeito de outra criatura: quem rola é a dona dele.
    const origem = efeito._stats?.duplicateSource && foundry.utils.fromUuidSync(efeito._stats.duplicateSource);
    if (origem && origem !== ator) continue;
    const doItem = efeito.parent !== ator;
    const valores = (efeito.system?.changes ?? [])
      .filter((c) => (c.key === 'dano' && valePorTurno(c.value)) || (doItem && c.key === 'danoContinuo'))
      .map((c) => String(c.value));
    if (valores.length) lista.push({ efeito, valores });
  }
  return lista;
}

/**
 * O 1.6 só rola no turno a chave `danoContinuo`, mas Em Chamas, Sangrando e
 * Cura Acelerada continuam vindo com `dano`: ninguém mais queimava.
 */
export function danoNoTurno(Combate) {
  const original = Combate?.prototype?._manageDOTEffects;
  if (!original) return;
  Combate.prototype._manageDOTEffects = async function(combatente, contexto) {
    await original.call(this, combatente, contexto);
    const ator = combatente?.actor;
    if (!ator?.isOwner) return;
    const dados = ator.getRollData();
    // A rolagem do sistema traduz o tipo do dano ("Ácido", não "acido").
    const Rolagem = CONFIG.Dice.rolls.RollT20 ?? Roll;
    for (const { efeito, valores } of danosDoTurno(ator)) {
      const rolls = [];
      for (const valor of valores) rolls.push(await new Rolagem(valor, dados).evaluate());
      await ChatMessage.create({ flavor: efeito.name, speaker: ChatMessage.getSpeaker({ actor: ator }), rolls });
    }
  };
}

/**
 * Irmão mais velho do problema acima, no 1.5: um só efeito sem a marca do
 * sistema em qualquer combatente e ninguém rolava dano nem sustento no turno.
 * Nada é gravado, a marca vazia só existe na memória.
 */
export function marcarEfeitos(combate) {
  for (const combatente of combate.combatants) {
    for (const efeito of combatente.actor?.effects ?? []) efeito.flags.tormenta20 ??= {};
  }
}
