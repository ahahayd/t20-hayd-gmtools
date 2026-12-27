import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.foundry = { utils: { deepClone: structuredClone } };
globalThis.game = { release: { generation: 14 }, settings: { get: () => true } };
globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
globalThis.document = { createElement: () => ({ set innerHTML(v) { this.content = { childNodes: [{ nodeType: 1, textContent: v }] }; } }) };

const { converterAtor, converterEfeito, converterItem } = await import('../../scripts/migracao/converter.mjs');
const { darPropriedades, destrancarLocais } = await import('../../scripts/migracao/remendo.mjs');

const velho = (nome, flags = {}, extra = {}) => ({ _id: nome, name: nome, transfer: true, disabled: false, changes: [{ key: 'k', mode: 2, value: '1' }], flags: { tormenta20: flags }, duration: {}, ...extra });

test('efeito de uso: vai para system, com o nome do item e o texto antigo na descrição', () => {
  const e = converterEfeito(velho('aumenta o dano em +2d6.', { onuse: true, self: true, custo: '2', aumenta: true }), { name: 'Bola de Fogo', type: 'magia' });
  assert.equal(e.name, 'Bola de Fogo');
  assert.equal(e.description, '<p>aumenta o dano em +2d6.</p>');
  assert.deepEqual(e.system.abilityUse, { automatic: true, aumenta: true, custo: 2, names: [], types: ['self'] });
  assert.equal(e.disabled, true);
  assert.equal('onuse' in e.flags.tormenta20, false);
});

test('condição: categoria e melhoria vão para system.status', () => {
  const e = converterEfeito(velho('Abalado', { condition: true, category: 'medo', stack: 'apavorado', childEffect: ['x'] }, { statuses: ['abalado'] }), {}, { naFicha: true });
  assert.deepEqual(e.system.status, { category: 'medo', ignoreImunity: false, upgrade: 'apavorado', childEffect: ['x'] });
});

test('prazo: em arma sai; em poder o efeito só vale depois de aplicado', () => {
  const comPrazo = () => velho('Fúria', {}, { duration: { rounds: 3 } });
  assert.deepEqual(converterItem({ name: 'Espada', type: 'arma', effects: [comPrazo()] }).effects[0].duration, { value: null, expiry: null });
  assert.equal(converterItem({ name: 'Fúria', type: 'poder', effects: [comPrazo()] }).effects[0].transfer, false);
});

test('já no formato novo: volta o mesmo objeto', () => {
  const e = { _id: 'a', name: 'X', system: { onuse: true, changes: [] }, flags: { tormenta20: {} } };
  assert.equal(converterEfeito(e, {}), e);
  const i = { name: 'X', effects: [e] };
  assert.equal(converterItem(i), i);
});

test('ficha: a cópia sai e o estado dela passa para o item', () => {
  const ficha = {
    _id: 'A', name: 'Ezra',
    items: [
      { _id: 'i1', name: 'Esquiva', type: 'poder', effects: [velho('Esquiva')] },
      { _id: 'i2', name: 'Sem cópia', type: 'poder', effects: [velho('Sem cópia')] }
    ],
    effects: [velho('Esquiva', {}, { disabled: true, origin: 'Actor.OUTRA.Item.i1' }), velho('Flanqueando', { onuse: true, attack: true })]
  };
  const nova = converterAtor(ficha);
  assert.deepEqual(nova.effects.map((e) => e.name), ['Flanqueando']);
  assert.equal(nova.items[0].effects[0].disabled, true);
  // No 1.5 o bônus sem cópia na ficha não contava: continua sem contar.
  assert.equal(nova.items[1].effects[0].disabled, true);
  assert.equal(ficha.effects.length, 2);
});

test('ficha: item guardado com a cópia valendo não é mexido', () => {
  const ficha = {
    _id: 'A', name: 'X',
    items: [{ _id: 'i1', name: 'Capa', type: 'equipamento', system: { equipado2: { slot: 0 } }, effects: [velho('Capa')] }],
    effects: [velho('Capa', {}, { origin: 'Actor.A.Item.i1' })]
  };
  assert.equal(converterAtor(ficha).effects.length, 1);
});

test('remendo: só o compêndio local trancado por padrão é aberto, e depois volta', async () => {
  const pacote = (m, config = {}) => ({ metadata: { packageType: 'module', packageName: m }, locked: true, config, async configure({ locked }) { this.locked = locked; } });
  const [meu, dosOutros, porMim] = [pacote('campanha'), pacote('publico'), pacote('campanha', { locked: true })];
  const trancar = await destrancarLocais([meu, dosOutros, porMim], new Map([['campanha', { manifest: '' }], ['publico', { manifest: 'https://x' }]]));
  assert.deepEqual([meu.locked, dosOutros.locked, porMim.locked], [false, true, true]);
  await trancar();
  assert.equal(meu.locked, true);
});

test('remendo: só os modelos sem propriedades ganham uma vazia', () => {
  class Poder {} class Arma {}
  Arma.schema = { fields: { propriedades: {} } };
  darPropriedades({ poder: Poder, arma: Arma });
  assert.equal(new Poder().propriedades.agi, undefined);
  assert.equal(new Arma().propriedades, undefined);
});
