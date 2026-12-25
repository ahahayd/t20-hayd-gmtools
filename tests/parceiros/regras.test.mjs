import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  comFerimento, completarParceiro, copiaEmprestada, comoModelo, dadoDoFerimento, danoSofrido, depoisDoTeste, escolhasPendentes, furtividadeMontado, gastarUso, gruposDaRolagem,
  idEstavel, limiteDeParceiros, limitePorNivel, mediaDaFormula, nivelSugerido, paraOutroDono, planejar, podeMontar, separarPorLimite,
  usosRestantes, zerarUsos
} from '../../scripts/parceiros/regras.mjs';
import { lerArea, normalizarArea, quadradosDaArea } from '../../scripts/parceiros/area.mjs';
import { PRESETS, parceiroDoModelo, presetPorId } from '../../scripts/parceiros/presets.mjs';

const novo = (id, nivel = 0, extra = {}) => ({ ...parceiroDoModelo(presetPorId(id), { nivel }), emCena: true, ...extra });
const mudancas = (r) => r.efeitos.filter((e) => !e.flags.tormenta20.onuse).flatMap((e) => e.changes.map((c) => `${c.key}=${c.value}`));
const rolagens = (r) => r.efeitos.filter((e) => e.flags.tormenta20?.onuse);

test('limite de parceiros por nível', () => {
  assert.deepEqual([1, 4, 5, 16, 17, 20].map(limitePorNivel), [1, 1, 2, 2, 3, 3]);
});

test('poderes e ajuste do Mestre mexem no limite', () => {
  assert.equal(limiteDeParceiros({ nivel: 5, poderes: ['Coração Grande'] }).total, 3);
  assert.equal(limiteDeParceiros({ nivel: 11, poderes: ['Coração Grande', 'coração grande'] }).total, 4);
  assert.equal(limiteDeParceiros({ nivel: 1, ajuste: -3 }).total, 0);
});

test('quem passa do limite não dá benefício; quem não conta sempre dá', () => {
  const a = novo('guardiao'), b = novo('fortao'), c = novo('mas-gekko');
  const r = separarPorLimite([a, b, c], 1);
  assert.deepEqual(r.ativos, [a, c]);
  assert.deepEqual(r.alemDoLimite, [b]);
});

test('dragão jovem ocupa dois lugares', () => {
  const d = novo('dragao-jovem'), g = novo('guardiao');
  assert.deepEqual(separarPorLimite([d, g], 2).alemDoLimite, [g]);
  assert.deepEqual(separarPorLimite([d], 1).ativos, []);
});

test('trocar de nível troca o bônus sem sobra', () => {
  const g = novo('guardiao', 0);
  assert.deepEqual(mudancas(planejar([g])), ['system.attributes.defesa.bonus=2']);
  const mestre = planejar([{ ...g, nivel: 2 }]);
  assert.deepEqual(mudancas(mestre), ['system.attributes.defesa.bonus=4', 'system.modificadores.pericias.resistencia=2']);
  assert.deepEqual(mudancas(planejar([{ ...g, nivel: 0 }])), ['system.attributes.defesa.bonus=2']);
  assert.equal(planejar([g]).efeitos[0]._id, mestre.efeitos[0]._id);
});

test('dois parceiros iguais: vale só o melhor', () => {
  const r = planejar([novo('guardiao', 0), novo('guardiao', 1)], { limite: 2 });
  assert.deepEqual(mudancas(r), ['system.attributes.defesa.bonus=3']);
  assert.equal(r.perdidos.length, 1);
  const empate = planejar([novo('guardiao', 0), novo('guardiao', 0)], { limite: 2 });
  assert.deepEqual(mudancas(empate), ['system.attributes.defesa.bonus=2']);
});

test('dois destruidores: a ação de maior nível, uma vez só', () => {
  const r = planejar([novo('destruidor', 0), novo('destruidor', 2)], { limite: 2 });
  assert.equal(r.itens.length, 1);
  assert.equal(r.itens[0].effects.filter((e) => e.flags.tormenta20.custo !== '').length, 2);
});

