import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MARCA_CONTADOR, recebeBonus, somarNaRolagem } from '../../scripts/automacoes/bonus-no-cartao.mjs';
import { estadoDoAtaque, rolagemDeAtaque } from '../../scripts/ataque.mjs';
import { AUTOMACOES } from '../../scripts/automacoes/catalogo.mjs';

const raiz = new URL('../../', import.meta.url);
const motor = await readFile(new URL('scripts/automacoes/motor.mjs', raiz), 'utf8');
const hooks = await readFile(new URL('scripts/automacoes/hooks.mjs', raiz), 'utf8');

const dado = (faces, resultado, flavor) => ({
  class: 'Die', number: 1, faces, results: [{ result: resultado, active: true }], evaluated: true, options: flavor ? { flavor } : {}
});
const num = (number, flavor) => ({ class: 'NumericTerm', number, evaluated: true, options: flavor ? { flavor } : {} });
const mais = () => ({ class: 'OperatorTerm', operator: '+', evaluated: true, options: {} });

/** 1d20 (14) + 8 = 22 */
const ataque = () => ({ options: { type: 'attack', t20gFontes: [{ fonte: 'd20', ini: 0, fim: 1 }, { fonte: 'Luta', ini: 1, fim: 2 }] }, formula: '1d20 + 8', total: 22, terms: [dado(20, 14), mais(), num(8)] });
/** 1d8[corte] (5) + 4 = 9 */
const dano = () => ({ options: { type: 'damage' }, formula: '1d8 + 4', total: 9, terms: [dado(8, 5, 'corte'), mais(), num(4)] });

/** Soma os termos como o sistema soma ao aplicar o dano. */
const somar = (roll) => {
  let sinal = 1, total = 0;
  for (const t of roll.terms) {
    if (t.operator) { sinal = t.operator === '-' ? -1 : 1; continue; }
    total += sinal * (t.results ? t.results.reduce((s, r) => s + r.result, 0) : t.number);
  }
  return total;
};

test('o bônus entra no fim, com total, termos e fontes fechando', () => {
  const roll = ataque();
  somarNaRolagem(roll, 'seq', 1, 'Sequência Especial');
  assert.equal(roll.total, 23);
  assert.equal(somar(roll), 23);
  assert.equal(roll.terms.at(-1).options[MARCA_CONTADOR], 'seq');
  assert.equal(roll.terms[0].results[0].result, 14, 'o dado não é rolado de novo');
  assert.deepEqual(roll.options.t20gFontes.at(-1), { fonte: 'Sequência Especial', ini: 2, fim: 3 });
});

test('cliques seguintes mexem no mesmo termo, e voltar ao começo devolve a rolagem original', () => {
  const roll = ataque();
  for (const d of [1, 1, -1]) somarNaRolagem(roll, 'seq', d, 'S');
  assert.equal(roll.terms.length, 5);
  assert.equal(roll.total, 23);
  somarNaRolagem(roll, 'seq', -1, 'S');
  assert.deepEqual(roll, ataque());
});

test('abaixo do que já estava na rolagem o sinal vai no operador', () => {
  const roll = dano();
  somarNaRolagem(roll, 'seq', -1, 'S');
  assert.equal(roll.terms.at(-2).operator, '-');
  assert.equal(roll.terms.at(-1).number, 1);
  assert.equal(roll.total, 8);
  assert.equal(somar(roll), 8);
});

test('no dano o bônus leva o tipo da arma, nunca o rótulo de crítico', () => {
  const roll = dano();
  roll.terms.splice(1, 0, mais(), dado(6, 3, 'danoMultiplicavel'));
  roll.terms[0].options.flavor = 'corte';
  somarNaRolagem(roll, 'seq', 2, 'S');
  assert.equal(roll.terms.at(-1).options.flavor, 'corte');
  const critico = { options: { type: 'damage' }, total: 3, terms: [dado(6, 3, 'danoCritico')] };
  somarNaRolagem(critico, 'seq', 1, 'S');
  assert.equal(critico.terms.at(-1).options.flavor, undefined);
});

