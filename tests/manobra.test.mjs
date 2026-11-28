import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ID_EFEITO_TAMANHO, dadosDoEfeitoDeTamanho, ehEfeitoDeManobra, modificadorDeManobra, unicosPorId
} from '../scripts/manobra.mjs';

test('cada tamanho tem o modificador de manobra da tabela', () => {
  assert.equal(modificadorDeManobra('min'), -5);
  assert.equal(modificadorDeManobra('peq'), -2);
  assert.equal(modificadorDeManobra('gra'), 2);
  assert.equal(modificadorDeManobra('eno'), 5);
  assert.equal(modificadorDeManobra('col'), 10);
});

test('Médio tem linha, mas não muda o ataque', () => {
  assert.deepEqual(dadosDoEfeitoDeTamanho({ tamanho: 'med', nome: 'x', origem: 'y' }).changes, []);
});

test('o efeito de tamanho soma no ataque e já vem aplicado', () => {
  const dados = dadosDoEfeitoDeTamanho({ tamanho: 'peq', nome: 'Tamanho: Pequeno', origem: 'Actor.a' });
  assert.equal(dados._id, ID_EFEITO_TAMANHO);
  assert.equal(dados._id.length, 16);
  assert.equal(dados.disabled, false);
  assert.deepEqual(dados.changes, [{ key: 'ataque', mode: 2, value: '-2', priority: 20 }]);
});

test('só o efeito marcado conta como de manobra', () => {
  assert.equal(ehEfeitoDeManobra({ flags: { 't20-hayd-gmtools': { manobra: true } } }), true);
  assert.equal(ehEfeitoDeManobra({ flags: { 't20-hayd-gmtools': { manobra: false } } }), false);
  assert.equal(ehEfeitoDeManobra({ flags: {} }), false);
});

test('ids repetidos saem da lista e a ordem é mantida', () => {
  const a = { id: 'a' };
  const b = { id: 'b' };
  assert.deepEqual(unicosPorId([a, b, { id: 'a' }]).map((e) => e.id), ['a', 'b']);
});

import {
  danoNoObjeto, empurraoDaManobra, estatisticasDeObjeto, quadradosEmpurrados, resultadoOposto, tipoDoCampo
} from '../scripts/manobra.mjs';

test('campo da janela: só tipos conhecidos viram tipo', () => {
  assert.equal(tipoDoCampo('quebrar'), 'quebrar');
  assert.equal(tipoDoCampo('1'), null);
  assert.equal(tipoDoCampo(''), null);
  assert.equal(tipoDoCampo(undefined), null);
});

test('teste oposto: empate vai para o maior bônus, depois repete', () => {
  assert.deepEqual(resultadoOposto({ atacante: 20, defensor: 14 }), { vencedor: 'atacante', diferenca: 6 });
  assert.equal(resultadoOposto({ atacante: 10, defensor: 14 }).vencedor, 'defensor');
  assert.equal(resultadoOposto({ atacante: 15, defensor: 15, bonusAtacante: 8, bonusDefensor: 5 }).vencedor, 'atacante');
  assert.equal(resultadoOposto({ atacante: 15, defensor: 15, bonusAtacante: 5, bonusDefensor: 8 }).vencedor, 'defensor');
  assert.equal(resultadoOposto({ atacante: 15, defensor: 15, bonusAtacante: 5, bonusDefensor: 5 }).vencedor, 'repetir');
});

test('empurrar: 1 quadrado e mais 1 a cada 5 de diferença', () => {
  assert.equal(quadradosEmpurrados(0), 1);
  assert.equal(quadradosEmpurrados(4), 1);
  assert.equal(quadradosEmpurrados(5), 2);
  assert.equal(quadradosEmpurrados(12), 3);
  assert.equal(quadradosEmpurrados(-1), 0);
});

test('derrubar e desarmar empurram 1 quadrado ao vencer por 5', () => {
  assert.equal(empurraoDaManobra('derrubar', 4), 0);
  assert.equal(empurraoDaManobra('derrubar', 5), 1);
  assert.equal(empurraoDaManobra('desarmar', 9), 1);
  assert.equal(empurraoDaManobra('agarrar', 9), 0);
  assert.equal(empurraoDaManobra('empurrar', 10), 3);
});

test('Tabela 5-4: armas, armaduras e escudos', () => {
  assert.deepEqual(estatisticasDeObjeto({ tipoItem: 'arma', empunhadura: 'leve', nome: 'Adaga' }), { pv: 2, rd: 10 });
  assert.deepEqual(estatisticasDeObjeto({ tipoItem: 'arma', empunhadura: 'uma', nome: 'Clava' }), { pv: 5, rd: 5 });
  assert.deepEqual(estatisticasDeObjeto({ tipoItem: 'arma', empunhadura: 'duas', nome: 'Montante' }), { pv: 10, rd: 10 });
  assert.deepEqual(estatisticasDeObjeto({ tipoItem: 'equipamento', tipoEquip: 'leve' }), { pv: 20, rd: 5 });
  assert.deepEqual(estatisticasDeObjeto({ tipoItem: 'equipamento', tipoEquip: 'pesada' }), { pv: 40, rd: 10 });
  assert.deepEqual(estatisticasDeObjeto({ tipoItem: 'equipamento', tipoEquip: 'escudo', nome: 'Escudo Pesado' }), { pv: 20, rd: 10 });
  assert.deepEqual(estatisticasDeObjeto({ tipoItem: 'equipamento', tipoEquip: 'escudo', nome: 'Escudo Leve', bonusDefesa: 1 }), { pv: 10, rd: 5 });
  assert.equal(estatisticasDeObjeto({ tipoItem: 'equipamento', tipoEquip: 'acessorio' }), null);
});

test('dano no objeto respeita RD e não passa de zero', () => {
  assert.deepEqual(danoNoObjeto({ pv: 5, rd: 10, dano: 14 }), { sofrido: 4, restante: 1 });
  assert.deepEqual(danoNoObjeto({ pv: 5, rd: 10, dano: 8 }), { sofrido: 0, restante: 5 });
  assert.deepEqual(danoNoObjeto({ pv: 2, rd: 0, dano: 9 }), { sofrido: 9, restante: 0 });
});
