import test from 'node:test';
import assert from 'node:assert/strict';
import { INGREDIENTES, PRATOS } from '../scripts/culinaria/dados.mjs';
import {  aplicarEscolhas, aplicarMelhorias, cdECusto, escolhasPendentes, poderesUsados, pratosPermitidos, consolidarTemporarios, diasDeDuracao, juntarEfeitos, mudancasDoEfeito, subirDado, textoDoEfeito, pratosDisponiveis, valoresDoPrato
} from '../scripts/culinaria/regras.mjs';

const prato = (id) => PRATOS.find((p) => p.id === id);

test('Tabela 4-8: 27 pratos, cada um com o custo igual à soma dos ingredientes (menos o Banquete)', () => {
  const tabela = PRATOS.filter((p) => p.ingredientes.length);
  assert.equal(tabela.length, 27);
  assert.equal(PRATOS.length, 56);
  for (const p of tabela) {
    if (p.id === 'banquete') continue; // o livro lista T$ 82 para T$ 122 de ingredientes
    const soma = p.ingredientes.reduce((s, i) => s + INGREDIENTES[i], 0);
    assert.equal(soma, p.custo, p.nome);
  }
});

test('Tempero especial: +1 no numérico, +50% nos temporários, CD +5 e especiarias', () => {
  const ef = aplicarMelhorias(prato('sashimi').efeitos, ['tempero']);
  assert.equal(ef[0].valor, 3);
  const pv = aplicarMelhorias(prato('ovoFrito').efeitos, ['tempero']);
  assert.equal(pv[0].valor, 15);
  assert.deepEqual(cdECusto({ pratos: [prato('sashimi')], melhorias: ['tempero'] }), { cd: 30, custo: 137 });
});

test('Mestre Cuca e Núcleo somam ao numérico; no dado, cada +1 é mais um dado', () => {
  const ef = aplicarMelhorias(prato('batata').efeitos, ['mestreCuca', 'nucleo']);
  // +2 numérico num dado de um teste só: dois usos a mais do mesmo 1d6.
  assert.equal(textoDoEfeito(ef[0]), '+1d6 em 3 testes à escolha até o fim do dia');
  assert.equal(textoDoEfeito(aplicarMelhorias(prato('batata').efeitos, ['mestreCuca'])[0]), '+1d6 em 2 testes à escolha até o fim do dia');
});

test('dois pratos: bônus iguais não se acumulam, CD do Ás da Cozinha é a maior +5', () => {
  const ef = juntarEfeitos(prato('sashimi').efeitos, prato('saladaElfica').efeitos, prato('sashimi').efeitos);
  assert.equal(ef.length, 2);
  assert.deepEqual(cdECusto({ pratos: [prato('sashimi'), prato('saladaElfica')], combinacao: 'as' }), { cd: 30, custo: 42 });
  assert.equal(cdECusto({ pratos: [prato('sashimi'), prato('saladaElfica')], combinacao: 'abadia' }).cd, 25);
});

test('ingredientes monstruosos e cobertura de gorad', () => {
  const ef = consolidarTemporarios(aplicarMelhorias(prato('macarrao').efeitos, ['carneMonstruosa', 'gorad'], { poderesDistincao: 2, patamar: 2 }));
  assert.deepEqual(ef.map(textoDoEfeito), ['+15 PV temporários', '+4 PM temporários']);
  const ervas = aplicarMelhorias([], ['ervas'], { poderesDistincao: 3 });
  assert.equal(ervas[0].dado, '1d8');
});

test('duração com Chef Hynne', () => {
  assert.equal(diasDeDuracao([]), 1);
  assert.equal(diasDeDuracao(['chefHynne']), 2);
});

test('mudanças de efeito ativo', () => {
  assert.deepEqual(mudancasDoEfeito([{ tipo: 'ataque', alvo: 'ad', valor: 1 }, { tipo: 'pericia', chave: 'perc', valor: 2 }]), [
    { key: 'system.pericias.pont.bonus', mode: 2, value: '1', priority: 20 },
    { key: 'system.pericias.perc.bonus', mode: 2, value: '2', priority: 20 }
  ]);
  assert.equal(subirDado('1d10', 3), '1d12');
});