test('bônus que se sobrepõem em parte disputam só a parte comum', () => {
  // Combatente +2 geral x cavalo +2 corpo a corpo: empate fica com o primeiro.
  const cavalo = novo('cavalo', 1, { montado: true });
  const r = planejar([novo('combatente', 0), cavalo], { limite: 2, ginete: true });
  assert.ok(mudancas(r).includes('system.modificadores.ataque.geral=2'));
  assert.ok(!mudancas(r).some((m) => m.startsWith('system.modificadores.ataque.cac')));
  // Trobo mestre +5 em resistências x guardião mestre +2: sai só o do trobo.
  const s = planejar([novo('guardiao', 2), novo('trobo', 2, { montado: true })], { limite: 2, ginete: true });
  assert.deepEqual(mudancas(s).filter((m) => m.includes('resistencia')), ['system.modificadores.pericias.resistencia=5']);
});

test('parte vencedora de um bônus composto usa a chave da parte', () => {
  const a = completarParceiro({ id: 'a', nome: 'A', emCena: true, beneficios: [{ tipo: 'bonus', chave: 'resistencias', valores: [2, 2, 2] }] });
  const b = completarParceiro({ id: 'b', nome: 'B', emCena: true, beneficios: [{ tipo: 'bonus', chave: 'pericia.vont', valores: [4, 4, 4] }] });
  assert.deepEqual(mudancas(planejar([a, b], { limite: 2 })).sort(),
    ['system.pericias.fort.bonus=2', 'system.pericias.refl.bonus=2', 'system.pericias.vont.bonus=4']);
});

test('montaria só vale montado, com penalidade à distância e Furtividade do tamanho dela', () => {
  const c = novo('cavalo', 0);
  assert.equal(planejar([c]).efeitos.length, 0);
  const r = planejar([{ ...c, montado: true }], { tamanho: 'med' });
  assert.ok(mudancas(r).includes('system.attributes.movement.walk.base=12'));
  assert.ok(mudancas(r).includes('system.pericias.furt.bonus=-2'));
  assert.equal(rolagens(r).find((e) => e.changes[0].value === '-2').flags['t20-hayd-gmtools'].parceiro.onde, 'dist');
  assert.equal(rolagens(planejar([{ ...c, montado: true }], { ginete: true })).length, 0);
  assert.equal(furtividadeMontado('peq', 'gra'), -4);
  assert.ok(podeMontar('med', 'gra') && !podeMontar('gra', 'gra') && podeMontar('peq', 'med'));
  const warg = planejar([novo('warg', 0, { montado: true })], { ginete: true });
  assert.ok(!mudancas(warg).some((m) => m.includes('furt')));
});

test('bônus de rolagem já coberto por bônus fixo de outro parceiro sai descontado', () => {
  const r = planejar([novo('combatente', 0), novo('rinoceronte', 0, { montado: true })], { limite: 2, ginete: true });
  assert.equal(rolagens(r).length, 0);
  assert.equal(r.perdidos.length, 1);
});

test('duas linhas de dano corpo a corpo dividem o grupo; a cumulativa não', () => {
  const f = presetPorId('fortao').beneficios[0], l = presetPorId('leao').beneficios[1];
  assert.deepEqual(gruposDaRolagem(f), gruposDaRolagem(l));
  assert.deepEqual(gruposDaRolagem(presetPorId('adepto').beneficios[2]), []);
});

test('poder entregue: cria o item, ou melhora o que a ficha já tem', () => {
  const p = novo('hiena', 1);
  assert.equal(planejar([p]).poderes[0].beneficio.nome, 'Oportunismo');
  const r = planejar([p], { nomesNaFicha: ['oportunismo'] });
  assert.equal(r.poderes.length, 0);
  assert.equal(rolagens(r)[0].flags.tormenta20.custo, '-1');
});

