import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

globalThis.game ??= { release: { generation: 13 } };
const { AUTOMACOES } = await import('../../scripts/automacoes/catalogo.mjs');
const { contarParaLigar, fraseDa, situacaoDe, varrerAtor, LIGADA, DESLIGADA, ESCOLHER } =
  await import('../../scripts/automacoes/varredura.mjs');

let serie = 0;
const item = (name, flags = {}, type = 'poder') => ({
  id: `i${serie += 1}`, name, type, getFlag: (_escopo, chave) => flags[chave]
});
const ator = (...items) => ({ items });

test('cada item sai com o estado certo, e o que não tem automação fica de fora', () => {
  assert.equal(situacaoDe(item('Combate Defensivo')).estado, DESLIGADA);
  assert.equal(situacaoDe(item('Combate Defensivo', { automacao: 'combate-defensivo' })).estado, LIGADA);
  assert.equal(situacaoDe(item('Esquiva')), null);
  assert.equal(situacaoDe(item('Seta Infalível', {}, 'magia')).id, 'seta-infalivel');
  // Nome parecido não basta, e o tipo do item conta
  assert.equal(situacaoDe(item('Golpe')), null);
  assert.equal(situacaoDe(item('Combate Defensivo', {}, 'magia')), null);
});

test('Golpe Pessoal ligado sem golpe montado falta escolher', () => {
  assert.equal(situacaoDe(item('Golpe Pessoal', { automacao: 'golpe-pessoal' })).estado, ESCOLHER);
  assert.equal(situacaoDe(item('Golpe Pessoal', { automacao: 'golpe-pessoal', golpe: { nome: 'X' } })).estado, LIGADA);
});

test('poder repetido na ficha não entra no Ligar todas', () => {
  const v = varrerAtor(ator(item('Sanguinário'), item('Sanguinário'), item('Espreitar')));
  assert.deepEqual(v.paraLigar.map((i) => i.name), ['Espreitar', 'Sanguinário']);
  assert.equal(v.linhas.filter((l) => l.repetido).length, 1);

  // Com um dos dois já ligado, a cópia desligada é a repetida, em qualquer ordem
  const ligado = varrerAtor(ator(item('Sanguinário'), item('Sanguinário', { automacao: 'sanguinario' })));
  assert.equal(ligado.paraLigar.length, 0);
  assert.equal(ligado.linhas.find((l) => l.repetido).estado, DESLIGADA);
});

test('poderes diferentes da mesma automação e dois Golpes Pessoais não são repetição', () => {
  const v = varrerAtor(ator(item('Inimigo de Orcs'), item('Inimigo de Monstros'), item('Golpe Pessoal'), item('Golpe Pessoal')));
  assert.equal(v.paraLigar.length, 4);
});

test('a contagem soma o grupo e chega a zero depois de ligar', () => {
  const grupo = [ator(item('Espreitar'), item('Ponto Fraco')), ator(item('Sanguinário', { automacao: 'sanguinario' })), ator()];
  assert.equal(contarParaLigar(grupo), 2);
  assert.equal(contarParaLigar([grupo[1], grupo[2]]), 0);
});

test('toda automação tem uma frase curta e sem marcação', () => {
  for (const [id, def] of Object.entries(AUTOMACOES)) {
    const frase = fraseDa(def);
    assert.ok(frase.length > 10 && frase.length <= 230, `${id}: ${frase.length} letras`);
    assert.doesNotMatch(frase, /[<>]/, id);
  }
});

test('ligar em lote pula o que já está ligado e pergunta dos efeitos uma vez só', async () => {
  const motor = await readFile(new URL('../../scripts/automacoes/motor.mjs', import.meta.url), 'utf8');
  const fn = motor.slice(motor.indexOf('export async function ligarSugeridas('), motor.indexOf('async function sugerirApagarEfeitosOriginais('));
  assert.match(fn, /const def = sugestaoPendente\(item\);\s*if \(!def\) continue;/);
  assert.equal(fn.match(/oferecerApagarOriginais\(/g).length, 1);
});

test('efeito criado em dobro por dois clientes: só o Mestre ativo apaga, e só o segundo', async () => {
  const { apagarRepetido } = await import('../../scripts/automacoes/efeitos.mjs');
  const apagados = [];
  const ficha = { effects: [] };
  const efeito = (nome, chave) => {
    const ef = {
      nome, parent: ficha, getFlag: () => chave, delete: async () => { apagados.push(nome); }
    };
    ficha.effects.push(ef);
    return ef;
  };
  const primeiro = efeito('primeiro', 'i1');
  const segundo = efeito('segundo', 'i1');
  const extra = efeito('extra', 'i1:extra');
  const usos = [efeito('uso', 'i1:aoUsar'), efeito('uso 2', 'i1:aoUsar')];
  const alheios = [efeito('sem chave'), efeito('sem chave 2')];

  const mestre = { isGM: true };
  const antes = { user: game.user, users: game.users };
  try {
    Object.assign(game, { user: { isGM: true }, users: { activeGM: mestre } });
    await apagarRepetido(segundo);
    assert.deepEqual(apagados, []);

    game.user = mestre;
    for (const ef of [primeiro, segundo, extra, ...usos, ...alheios]) await apagarRepetido(ef);
    assert.deepEqual(apagados, ['segundo']);
  } finally {
    Object.assign(game, antes);
  }
});
