import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.foundry = { applications: { api: { DialogV2: class {} } } };
const { alvosDaMagia, analisarDano, montarEntradas, formulaDaEntrada } =
  await import('../../scripts/automacoes/seta-infalivel.mjs');

const dado = (number, faces, flavor = 'essencia') => ({
  number, faces, results: Array.from({ length: number }, () => ({ result: 1, active: true })),
  options: { flavor }
});
const numero = (total, flavor = 'essencia') => ({ total, options: { flavor } });
const operador = (operator) => ({ operator });

test('dado adicional permanece bônus e não vira um novo projétil', () => {
  const message = {
    rolls: [{
      options: { type: 'damage' },
      terms: [dado(2, 4), operador('+'), numero(2), operador('+'), dado(1, 6)]
    }]
  };
  const analise = analisarDano(message);
  const def = { distribuicao: { porProjetil: 1, nomeProjetil: 'Seta' } };
  const resultado = montarEntradas(analise, 2, def);

  assert.equal(resultado.setas.length, 2);
  assert.equal(resultado.bonus.length, 1);
  assert.deepEqual(resultado.bonus[0].dados, { quantidade: 1, faces: 6, sinal: 1 });
});

test('fórmulas distribuídas preservam dado e fixo por projétil', () => {
  const partes = formulaDaEntrada({
    dados: { quantidade: 1, faces: 4, sinal: 1 },
    fixo: 1,
    tipo: 'essencia'
  });
  assert.deepEqual(partes, ['1d4[essencia]', '1[essencia]']);
});

test('os alvos vêm da mira guardada no cartão, sem os tokens que já saíram da cena', () => {
  const tokens = new Map([['a', { id: 'a', name: 'Goblin' }], ['b', { id: 'b', name: '' }]]);
  globalThis.game = { scenes: new Map([['c1', { id: 'c1', tokens }]]) };
  const cartao = (flag) => ({ getFlag: () => flag });
  assert.deepEqual(alvosDaMagia(cartao({ cena: 'c1', tokens: ['a', 'b', 'sumiu'] })), [{ id: 'a', nome: 'Goblin', cena: 'c1' }]);
  assert.deepEqual(alvosDaMagia(cartao(undefined)), []);
});
