/**
 * Pratos especiais (Heróis de Arton, Tabela 4-8, pp. 306-309; os do Livro
 * Básico, p. 162, também estão aqui). Cada prato traz o benefício em efeitos
 * estruturados, para o módulo montar o efeito ativo e aplicar as melhorias.
 *
 * Tipos de efeito:
 *  - dano { alvo: 'cac'|'ad'|'mag', valor }
 *  - pericia { chave, valor }        (perícia do sistema: perc, vont, dipl...)
 *  - ataque { alvo: 'cac'|'ad', valor }
 *  - resistencia { valor }           (todos os testes de resistência)
 *  - defesa { valor }
 *  - pvTemp { valor } / pmTemp { valor }
 *  - deslocamento { valor }          (em metros)
 *  - atributo { valor, chave? }      (soma em atributos.X.bonus, que não
 *                                     mexe em PV/PM; sem `chave`, quem come
 *                                     escolhe na hora de clicar em Comer)
 *  - dado { dado, texto, alvos? }    (bônus em dado num tipo de teste; com
 *                                     `alvos`, entra nas perícias desses
 *                                     atributos; sem, o módulo só descreve)
 *  - texto { texto, escolha? }       (efeito que o módulo só descreve;
 *                                     `escolha: 'habilidade'` pergunta qual
 *                                     habilidade na hora de comer)
 */

const P = (id, nome, efeitos, ingredientes, custo, cd, preco) => ({ id, nome, efeitos, ingredientes, custo, cd, preco, fonte: 'HdA' });

export const PRATOS = [
  P('assado', 'Assado de carnes', [{ tipo: 'dano', alvo: 'cac', valor: 2 }], ['Carne', 'Carne de caça', 'Porco'], 56, 25, 60),
  P('balinhas', 'Balinhas', [{ tipo: 'dano', alvo: 'mag', valor: 2 }], ['Açúcar das fadas', 'Fruta'], 53, 25, 60),
  P('banquete', 'Banquete dos heróis', [{ tipo: 'atributo', valor: 1 }], ['Carne de caça', 'Ovo de monstro', 'Avelã de Norba'], 82, 30, 150),
  P('batata', 'Batata valkariana', [{ tipo: 'dado', dado: '1d6', texto: 'em um teste à escolha até o fim do dia' }], ['Óleo', 'Legume'], 4, 15, 2),
  P('boloCenoura', 'Bolo de cenoura', [{ tipo: 'pericia', chave: 'perc', valor: 2 }], ['Farinha', 'Fruta', 'Óleo'], 7, 20, 4),
  P('boloPanteao', 'Bolo do Panteão', [{ tipo: 'texto', texto: 'O custo de uma habilidade à escolha diminui em −1 PM (mínimo 1).', escolha: 'habilidade' }], ['Açúcar das fadas', 'Avelã de Norba', 'Farinha', 'Gorad'], 121, 30, 200),
  P('ensopado', 'Ensopado reforçado', [{ tipo: 'pvTemp', valor: 20 }, { tipo: 'deslocamento', valor: -1.5 }], ['Fruta', 'Porco', 'Verdura'], 12, 20, 12),
  P('estrogonofe', 'Estrogonofe', [{ tipo: 'pericia', chave: 'vont', valor: 2 }], ['Carne', 'Cogumelo', 'Leite'], 22, 20, 18),
  P('futomaki', 'Futomaki', [{ tipo: 'pericia', chave: 'dipl', valor: 2 }], ['Cereal', 'Peixe'], 8, 20, 12),
  P('goradQuente', 'Gorad quente', [{ tipo: 'pmTemp', valor: 2 }], ['Gorad', 'Leite'], 31, 25, 18),
  P('gorvela', 'Gorvelã', [{ tipo: 'pmTemp', valor: 5 }], ['Gorad', 'Avelã de Norba'], 70, 30, 90),
  P('javali', 'Javali do Bosque Enevoado', [{ tipo: 'defesa', valor: 2 }], ['Carne de caça', 'Cogumelo', 'Farinha'], 38, 20, 60),
  P('macarrao', 'Macarrão de Yuvalin', [{ tipo: 'pvTemp', valor: 5 }], ['Farinha', 'Leite', 'Porco'], 10, 20, 6),
  P('manjar', 'Manjar dos titãs', [{ tipo: 'dado', dado: '1d4', texto: 'em testes de perícias de Força, Destreza ou Constituição', alvos: ['for', 'des', 'con'] }], ['Avelã de Norba', 'Farinha', 'Ovo de monstro'], 91, 30, 150),
  P('ovoFrito', 'Ovo de monstro frito', [{ tipo: 'pvTemp', valor: 10 }], ['Ovo de monstro', 'Óleo'], 53, 25, 30),
  P('paoQueijo', 'Pão de queijo', [{ tipo: 'pericia', chave: 'fort', valor: 2 }], ['Farinha', 'Queijo'], 7, 20, 10),
  P('pavao', 'Pavão celestial', [{ tipo: 'dado', dado: '1d4', texto: 'em testes de perícias de Inteligência, Sabedoria ou Carisma', alvos: ['int', 'sab', 'car'] }], ['Açúcar das fadas', 'Carne de caça', 'Fruta'], 85, 30, 150),
  P('pizza', 'Pizza', [{ tipo: 'resistencia', valor: 1 }], ['Farinha', 'Fruta', 'Queijo'], 10, 20, 6),
  P('porco', 'Porco deheoni', [{ tipo: 'ataque', alvo: 'cac', valor: 1 }], ['Porco', 'Fruta', 'Legume'], 12, 20, 36),
  P('pratoAventureiro', 'Prato do aventureiro', [{ tipo: 'texto', texto: 'Na próxima noite de sono, +1 PV recuperado por nível.' }], ['Ave', 'Legume'], 5, 15, 2),
  P('saladaSalistick', 'Salada de Salistick', [{ tipo: 'deslocamento', valor: 1.5 }], ['Ave', 'Fruta', 'Legume'], 8, 20, 4),
  P('saladaElfica', 'Salada élfica', [{ tipo: 'ataque', alvo: 'ad', valor: 1 }], ['Fruta', 'Legume', 'Verdura'], 5, 20, 4),
  P('saladaImperial', 'Salada imperial', [{ tipo: 'pericia', chave: 'inic', valor: 2 }], ['Porco', 'Queijo', 'Verdura'], 15, 20, 6),
  P('sashimi', 'Sashimi', [{ tipo: 'dano', alvo: 'ad', valor: 2 }], ['Peixe', 'Molho tamuraniano'], 37, 25, 60),
  P('sopaCogumelos', 'Sopa de cogumelos', [{ tipo: 'pericia', chave: 'mist', valor: 2 }], ['Cogumelo', 'Legume', 'Verdura'], 7, 20, 6),
  P('sopaPeixe', 'Sopa de peixe', [{ tipo: 'texto', texto: 'Na próxima noite de sono, +1 PM recuperado por nível.' }], ['Verdura', 'Peixe'], 8, 15, 3),
  P('tortaMaca', 'Torta de maçã', [{ tipo: 'texto', texto: 'Resistência a veneno +5.' }], ['Farinha', 'Fruta'], 4, 20, 2)
];

