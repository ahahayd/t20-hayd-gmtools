import test from 'node:test';
import assert from 'node:assert/strict';
import { deveDescer } from '../scripts/chat-no-fim.mjs';

const base = { cresceu: 69, desdeOToque: 5000, falta: 69 };

test('cartão que cresce com o chat no fim leva o chat junto', () => {
  assert.equal(deveDescer(base), true);
  // a pessoa estava a 5 px do fim: ainda é o fim
  assert.equal(deveDescer({ ...base, falta: 74 }), true);
});

test('quem subiu para ler, quem acabou de clicar e o cartão que encolheu não movem a tela', () => {
  assert.equal(deveDescer({ ...base, falta: 900 }), false);
  assert.equal(deveDescer({ ...base, desdeOToque: 200 }), false);
  assert.equal(deveDescer({ ...base, cresceu: -69, falta: 0 }), false);
  assert.equal(deveDescer({ ...base, falta: 0 }), false);
});
