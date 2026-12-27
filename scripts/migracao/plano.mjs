/**
 * Migração do Foundry 13 (Tormenta20 1.5) para o 14 (Tormenta20 1.6): a parte
 * que decide o que fazer. Só lê dados puros (`toObject()`), então serve igual
 * no mundo v13, no v14 e numa ficha que está sendo importada.
 *
 * O problema: no 1.5 cada efeito de um poder ou item vira uma CÓPIA na ficha.
 * No 1.6 o efeito vale direto do item e a migração do sistema apaga as cópias,
 * mas só as que têm a origem certa. Numa ficha duplicada ou importada a origem
 * aponta para outra ficha: a cópia fica e o bônus conta duas vezes. O estado
 * "desligado" da cópia também se perde.
 */

const texto = (v) => String(v ?? '').trim();
const igual = (a, b) => texto(a).toLocaleLowerCase('pt-BR') === texto(b).toLocaleLowerCase('pt-BR');
const MODO = { 0: 'custom', 1: 'multiply', 2: 'add', 3: 'downgrade', 4: 'upgrade', 5: 'override' };

/** Texto de um HTML simples, sem precisar do DOM. */
export function semHtml(html) {
  return texto(html).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();
}

export const mudancasDe = (ef) => ef?.system?.changes ?? ef?.changes ?? [];
export const ehDeUso = (ef) => !!(ef?.system?.onuse || ef?.flags?.tormenta20?.onuse);
export const ehCondicao = (ef) => !!(ef?.flags?.tormenta20?.condition || ef?.system?.status || ef?.statuses?.length);

const TIPOS_DE_FORA = ['ability', 'attack', 'consumable', 'equipment', 'power', 'skill', 'spell'];

/** Efeito de uso que se oferece na janela de outros itens (ataques, magias, perícias…). */
export function valeEmOutros(ef) {
  const uso = ef?.system?.abilityUse;
  if (uso) return [...(uso.types ?? [])].some((k) => k !== 'self') || [...(uso.names ?? [])].length > 0;
  const t = ef?.flags?.tormenta20 ?? {};
  return TIPOS_DE_FORA.some((k) => t[k]) || !!texto(t.items);
}

/** A mudança que deixa um efeito de uso só na janela do próprio item, no formato em que ele está. */
export function soNoItem(ef) {
  const uso = ef.system?.abilityUse;
  if (uso) return { system: { abilityUse: { types: [...(uso.types ?? [])].filter((k) => k === 'self'), names: [] } } };
  return { flags: { tormenta20: { ...Object.fromEntries(TIPOS_DE_FORA.map((k) => [k, false])), items: '' } } };
}

/** Efeito com prazo (rodadas, segundos ou até o fim da cena). */
export function ehTemporario(ef) {
  // Só o que está gravado: no v14, `rounds`, `turns` e `seconds` são nomes antigos que só avisam no console.
  const d = Object.fromEntries(Object.entries(ef?.duration ?? {}));
  return !!ef?.flags?.tormenta20?.durationScene || d.expiry === 'sceneEnd'
    || Number(d.value) > 0 || Number(d.rounds) > 0 || Number(d.turns) > 0 || Number(d.seconds) > 0;
}

/**
 * Quanto dura um efeito do 1.5, ou null se não tem prazo: { cena: true }, { rodadas } ou { segundos }.
 * O sistema grava "cena" como 99 rodadas.
 */
export function prazoDe(ef) {
  const d = ef?.duration ?? {};
  const rodadas = Number(d.rounds) || 0;
  if (ef?.flags?.tormenta20?.durationScene || rodadas === 99) return { cena: true };
  if (rodadas) return { rodadas };
  return Number(d.seconds) > 0 ? { segundos: Number(d.seconds) } : null;
}

/**
 * Bônus ligados numa ficha do v13 que têm prazo. O 1.5 quase nunca cobrava o prazo, então há efeito de
 * "1 rodada" ligado há meses; no Foundry 14 eles acabam sozinhos. Quando o efeito veio de um item da
 * ficha, o dele vem junto em `original`: é o que vale no 14.
 */
export function comPrazo(ator) {
  return (ator.effects ?? [])
    .filter((ef) => !ef.disabled && !ehDeUso(ef) && !ehCondicao(ef) && mudancasDe(ef).length && prazoDe(ef))
    .map((ef) => {
      const item = (ator.items ?? []).find((i) => i._id === itemDaOrigem(ef));
      const original = item?.effects?.find((o) => !ehDeUso(o) && prazoDe(o) && igual(o.name, ef.name));
      return { efeito: ef, prazo: prazoDe(ef), original: original ? { item, efeito: original } : null };
    });
}

