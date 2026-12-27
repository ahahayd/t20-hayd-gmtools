import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.foundry = { utils: { fromUuidSync: (u) => globalThis.origens?.[u] ?? null } };
const { aceitarOrigemDeCompendio, cartaoSemUso, condicoesCitadas, danosDoTurno, ignorarGuardados, marcarEfeitos, restringirPorNome, valePorTurno } = await import('../../scripts/migracao/remendo.mjs');

const ator = (efeitos) => {
  const a = { allApplicableEffects: () => efeitos };
  for (const e of efeitos) e.parent ??= a;
  return a;
};
const efeito = (key, value, extra = {}) => ({ active: true, system: { changes: [{ key, value }] }, ...extra });

test('dado e tipo de dano valem por turno; bônus solto não', () => {
  assert.ok(valePorTurno('1d6[fogo]') && valePorTurno('5[curapv]') && valePorTurno('2d4 + 1'));
  assert.ok(!valePorTurno('d*1') && !valePorTurno('+2') && !valePorTurno('2') && !valePorTurno(null));
});

test('rola condições e poderes passivos, e deixa o danoContinuo da ficha para o sistema', () => {
  const chamas = efeito('dano', '1d6[fogo]');
  const cura = efeito('dano', '5[curapv]', { parent: { item: true } });
  const doItem = efeito('danoContinuo', '1d8[acido]', { parent: { item: true } });
  assert.deepEqual(danosDoTurno(ator([chamas, cura, doItem, efeito('danoContinuo', '1d4')])).map((d) => d.valores), [['1d6[fogo]'], ['5[curapv]'], ['1d8[acido]']]);
});

test('ignora efeito desligado, de uso e cópia de outra criatura', () => {
  globalThis.origens = { outra: {} };
  const lista = [
    efeito('dano', '1d6', { active: false }),
    { active: true, system: { onuse: true, changes: [{ key: 'dano', value: '1d6' }] } },
    efeito('dano', '1d6', { _stats: { duplicateSource: 'outra' } })
  ];
  assert.equal(danosDoTurno(ator(lista)).length, 0);
});

test('v13: todo efeito dos combatentes ganha a marca do sistema', () => {
  const sem = { flags: {} };
  const com = { flags: { tormenta20: { onuse: true } } };
  marcarEfeitos({ combatants: [{ actor: { effects: [sem, com] } }, { actor: null }] });
  assert.deepEqual(sem.flags, { tormenta20: {} });
  assert.deepEqual(com.flags, { tormenta20: { onuse: true } });
});

test('efeito preso a um nome só aparece no item daquele nome', () => {
  const uso = (nome, names, dono = 'outro') => ({ nome, parent: { id: dono }, system: { abilityUse: { names: new Set(names) } } });
  const todos = [uso('livre', []), uso('covarde', ['Espada longa']), uso('raio', ['Raio Arcano']), uso('melodia', ['melodia curativa']), uso('daqui', ['Comandar'], 'este')];
  class Item {
    constructor(name) { this.name = name; this.id = 'este'; }
    _allApplicableOnUseEffects() { return todos; }
  }
  restringirPorNome(Item);
  const em = (name) => new Item(name)._allApplicableOnUseEffects().map((e) => e.nome);
  assert.deepEqual(em('Adaga'), ['livre', 'daqui']);
  assert.deepEqual(em('Espada Longa'), ['livre', 'covarde', 'daqui']);
  assert.deepEqual(em('Lv3 - Raio Arcano'), ['livre', 'raio', 'daqui']);
  assert.deepEqual(em('Música: Melodia Curativa'), ['livre', 'melodia', 'daqui']);
});