test('ação com área: o texto vai na forma que o sistema lê', () => {
  const p = completarParceiro({ nome: 'X', emCena: true, beneficios: [{ tipo: 'acao', nome: 'Sopro', niveis: [true, true, true], area: 'Cone de 6 metros', formula: ['2d6', '4d6', '6d6'] }] });
  assert.equal(planejar([p]).itens[0].system.area, 'cone de 6m');
  assert.equal(planejar([{ ...p, nivel: 2 }]).itens[0].system.rolls[0].parts[0][0], '6d6');
  const op = planejar([novo('destruidor', 2)]).itens[0].effects.find((e) => e.changes.some((c) => c.key === 'area'));
  assert.equal(op.changes.find((c) => c.key === 'area').value, 'esfera de 6m de raio');
});

test('limites de uso: rodada e turno zeram sozinhos, cena e dia por evento', () => {
  const luta = { id: 'c1', round: 1, turn: 0 };
  const rodada = { periodo: 'rodada', vezes: 1 };
  const gasto = gastarUso(rodada, null, luta);
  assert.equal(usosRestantes(rodada, gasto, luta), 0);
  assert.equal(usosRestantes(rodada, gasto, { ...luta, turn: 3 }), 0);
  assert.equal(usosRestantes(rodada, gasto, { ...luta, round: 2 }), 1);
  assert.equal(usosRestantes(rodada, gasto, null), Infinity);
  const cena = { periodo: 'cena', vezes: 2 };
  const uma = gastarUso(cena, null, null);
  assert.equal(usosRestantes(cena, uma, null), 1);
  const usos = { a: uma, b: gastarUso({ periodo: 'dia' }, null, null), c: gasto };
  assert.deepEqual(Object.keys(zerarUsos(usos, 'cena')), ['b']);
  assert.deepEqual(Object.keys(zerarUsos(usos, 'dia')), []);
});

test('evolução por habilidade', () => {
  assert.deepEqual([1, 7, 15].map((nivel) => nivelSugerido('companheiro', { nivel })), [0, 1, 2]);
  assert.equal(nivelSugerido('melhorAmigo', { poderes: ['Amigo Veterano'] }), 1);
  assert.equal(nivelSugerido(undefined, {}), null);
});

test('média de fórmulas', () => {
  assert.equal(mediaDaFormula('2d6+3'), 10);
  assert.equal(mediaDaFormula('1d8[fogo]'), 4.5);
  assert.equal(mediaDaFormula('@car'), null);
});

test('modelo e empréstimo não levam o estado da mesa', () => {
  const p = novo('guardiao', 2, { emprestadoPara: { nome: 'Y' } });
  assert.equal(comoModelo(p).emCena, undefined);
  const c = copiaEmprestada(p, { uuid: 'Actor.x', nome: 'X' });
  assert.equal(c.emprestadoPara, undefined);
  assert.equal(c.emprestadoDe.nome, 'X');
  assert.equal(planejar([p]).efeitos.length, 0);
});

test('ids estáveis de 16 letras', () => {
  assert.match(idEstavel('abc'), /^[A-Za-z0-9]{16}$/);
  assert.equal(idEstavel('abc'), idEstavel('abc'));
  const todos = PRESETS.flatMap((p) => p.beneficios.map((b) => idEstavel(`${p.id}|${b.id}`)));
  assert.equal(new Set(todos).size, todos.length);
});

test('leitura da área', () => {
  assert.equal(normalizarArea('cone de 6 metros'), 'cone de 6m');
  assert.equal(normalizarArea('Quadrado de 3 m'), 'quadrado de 3m');
  // No v14 um número no começo vira quantidade: nunca pode sair "6m de raio".
  assert.equal(normalizarArea('6m de raio'), 'esfera de 6m de raio');
  assert.equal(normalizarArea('círculo com 9m de diâmetro'), 'círculo de 4,5m de raio');
  assert.equal(normalizarArea('linha de 6q'), 'linha de 9m');
  assert.equal(normalizarArea('3 cubos de 1,5m'), '3 cubos de 1,5m');
  assert.equal(normalizarArea('uma sala inteira'), '');
  assert.equal(quadradosDaArea(lerArea('quadrado de 6m')).length, 16);
  assert.equal(quadradosDaArea(lerArea('linha de 9m')).length, 6);
});

