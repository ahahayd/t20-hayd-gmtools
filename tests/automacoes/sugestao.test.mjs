import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarNome, semelhanca, sugerirAutomacoes, automacaoSugeridaForte } from '../../scripts/automacoes/sugestao.mjs';
import { AUTOMACOES } from '../../scripts/automacoes/catalogo.mjs';

const catalogo = Object.entries(AUTOMACOES).map(([id, def]) => ({ id, ...def }));
const paraPoder = catalogo.filter((a) => a.tipos.includes('poder'));
const nomes = (lista) => lista.map((a) => a.nome);

test('normaliza acento, caixa e pontuação', () => {
  assert.equal(normalizarNome('Sequência de Golpes'), 'sequencia de golpes');
  assert.equal(normalizarNome('Combinação: Um-Dois'), 'combinacao um dois');
  assert.equal(normalizarNome('  Sanguinário!  '), 'sanguinario');
  assert.equal(normalizarNome(null), '');
});

test('nome idêntico tem semelhança máxima', () => {
  assert.equal(semelhanca('Sanguinário', 'Sanguinário'), 1);
  assert.equal(semelhanca('sangue dos inimigos', 'Sangue dos Inimigos'), 1);
});

test('o prefixo "Combinação:" do catálogo não atrapalha', () => {
  // O poder na ficha se chama só "Um-Dois"
  assert.equal(semelhanca('Um-Dois', 'Combinação: Um-Dois'), 1);
  assert.equal(semelhanca('Chute no Joelho', 'Combinação: Chute no Joelho'), 1);
});

test('nomes sem relação não pontuam', () => {
  assert.equal(semelhanca('Bola de Fogo', 'Sanguinário'), 0);
  assert.equal(semelhanca('', 'Sanguinário'), 0);
});

test('sugere a automação certa para o nome do poder na ficha', () => {
  assert.deepEqual(nomes(sugerirAutomacoes('Sangue dos Inimigos', paraPoder)),
    ['Sangue dos Inimigos']);
  assert.deepEqual(nomes(sugerirAutomacoes('Estudar o Adversário', paraPoder)),
    ['Estudar o Adversário']);
  assert.deepEqual(nomes(sugerirAutomacoes('Um-Dois', paraPoder)),
    ['Combinação: Um-Dois']);
});

test('uma palavra comum a vários poderes não empurra o palpite errado', () => {
  // "Chute" sozinho é ambíguo entre Chute Circular e Chute no Joelho:
  // melhor não sugerir nada do que sugerir o errado em primeiro lugar.
  assert.deepEqual(sugerirAutomacoes('Chute', paraPoder), []);
  // Já o nome completo resolve a ambiguidade
  assert.deepEqual(nomes(sugerirAutomacoes('Chute Circular', paraPoder)),
    ['Combinação: Chute Circular']);
});

test('poder sem automação equivalente não sugere nada', () => {
  assert.deepEqual(sugerirAutomacoes('Ataque Poderoso', paraPoder), []);
  assert.deepEqual(sugerirAutomacoes('Foco em Arma', paraPoder), []);
});

test('a lista de origem é respeitada (magia não vira sugestão de poder)', () => {
  const magias = catalogo.filter((a) => a.tipos.includes('magia'));
  assert.deepEqual(nomes(sugerirAutomacoes('Seta Infalível de Talude', magias)),
    ['Seta Infalível de Talude']);
  // A mesma magia não aparece quando só poderes estão disponíveis
  assert.deepEqual(sugerirAutomacoes('Seta Infalível de Talude', paraPoder), []);
});

test('todas as automações têm categoria conhecida', () => {
  const validas = new Set(['barbaro', 'bardo', 'cacador', 'guerreiro', 'inventor', 'lutador', 'paladino', 'arcanista', 'combate', 'concedidos', 'magia', 'consumivel', 'outras']);
  for (const a of catalogo) {
    assert.ok(validas.has(a.categoria), `${a.nome} está sem categoria válida: ${a.categoria}`);
  }
  // Golpe Pessoal é poder de Guerreiro, não um poder de combate geral
  assert.equal(AUTOMACOES['golpe-pessoal'].categoria, 'guerreiro');
});

