import test from 'node:test';
import assert from 'node:assert/strict';
import { assinatura, comPrazo, condicoesParaOAlvo, ehAntigo, nomeDeAntes, nomesTrocados, nucleo, parear, separarNome, soNoItem, valeEmOutros } from '../../scripts/migracao/plano.mjs';

const ef = (nome, key, value, extra = {}) => ({ _id: `${nome}${value}`, name: nome, transfer: true, changes: key ? [{ key, mode: 2, value }] : [], ...extra });
const item = (id, nome, ...effects) => ({ _id: id, name: nome, type: 'poder', effects });

test('origem certa: par vinculado', () => {
  const r = parear({ _id: 'A', name: 'Ezra', items: [item('i1', 'Esquiva', ef('Esquiva', 'def', '2'))], effects: [ef('Esquiva', 'def', '2', { origin: 'Actor.A.Item.i1' })] });
  assert.equal(r.pares.length, 1);
  assert.equal(r.pares[0].vinculado, true);
  assert.equal(r.semCopia.length, 0);
});

test('ficha duplicada: a origem aponta para outra ficha e a cópia ainda acha o item', () => {
  const r = parear({ _id: 'B', name: 'Ezra', items: [item('i1', 'Lvl3 - Couraceiro', ef('Couraceiro', 'def', '@int'))], effects: [ef('Couraceiro', 'def', '@int', { origin: 'Actor.A.Item.i1' })] });
  assert.equal(r.pares[0].vinculado, false);
  assert.equal(r.pares[0].item._id, 'i1');
});

test('origem perdida: casa pelo nome e pelas mudanças, uma cópia por item', () => {
  const car = () => ef('Aumento', 'car', '1');
  const r = parear({ _id: 'A', name: 'X', items: [item('i1', 'Aumento b2', car()), item('i2', 'Aumento b3', car()), item('i3', 'Aumento b4', car())],
    effects: [ef('Aumento', 'car', '1', { origin: 'Actor.Z.Item.q' }), ef('Aumento', 'car', '1', { origin: null })] });
  assert.equal(new Set(r.pares.map((p) => p.item._id)).size, 2);
  assert.equal(r.semCopia.length, 1);
});

test('cópia renomeada para o nome do item casa pelas mudanças', () => {
  const r = parear({ _id: 'A', name: 'X', items: [item('i1', 'Míope', ef('Míope', 'per', '-5')), item('i2', 'Catarata', ef('Míope', 'per', '-5'))],
    effects: [ef('Míope', 'per', '-5'), ef('Catarata', 'per', '-5')] });
  assert.deepEqual(r.pares.map((p) => [p.copia.name, p.item.name]), [['Míope', 'Míope'], ['Catarata', 'Catarata']]);
});

test('valor mexido na ficha: casa se só houver um candidato', () => {
  const r = parear({ _id: 'A', name: 'X', items: [item('i1', 'Vitalidade', ef('Vitalidade', 'pv', '1'))], effects: [ef('Vitalidade', 'pv', '3')] });
  assert.equal(r.pares.length, 1);
  const dois = parear({ _id: 'A', name: 'X', items: [item('i1', 'Vitalidade', ef('Vitalidade', 'pv', '1')), item('i2', 'Outra', ef('Vitalidade', 'pv', '2'))], effects: [ef('Vitalidade', 'pv', '3')] });
  assert.equal(dois.pares.length, 0);
});

test('mesmo nome com mudanças de outra coisa não casa', () => {
  const r = parear({ _id: 'A', name: 'X', items: [item('i1', 'Bênção', ef('Bênção', 'pv', '1'))], effects: [ef('Bênção', 'defesa', '2')] });
  assert.equal(r.pares.length, 0);
});

test('condições, efeitos com prazo e efeitos que não passam para a ficha ficam de fora', () => {
  const r = parear({ _id: 'A', name: 'X',
    items: [item('i1', 'Magia', ef('Escudo', 'def', '2', { transfer: false })), item('i2', 'Poção', ef('Força', 'for', '2', { duration: { seconds: 60 } }))],
    effects: [ef('Escudo', 'def', '2'), ef('Força', 'for', '2', { flags: { tormenta20: { durationScene: true } } }), ef('Caído', 'def', '-5', { statuses: ['caido'] })] });
  assert.deepEqual(r, { pares: [], repetidas: [], semCopia: [], usoSemCopia: [] });
});

