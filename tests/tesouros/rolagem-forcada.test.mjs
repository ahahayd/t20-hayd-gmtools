/**
 * Rolagens forçadas no motor de tesouros: cada cenário entrega os dados na
 * ordem exata (incluindo os que devem ser rolados de novo) e confere o que
 * ficou no item. Os valores saem das próprias tabelas, pelo nome.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.foundry = {
  utils: {
    deepClone: (x) => structuredClone(x),
    randomID: () => Math.random().toString(36).slice(2, 18)
  }
};
// Sem homebrew e com todos os livros ligados
globalThis.game = { settings: { get: () => ({}) }, modules: new Map() };
globalThis.Hooks = { on: () => {}, once: () => {} };

const { resolverSuperior, resolverEncantos } = await import('../../scripts/tesouros/motor.mjs');
const { entradasResolvidas } = await import('../../scripts/tesouros/tabelas.mjs');

const TABELA = {
  melhoria: { arma: 'melhoriasArmas', 'armadura-escudo': 'melhoriasArmadurasEscudos', esoterico: 'melhoriasEsotericos' },
  encanto: { arma: 'encantosArmas', 'armadura-escudo': 'encantosArmadurasEscudos', esoterico: 'encantosEsotericos' }
};

/** Valor do dado que cai na entrada com esse nome. */
function dado(tipo, categoria, nome) {
  const e = entradasResolvidas(TABELA[tipo][categoria]).find((x) => x.nome === nome);
  if (!e) throw new Error(`${nome} não está em ${TABELA[tipo][categoria]}`);
  return e.min;
}

/** Sessão que entrega os dados na ordem dada e reclama se faltar. */
function sessaoForcada(valores) {
  const fila = [...valores];
  return {
    fila,
    async d(_dado, rotulo) {
      if (!fila.length) throw new Error(`acabaram os dados forçados (${rotulo})`);
      return { total: fila.shift() };
    }
  };
}

async function melhorias(categoria, vagas, nomes, item = { ehEscudo: false }) {
  const sessao = sessaoForcada(nomes.map((n) => dado('melhoria', categoria, n)));
  const r = await resolverSuperior(sessao, vagas, categoria, item);
  assert.equal(sessao.fila.length, 0, 'sobraram dados: o motor parou antes do esperado');
  return r.map((m) => m.nome);
}

async function encantos(categoria, vagas, nomes, item = { ehEscudo: false }) {
  const sessao = sessaoForcada(nomes.map((n) => dado('encanto', categoria, n)));
  const r = await resolverEncantos(sessao, vagas, categoria, item);
  assert.equal(sessao.fila.length, 0, 'sobraram dados: o motor parou antes do esperado');
  return r.encantos.map((e) => e.nome);
}

/* ─── Melhorias ──────────────────────────────────────────────────────────── */

test('arma: precisa e maciça não caem juntas (a segunda é rolada de novo)', async () => {
  assert.deepEqual(await melhorias('arma', 2, ['Precisa', 'Maciça', 'Cruel']), ['Precisa', 'Cruel']);
  assert.deepEqual(await melhorias('arma', 2, ['Maciça', 'Precisa', 'Certeira']), ['Maciça', 'Certeira']);
});

test('arma: melhoria repetida é rolada de novo', async () => {
  assert.deepEqual(await melhorias('arma', 2, ['Maciça', 'Maciça', 'Certeira']), ['Maciça', 'Certeira']);
});

test('arma com uma melhoria: Pungente e Atroz não cabem', async () => {
  assert.deepEqual(await melhorias('arma', 1, ['Pungente', 'Atroz', 'Farpada', 'Cruel']), ['Cruel']);
});

test('arma com três: injeção, Atroz (entra com Cruel) e acabou', async () => {
  assert.deepEqual(await melhorias('arma', 3, ['Injeção alquímica', 'Atroz']),
    ['Injeção alquímica', 'Cruel', 'Atroz']);
});

