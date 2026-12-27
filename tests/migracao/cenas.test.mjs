import assert from 'node:assert/strict';
import test from 'node:test';

const cena = (dados) => ({ ...dados });
const regiao = (id, name, tipo, comportamentos = 0) => ({ id, name, shapes: [{ type: tipo }], behaviors: { size: comportamentos } });

test('v14: só as regiões que vieram de moldes, sem comportamento', async () => {
  globalThis.game = { release: { generation: 14 }, scenes: { contents: [] } };
  const { areasDaCena, cenasComAreas, contarFormas } = await import('../../scripts/migracao/cenas.mjs');
  const c = cena({ regions: [
    regiao('a', 'Circle Template', 'circle'),
    regiao('b', 'Cone Template [Fulano]', 'cone'),
    regiao('c', 'Circle Template', 'circle', 1),
    regiao('d', 'Água do poço', 'circle'),
    regiao('e', 'Rectangle Template', 'rectangle'),
    regiao('f', 'Circle Template', 'circle')
  ] });
  assert.deepEqual(areasDaCena(c).map((r) => r.id), ['a', 'b', 'e', 'f']);
  assert.deepEqual(contarFormas(areasDaCena(c)), [['Circulo', 2], ['Cone', 1], ['Quadrado', 1]]);
  game.scenes.contents = [c, cena({ regions: [regiao('x', 'Escada', 'polygon')] })];
  assert.equal(cenasComAreas().length, 1);
});

test('v13: todos os moldes da cena', async () => {
  const { areasDaCena, contarFormas, tipoDasAreas } = await import('../../scripts/migracao/cenas.mjs');
  globalThis.game = { release: { generation: 13 }, scenes: { contents: [] } };
  const c = cena({ templates: [{ id: 'a', t: 'ray' }, { id: 'b', t: 'rect' }] });
  assert.equal(tipoDasAreas(), 'MeasuredTemplate');
  assert.deepEqual(contarFormas(areasDaCena(c)), [['Linha', 1], ['Quadrado', 1]]);
});