test('bônus de uso do que está guardado não entra nos outros testes', () => {
  const dono = (id, areEffectsSuppressed) => ({ id, documentName: 'Item', areEffectsSuppressed });
  const ef = (nome, parent, onuse = true) => ({ nome, parent, system: { onuse } });
  const todos = [ef('avental', dono('avental', true)), ef('luva', dono('luva', false)), ef('daqui', dono('este', true)), ef('bênção', { id: 'a', documentName: 'Actor' })];
  class Item { constructor() { this.id = 'este'; } _allApplicableOnUseEffects() { return todos; } }
  class Ator { * traverseEmbeddedDocuments() { for (const e of [...todos, ef('passivo', dono('avental', true), false)]) yield ['items.effects', e]; } }
  ignorarGuardados(Item, Ator);
  assert.deepEqual(new Item()._allApplicableOnUseEffects().map((e) => e.nome), ['luva', 'daqui', 'bênção']);
  assert.deepEqual([...new Ator().traverseEmbeddedDocuments()].map(([, e]) => e.nome), ['luva', 'bênção', 'passivo']);
});

test('condição citada vale como palavra inteira, no gênero e número do texto', () => {
  const lista = [['lento', 'Lento'], ['cego', 'Cego'], ['fraco', 'Fraco'], ['emchamas', 'Em Chamas'], ['vulneravel', 'Vulnerável'], ['morto', 'Morto']].map(([id, nome]) => ({ id, nome }));
  assert.deepEqual(condicoesCitadas('Um golpe violento num morcego, lentamente, cegamente', lista), []);
  assert.deepEqual(condicoesCitadas('A criatura fica lenta e em chamas; duas ficam vulneráveis e um morto', lista), ['lento', 'emchamas', 'vulneravel']);
  assert.deepEqual(condicoesCitadas('Alvos cegos.', lista), ['cego']);
});

test('condição que o texto remove ou impede não vira botão de aplicar', () => {
  const lista = [['abalado', 'Abalado'], ['cego', 'Cego'], ['fraco', 'Fraco'], ['doente', 'Doente'], ['caido', 'Caído'], ['sangrando', 'Sangrando']].map(([id, nome]) => ({ id, nome }));
  assert.deepEqual(condicoesCitadas('Remove Doente, Cego ou Fraco de uma criatura adjacente.', lista), []);
  assert.deepEqual(condicoesCitadas('Purifica a criatura, removendo uma condição dela entre abalado, cego e fraco.', lista), []);
  assert.deepEqual(condicoesCitadas('Você fica imune às condições abalado e cego. O alvo fica cego.', lista), ['cego']);
  assert.deepEqual(condicoesCitadas('O alvo fica caído. Se passar, não fica caído nem sangrando.', lista), ['caido']);
  assert.deepEqual(condicoesCitadas('Deixa o alvo sangrando; o ataque remove a armadura e deixa cego.', lista), ['cego', 'sangrando']);
});

test('efeito com origem em compêndio nasce: a linha do índice não tem coleção', () => {
  const doAtor = { collectionName: 'actors' };
  globalThis.origens = { 'Actor.a.Item.b': { collectionName: 'items', parent: doAtor }, 'Compendium.x.y': { name: 'Seta Infalível' } };
  class Efeito {}
  aceitarOrigemDeCompendio(Efeito);
  const anc = (origin, duplicateSource) => Object.assign(new Efeito(), { origin, _stats: { duplicateSource } }).getAncestors();
  assert.deepEqual(anc('Compendium.x.y', 'Actor.a.Item.b'), { item: globalThis.origens['Actor.a.Item.b'], actor: doAtor });
  assert.deepEqual(anc(null, undefined), {});
});

test('mostrar o item no chat, sem uso, não quebra e não inventa lista para quem embrulha', () => {
  class Item { displayCard({ options }) { return options.onUseEffects.length + options.itemId; } }
  cartaoSemUso(Item);
  const options = { itemId: 'x' };
  assert.equal(new Item().displayCard({ options }), '0x');
  assert.equal('onUseEffects' in options, false);
  assert.equal(new Item().displayCard({ options: { itemId: 'y', onUseEffects: [1, 2] } }), '2y');
});