test('rerrolagem que perde a marca não conta o bônus duas vezes', () => {
  const roll = dano();
  somarNaRolagem(roll, 'seq', 1, 'S');
  delete roll.terms.at(-1).options[MARCA_CONTADOR];
  somarNaRolagem(roll, 'seq', 1, 'S');
  assert.equal(roll.total, 11);
  assert.equal(somar(roll), 11);
});

test('dois poderes no mesmo cartão: tirar um reposiciona a fonte do outro', () => {
  const roll = ataque();
  somarNaRolagem(roll, 'a', 1, 'A');
  somarNaRolagem(roll, 'b', 2, 'B');
  somarNaRolagem(roll, 'a', -1, 'A');
  assert.equal(roll.total, 24);
  assert.deepEqual(roll.options.t20gFontes.at(-1), { fonte: 'B', ini: 2, fim: 3 });
});

test('fontes que não cobrem a rolagem ficam como estão', () => {
  const roll = ataque();
  roll.options.t20gFontes = [{ fonte: 'd20', ini: 0, fim: 1 }];
  somarNaRolagem(roll, 'seq', 1, 'S');
  assert.equal(roll.options.t20gFontes.length, 1);
});

test('só o teste de ataque e o dano recebem', () => {
  assert.ok(recebeBonus(ataque()));
  assert.ok(recebeBonus(dano()));
  assert.ok(!recebeBonus({ options: {}, terms: [dado(6, 2)] }));
});

/* --- O caminho inteiro, com Foundry de mentira ------------------------- */

const MODULE_ID = 't20-hayd-gmtools';
const bloco = motor.slice(
  motor.indexOf("const FLAG_NO_CARTAO = 'contadoresNoCartao'"),
  motor.indexOf('/* --- Efeitos que a Combinação aplica no oponente')).replaceAll('export function', 'function');

function montar({ valor, marcado = null, usado = false, itemData = {}, d20 = 14, autor = true, versao = 'original' }) {
  const item = { id: 'seq', name: 'Sequência Especial', valor, actor: { items: new Map() } };
  const gravados = [];
  const rolls = [ataque(), dano()];
  rolls[0].terms[0].results[0].result = d20;
  const message = {
    id: 'm1', content: '<div data-item-id="arma"></div>', rolls: rolls.map((r) => ({ ...r, dice: [r.terms[0]] })),
    flags: { tormenta20: { itemData: { criticoM: 19, criticoX: 3, ...itemData }, onUseEffects: usado ? [{ description: 'Sequência Especial' }] : [] } },
    getFlag: () => marcado,
    toObject: () => ({ rolls: rolls.map((r) => JSON.stringify(r)) }),
    update: async (dados) => { gravados.push(dados); }
  };
  const deps = {
    MODULE_ID, recebeBonus, somarNaRolagem, estadoDoAtaque, rolagemDeAtaque,
    definicaoDe: () => AUTOMACOES['sequencia-especial'],
    valorContador: (i) => i.valor,
    podeCorrigirMensagem: () => autor,
    textoDoContador: (_d, v) => `Sequência +${v}`,
    trocarBlocoDaRolagem: async () => true,
    game: { messages: new Map([['m1', message]]), settings: { get: () => versao } },
    foundry: { utils: { deepClone: structuredClone } },
    Roll: { fromData: (r) => ({ resetFormula: () => r.terms.map((t) => t.operator ?? `${t.results ? `1d${t.faces}` : t.number}${t.options.flavor ? `[${t.options.flavor}]` : ''}`).join(' ') }) },
    DOMParser: class { parseFromString(html) { return { body: { innerHTML: html } }; } },
    ChatMessage: { getSpeakerActor: () => ({ items: [item] }) }
  };
  const api = new Function(...Object.keys(deps), `${bloco}; return { corrigirCartaoDoContador, marcarContadoresDoCartao };`)(...Object.values(deps));
  const corrigir = async (antes) => {
    await api.corrigirCartaoDoContador(item, { mensagem: 'm1', antes });
    return gravados.map((g) => ({ totais: g.rolls.map((r) => JSON.parse(r).total), formulas: g.rolls.map((r) => JSON.parse(r).formula), flag: g[`flags.${MODULE_ID}.contadoresNoCartao.seq`] }));
  };
  return { ...api, item, message, corrigir };
}

