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

test('margem de crítico: do dado, ou da arma quando a rolagem refeita perdeu a margem', async () => {
  const { estadoDoAtaque, margemDeCritico } = await import('../scripts/ataque.mjs');
  const refeita = { options: { type: 'attack' }, dice: [{ faces: 20, options: {}, results: [{ result: 19, active: true }] }] };
  const msg = { flags: { tormenta20: { itemData: { criticoM: 19 } } }, rolls: [refeita] };
  assert.equal(margemDeCritico(msg, refeita), 19);
  assert.equal(estadoDoAtaque(msg).critico, true);
  assert.equal(estadoDoAtaque({ flags: { tormenta20: { itemData: {} } }, rolls: [refeita] }).critico, false);
});

test('a margem do cartão (a que o sistema usa no dano) vence a do dado', async () => {
  const { estadoDoAtaque } = await import('../scripts/ataque.mjs');
  const rolagem = { options: { type: 'attack' }, dice: [{ faces: 20, options: { critical: 20 }, results: [{ result: 19, active: true }] }] };
  assert.equal(estadoDoAtaque({ flags: { tormenta20: { itemData: { criticoM: 19 } } }, rolls: [rolagem] }).critico, true);
});

test('a margem com efeitos de uso sobrevive à rerrolagem e vence a da arma', async () => {
  // Arma 19 com +1 na margem pelo uso: o cartão salvo diz 19, a rolagem anotada, 18.
  const { estadoDoAtaque, OPCAO_MARGEM } = await import('../scripts/ataque.mjs');
  const refeita = { options: { type: 'attack', [OPCAO_MARGEM]: 18 }, dice: [{ faces: 20, options: {}, results: [{ result: 18, active: true }] }] };
  assert.equal(estadoDoAtaque({ flags: { tormenta20: { itemData: { criticoM: 19 } } }, rolls: [refeita] }).critico, true);
});
