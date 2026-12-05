/**
 * Pratos especiais: Livro Básico (p. 162), Heróis de Arton (Tabela 4-8 da
 * Culinária Avançada, pp. 306-309, e os do equipamento, p. 235), Ameaças de
 * Arton (p. 397) e os pratos divinos do Deuses de Arton (pp. 52-53). Cada prato traz o benefício em efeitos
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
 *  - pericias { valor }             (todos os testes de perícia)
 *  - periciasAtr { chave, valor }    (perícias de um atributo: 'sab'...)
 *  - texto { texto, escolha? }       (efeito que o módulo só descreve;
 *                                     `escolha: 'habilidade'` pergunta qual
 *                                     habilidade na hora de comer). Números
 *                                     que crescem com o +N numérico das
 *                                     melhorias vão marcados no texto:
 *                                     {n:5} bônus fixo (+1 por +1), {d:1d6}
 *                                     dado (+1 dado por +1) e {m:3} metros
 *                                     (+1,5m por +1). Sem marca, não muda:
 *                                     custo e redução de PM nunca crescem.
 */

const P = (id, nome, efeitos, ingredientes, custo, cd, preco) => ({ id, nome, efeitos, ingredientes, custo, cd, preco, fonte: 'HdA' });

export const PRATOS = [
  P('assado', 'Assado de carnes', [{ tipo: 'dano', alvo: 'cac', valor: 2 }], ['Carne', 'Carne de caça', 'Porco'], 56, 25, 60),
  P('balinhas', 'Balinhas', [{ tipo: 'dano', alvo: 'mag', valor: 2 }], ['Açúcar das fadas', 'Fruta'], 53, 25, 60),
  P('banquete', 'Banquete dos heróis', [{ tipo: 'atributo', valor: 1 }], ['Carne de caça', 'Ovo de monstro', 'Avelã de Norba'], 82, 30, 150),
  P('batata', 'Batata valkariana', [{ tipo: 'dado', dado: '1d6', texto: 'em um teste à escolha até o fim do dia' }], ['Óleo', 'Legume'], 4, 15, 2),
  P('boloCenoura', 'Bolo de cenoura', [{ tipo: 'pericia', chave: 'perc', valor: 2 }], ['Farinha', 'Fruta', 'Óleo'], 7, 20, 4),
  P('boloPanteao', 'Bolo do Panteão', [{ tipo: 'texto', texto: 'O custo de uma habilidade à escolha diminui em −1 PM (mínimo 1).', escolha: 'habilidade' }], ['Açúcar das fadas', 'Avelã de Norba', 'Farinha', 'Gorad'], 121, 30, 200),
  P('ensopado', 'Ensopado reforçado', [{ tipo: 'pvTemp', valor: 20 }, { tipo: 'deslocamento', valor: -3 }], ['Fruta', 'Porco', 'Verdura'], 12, 20, 12),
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
  P('pratoAventureiro', 'Prato do aventureiro', [{ tipo: 'texto', texto: 'Na próxima noite de sono, +{n:1} PV recuperado(s) por nível.' }], ['Ave', 'Legume'], 5, 15, 2),
  P('saladaSalistick', 'Salada de Salistick', [{ tipo: 'deslocamento', valor: 1.5 }], ['Ave', 'Fruta', 'Legume'], 8, 20, 4),
  P('saladaElfica', 'Salada élfica', [{ tipo: 'ataque', alvo: 'ad', valor: 1 }], ['Fruta', 'Legume', 'Verdura'], 5, 20, 4),
  P('saladaImperial', 'Salada imperial', [{ tipo: 'pericia', chave: 'inic', valor: 2 }], ['Porco', 'Queijo', 'Verdura'], 15, 20, 6),
  P('sashimi', 'Sashimi', [{ tipo: 'dano', alvo: 'ad', valor: 2 }], ['Peixe', 'Molho tamuraniano'], 37, 25, 60),
  P('sopaCogumelos', 'Sopa de cogumelos', [{ tipo: 'pericia', chave: 'mist', valor: 2 }], ['Cogumelo', 'Legume', 'Verdura'], 7, 20, 6),
  P('sopaPeixe', 'Sopa de peixe', [{ tipo: 'texto', texto: 'Na próxima noite de sono, +{n:1} PM recuperado(s) por nível.' }], ['Verdura', 'Peixe'], 8, 15, 3),
  P('tortaMaca', 'Torta de maçã', [{ tipo: 'texto', texto: 'Resistência a veneno +{n:5}.' }], ['Farinha', 'Fruta'], 4, 20, 2)
];

