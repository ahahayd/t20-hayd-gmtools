import test from 'node:test';
import assert from 'node:assert/strict';
import { aumentoDaCd, chaveDoTeste, danosDoTexto, efeitosDeRodada, lerPerigo, lerTeste, metasDoTexto, notaInicial, rodadasDoEfeito, sucessosDoTeste, sucessosExigidos } from '../scripts/perigos.mjs';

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

// Formatos dos livros (textos inventados, mesma estrutura).
const ENCHENTE = `Galeria Inundada
ND 5
A água sobe rápido pelos corredores.
Objetivo Sair da galeria. Para isso, o grupo precisa acumular 5 avanços antes de acumular três falhas.
Efeito A água dura 1d4+3 rodadas até encher tudo. No início de cada rodada, cada personagem deve fazer um teste de Fortitude (CD 20). Se falhar, sofre 2d6 pontos de dano de frio.
No fim de cada rodada, role 1d6 e consulte a lista.
1-3) Nada acontece.
4-6) Desabamento. O teto cede: cada personagem sofre 4d6 pontos de dano de impacto (Ref CD 20 reduz à metade).
Nadar (Atletismo CD 20) O personagem avança. A cada rodada a CD aumenta em +2.
Segurar a Porta (Defesa 18) O personagem aguenta a pressão da água.
Procurar Saída (Percepção CD 15) Cada personagem deve fazer um teste de Reflexos (CD 25) se o chão ceder.`;

test('metas de sucessos e falhas', () => {
  assert.deepEqual(metasDoTexto('precisa acumular 5 avanços antes de acumular três falhas'), { sucessos: 5, falhas: 3 });
  assert.deepEqual(metasDoTexto('acumula 7 perdões'), { sucessos: 7, falhas: null });
  assert.deepEqual(metasDoTexto('sem meta nenhuma'), { sucessos: null, falhas: null });
});

test('rodadas com dado e CD crescente', () => {
  assert.equal(rodadasDoEfeito('A briga dura 1d6+2 rodadas.'), '1d6+2');
  assert.equal(rodadasDoEfeito('O grupo tem cinco rodadas'), 5);
  assert.equal(aumentoDaCd('A cada rodada a CD aumenta em +2.'), 2);
  assert.equal(aumentoDaCd('A CD aumenta em +5 a cada rodada.'), 5);
  assert.equal(aumentoDaCd('nada disso'), null);
});

test('efeitos de início e fim de rodada, sem itens de tabela', () => {
  const efeitos = efeitosDeRodada('No início de cada rodada, cada um faz Fortitude (CD 20). Se falhar, sofre 2d6 pontos de dano de frio.\nNo fim de cada rodada, role 1d6 e consulte a lista.\n4-6) No fim da rodada sofre 9d6.');
  assert.equal(efeitos.length, 2);
  assert.deepEqual([efeitos[0].momento, efeitos[0].formula, efeitos[0].tipo], ['inicio', '2d6', 'frio']);
  assert.deepEqual([efeitos[1].momento, efeitos[1].formula], ['fim', '1d6']);
});

test('danos com tipo, perda de vida e título de tabela', () => {
  const danos = danosDoTexto('4-6) Desabamento. Sofre 4d6 pontos de dano de impacto (Ref CD 20 reduz à metade).\nPerde 1d6 pontos de vida.\nSofre 6d6 pontos de dano (tipo definido pelo mestre).', 'Efeito');
  assert.deepEqual(danos, [
    { nome: 'Desabamento', formula: '4d6', tipo: 'impacto' },
    { nome: 'Efeito', formula: '1d6', tipo: 'perda' },
    { nome: 'Efeito', formula: '6d6', tipo: '' }
  ]);
});

test('teste inicial vai para as notas', () => {
  assert.match(notaInicial('Faça um teste de Sobrevivência (CD 20) para perceber a tempestade chegando. Depois, role.'), /Sobrevivência \(CD 20\) para perceber/);
  assert.equal(notaInicial('Nada a perceber.'), '');
});

test('perigo completo: metas, rodadas, efeitos, Defesa e frases que não são ações', () => {
  const p = lerPerigo(ENCHENTE);
  assert.equal(p.nome, 'Galeria Inundada');
  assert.equal(p.rodadas, '1d4+3');
  assert.equal(p.metaSucessos, 5);
  assert.equal(p.maxFalhas, 3);
  assert.deepEqual(p.acoes.map((a) => a.nome), ['Nadar', 'Segurar a Porta', 'Procurar Saída']);
  assert.equal(p.acoes[0].aumentoCd, 2);
  assert.equal(p.acoes[1].cd, 18);
  assert.ok(p.efeitosRodada.some((e) => e.momento === 'inicio' && e.formula === '2d6' && e.tipo === 'frio'));
  assert.ok(p.danos.some((d) => d.nome === 'Desabamento' && d.tipo === 'impacto'));
});