/** Ícones de comida que vêm com o Foundry (public/icons/consumables). */
export const ICONE_PADRAO = 'icons/consumables/food/pot-soup-white.webp';
const ICONES = {
  assado: 'food/plate-steak-grilled-brown-green.webp',
  balinhas: 'food/candy-taffy-blue-white.webp',
  banquete: 'food/chicken-bird-cooked.webp',
  batata: 'vegetable/root-potato-brown.webp',
  boloCenoura: 'vegetable/root-carrot-orange.webp',
  boloPanteao: 'grains/bread-loaf-glowing-tan.webp',
  ensopado: 'food/bowl-stew-brown.webp',
  estrogonofe: 'food/plate-chicken-grilled-mushroom-brown.webp',
  futomaki: 'meat/fish-raw-bowl-wooden-green-purple.webp',
  goradQuente: 'drinks/coconut-fruit-milk.webp',
  gorvela: 'food/dried-fruit-candy-brown.webp',
  javali: 'food/shank-meat-bone-glazed-brown.webp',
  macarrao: 'food/plate-pasta-noodles-white-red.webp',
  manjar: 'food/berries-cream-bowl-mint-red.webp',
  ovoFrito: 'eggs/egg-broken-yolk-yellow.webp',
  paoQueijo: 'grains/bread-loaf-boule-tan.webp',
  pavao: 'food/cooked-hock-glowing-orange.webp',
  pizza: 'food/bread-toast-tan.webp',
  porco: 'food/cooked-grilled-ham-hock-glazed-brown.webp',
  pratoAventureiro: 'food/cooked-drumstick-chicken-turkey-brown.webp',
  saladaSalistick: 'food/bowl-salad-green.webp',
  saladaElfica: 'vegetable/arugula-leafy-lettuce-green.webp',
  saladaImperial: 'vegetable/cabbage-head-leafy-green.webp',
  sashimi: 'meat/salmon-fish-fillet-pink-gray.webp',
  sopaCogumelos: 'food/bowl-stew-tofu-potato-brown.webp',
  sopaPeixe: 'food/plate-fish-bowl-bones-brown.webp',
  tortaMaca: 'fruit/apple-ripe-red.webp'
};
for (const prato of PRATOS) prato.icone = ICONES[prato.id] ? `icons/consumables/${ICONES[prato.id]}` : ICONE_PADRAO;

