import test from 'node:test';
import assert from 'node:assert/strict';
import { ehCritico, fortificacaoDoItem, fortificacaoTotal, ignoraCritico } from '../scripts/fortificacao.mjs';

const equip = (tipo, extra = {}) => ({ type: 'equipamento', name: extra.name ?? 'Item', system: { tipo, equipado: true, upgrades: extra.upgrades ?? {} } });

test('encanto Fortificado: escudo 25%, armadura 50%', () => {
  assert.equal(fortificacaoDoItem(equip('escudo', { upgrades: { encanto1: 'ortification' } })), 25);
  assert.equal(fortificacaoDoItem(equip('pesada', { upgrades: { encanto2: 'ortification' } })), 50);
  assert.equal(fortificacaoDoItem(equip('leve')), 0);
});

test('elmos do Heróis de Arton', () => {
  assert.equal(fortificacaoDoItem(equip('acessorio', { name: 'Elmo Leve' })), 25);
  assert.equal(fortificacaoDoItem(equip('acessorio', { name: 'Elmo Pesado' })), 50);
});

test('item guardado não conta', () => {
  const item = equip('pesada', { upgrades: { encanto1: 'ortification' } });
  item.system.equipado = false;
  assert.equal(fortificacaoDoItem(item), 0);
});

test('vale a maior fonte, até 100', () => {
  assert.equal(fortificacaoTotal({ manual: 25, itens: [equip('pesada', { upgrades: { encanto1: 'ortification' } })] }), 50);
  assert.equal(fortificacaoTotal({ manual: 75, itens: [] }), 75);
  assert.equal(fortificacaoTotal({ manual: 150 }), 100);
});

test('d100 dentro da chance ignora o crítico', () => {
  assert.equal(ignoraCritico(25, 25), true);
  assert.equal(ignoraCritico(26, 25), false);
  assert.equal(ignoraCritico(1, 0), false);
});

test('crítico pela margem de ameaça do dado', () => {
  assert.equal(ehCritico({ faces: 20, options: { critical: 19 }, results: [{ result: 19, active: true }] }), true);
  assert.equal(ehCritico({ faces: 20, options: {}, results: [{ result: 19, active: true }] }), false);
  assert.equal(ehCritico({ faces: 20, options: {}, results: [{ result: 20, active: true }] }), true);
  assert.equal(ehCritico({ faces: 20, options: {}, results: [{ result: 20, active: false }, { result: 3, active: true }] }), false);
});