test('poderes de juntar pratos se acumulam: um prato a mais por poder', () => {
  assert.equal(pratosPermitidos([]), 1);
  assert.equal(pratosPermitidos(['as', 'modaDaCasa', 'abadia']), 4);
  // Dois pratos com Ás e Abadia: gasta a Abadia, sem o +5.
  assert.deepEqual(poderesUsados(['as', 'abadia'], 2).map((c) => c.id), ['abadia']);
  const tres = [prato('sashimi'), prato('saladaElfica'), prato('ensopado')];
  assert.equal(cdECusto({ pratos: tres.slice(0, 2), combinacoes: ['as', 'abadia'] }).cd, 25);
  // Três pratos precisam dos dois poderes: o Ás entra e soma +5.
  assert.equal(cdECusto({ pratos: tres, combinacoes: ['as', 'abadia'] }).cd, Math.max(...tres.map((p) => p.cd)) + 5);
  assert.equal(cdECusto({ pratos: tres, combinacoes: ['as', 'abadia'] }).custo, tres.reduce((s, p) => s + p.custo, 0));
});

test('escolhas na hora de comer: atributo do Banquete e habilidade do Bolo do Panteão', () => {
  const efeitos = [...prato('banquete').efeitos, ...prato('boloPanteao').efeitos];
  assert.deepEqual(escolhasPendentes(efeitos), [{ indice: 0, tipo: 'atributo' }, { indice: 1, tipo: 'habilidade' }]);
  assert.deepEqual(mudancasDoEfeito(efeitos), []);
  const escolhidos = aplicarEscolhas(efeitos, { 0: 'sab', 1: 'Bola de Fogo' });
  assert.deepEqual(escolhasPendentes(escolhidos), []);
  assert.deepEqual(mudancasDoEfeito(escolhidos), [{ key: 'system.atributos.sab.bonus', mode: 2, value: '1', priority: 20 }]);
  assert.match(textoDoEfeito(escolhidos[0]), /Sabedoria/);
  assert.match(textoDoEfeito(escolhidos[1]), /Habilidade: Bola de Fogo\./);
});

test('Manjar e Pavão: o dado entra nas perícias dos três atributos, com um dado a mais por +1 das melhorias', () => {
  const ef = aplicarMelhorias(prato('manjar').efeitos, ['mestreCuca']);
  assert.deepEqual(mudancasDoEfeito(ef).map((m) => [m.key, m.value]), [
    ['system.modificadores.pericias.atr.for', '2d4'],
    ['system.modificadores.pericias.atr.des', '2d4'],
    ['system.modificadores.pericias.atr.con', '2d4']
  ]);
  assert.equal(mudancasDoEfeito(prato('batata').efeitos).length, 0);
});

test('todo prato tem ícone de comida do Foundry', () => {
  for (const p of PRATOS) assert.match(p.icone, /^icons\/consumables\/.+\.webp$/, p.nome);
});

test('Culinária Avançada: sem ela, só os pratos que existem fora da Tabela 4-8, com CD 15', () => {
  const basicos = pratosDisponiveis(PRATOS, false);
  const avancados = pratosDisponiveis(PRATOS, true);
  assert.equal(avancados.length, PRATOS.length);
  assert.ok(!basicos.some((p) => p.id === 'sashimi'));
  assert.ok(basicos.some((p) => p.id === 'batata') && basicos.some((p) => p.id === 'joiaDeserto'));
  assert.ok(basicos.every((p) => p.cd === 15 || p.id === 'cozidoSerpe'));
  // Prato do aventureiro: T$ 1 no Livro Básico; ingredientes a 1/3 do preço.
  assert.equal(valoresDoPrato(prato('pratoAventureiro'), false).custo, 0.3);
  assert.deepEqual(valoresDoPrato(prato('sashimi'), true), prato('sashimi'));
});

test('efeitos novos: todas as perícias, perícias de um atributo e dano geral', () => {
  const omelete = prato('omeleteMonstruosa');
  assert.deepEqual(mudancasDoEfeito(omelete.efeitos).map((m) => `${m.key}=${m.value}`),
    ['system.modificadores.dano.geral=2', 'system.modificadores.pericias.atr.sab=-2']);
  assert.equal(textoDoEfeito(omelete.efeitos[0]), '+2 em rolagens de dano');
  assert.deepEqual(mudancasDoEfeito(prato('cozidoSerpe').efeitos).map((m) => m.key), ['system.modificadores.pericias.geral']);
  assert.equal(new Set(PRATOS.map((p) => p.id)).size, PRATOS.length);
});

test('Manjar com melhoria: o texto mostra 2d4, não 1d4+1', () => {
  const ef = aplicarMelhorias(prato('manjar').efeitos, ['mestreCuca']);
  assert.equal(textoDoEfeito(ef[0]), '+2d4 em testes de perícias de Força, Destreza ou Constituição');
});