test('primeira arma: o + soma 1 no ataque e no dano do cartão, numa gravação só', async () => {
  const saida = await montar({ valor: 1, marcado: { seq: 0 } }).corrigir(0);
  assert.deepEqual(saida, [{ totais: [23, 10], formulas: ['1d20 + 8 + 1', '1d8 + 4 + 1'], flag: 1 }]);
});

test('com o efeito já aplicado, entra só o que falta', async () => {
  const [saida] = await montar({ valor: 2, marcado: { seq: 1 }, usado: true }).corrigir(1);
  assert.deepEqual(saida.totais, [23, 10]);
});

test('efeito desmarcado na janela: o cartão recebe o valor inteiro da sequência', async () => {
  const [saida] = await montar({ valor: 2, marcado: { seq: 0 } }).corrigir(1);
  assert.deepEqual(saida.totais, [24, 11]);
});

test('cartão de antes desta versão usa o valor anterior ao clique', async () => {
  const [comEfeito] = await montar({ valor: 2, usado: true }).corrigir(1);
  assert.deepEqual(comEfeito.totais, [23, 10]);
  const [semEfeito] = await montar({ valor: 2 }).corrigir(1);
  assert.deepEqual(semEfeito.totais, [24, 11]);
});

test('o − tira do mesmo cartão', async () => {
  const [saida] = await montar({ valor: 0, marcado: { seq: 1 }, usado: true }).corrigir(1);
  assert.deepEqual(saida.totais, [21, 8]);
});

test('quem não é responsável pela mensagem não grava', async () => {
  assert.deepEqual(await montar({ valor: 1, marcado: { seq: 0 }, autor: false }).corrigir(0), []);
});

test('lancinante multiplica o bônus no dano crítico, como na rolagem', async () => {
  const lancinante = { upgrades: { 0: 'lancinating' } };
  const caso = (extra) => montar({ valor: 1, marcado: { seq: 0 }, itemData: lancinante, ...extra }).corrigir(0);
  assert.equal((await caso({ d20: 19 }))[0].totais[1], 12);
  assert.equal((await caso({ d20: 14 }))[0].totais[1], 10, 'fora do crítico não multiplica');
  assert.equal((await caso({ d20: 19, versao: 'revised' }))[0].totais[1], 10);
});

test('a mensagem nasce sabendo quanto do contador entrou nela', () => {
  for (const [usado, esperado] of [[true, 2], [false, 0]]) {
    const { marcarContadoresDoCartao, message } = montar({ valor: 2, usado });
    let gravado;
    message.updateSource = (dados) => { gravado = dados; };
    marcarContadoresDoCartao(message);
    assert.deepEqual(gravado, { [`flags.${MODULE_ID}.contadoresNoCartao`]: { seq: esperado } });
  }
});

test('só a Sequência Especial é retroativa, e só o clique no cartão corrige', () => {
  const retroativos = Object.entries(AUTOMACOES).filter(([, d]) => d.contador?.retroativo).map(([id]) => id);
  assert.deepEqual(retroativos, ['sequencia-especial']);
  assert.match(motor, /await ajustarContador\(item, delta, message\);/);
  assert.match(motor, /delta !== null && def\?\.contador\?\.retroativo && rolagemDeAtaque\(message\)/);
  assert.match(hooks, /if \(options\?\.t20gCartao\)/);
});
