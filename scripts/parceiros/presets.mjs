/**
 * Catálogo de parceiros prontos: tipos do Livro Básico, Ameaças de Arton,
 * Heróis de Arton e Deuses de Arton. Só mecânica, descrita com palavras do
 * módulo; a página de cada um está em `fonte`.
 *
 * Cada lista de três valores é [iniciante, veterano, mestre]; vazio quer dizer
 * que o parceiro ainda não dá aquilo naquele nível.
 */

import { completarParceiro } from './regras.mjs';

export const GRUPOS = ['basicos', 'montarias', 'especiais', 'familiares', 'habilidades'];
export const LIVROS = { LB: 'Livro Básico', AdA: 'Ameaças de Arton', HdA: 'Heróis de Arton', DdA: 'Deuses de Arton' };

/* ─── Imagens ────────────────────────────────────────────────────────────── */

const T20 = (nome) => `systems/tormenta20/icons/itens/gerais/${nome}.webp`;
const AMEACA = (nome) => `systems/tormenta20/icons/ameacas/${nome}.png`;
const C = (nome) => `icons/creatures/${nome}.webp`;
const E = (nome) => `icons/environment/creatures/${nome}.webp`;

/* ─── Atalhos ────────────────────────────────────────────────────────────── */

const RODADA = { periodo: 'rodada', vezes: 1 };
const TURNO = { periodo: 'turno', vezes: 1 };

const bonus = (chave, valores, extra = {}) => ({ tipo: 'bonus', chave, valores, ...extra });
const texto = (...textos) => ({ tipo: 'texto', textos: textos.length === 1 ? [textos[0], textos[0], textos[0]] : textos });

const rolagem = (onde, mudancas, extra = {}) => ({
  tipo: 'rolagem', onde,
  mudancas: Object.entries(mudancas).map(([chave, valores]) => {
    const [nome, tipo] = chave.split(':');
    return { chave: nome, valores: Array.isArray(valores) ? valores : [valores, valores, valores], ...(tipo ? { tipo } : {}) };
  }),
  ...extra
});

/** "Uma vez por rodada, +X em uma rolagem de dano corpo a corpo." */
const danoCac = (valores, extra = {}) => rolagem('cac', { [extra.elemento ? `dano:${extra.elemento}` : 'dano']: valores },
  { limite: RODADA, auto: true, ...extra });

const PODER = (id) => `Compendium.tormenta20.poderes.Item.${id}`;
const MAGIA = (id) => `Compendium.tormenta20.magias.Item.${id}`;
const PODERES = {
  'Sentidos Aguçados': PODER('QEkw59wKjXEN2IMZ'),
  Oportunismo: PODER('qAwrR5hdSn9WHrQf'),
  'Olhos nas Costas': PODER('v3Vruwa4uFKSL0UJ'),
  'Carga de Cavalaria': PODER('DZsqNyevug2cslNj'),
  'Rolamento Defensivo': PODER('4B7V1Vr5EXSFKTTw'),
  'Aparência Inofensiva': PODER('8lUie2yAnlqjfZdc'),
  'Sorte dos Loucos': PODER('bNv2Rufni0aDDnbI'),
  Purificação: MAGIA('m9jubp5PK3j2nCFC'),
  'Campo de Força': MAGIA('BmiLj15LQW7f76j8'),
  'Círculo da Justiça': MAGIA('Rf5JM994mdEuYBMS'),
  'Queda Suave': MAGIA('9A5LyhPsCrdowfcL'),
  'Explosão de Chamas': MAGIA('PXR8dRhDk8Z0mtck')
};

/** Poder ou magia que o parceiro deixa usar. `seTiver`: o que muda para quem já tem. */
const concede = (nome, niveis, seTiver, extra = {}) => ({
  tipo: 'poder', nome, niveis, uuid: PODERES[nome] ?? '',
  especie: PODERES[nome]?.includes('.magias.') ? 'magia' : 'poder', ...(seTiver ? { seTiver } : {}), ...extra
});

const acao = (nome, dados) => ({ tipo: 'acao', nome, niveis: [true, true, true], custo: [1, 1, 1], execucao: 'free', limite: RODADA, ...dados });

const andar = (valores, modo = 'walk') => bonus(`desloc.${modo}`, valores);
const ACAO_EXTRA = 'Ação de movimento extra por turno, só para se deslocar.';
const acaoExtra = (i, v, m) => texto(i ? ACAO_EXTRA : '', v ? ACAO_EXTRA : '', m ? (m === 2 ? 'Segunda ação de movimento extra por turno, só para se deslocar.' : ACAO_EXTRA) : '');
const TERRENO = 'Você ignora terreno difícil.';
const DERRUBAR = 'Uma vez por rodada, ao acertar um ataque corpo a corpo, pode derrubar como ação livre.';
const AGARRAR = 'Uma vez por rodada, ao acertar um ataque corpo a corpo, pode agarrar como ação livre, sem ocupar a mão. Só um inimigo agarrado por vez.';

/** Bônus só para certas manobras: linha na janela de ataque, marcada à mão. */
const manobra = (nome, valores) => rolagem('cac', { ataque: valores }, { nome });

/** Montaria: tudo o que ela dá só vale enquanto você está montado. */
const montaria = (tamanho, beneficios, extra = {}) => ({
  tipos: ['montaria'], animal: true, ...extra,
  montaria: { tamanho, pericia: 'cava', ...(extra.montaria ?? {}) },
  beneficios: beneficios.map((b) => ({ quando: 'montado', ...b }))
});

const familiar = (...beneficios) => ({ tipos: ['familiar'], semNivel: true, beneficios });
const igual = (v) => [v, v, v];

/* ─── Livro Básico: tipos de parceiro ────────────────────────────────────── */