test('presets: ids únicos, área legível, fonte e nenhum valor fora dos três níveis', () => {
  assert.equal(new Set(PRESETS.map((p) => p.id)).size, PRESETS.length);
  for (const p of PRESETS) {
    assert.match(p.fonte, /^(LB|AdA|HdA|DdA) \d+$/, p.id);
    for (const b of p.beneficios) {
      if (b.area) assert.ok(normalizarArea(b.area), `${p.id}: ${b.area}`);
      for (const lista of [b.valores, b.textos, b.niveis, b.custo, ...(b.mudancas ?? []).map((m) => m.valores)]) {
        if (lista) assert.equal(lista.length, 3, `${p.id} ${b.id}`);
      }
    }
    for (const nivel of [0, 1, 2]) planejar([novo(p.id, nivel, { montado: true })], { limite: 3 });
  }
});

test('só as escolhas de perícia ficam pendentes nos presets', () => {
  assert.deepEqual(PRESETS.filter((p) => escolhasPendentes(parceiroDoModelo(p)).length).map((p) => p.id), ['ajudante', 'amigo-especial']);
});

test('quantidade no começo não vira medida', () => {
  assert.equal(normalizarArea('2 quadrados de 1,5m'), '2 quadrados de 1,5m');
  assert.equal(normalizarArea('3 cubos de 3 metros'), '3 cubos de 3m');
  assert.equal(normalizarArea('6m de raio'), 'esfera de 6m de raio');
});

test('parceiros vulneráveis: o dado segue o nível, o primeiro 1 fere e o segundo mata', () => {
  assert.deepEqual([0, 1, 2].map((nivel) => dadoDoFerimento({ nivel })), ['d4', 'd6', 'd8']);
  assert.equal(depoisDoTeste({}, 2).desfecho, 'ileso');
  assert.deepEqual(depoisDoTeste({}, 1), { ferido: true, morto: false, desfecho: 'ferido' });
  assert.deepEqual(depoisDoTeste({ ferido: true }, 3), { ferido: true, morto: false, desfecho: 'ileso' });
  assert.equal(depoisDoTeste({ ferido: true }, 1).desfecho, 'morreu');
});

test('morto sai de cena e desmonta; tirar o ferido também revive; o modelo guardado nasce inteiro', () => {
  const morto = comFerimento({ emCena: true, montado: true }, { morto: true });
  assert.deepEqual(morto, { emCena: false, montado: false, ferido: true, morto: true });
  assert.deepEqual(comFerimento(morto, { ferido: false }), { emCena: false, montado: false, ferido: false, morto: false });
  assert.equal(comFerimento(morto, { morto: false }).ferido, true);
  const modelo = comoModelo({ ...morto, vulneravel: true });
  assert.ok(!('ferido' in modelo) && !('morto' in modelo) && modelo.vulneravel);
});

test('só dano pede o teste: cura, temporários que acabam e ajuste de máximo não', () => {
  const pv = { value: 20, temp: 5 };
  assert.equal(danoSofrido(pv, { value: 12 }), 8);
  assert.equal(danoSofrido(pv, { value: 20, temp: 2 }), 3);
  assert.equal(danoSofrido(pv, { value: 20, temp: 5 }), 0);
  assert.equal(danoSofrido(pv, { temp: 0 }), 0);
  assert.equal(danoSofrido(pv, { value: 25, temp: 5 }), 0);
  assert.equal(danoSofrido(pv, { value: 10, max: 10 }), 0);
});

test('trocar de dono desfaz empréstimo e montaria e guarda o resto; morto não entra em cena', () => {
  const p = { id: 'x', nivel: 1, ferido: true, vulneravel: true, montado: true, emCena: true, emprestadoDe: { uuid: 'a' }, emprestadoPara: { uuid: 'b' } };
  assert.deepEqual(paraOutroDono(p, { emCena: true }), { id: 'x', nivel: 1, ferido: true, vulneravel: true, montado: false, emCena: true });
  assert.equal(paraOutroDono(p).emCena, false);
  assert.equal(paraOutroDono({ ...p, morto: true }, { emCena: true }).emCena, false);
});
