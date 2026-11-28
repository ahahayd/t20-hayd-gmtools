import test from 'node:test';
import assert from 'node:assert/strict';
import { INGREDIENTES, PRATOS } from '../scripts/culinaria/dados.mjs';
import {
  aplicarEscolhas, aplicarMelhorias, cdECusto, escolhasPendentes, poderesUsados, pratosPermitidos, consolidarTemporarios, diasDeDuracao, juntarEfeitos, mudancasDoEfeito, subirDado, textoDoEfeito
} from '../scripts/culinaria/regras.mjs';

const prato = (id) => PRATOS.find((p) => p.id === id);

test('27 pratos, cada um com o custo igual à soma dos ingredientes (menos o Banquete)', () => {
  assert.equal(PRATOS.length, 27);
  for (const p of PRATOS) {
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

test('Mestre Cuca e Núcleo somam ao numérico e ao dado', () => {
  const ef = aplicarMelhorias(prato('batata').efeitos, ['mestreCuca', 'nucleo']);
  assert.equal(textoDoEfeito(ef[0]), '+1d6+2 em um teste à escolha até o fim do dia');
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

test('Manjar e Pavão: o dado entra nas perícias dos três atributos, com o extra das melhorias', () => {
  const ef = aplicarMelhorias(prato('manjar').efeitos, ['mestreCuca']);
  assert.deepEqual(mudancasDoEfeito(ef).map((m) => [m.key, m.value]), [
    ['system.modificadores.pericias.atr.for', '1d4+1'],
    ['system.modificadores.pericias.atr.des', '1d4+1'],
    ['system.modificadores.pericias.atr.con', '1d4+1']
  ]);
  assert.equal(mudancasDoEfeito(prato('batata').efeitos).length, 0);
});

test('todo prato tem ícone de comida do Foundry', () => {
  for (const p of PRATOS) assert.match(p.icone, /^icons\/consumables\/.+\.webp$/, p.nome);
});