const BASICOS = {
  adepto: {
    nome: 'Adepto', img: C('magical/humanoid-silhouette-glowing-pink'), tipos: ['adepto'], beneficios: [
      rolagem('magia', {}, { custo: ['-1', '', ''], filtro: { circulos: [1] }, auto: true, nome: 'magia de 1º círculo' }),
      rolagem('magia', {}, { custo: ['', '-1', ''], filtro: { circulos: [1, 2] }, auto: true, nome: 'magia de 1º ou 2º círculo' }),
      rolagem('magia', {}, { custo: ['', '', '-1'], filtro: { circulos: [1, 2] }, auto: true, acumula: true, nome: 'magia de 1º ou 2º círculo (cumulativo)' })
    ]
  },
  ajudante: {
    nome: 'Ajudante', img: C('magical/humanoid-silhouette-dashing-blue'), tipos: ['ajudante'],
    nota: 'Escolha as perícias no editor (menos Luta e Pontaria).', beneficios: [
      bonus('pericia.', [2, 2, 4]), bonus('pericia.', [2, 2, 4]), bonus('pericia.', ['', 2, 4])
    ]
  },
  assassino: {
    nome: 'Assassino', img: 'icons/environment/people/spearfighter.webp', tipos: ['assassino'], beneficios: [
      rolagem('arma', { dano: ['1d6', '1d6', '2d6'] }, { limite: RODADA, nome: 'Ataque Furtivo' }),
      rolagem('cac', { ataque: ['', 2, 2] }, { limite: RODADA, nome: 'flanqueando com você' })
    ]
  },
  atirador: {
    nome: 'Atirador', img: 'icons/environment/people/archer.webp', tipos: ['atirador'], beneficios: [
      rolagem('dist', { dano: ['1d6', '1d10', '2d8'] }, { limite: RODADA, auto: true })
    ]
  },
  combatente: {
    nome: 'Combatente', img: 'icons/environment/people/infantry-armored.webp', tipos: ['combatente'], beneficios: [
      bonus('ataque', [2, 3, 4]),
      acao('Ataque extra do combatente', {
        niveis: ['', '', true], custo: ['', '', 5],
        descricao: 'Ao usar a ação agredir, você faz um ataque adicional.'
      })
    ]
  },
  destruidor: {
    nome: 'Destruidor', img: C('magical/spirit-fire-orange'), tipos: ['destruidor'], beneficios: [
      acao('Rajada do destruidor', {
        formula: ['2d6', '2d6', '2d6'], tipoDano: 'fogo', alcance: 'short', efeitoTexto: '1 criatura',
        descricao: 'O parceiro ataca uma criatura com energia de um tipo à sua escolha: ácido, eletricidade, fogo ou frio.',
        opcoes: [
          { nivel: 1, custo: 1, dano: '4d6' },
          { nivel: 2, custo: 3, dano: '6d6', alcance: 'médio', area: 'esfera de 6m de raio' },
          { tipoDano: 'acido', custo: '', grupo: 'tipo' }, { tipoDano: 'eletricidade', custo: '', grupo: 'tipo' }, { tipoDano: 'frio', custo: '', grupo: 'tipo' }
        ]
      })
    ]
  },
  fortao: {
    nome: 'Fortão', img: C('magical/humanoid-giant-forest-blue'), tipos: ['fortao'], beneficios: [danoCac(['1d8', '1d12', '3d6'])]
  },
  guardiao: {
    nome: 'Guardião', img: 'icons/equipment/shield/heater-steel-worn.webp', tipos: ['guardiao'], beneficios: [
      bonus('defesa', [2, 3, 4]), bonus('resistencias', ['', '', 2])
    ]
  },
  magivocador: {
    nome: 'Magivocador', img: C('magical/spirit-fear-energy-pink'), tipos: ['magivocador'], beneficios: [
      rolagem('magia', { danoDados: [1, 1, 2], cd: ['', 1, 2] }, { auto: true })
    ]
  },
  medico: {
    nome: 'Médico', img: 'icons/environment/people/cleric-orange.webp', tipos: ['medico'], beneficios: [
      acao('Cuidados do médico', {
        formula: igual('1d8+1'), tipoDano: 'curapv', alcance: 'touch', efeitoTexto: '1 criatura adjacente',
        descricao: 'O parceiro cura uma criatura adjacente.',
        opcoes: [
          { nivel: 1, custo: 2, dano: '3d8+3' },
          { nivel: 1, custo: 2, nome: 'remove uma condição prejudicial, em vez de curar', dano: '-' },
          { nivel: 2, custo: 4, dano: '6d8+6' }
        ]
      })
    ]
  },
  perseguidor: {
    nome: 'Perseguidor', img: C('mammals/wolf-howl-moon-forest-blue'), tipos: ['perseguidor'], beneficios: [
      bonus('pericia.perc', igual(2)), bonus('pericia.sobr', igual(2)),
      concede('Sentidos Aguçados', ['', true, true]), bonus('sentido.cegas', ['', '', 1])
    ]
  },
  vigilante: {
    nome: 'Vigilante', img: C('birds/raptor-owl-flying-moon'), tipos: ['vigilante'], beneficios: [
      bonus('pericia.perc', igual(2)), bonus('pericia.inic', igual(2)),
      texto('', 'Esquiva Sobrenatural: você nunca fica surpreendido.', 'Esquiva Sobrenatural: você nunca fica surpreendido.'),
      texto('', '', 'Olhos nas Costas: você não pode ser flanqueado.')
    ]
  },
  besta: {
    nome: 'Besta de carga', fonte: 'AdA 416', img: C('mammals/livestock-cow-green'), tipos: ['carga'], animal: true, beneficios: [
      bonus('carga', [10, 15, 20])
    ]
  }
};

/* ─── Montarias ──────────────────────────────────────────────────────────── */

const gorlogg = (nome, fonte, extra = {}) => ({
  nome, fonte, img: T20('gorlogg'),
  ...montaria('gra', [andar([12, 12, 15]), danoCac(['1d6', '1d10', '2d8'])]), ...extra
});
const elefante = (nome, fonte, img) => ({
  nome, fonte, img, ...montaria('eno', [
    andar(igual(12)), texto(TERRENO),
    texto('', 'Uma vez por rodada, saca, guarda ou pega um item a até 4,5m como ação livre.', 'Uma vez por rodada, saca, guarda ou pega um item a até 4,5m como ação livre.'),
    manobra('atropelar', ['', '', 5]),
    acao('Ataque ao atropelar', { niveis: ['', '', true], descricao: 'Ao vencer a manobra atropelar, você faz um ataque extra contra a criatura.' })
  ])
});
const rinoceronte = (nome, fonte, mestre) => ({
  nome, fonte, img: AMEACA('guerreiro-de-chifres'), ...montaria('gra', [
    andar(igual(12)), rolagem('cac', { ataque: igual(2) }, { nome: 'investida montada' }),
    concede('Carga de Cavalaria', ['', true, true]),
    texto('', 'Se já tiver Carga de Cavalaria, o dano extra dela aumenta em +1d8.', 'Se já tiver Carga de Cavalaria, o dano extra dela aumenta em +1d8.'),
    ...mestre
  ])
});