test('arma com três: injeção, maciça, Pungente não cabe na última vaga', async () => {
  assert.deepEqual(await melhorias('arma', 3, ['Injeção alquímica', 'Maciça', 'Pungente', 'Certeira']),
    ['Injeção alquímica', 'Maciça', 'Certeira']);
});

test('arma: Certeira antes, Pungente depois ocupa só uma vaga; Certeira depois de Pungente repete', async () => {
  assert.deepEqual(await melhorias('arma', 2, ['Certeira', 'Pungente']), ['Certeira', 'Pungente']);
  assert.deepEqual(await melhorias('arma', 3, ['Pungente', 'Certeira', 'Cruel']), ['Certeira', 'Pungente', 'Cruel']);
});

test('armadura: reforçada e delicada não caem juntas', async () => {
  assert.deepEqual(await melhorias('armadura-escudo', 2, ['Reforçada', 'Delicada', 'Polida']), ['Reforçada', 'Polida']);
});

test('escudo: Deslumbrante não sai; Balístico entra com Reforçada', async () => {
  assert.deepEqual(await melhorias('armadura-escudo', 2, ['Deslumbrante', 'Balístico'], { ehEscudo: true }),
    ['Reforçada', 'Balístico']);
});

test('armadura: Balístico não sai em armadura', async () => {
  assert.deepEqual(await melhorias('armadura-escudo', 1, ['Balístico', 'Polida']), ['Polida']);
});

test('esotérico: Potencializador entra com Canalizador', async () => {
  assert.deepEqual(await melhorias('esoterico', 2, ['Potencializador']), ['Canalizador', 'Potencializador']);
});

/* ─── Encantos ───────────────────────────────────────────────────────────── */

test('arma com um encanto: Magnífica não cabe (pede Formidável)', async () => {
  assert.deepEqual(await encantos('arma', 1, ['Magnífica', 'Energética', 'Formidável']), ['Formidável']);
});

test('arma com dois: Magnífica entra com Formidável', async () => {
  assert.deepEqual(await encantos('arma', 2, ['Magnífica']), ['Formidável', 'Magnífica']);
});

test('arma: um Formidável serve para Energética e Magnífica', async () => {
  assert.deepEqual(await encantos('arma', 3, ['Formidável', 'Energética', 'Magnífica']),
    ['Formidável', 'Energética', 'Magnífica']);
});

test('arma: Formidável depois de Magnífica é repetição', async () => {
  assert.deepEqual(await encantos('arma', 3, ['Magnífica', 'Formidável', 'Dilacerante']),
    ['Formidável', 'Magnífica', 'Dilacerante']);
});

test('escudo com um encanto: Animado conta como dois e não cabe', async () => {
  assert.deepEqual(await encantos('armadura-escudo', 1, ['Animado', 'Abascanto'], { ehEscudo: true }), ['Abascanto']);
});

test('armadura: Guardião entra com Defensor', async () => {
  assert.deepEqual(await encantos('armadura-escudo', 2, ['Guardião']), ['Defensor', 'Guardião']);
});

test('esotérico com um encanto: Majestoso pede outro encanto e não cabe', async () => {
  assert.deepEqual(await encantos('esoterico', 1, ['Majestoso', 'Khalmyrita']), ['Khalmyrita']);
});

test('esotérico: khalmyrita e nímbico não caem juntos', async () => {
  assert.deepEqual(await encantos('esoterico', 2, ['Khalmyrita', 'Nímbico', 'Majestoso']), ['Khalmyrita', 'Majestoso']);
});

test('esotérico: Majestoso e Implacável podem ser o "outro encanto" um do outro', async () => {
  assert.deepEqual(await encantos('esoterico', 2, ['Majestoso', 'Implacável']), ['Majestoso', 'Implacável']);
});

test('esotérico: contido e pulverizante não caem juntos', async () => {
  assert.deepEqual(await encantos('esoterico', 2, ['Contido', 'Pulverizante', 'Frugal']), ['Contido', 'Frugal']);
});

