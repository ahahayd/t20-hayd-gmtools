import test from 'node:test';
import assert from 'node:assert/strict';
import { adiarPropriedade, assinatura, parcelaInteira, somaInteira } from '../scripts/desempenho.mjs';

const dados = { meionivel: 5, des: 3, treino: 4, pda: -2, pericia: '2', dado: '1d4', meio: 1.5, nulo: null };

test('soma inteiros e referências que apontam para inteiros', () => {
  assert.equal(somaInteira(['@meionivel', '@des', '@treino'], dados), 12);
  assert.equal(somaInteira(['@meionivel', '@pda', 2, '-1', '+3', ' 4 '], dados), 11);
  // O sistema guarda alguns totais como texto ("2"): contam do mesmo jeito.
  assert.equal(somaInteira(['@des', '@pericia'], dados), 5);
  assert.equal(somaInteira([], dados), 0);
});

test('total negativo e zero saem como número, não como texto', () => {
  assert.equal(somaInteira(['@pda', -3], dados), -5);
  assert.equal(somaInteira(['@des', -3], dados), 0);
});

test('qualquer parcela que não seja inteiro simples devolve null — a conta fica com o sistema', () => {
  for (const parte of ['1d4', '@dado', '@meio', 1.5, '2.5', '', '(2)', '2*3', '- 2', '@item.bonus',
    '@naoExiste', '@nulo', null, undefined, NaN, Infinity, {}, '@des + 1']) {
    assert.equal(somaInteira(['@des', parte], dados), null, `parcela ${String(parte)}`);
  }
});

test('referência herdada do protótipo não vale — só chave própria dos dados', () => {
  assert.equal(parcelaInteira('@toString', dados), null);
  assert.equal(parcelaInteira('@constructor', dados), null);
  assert.equal(parcelaInteira('@des', null), null);
});

test('o cálculo adiado roda uma vez, na primeira leitura, dentro do objeto original', () => {
  let vezes = 0;
  const item = { labels: { deAntes: 1 } };
  const original = item.labels;
  adiarPropriedade(item, 'labels', function () { vezes++; this.labels.dano = '1d8'; });

  assert.equal(vezes, 0);
  assert.equal(item.labels.dano, '1d8');
  assert.equal(item.labels, original);
  assert.equal(item.labels.deAntes, 1);
  item.labels.outro = 2;
  assert.equal(vezes, 1);
});

test('gravar por cima descarta o cálculo pendente', () => {
  let vezes = 0;
  const item = { labels: {} };
  adiarPropriedade(item, 'labels', () => { vezes++; });
  item.labels = { novo: true };
  assert.deepEqual(item.labels, { novo: true });
  assert.equal(vezes, 0);
});

test('a propriedade adiada continua enumerável e some de vista para quem copia', () => {
  const item = { labels: {} };
  adiarPropriedade(item, 'labels', function () { this.labels.x = 1; });
  assert.ok(Object.keys(item).includes('labels'));
  assert.deepEqual({ ...item }.labels, { x: 1 });
});

test('`??=` sobre a propriedade adiada mantém o objeto calculado', () => {
  // O `prepareDerivedData` do sistema faz `this.labels ??= {}`.
  const item = { labels: {} };
  adiarPropriedade(item, 'labels', function () { this.labels.x = 1; });
  item.labels ??= {};
  assert.deepEqual(item.labels, { x: 1 });
});

test('a assinatura ignora espaços e quebras de linha, e muda com o código', () => {
  assert.equal(assinatura('a (b) {\n\treturn 1;\n}'), assinatura('a(b){return 1;}'));
  assert.notEqual(assinatura('a(b){return 1;}'), assinatura('a(b){return 2;}'));
});