const MONTARIAS = {
  cavalo: {
    nome: 'Cavalo', fonte: 'LB 261', img: T20('cavalo'), nota: 'Um pônei usa a mesma estatística, com tamanho Médio.',
    ...montaria('gra', [andar([12, 15, 15]), acaoExtra(1, 1, 1), bonus('ataque.cac', ['', 2, 2]), acaoExtra(0, 0, 2)])
  },
  'cao-de-caca': {
    nome: 'Cão de caça', fonte: 'LB 261', img: T20('cao'), nota: 'Montaria de criaturas Pequenas; um cão menor serve às Minúsculas.',
    ...montaria('med', [andar([9, 12, 12]), bonus('sentido.faro', igual(1)), acaoExtra(1, 1, 1), bonus('defesa', ['', 2, 2]), texto('', '', DERRUBAR)])
  },
  'lobo-das-cavernas': {
    nome: 'Lobo-das-cavernas', fonte: 'LB 262', img: T20('lobo-das-cavernas'), nota: 'Um lobo comum usa a mesma estatística, com tamanho Médio.',
    ...montaria('gra', [andar([12, 15, 15]), acaoExtra(1, 1, 1), danoCac(['', '1d8', '1d8']), texto('', '', DERRUBAR)])
  },
  grifo: {
    nome: 'Grifo', fonte: 'LB 262', img: T20('grifo'), nota: 'Iniciante é um filhote: ajuda em combate, mas ainda não pode ser montado.',
    ...montaria('gra', [], { montaria: { desde: 1 } }),
    beneficios: [danoCac(igual('1d8')), { quando: 'montado', ...andar(['', 18, 18], 'fly') }, { quando: 'montado', ...acaoExtra(0, 0, 1) }]
  },
  gorlogg: gorlogg('Gorlogg', 'LB 262'),
  trobo: {
    nome: 'Trobo', fonte: 'LB 262', img: T20('trobo'),
    ...montaria('gra', [andar([9, 12, 12]), acaoExtra(1, 1, 1), bonus('resistencias', [1, 2, 5])])
  },
  'javali-doherita': {
    nome: 'Javali Doherita', fonte: 'HdA 89', img: C('mammals/beast-horned-scaled-glowing-orange'), ...montaria('gra', [
      andar([9, 9, 12]), rolagem('cac', { dano: ['1d8', '2d6', '2d6'], ignoraRD: ['', '', 10] }, { nome: 'investida montada' }), acaoExtra(0, 1, 1)
    ])
  },
  'sapo-atroz': {
    nome: 'Sapo atroz', fonte: 'AdA 35', img: E('frog-spotted-green'), ...montaria('gra', [
      andar(igual(9)), andar(igual(9), 'swim'), acaoExtra(1, 1, 1),
      rolagem('pericia', { roll: [5, 5, 10] }, { filtro: { pericias: ['atle'] }, nome: 'saltar' }),
      manobra('derrubar ou desarmar', ['', 2, 2]),
      acao('Língua do sapo', { niveis: ['', '', true], descricao: 'Você tenta desarmar ou derrubar um alvo a até 3m.' })
    ])
  },
  'dragao-jovem': {
    nome: 'Dragão jovem', fonte: 'AdA 67', img: AMEACA('dragao-jovem'), peso: 2,
    nota: 'Conta como dois parceiros no limite (um para quem tem Coração de Dragão). Ajuste o tipo de dano à energia dele.',
    ...montaria('gra', [
      andar([12, 12, 18]), andar([12, 12, 18], 'fly'), acaoExtra(0, 1, 1),
      acao('Energia do dragão', {
        formula: igual('2d6'), tipoDano: 'fogo', alcance: 'medium', efeitoTexto: '1 criatura', opcoes: [{ nivel: 1, custo: 1, dano: '4d6' }]
      }),
      acao('Sopro do dragão', {
        niveis: ['', '', true], custo: ['', '', 5], execucao: 'move', limite: null, area: 'cone de 9m', tipoDano: 'fogo',
        resistencia: { pericia: 'refl', atributo: 'car', txt: 'reduz à metade' },
        descricao: 'Usa o Sopro do dragão jovem. Ajuste área, dano e tipo conforme a ficha dele.'
      })
    ], { animal: false })
  },
  bulette: {
    nome: 'Bulette', fonte: 'AdA 102', img: C('claws/claw-scaled-red'), ...montaria('gra', [
      andar(igual(9)), andar([6, 6, 12], 'burrow'), danoCac(['1d6', '1d10', '2d8'])
    ])
  },
  hienodonte: {
    nome: 'Hienodonte', fonte: 'AdA 120', img: C('mammals/wolf-shadow-black'), nota: 'Uma hiena montaria usa a mesma estatística, com tamanho Médio.',
    ...montaria('gra', [andar(igual(12)), acaoExtra(1, 1, 1), concede('Oportunismo', ['', true, true], { custo: -1 }), texto('', '', 'Ao acertar um ataque corpo a corpo, pode derrubar como ação livre.')])
  },
  'corcel-de-kally': {
    nome: 'Corcel de Kally', fonte: 'AdA 147', img: C('reptiles/dragon-winged-blue'), ...montaria('gra', [
      andar([12, 12, 18]), andar(['', 12, 18], 'fly'), danoCac(['1d6', '1d8', '1d8']),
      acao('Baforada do corcel', {
        niveis: ['', '', true], custo: ['', '', 2], formula: ['', '', '3d8'], tipoDano: 'fogo', area: 'cone de 6m',
        resistencia: { pericia: 'refl', atributo: 'car', txt: 'reduz à metade' }
      })
    ])
  },
  'dai-kabuto': {
    nome: 'Dai-kabuto', fonte: 'AdA 155', img: C('invertebrates/beetle-stag-tan-brown'), nota: 'Um ko-kabuto montaria usa a mesma estatística, com tamanho Pequeno.',
    ...montaria('gra', [
      andar(igual(9)), acaoExtra(1, 1, 1), andar(['', 6, 6], 'fly'),
      manobra('agarrar ou derrubar', [2, 2, '']), manobra('qualquer manobra', ['', '', 2]), bonus('defesa', ['', '', 2])
    ])
  },
  'cocatriz-real': {
    nome: 'Cocatriz-real', fonte: 'AdA 200', img: C('birds/chicken-hen-green'), ...montaria('gra', [
      andar(igual(12)), texto(TERRENO),
      acao('Bicada paralisante', {
        niveis: ['', true, true], custo: ['', 0, 0], efeito: { condicao: 'lento', nome: 'deixa lento' },
        resistencia: { pericia: 'fort', atributo: 'for', txt: 'evita' }, descricao: 'Ao acertar um ataque corpo a corpo, deixa a criatura lenta.'
      }),
      andar(['', '', 12], 'fly'), texto('', '', 'O voo precisa terminar em chão firme.')
    ])
  },
  baleote: {
    nome: 'Baleote', fonte: 'AdA 210', img: E('fish-smooth-grey-blue'), nota: 'Iniciante é um filhote: ainda não pode ser montado.',
    ...montaria('gra', [], { montaria: { desde: 1 } }),
    beneficios: [
      acao('Descarga do baleote', {
        formula: igual('2d6'), tipoDano: 'eletricidade', area: 'linha de 9m', opcoes: [{ nivel: 2, custo: 3, dano: '6d6' }]
      }),
      { quando: 'montado', ...andar(['', 9, 9]) }, { quando: 'montado', ...andar(['', 12, 15], 'fly') }
    ]
  },
  capivara: {
    nome: 'Capivara', fonte: 'AdA 211', img: C('mammals/livestock-pig-green'), ...montaria('med', [
      andar(igual(9)), andar(igual(12), 'swim'), acaoExtra(1, 1, 1),
      concede('Aparência Inofensiva', ['', true, true], { cd: 2 }), danoCac(['', '', '1d6'])
    ])
  },
  'cavalo-de-namalkah': {
    nome: 'Cavalo de Namalkah', fonte: 'AdA 213', img: E('horse-brown'), ...montaria('gra', [
      andar([15, 18, 18]), acaoExtra(1, 1, 1), bonus('ataque.cac', ['', 2, 2]), acaoExtra(0, 0, 2), danoCac(['', '', '2d6'])
    ])
  },
  'cavalo-glacial': {
    nome: 'Cavalo glacial', fonte: 'AdA 213', img: E('horse-white'), ...montaria('gra', [
      andar(igual(9)), andar(igual(12), 'swim'), bonus('rd.frio', [5, 5, 10]),
      danoCac(['', '2d6', '2d6'], { custo: ['', 1, 1], auto: false, elemento: 'frio' }), acaoExtra(0, 0, 1)
    ])
  },
  'corcel-do-deserto': {
    nome: 'Corcel do deserto', fonte: 'AdA 214', img: E('horse-tan'), ...montaria('gra', [
      andar([12, 12, 15]), texto('Você ignora terreno difícil natural.'),
      acao('Coice', { niveis: ['', true, true], custo: ['', 1, 1], formula: ['', '2d6', '2d6'], tipoDano: 'impacto', alcance: 'touch', efeitoTexto: '1 criatura adjacente' }),
      rolagem('pericia', { roll: ['', '', 5] }, { filtro: { pericias: ['fort'] }, nome: 'clima, calor ou frio' })
    ])
  },
  dromedario: {
    nome: 'Dromedário', fonte: 'AdA 215', img: E('horses'), ...montaria('gra', [
      andar(igual(12)), texto('Você ignora terreno difícil em desertos.'),
      bonus('pericia.perc', ['', 2, 2]), bonus('pericia.sobr', ['', 2, 2]),
      rolagem('pericia', { roll: ['', 2, 2] }, { filtro: { pericias: ['perc', 'sobr'] }, nome: 'em desertos' }),
      acao('Cusparada', { niveis: ['', true, true], custo: ['', 1, 1], formula: ['', '1d4+3', '1d4+3'], tipoDano: 'impacto', alcance: 'short', efeitoTexto: '1 criatura' }),
      acaoExtra(0, 0, 1), rolagem('pericia', { roll: ['', '', 5] }, { filtro: { pericias: ['fort'] }, nome: 'resistir ao clima' })
    ])
  },
  elefante: elefante('Elefante', 'AdA 216', C('mammals/ox-buffalo-horned-green')),
  'gorlogg-ada': gorlogg('Gorlogg (Ameaças)', 'AdA 216', { nota: 'Vale para o gorlogg comum e para o alfa.' }),
  leao: {
    nome: 'Leão', fonte: 'AdA 217', img: C('abilities/lion-roar-yellow'), ...montaria('gra', [
      andar([12, 12, 15]), danoCac(['1d6', '1d6', '1d10']),
      danoCac(['', '2d6', '2d10'], { auto: false, nome: 'em investida (dobrado)' })
    ])
  },
  tigre: {
    nome: 'Tigre', fonte: 'AdA 218', img: C('abilities/cougar-roar-rush-orange'), ...montaria('gra', [
      andar([12, 12, 15]), bonus('pericia.inic', igual(5)),
      rolagem('arma', { ataque: ['', 5, 5], dano: ['', 5, 5] }, { nome: 'primeira rodada do combate' }), acaoExtra(0, 0, 1)
    ])
  },
  rinoceronte: rinoceronte('Rinoceronte', 'AdA 219', [rolagem('cac', { ignoraRD: ['', '', 10] }, { nome: 'investida montada' })]),
  'rinoceronte-lanoso': rinoceronte('Rinoceronte lanoso', 'AdA 219', [texto('', '', 'Você não é afetado por terreno difícil de gelo e neve.')]),
  brontoterio: {
    nome: 'Brontotério', fonte: 'AdA 219', img: C('mammals/ox-bull-horned-glowing-orange'), ...montaria('eno', [
      andar(igual(12)), bonus('defesa', [1, 2, 2]), acaoExtra(0, 1, 1), bonus('rd.dano', ['', '', 5])
    ])
  },
  'tatu-montanha': {
    nome: 'Tatu-montanha', fonte: 'AdA 219', img: C('reptiles/turtle-shell-glowing-green'), ...montaria('eno', [
      andar(igual(9)), andar(igual(9), 'swim'), acaoExtra(1, 1, 1), bonus('defesa', ['', 1, 2]), bonus('rd.acido', ['', 5, 10])
    ])
  },
  tumarkhan: {
    nome: 'Tumarkhân', fonte: 'AdA 221', img: C('mammals/bull-horned-blue'), ...montaria('eno', [
      andar(igual(12)), bonus('carga', [5, 5, 10]), acaoExtra(0, 1, 1), danoCac(['', '1d8', '1d8']),
      rolagem('pericia', { melhor2: ['', '', 1] }, { custo: ['', '', 2], filtro: { atributos: ['for'] }, nome: 'perícias de Força' })
    ])
  },
  'urso-panda': {
    nome: 'Urso panda', fonte: 'AdA 223', img: C('abilities/paw-print-tan'), ...montaria('med', [
      andar(igual(9)), bonus('pericia.dipl', igual(2)), acaoExtra(1, 1, 1),
      concede('Rolamento Defensivo', ['', true, true], { custo: -1 }), concede('Aparência Inofensiva', ['', '', true], { cd: 2 })
    ])
  },
  'urso-pardo': {
    nome: 'Urso pardo', fonte: 'AdA 223', img: C('abilities/bear-roar-bite-brown'), ...montaria('gra', [
      andar(igual(12)), danoCac(['1d6', '1d6', '1d10']), texto('', AGARRAR, AGARRAR)
    ])
  },
  'urso-das-cavernas': {
    nome: 'Urso das cavernas', fonte: 'AdA 224', img: C('claws/claw-bear-paw-swipe-brown'), ...montaria('eno', [
      andar(igual(12)), bonus('rd.dano', [2, 2, 5]), texto('', AGARRAR, AGARRAR)
    ])
  },
  'urso-das-neves': {
    nome: 'Urso das neves', fonte: 'AdA 355', img: C('abilities/bear-roar-bite-brown-green'), ...montaria('gra', [
      andar(igual(12)), andar(['', 12, 12], 'swim'), bonus('rd.frio', [5, 10, 20])
    ])
  },
  warg: {
    nome: 'Warg', fonte: 'AdA 224', img: C('mammals/wolf-howl-moon-black'), ...montaria('gra', [
      andar(igual(12)), acaoExtra(1, 1, 1), bonus('pericia.furt', ['', 2, 2]),
      rolagem('arma', { dano: ['', '2d6', '2d6'] }, { limite: RODADA, nome: 'Ataque Furtivo' }), texto('', '', DERRUBAR)
    ], { montaria: { semPenalidade: true } })
  },
  unicornio: {
    nome: 'Unicórnio', fonte: 'AdA 226', img: C('mammals/unicorn-horned-white'), ...montaria('gra', [
      andar([12, 15, 15]), acaoExtra(1, 1, 1), concede('Purificação', ['', true, true], { custo: -1 }),
      texto('', '', 'Os dados das suas curas mágicas aumentam um passo (até d12).')
    ], { animal: false })
  },
  'cavalo-esqueleto': {
    nome: 'Cavalo esqueleto', fonte: 'AdA 229', img: C('magical/spirit-undead-horned-blue'), ...montaria('gra', [
      andar(igual(12)), acaoExtra(1, 1, 1), bonus('pericia.inti', ['', 2, 2]),
      rolagem('magia', { cd: ['', 2, 2] }, { nome: 'efeito de medo' }), rolagem('poder', { cd: ['', 2, 2] }, { nome: 'efeito de medo' }),
      acaoExtra(0, 0, 2), texto('', '', 'O alcance dos seus efeitos de medo aumenta um passo.')
    ], { animal: false })
  },
  deinonico: {
    nome: 'Deinonico', fonte: 'AdA 244', img: C('reptiles/lizard-mouth-glowing-red'), ...montaria('med', [
      andar([12, 12, 15]), rolagem('cac', { margem: [1, 1, 2] }, { auto: true }),
      rolagem('pericia', { roll: ['', 5, 5] }, { filtro: { pericias: ['atle'] }, nome: 'saltar' }), acaoExtra(0, 1, 1)
    ])
  },
  'galhada-macho': {
    nome: 'Galhada (macho)', fonte: 'AdA 246', img: C('mammals/deer-antlers-green'), ...montaria('gra', [
      andar(igual(12)), bonus('pericia.sobr', igual(2)), texto('', 'Seus ataques corpo a corpo são mágicos.', 'Seus ataques corpo a corpo são mágicos.'),
      danoCac(['', '1d8', '1d10'], { limite: TURNO }),
      danoCac(['', '2d8', '2d10'], { limite: TURNO, auto: false, nome: 'contra mortos-vivos (dobrado)' }), acaoExtra(0, 0, 1)
    ])
  },
  'galhada-femea': {
    nome: 'Galhada (fêmea)', fonte: 'AdA 246', img: C('mammals/deer-movement-leap-green'), ...montaria('gra', [
      andar(igual(12)), acaoExtra(0, 0, 1),
      acao('Cura da galhada', {
        execucao: 'action', limite: null, formula: igual('1d8+1'), tipoDano: 'curapv', alcance: 'touch', efeitoTexto: '1 criatura',
        opcoes: [
          { nivel: 1, custo: 2, dano: '3d8+3' },
          { nivel: 1, custo: 2, dano: '-', nome: 'remove doença, fadiga, paralisia ou veneno, em vez de curar' },
          { nivel: 2, custo: 4, dano: '6d8+6' }
        ]
      })
    ])
  },
  tuntram: {
    nome: 'Tuntram', fonte: 'AdA 249', img: C('mammals/beast-horned-scaled-glowing-orange'), ...montaria('eno', [
      andar(igual(9)), manobra('derrubar ou empurrar', igual(2)), acaoExtra(0, 1, 1),
      texto('', 'Você tem cobertura leve contra ataques à distância.', 'Você tem cobertura leve contra ataques à distância.'),
      manobra('atropelar', ['', '', 2]), texto('', '', 'Quem você atropela não pode sair do caminho, só resistir.'),
      acao('Ataque ao atropelar', { niveis: ['', '', true], limite: null, descricao: 'Ao atropelar uma criatura, você faz um ataque extra contra ela.' })
    ])
  },
  'corcel-de-comando': {
    nome: 'Corcel de comando', fonte: 'AdA 277', img: C('magical/construct-iron-stomping-yellow'),
    nota: 'Guiado com Pilotagem, em vez de Cavalgar.', ...montaria('gra', [
      andar(igual(12)), texto(TERRENO), concede('Campo de Força', ['', true, true], { custo: -1 }),
      texto('', '', 'O alcance das suas habilidades sonoras aumenta um passo.')
    ], { animal: false, montaria: { pericia: 'pilo' } })
  },
  'bufalo-de-guerra': {
    nome: 'Búfalo-de-guerra', fonte: 'AdA 296', img: C('mammals/bull-horns-eyes-glowin-orange'), ...montaria('gra', [
      andar([9, 12, 12]), bonus('carga', igual(5)), danoCac(['1d8', '1d8', '2d8'], { auto: false, nome: 'investida montada' }),
      texto('', TERRENO, TERRENO), acaoExtra(0, 0, 1)
    ])
  },
  hippossauro: {
    nome: 'Hippossauro', fonte: 'AdA 297', img: C('reptiles/lizard-iguana-green'), nota: 'Macho: Diplomacia. Fêmea: troque a perícia para Furtividade.',
    ...montaria('gra', [andar([12, 15, 15]), bonus('pericia.dipl', [2, 2, 4]), danoCac(['', '1d8', '1d8']), acaoExtra(0, 0, 1)])
  },
  platan: {
    nome: 'Platan', fonte: 'AdA 322', img: C('fish/fish-shark-swimming'), ...montaria('gra', [
      andar([9, 9, 15], 'swim'), acaoExtra(1, 1, 1),
      acao('Jato do platan', {
        niveis: ['', true, true], custo: ['', 1, 1], formula: ['', '2d6', '2d6'], tipoDano: 'impacto', alcance: 'short', efeitoTexto: '1 criatura',
        opcoes: [{ nivel: 2, custo: 3, dano: '6d6' }]
      })
    ])
  },
  selako: {
    nome: 'Selako', fonte: 'AdA 322', img: E('fish-swordfish-silver'), ...montaria('gra', [
      andar([15, 15, 18], 'swim'), danoCac(['1d6', '2d6', '']),
      rolagem('cac', { dano: ['', '', '2d6'], condicao: ['', '', 'sangrando'] }, { limite: RODADA, auto: true })
    ])
  },
  'troll-adestrado': {
    nome: 'Troll adestrado', fonte: 'AdA 344', img: AMEACA('troll'), ...montaria('gra', [
      andar(igual(12)), danoCac(['1d8', '1d10', '2d8']), manobra('agarrar ou derrubar', ['', 2, 5])
    ], { animal: false })
  },
  mamute: elefante('Mamute', 'AdA 350', C('mammals/elk-moose-marked-green')),
  pegaso: {
    nome: 'Pégaso', fonte: 'DdA 280', img: C('abilities/wings-birdlike-blue'), nota: 'Só aceita devotos de deuses que têm paladinos.', ...montaria('gra', [
      andar([15, 15, 15]), andar(['', 15, 15], 'fly'), bonus('pericia.intu', igual(2)), bonus('pericia.vont', ['', 2, 2]), acaoExtra(0, 0, 1), bonus('ataque', ['', '', 2])
    ], { animal: false })
  },
  gamo: {
    nome: 'Gamo', fonte: 'DdA 297', img: C('mammals/deer-antlers-blue'), ...montaria('gra', [
      andar(igual(12)), texto(TERRENO), andar(['', 12, 12], 'fly'),
      acao('Passo etéreo', {
        niveis: ['', '', true], custo: ['', '', 10], execucao: 'full', limite: null, duracao: 'sust',
        descricao: 'Você e o gamo vão para o Plano Etéreo, como no efeito básico de Forma Etérea. Acaba se você desmontar.'
      })
    ], { animal: false })
  }
};