/** O que deixa um efeito do v13 ligado até alguém desligar. */
export const SEM_PRAZO = {
  duration: { rounds: null, turns: null, seconds: null, startRound: null, startTurn: null, startTime: null },
  flags: { tormenta20: { durationScene: false } }
};

/** Dados ainda no formato do Tormenta20 1.5? */
export function ehAntigo(ef) {
  const t = ef?.flags?.tormenta20;
  // No v14 o toObject() traz um `changes` de fachada (não enumerável), que não conta.
  return (Object.prototype.propertyIsEnumerable.call(ef ?? {}, 'changes') && Array.isArray(ef.changes))
    || (!!t && ('onuse' in t || 'durationScene' in t || 'custo' in t || (!!t.condition && !ef.system?.status)));
}

/**
 * O nome que o efeito tinha no 1.5. A migração do sistema troca o nome de todo
 * efeito de uso pelo do dono dele e guarda o antigo na descrição.
 */
export function nomeDeAntes(ef, nomeDoDono) {
  return igual(ef.name, nomeDoDono) && semHtml(ef.description) ? semHtml(ef.description) : texto(ef.name);
}

/** As mudanças do efeito numa linha só, para comparar cópia e original. */
export function assinatura(ef) {
  return mudancasDe(ef)
    .map((c) => `${texto(c.key)}|${typeof c.type === 'string' ? c.type : MODO[Number(c.mode ?? 2)] ?? 'add'}|${texto(c.value)}`)
    .sort().join('\n');
}

/** Arma e equipamento valem enquanto usados: a migração do sistema tira o prazo deles. */
const perdePrazo = (item) => ['arma', 'equipamento'].includes(item.type);
const itemDaOrigem = (ef) => texto(ef.origin).match(/(?:^|\.)Item\.([^.]+)$/)?.[1] ?? null;

/**
 * Liga cada cópia na ficha ao efeito do item de onde ela veio.
 *
 * @param {object} ator  dados da ficha ({ _id, name, effects, items })
 * @returns {{ pares: object[], repetidas: object[], semCopia: object[], usoSemCopia: object[] }}
 *   pares: { copia, item, original, vinculado } (vinculado: a origem já está certa);
 *   repetidas: { copia, item, original }, cópias a mais do mesmo efeito;
 *   semCopia: { item, original } de efeitos passivos sem cópia: no 1.5 não contavam;
 *   usoSemCopia: o mesmo nos efeitos de uso de um personagem: no 1.5 a linha não aparecia nos outros itens.
 */
export function parear(ator, { uuid = `Actor.${ator._id}` } = {}) {
  const originais = [];
  for (const item of ator.items ?? []) {
    for (const ef of item.effects ?? []) {
      if (ef.transfer === false || ehCondicao(ef) || (ehTemporario(ef) && !perdePrazo(item))) continue;
      originais.push({ item, original: ef, nome: nomeDeAntes(ef, item.name), marca: assinatura(ef), livre: true });
    }
  }
  const usados = new Set((ator.items ?? []).filter(perdePrazo).map((i) => i._id));
  const copias = (ator.effects ?? []).filter((ef) => !ehCondicao(ef) && (!ehTemporario(ef) || usados.has(itemDaOrigem(ef))))
    .map((ef) => ({ copia: ef, nome: nomeDeAntes(ef, ator.name), marca: assinatura(ef), origem: itemDaOrigem(ef) }));

  const pares = [];
  const casar = (criterio) => {
    for (const c of copias) {
      if (c.par) continue;
      const cand = originais.filter((o) => o.livre && ehDeUso(o.original) === ehDeUso(c.copia) && criterio(c, o));
      if (!cand.length) continue;
      c.par = cand[0];
      c.par.livre = false;
      pares.push({
        copia: c.copia, item: c.par.item, original: c.par.original,
        vinculado: texto(c.copia.origin) === `${uuid}.Item.${c.par.item._id}` && c.copia.name === c.par.original.name
      });
    }
  };
  const chaves = (marca) => new Set(marca.split('\n').map((l) => l.split('|')[0]).filter(Boolean));
  const partilha = (a, b) => { const x = chaves(a); return !x.size && !chaves(b).size ? true : [...chaves(b)].some((k) => x.has(k)); };
  const sozinho = (c, teste) => originais.filter((o) => o.livre && teste(o)).length === 1;

  // Da certeza maior para a menor. A origem vale pelo código do item: uma ficha
  // duplicada mantém o código dos itens e só troca o da própria ficha.
  casar((c, o) => c.origem === o.item._id && igual(c.nome, o.nome) && c.marca === o.marca);
  casar((c, o) => c.origem === o.item._id && c.marca !== '' && c.marca === o.marca);
  casar((c, o) => c.origem === o.item._id && igual(c.nome, o.nome) && partilha(c.marca, o.marca));
  casar((c, o) => igual(c.nome, o.nome) && c.marca === o.marca);
  casar((c, o) => c.marca !== '' && c.marca === o.marca && (igual(c.nome, o.item.name) || igual(nucleo(o.item.name), c.nome)));
  // Mesmo nome com valor mexido na ficha: só quando não há dúvida de qual é.
  casar((c, o) => igual(c.nome, o.nome) && c.marca !== '' && partilha(c.marca, o.marca)
    && sozinho(c, (x) => igual(x.nome, c.nome)));

  // Cópia repetida de um efeito que já tem par: a mesma coisa contando de novo.
  const repetidas = copias.filter((c) => !c.par).flatMap((c) => {
    const o = originais.find((x) => !x.livre && c.marca !== '' && c.marca === x.marca && igual(c.nome, x.nome) && ehDeUso(x.original) === ehDeUso(c.copia));
    return o ? [{ copia: c.copia, item: o.item, original: o.original }] : [];
  });

  return {
    pares,
    repetidas,
    semCopia: originais.filter((o) => o.livre && !ehDeUso(o.original) && !o.original.disabled && o.marca)
      .map(({ item, original }) => ({ item, original })),
    usoSemCopia: ator.type !== 'character' ? [] : [...originais.filter((o) => o.livre), ...naoPassam(ator)]
      .filter(({ original }) => ehDeUso(original) && valeEmOutros(original) && !original.flags?.['t20-hayd-itens'])
      .map(({ item, original }) => ({ item, original }))
  };
}

