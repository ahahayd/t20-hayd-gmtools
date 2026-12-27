import test from "node:test";
import assert from "node:assert/strict";
import { mesmoItem } from "../scripts/mesmo-item.mjs";

const espada = (mais = {}) => ({
  type: "arma", name: "Espada longa", system: { qtd: 1, equipado: 0, carregado: true, criticoM: 19, tags: [] }, effects: [], flags: {}, ...mais
});

test("quantidade, equipar e guardar não separam a pilha", () => {
  assert.ok(mesmoItem(espada(), espada({ system: { qtd: 7, equipado: 2, equipado2: { slot: 1, type: "hand" }, carregado: false, criticoM: 19 } })));
});

test("campo vazio vale o mesmo que campo ausente", () => {
  assert.ok(mesmoItem(espada(), espada({ flags: { "t20-hayd-itens": { encantos: [], condicao: "" } } })));
});

test("encanto, melhoria e condição separam peças de mesmo nome", () => {
  assert.ok(!mesmoItem(espada(), espada({ flags: { "t20-hayd-itens": { encantos: [{ id: "corrosiva" }] } } })));
  assert.ok(!mesmoItem(espada(), espada({ flags: { "t20-hayd-itens": { condicao: "quebrado" } } })));
  assert.ok(!mesmoItem(espada(), espada({ flags: { "t20-hayd-loja": { aprimoramentos: { lista: ["cruel"] } } } })));
});

test("texto ou efeito diferente separa", () => {
  const carta = (t) => ({ type: "tesouro", name: "Carta", system: { qtd: 1, description: { value: t } } });
  assert.ok(!mesmoItem(carta("Do barão"), carta("Da rainha")));
  assert.ok(!mesmoItem(espada(), espada({ effects: [{ name: "Bênção", changes: [{ key: "a", value: "1" }] }] })));
});

test("a ordem das chaves e o id do efeito não contam", () => {
  const a = espada({ effects: [{ _id: "1", name: "X", origin: "a", changes: [{ key: "k", value: "2" }] }] });
  const b = espada({ effects: [{ _id: "2", changes: [{ value: "2", key: "k" }], name: "X", origin: "b" }] });
  assert.ok(mesmoItem(a, b));
});