/* ─── Parceiros especiais ────────────────────────────────────────────────── */

const ESPECIAIS = {
  hiena: {
    nome: 'Hiena', fonte: 'AdA 119', img: C('mammals/wolf-howl-moon-gray'), tipos: ['perseguidor'], animal: true, beneficios: [
      bonus('pericia.furt', igual(2)), bonus('pericia.sobr', igual(2)),
      concede('Oportunismo', ['', true, true], { custo: -1 }), concede('Sentidos Aguçados', ['', '', true])
    ]
  },
  'ko-kabuto': {
    nome: 'Ko-kabuto', fonte: 'AdA 154', img: E('bug-beetle-horned-red'), tipos: ['guardiao'], animal: true, beneficios: [
      bonus('sentido.penumbra', igual(1)), bonus('defesa', [1, 1, 2]), danoCac(['', '1d8', '1d10'])
    ]
  },
  'cao-de-kally': {
    nome: 'Cão de Kally', fonte: 'AdA 179', img: AMEACA('cao-do-inferno'), tipos: ['fortao'], beneficios: [
      danoCac(['1d6', '2d6', '2d6'], { elemento: 'fogo' }),
      acao('Baforada do cão', { niveis: ['', '', true], custo: ['', '', 2], formula: ['', '', '4d6'], tipoDano: 'fogo', area: 'cone de 6m' })
    ]
  },
  kobold: {
    nome: 'Kobold', fonte: 'AdA 181', img: AMEACA('kobolds'), tipos: ['combatente'], beneficios: [
      rolagem('arma', { ataque: [1, 2, 2], dano: [1, 2, 2] }, { nome: 'contra alvos flanqueados' }),
      texto('', '', 'Você flanqueia até criaturas que não podem ser flanqueadas.')
    ]
  },
  bogum: {
    nome: 'Bogum', fonte: 'AdA 190', img: C('magical/fae-fairy-winged-glowing-green'), tipos: ['companheiro'], evolucao: 'companheiro', nota: 'Só para druidas.', beneficios: [
      texto('Elo mental com o bogum, como o de um arcanista com seu familiar.'),
      bonus('pericia.perc', igual(2)), bonus('pericia.sobr', igual(2)),
      rolagem('arma', { 'dano:acido': ['', '1d6', '1d6'] }, { limite: RODADA, auto: true }),
      texto('', '', 'Também dá o benefício Bogum do dedo de ente.')
    ]
  },
  escudeiro: {
    nome: 'Escudeiro (criatura)', fonte: 'AdA 191', img: 'icons/equipment/shield/heater-steel-worn.webp', tipos: ['fortao'], animal: true, beneficios: [
      texto('Empunhado como lança e escudo pesado na mesma mão. Atacar com a lança não tira a Defesa do escudo, mas não dá para atacar com os dois na mesma rodada.'),
      texto('', 'Uma melhoria de arma ou de escudo, menos material especial.', 'Duas melhorias de arma ou de escudo, menos material especial.')
    ]
  },
  fofo: {
    nome: 'Fofo', fonte: 'AdA 192', img: C('mammals/rabbit-movement-glowing-green'), tipos: ['guardiao'], animal: true, beneficios: [
      bonus('rd.dano', [1, 2, 3]), texto('', 'Você veste um item extra de até 1 espaço, fora do limite.', 'Você veste um item extra de até 1 espaço, fora do limite.')
    ]
  },
  gamba: {
    nome: 'Gambá', fonte: 'AdA 192', img: C('mammals/rodent-rat-green'), tipos: ['vigilante'], animal: true, beneficios: [
      bonus('pericia.inic', [2, 2, 5]), bonus('pericia.perc', [2, 2, 5]),
      acao('Jato fétido', {
        niveis: ['', true, true], custo: ['', 1, 1], execucao: 'move', limite: null, alcance: 'short', efeitoTexto: '1 criatura',
        resistencia: { pericia: 'fort', atributo: 'sab', txt: 'evita' }, efeito: { condicao: 'enjoado', nome: 'deixa enjoado' }, descricao: 'A criatura fica enjoada por 1d4 rodadas.'
      })
    ]
  },
  homunculo: {
    nome: 'Homúnculo', fonte: 'AdA 193', img: C('magical/construct-gargoyle-stone-gray'), tipos: ['ajudante'], beneficios: [
      texto('Seus venenos causam +1 de perda de vida por dado.', 'Seus venenos causam +1 de perda de vida por dado.', 'Seus venenos causam +2 de perda de vida por dado.'),
      rolagem('arma', { 'dano:perda': ['', '1d12', '1d12'] }, { custo: ['', 1, 1], limite: RODADA, nome: 'veneno (se acertar)' })
    ]
  },
  killbone: {
    nome: 'Kill’bone', fonte: 'AdA 194', img: C('mammals/dog-husky-white-blue'), tipos: ['perseguidor'], animal: true, beneficios: [
      bonus('sentido.faro', igual(1)), danoCac(['1d6', '1d8', '1d10']),
      danoCac(['2d6', '2d8', '2d10'], { auto: false, nome: 'contra trolls e finntroll (dobrado)' }),
      rolagem('pericia', { roll: ['', 2, 2] }, { nome: 'contra trolls e finntroll' }), texto('', '', 'Você não pode ser flanqueado.')
    ]
  },
  tentacute: {
    nome: 'Tentacute', fonte: 'AdA 194', img: C('fish/octopus-pink'), tipos: ['vigilante'], animal: true, beneficios: [
      bonus('pericia.perc', [2, 2, 4]),
      rolagem('pericia', { melhor2: igual(1) }, { filtro: { pericias: ['ladi'] }, nome: 'punga' }),
      acao('Punga do tentacute', { niveis: ['', true, ''], custo: ['', 1, ''], execucao: 'move', alcance: 'short', descricao: 'Faça um teste de Ladinagem para punga contra um alvo que o tentacute alcance.' }),
      acao('Punga do tentacute', { niveis: ['', '', true], custo: ['', '', 1], execucao: 'move', alcance: 'medium', descricao: 'Faça um teste de Ladinagem para punga contra um alvo que o tentacute alcance.' })
    ]
  },
  verilemur: {
    nome: 'Verilêmur', fonte: 'AdA 196', img: C('mammals/humanoid-cat-skulking-teal'), tipos: ['vigilante'], animal: true, nota: 'Só para devotos de Khalmyr.', beneficios: [
      concede('Círculo da Justiça', igual(true), { custo: -1 }, { ajuste: { atributo: 'sab' } }),
      acao('Convicção do verilêmur', { niveis: ['', true, true], custo: ['', 2, 2], execucao: 'reaction', limite: null, descricao: 'Ao falhar em um teste de resistência contra uma magia, role de novo. Uma vez por teste.' }),
      rolagem('magia', { cd: ['', '', 5] }, { filtro: { nome: 'Círculo da Justiça' }, auto: true })
    ]
  },
  malafex: {
    nome: 'Malafex', fonte: 'AdA 196', img: C('mammals/cat-hunched-glowing-red'), tipos: ['ajudante'], animal: true, nota: 'Só para devotos de Nimb.', beneficios: [
      concede('Sorte dos Loucos', igual(true)), texto('Se já tiver Sorte dos Loucos, a perda de PM é só 1d4.'),
      texto('', 'Você pode usar Sorte dos Loucos em aliados voluntários em alcance curto.', 'Você pode usar Sorte dos Loucos em aliados voluntários em alcance curto.'),
      acao('Azar alheio', { niveis: ['', '', true], custo: ['', '', 2], execucao: 'reaction', limite: null, alcance: 'short', efeitoTexto: '1 inimigo', descricao: 'Um inimigo em alcance curto rola de novo um teste que acabou de fazer.' })
    ]
  },
  'asa-assassina': {
    nome: 'Asa-assassina', fonte: 'AdA 198', img: C('mammals/bat-giant-tattered-purple'), tipos: ['assassino'], animal: true, beneficios: [
      rolagem('arma', { condicao: igual('sangrando'), 'dano:perda': ['', '1d8', '2d8'] }, { limite: RODADA, auto: true, nome: 'deixa sangrando' })
    ]
  },
  cocatriz: {
    nome: 'Cocatriz', fonte: 'AdA 199', img: C('birds/chicken-hen-white'), tipos: ['adepto'], beneficios: [
      rolagem('magia', { cd: ['', 2, ''] }, { custo: ['-1', '-1', ''], nome: 'causa condição de movimento' }),
      rolagem('poder', { cd: ['', 2, ''] }, { custo: ['-1', '-1', ''], nome: 'habilidade mágica com condição de movimento' }),
      rolagem('magia', { cd: ['', '', 2] }, { custo: ['', '', '-1'], acumula: true, nome: 'causa condição de movimento (cumulativo)' }),
      rolagem('poder', { cd: ['', '', 2] }, { custo: ['', '', '-1'], acumula: true, nome: 'habilidade mágica com condição de movimento (cumulativo)' })
    ]
  },
  pantera: {
    nome: 'Pantera', fonte: 'AdA 218', img: C('abilities/cougar-pounce-stalk-black'), tipos: ['assassino'], animal: true, beneficios: [
      rolagem('cac', { condicao: igual('sangrando') }, { limite: RODADA, auto: true, nome: 'deixa sangrando' }),
      texto('', 'A CD para remover esse sangramento aumenta em +2.', 'A CD para remover esse sangramento aumenta em +2 e exige dois sucessos.')
    ]
  },
  'trobo-de-carga': { nome: 'Trobo de carga', fonte: 'AdA 220', img: T20('trobo'), tipos: ['carga'], animal: true, beneficios: [bonus('carga', [10, 15, 20])] },
  'cavalo-de-carga': { nome: 'Cavalo de carga', fonte: 'AdA 212', img: T20('cavalo'), tipos: ['carga'], animal: true, beneficios: [bonus('carga', [10, 15, 20])] },
  'elemental-do-veneno': {
    nome: 'Elemental do veneno', fonte: 'AdA 328', img: C('magical/spirit-poison-smoke-green'), tipos: ['assassino'], beneficios: [
      rolagem('consumivel', { cd: igual(2) }, { nome: 'veneno' }), rolagem('poder', { cd: igual(2) }, { nome: 'veneno' }),
      acao('Envenenar arma', {
        formula: igual('1d12'), tipoDano: 'perda', descricao: 'O próximo acerto com a arma causa perda de vida por veneno.',
        opcoes: [{ nivel: 1, custo: 2, dano: '2d12' }, { nivel: 2, custo: 4, dano: '3d12' }]
      }),
      texto('', '', 'Seus venenos ignoram imunidade a veneno.')
    ]
  },
  'perdigueiro-troll': {
    nome: 'Perdigueiro troll', fonte: 'AdA 343', img: AMEACA('troll-das-cavernas'), tipos: ['perseguidor'], beneficios: [
      bonus('pericia.perc', igual(2)), bonus('pericia.sobr', igual(2)), manobra('agarrar ou derrubar', ['', 2, 5]),
      texto('', 'Agarrar não ocupa a sua mão.', 'Agarrar não ocupa a sua mão. Uma vez por rodada, ao acertar um ataque corpo a corpo, agarra como reação.')
    ]
  },
  carcaju: {
    nome: 'Carcaju', fonte: 'AdA 348', img: C('claws/claw-curved-jagged-gray'), tipos: ['fortao'], animal: true, beneficios: [
      danoCac(igual('1d6x6'), { nome: '+1d6 de dano (6 rola outro dado)' }), rolagem('cac', { margem: ['', 1, 1] }, { auto: true }),
      rolagem('arma', { ataque: ['', '', 2], dano: ['', '', 2] }, { nome: 'fúria (depois de sofrer dano)' })
    ]
  },
  aberrante: {
    nome: 'Aberrante', fonte: 'HdA 66', img: C('eyes/humanoid-single-red-brown'), tipos: ['companheiro'], evolucao: 'companheiro', nota: 'Companheiro de druidas de Aharadak.', beneficios: [
      acao('Pulso mental', {
        formula: igual('2d6'), tipoDano: 'psiquico', alcance: 'short', efeitoTexto: '1 criatura', descricao: 'Em vez de dano, pode tirar PM: 1d4, 2d4 ou 3d4.',
        opcoes: [{ nivel: 1, custo: 1, dano: '4d6' }, { nivel: 2, custo: 3, dano: '6d6' }]
      })
    ]
  },
  pilly: {
    nome: 'Pilly', fonte: 'DdA 275', img: C('magical/fae-fairy-winged-glowing-green'), tipos: ['adepto'], beneficios: [
      rolagem('magia', {}, { custo: ['-1', '-1', '-2'], filtro: { escolas: ['enc'], tradicao: 'div' }, auto: true, nome: 'encantamento divino' }), andar(['', 9, 9], 'fly')
    ]
  },
  luminar: {
    nome: 'Luminar', fonte: 'DdA 275', img: C('magical/spirit-fire-yellow'), tipos: ['medico'], beneficios: [
      acao('Luz do luminar', {
        formula: igual('2d4'), tipoDano: 'curapv', alcance: 'short', efeitoTexto: '1 criatura', descricao: 'Cura com luz ou, se preferir, causa dano de luz não letal.',
        opcoes: [{ nivel: 2, custo: 2, dano: '6d4' }, { tipoDano: 'luz', custo: '', grupo: 'tipo', nome: 'causa dano de luz não letal, em vez de curar' }]
      }),
      acao('Bênção do luminar', {
        niveis: ['', true, true], custo: ['', 2, 2], alcance: 'short', duracao: 'round', duracaoValor: 1, efeitoTexto: 'você e aliados em alcance curto',
        efeito: { nome: 'Bênção do luminar', rodadas: 1, mudancas: [{ chave: 'ataque', valor: 2 }, { chave: 'resistencias', valor: 2 }] }
      })
    ]
  },
  dragonete: {
    nome: 'Dragonete', fonte: 'DdA 289', img: C('reptiles/dragon-horned-blue'), tipos: ['adepto'], beneficios: [
      rolagem('magia', {}, { custo: ['-1', '-1', ''], filtro: { escolas: ['enc', 'ilu'] }, auto: true, nome: 'encantamento ou ilusão' }),
      rolagem('magia', {}, { custo: ['', '', '-1'], filtro: { escolas: ['enc', 'ilu'] }, auto: true, acumula: true, nome: 'encantamento ou ilusão (cumulativo)' }),
      texto('', 'O alcance de encantamentos e ilusões aumenta um passo.', 'O alcance de encantamentos e ilusões aumenta um passo. Você está sempre sob Visão Mística básica.')
    ]
  },
  yazzu: {
    nome: 'Yazzu (gênio da água)', fonte: 'DdA 300', img: C('magical/spirit-undead-ghost-tan-teal'), tipos: ['genio'], beneficios: [
      rolagem('pericia', { roll: [2, 2, 4] }, { nome: 'resistir a manobra ou movimento' }),
      acao('Onda mágica', {
        niveis: ['', true, true], custo: ['', 4, 4], execucao: 'move', formula: ['', '4d4', '4d6'], tipoDano: 'impacto', alcance: 'short', area: 'cubo de 4,5m', efeito: { condicao: 'caido', nome: 'derruba' }
      })
    ]
  },
  jairuan: {
    nome: 'Jairuan (gênio do ar)', fonte: 'DdA 300', img: C('magical/spirit-undead-ghost-blue'), tipos: ['genio'], nota: 'Arraste para o editor a magia que ele ensina.', beneficios: [
      texto('Você lança uma magia de encantamento ou ilusão de 1º círculo do gênio (Carisma).'),
      andar(['', 12, 18]), andar(['', 12, 18], 'fly'), texto('', '', 'Voando, você carrega uma criatura Média ou menor sem penalidade de carga.')
    ]
  },
  gizzehi: {
    nome: 'Gizzehi (gênio do fogo)', fonte: 'DdA 302', img: C('magical/spirit-fire-orange'), tipos: ['genio'], beneficios: [
      rolagem('cac', { condicao: igual('emchamas') }, { auto: true, nome: 'deixa em chamas' }),
      texto('', 'As chamas que você causa dão 1d8 de dano.', 'As chamas que você causa dão 1d8 de dano e exigem uma ação completa para apagar.')
    ]
  },
  allaraz: {
    nome: 'Allaraz (gênio da luz)', fonte: 'DdA 303', img: C('magical/humanoid-silhouette-glowing-pink'), tipos: ['genio'], nota: 'Arraste para o editor a magia que ele ensina.', beneficios: [
      texto('Você lança uma magia de ilusão ou evocação de 1º círculo do gênio (Carisma).'), concede('Campo de Força', ['', true, true], null, { ajuste: { atributo: 'car' } }),
      acao('Luz curativa', { niveis: ['', '', true], custo: ['', '', 4], formula: ['', '', '5d8+5'], tipoDano: 'curapv', alcance: 'short', efeitoTexto: '1 criatura' })
    ]
  },
  kemooz: {
    nome: 'Kemooz (gênio da terra)', fonte: 'DdA 304', img: C('magical/construct-stone-earth-gray'), tipos: ['genio'], beneficios: [
      acao('Cubo de terra', { custo: igual(0), alcance: 'short', area: 'cubo de 1,5m', duracao: 'scene', descricao: 'Cria um cubo de terra (RD 5, 30 PV) em um espaço vazio a até 9m. No máximo quatro ao mesmo tempo.' }),
      bonus('defesa', ['', 2, 2]), concede('Controlar Terra', ['', '', true], null, { especie: 'magia', ajuste: { atributo: 'car' } })
    ]
  },
  'paladino-unico': {
    nome: 'Paladino único', fonte: 'DdA 236', img: 'icons/environment/people/cleric-grey.webp', tipos: ['combatente'], beneficios: [
      bonus('ataque', [2, 2, 3]), bonus('defesa', [2, 2, 3]),
      concede('Golpe Divino', ['', true, true], { custo: -1 }), concede('Cura Pelas Mãos', ['', '', true], { custo: -1 })
    ]
  }
};