/** Efeitos de uso que não passam para a ficha: o 1.5 nunca os oferecia fora do próprio item, o 1.6 oferece. */
const naoPassam = (ator) => (ator.items ?? []).flatMap((item) => (item.effects ?? [])
  .filter((ef) => ef.transfer === false && !ehCondicao(ef) && !ehTemporario(ef)).map((original) => ({ item, original })));

/** O nome é o de uma condição do sistema ("Sangrando")? Sem o Foundry (testes), usa a lista dada. */
export function nomeDeCondicao(nome, condicoes = globalThis.CONFIG?.statusEffects) {
  const lista = Array.isArray(condicoes) ? condicoes : Object.values(condicoes ?? {});
  return lista.some((c) => c?.name && igual(nome, globalThis.game?.i18n?.localize?.(c.name) ?? c.name));
}

/**
 * Condições que a arma causa no alvo ("Sangrando" da serrilheira). No 1.5 o
 * efeito da arma só ia para alguém pelo cartão do ataque; no 1.6 ele também
 * passa para quem a empunha, a não ser que esteja marcado para não passar.
 */
export function condicoesParaOAlvo(item, condicoes) {
  if (!perdePrazo(item)) return [];
  return (item.effects ?? []).filter((ef) => ef.transfer !== false && !ehDeUso(ef) && nomeDeCondicao(ef.name, condicoes));
}

/** "Lvl3 - Couraceiro" e "Couraceiro (B7)" valem como "Couraceiro". */
export function nucleo(nome) {
  return texto(nome).replace(/^[^-–—:]{1,8}\s[-–—:]\s/, '').replace(/\s*\([^)]*\)\s*$/, '').trim();
}

/**
 * Nome e descrição de um efeito de uso que está direto na ficha, a partir do
 * texto antigo: "Emboscar: recebe +1d10…" vira nome "Emboscar" e o resto.
 */
export function separarNome(antigo) {
  const limpo = texto(antigo);
  const m = limpo.match(/^(.{2,40}?):\s+(.+)$/s);
  if (m) return { name: m[1], description: `<p>${m[2]}</p>` };
  if (limpo.length <= 60) return { name: limpo, description: '' };
  const corte = limpo.slice(0, 48).replace(/\s+\S*$/, '');
  return { name: `${corte}…`, description: `<p>${limpo}</p>` };
}

/** Efeitos de uso direto na ficha que ficaram com o nome da criatura. */
export function nomesTrocados(ator) {
  return (ator.effects ?? []).filter((ef) => ehDeUso(ef) && igual(ef.name, ator.name) && semHtml(ef.description))
    .map((ef) => ({ efeito: ef, ...separarNome(semHtml(ef.description)) }));
}
