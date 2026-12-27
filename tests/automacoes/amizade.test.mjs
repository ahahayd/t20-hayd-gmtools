import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizarEstado, semOlhares, seVeem, ehTeatroDaMente, deveLigar, habilidadesComCusto
} from '../../scripts/automacoes/amizade/regras.mjs';
import { AUTOMACOES } from '../../scripts/automacoes/catalogo.mjs';
import { automacaoSugeridaForte } from '../../scripts/automacoes/sugestao.mjs';

const perto = { meus: 1, dele: 1, algumParAlcanca: () => true };
const longe = { ...perto, algumParAlcanca: () => false };

test('sem amigo não há luto, e registro vazio vira estado limpo', () => {
  assert.deepEqual(normalizarEstado(undefined), { amigo: null, luto: false });
  assert.deepEqual(normalizarEstado({ luto: true }), { amigo: null, luto: false });
  assert.deepEqual(normalizarEstado({ amigo: 'a1', luto: true }), { amigo: 'a1', luto: true });
});

test('com os dois tokens na cena, vale o alcance e a visão', () => {
  assert.equal(seVeem(perto), true);
  assert.equal(seVeem(longe), false);
});

test('teatro da mente ou token faltando contam como se vendo', () => {
  assert.equal(seVeem({ ...longe, teatro: true }), true);
  assert.equal(seVeem({ ...longe, meus: 0 }), true);
  assert.equal(seVeem({ ...longe, dele: 0 }), true);
});

test('luto ou condição que impede trocar olhares apaga o bônus em qualquer cena', () => {
  assert.equal(seVeem({ ...perto, luto: true }), false);
  for (const id of ['morto', 'inconsciente', 'cego', 'invisivel']) {
    assert.equal(seVeem({ ...perto, condicoes: [new Set(), new Set([id])] }), false, id);
    assert.equal(seVeem({ teatro: true, condicoes: [new Set([id])] }), false, id);
  }
  assert.equal(semOlhares(new Set(['caido']), undefined), false);
});

test('teatro da mente é cena sem grade e sem visão de token', () => {
  assert.equal(ehTeatroDaMente({ semGrade: true, visaoDeToken: false }), true);
  assert.equal(ehTeatroDaMente({ semGrade: true, visaoDeToken: true }), false);
  assert.equal(ehTeatroDaMente({ semGrade: false, visaoDeToken: false }), false);
});

test('a escolha do jogador vale até a situação mudar', () => {
  assert.equal(deveLigar({ situacao: true, auto: undefined, ligadoAgora: undefined }), true, 'efeito novo');
  assert.equal(deveLigar({ situacao: true, auto: true, ligadoAgora: false }), false, 'desligado à mão');
  assert.equal(deveLigar({ situacao: false, auto: false, ligadoAgora: true }), true, 'ligado à mão');
  assert.equal(deveLigar({ situacao: false, auto: true, ligadoAgora: true }), false, 'saiu de perto');
  assert.equal(deveLigar({ situacao: true, auto: false, ligadoAgora: false }), true, 'voltou');
});

test('o desconto só lista o que gasta PM', () => {
  assert.deepEqual(habilidadesComCusto([
    { nome: 'Curar Ferimentos', tipo: 'magia', custo: 1 },
    { nome: 'Engenhoca', tipo: 'magia', custo: 0 },
    { nome: 'Inspiração', tipo: 'poder', custo: 2 },
    { nome: 'Aprimorado', tipo: 'poder', custo: 0, custosDeUso: [null, 2] },
    { nome: 'Poder da Amizade', tipo: 'poder', custo: 0, custosDeUso: [-1] },
    { nome: 'Espada', tipo: 'arma', custo: 1 },
    { nome: 'Inspiração', tipo: 'poder', custo: 2 }
  ]), ['Aprimorado', 'Curar Ferimentos', 'Engenhoca', 'Inspiração']);
});

test('catálogo: nome do compêndio sugere a automação, com as chaves de perícia e ataque', () => {
  const lista = Object.entries(AUTOMACOES).map(([id, def]) => ({ id, ...def }));
  const def = automacaoSugeridaForte('Poder da Amizade', lista);
  assert.equal(def?.id, 'poder-da-amizade');
  assert.deepEqual(def.amizade.changes(2).map((c) => [c.key, c.value]), [['roll', '2'], ['ataque', '2']]);
  // Em poder e magia a chave "roll" acertaria também as rolagens de dano
  assert.ok(!def.amizade.alvos.power && !def.amizade.alvos.spell);
});