test('efeito de uso só casa com efeito de uso', () => {
  const uso = { flags: { tormenta20: { onuse: true } } };
  const r = parear({ _id: 'A', name: 'X', items: [item('i1', 'Ataque', ef('Ataque', 'atk', '2')), item('i2', 'Ataque', ef('Ataque', 'atk', '2', uso))], effects: [ef('Ataque', 'atk', '2', uso)] });
  assert.equal(r.pares[0].item._id, 'i2');
});

test('no v14, a cópia que ganhou o nome da criatura ainda é reconhecida', () => {
  const novo = (nome, desc) => ({ _id: nome, name: nome, description: `<p>${desc}</p>`, transfer: true, system: { onuse: true, changes: [{ key: 'dano', type: 'add', value: '2d6' }] } });
  const r = parear({ _id: 'A', name: 'Aaron', items: [item('i1', 'Furtivo', novo('Furtivo', 'Ataque Furtivo'))], effects: [novo('Aaron', 'Ataque Furtivo')] });
  assert.equal(r.pares.length, 1);
});

test('nomes: devolve o do poder e separa a explicação', () => {
  const e = { _id: 'e', name: 'Anão', description: '<p>Emboscar: Recebe +1d10 de dano</p>', system: { onuse: true, changes: [] } };
  assert.equal(nomeDeAntes(e, 'Anão'), 'Emboscar: Recebe +1d10 de dano');
  assert.deepEqual(nomesTrocados({ name: 'Anão', effects: [e] }).map(({ name, description }) => [name, description]), [['Emboscar', '<p>Recebe +1d10 de dano</p>']]);
  assert.deepEqual(separarNome('Ódio Puro'), { name: 'Ódio Puro', description: '' });
  assert.ok(separarNome('muda a área para efeito de esfera flamejante com tamanho Médio e a duração para cena').name.length <= 50);
});

test('apoio: assinatura igual nos dois formatos, núcleo do nome e formato antigo', () => {
  assert.equal(assinatura({ changes: [{ key: 'a', mode: 5, value: 1 }] }), assinatura({ system: { changes: [{ key: 'a', type: 'override', value: '1' }] } }));
  assert.equal(nucleo('Lvl3 - Couraceiro'), 'Couraceiro');
  assert.equal(nucleo('Totem Espiritual (Lobo)'), 'Totem Espiritual');
  assert.equal(ehAntigo({ flags: { tormenta20: { onuse: true } } }), true);
  assert.equal(ehAntigo({ system: { onuse: true }, flags: { tormenta20: {} } }), false);
});

test('equipamento com efeito de uma rodada e sem cópia: no 1.5 não contava, no 1.6 contaria para sempre', () => {
  const manopla = { ...item('i1', 'Manopla', ef('Manopla', 'for', '2', { duration: { rounds: 1 } })), type: 'equipamento' };
  assert.equal(parear({ _id: 'A', name: 'X', items: [manopla], effects: [] }).semCopia.length, 1);
  const comCopia = parear({ _id: 'A', name: 'X', items: [manopla], effects: [ef('Manopla', 'for', '2', { duration: { rounds: 1 }, origin: 'Actor.A.Item.i1' })] });
  assert.equal(comCopia.pares[0].vinculado, true);
  const poder = { ...manopla, type: 'poder' };
  assert.equal(parear({ _id: 'A', name: 'X', items: [poder], effects: [] }).semCopia.length, 0);
});

test('o `changes` de fachada do Foundry 14 não faz o efeito parecer antigo', () => {
  const novo = { name: 'Esquiva', system: { changes: [] }, flags: { tormenta20: {} } };
  Object.defineProperty(novo, 'changes', { get: () => [], enumerable: false });
  assert.equal(ehAntigo(novo), false);
  assert.equal(ehAntigo({ name: 'Esquiva', changes: [] }), true);
});

test('duas cópias do mesmo efeito: uma é o par, a outra é repetida', () => {
  const c = (id) => ({ ...ef('Rubi', 'def', '2', { origin: 'Actor.A.Item.i1' }), _id: id });
  const r = parear({ _id: 'A', name: 'X', items: [item('i1', 'Rubi da Virtude', ef('Rubi', 'def', '2'))], effects: [c('c1'), c('c2')] });
  assert.deepEqual([r.pares.length, r.repetidas.map((p) => p.copia._id)], [1, ['c2']]);
});

