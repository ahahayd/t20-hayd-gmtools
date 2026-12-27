import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../scripts/entre-aventuras/regras.mjs';

test('sustento: T$ 1 mais T$ 1 por ponto acima da CD, e nada se falhar', () => {
  assert.equal(R.ganhoDeSustento(20), 6);
  assert.equal(R.ganhoDeSustento(15), 1);
  assert.equal(R.ganhoDeSustento(14), 0);
});

test('sustento: um teste por semana no mês; períodos longos, um por mês', () => {
  assert.deepEqual(R.testesDeSustento('mes'), { testes: 4, semanas: 1 });
  assert.deepEqual(R.testesDeSustento('mes', 'mes'), { testes: 1, semanas: 4 });
  assert.deepEqual(R.testesDeSustento('ano'), { testes: 12, semanas: 4 });
});

test('apresentação: 1d6 e mais 1d6 a cada 5 pontos', () => {
  assert.equal(R.dadosDaApresentacao(19), 0);
  assert.equal(R.dadosDaApresentacao(20), 1);
  assert.equal(R.dadosDaApresentacao(31), 3);
});

test('fabricar: matéria-prima de um terço, tempo do período e penalidade do dobro', () => {
  assert.deepEqual(R.planoDeFabricar({ tipo: 'comum', preco: 30, quantidade: 4 }),
    { testes: 4, unidades: 4, cabem: 4, passou: false, dias: 28, penalidade: 0, custo: 40 });
  const pocoes = R.planoDeFabricar({ tipo: 'consumivel', preco: 30, quantidade: 3, dobro: true });
  assert.equal(pocoes.unidades, 6);
  assert.equal(pocoes.penalidade, -5);
  assert.equal(pocoes.custo, 60);
  assert.equal(R.planoDeFabricar({ tipo: 'especial', quantidade: 2 }).passou, true);
  assert.equal(R.planoDeFabricar({ tipo: 'especial', quantidade: 2, genio: true }).passou, false);
  assert.equal(R.planoDeFabricar({ tipo: 'especial', quantidade: 2, celeridade: true }).passou, false);
  assert.equal(R.planoDeFabricar({ tipo: 'especial', quantidade: 2, ajudas: 1 }).passou, false);
});

test('treinamento: benefício não repete e perícias só com o próximo nível par', () => {
  assert.deepEqual(R.beneficiosLivres(5), ['pv', 'pm', 'habilidade', 'pericias']);
  assert.deepEqual(R.beneficiosLivres(4), ['pv', 'pm', 'habilidade']);
  assert.deepEqual(R.beneficiosLivres(5, ['pv', 'habilidade']), ['pm', 'pericias']);
  assert.equal(R.cdDeTreino(5), 12);
});

test('busca: CD, consequências e a variante ousada', () => {
  assert.equal(R.cdDaBusca(5), 22);
  assert.equal(R.cdDaBusca(5, true), 27);
  assert.deepEqual([0, 1, 2, 3].map((n) => R.consequenciaDaBusca(n)), [
    { consegue: false, castigos: 1, recompensas: 0 }, { consegue: false, castigos: 0, recompensas: 0 },
    { consegue: true, castigos: 0, recompensas: 1 }, { consegue: true, castigos: 0, recompensas: 2 }]);
  assert.equal(R.consequenciaDaBusca(2, true).recompensas, 2);
  assert.equal(R.consequenciaDaBusca(1, true).recompensas, 0);
});

test('busca: a Tabela 6-6 cobre 2 a 24 sem repetir perícia', () => {
  const chaves = Object.values(R.DESAFIOS).map(([p]) => p);
  assert.deepEqual(Object.keys(R.DESAFIOS).map(Number), Array.from({ length: 23 }, (_, i) => i + 2));
  assert.equal(new Set(chaves).size, 23);
});

test('ruína: um quarto ou metade do dinheiro inicial (exemplo do 5º nível)', () => {
  assert.equal(R.valorDaRuina(5), 500);
  assert.equal(R.valorDaRuina(5, true), 1000);
});

test('estruturas: vale só o maior bônus', () => {
  assert.equal(R.melhorBonus([{ valor: 2 }, null, { valor: 3 }]).valor, 3);
  assert.equal(R.melhorBonus([null]), null);
});

test('carteira: paga com as menores, troca a maior e recusa sem saldo', () => {
  assert.deepEqual(R.pagar({ tp: 50 }, 20), { tc: 0, tp: 30, to: 0, tl: 0 });
  assert.deepEqual(R.pagar({ to: 3 }, 25), { tc: 0, tp: 5, to: 0, tl: 0 });
  assert.deepEqual(R.pagar({ tl: 1 }, 15), { tc: 0, tp: 5, to: 8, tl: 0 });
  assert.equal(R.pagar({ tp: 5 }, 6), null);
  for (const [d, v] of [[{ tc: 7, tp: 3, to: 2 }, 12.5], [{ tc: 5, tl: 2 }, 0.8], [{ tc: 3, tp: 1, to: 1, tl: 1 }, 111]]) {
    const depois = R.pagar(d, v);
    assert.ok(Math.abs(R.totalEmTS(d) - v - R.totalEmTS(depois)) < 1e-6, `${JSON.stringify(d)} - ${v}`);
    assert.ok(Object.values(depois).every((n) => n >= 0));
  }
});

test('caixa do mercado: paga até onde tem, troca a platina só se faltar, e devolve', () => {
  assert.deepEqual(R.tirarDoCaixa({ to: 10, tp: 5, tc: 3 }, 255), { pago: 255, moedas: { tl: 0, to: 7, tp: 9, tc: 8 } });
  assert.deepEqual(R.tirarDoCaixa({ tl: 2, tp: 5 }, 100), { pago: 100, moedas: { tl: 1, to: 9, tp: 5, tc: 0 } });
  assert.deepEqual(R.tirarDoCaixa({ tp: 5 }, 900), { pago: 50, moedas: { tl: 0, to: 0, tp: 0, tc: 0 } });
  assert.deepEqual(R.tirarDoCaixa({ tp: 5 }, -255), { pago: -255, moedas: { tl: 0, to: 2, tp: 10, tc: 5 } });
});
