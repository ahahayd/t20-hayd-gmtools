import test from 'node:test';
import assert from 'node:assert/strict';
import { condicaoCompleta, protegerCondicoes } from '../scripts/condicoes.mjs';

const V13 = [
  { id: 'fatigado', name: 'Fatigado', flags: { tormenta20: { childEffect: ['fraco', 'vulneravel'] } } },
  { id: 'fraco', name: 'Fraco', changes: [{ key: 'system.pericias.atle.condi', mode: 3, value: '-2', priority: 5 }] },
  { id: 'vulneravel', name: 'Vulnerável', changes: [{ key: 'system.attributes.defesa.condi', mode: 3, value: '-2' }] }
];
// O 1.6 deixa a definição da condição em `_source.system`, com `type` no lugar do `mode`.
const V14 = V13.map(({ id, name, changes = [], flags }) => ({
  id, name, _source: { system: {
    status: { childEffect: flags?.tormenta20.childEffect ?? [] },
    changes: changes.map(({ key, value, priority }) => ({ key, value: Number(value), type: 'downgrade', priority }))
  } }
}));

for (const [versao, statusEffects] of [['v13', V13], ['v14', V14]]) {
  test(`${versao}: a condição traz as mudanças dela e das encadeadas`, () => {
    globalThis.CONFIG = { statusEffects };
    const c = condicaoCompleta('fatigado');
    assert.deepEqual(c.statuses, ['fatigado', 'fraco', 'vulneravel']);
    assert.deepEqual(c.changes, [
      { key: 'system.pericias.atle.condi', mode: 3, value: '-2', priority: 5 },
      { key: 'system.attributes.defesa.condi', mode: 3, value: '-2', priority: null }
    ]);
    assert.equal(condicaoCompleta('nada'), null);
  });
}

test('v13: quem estraga a condição lida estraga só a cópia', () => {
  globalThis.foundry = { utils: { deepClone: structuredClone } };
  const abalado = { id: 'abalado', name: 'Abalado' };
  const api = { conditions: Object.freeze({ abalado }) };
  protegerCondicoes(api);
  protegerCondicoes(api);
  delete api.conditions.abalado.id;
  assert.equal(abalado.id, 'abalado');
  assert.deepEqual(Object.values(api.conditions), [abalado]);
  assert.equal(api.conditions.nada, undefined);
  assert.doesNotThrow(() => protegerCondicoes({}));
});