/**
 * Fonte de cada prato. Os da Tabela 4-8 (Heróis de Arton, pp. 306-307) são
 * da regra opcional de Culinária Avançada, menos os cinco que também estão
 * no Livro Básico (p. 162): estes existem nas duas regras. Na regra básica,
 * vale o preço do Livro Básico.
 */
const DO_LIVRO_BASICO = { batata: 2, goradQuente: 18, macarrao: 6, pratoAventureiro: 1, sopaPeixe: 1 };
for (const prato of PRATOS) {
  if (prato.id in DO_LIVRO_BASICO) {
    prato.fonte = 'LB';
    prato.precoBasico = DO_LIVRO_BASICO[prato.id];
  } else {
    prato.avancada = true;
  }
}

/** Pratos fora da Tabela 4-8: sem receita própria, usam a regra básica (CD 15). */
const N = (id, nome, efeitos, preco, fonte, extra = {}) => ({ id, nome, efeitos, ingredientes: [], preco, fonte, ...extra });
const divino = (id, nome, texto, preco, deus) => N(id, nome, [{ tipo: 'texto', texto }], preco, 'DdA', { deus });

PRATOS.push(
  // Heróis de Arton, p. 235 (equipamento, fora da regra opcional).
  N('bagaCeleste', 'Baga celeste cozida', [{ tipo: 'texto', texto: 'Todo dano de queda que você sofre é reduzido em −{d:1d6}.' }], 15, 'HdA'),
  N('cozidoPimenta', 'Cozido de pimenta', [{ tipo: 'pericia', chave: 'fort', valor: 1 }], 10, 'HdA'),
  N('manjarSombras', 'Manjar de sombras', [{ tipo: 'texto', texto: 'Você ignora os próximos {n:10} pontos de dano de trevas que sofrer.' }], 20, 'HdA'),

  // Ameaças de Arton, p. 397.
  N('banqueteCanceronte', 'Banquete de canceronte', [{ tipo: 'texto', texto: '1d4+{n:1} dados de auxílio (d4; d6 se preparado por alguém com Mestre Cuca). Ao fazer um teste de perícia, gaste um e some o resultado.' }], 36, 'AdA'),
  N('cocAuTriz', 'Coc-au-triz', [{ tipo: 'texto', texto: 'O custo de uma habilidade à escolha diminui em −1 PM.', escolha: 'habilidade' }], 54, 'AdA'),
  N('cozidoSerpe', 'Cozido de serpe', [{ tipo: 'pericias', valor: 1 }], 12, 'AdA', {
    nota: 'Preparo é um teste estendido de Ofício (cozinheiro) CD 20: 3 sucessos antes de 3 falhas. Na falha, quem cozinha é envenenado (1d12 PV por rodada por 3 rodadas; Fortitude CD 20 reduz para 1 rodada).',
    cdBasica: 20
  }),
  N('gorloggEnsopado', 'Gorlogg ensopado', [{ tipo: 'texto', texto: 'Na próxima noite de sono, +{n:1} PV e +{n:1} PM recuperados por nível.' }], 6, 'AdA'),
  N('omeleteMonstruosa', 'Omelete monstruosa', [{ tipo: 'dano', alvo: 'geral', valor: 2 }, { tipo: 'periciasAtr', chave: 'sab', valor: -2 }], 3, 'AdA', {
    nota: 'Feita com ovos de dragão, vira +5 e −5 (e uma dragoa furiosa vem atrás).'
  }),
  N('sashimiKraken', 'Sashimi de kraken', [{ tipo: 'pericia', chave: 'dipl', valor: 2 }, { tipo: 'pmTemp', valor: 5 }], 60, 'AdA'),

  // Deuses de Arton, pp. 52-53: pratos divinos, só devotos do deus preparam.
  divino('abracoNoite', 'Abraço da noite', 'Até o fim do dia, pode usar Carícia Sombria uma vez (se já tem o poder, uma vez causando {d:4d6} de trevas em vez de 2d6). Mortos-vivos também recebem o benefício.', 3, 'Tenebra'),
  divino('assadoEntranhas', 'Assado de entranhas', 'Uma vez até o fim do dia, +{n:1} nas rolagens de dano com armas corpo a corpo por uma cena. Pode ser fabricado com Sobrevivência.', 2, 'Megalokk'),
  divino('bencaoMares', 'Bênção dos mares', 'Uma vez até o fim do dia, deslocamento de natação igual ao seu deslocamento por uma cena (se já tem, +{m:3} nele).', 4, 'Oceano'),
  divino('bolinhoJade', 'Bolinho de jade', 'Até o fim do dia, pode usar Kiai Divino uma vez (se já tem o poder, uma vez sem pagar PM).', 4, 'Lin-Wu'),
  divino('bombasSaber', 'Bombas de saber', 'Uma vez até o fim do dia, ao fazer um teste de perícia, recebe os benefícios de ser treinado nela.', 4, 'Tanna-Toh'),
  divino('caldoLena', 'Caldo de Lena', 'Quando recebe cura mágica de luz, recupera +{n:2} PV.', 3, 'Lena'),
  divino('coragemSangue', 'Coragem de sangue', 'Uma vez até o fim do dia, ao fazer a ação agredir, pode executar um ataque extra.', 4, 'Arsenal'),
  divino('deleiteMagico', 'Deleite mágico', 'Escolha uma magia de 1º círculo: até o fim do dia, pode lançá-la uma vez, sem aprimoramentos, por 2 PM (atributo-chave Sabedoria).', 18, 'Wynna'),
  divino('frescorNimb', 'Frescor de Nimb', 'Sorteie um deus: você recebe o benefício do prato divino dele (se sair Nimb, role de novo duas vezes, repetindo sempre que sair Nimb).', 1, 'Nimb'),
  divino('joiaDeserto', 'Joia do deserto', 'Uma vez até o fim do dia, uma arma corpo a corpo de corte empunhada se cobre de chamas: +{d:1d6} de fogo (+{d:2d6} contra mortos-vivos) até acertar três ataques ou o fim da cena.', 5, 'Azgher'),
  divino('justosKhalmyr', 'Justos de Khalmyr', 'Até o fim do dia, ao fazer um teste de perícia, pode gastar o efeito para escolher 10 nele.', 2, 'Khalmyr'),
  divino('justosVirtuosos', 'Justos virtuosos', 'Uma vez no dia, quando um inimigo em alcance curto usa uma habilidade, você pode ser afetado por ela como se fosse aliado dele (se aplicável).', 6, 'Sszzaas'),
  divino('manjarPaz', 'Manjar da paz', 'Uma vez no dia, quando uma criatura em alcance curto faz um ataque, ela rola dois dados e usa o pior.', 7, 'Marah'),
  divino('ouroDragao', 'Ouro de dragão', 'Uma vez até o fim do dia, +{n:1} em testes de ataque por uma cena.', 6, 'Kallyadranoch'),
  divino('ovosRaposa', 'Ovos de raposa', 'Uma vez no dia, pode rolar de novo um teste de Enganação ou Ladinagem recém-feito.', 3, 'Hyninn'),
  divino('paoThwor', 'Pão de Thwor', 'Uma vez até o fim do dia, ao fazer um teste de Fortitude ou de perícia baseada em Força, pode rolá-lo de novo.', 1, 'Thwor'),
  divino('presenteTerra', 'Presente da terra', 'Uma vez até o fim do dia, pode rolar de novo um teste de Adestramento ou Sobrevivência recém-feito. Pode ser fabricado com Sobrevivência.', 3, 'Allihanna'),
  divino('renascerGentil', 'Renascer gentil', 'A primeira vez até o fim do dia em que seus PV cairiam a 0 ou menos por dano, ficam em 1.', 30, 'Thyatis'),
  divino('sufleRubro', 'Suflê rubro', 'No início de cada cena de ação, role 1d6: ímpar, fica fascinado na primeira rodada; par, +{n:5} num teste de perícia à escolha até o fim do seu próximo turno.', 3, 'Aharadak'),
  divino('tesouroValkaria', 'Tesouro de Valkaria', 'Uma vez no dia, +{n:5} em um teste de resistência contra efeitos de movimento.', 2, 'Valkaria')
);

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
  tortaMaca: 'fruit/apple-ripe-red.webp',
  bagaCeleste: 'fruit/blueberry-cluster-blue.webp',
  cozidoPimenta: 'fruit/chili-fresno-pepper-red.webp',
  manjarSombras: 'food/preserves-jam-jelly-jar-brown-red.webp',
  banqueteCanceronte: 'food/plate-lobster-red.webp',
  cocAuTriz: 'eggs/egg-nest-pink.webp',
  cozidoSerpe: 'food/soup-broth-bowl-wooden-yellow.webp',
  gorloggEnsopado: 'food/bowl-stew-tofu-potato-red.webp',
  omeleteMonstruosa: 'eggs/egg-spiked-brown.webp',
  sashimiKraken: 'food/soup-tentacle-blue-yellow.webp',
  abracoNoite: 'food/candy-pattie-pink-white.webp',
  assadoEntranhas: 'food/cooked-ribs-rack-glazed-bones-brown-white.webp',
  bencaoMares: 'food/plate-fish-grilled-brown.webp',
  bolinhoJade: 'food/bowl-salad-green.webp',
  bombasSaber: 'food/bread-toast-tan.webp',
  caldoLena: 'food/soup-broth-bowl-wooden-yellow.webp',
  coragemSangue: 'food/cooked-kebab-meat-skewer-red.webp',
  deleiteMagico: 'food/cheese-round-glowing-yellow.webp',
  frescorNimb: 'food/candy-taffy-blue-white.webp',
  joiaDeserto: 'fruit/date-ripe-red-green.webp',
  justosKhalmyr: 'food/cheese-cube-gold.webp',
  justosVirtuosos: 'food/cheese-cube-orange.webp',
  manjarPaz: 'food/berries-ration-round-red.webp',
  ouroDragao: 'food/honey-beehive-brown.webp',
  ovosRaposa: 'eggs/egg-speckled-tan.webp',
  paoThwor: 'food/bread-toast-tan.webp',
  presenteTerra: 'food/dried-fruit-candy-brown.webp',
  renascerGentil: 'food/salt-seasoning-spice-pink.webp',
  sufleRubro: 'fruit/dragonfruit-cut-red-white.webp',
  tesouroValkaria: 'food/bowl-ribs-meat-rice-mash-brown-white.webp'
};
for (const prato of PRATOS) prato.icone = ICONES[prato.id] ? `icons/consumables/${ICONES[prato.id]}` : ICONE_PADRAO;

