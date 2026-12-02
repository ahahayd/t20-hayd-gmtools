import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ID_EFEITO_DESAFIANDO, ID_EFEITO_FORA, ID_EFEITO_LESOES, ID_EFEITO_MORIBUNDO, atributoDoD6, caiuA0, cdDeMorte,
  lesoesRecuperadas, mudancaDasLesoes, novaPenalidade, penalidadeDasLesoes, limiteDeMorte, patamar, resultadoDoTesteDeMorte
} from '../scripts/morte.mjs';

test('ids fixos têm 16 caracteres', () => {
  for (const id of [ID_EFEITO_LESOES, ID_EFEITO_MORIBUNDO, ID_EFEITO_DESAFIANDO, ID_EFEITO_FORA]) assert.equal(id.length, 16);
});

test('limite de morte: o exemplo de Oberon', () => {
  assert.equal(limiteDeMorte(12), -10);
  assert.equal(limiteDeMorte(30), -15);
  assert.equal(limiteDeMorte(31), -15);
});

test('patamares', () => {
  assert.deepEqual([1, 4, 5, 10, 11, 16, 17, 20].map(patamar), [1, 1, 2, 2, 3, 3, 4, 4]);
});

test('CD do teste de morte cresce por vez e por teste', () => {
  assert.equal(cdDeMorte({ vezes: 1, testes: 0 }), 10);
  assert.equal(cdDeMorte({ vezes: 2, testes: 0 }), 12);
  assert.equal(cdDeMorte({ vezes: 2, testes: 3 }), 18);
});

test('Tabela 4-5', () => {
  assert.equal(resultadoDoTesteDeMorte(5, 15), 'morre');
  assert.equal(resultadoDoTesteDeMorte(10, 15), 'lesao');
  assert.equal(resultadoDoTesteDeMorte(14, 15), 'continua');
  assert.equal(resultadoDoTesteDeMorte(15, 15), 'acordaHoras');
  assert.equal(resultadoDoTesteDeMorte(20, 15), 'acorda');
});

test('d6 do atributo', () => {
  assert.equal(atributoDoD6(1), 'for');
  assert.equal(atributoDoD6(6), 'car');
});

test('cair a 0 só conta quando vinha de positivo', () => {
  assert.equal(caiuA0({ antes: 5, depois: 0 }), true);
  assert.equal(caiuA0({ antes: 0, depois: -3 }), false);
  assert.equal(caiuA0({ antes: 5, depois: 1 }), false);
});

test('lesões: −2 por lesão a partir da penalidade gravada (edição à mão respeitada)', () => {
  assert.deepEqual(mudancaDasLesoes(-6), { key: 'system.pericias.*.bonus', mode: 2, value: '-6', priority: 20 });
  assert.equal(novaPenalidade(0, 1), -2);
  assert.equal(novaPenalidade(-3, 1), -5);
  assert.equal(novaPenalidade(-3, -2), 0);
  assert.equal(penalidadeDasLesoes({ changes: [mudancaDasLesoes(-4)] }), -4);
  assert.equal(penalidadeDasLesoes(null), 0);
});

test('descanso recupera lesões só em condição normal ou melhor', () => {
  assert.equal(lesoesRecuperadas({ qualidade: 0.5 }), 0);
  assert.equal(lesoesRecuperadas({ qualidade: 1 }), 1);
  assert.equal(lesoesRecuperadas({ qualidade: 2, cuidadosProlongados: true }), 2);
});