/** Tabela 4-7: ingredientes e preços (HdA p. 305). */
export const INGREDIENTES = {
  'Açúcar das fadas': 50, Ave: 4, 'Avelã de Norba': 40, Carne: 16, 'Carne de caça': 32, Cereal: 1, Cogumelo: 5,
  Especiarias: 100, Farinha: 1, Fruta: 3, Gorad: 30, Legume: 1, Leite: 1, 'Molho tamuraniano': 30, Óleo: 3,
  'Ovo de monstro': 50, Peixe: 7, Porco: 8, Queijo: 6, Verdura: 1
};

/**
 * Melhorias do cozinheiro (e do comensal). `numerico` soma ao bônus numérico,
 * `temporarios` multiplica PV/PM temporários, `cd` soma à CD, `custo` ao custo.
 */
export const MELHORIAS = [
  { id: 'tempero', nome: 'Tempero especial', fonte: 'HdA p. 308', numerico: 1, temporarios: 1.5, cd: 5, custo: 100, dica: 'Uma porção de especiarias: +1 nos bônus numéricos (e em dados) e +50% nos PV/PM temporários. CD +5.' },
  { id: 'mestreCuca', nome: 'Mestre Cuca (inventor)', fonte: 'LB p. 69', numerico: 1, dica: 'As comidas que você cozinha têm o bônus numérico aumentado em +1.' },
  { id: 'nucleo', grupo: 'monstruoso', nome: 'Núcleo de Temperatura (ingrediente monstruoso)', fonte: 'HdA p. 188', numerico: 1, dica: 'Os bônus numéricos e em dados do prato aumentam em +1.' },
  { id: 'chefHynne', nome: 'Chef Hynne (origem)', fonte: 'HdA p. 48', diasExtras: 1, dica: 'O benefício dura mais 1 dia.' },
  { id: 'gorad', nome: 'Cobertura de gorad (Confeiteiro)', fonte: 'HdA p. 51', custo: 10, pmPorPatamar: 2, dica: '+T$ 10: além do normal, 2 PM temporários por patamar de quem come.' },
  { id: 'carneMonstruosa', grupo: 'monstruoso', nome: 'Carne Monstruosa (ingrediente monstruoso)', fonte: 'HdA p. 188', pvPorPoder: 5, dica: '+5 PV temporários por poder da distinção Mestre Cozinheiro.' },
  { id: 'salAzul', grupo: 'monstruoso', nome: 'Sal Azul (ingrediente monstruoso)', fonte: 'HdA p. 189', pmPorPoderExtra: 1, dica: '+1 PM temporário, +1 por outro poder da distinção.' },
  { id: 'ervas', grupo: 'monstruoso', nome: 'Ervas Aromáticas (ingrediente monstruoso)', fonte: 'HdA p. 188', dadoDistincao: 'em um teste de Misticismo, Ofício, Percepção ou Vontade até o fim do dia', dica: '+1d4 (um passo a mais por outro poder da distinção).' },
  { id: 'picantes', grupo: 'monstruoso', nome: 'Especiarias Picantes (ingrediente monstruoso)', fonte: 'HdA p. 188', dadoDistincao: 'em um teste de Acrobacia, Atletismo, Iniciativa ou Reflexos até o fim do dia', dica: '+1d4 (um passo a mais por outro poder da distinção).' },
  { id: 'raizes', grupo: 'monstruoso', nome: 'Raízes Curativas (ingrediente monstruoso)', fonte: 'HdA p. 189', dadoDistincao: 'em um teste de resistência até o fim do dia', dica: '+1d4 (um passo a mais por outro poder da distinção).' }
];

/** Formas de juntar dois pratos num só. */
/**
 * Poderes que juntam pratos. Cada um permite um prato a mais no mesmo preparo,
 * e eles se acumulam (três poderes: até quatro pratos).
 */
export const COMBINACOES = [
  { id: 'as', nome: 'Ás da Cozinha (poder geral, HdA p. 309)', cdExtra: 5 },
  { id: 'modaDaCasa', nome: 'À Moda da Casa (Mestre Cozinheiro, HdA p. 188)', cdExtra: 0 },
  { id: 'abadia', nome: 'Cozinheiro da Abadia (frade, DdA p. 40)', cdExtra: 0 }
];
