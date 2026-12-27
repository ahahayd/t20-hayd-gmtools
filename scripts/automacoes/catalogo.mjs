import { ehV14 } from '../versao.mjs';

/*
 * `apagarEfeitos: true` — a automação substitui por completo a mecânica do
 * poder, então os Efeitos Ativos que vêm no próprio item (passivos e de uso do
 * compêndio) só duplicam ou conflitam com o bônus. Ao ligar a automação, o
 * módulo oferece apagar esses efeitos originais (opt-in, nunca automático).
 * Ao criar uma automação nova, decida se ela merece essa marca.
 *
 * `frase` — uma linha com o que a automação FAZ, para a lista de automações do
 * grupo. Sem ela, a lista usa a primeira frase do `resumo`.
 */
export const AUTOMACOES = {
  'veneno-dano-continuo': {
    categoria: 'consumivel',
    nome: 'Veneno de dano contínuo',
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-skull-crossbones',
    tipos: ['consumivel'],
    veneno: true,
    resumo:
      'Veneno que causa perda de PV por rodada. Dano de veneno é cumulativo e todo veneno '
      + 'deixa a criatura Envenenada.',
    comoUsar:
      'Ao salvar, informe dano e duração para sucesso e falha no teste de resistência. Ao usar '
      + 'o item, o cartão traz um botão para cada resultado, que aplica o veneno nos alvos.'
  },

  'sangue-dos-inimigos': {
    categoria: 'barbaro',
    nome: 'Sangue dos Inimigos',
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-droplet',
    tipos: ['poder'],
    apagarEfeitos: true,
    resumo:
      'Enquanto está em fúria, ao fazer um acerto crítico ou reduzir um inimigo a 0 PV, '
      + 'você recebe um bônus cumulativo de +1 em testes de ataque e rolagens de dano, '
      + 'limitado pelo seu nível, até o fim da cena.',
    comoUsar:
      'Os botões de aumentar e diminuir ficam nos cartões de ataque; o de zerar, no cartão '
      + 'do próprio poder.',
    contador: {
      rotulo: 'Bônus acumulado',
      limite: (ator) => Number(ator?.system?.attributes?.nivel?.value) || 1,
      limiteTexto: 'o nível total do personagem',
      efeitoTexto: [
        'Bônus igual ao acumulado em <b>testes de ataque e rolagens de dano</b>.',
      ],
      // attack = armas, power = poderes, spell = magias (o bônus de dano
      // também vale para o dano de magias)
      alvos: { attack: true, power: true, spell: true },
      changes: (n) => [
        { key: 'ataque', mode: 2, value: String(n), priority: 20 },
        { key: 'dano', mode: 2, value: String(n), priority: 20 }
      ]
    }
  },

  sanguinario: {
    categoria: 'combate',
    nome: 'Sanguinário',
    fonte: 'Heróis de Arton',
    icone: 'fa-solid fa-khanda',
    tipos: ['poder'],
    apagarEfeitos: true,
    resumo:
      'Sempre que você causar 10 ou mais pontos de dano em um ou mais inimigos, recebe um '
      + 'bônus cumulativo de +1 em rolagens de dano até o fim da cena (limitado pela sua Força).',
    comoUsar:
      'Os botões de aumentar e diminuir ficam nos cartões de ataque; o de zerar, no cartão '
      + 'do próprio poder.',
    contador: {
      rotulo: 'Bônus acumulado',
      limite: (ator) => Number(ator?.system?.atributos?.for?.value) || 1,
      limiteTexto: 'a Força do personagem',
      duracao: 'cena',
      alvos: { attack: true, power: true, spell: true },
      changes: (n) => [{ key: 'dano', mode: 2, value: String(n), priority: 20 }]
    }
  },

  'sequencia-de-golpes': {
    categoria: 'combate',
    nome: 'Sequência de Golpes',
    fonte: 'Heróis de Arton',
    icone: 'fa-solid fa-hand-fist',
    tipos: ['poder'],
    apagarEfeitos: true,
    frase: 'Soma +1 em ataque e dano a cada acerto corpo a corpo na mesma criatura e zera no fim do turno.',
    resumo:
      'Você desfere uma tempestade de golpes, usando a força de um movimento para impulsionar '
      + 'o outro, sem dar chance para sua vítima reagir. Quando você acerta um ataque corpo a '
      + 'corpo em uma criatura, recebe um bônus cumulativo de +1 em testes de ataque e rolagens '
      + 'de dano contra a mesma criatura nesse turno (limitado pela sua Força).',
    comoUsar:
      'Os botões de aumentar e diminuir ficam nos cartões de ataque. O contador zera sozinho '
      + 'quando seu turno acaba.',
    contador: {
      rotulo: 'Bônus acumulado',
      limite: (ator) => Number(ator?.system?.atributos?.for?.value) || 1,
      limiteTexto: 'a Força do personagem',
      // Vale só até o fim do turno de quem acertou os golpes
      duracao: 'turno',
      nota: 'O bônus vale contra a criatura que você vem acertando — atacando outra, '
        + 'desmarque o efeito na janela de rolagem.',
      alvos: { attack: true, power: true },
      changes: (n) => [
        { key: 'ataque', mode: 2, value: String(n), priority: 20 },
        { key: 'dano', mode: 2, value: String(n), priority: 20 }
      ]
    }
  },

  'estudar-o-adversario': {
    categoria: 'combate',
    nome: 'Estudar o Adversário',
    fonte: 'Heróis de Arton',
    icone: 'fa-solid fa-magnifying-glass',
    tipos: ['poder'],
    apagarEfeitos: true,
    resumo:
      'Na primeira vez na rodada em que erra um ataque, você recebe um bônus cumulativo de +2 '
      + 'em testes de ataque contra o mesmo alvo até o fim da cena. Pré-requisito: Int 1.',
    comoUsar:
      'Mire o oponente e use o botão de aumentar nos cartões de ataque quando errar. A contagem '
      + 'é separada por inimigo e dura até o fim da cena.',
    estudo: {
      rotulo: 'Estudo',
      // Cada ponto vale +2 no acerto; o dano não muda.
      alvos: { attack: true, power: true },
      changes: (n) => (n > 0
        ? [{ key: 'ataque', mode: 2, value: String(n * 2), priority: 20 }]
        : [])
    }
  },

  engenhoqueiro: {
    categoria: 'inventor',
    nome: 'Engenhoqueiro',
    fonte: 'Livro Básico e Heróis de Arton',
    icone: 'fa-solid fa-gears',
    tipos: ['poder'],
    ordemDiario: 0,
    frase: 'Cuida da ativação, da CD diária e dos aparatos de todas as engenhocas da ficha.',
    comoUsar:
      'Ligue no poder. Todas as magias do ator com tipo Engenhoca passam a usar o fluxo de '
      + 'ativação, CD diária e aparatos; o cartão do poder mostra a quantidade fabricada.',
    engenhoqueiro: true
  },

  'escriba-arcano': {
    categoria: 'arcanista',
    nome: 'Escriba Arcano',
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-feather-pointed',
    tipos: ['poder'],
    frase: 'Abre a janela de aprender magias, que desconta o dinheiro e registra os dias de trabalho.',
    resumo:
      'Você pode aprender magias copiando os textos de pergaminhos e grimórios de outros magos. '
      + 'Aprender uma magia dessa forma exige um dia de trabalho e T$ 250 em matérias-primas por '
      + 'PM necessário para lançar a magia. Pré-requisitos: Mago, treinado em Ofício (escriba).',
    comoUsar:
      'Role o poder e use <b>Aprender magias</b> no cartão (na Ficha Hayd, o botão fica na aba '
      + 'Magias). A janela lista as magias arcanas dos círculos a que você tem acesso e que ainda '
      + 'não conhece. Aprenda uma de cada vez ou monte uma lista: o dinheiro sai da ficha, com '
      + 'troco, e o chat registra os dias de trabalho e as magias aprendidas.',
    escriba: true
  },

  'caminho-do-arcanista-mago': {
    categoria: 'arcanista',
    nome: 'Caminho do Arcanista: Mago',
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-book-skull',
    tipos: ['poder'],
    frase: 'Abre o grimório para preparar as magias e avisa quando uma não foi preparada.',
    resumo:
      'Você lança magias através de estudo e memorização de fórmulas arcanas. Só pode lançar '
      + 'magias memorizadas: estudando o grimório por uma hora, escolhe metade das magias que '
      + 'conhece, uma vez por dia. Seu atributo-chave para magias é Inteligência.',
    comoUsar:
      'Role o poder e use <b>Grimório</b> no cartão (na Ficha Hayd, o botão fica na aba Magias). '
      + 'Marque quais magias são de mago (as de outras fontes não contam), veja a metade e '
      + 'prepare as memorizadas; o limite pode ser ajustado para poderes que o mudam. ',
    grimorio: true
  },

  'aura-sagrada': {
    categoria: 'paladino',
    nome: 'Aura Sagrada',
    ordemDiario: 0,
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-sun',
    tipos: ['poder'],
    apagarEfeitos: true,
    frase: 'Os aliados dentro da aura recebem o bônus sozinhos, e ele sai quando se afastam.',
    comoUsar:
      'Role o poder e use <b>Ativar aura</b> no cartão. Os aliados dentro do raio recebem o '
      + 'bônus sozinhos, e ele sai quando eles se afastam ou uma parede entra no caminho.',
    aura: {
      // Parâmetros que mudam de aura para aura
      raio: 9,             // metros
      bloqueavel: true,    // respeita parede (linha de visão)
      custo: 1,            // PM por rodada — só avisado, nunca descontado
      disposicoes: ['FRIENDLY'],
      incluirFonte: true,  // "você e os aliados dentro da aura"

      // Lido da ficha JÁ preparada da fonte, então uma magia que aumente o
      // Carisma entra no valor sem nada especial.
      valor: (fonte) => Number(fonte?.system?.atributos?.car?.value) || 0,
      rotuloValor: (n) => `+${n}`,

      // Número CONCRETO: o sistema simplifica os modificadores na preparação,
      // então uma fórmula com @ congelaria no valor da hora em que foi escrita.
      changes: (n) => (n !== 0
        ? [{
          key: 'system.modificadores.pericias.resistencia',
          mode: 2,
          value: String(n),
          priority: 20
        }]
        : []),
      efeitoTexto: ['Soma o Carisma da fonte nos <b>testes de resistência</b>.']
    }
  },

  'aura-modelo': {
    categoria: 'outras',
    nome: 'Modelo de Aura',
    icone: 'fa-solid fa-circle-radiation',
    tipos: ['poder', 'magia'],
    // O `aura` vem da configuração do item (estado.mjs → aura/modelo.mjs).
    auraModelo: true,
    frase: 'Monta uma aura própria, com raio, efeitos e custo por rodada.',
    comoUsar:
      'Monte uma aura própria: raio, efeitos passivos e de uso para aliados e/ou inimigos, '
      + 'valores pelo atributo da fonte ou do alvo, condições, aprimoramentos por PM e custo '
      + 'por rodada. Role o item e use <b>Ativar aura</b> no cartão.'
  },

  'aura-poderosa': {
    categoria: 'paladino',
    nome: 'Aura Poderosa',
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-arrows-left-right',
    tipos: ['poder'],
    frase: 'O raio da aura passa a ser 30 m.',
    comoUsar: 'Basta ter o poder na ficha: o raio da sua aura passa a ser 30 m.',
    auraModificador: { raio: 30 }
  },

  'aura-de-cura': {
    categoria: 'paladino',
    nome: 'Aura de Cura',
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-hand-holding-medical',
    tipos: ['poder'],
    frase: 'Põe o botão de curar na mensagem de manter a aura.',
    comoUsar:
      'Com o poder na ficha, a mensagem de manter a aura ganha o botão de curar. Não há cura '
      + 'na ativação — só nos turnos seguintes.',
    auraModificador: { cura: { fixo: 5, atributo: 'car' } }
  },

  'julgamento-divino-iluminacao': {
    categoria: 'paladino',
    nome: 'Julgamento Divino: Iluminação',
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-hand-sparkles',
    tipos: ['poder'],
    frase: 'Dá os 2 PM temporários por um botão no cartão do ataque.',
    resumo:
      'Você pode marcar um inimigo em alcance curto. Quando acerta um ataque corpo a corpo '
      + 'nesse inimigo, você recebe 2 PM temporários. Você só pode proferir este julgamento '
      + 'uma vez por cena.',
    comoUsar:
      'Role o poder para proferir o julgamento. Cada vez que acertar um ataque corpo a corpo no '
      + 'inimigo marcado, use <b>Receber 2 PM temporários</b> no cartão do ataque.',
    acao: {
      rotulo: 'Receber 2 PM temporários',
      icone: 'fa-solid fa-hand-sparkles',
      pmTemp: 2,
      corpoACorpo: true
    }
  },

  'sede-sanguinaria': {
    categoria: 'barbaro',
    nome: 'Sede Sanguinária',
    fonte: 'Heróis de Arton',
    icone: 'fa-solid fa-heart-pulse',
    tipos: ['poder'],
    resumo:
      'Enquanto está em fúria, quando faz um acerto crítico ou reduz um inimigo a 0 PV '
      + 'ou menos, você recupera 10 PV e 2 PM.',
    comoUsar: 'O botão de recuperar fica nos cartões de ataque e no cartão do poder.',
    acao: {
      rotulo: 'Recuperar PV e PM',
      icone: 'fa-solid fa-heart-pulse',
      pv: 10,
      pm: 2
    }
  },

  'golpe-magico': {
    categoria: 'bardo',
    nome: 'Golpe Mágico',
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-wand-sparkles',
    tipos: ['poder'],
    frase: 'Dá os 2 PM temporários por um botão no cartão do ataque e para no limite da cena.',
    resumo:
      'Enquanto estiver sob efeito de Inspiração, sempre que você acertar um ataque corpo a '
      + 'corpo em um inimigo, recebe 2 PM temporários cumulativos. Você pode ganhar um máximo '
      + 'de PM temporários por cena igual ao seu nível. Esses pontos temporários desaparecem '
      + 'no final da cena. Pré-requisito: Esgrima Mágica.',
    comoUsar:
      'Com a Inspiração ativa, ao acertar um ataque corpo a corpo num inimigo, use <b>Receber 2 '
      + 'PM temporários</b> no cartão do ataque. O módulo conta quanto já entrou na cena e para '
      + 'no limite (seus níveis de bardo ou magimarcialista); o aviso de fim de cena zera a '
      + 'contagem. Pegou o poder por outra fonte? Ajuste o limite em <b>Gerenciar automações</b>.',
    acao: {
      rotulo: 'Receber 2 PM temporários',
      icone: 'fa-solid fa-wand-sparkles',
      pmTemp: 2,
      corpoACorpo: true,
      // Teto automático de PM temporários por cena: níveis de bardo e de
      // magimarcialista; sem nenhuma das duas, o nível total. Gerenciar
      // automações aceita um valor manual por cima (motor.mjs → limiteDaAcao).
      limiteCena: (ator) => {
        const daClasse = (ator?.items ?? [])
          .filter((i) => i.type === 'classe' && /^(bardo|magimarcialista)/.test(
            String(i.name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()))
          .reduce((soma, i) => soma + (Number(i.system?.niveis) || 0), 0);
        return daClasse || Number(ator?.system?.attributes?.nivel?.value) || 1;
      },
      limiteTexto: 'seus níveis de bardo ou magimarcialista (ajustável em Gerenciar automações)'
    }
  },

  'seta-infalivel': {
    categoria: 'magia',
    nome: 'Seta Infalível de Talude',
    // No compêndio do sistema a magia se chama só "Seta Infalível"
    prefixoSugestao: 'Seta Infalível',
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-bolt',
    tipos: ['magia'],
    frase: 'Distribui as setas entre os alvos por um botão no cartão da magia.',
    resumo:
      'Lança duas setas de energia que causam 1d4+1 pontos de dano de essência cada. '
      + 'Você pode lançar as setas em alvos diferentes ou concentrá-las num mesmo alvo. '
      + 'Caso possua um bônus no dano de magias, como pelo poder Arcano de Batalha, ele é '
      + 'aplicado em apenas uma seta (o bônus vale para a magia, não para cada alvo).',
    comoUsar:
      'Role a magia normalmente. No cartão do chat, use <b>Distribuir setas</b> para escolher '
      + 'em quantos alvos elas vão e o que cada um recebe.',
    distribuicao: {
      rotulo: 'Distribuir setas',
      // O "+1" que cada seta/lança causa além do dado — acompanha sempre a
      // própria seta, nunca é tratado como bônus avulso.
      porProjetil: 1,
      nomeProjetil: 'Seta',
      nomeProjetilPlural: 'setas'
    }
  },

  'bola-de-fogo': {
    categoria: 'magia',
    nome: 'Bola de Fogo',
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-fire',
    tipos: ['magia'],
    frase: 'Guarda a esfera flamejante embaixo da magia, na ficha, para rolar o dano de novo com um clique.',
    resumo:
      'Aprimoramento (+2 PM): muda a área para efeito de esfera flamejante com tamanho Médio e a '
      + 'duração para cena. Em vez do normal, cria uma esfera flamejante com 1,5m de diâmetro que '
      + 'causa 3d6 pontos de dano a qualquer criatura no mesmo espaço. Você pode gastar uma ação de '
      + 'movimento para fazer a esfera voar 9m em qualquer direção. Ela é imune a dano, mas pode ser '
      + 'apagada com água. Uma criatura só pode sofrer dano da esfera uma vez por rodada.',
    comoUsar:
      'Lance a magia com o aprimoramento da esfera flamejante. Embaixo da magia, na ficha, aparece '
      + '<b>Esfera flamejante</b> com o dano: clique para rolar de novo, use o ajuste para mudar o '
      + 'que entra e o X para apagar a esfera.',
    // Mesmo motor do Modelo de dano contínuo, com a configuração fixa.
    danoContinuo: {
      rotulo: 'Esfera flamejante',
      gatilho: 'aprimoramento',
      aprimoramento: 'esfera flamejante',
      origem: 'original',
      bonusRepetem: false,
      usos: 0,
      umaVezPorRodada: true,
      fimCena: true,
      nota: 'Ação de movimento: a esfera voa 9 m. Causa dano a quem estiver no mesmo espaço; '
        + 'cada criatura sofre dano dela uma vez por rodada. Imune a dano; água a apaga.'
    }
  },

  'dano-continuo-modelo': {
    categoria: 'outras',
    nome: 'Modelo de dano contínuo',
    icone: 'fa-solid fa-fire-flame-curved',
    tipos: ['poder', 'magia'],
    // A configuração vem do próprio item (dano-continuo/index.mjs).
    danoContinuoModelo: true,
    comoUsar:
      'Para magias e poderes que seguem causando dano depois de usados (Flecha Ácida, Espírito '
      + 'Balístico, esferas e afins). Escolha se o dano repete a rolagem original ou usa uma '
      + 'fórmula própria, se depende de um aprimoramento, quantas vezes se repete e se é uma vez '
      + 'por rodada. O dano fica embaixo do item na ficha e é rolado com um clique.'
  },

  'golpe-pessoal': {
    categoria: 'guerreiro',
    nome: 'Golpe Pessoal',
    fonte: 'Livro Básico e Heróis de Arton',
    icone: 'fa-solid fa-burst',
    tipos: ['poder'],
    frase: 'Monta o golpe efeito por efeito e leva o custo já somado para a janela do ataque.',
    resumo:
      'Quando faz um ataque, você pode desferir seu Golpe Pessoal, uma técnica única, com '
      + 'efeitos determinados por você. Cada efeito tem um custo; a soma deles é o custo do '
      + 'Golpe Pessoal (mínimo 1 PM). O golpe só pode ser usado com uma arma específica, e você '
      + 'não pode gastar mais PM em golpes pessoais numa mesma rodada do que seu limite de PM.',
    comoUsar:
      'No cartão do poder, use <b>Montar Golpe Pessoal</b> para escolher os efeitos. O módulo '
      + 'cria um único efeito de uso, "Golpe Pessoal: nome do golpe", que aparece na janela de '
      + 'rolagem da arma com o custo já somado.',
    // O construtor mora em GP_EFEITOS; aqui só marcamos o tipo da automação.
    golpe: true
  },

  'combate-defensivo': {
    categoria: 'combate',
    nome: 'Combate Defensivo',
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-shield-halved',
    tipos: ['poder'],
    // O −2 e o +5 do compêndio duplicariam os da automação
    apagarEfeitos: true,
    frase: 'Dá +5 na Defesa e –2 nos ataques e tira os dois no início do próximo turno.',
    resumo:
      'Quando usa a ação agredir, você pode usar este poder. Se fizer isso, até seu próximo '
      + 'turno, sofre –2 em todos os testes de ataque, mas recebe +5 na Defesa. Pré-requisito: Int 1.',
    comoUsar:
      'Na janela do ataque, marque o efeito do poder. Você recebe +5 na Defesa e, até o início do '
      + 'seu próximo turno, o –2 já vem marcado em todos os seus ataques (inclusive fora do seu turno). '
      + 'No início do seu próximo turno os dois somem sozinhos e o efeito volta a vir desmarcado.',
    usoSuspenso: {
      texto: '–2 nos ataques e +5 na Defesa até o início do seu próximo turno.',
      alvos: { attack: true, power: true, spell: true },
      changes: () => [{ key: 'ataque', mode: 2, value: '-2', priority: 20 }],
      // Marcado num ataque: liga o bônus de Defesa e deixa o −2 marcado até o
      // início do próximo turno de quem usou (motor.mjs → ativarUsoSuspenso).
      aoUsar: {
        rotulo: '+5 na Defesa',
        changes: () => [{ key: 'system.attributes.defesa.bonus', mode: 2, value: '5', priority: 20 }]
      }
    }
  },

  'sequencia-especial': {
    categoria: 'guerreiro',
    nome: 'Sequência Especial',
    fonte: 'Heróis de Arton',
    icone: 'fa-solid fa-shuffle',
    tipos: ['poder'],
    apagarEfeitos: true,
    frase: 'Soma +1 em ataque e dano a cada arma nova na sequência, por um botão no cartão do ataque.',
    resumo:
      'Você gasta 2 PM para iniciar uma sequência de movimentos inovadores. A cada vez que ataca '
      + 'com uma arma que ainda não usou nessa sequência, recebe +1 em testes de ataque e rolagens '
      + 'de dano (cumulativo até +2). A cada 4 níveis, pode gastar +1 PM para aumentar esse limite '
      + 'em +2. A sequência termina no fim da cena ou se você ficar 1 rodada sem trocar de arma.',
    comoUsar:
      'Use o poder para pagar os PM. Quando atacar com uma arma nova na sequência, role o ataque e '
      + 'clique em <b>+</b> no cartão: o bônus já entra no teste de ataque e no dano daquele ataque, '
      + 'e segue nos próximos. O botão <b>Encerrar sequência</b> fica no cartão do próprio poder: '
      + 'use quando a cena acabar ou quando passar 1 rodada sem trocar de arma.',
    contador: {
      rotulo: 'Sequência',
      // O ataque que faz a sequência subir já recebe o bônus: o clique no
      // cartão corrige o teste e o dano dele (ver corrigirCartaoDoContador).
      retroativo: true,
      // +2 no 1º nível e mais +2 a cada 4 níveis (5º, 9º, 13º, 17º). Conta os
      // níveis de guerreiro/inovador; sem a classe, o nível total.
      limite: (ator) => {
        const daClasse = (ator?.items ?? [])
          .filter((i) => i.type === 'classe' && /^(guerreiro|inovador)/.test(
            String(i.name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()))
          .reduce((soma, i) => soma + (Number(i.system?.niveis) || 0), 0);
        const nivel = daClasse || Number(ator?.system?.attributes?.nivel?.value) || 1;
        return 2 + 2 * Math.floor((Math.max(nivel, 1) - 1) / 4);
      },
      limiteTexto: '+2, e mais +2 a cada 4 níveis (5º, 9º, 13º e 17º)',
      nota: 'Acima de +2 o limite exige PM extra ao iniciar a sequência: +1 PM para chegar a +4, '
        + '+2 PM para +6, e assim por diante. O módulo aceita até o máximo do seu nível; não '
        + 'passe do que você pagou.',
      encerrar: { texto: 'Encerrar sequência', icone: 'fa-stop' },
      alvos: { attack: true },
      changes: (n) => [
        { key: 'ataque', mode: 2, value: String(n), priority: 20 },
        { key: 'dano', mode: 2, value: String(n), priority: 20 }
      ]
    }
  },

  /* --- Marca da Presa (Caçador) ----------------------------------------- */
  // Os dados da marca, a tabela por nível e os passos moram em
  // marca-da-presa.mjs; aqui ficam só a descrição e os efeitos de uso.

  'marca-da-presa': {
    categoria: 'cacador',
    nome: 'Marca da Presa',
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-crosshairs',
    tipos: ['poder'],
    ordemDiario: 0,
    apagarEfeitos: true,
    frase: 'Põe o dado extra no dano sempre que a presa marcada estiver na mira.',
    resumo:
      'Você pode gastar uma ação de movimento e 1 PM para analisar uma criatura em alcance '
      + 'curto. Até o fim da cena, você recebe +1d4 nas rolagens de dano contra essa criatura. '
      + 'A cada quatro níveis, você pode gastar +1 PM para aumentar o bônus de dano.',
    comoUsar:
      'Mire a criatura e role o poder; no cartão, use <b>Marcar</b> para escolher os PM extras '
      + 'e se ela é um dos seus Inimigos. O dado entra sozinho no dano sempre que ela estiver '
      + 'mirada. Base e passos extras ficam em <b>Gerenciar automações</b>, na aba Efeitos.',
    marca: {
      // attack = armas, power = poderes, spell = magias: "nas rolagens de dano"
      alvos: { attack: true, power: true, spell: true }
    }
  },

  'inimigo-de': {
    categoria: 'cacador',
    nome: 'Inimigo de (Criatura)',
    // O nome do poder muda com o tipo escolhido (Inimigo de Monstros…)
    prefixoSugestao: 'Inimigo de',
    fonte: 'Livro Básico',
    icone: 'fa-solid fa-skull-crossbones',
    tipos: ['poder'],
    apagarEfeitos: true,
    frase: 'Dobra os dados da Marca da Presa contra o tipo de criatura escolhido.',
    resumo:
      'Escolha um tipo de criatura (ou duas raças humanoides). Quando você usa a Marca da Presa '
      + 'contra uma criatura do tipo escolhido, dobra os dados de bônus no dano.',
    comoUsar:
      'Basta ter o poder na ficha. Ao marcar uma presa, a janela da Marca da Presa pergunta se '
      + 'ela é do tipo deste poder; marcando, os dados da marca dobram contra ela.',
    marcador: 'inimigo'
  },

  'poder-da-amizade': {
    categoria: 'concedidos',
    nome: 'Poder da Amizade',
    fonte: 'Guia de Deuses Menores',
    icone: 'fa-solid fa-handshake',
    tipos: ['poder'],
    // O +2 e o –1 PM do compêndio duplicariam os da automação
    apagarEfeitos: true,
    frase: 'Dá +2 em perícias perto do melhor amigo e –1 PM no que o tiver como alvo.',
    resumo:
      'Escolha um personagem para ser seu melhor amigo. Em alcance médio dele e trocando olhares, '
      + 'você recebe +2 em testes de perícia, e suas habilidades que o tenham como alvo custam –1 PM. '
      + 'Se ele morrer, seus PM máximos diminuem em 1 por nível até o fim da aventura.',
    comoUsar:
      'Role o poder e escolha o amigo no cartão. Os dois bônus vêm marcados sozinhos na janela de uso '
      + '(o +2 pela distância e pela visão, o –1 PM pela mira), e você liga e desliga quando quiser. O '
      + 'cartão também troca de amigo e aplica a perda de PM se ele morrer.',
    amizade: {
      // Mesmas chaves do Espreitar: "roll" nas perícias, "ataque" nas armas.
      alvos: { attack: true, skill: true, pericia: true },
      changes: (bonus) => [
        { key: 'roll', mode: 2, value: String(bonus), priority: 20 },
        { key: 'ataque', mode: 2, value: String(bonus), priority: 20 }
      ]
    }
  },

  espreitar: {
    categoria: 'cacador',
    nome: 'Espreitar',
    fonte: 'Heróis de Arton',
    icone: 'fa-solid fa-eye',
    tipos: ['poder'],
    apagarEfeitos: true,
    resumo:
      'Quando usa a habilidade Marca da Presa, você recebe um bônus de +1 em testes de perícia '
      + 'contra a criatura marcada. Esse bônus aumenta em +1 para cada PM adicional gasto na '
      + 'habilidade e também dobra com a habilidade Inimigo de (Criatura).',
    comoUsar:
      'Basta ter o poder na ficha. Com a presa mirada, o bônus entra sozinho nos testes de '
      + 'perícia, inclusive nos ataques; os PM extras e o Inimigo vêm do que foi escolhido ao marcar.',
    espreitar: {
      // "pericia": sem janela de uso, o v13 só aplica o efeito com esta flag.
      // Sem power/spell: neles a chave "roll" pegaria também as rolagens de dano.
      alvos: { attack: true, skill: true, pericia: true },
      // Perícias usam "roll" e armas "ataque"; com as duas chaves no efeito, o
      // sistema ignora "ataque" nas perícias e o bônus não soma duas vezes.
      changes: (bonus) => [
        { key: 'roll', mode: 2, value: String(bonus), priority: 20 },
        { key: 'ataque', mode: 2, value: String(bonus), priority: 20 }
      ]
    }
  },

  'ponto-fraco': {
    categoria: 'cacador',
    nome: 'Ponto Fraco',
    fonte: 'Heróis de Arton',
    icone: 'fa-solid fa-bullseye',
    tipos: ['poder'],
    apagarEfeitos: true,
    resumo:
      'Quando usa a habilidade Marca da Presa, seus ataques contra a criatura marcada recebem '
      + '+2 na margem de ameaça. Esse bônus dobra com a habilidade Inimigo.',
    comoUsar:
      'Basta ter o poder na ficha. Com a presa marcada e mirada, a margem de ameaça dos ataques '
      + 'melhora sozinha; o Inimigo vem do que foi escolhido ao marcar.',
    pontoFraco: {
      alvos: { attack: true },
      // criticoM negativo = margem de ameaça maior (como no Tiro de Abate)
      changes: (bonus) => [{ key: 'criticoM', mode: 2, value: String(-bonus), priority: 20 }]
    }
  },

  'tiro-de-abate': {
    categoria: 'cacador',
    nome: 'Tiro de Abate',
    fonte: 'Heróis de Arton',
    icone: 'fa-solid fa-bullseye',
    tipos: ['poder'],
    apagarEfeitos: true,
    resumo:
      'Quando usa a ação mirar, até o fim do turno você recebe +2 em testes de ataque e na '
      + 'margem de ameaça com ataques à distância, e os dados extras de sua Marca da Presa '
      + 'também são multiplicados em caso de acerto crítico.',
    comoUsar:
      'Ao mirar, marque o efeito na janela de rolagem do ataque à distância. No crítico, os '
      + 'dados da Marca da Presa são multiplicados junto com os da arma.',
    usoSuspenso: {
      texto: 'Se você mirou, +2 no ataque e na margem de ameaça, e o crítico multiplica também os dados da Marca da Presa.',
      alvos: { attack: true },
      multiplicaMarca: true,
      changes: () => [
        { key: 'ataque', mode: 2, value: '2', priority: 20 },
        { key: 'criticoM', mode: 2, value: '-2', priority: 20 }
      ]
    }
  },

  'primeiro-sangue': {
    categoria: 'cacador',
    nome: 'Primeiro Sangue',
    fonte: 'Heróis de Arton',
    icone: 'fa-solid fa-droplet',
    tipos: ['poder'],
    apagarEfeitos: true,
    resumo:
      'Na primeira rodada de cada combate, você recebe +2 em testes de ataque e todos os seus '
      + 'dados de dano aumentam em dois passos.',
    comoUsar:
      'Na primeira rodada, marque o efeito na janela de rolagem. Todos os dados de dano sobem '
      + 'dois passos antes do crítico, inclusive os da Marca da Presa; perda de PV não sobe.',
    usoSuspenso: {
      texto: 'Na primeira rodada, +2 no ataque e todos os dados de dano sobem dois passos.',
      alvos: { attack: true, power: true, spell: true },
      passosDano: 2,
      changes: () => [{ key: 'ataque', mode: 2, value: '2', priority: 20 }]
    }
  },

  /* --- Combinações Desarmadas (Lutador) --------------------------------- */
  ...montarCombinacoes()
};

/**
 * Poderes de Combinação do Lutador.
 *
 * Todos compartilham a mesma contagem (individual por oponente) e viram
 * efeitos de uso SUSPENSOS — aparecem na janela de rolagem com o custo em PM,
 * mas desmarcados, para o jogador escolher qual combinação está usando.
 *
 * `changes(n)` recebe a contagem atual e devolve as mudanças do efeito; quando
 * a combinação não altera a própria rolagem (efeitos no oponente, bônus de
 * Defesa depois do acerto), a lista vem vazia e o efeito serve de lembrete
 * com o custo certo.
 */
function montarCombinacoes() {
  const base = {
    categoria: 'lutador',
    fonte: 'Heróis de Arton',
    icone: 'fa-solid fa-hand-fist',
    tipos: ['poder'],
    // Vale para todos os poderes de Combinação (e Mestre das Combinações):
    // a automação recria o efeito de uso com o custo e a contagem certos.
    apagarEfeitos: true
  };


  const poderes = {
    'combinacao-boca-do-estomago': {
      nome: 'Combinação: Boca do Estômago',
      custo: 1,
      resumo:
        'Gaste 1 PM para que o golpe seja debilitante. Se acertar, você recebe um bônus na '
        + 'rolagem de dano igual à sua contagem de combinações e o oponente fica enjoado até '
        + 'o fim do seu próximo turno.',
      automatiza: [
        'Soma a contagem no dano.',
        'Botão para deixar o alvo enjoado.'
      ],
      manual: [],
      // O termo é emitido SEMPRE, inclusive com contagem 0: é ele que a
      // correção retroativa reescreve depois. Se a limpeza dos "+ 0" o tirar
      // da rolagem, a correção o acrescenta no fim (ver reescreverBonusNaMensagem).
      changes: (n) => [{ key: 'dano', mode: 2, value: String(n), priority: 20 }],
      // O bônus vale a contagem DEPOIS do acerto, e a contagem só sobe quando
      // o acerto acontece — então a última mensagem se corrige sozinha.
      retroativo: true,
      efeitoAlvo: {
        alvo: 'oponente',
        rotulo: 'Deixar o alvo enjoado',
        icone: 'fa-solid fa-face-dizzy',
        dica: 'Aplica a condição enjoado no oponente mirado, até o fim do seu próximo turno.',
        condicoes: ['enjoado'],
        rodadas: 1,
        changes: () => []
      }
    },
    'combinacao-chute-circular': {
      nome: 'Combinação: Chute Circular',
      custo: 2,
      resumo:
        'Gaste 2 PM para que o golpe seja giratório. Se acertar, para cada ponto em sua '
        + 'contagem de combinações você causa +1d6 pontos de dano. Além disso, pode fazer uma '
        + 'manobra empurrar contra o mesmo oponente como ação livre.',
      automatiza: ['Soma 1d6 de dano para cada ponto da contagem.'],
      manual: ['A manobra empurrar é feita à parte, com o resultado do ataque.'],
      // Com contagem 0 entra um "+0" no lugar dos dados: é o marcador que a
      // correção retroativa converte em Nd6 quando a contagem sobe.
      changes: (n) => [{ key: 'dano', mode: 2, value: n > 0 ? `${n}d6` : '0', priority: 20 }],
      retroativo: { dados: 6 }
    },
    'combinacao-quebra-guarda': {
      nome: 'Combinação: Quebra-guarda',
      custo: 1,
      resumo:
        'Gaste 1 PM para que o golpe supere defesas: recebe um bônus no teste de ataque igual '
        + 'à sua contagem de combinações. Se acertar, o oponente não pode usar habilidades para '
        + 'reduzir o dano ou receber RD adicional, e fica vulnerável até o fim do seu próximo turno.',
      automatiza: [
        'Soma a contagem no teste de ataque.',
        'Botão para deixar o alvo vulnerável.'
      ],
      manual: ['Barrar as habilidades do alvo que reduzem dano fica com o Mestre.'],
      changes: (n) => (n > 0 ? [{ key: 'ataque', mode: 2, value: String(n), priority: 20 }] : []),
      efeitoAlvo: {
        alvo: 'oponente',
        rotulo: 'Deixar o alvo vulnerável',
        icone: 'fa-solid fa-shield-slash',
        dica: 'Aplica a condição vulnerável no oponente mirado, até o fim do seu próximo turno.',
        condicoes: ['vulneravel'],
        rodadas: 1,
        changes: () => []
      }
    },
    'combinacao-tecnica-de-sacrificio': {
      nome: 'Combinação: Técnica de Sacrifício',
      custo: 1,
      resumo:
        'Gaste 1 PM para que o ataque seja um movimento de projeção: faça uma manobra agarrar '
        + 'com um bônus igual à sua contagem de combinações. Vencendo, você agarra o oponente e '
        + 'ambos caem — mas ele sofre dano como se você tivesse acertado um ataque desarmado.',
      automatiza: [
        'Soma a contagem no teste da manobra.',
        'Botão para deixar o alvo caído.'
      ],
      manual: ['Você também fica caído — aplique em si mesmo.'],
      changes: (n) => (n > 0 ? [{ key: 'ataque', mode: 2, value: String(n), priority: 20 }] : []),
      efeitoAlvo: {
        alvo: 'oponente',
        rotulo: 'Derrubar o alvo',
        icone: 'fa-solid fa-person-falling-burst',
        dica: 'Aplica a condição caído no oponente mirado.',
        condicoes: ['caido'],
        rodadas: 1,
        changes: () => []
      }
    },
    'combinacao-esquiva-tecnica': {
      nome: 'Combinação: Esquiva Técnica',
      custo: 2,
      resumo:
        'Uma vez por rodada, ao sofrer um ataque corpo a corpo, gaste 2 PM para fazer um teste '
        + 'de Reflexos oposto ao teste de Percepção do atacante, com um bônus igual à sua '
        + 'contagem de combinações. Vencendo, você evita o ataque e recebe +5 no próximo ataque '
        + 'desarmado contra ele nessa rodada.',
      automatiza: [
        'Soma a contagem no teste de Reflexos.',
        'Traz também um efeito sem custo com o +5 no próximo ataque desarmado.'
      ],
      manual: [],
      // Perícias usam a chave "roll"; o efeito é restrito a Reflexos
      alvosExtra: { skill: true },
      itens: 'Reflexos',
      changes: (n) => (n > 0 ? [{ key: 'roll', mode: 2, value: String(n), priority: 20 }] : []),
      // Efeito extra do mesmo poder: aparece nos ataques, sem custo em PM
      efeitosExtra: [{
        sufixo: 'contra-ataque',
        nome: 'Esquiva Técnica: +5 no ataque',
        custo: 0,
        // v14: o efeito mora no próprio poder; "power" o faria aparecer ao
        // rolar qualquer outro poder. v13: o efeito fica na ficha do ator.
        // Getter: o catálogo é montado antes de a versão ser conhecida.
        get alvos() { return ehV14() ? { attack: true } : { attack: true, power: true }; },
        changes: () => [{ key: 'ataque', mode: 2, value: '5', priority: 20 }]
      }]
    },
    'combinacao-chute-no-joelho': {
      nome: 'Combinação: Chute no Joelho',
      custo: 1,
      resumo:
        'Gaste 1 PM para que o golpe seja um chute baixo cruel. Se acertar, até o fim do seu '
        + 'próximo turno o oponente fica lento e sofre uma penalidade em testes de ataque e '
        + 'rolagens de dano igual à sua contagem de combinações.',
      automatiza: [
        'Botão para deixar o alvo lento e aplicar nele a penalidade em ataque e dano '
        + 'igual à contagem.'
      ],
      manual: [],
      changes: () => [],
      efeitoAlvo: {
        alvo: 'oponente',
        rotulo: 'Aplicar lentidão e penalidade',
        icone: 'fa-solid fa-person-falling',
        dica: 'Deixa o oponente lento e aplica a penalidade de ataque/dano igual à contagem.',
        condicoes: ['lento'],
        rodadas: 1,
        // Valores CONCRETOS: o sistema resolve os modificadores na preparação
        // do ator e guarda o número pronto, então uma fórmula com @ ficaria
        // congelada. O módulo reescreve o efeito quando a contagem muda.
        changes: (n) => (n > 0
          ? [
            { key: 'system.modificadores.pericias.ataque', mode: 2, value: `-${n}`, priority: 20 },
            { key: 'system.modificadores.dano.geral', mode: 2, value: `-${n}`, priority: 20 }
          ]
          : [])
      }
    },
    'combinacao-um-dois': {
      nome: 'Combinação: Um-Dois',
      custo: 1,
      resumo:
        'Gaste 1 PM para atacar de vários lados: você não precisa de um aliado para flanquear '
        + '(faz isso sozinho). Se acertar, recebe um bônus na Defesa igual à sua contagem de '
        + 'combinações até o fim do seu próximo turno.',
      automatiza: ['Botão para receber o bônus de Defesa igual à contagem.'],
      manual: ['Flanquear sozinho é narrativo, sem ajuste na ficha.'],
      changes: () => [],
      efeitoAlvo: {
        alvo: 'proprio',
        rotulo: 'Receber o bônus de Defesa',
        icone: 'fa-solid fa-shield-halved',
        dica: 'Aplica em você o bônus de Defesa igual à contagem, até o fim do seu próximo turno.',
        condicoes: [],
        rodadas: 1,
        changes: (n) => (n > 0
          ? [{ key: 'system.attributes.defesa.bonus', mode: 2, value: String(n), priority: 20 }]
          : [])
      }
    }
  };

  const catalogo = {};
  for (const [id, p] of Object.entries(poderes)) {
    catalogo[id] = {
      ...base,
      nome: p.nome,
      frase: p.automatiza.join(' '),
      resumo: p.resumo,
      comoUsar:
        `Custa ${p.custo} PM. Mire o oponente e marque este efeito na janela de rolagem. `
        + 'Veja a página <b>Combinações Desarmadas</b> no diário.',
      combinacao: {
        custo: p.custo,
        changes: p.changes,
        alvosExtra: p.alvosExtra ?? null,
        itens: p.itens ?? null,
        efeitoAlvo: p.efeitoAlvo ?? null,
        efeitosExtra: p.efeitosExtra ?? [],
        retroativo: p.retroativo ?? false,
        automatiza: p.automatiza,
        manual: p.manual
      }
    };
  }

  catalogo['mestre-das-combinacoes'] = {
    ...base,
    nome: 'Mestre das Combinações',
    resumo:
      'Sua contagem de combinações aumenta em +2 (em vez de +1) para cada ataque de Combinação '
      + 'diferente com o qual você acertar o oponente.',
    comoUsar: 'Ligue no poder e o botão de aumentar a contagem passa a somar 2.',
    marcador: 'incremento2'
  };

  return catalogo;
}