/* ─── Milhares de rolagens aleatórias: nada proibido sai ─────────────────── */

const regras = await import('../../scripts/tesouros/regras-melhorias.mjs');

function confere(chaves, { preRequisitos, exclusoes, pedemOutro = [] }, contexto) {
  assert.equal(new Set(chaves).size, chaves.length, `repetida em ${contexto}: ${chaves}`);
  for (const [a, b] of exclusoes) {
    assert.ok(!(chaves.includes(a) && chaves.includes(b)), `${a} + ${b} juntas em ${contexto}`);
  }
  for (const k of chaves) {
    const req = preRequisitos[k];
    if (req) assert.ok(req.some((r) => chaves.includes(r)), `${k} sem pré-requisito em ${contexto}: ${chaves}`);
    if (pedemOutro.includes(k)) assert.ok(chaves.length > 1, `${k} sozinho em ${contexto}`);
  }
}

const sessaoAleatoria = { async d(dado) { return { total: 1 + Math.floor(Math.random() * dado) }; } };

test('3000 itens superiores e 3000 mágicos sorteados respeitam todas as regras', async () => {
  const regrasMelhorias = { preRequisitos: regras.PRE_REQUISITOS, exclusoes: regras.EXCLUSOES_MELHORIAS };
  const regrasEncantos = {
    preRequisitos: regras.PRE_REQUISITOS_ENCANTOS, exclusoes: regras.EXCLUSOES_ENCANTOS,
    pedemOutro: regras.PEDEM_OUTRO_ENCANTO
  };
  for (let i = 0; i < 1000; i++) {
    for (const categoria of ['arma', 'armadura-escudo', 'esoterico']) {
      const vagas = 1 + (i % 4);
      const item = { ehEscudo: i % 2 === 0 };
      const m = await resolverSuperior(sessaoAleatoria, vagas, categoria, item);
      confere(m.map((x) => x.chave), regrasMelhorias, `${categoria} superior (${vagas})`);
      const e = await resolverEncantos(sessaoAleatoria, vagas, categoria, item);
      if (e.encantos) confere(e.encantos.map((x) => x.chave), regrasEncantos, `${categoria} mágico (${vagas})`);
    }
  }
});

/* ─── Material especial e item específico ────────────────────────────────── */

test('um item não recebe um segundo material especial', async () => {
  const material = entradasResolvidas('materiaisEspeciais')[0];
  const me = dado('melhoria', 'arma', 'Material especial');
  // Material especial (+ o d6 do material), outro Material especial (rola de novo), Cruel
  const sessao = sessaoForcada([me, material.min, me, dado('melhoria', 'arma', 'Cruel')]);
  const r = await resolverSuperior(sessao, 2, 'arma', { ehEscudo: false });
  assert.equal(sessao.fila.length, 0);
  assert.deepEqual(r.map((m) => m.nome), ['Material especial', 'Cruel']);
  assert.equal(r[0].material.nome, material.nome);
});

test('"Item específico" descarta os encantos já rolados: o item vem só com os próprios', async () => {
  for (const [categoria, tabela] of [['arma', 'armaEspecifica'], ['armadura-escudo', 'armaduraEscudoEspecifico'], ['esoterico', 'esotericoEspecifico']]) {
    const redirect = entradasResolvidas(TABELA.encanto[categoria]).find((e) => e.tipo === 'redirect');
    const primeiro = entradasResolvidas(TABELA.encanto[categoria]).find((e) => e.tipo !== 'redirect' && !e.conta2);
    // Um encanto comum primeiro, depois cai "Item específico"
    const sessao = sessaoForcada([primeiro.min, redirect.min]);
    const r = await resolverEncantos(sessao, 3, categoria, { ehEscudo: categoria === 'armadura-escudo' });
    assert.equal(sessao.fila.length, 0);
    assert.deepEqual(r, { redirect: tabela }, `${categoria}: o encanto rolado antes não pode sobrar`);
  }
});