/* ─── Familiares e mascotes ──────────────────────────────────────────────── */

const cdDe = (pericia, nome) => rolagem('magia', { cd: igual(1) }, { filtro: { resistencia: pericia }, auto: true, nome });

const FAMILIARES = {
  'fam-borboleta': { nome: 'Borboleta', fonte: 'LB 38', img: E('bug-caterpillar-curled-green'), ...familiar(cdDe('vont', 'CD de Vontade')) },
  'fam-cobra': { nome: 'Cobra', fonte: 'LB 38', img: C('reptiles/snake-poised-white'), ...familiar(cdDe('fort', 'CD de Fortitude')) },
  'fam-coruja': { nome: 'Coruja', fonte: 'LB 38', img: C('birds/raptor-owl-flying-moon'), ...familiar(rolagem('magia', { alcance: igual('curto') }, { custo: igual(1), filtro: { alcance: 'touch' }, nome: 'magia de toque' })) },
  'fam-corvo': { nome: 'Corvo', fonte: 'LB 38', img: C('birds/corvid-flying-wings-purple'), ...familiar(rolagem('pericia', { melhor2: igual(1) }, { custo: igual(1), filtro: { pericias: ['mist', 'vont'] }, nome: 'Misticismo ou Vontade' })) },
  'fam-falcao': { nome: 'Falcão', fonte: 'LB 38', img: C('birds/raptor-hawk-flying'), ...familiar(texto('Você não pode ser surpreendido e nunca fica desprevenido.')) },
  'fam-gato': { nome: 'Gato', fonte: 'LB 38', img: C('mammals/cat-hunched-glowing-red'), ...familiar(bonus('sentido.escuro', igual(1)), bonus('pericia.furt', igual(2))) },
  'fam-lagarto': { nome: 'Lagarto', fonte: 'LB 38', img: C('reptiles/lizard-iguana-green'), ...familiar(cdDe('refl', 'CD de Reflexos')) },
  'fam-morcego': { nome: 'Morcego', fonte: 'LB 38', img: C('mammals/bat-movement-flying-purple'), ...familiar(bonus('sentido.cegas', igual(1))) },
  'fam-rato': { nome: 'Rato', fonte: 'LB 38', img: C('mammals/rodent-rat-green'), ...familiar(texto('Você pode usar seu atributo-chave em Fortitude, no lugar de Constituição.')) },
  'fam-sapo': { nome: 'Sapo', fonte: 'LB 38', img: E('frog-spotted-green'), ...familiar(texto('Você soma seu atributo-chave ao total de pontos de vida.')) },
  'fam-dragao': {
    nome: 'Dragão filhote', fonte: 'AdA 66', img: AMEACA('dragao-filhote'), nota: 'Ajuste a linha ao tipo de energia do sopro dele.',
    ...familiar(rolagem('magia', { cd: igual(2) }, { custo: igual('-1'), acumula: true, nome: 'magia do tipo do sopro' }))
  },
  'fam-aquinne': { nome: 'Aquin’ne', fonte: 'AdA 88', img: C('fish/fish-bioluminous-blue'), ...familiar(andar(igual(9), 'swim'), texto('Você respira e lança magias debaixo d’água.')) },
  'fam-tpeel': { nome: 'T’peel', fonte: 'AdA 91', img: C('magical/spirit-undead-ghost-blue'), ...familiar(bonus('carga', igual(2)), concede('Queda Suave', igual(true))) },
  'fam-pakk': { nome: 'Pakk', fonte: 'AdA 94', img: C('magical/spirit-mischief-fire-blue'), ...familiar(concede('Explosão de Chamas', igual(true), { custo: -1 })) },
  'fam-terrier': { nome: 'Terrier', fonte: 'AdA 96', img: C('magical/construct-golem-stone-blue'), ...familiar(bonus('rd.dano', igual(2)), texto('Essa redução não vale contra dano de impacto.')) },
  'fam-estirge': { nome: 'Estirge', fonte: 'AdA 107', img: C('invertebrates/fly-wasp-mosquito-green'), nota: 'Precisa de uma ova de estirge.', ...familiar(texto('Ao causar dano a uma criatura viva com magia, você recebe 1 PV temporário, cumulativo até o seu nível.')) },
  'fam-chibi-kabuto': { nome: 'Chibi-kabuto', fonte: 'AdA 154', img: C('invertebrates/beetle-stag-yellow-green'), ...familiar(texto('O bônus na Defesa das suas magias aumenta em +1.')) },
  'fam-homunculo': { nome: 'Homúnculo', fonte: 'AdA 193', img: C('magical/construct-gargoyle-stone-gray'), ...familiar(rolagem('magia', {}, { custo: igual('-1'), nome: '1 PM de aprimoramento (transmutação ou veneno)' })) },
  'fam-tentacute': { nome: 'Tentacute', fonte: 'AdA 194', img: C('fish/octopus-pink'), ...familiar(texto('Uma vez por rodada, saca, guarda ou pega um item solto de até 1 espaço em alcance curto.')) },
  'fam-asa-assassina': {
    nome: 'Asa-assassina', fonte: 'AdA 198', img: C('mammals/bat-giant-tattered-purple'),
    ...familiar(rolagem('magia', { condicao: igual('sangrando') }, { custo: igual(1), nome: 'dano de corte ou perfuração deixa sangrando' }))
  },
  'fam-stagh': { nome: 'Stagh', fonte: 'AdA 354', img: C('mammals/spirit-deer-herd-blue'), ...familiar(rolagem('magia', { cd: igual(1) }, { nome: 'magia de frio' })) },
  'mas-aguia': { nome: 'Águia Real', fonte: 'HdA 19', img: C('birds/raptor-hawk-flying'), ...mascote(rolagem('arma', { dano: igual('1d6') }, { limite: RODADA, auto: true })) },
  'mas-preguica': {
    nome: 'Bicho Preguiça', fonte: 'HdA 19', img: C('claws/claw-hooked-curved'), ...mascote(
      texto('Dá um ataque natural de garra (1d6, x2, corte) e ocupa o espaço de um item vestido.'),
      acao('Garra da preguiça', { custo: igual(1), formula: igual('1d6'), tipoDano: 'corte', descricao: 'Ao agredir com outra arma, faça um ataque corpo a corpo extra com a garra.' }))
  },
  'mas-camundongo': { nome: 'Camundongo Espiritual', fonte: 'HdA 19', img: C('mammals/rodent-rat-diseaed-gray'), ...mascote(rolagem('magia', { cd: igual(1) }, { auto: true }), rolagem('poder', { cd: igual(1) }, { nome: 'habilidade mágica' })) },
  'mas-fada': { nome: 'Fada-Borboleta', fonte: 'HdA 19', img: C('magical/fae-fairy-winged-glowing-green'), ...mascote(rolagem('magia', {}, { custo: igual('-1'), auto: true }), rolagem('poder', {}, { custo: igual('-1'), nome: 'habilidade mágica' })) },
  'mas-gekko': { nome: 'Gekko Malhado', fonte: 'HdA 19', img: C('reptiles/chameleon-camouflage-green-brown'), ...mascote(bonus('defesa', igual(2)), bonus('pericia.refl', igual(2))) },
  'mas-mico': { nome: 'Mico-Leão Dourado', fonte: 'HdA 19', img: C('abilities/paw-print-orange'), ...mascote(texto('Você usa Ladinagem para punga em alcance curto.')) },
  'mas-minivaca': { nome: 'Minivaca', fonte: 'HdA 19', img: C('mammals/livestock-cow-green'), ...mascote(bonus('ataque', igual(1)), rolagem('cac', { ataque: igual(1) }, { acumula: true, nome: 'investida (dobrado)' })) },
  'mas-ossinhos': { nome: 'Ossinhos', fonte: 'HdA 19', img: C('magical/spirit-undead-masked-blue'), ...mascote(bonus('rd.corte', igual(2)), bonus('rd.frio', igual(2)), bonus('rd.perfuracao', igual(2))) }
};

