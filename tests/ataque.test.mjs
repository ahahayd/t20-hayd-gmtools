import test from 'node:test';
import assert from 'node:assert/strict';
import { rolagemDeAtaque } from '../scripts/ataque.mjs';

const d20 = { options: { type: 'attack' }, dice: [{ faces: 20 }] };
const dano = { options: { type: 'damage' }, dice: [{ faces: 8 }] };

test('teste de perícia (sem itemData) não é ataque, mesmo marcado como attack', () => {
  assert.equal(rolagemDeAtaque({ flags: { tormenta20: { rollTotal: 15 } }, rolls: [d20] }), null);
});

test('cartão de item com d20 de ataque é ataque; sem d20, não', () => {
  assert.equal(rolagemDeAtaque({ flags: { tormenta20: { itemData: {} } }, rolls: [d20, dano] }), d20);
  assert.equal(rolagemDeAtaque({ flags: { tormenta20: { itemData: {} } }, rolls: [dano] }), null);
});
