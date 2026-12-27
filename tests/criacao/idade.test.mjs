import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPLICACOES_IDADE, complicacoesExigidas, efeitosDaIdade, faixaPorIdade, multiplicadorDaRaca
} from '../../scripts/criacao/idade.mjs';

test('faixas pela idade, para humanos', () => {
  assert.deepEqual([9, 13, 18, 25, 40, 60, 80].map((a) => faixaPorIdade(a, 'Humano')),
    ['crianca', 'adolescente', 'jovem', 'adulto', 'maduro', 'velho', 'anciao']);
  assert.equal(faixaPorIdade('', 'Humano'), null);
});

test('raças longevas só esticam a partir de adulto; goblins encurtam todas', () => {
  assert.equal(faixaPorIdade(30, 'Anão'), 'jovem');
  assert.equal(faixaPorIdade(50, 'Anão'), 'adulto');
  assert.equal(faixaPorIdade(124, 'Elfo'), 'jovem');
  assert.equal(faixaPorIdade(125, 'Elfo'), 'adulto');
  assert.equal(faixaPorIdade(15, 'Elfo'), 'adolescente');
  // Goblin: adulto aos 18, maduro aos 28, velho aos 42, ancião aos 56 (HdA p. 289).
  assert.deepEqual([6, 9, 13, 18, 28, 42, 56].map((a) => faixaPorIdade(a, 'Goblin')),
    ['crianca', 'adolescente', 'jovem', 'adulto', 'maduro', 'velho', 'anciao']);
  assert.deepEqual(multiplicadorDaRaca('Meio-Elfo'), { todas: 1, adulto: 2 });
});

test('complicações exigidas', () => {
  assert.equal(complicacoesExigidas('jovem'), 0);
  assert.equal(complicacoesExigidas('adulto'), 0);
  assert.equal(complicacoesExigidas('adulto', true), 1);
  assert.equal(complicacoesExigidas('anciao'), 4);
});

test('efeitos: criança diminui de tamanho e fica Protegida dos Deuses', () => {
  const [ef] = efeitosDaIdade({ faixaId: 'crianca', tamanho: 'med' });
  const chaves = ef.changes.map((c) => `${c.key}=${c.value}`);
  assert.ok(chaves.includes('system.atributos.for.value=-2'));
  assert.ok(chaves.includes('system.tracos.tamanho=peq'));
  assert.ok(chaves.includes('system.modificadores.pericias.resistencia=5'));
});

test('jovem sem complicações não cria nada; cada complicação vira um efeito', () => {
  assert.deepEqual(efeitosDaIdade({ faixaId: 'jovem' }), []);
  const efeitos = efeitosDaIdade({ faixaId: 'velho', complicacoes: ['catarata', 'sono', 'abatido'] });
  assert.equal(efeitos.length, 4);
  assert.equal(new Set(COMPLICACOES_IDADE.map((c) => c.id)).size, COMPLICACOES_IDADE.length);
});

// Perícia que não existe no sistema derruba a ficha inteira (PV e perícias viram 0).
test('as complicações só mexem em perícias que existem no sistema', () => {
  const existem = new Set(('acro ades atle atua cava conh cura dipl enga fort furt guer inic inti intu inve '
    + 'joga ladi luta mist nobr perc pilo pont refl reli sobr vont').split(' '));
  for (const c of COMPLICACOES_IDADE) {
    for (const { key } of c.mudancas) {
      const chave = key.match(/^system\.pericias\.([^.]+)\.bonus$/)?.[1];
      if (chave) assert.ok(existem.has(chave), `${c.nome}: perícia "${chave}" não existe`);
    }
  }
});
