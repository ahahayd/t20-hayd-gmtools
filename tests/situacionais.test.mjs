import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ID_EFEITO_ELEVADA, ID_EFEITO_INVESTIDA, dadosDoEfeitoDeElevada, dadosDoEfeitoDeInvestida,
  ehCorpoACorpo, ehSoADistancia, estaElevado, podeSerADistancia
} from '../scripts/situacionais.mjs';

test('ids fixos têm 16 caracteres, como o Foundry exige', () => {
  assert.equal(ID_EFEITO_INVESTIDA.length, 16);
  assert.equal(ID_EFEITO_ELEVADA.length, 16);
});

test('propósitos da arma', () => {
  assert.equal(ehCorpoACorpo('corpo-a-corpo'), true);
  assert.equal(ehCorpoACorpo('corpo-a-corpo-arremesso'), true);
  assert.equal(ehCorpoACorpo('disparo'), false);
  assert.equal(podeSerADistancia('corpo-a-corpo-arremesso'), true);
  assert.equal(podeSerADistancia('corpo-a-corpo'), false);
  assert.equal(ehSoADistancia('corpo-a-corpo-arremesso'), false);
  assert.equal(ehSoADistancia('arremesso'), true);
});

test('elevado só quando está mais alto que todos os alvos', () => {
  assert.equal(estaElevado(3, [0, 1.5]), true);
  assert.equal(estaElevado(3, [0, 3]), false);
  assert.equal(estaElevado(0, []), false);
  assert.equal(estaElevado(undefined, [-3]), true);
});

test('efeitos vêm desmarcados, +2 no ataque, de uso', () => {
  for (const dados of [dadosDoEfeitoDeInvestida({ nome: 'I', origem: 'x' }), dadosDoEfeitoDeElevada({ nome: 'E', origem: 'x' })]) {
    assert.equal(dados.disabled, true);
    assert.deepEqual(dados.changes, [{ key: 'ataque', mode: 2, value: '2', priority: 20 }]);
    assert.equal(dados.flags.tormenta20.onuse, true);
  }
});
