import test from 'node:test';
import assert from 'node:assert/strict';

// libWrapper falso que, como o real, recusa o mesmo módulo registrar o mesmo
// caminho duas vezes.
const registros = new Map();
globalThis.libWrapper = {
  register(modulo, caminho, fn, tipo) {
    const chave = `${modulo}|${caminho}`;
    if (registros.has(chave)) throw new Error(`A wrapper for '${caminho}' has already been registered by module ${modulo}.`);
    registros.set(chave, { fn, tipo });
    const partes = caminho.split('.'); const metodo = partes.pop();
    const dono = partes.reduce((o, k) => o[k], globalThis);
    const original = dono[`__orig_${metodo}`] ??= dono[metodo];
    dono[metodo] = function (...args) { return registros.get(chave).fn.call(this, (...a) => original.apply(this, a), ...args); };
  },
  unregister(modulo, caminho) { registros.delete(`${modulo}|${caminho}`); }
};
globalThis.game = { modules: { get: (id) => (id === 'lib-wrapper' ? { active: true } : null) } };
globalThis.Alvo = { prototype: { nome: 'item', roll(x) { return [`roll:${this.nome}:${x}`]; } } };

const { envolverMetodo, chamarCadeia, tipoDaCadeia } = await import('../scripts/envolver.mjs');

test('o mesmo método envolvido duas vezes pelo GMTools não dá erro no libWrapper', () => {
  const caminho = 'Alvo.prototype.roll';
  assert.ok(envolverMetodo(caminho, function (original, x) { return ['mira', ...original(x)]; }));
  assert.doesNotThrow(() => envolverMetodo(caminho, function (original, x) {
    if (x === 'enguicada') return undefined; // barra o uso sem chamar o original
    return ['engenhoca', ...original(x)];
  }, 'MIXED'));
  const reg = registros.get(`t20-hayd-gmtools|${caminho}`);
  assert.equal(reg.tipo, 'MIXED', 'um envoltório que pode barrar torna o registro MIXED');
  // o último instalado fica por fora, como era com a troca direta do método
  assert.deepEqual(globalThis.Alvo.prototype.roll('x'), ['engenhoca', 'mira', 'roll:item:x']);
  assert.equal(globalThis.Alvo.prototype.roll('enguicada'), undefined);
});

test('a cadeia passa o this e os argumentos para cada envoltório', () => {
  const vistos = [];
  const fns = [
    function (orig, a) { vistos.push(['a', this.id, a]); return orig(a + 1); },
    function (orig, a) { vistos.push(['b', this.id, a]); return orig(a * 10); }
  ];
  const r = chamarCadeia(fns, (a) => `fim:${a}`, { id: 7 }, [2]);
  assert.equal(r, 'fim:21');
  assert.deepEqual(vistos, [['b', 7, 2], ['a', 7, 20]]);
});

test('o tipo da cadeia só fica mais forte', () => {
  assert.equal(tipoDaCadeia('WRAPPER', 'MIXED'), 'MIXED');
  assert.equal(tipoDaCadeia('MIXED', 'WRAPPER'), 'MIXED');
  assert.equal(tipoDaCadeia('WRAPPER', 'WRAPPER'), 'WRAPPER');
});
