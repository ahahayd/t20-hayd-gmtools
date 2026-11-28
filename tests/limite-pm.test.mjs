import test from 'node:test';
import assert from 'node:assert/strict';
import { bonusAutomaticos, categoriasDoItem, limiteDePM } from '../scripts/limite-pm.mjs';

test('categorias por tipo de item e de magia', () => {
  assert.deepEqual(categoriasDoItem({ tipoItem: 'arma' }), ['geral']);
  assert.deepEqual(categoriasDoItem({ tipoItem: 'poder' }), ['geral', 'poderes']);
  assert.deepEqual(categoriasDoItem({ tipoItem: 'magia', tipoMagia: 'arc' }), ['geral', 'magias', 'arcanas']);
  assert.deepEqual(categoriasDoItem({ tipoItem: 'magia', tipoMagia: 'uni' }), ['geral', 'magias', 'arcanas', 'divinas']);
});

test('Magia Ilimitada, orbe e canalizador', () => {
  const itens = [
    { type: 'poder', name: 'Magia Ilimitada' },
    { type: 'equipamento', name: 'Orbe Cristalino', system: { equipado: true } },
    { type: 'equipamento', name: 'Varinha', system: { equipado: true, upgrades: { melhoria1: 'channeler' } } },
    { type: 'equipamento', name: 'Cajado Arcano', system: { equipado: false } }
  ];
  assert.deepEqual(bonusAutomaticos({ itens, atributoChave: 4 }), { geral: 0, magias: 5, arcanas: 1, divinas: 0, poderes: 0 });
});

test('o exemplo do livro: arcanista 5º com Int 4 e Magia Ilimitada gasta até 9', () => {
  const automatico = bonusAutomaticos({ itens: [{ type: 'poder', name: 'Magia Ilimitada' }], atributoChave: 4 });
  assert.equal(limiteDePM({ nivel: 5, categorias: ['geral', 'magias', 'arcanas'], automatico }), 9);
});

test('bônus configurado só vale na categoria certa', () => {
  const configurado = { geral: 1, magias: 2, poderes: 3 };
  assert.equal(limiteDePM({ nivel: 10, categorias: ['geral', 'poderes'], configurado }), 14);
  assert.equal(limiteDePM({ nivel: 10, categorias: ['geral', 'magias', 'divinas'], configurado }), 13);
  assert.equal(limiteDePM({ nivel: 10, categorias: ['geral'], configurado }), 11);
});