/** Tabela 4-7: ingredientes e preços (HdA p. 305). */
export const INGREDIENTES = {
  'Açúcar das fadas': 50, Ave: 4, 'Avelã de Norba': 40, Carne: 16, 'Carne de caça': 32, Cereal: 1, Cogumelo: 5,
  Especiarias: 100, Farinha: 1, Fruta: 3, Gorad: 30, Legume: 1, Leite: 1, 'Molho tamuraniano': 30, Óleo: 3,
  'Ovo de monstro': 50, Peixe: 7, Porco: 8, Queijo: 6, Verdura: 1
};

/** Ícone de cada ingrediente na Feira e no item que vai para a ficha (ícones do Foundry). */
const ICONES_INGREDIENTE = {
  'Açúcar das fadas': 'commodities/gems/powder-raw-white.webp',
  Ave: 'consumables/meat/chicken-breast-raw-pink.webp',
  'Avelã de Norba': 'consumables/nuts/hazelnuts-group-orange.webp',
  Carne: 'consumables/meat/steak-raw-red-pink.webp',
  'Carne de caça': 'consumables/meat/hock-leg-red-brown.webp',
  Cereal: 'consumables/grains/wheat-gold.webp',
  Cogumelo: 'consumables/mushrooms/bell-shiitake-brown.webp',
  Especiarias: 'consumables/food/spice-anise-pod.webp',
  Farinha: 'consumables/grains/sack-rice-flour-brown.webp',
  Fruta: 'consumables/fruit/apple-ripe-red.webp',
  Gorad: 'consumables/food/dried-fruit-candy-brown.webp',
  Legume: 'consumables/vegetable/root-carrot-orange.webp',
  Leite: 'consumables/drinks/water-jug-clay-brown.webp',
  'Molho tamuraniano': 'consumables/drinks/alcohol-jug-spirits-brown.webp',
  Óleo: 'consumables/drinks/alcohol-spirits-bottle-green.webp',
  'Ovo de monstro': 'consumables/eggs/egg-speckled-green.webp',
  Peixe: 'consumables/meat/fish-whole-blue.webp',
  Porco: 'consumables/meat/side-pork-fat-skin-pink.webp',
  Queijo: 'consumables/food/cheese-wheel-round-yellow.webp',
  Verdura: 'consumables/vegetable/cabbage-head-leafy-green.webp'
};
export const iconeDoIngrediente = (nome) => (ICONES_INGREDIENTE[nome] ? `icons/${ICONES_INGREDIENTE[nome]}` : ICONE_PADRAO);

/** Cada ingrediente ocupa 0,5 espaço (HdA p. 305). */
export const ESPACOS_INGREDIENTE = 0.5;

/**
 * Melhorias do cozinheiro (e do comensal). `numerico` soma ao bônus numérico,
 * `temporarios` multiplica PV/PM temporários, `cd` soma à CD, `custo` ao custo.
 * `ingredientes` é o que a melhoria gasta do inventário (o resto do custo sai
 * em T$).
 */
export const MELHORIAS = [
  { id: 'tempero', avancada: true, nome: 'Tempero especial', fonte: 'HdA p. 308', numerico: 1, temporarios: 1.5, cd: 5, custo: 100, ingredientes: ['Especiarias'], dica: 'Uma porção de especiarias: +1 nos bônus numéricos (e em dados) e +50% nos PV/PM temporários. CD +5.' },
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