test('efeito de uso tirado da ficha do personagem não volta à janela dos outros itens', () => {
  const uso = (extra) => ({ flags: { tormenta20: { onuse: true, ...extra } } });
  const agite = item('i1', 'Agite', ef('Agite (1d4)', 'dano', '1d4', uso({ consumable: true })), ef('Agite (1d6)', 'dano', '1d6', uso({ consumable: true })), ef('Só no próprio', 'dano', '1', uso({ self: true })));
  const ficha = { _id: 'A', name: 'Titu', type: 'character', items: [agite], effects: [ef('Agite (1d4)', 'dano', '1d4', uso({ consumable: true }))] };
  assert.deepEqual(parear(ficha).usoSemCopia.map((l) => l.original.name), ['Agite (1d6)']);
  assert.deepEqual(parear({ ...ficha, type: 'npc' }).usoSemCopia, []);
  const preso = { _id: 'B', name: 'X', type: 'character', effects: [], items: [item('i2', 'Voz', ef('Não passa', 'dano', '1', { transfer: false, ...uso({ spell: true }) })),
    item('i3', 'Adaga', ef('Melhoria', 'dano', '1', { flags: { tormenta20: { onuse: true, attack: true }, 't20-hayd-itens': { key: 'x' } } }))] };
  assert.deepEqual(parear(preso).usoSemCopia.map((l) => l.original.name), ['Não passa']);
});

test('soNoItem: some dos outros itens, nos dois formatos, e não acha mais nada a mudar', () => {
  const v13 = { flags: { tormenta20: { onuse: true, self: true, attack: true, items: 'Espada' } } };
  assert.equal(valeEmOutros(v13), true);
  const novo = { flags: { tormenta20: { ...v13.flags.tormenta20, ...soNoItem(v13).flags.tormenta20 } } };
  assert.equal(novo.flags.tormenta20.self, true);
  assert.equal(valeEmOutros(novo), false);
  const v14 = { system: { onuse: true, abilityUse: { types: ['self', 'attack'], names: ['Espada'] } } };
  assert.equal(valeEmOutros(v14), true);
  assert.deepEqual(soNoItem(v14).system.abilityUse, { types: ['self'], names: [] });
  assert.equal(valeEmOutros(soNoItem(v14)), false);
});

test('bônus ligado com prazo: aparece na lista, com a duração que o v14 vai cobrar', () => {
  const na = (nome, extra) => ef(nome, 'def', '2', { transfer: false, ...extra });
  const dura = (ficha) => comPrazo(ficha).map(({ efeito, prazo }) => [efeito.name, prazo]);
  const effects = [
    na('Ajudante', { duration: { rounds: 1 } }),
    na('Tamanho Aumentado', { duration: { rounds: 99, seconds: 86400 }, flags: { tormenta20: { durationScene: true } } }),
    na('Caminhos', { duration: { seconds: 86400 } }),
    na('Permanente', { duration: {} }),
    na('Desligado', { duration: { rounds: 1 }, disabled: true }),
    na('Caído', { duration: { rounds: 99 }, statuses: ['caido'] }),
    { ...na('Só o ícone', { duration: { rounds: 1 } }), changes: [] }
  ];
  assert.deepEqual(dura({ type: 'character', effects }), [['Ajudante', { rodadas: 1 }], ['Tamanho Aumentado', { cena: true }], ['Caminhos', { segundos: 86400 }]]);
  // A Cura Acelerada de uma ameaça também some; se veio de um item, o efeito dele vem junto.
  const cura = ef('Cura Acelerada 5', 'dano', '5[curapv]', { duration: { rounds: 1 } });
  const [linha] = comPrazo({ type: 'npc', items: [{ _id: 'i1', name: 'Cura Acelerada', effects: [{ ...cura, _id: 'noItem' }] }], effects: [{ ...cura, _id: 'naFicha', origin: 'Actor.A.Item.i1' }] });
  assert.equal(linha.original.efeito._id, 'noItem');
  assert.equal(linha.efeito._id, 'naFicha');
});

test('condição da arma vale para o alvo, não para quem a empunha', () => {
  const condicoes = [{ id: 'sangrando', name: 'Sangrando' }, { id: 'vulneravel', name: 'Vulnerável' }];
  const arma = { _id: 'a', type: 'arma', name: 'Serrilheira', effects: [
    ef('Serrilheira (Penalidade)', 'system.pericias.dipl.bonus', '-2'), ef('Sangrando'), ef('vulnerável', null, null, { transfer: false }),
    ef('Vulnerável', 'ataque', '1', { flags: { tormenta20: { onuse: true } } })] };
  assert.deepEqual(condicoesParaOAlvo(arma, condicoes).map((e) => e.name), ['Sangrando']);
  assert.deepEqual(condicoesParaOAlvo({ ...arma, type: 'poder' }, condicoes), []);
});
