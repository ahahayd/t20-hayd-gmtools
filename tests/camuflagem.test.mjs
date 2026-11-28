import test from 'node:test';
import assert from 'node:assert/strict';
import { chanceDeFalha, falhou, proximoEstado } from '../scripts/camuflagem.mjs';

test('o botão do HUD passa por nenhuma, leve e total', () => {
  assert.equal(proximoEstado(undefined), 'leve');
  assert.equal(proximoEstado('leve'), 'total');
  assert.equal(proximoEstado('total'), '');
});

test('chance de falha pela Tabela 5-3', () => {
  assert.deepEqual(chanceDeFalha({}), { chance: 0, motivo: '' });
  assert.deepEqual(chanceDeFalha({ camuflagem: 'leve' }), { chance: 20, motivo: 'leve' });
  assert.deepEqual(chanceDeFalha({ camuflagem: 'total' }), { chance: 50, motivo: 'total' });
  assert.deepEqual(chanceDeFalha({ alvoInvisivel: true }), { chance: 50, motivo: 'total' });
  assert.deepEqual(chanceDeFalha({ camuflagem: 'leve', atacanteCego: true }), { chance: 50, motivo: 'cego' });
  assert.deepEqual(chanceDeFalha({ camuflagem: 'total', faro: true }), { chance: 20, motivo: 'total' });
});

test('d10 dentro da chance erra', () => {
  assert.equal(falhou(2, 20), true);
  assert.equal(falhou(3, 20), false);
  assert.equal(falhou(5, 50), true);
  assert.equal(falhou(6, 50), false);
  assert.equal(falhou(1, 0), false);
});
