import test from 'node:test';
import assert from 'node:assert/strict';
import { aMais, compararFotos } from '../../scripts/migracao/numeros.mjs';

test('aMais conta repetidos', () => {
  assert.deepEqual(aMais(['Rubi', 'Rubi', 'Fúria'], ['Rubi']), ['Rubi', 'Fúria']);
  assert.deepEqual(aMais(undefined, ['x']), []);
});

test('comparar diz o que mudou e qual efeito saiu', () => {
  const ator = { id: 'A', name: 'Ezra', system: { attributes: { defesa: { value: 20 } } }, items: [], appliedEffects: [] };
  const [r] = compararFotos({ fichas: { A: { nome: 'Ezra', n: { defesa: 22 }, ef: ['Voz da Razão'] } } }, [ator]);
  assert.deepEqual(r.mudancas, [{ chave: 'defesa', antes: 22, depois: 20 }]);
  assert.deepEqual([r.sairam, r.entraram], [['Voz da Razão'], []]);
  const [semLista] = compararFotos({ fichas: { A: { n: { defesa: 22 } } } }, [ator]);
  assert.deepEqual([semLista.sairam, semLista.entraram], [[], []]);
});