test('a fonte nomeia só o livro, sem capítulo', () => {
  const LIVROS = new Set([
    'Livro Básico',
    'Heróis de Arton',
    'Livro Básico e Heróis de Arton',
    'Guia de Deuses Menores'
  ]);

  for (const a of catalogo) {
    // Construtores (Modelo de Aura) não são poder de livro nenhum
    if (a.auraModelo || a.danoContinuoModelo) continue;
    assert.ok(a.fonte, `${a.nome} está sem fonte`);
    // A categoria já diz a classe; o capítulo deixava a linha longa à toa.
    assert.ok(LIVROS.has(a.fonte),
      `${a.nome}: a fonte deve ser só o livro, veio "${a.fonte}"`);
  }

  assert.equal(AUTOMACOES['estudar-o-adversario'].fonte, 'Heróis de Arton');
  assert.equal(AUTOMACOES['combinacao-um-dois'].fonte, 'Heróis de Arton');
});

test('o seletor é lista com busca, agrupada por classe', async () => {
  const { readFile } = await import('node:fs/promises');
  const motor = await readFile(
    new URL('../../scripts/automacoes/motor.mjs', import.meta.url), 'utf8');

  const dialogo = motor.slice(
    motor.indexOf('async function abrirDialogoAutomacao'),
    motor.indexOf('if (typeof escolha !== \'string\')')
  );

  // <select> não filtra: esconder <option> só funciona em alguns navegadores
  assert.doesNotMatch(dialogo, /<select name="automacao">/);
  assert.match(dialogo, /input type="radio" name="automacao"/);

  // Busca normalizada (sem acento, sem caixa), incluindo o nome da classe
  assert.match(dialogo, /data-busca="\$\{normalizarNome\(/);
  assert.match(dialogo, /item\.dataset\.busca\.includes\(termo\)/);

  // Agrupa pelas MESMAS categorias do diário, sem uma segunda lista de nomes
  assert.match(dialogo, /CATEGORIAS\.map\(\(c\) => grupo\(/);

  // Sem automação salva, a sugestão já vem marcada
  assert.match(dialogo, /const marcado = atual \?\? sugeridas\[0\]\?\.id \?\? ''/);

  // Categoria fora de CATEGORIAS não pode sumir da lista
  assert.match(dialogo, /!categorizadas\.has\(a\.categoria\)/);
});

test('o diário não repete a regra do poder — só o que a automação faz', async () => {
  const { readFile } = await import('node:fs/promises');
  const motor = await readFile(
    new URL('../../scripts/automacoes/motor.mjs', import.meta.url), 'utf8');

  // A regra vinha em <blockquote>${def.resumo}</blockquote>
  assert.doesNotMatch(motor, /blockquote/,
    'a regra do poder saiu das páginas do diário');
  // \b evita casar `.resumoDaAura`, e o lookbehind, `grimorio.resumo`: são outra coisa
  assert.doesNotMatch(motor, /(?<!grimorio)\.resumo\b/,
    'nem o diário nem o seletor devem exibir a descrição do poder');
});

test('o diário tem UMA página por categoria, não uma por poder', async () => {
  const { readFile } = await import('node:fs/promises');
  const motor = await readFile(
    new URL('../../scripts/automacoes/motor.mjs', import.meta.url), 'utf8');

  const ordem = [...motor.matchAll(/id: '(barbaro|guerreiro|inventor|lutador|paladino|combate|concedidos|magia|consumivel)'/g)]
    .map((m) => m[1]);
  assert.deepEqual(ordem, ['barbaro', 'guerreiro', 'inventor', 'lutador', 'paladino', 'combate', 'concedidos', 'magia', 'consumivel']);

  // A chave da página é a categoria: uma página agrupa todos os poderes dela
  assert.match(motor, /pagina: `cat-\$\{categoria\.id\}`/);
  assert.match(motor, /function paginaDaCategoria\(categoria\)/);
  // Cada poder vira uma seção <h2> dentro da página da categoria
  assert.match(motor, /<h2>\$\{def\.nome\}<\/h2>\$\{paginaDaAutomacao\(def\)\}/);

  // sort explícito para a ordem valer ao ATUALIZAR um diário já existente
  assert.match(motor, /sort: \(i \+ 1\) \* 100/);
  // A mecânica compartilhada abre a página do Lutador
  assert.match(motor, /abre: paginaCombinacoes/);
});

test('Aura Sagrada é a primeira automação do Paladino no diário', () => {
  const paladino = catalogo
    .filter((a) => a.categoria === 'paladino')
    .sort((a, b) =>
      (a.ordemDiario ?? Number.MAX_SAFE_INTEGER) - (b.ordemDiario ?? Number.MAX_SAFE_INTEGER)
      || a.nome.localeCompare(b.nome, 'pt-BR'));

  assert.equal(paladino[0]?.nome, 'Aura Sagrada');
});

test('páginas do formato antigo são removidas ao atualizar o diário', async () => {
  const { readFile } = await import('node:fs/promises');
  const motor = await readFile(
    new URL('../../scripts/automacoes/motor.mjs', import.meta.url), 'utf8');

  // Sem isto, quem já tinha o diário ficaria com as páginas por poder órfãs
  // ao lado das novas páginas por categoria.
  assert.match(motor, /deleteEmbeddedDocuments\('JournalEntryPage', paraApagar\)/);
  // Só as páginas do módulo saem: as do Mestre não têm a flag
  assert.match(motor, /const chave = p\.getFlag\(MODULE_ID, 'pagina'\);\s*\n\s*return chave && !chavesAtuais\.has\(chave\);/);
});

test('a tabela do diário lista só o nome do efeito do Golpe Pessoal', async () => {
  const { readFile } = await import('node:fs/promises');
  const motor = await readFile(
    new URL('../../scripts/automacoes/motor.mjs', import.meta.url), 'utf8');

  assert.match(motor, /<td><b>\$\{ef\.nome\}<\/b><\/td>/);

  // A descrição sai da TABELA do diário, mas continua no construtor: lá ela
  // é o que permite escolher os efeitos com conhecimento de causa.
  const tabela = motor.slice(
    motor.indexOf('const tabela = (efeitos)'),
    motor.indexOf('</tbody></table>')
  );
  assert.doesNotMatch(tabela, /\$\{ef\.texto\}/);
});

test('Inimigo de (Criatura) é sugerido para qualquer tipo escolhido', () => {
  for (const nome of ['Inimigo de Monstros', 'Inimigo de Orcs e Gnolls', 'Inimigo de (Criatura)']) {
    assert.equal(sugerirAutomacoes(nome, catalogo)[0]?.id, 'inimigo-de', nome);
  }
  // "Inimigo" no meio de outro nome não basta
  assert.notEqual(sugerirAutomacoes('Inimigos Jurados', catalogo)[0]?.id, 'inimigo-de');
});

test('a dica ao adicionar na ficha só aparece quando o nome bate por inteiro', () => {
  assert.equal(automacaoSugeridaForte('Engenhoqueiro', paraPoder)?.id, 'engenhoqueiro');
  assert.equal(automacaoSugeridaForte('Golpe Mágico', paraPoder)?.id, 'golpe-magico');
  assert.equal(automacaoSugeridaForte('Julgamento Divino: Iluminação', paraPoder)?.id, 'julgamento-divino-iluminacao');
  // Só parte do nome: o seletor ainda sugere, mas a dica não incomoda
  assert.equal(automacaoSugeridaForte('Golpe', paraPoder), null);
  assert.equal(automacaoSugeridaForte('Ataque Poderoso', paraPoder), null);
});
