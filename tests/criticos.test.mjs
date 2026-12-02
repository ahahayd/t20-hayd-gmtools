import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLUNAS, PARTES, TABELA_CRITICOS, colunaDoDano, efeitoCritico, efeitoMirado, ehUmNatural, ladoDoD10,
  linhaDaSeveridade, modificadorDeSeveridade, parteDoD10
} from '../scripts/criticos.mjs';

test('a tabela tem 6 linhas em cada célula', () => {
  for (const coluna of COLUNAS) {
    for (const parte of PARTES) assert.equal(TABELA_CRITICOS[coluna][parte].length, 6, `${coluna}/${parte}`);
  }
});

test('Tabela 4-3: localização', () => {
  assert.deepEqual([1, 2, 3, 7, 8, 9, 10].map(parteDoD10), ['perna', 'perna', 'tronco', 'tronco', 'braco', 'braco', 'cabeca']);
  assert.equal(ladoDoD10(1), 'direito');
  assert.equal(ladoDoD10(9), 'esquerdo');
  assert.equal(ladoDoD10(5), '');
});

test('severidade pelo multiplicador e linhas', () => {
  assert.deepEqual([2, 3, 4, 5, 6].map(modificadorDeSeveridade), [0, 2, 3, 4, 4]);
  assert.deepEqual([1, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(linhaDaSeveridade), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
});

test('colunas por tipo de dano', () => {
  assert.equal(colunaDoDano('corte'), 'corte');
  assert.equal(colunaDoDano('fogo'), 'energia');
  assert.equal(colunaDoDano('psiquico'), 'energia');
  assert.equal(colunaDoDano('dano'), null);
});

test('efeito e cumulativos menores', () => {
  const r = efeitoCritico({ coluna: 'corte', parte: 'tronco', linha: 2 });
  assert.equal(r.principal.texto, 'Vulnerável');
  assert.deepEqual(r.anteriores.map((c) => c.texto), ['Sangrando', 'Sangrando']);
});

test('mirado: menor severidade, ou a seguinte no crítico', () => {
  assert.equal(efeitoMirado({ coluna: 'impacto', parte: 'perna', critico: false }).principal.texto, 'Caído');
  assert.equal(efeitoMirado({ coluna: 'impacto', parte: 'perna', critico: true }).principal.texto, 'Perde a próxima ação de movimento');
});

test('1 natural', () => {
  assert.equal(ehUmNatural({ faces: 20, results: [{ result: 1, active: true }] }), true);
  assert.equal(ehUmNatural({ faces: 20, results: [{ result: 2, active: true }] }), false);
});

test('efeitos acumulados: mirado com crítico de corte na perna deixa sangrando e caído', async () => {
  const { acoesAcumuladas } = await import('../scripts/criticos.mjs');
  const r = efeitoMirado({ coluna: 'corte', parte: 'perna', critico: true });
  assert.deepEqual(r.acoes.map((a) => a.status), ['sangrando', 'caido']);
  // Gravidades repetidas: fica a maior; condição sem duração vence a com duração.
  const juntas = acoesAcumuladas([TABELA_CRITICOS.corte.braco[3], TABELA_CRITICOS.corte.braco[5]]);
  assert.deepEqual(juntas.filter((a) => a.tipo === 'ferimento').map((a) => a.gravidade), ['permanente']);
  const cego = acoesAcumuladas([{ acoes: [{ tipo: 'status', status: 'cego', rodadas: '1d4' }] }, { acoes: [{ tipo: 'status', status: 'cego' }] }]);
  assert.equal(cego.length, 1);
  assert.equal(cego[0].rodadas, undefined);
});

test('toda condição da tabela existe no sistema (ids corretos)', () => {
  const doSistema = new Set(['abalado', 'alquebrado', 'atordoado', 'caido', 'cego', 'confuso', 'debilitado', 'desprevenido', 'emchamas',
    'enjoado', 'enredado', 'fraco', 'frustrado', 'indefeso', 'lento', 'morto', 'ofuscado', 'pasmo', 'sangrando', 'sobrecarregado', 'surdo', 'vulneravel']);
  for (const coluna of COLUNAS) {
    for (const parte of PARTES) {
      for (const celula of TABELA_CRITICOS[coluna][parte]) {
        for (const acao of celula.acoes.flatMap((a) => (a.tipo === 'sorteio' ? [a.par, a.impar] : [a]))) {
          if (acao.tipo === 'status') assert.ok(doSistema.has(acao.status), `${coluna}/${parte}: ${acao.status}`);
        }
      }
    }
  }
});
