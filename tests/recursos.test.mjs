import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TABELA_RECURSOS, cdDeExtracao, ndNumerico, patamarDoNd, quantidadeDoNome, recursoDoD6, recursosDoTexto, unidadesPorTamanho
} from '../scripts/recursos.mjs';

test('cada linha da Tabela 3-5 cobre o d6 inteiro, sem sobra', () => {
  for (const [tipo, linha] of Object.entries(TABELA_RECURSOS)) {
    const faces = [1, 2, 3, 4, 5, 6].map((d) => Object.values(linha).filter(([de, ate]) => d >= de && d <= ate).length);
    assert.deepEqual(faces, [1, 1, 1, 1, 1, 1], tipo);
  }
});

test('sorteio por tipo de criatura', () => {
  assert.equal(recursoDoD6('ani', 1), 'carapaca');
  assert.equal(recursoDoD6('ani', 3), 'couro');
  assert.equal(recursoDoD6('con', 5), 'sucata');
  assert.equal(recursoDoD6('esp', 2), 'fonte');
  assert.equal(recursoDoD6('mor', 6), 'osso');
});

test('quantidade por tamanho', () => {
  assert.deepEqual(['min', 'peq', 'med', 'gra', 'eno', 'col'].map(unidadesPorTamanho), [0, 1, 1, 2, 2, 5]);
});

test('ND, patamar e CD', () => {
  assert.equal(ndNumerico('1/2'), 0.5);
  assert.equal(ndNumerico('S+'), 20);
  assert.deepEqual(['1/4', '4', '5', '10', '11', '16', '17'].map(patamarDoNd), [1, 1, 2, 2, 3, 3, 4]);
  assert.equal(cdDeExtracao('1/2'), 15);
  assert.equal(cdDeExtracao('7'), 22);
});

test('recursos especiais escritos na ficha', () => {
  const r = recursosDoTexto('Tesouro 1d4 doses de veneno de sapo (CD 17 para extrair) e pedaço de língua (CD 17 para extrair).');
  assert.deepEqual(r, [{ nome: '1d4 doses de veneno de sapo', cd: 17 }, { nome: 'pedaço de língua', cd: 17 }]);
});

test('recursos com categoria de tesouro e texto depois de "para extrair"', () => {
  const r = recursosDoTexto('Dobro, 1d6 peças de pena de kraken (CD 34 para extrair) e 2d4 postas de kraken (CD 34 para extrair, cada posta vale T$ 20 para preparar um sashimi de kraken).');
  assert.deepEqual(r, [{ nome: '1d6 peças de pena de kraken', cd: 34 }, { nome: '2d4 postas de kraken', cd: 34 }]);
});

test('quantidade no começo do nome do recurso', () => {
  assert.deepEqual(quantidadeDoNome('2d4 postas de kraken'), { formula: '2d4', nome: 'postas de kraken' });
  assert.deepEqual(quantidadeDoNome('3 dentes de dragão'), { formula: '3', nome: 'dentes de dragão' });
  assert.deepEqual(quantidadeDoNome('pedaço de língua'), { formula: null, nome: 'pedaço de língua' });
});