test('o +N numérico vale para todos os bônus dos pratos juntados (Javali + Banquete com +3)', () => {
  const ef = aplicarMelhorias(juntarEfeitos(prato('javali').efeitos, prato('banquete').efeitos), ['tempero', 'mestreCuca', 'nucleo']);
  assert.deepEqual(ef.map((e) => [e.tipo, e.valor]), [['defesa', 5], ['atributo', 4]]);
  const escolhido = aplicarEscolhas(ef, { 1: 'for' });
  assert.deepEqual(mudancasDoEfeito(escolhido).map((m) => [m.key, m.value]), [
    ['system.attributes.defesa.bonus', '5'],
    ['system.atributos.for.bonus', '4']
  ]);
});


test('o +N numérico também cresce nos números marcados dos textos, no deslocamento e em dados; a redução de PM não', () => {
  const com = (id, melhorias = ['mestreCuca']) => aplicarMelhorias(prato(id).efeitos, melhorias).map((e) => textoDoEfeito(e));
  assert.deepEqual(com('tortaMaca', []), ['Resistência a veneno +5.']);
  assert.deepEqual(com('tortaMaca'), ['Resistência a veneno +6.']);
  assert.deepEqual(com('gorloggEnsopado', ['mestreCuca', 'nucleo']), ['Na próxima noite de sono, +3 PV e +3 PM recuperados por nível.']);
  assert.match(com('bagaCeleste')[0], /reduzido em −2d6\./);
  assert.match(com('bencaoMares')[0], /\+4,5m nele/);
  assert.match(com('joiaDeserto')[0], /\+2d6 de fogo \(\+3d6 contra mortos-vivos\)/);
  assert.deepEqual(com('saladaSalistick'), ['+3m no deslocamento']);
  assert.match(com('ensopado').join(' '), /-1,5m|−1,5m|-3m/);
  assert.deepEqual(com('boloPanteao'), ['O custo de uma habilidade à escolha diminui em −1 PM (mínimo 1).']);
  for (const p of PRATOS) for (const e of p.efeitos) assert.doesNotMatch(textoDoEfeito(e), /[{}]/, p.nome);
});

test('gasto do preparo: ingredientes somados, Tempero vira Especiarias, o resto sai em T$', async () => {
  const { gastoDoPreparo, precoNaFeira } = await import('../scripts/culinaria/regras.mjs');
  const g = gastoDoPreparo({ pratos: [prato('paoQueijo'), prato('pizza')], melhorias: ['tempero', 'gorad'] });
  assert.deepEqual(g.ingredientes, { Farinha: 2, Queijo: 2, Fruta: 1, Especiarias: 1 });
  assert.equal(g.dinheiro, 10);
  assert.equal(precoNaFeira(g.ingredientes), 2 + 12 + 3 + 100);
  // Prato sem receita na Culinária Avançada: paga a matéria-prima em T$.
  const [divino] = pratosDisponiveis([prato('caldoLena')], true);
  assert.deepEqual(gastoDoPreparo({ pratos: [divino] }), { ingredientes: {}, dinheiro: 1 });
});

test('o que falta no inventário ignora acento e caixa; baixa esvazia as pilhas menores primeiro', async () => {
  const { ingredientesQueFaltam, ingredienteDoNome, baixaNasPilhas } = await import('../scripts/culinaria/regras.mjs');
  assert.deepEqual(ingredientesQueFaltam({ Óleo: 2, Legume: 1, Farinha: 1 }, { oleo: 1, 'LEGUME ': 3 }), { Óleo: 1, Farinha: 1 });
  assert.equal(ingredienteDoNome('carne de caca'), 'Carne de caça');
  assert.equal(ingredienteDoNome('Espada longa'), null);
  assert.deepEqual(baixaNasPilhas([{ id: 'a', qtd: 5 }, { id: 'b', qtd: 1 }], 3), { atualizar: [{ id: 'a', qtd: 3 }], apagar: ['b'] });
  assert.equal(baixaNasPilhas([{ id: 'a', qtd: 1 }], 2), null);
});

test('pagar na Feira: T$ em moedas, sem pagar o que não tem', async () => {
  const { moedasDepoisDePagar } = await import('../scripts/culinaria/regras.mjs');
  assert.deepEqual(moedasDepoisDePagar({ to: 1, tp: 2, tc: 5 }, 3.5), { to: 0, tp: 9, tc: 0 });
  assert.equal(moedasDepoisDePagar({ tp: 2 }, 3), null);
  assert.deepEqual(moedasDepoisDePagar({ to: 1, tp: 2, tc: 5 }, 0), { to: 1, tp: 2, tc: 5 });
});
