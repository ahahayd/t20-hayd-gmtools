import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliarMelhoria, PRE_REQUISITOS } from '../../scripts/tesouros/regras-melhorias.mjs';
import { MELHORIAS_ARMAS, MELHORIAS_ARMADURAS_ESCUDOS, MELHORIAS_ESOTERICOS } from '../../scripts/tesouros/dados-superiores.mjs';

test('melhoria repetida é rolada de novo', () => {
  assert.equal(avaliarMelhoria(['cruel'], 'cruel', 2).rolarDeNovo, true);
  assert.equal(avaliarMelhoria(['material-especial'], 'material-especial', 2).rolarDeNovo, true);
});

test('com uma melhoria só, Pungente não cabe (conta como duas)', () => {
  const r = avaliarMelhoria([], 'pungente', 1);
  assert.equal(r.rolarDeNovo, true);
  assert.equal(r.motivo, 'sem-espaco');
});

test('três melhorias: injeção alquímica e Atroz (com Cruel) lotam o item; Pungente rola de novo', () => {
  // Atroz sem Cruel no item entra junto com Cruel e custa 2
  const atroz = avaliarMelhoria(['injecao-alquimica'], 'atroz', 2);
  assert.deepEqual(atroz, { rolarDeNovo: false, custo: 2, preRequisito: ['cruel'] });
  // Restam 0 — nem Pungente nem qualquer outra cabe
  assert.equal(avaliarMelhoria(['injecao-alquimica', 'cruel', 'atroz'], 'pungente', 0).rolarDeNovo, true);
});

test('três melhorias: injeção e outra simples deixam 1 vaga — Pungente sem Certeira rola de novo', () => {
  assert.equal(avaliarMelhoria(['injecao-alquimica', 'macica'], 'pungente', 1).rolarDeNovo, true);
});

test('com o pré-requisito já rolado, a melhoria custa só mais uma', () => {
  assert.deepEqual(avaliarMelhoria(['certeira'], 'pungente', 1),
    { rolarDeNovo: false, custo: 1, preRequisito: null });
});

test('pré-requisito rolado depois da melhoria que o inclui é repetição', () => {
  const r = avaliarMelhoria(['certeira', 'pungente'], 'certeira', 1);
  assert.equal(r.rolarDeNovo, true);
  assert.equal(avaliarMelhoria(['banhada-a-ouro', 'deslumbrante'], 'cravejada-de-gemas', 1).rolarDeNovo, true);
});

test('Deslumbrante aceita banhada a ouro OU cravejada de gemas', () => {
  assert.deepEqual(avaliarMelhoria(['cravejada-de-gemas'], 'deslumbrante', 1),
    { rolarDeNovo: false, custo: 1, preRequisito: null });
  assert.deepEqual(avaliarMelhoria([], 'deslumbrante', 2).preRequisito,
    ['banhada-a-ouro', 'cravejada-de-gemas']);
});

test('toda melhoria que conta como duas tem pré-requisito, e todo pré-requisito existe na tabela', () => {
  const tabelas = [MELHORIAS_ARMAS, MELHORIAS_ARMADURAS_ESCUDOS, MELHORIAS_ESOTERICOS];
  for (const tabela of tabelas) {
    const chaves = new Set(tabela.entradas.map((e) => e.chave));
    for (const e of tabela.entradas.filter((x) => x.conta2)) {
      assert.ok(PRE_REQUISITOS[e.chave], `${e.nome} conta como duas mas não tem pré-requisito`);
      for (const r of PRE_REQUISITOS[e.chave]) {
        assert.ok(chaves.has(r), `pré-requisito ${r} de ${e.nome} não está na tabela`);
      }
    }
  }
});

test('toda melhoria da tabela com pré-requisito está marcada como "conta como duas"', () => {
  for (const tabela of [MELHORIAS_ARMAS, MELHORIAS_ARMADURAS_ESCUDOS, MELHORIAS_ESOTERICOS]) {
    for (const e of tabela.entradas.filter((x) => PRE_REQUISITOS[x.chave])) {
      assert.ok(e.conta2, `${e.nome} tem pré-requisito mas não conta como duas`);
    }
  }
});

test('suplementos: Farpada pede Cruel, Balístico pede Reforçada (e é só de escudo)', () => {
  assert.deepEqual(avaliarMelhoria([], 'farpada', 2).preRequisito, ['cruel']);
  assert.equal(avaliarMelhoria([], 'farpada', 1).rolarDeNovo, true);
  // Cruel serve para Atroz e Farpada ao mesmo tempo
  assert.deepEqual(avaliarMelhoria(['cruel', 'atroz'], 'farpada', 1),
    { rolarDeNovo: false, custo: 1, preRequisito: null });
  assert.deepEqual(avaliarMelhoria([], 'balistico', 2).preRequisito, ['reforcada']);
  const balistico = MELHORIAS_ARMADURAS_ESCUDOS.entradas.find((e) => e.chave === 'balistico');
  assert.equal(balistico.apenasEscudo, true);
});

test('todo pré-requisito e exclusão de encanto existe na tabela da categoria', async () => {
  const { TABELA_MAGICO_POR_CATEGORIA } = await import('../../scripts/tesouros/dados-magicos.mjs');
  const { PRE_REQUISITOS_ENCANTOS, EXCLUSOES_ENCANTOS, PEDEM_OUTRO_ENCANTO } = await import('../../scripts/tesouros/regras-melhorias.mjs');
  const todas = new Set(Object.values(TABELA_MAGICO_POR_CATEGORIA).flatMap((t) => t.entradas.map((e) => e.chave)));
  for (const [encanto, reqs] of Object.entries(PRE_REQUISITOS_ENCANTOS)) {
    const tabela = Object.values(TABELA_MAGICO_POR_CATEGORIA).find((t) => t.entradas.some((e) => e.chave === encanto));
    assert.ok(tabela, `${encanto} não está em nenhuma tabela de encantos`);
    for (const r of reqs) assert.ok(tabela.entradas.some((e) => e.chave === r), `${r} (de ${encanto}) não está na mesma tabela`);
  }
  for (const k of [...EXCLUSOES_ENCANTOS.flat(), ...PEDEM_OUTRO_ENCANTO]) assert.ok(todas.has(k), `${k} não está nas tabelas`);
  for (const k of ['macica', 'precisa', 'reforcada', 'delicada']) {
    assert.ok([MELHORIAS_ARMAS, MELHORIAS_ARMADURAS_ESCUDOS].some((t) => t.entradas.some((e) => e.chave === k)), `${k} sumiu da tabela`);
  }
});
