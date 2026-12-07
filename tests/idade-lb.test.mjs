import test from 'node:test';
import assert from 'node:assert/strict';
import { faixaPorIdade, efeitosDaIdade, complicacoesExigidas, faixa } from '../scripts/criacao/idade.mjs';

test('Livro Básico: faixas por idade, com raças longevas', () => {
  assert.equal(faixaPorIdade(30, 'Humano', 'lb'), 'jovem');
  assert.equal(faixaPorIdade(45, 'Humano', 'lb'), 'maduro');
  assert.equal(faixaPorIdade(70, 'Humano', 'lb'), 'velho');
  assert.equal(faixaPorIdade(80, 'Anão', 'lb'), 'jovem');
  assert.equal(faixaPorIdade(90, 'Anão', 'lb'), 'maduro');
  assert.equal(faixaPorIdade(200, 'Elfo', 'lb'), 'jovem');
  assert.equal(faixaPorIdade(300, 'Elfo', 'lb'), 'maduro');
  assert.equal(faixaPorIdade(360, 'Elfo', 'lb'), 'velho');
});

test('Livro Básico: velho acumula físicos −3 e mentais +2, sem complicações', () => {
  const [ef] = efeitosDaIdade({ faixaId: 'velho', complicacoes: ['gota'], regra: 'lb' });
  const valor = (atr) => Number(ef.changes.find((c) => c.key === `system.atributos.${atr}.value`)?.value);
  assert.deepEqual(['for', 'des', 'con', 'int', 'sab', 'car'].map(valor), [-3, -3, -3, 2, 2, 2]);
  assert.equal(efeitosDaIdade({ faixaId: 'velho', complicacoes: ['gota'], regra: 'lb' }).length, 1);
  assert.equal(complicacoesExigidas('velho', true, 'lb'), 0);
  assert.equal(efeitosDaIdade({ faixaId: 'jovem', regra: 'lb' }).length, 0);
});

test('faixa de uma regra que não existe na outra volta para jovem', () => {
  assert.equal(faixa('adulto', 'lb').id, 'jovem');
  assert.equal(faixa('maduro', 'hda').niveis, 1);
});
