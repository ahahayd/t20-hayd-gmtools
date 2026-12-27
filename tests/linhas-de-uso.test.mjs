import test from 'node:test';
import assert from 'node:assert/strict';
import { arrumarLinha, nomeAntigoDaMagia } from '../scripts/linhas-de-uso.mjs';

const junto = (...a) => { const r = arrumarLinha(...a); return `${r.rotulo}${r.texto}`; };

test('efeito sem descrição não fica com os dois-pontos sobrando', () => {
  assert.equal(junto('Flanqueando:', '', 'Montante'), 'Flanqueando');
});

test('descrição que já começa pelo nome não repete o nome', () => {
  assert.equal(junto('Esgrima Élfica:', 'Esgrima Élfica: +1 em testes de ataque com espadas', 'Montante'), 'Esgrima Élfica: +1 em testes de ataque com espadas');
  assert.equal(junto('Ataque Poderoso:', 'Você sofre -2 no ataque', 'Montante'), 'Ataque Poderoso: Você sofre -2 no ataque');
});

test('nome que é começo de outra palavra não é cortado', () => {
  assert.equal(junto('Fúria:', 'Fúria Divina dá +2', 'Machado'), 'Fúria: Fúria Divina dá +2');
});

test('aprimoramento da própria magia fica só com o texto', () => {
  assert.equal(junto('Bola de Fogo:', 'aumenta o dano em +2d6', 'Bola de Fogo'), 'aumenta o dano em +2d6');
});

test('melhoria e encanto aparecem pelo nome, não pelo tipo', () => {
  assert.equal(junto('Melhoria:', 'Precisa: +1 na margem de ameaça', 'Montante'), 'Precisa: +1 na margem de ameaça');
  assert.equal(junto('Material Especial:', 'Aço-rubi: ignora redução', 'Montante'), 'Aço-rubi: ignora redução');
  assert.equal(junto('Encanto:', 'sem nome próprio', 'Montante'), 'sem nome próprio');
});

test('nome numerado na ficha: vale o nome escrito na descrição, sem o prefixo', () => {
  assert.equal(junto('Lv2 - Infusão Distante:', 'Infusão Distante: ao usar uma poção', 'Bomba'), 'Infusão Distante: ao usar uma poção');
  assert.equal(junto('Origem (atlas) - Estudante do Colégio Real:', 'Estudante do Colégio Real: +2 PV por dado.', 'Bomba'), 'Estudante do Colégio Real: +2 PV por dado.');
  assert.equal(junto('2 - Sangue dos Inimigos:', 'Sangue dos Inimigos', 'Machado'), 'Sangue dos Inimigos');
  assert.equal(junto('C - Ataque Poderoso:', 'Ataque poderoso', 'Machado'), 'Ataque poderoso');
  assert.equal(junto('Lv 7- Agite Antes de Usar:', 'Agite Antes de Usar (1d4).', 'Bomba'), 'Agite Antes de Usar (1d4).');
});

test('descrição que é só um pedaço do nome aparece uma vez', () => {
  assert.equal(junto('Espada Justiceira Piorada:', 'Espada Justiceira', 'Machado'), 'Espada Justiceira');
  assert.equal(junto('Combinação: Boca do Estômago:', 'Contagem 0: +0 no dano.', 'Garra'), 'Combinação: Boca do Estômago: Contagem 0: +0 no dano.');
});

test('poder agrupado pelo livro: o texto que repete o nome sem o grupo não aparece dobrado', () => {
  assert.equal(junto('Combinação: Esquiva Técnica:', 'Esquiva Técnica: +5 no ataque.', 'Ataque desarmado'), 'Esquiva Técnica: +5 no ataque.');
  assert.equal(junto('Combinação: Um-Dois:', 'Contagem 0: sem bônus.', 'Ataque desarmado'), 'Combinação: Um-Dois: Contagem 0: sem bônus.');
});

test('magia rebatizada: o nome antigo dos aprimoramentos não volta em cada linha', () => {
  const ap = (name) => ({ name, system: { onuse: true } });
  assert.equal(nomeAntigoDaMagia({ type: 'magia', effects: [ap('Bola de Fogo'), ap('Bola de Fogo')] }), 'Bola de Fogo');
  assert.equal(nomeAntigoDaMagia({ type: 'magia', effects: [ap('Bola de Fogo'), ap('Magia Acelerada')] }), '');
  assert.equal(nomeAntigoDaMagia({ type: 'magia', effects: [ap('Arcano de Batalha')] }), '');
  assert.equal(nomeAntigoDaMagia({ type: 'poder', effects: [ap('Fúria'), ap('Fúria')] }), '');
});
