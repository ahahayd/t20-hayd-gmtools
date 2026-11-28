import test from 'node:test';
import assert from 'node:assert/strict';
import { chaveDoTeste, lerPerigo, lerTeste, rodadasDoEfeito, sucessosDoTeste, sucessosExigidos } from '../scripts/perigos.mjs';

// Perigo inventado, no formato dos livros.
const PONTE = `Ponte Desabando
ND 3
Uma ponte de cordas começa a se romper sob os heróis.
Objetivo Atravessar a ponte antes que ela caia.
Efeito O grupo tem quatro rodadas para chegar ao outro lado. No fim da quarta
rodada, a ponte cai (veja a página 222).
Correr (Atletismo CD 15) O personagem avança pela ponte. Um sucesso por 10 ou mais conta como dois sucessos.
Amarrar Cordas (Sobrevivência ou Ofício, CD 20) Isso exige três sucessos e
segura a ponte por mais uma rodada.
Esperar (nenhum teste) O personagem fica parado.`;

test('lê nome, ND, objetivo, efeito e rodadas', () => {
  const p = lerPerigo(PONTE);
  assert.equal(p.nome, 'Ponte Desabando');
  assert.equal(p.nd, '3');
  assert.match(p.objetivo, /^Atravessar a ponte/);
  assert.match(p.efeito, /quatro rodadas/);
  assert.equal(p.rodadas, 4);
});

test('lê as ações com teste, CD e sucessos', () => {
  const { acoes } = lerPerigo(PONTE);
  assert.deepEqual(acoes.map((a) => a.nome), ['Correr', 'Amarrar Cordas', 'Esperar']);
  assert.deepEqual(acoes[0].pericias, ['Atletismo']);
  assert.equal(acoes[0].cd, 15);
  assert.equal(acoes[0].contaDobro, true);
  assert.deepEqual(acoes[1].pericias, ['Sobrevivência', 'Ofício']);
  assert.equal(acoes[1].sucessosExigidos, 3);
  assert.equal(acoes[2].semTeste, true);
});

test('o "(veja a página)" do efeito não vira ação', () => {
  assert.ok(lerPerigo(PONTE).acoes.every((a) => !/veja/.test(a.nome)));
});

test('nome e ND na mesma linha', () => {
  const p = lerPerigo('Ponte ND 6\nObjetivo Sair.\nEfeito Tudo cai.\nPular (Acrobacia CD 25) Pula.');
  assert.equal(p.nome, 'Ponte');
  assert.equal(p.nd, '6');
  assert.equal(p.acoes[0].cd, 25);
});

test('testes variados', () => {
  assert.deepEqual(lerTeste('Sobrevivência ou Outras, CD varia'), { pericias: ['Sobrevivência'], cd: null, semTeste: false });
  assert.deepEqual(lerTeste('varia'), { pericias: [], cd: null, semTeste: false });
  assert.equal(sucessosExigidos('Derrubar a porta exige acumular três sucessos em Força.'), 3);
  assert.equal(rodadasDoEfeito('Os personagens têm três rodadas para agir.'), 3);
});

test('perícia e atributo pelo nome', () => {
  const tabelas = { pericias: { atle: { label: 'Atletismo' }, ofic: { label: 'Ofício' } }, atributos: { for: 'Força' } };
  assert.deepEqual(chaveDoTeste('Atletismo', tabelas), { tipo: 'pericia', chave: 'atle' });
  assert.deepEqual(chaveDoTeste('Forca', tabelas), { tipo: 'atributo', chave: 'for' });
  assert.deepEqual(chaveDoTeste('Ofício (armeiro)', tabelas), { tipo: 'pericia', chave: 'ofic' });
  assert.equal(chaveDoTeste('Voar', tabelas), null);
});

test('sucessos do teste', () => {
  assert.equal(sucessosDoTeste({ total: 14, cd: 15 }), 0);
  assert.equal(sucessosDoTeste({ total: 15, cd: 15 }), 1);
  assert.equal(sucessosDoTeste({ total: 25, cd: 15, contaDobro: true }), 2);
  assert.equal(sucessosDoTeste({ total: 16, cd: 15, contaDobro: true, natural20: true }), 2);
  assert.equal(sucessosDoTeste({ total: 30, cd: null }), null);
});
