import test from 'node:test';
import assert from 'node:assert/strict';
import { ID_EFEITO_TORMENTA, dadosDoEfeitoDeTormenta, imuneATormenta, pagaTormenta, terrenosMarcados } from '../scripts/cena.mjs';

test('id do efeito tem 16 caracteres', () => assert.equal(ID_EFEITO_TORMENTA.length, 16));

test('terrenos marcados seguem a ordem da lista', () => {
  assert.deepEqual(terrenosMarcados({ urbano: true, floresta: true, deserto: false }), ['floresta', 'urbano']);
  assert.deepEqual(terrenosMarcados(undefined), []);
});

test('lefeu e lefou são imunes', () => {
  assert.equal(imuneATormenta({ nomesDeRaca: ['Lefou'] }), true);
  assert.equal(imuneATormenta({ tipoCriatura: 'Monstro (lefeu)' }), true);
  assert.equal(imuneATormenta({ nomesDeRaca: ['Humano'] }), false);
});

test('só quem tem custo em PM paga', () => {
  assert.equal(pagaTormenta(0), false);
  assert.equal(pagaTormenta('3'), true);
});

test('efeito sem mudanças, com custo 2', () => {
  const dados = dadosDoEfeitoDeTormenta({ nome: 'T', origem: 'x' });
  assert.deepEqual(dados.changes, []);
  assert.equal(dados.flags.tormenta20.custo, '2');
});