function mascote(...beneficios) {
  return { tipos: ['mascote'], semNivel: true, animal: true, contaNoLimite: false, beneficios };
}

/* ─── Vindos de habilidade ───────────────────────────────────────────────── */

const HABILIDADES = {
  'melhor-amigo': {
    nome: 'Melhor Amigo', fonte: 'HdA 20', img: C('abilities/paw-glowing-yellow'), tipos: ['melhorAmigo'], evolucao: 'melhorAmigo', animal: true, beneficios: [],
    nota: 'O benefício é o do tipo que você escolher (use Copiar benefícios no editor) e só vale com ele em alcance curto. Sobe com Amigo Veterano e Amigo Mestre.'
  },
  companheiro: {
    nome: 'Companheiro Animal', fonte: 'LB 62', img: C('mammals/wolf-howl-moon-forest-blue'), tipos: ['companheiro'], evolucao: 'companheiro', animal: true, beneficios: [],
    nota: 'Escolha o tipo dele em Copiar benefícios. Vira veterano no 7º nível e mestre no 15º.'
  },
  'montaria-sagrada': {
    nome: 'Montaria de classe', fonte: 'LB 56', img: 'icons/environment/people/cavalry-heavy.webp', evolucao: 'montaria',
    nota: 'Montaria do cavaleiro ou do paladino: já começa veterana e vira mestre no 11º nível.', nivelInicial: 1,
    ...montaria('gra', [andar([12, 15, 15]), acaoExtra(1, 1, 1), bonus('ataque.cac', ['', 2, 2]), acaoExtra(0, 0, 2)])
  },
  'escudeiro-cavaleiro': {
    nome: 'Escudeiro', fonte: 'LB 54', img: 'icons/environment/people/infantry.webp', tipos: ['escudeiro'], semNivel: true, contaNoLimite: false, beneficios: [
      bonus('dano.cac', igual(1)), bonus('dano.ad', igual(1)), bonus('defesa', igual(1)),
      acao('Ajuda do escudeiro', { limite: null, descricao: 'Você recebe uma ação de movimento para se levantar, sacar um item ou trazer sua montaria.' })
    ]
  },
  pajem: {
    nome: 'Pajem', fonte: 'LB 54', img: 'icons/environment/people/commoner.webp', tipos: ['escudeiro'], semNivel: true, contaNoLimite: false, beneficios: [
      bonus('pericia.dipl', igual(2)), texto('Sua condição de descanso é uma categoria melhor que a da situação.')
    ]
  },
  'amigo-especial': {
    nome: 'Amigo Especial', fonte: 'LB 85', img: T20('animal-de-estimacao'), tipos: ['ajudante'], semNivel: true, animal: true, contaNoLimite: false,
    nota: 'Escolha a perícia no editor (menos Luta e Pontaria).', beneficios: [bonus('pericia.', igual(2))]
  }
};

/* ─── Saída ──────────────────────────────────────────────────────────────── */

const normalizar = (grupo, fontePadrao) => ([id, dados]) => ({
  ...dados, id, grupo, fonte: dados.fonte ?? fontePadrao,
  beneficios: dados.beneficios.map((b, i) => ({ ...b, id: `b${i + 1}` }))
});

export const PRESETS = [
  ...Object.entries(BASICOS).map(normalizar('basicos', 'LB 260')),
  ...Object.entries(MONTARIAS).map(normalizar('montarias')),
  ...Object.entries(ESPECIAIS).map(normalizar('especiais')),
  ...Object.entries(FAMILIARES).map(normalizar('familiares')),
  ...Object.entries(HABILIDADES).map(normalizar('habilidades'))
];

export const presetPorId = (id) => PRESETS.find((p) => p.id === id) ?? null;

/** Um parceiro novo a partir de um preset ou de um modelo guardado. */
export function parceiroDoModelo(modelo, { nivel } = {}) {
  const { id, grupo, nivelInicial, ...dados } = modelo;
  return completarParceiro({
    ...dados, preset: modelo.preset || (grupo ? id : ''), nivel: nivel ?? nivelInicial ?? 0
  });
}
