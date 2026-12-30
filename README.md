[![Apoie no Ko-fi](https://img.shields.io/badge/Apoie_no_Ko--fi-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/haydgi) [![Tutorial em vídeo](https://img.shields.io/badge/Tutorial_em_v%C3%ADdeo-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://www.youtube.com/watch?v=Lfy6B2JZx1k&t=3760s)

# T20 Hayd GMTools

Ferramentas de Mestre para o sistema **Tormenta20**: O módulo tem como objetivo entregar diversas ferramentas e automações para auxiliar na hora de jogo, algumas de suas funções incluem: ocultar dos jogadores os detalhes das rolagens e habilidades das criaturas do Mestre, permite rerolar ou inserir resultados manualmente pelo chat, gera e distribui tesouros pelas tabelas dos livros, reúne o grupo numa ficha compartilhada com estoque e dinheiro em comum, oferece uma régua opcional para efeitos que ignora diagonais, adiciona um assistente completo de definição de atributos iniciais e um assistente de criação de personagem que conduz por raça, classe, origem, divindade, magias e equipamento até a ficha pronta.

## Tutorial em vídeo

Um passo a passo do módulo em uso, com as ferramentas e automações: **[assista no YouTube](https://www.youtube.com/watch?v=Lfy6B2JZx1k&t=3760s)**.

[![Tutorial do T20 Hayd GMTools no YouTube](https://img.youtube.com/vi/Lfy6B2JZx1k/hqdefault.jpg)](https://www.youtube.com/watch?v=Lfy6B2JZx1k&t=3760s)

## Requisitos

- FoundryVTT **v13** ou **v14**
- Sistema **Tormenta20** (1.5 no Foundry v13, 1.6 no Foundry v14)

## Instalação

Em *Configurar → Módulos Complementares → Instalar Módulo*, cole a URL do manifesto:

```
https://github.com/ahahayd/t20-hayd-gmtools/releases/latest/download/module.json
```

## Como usar

### Ocultar detalhes das criaturas do Mestre

Funciona automaticamente após ativar o módulo. Rolagens de NPCs e Perigos mostram o total, mas mascaram a fórmula (`1d20+?`, dano `?`), o breakdown e o destaque de crítico; cards de magias e poderes escondem descrição, aprimoramentos e CD. Donos e observadores da criatura continuam vendo tudo, e personagens jogadores nunca são afetados.

![Ataque e dano de uma arma: o jogador vê "1d20+?" e "?", mas o Mestre vê "1d20 + 14" e "1d8 + 15"; os totais 22 e 17 são iguais dos dois lados](docs/metagame-ataque-e-dano.png)

*A mesma rolagem de arma nas duas telas: o total é o mesmo, o bônus não aparece.*

O que fica oculto é escolhido no **Nível de metagame** (veja abaixo) — dá para esconder tudo, só parte, ou desabilitar a função por completo.

### Nível de metagame

Em *Configurar → Configurações → T20 Hayd GMTools → Nível de metagame*, o Mestre marca item a item o que os jogadores **não** podem ver nas criaturas dele:

| Opção | O que esconde |
| --- | --- |
| Soma do ataque | A fórmula vira `1d20+?` em vez do bônus real (o total continua visível) |
| Rolagem de dano | A fórmula do dano vira `?` (o total continua visível) |
| CD de magias e habilidades | `CD 15` vira `CD ?` no cartão do chat |
| Descrição de magias e poderes | O texto e os aprimoramentos do cartão |
| Nome de magias e poderes | Nome, ícone, escola e nível — o cartão vira "Magia não identificada" |
| Efeitos ativos nas criaturas | Ícone e nome dos buffs sobre o token viram "?" |
| Destaque de crítico e falha | O verde do crítico e o vermelho da falha no total |
| Animação dos dados | Os dados 3D do Dice So Nice na tela dos jogadores |

![Magia Bola de Fogo: o jogador vê "Magia não identificada", "CD ?" e dano "?", o Mestre vê o nome, "CD 18" e "6d6"; o total 14 é igual dos dois lados](docs/metagame-cd-e-dano.png)

*Várias chaves agindo no mesmo cartão: nome, escola, CD e fórmula de dano ocultos, o total do dano e a área continuam visíveis, porque o jogador precisa deles para jogar.*

Independentemente da configuração, o Mestre pode revelar ou reocultar uma mensagem específica pelo menu de contexto do chat.

> Em mundos que já usavam o módulo antes, as duas chaves novas (*Nome de magias e poderes* e *Efeitos ativos nas criaturas*) entram **desligadas**, para não mudar a mesa sem o Mestre pedir. Mundos novos já vêm com tudo oculto.

Com o **Dice So Nice**, o dado 3D do mestre não rola na tela do jogador, evitando que o jogador veja o resultado na animação 3D.

### Magias, poderes e efeitos não identificados

Com essas chaves ligadas, o que a criatura do Mestre faz chega ao jogador anônimo:

![Dois cartões de chat: o jogador vê "Magia não identificada" e "Poder não identificado" com ícone de interrogação e botões "Efeito desconhecido"; o Mestre vê "Velocidade" e "Comandar" com os ícones e nomes reais](docs/metagame-magias-e-poderes.png)

*Execução, alcance, alvo e duração continuam à vista, o jogador sabe que algo foi conjurado e como reagir, sem saber o quê.*

- **No chat** o cartão da conjuração vira *Magia não identificada* (ou *Poder não identificado*), com ícone de "?", sem escola nem nível, e os botões de aplicar efeito também ficam mascarados.
- **No token** os ícones dos efeitos viram "?" e o texto flutuante que o Foundry mostra ao aplicar um efeito passa de `+(Velocidade)` para `+(Efeito desconhecido)`. Condições do sistema (caído, cego, abalado…) **não** são mascaradas.

Três controles ajustam isso:

1. **Revelar magia/poder** — botão direito na mensagem do chat. Devolve nome, ícone e rótulos daquela conjuração; *Ocultar magia/poder* desfaz. (A entrada *Mostrar fórmula para os jogadores*, que já existia, revela a mensagem inteira.)
2. **Padrão da criatura** — o botão de máscara no HUD do token (clique com o direito no token). Clique esquerdo força *sempre oculto* ou *sempre visível* para aquela criatura; clique direito volta a seguir o nível de metagame. Em tokens **não vinculados** a marcação vale só para aquele token (cada goblin da cena tem a sua); em tokens vinculados, vale para o ator inteiro.
3. **Efeito identificado** — campo na aba *Detalhes* da ficha do efeito ativo, com três valores: *Padrão da criatura*, *Sim* (nome e ícone normais) e *Não* (vira "?"). Serve tanto para revelar um efeito específico quanto para esconder um que seria público.

![HUD do token com o botão de máscara destacado e o tooltip "Magias e efeitos desta criatura — sempre ocultos (clique direito volta ao padrão)"](docs/BotaoHUD.png)

*O botão de máscara no HUD define o padrão daquela criatura, sem precisar abrir as configurações.*

![Ficha do efeito ativo "Benção" aberta na aba Detalhes, com o campo "Efeito identificado" no rodapé e as opções "Padrão da criatura", "Sim — mostra nome e ícone" e "Não — mostra ?"](docs/Localizacao%20do%20efeito%20identificado.png)

*O campo **Efeito identificado** fica no fim da aba Detalhes do efeito ativo, e vale só para aquele efeito.*

### Rerolar e inserir resultados

Clique com o botão direito em uma mensagem de rolagem no chat para **rerolar** (mantendo todos os bônus, sem cobrar mana de novo) ou **inserir manualmente** o resultado do dado — útil para poderes que permitem escolher a rolagem. Em cards de arma, ataque e dano são tratados separadamente, e se o ataque virar (ou deixar de ser) um crítico, o dano é recalculado sozinho. Rolagens alteradas ganham um símbolo com o resultado anterior riscado.

![Menu de contexto de um cartão de arma no chat, com as entradas "Mostrar fórmula para os jogadores", "Rerolar ataque", "Rerolar dano", "Inserir resultado do ataque" e "Inserir resultado do dano"](docs/Novas%20opcoes%20para%20rolagens.png)

*Ataque e dano aparecem como entradas separadas, então dá para refazer um sem mexer no outro.*

### Gerador de tesouros

O botão do saco de moedas na barra de ferramentas de tokens (só para o Mestre) abre o **Gerador de Tesouros**, que segue as tabelas de tesouro citada abaixo, criada pelo Svaldi: você escolhe o nível de desafio e o tipo de cada coluna — **Normal** (rola uma vez), **Dobro** (rola duas e acumula) e **Metade** (a tesoura ao lado do valor corta o dinheiro pela metade), e o gerador rola automaticamente, ou auxlia na rolagem de cada tabela até chegar no item final.

![Barra de ferramentas de tokens com o ícone de saco de moedas destacado](docs/Icone%20de%20tesouro.png)

*O gerador fica na barra de tokens, ao lado da régua de efeitos.*

Há três modos de rolagem:

- **Automático** — um clique gera o tesouro inteiro, mas cada d100 (qual item, melhoria ou encanto) espera um jogador rolar no chat; você pode rolar ou digitar o valor.
- **Passo a passo** — cada dado da cadeia (tipo de item, qual item, cada melhoria…) é decidido um de cada vez, e você pode pedir a rolagem a um jogador.
- **Rápido** — rola tudo de uma vez, sem esperar jogador nem pedir escolha entre os dois dados da regra 2D.

A metade de baixo da janela é a **distribuição**: arraste atores individualmente (ou uma pasta inteira) para montar a lista de quem vai receber, arraste cada item para um personagem e reparta o dinheiro. No fim, um resumo vai para o chat.

Três janelas de configuração ajustam as tabelas, em *Configurar → Configurações → T20 Hayd GMTools → Gerador de tesouros*:

- **Escolher livros** — desligue os livros que a sua mesa não usa (*Tormenta20*, *Heróis de Arton*, *Deuses de Arton*, *Ameaças de Arton*) e as entradas deles saem das rolagens. O espaço das entradas desligadas é **redividido entre as que ficam**, proporcionalmente à raridade original; o dado continua o mesmo.
- **Gerenciar homebrew** — adiciona resultados personalizados a qualquer tabela, estendendo o dado (d100 → d101…) quando precisa, e permite renomear ou tirar do sorteio qualquer entrada oficial. A lista das entradas do livro mostra as faixas **como elas realmente vão rolar** com os livros que você tem ligados, e marca quem está fora e por quê.
- **Gerenciar vínculos** — mostra quais resultados das tabelas apontam para um item do mundo, quais estão ambíguos e quais não têm vínculo nenhum. Dá para corrigir arrastando um item para a linha, clicar no nome para abrir o item, e refazer tudo do zero em *Resetar vínculos*.

As tabelas de tesouro do gerador foram construídas a partir da [planilha criada e fornecida gratuitamente por Guilherme Dei Svaldi](https://docs.google.com/spreadsheets/d/18n22comQYq8L1QSucDbIecWnNsrjJb-paQUoU0FkX5Y/edit?gid=22296790#gid=22296790).

### Ficha do Grupo

Uma ficha compartilhada por todos os personagens de uma pasta de atores, com um **estoque e um dinheiro em comum**. A tecla **B** abre a ficha do grupo a que você pertence (com mais de um, ela pergunta qual, já com o último aberto marcado).

![Diretório de Atores com a pasta "Exemplo de Grupo" e os ícones de usuários ao lado direito destacados](docs/Botao%20de%20ficha%20de%20grupo.png)

*O botão de grupo fica ao lado do nome da pasta no diretório de Atores — clique nele para abrir a ficha.*

- **Membros** — vida, mana, defesa, deslocamento, resistências, percepção e iniciativa de todo mundo numa tela só. Quanto os jogadores enxergam de vida e mana dos colegas (valores exatos, porcentagem ou oculto) é configurável; o Mestre sempre vê os números. Quem tem [parceiros](#parceiros) mostra quais são e com quem estão.
- **Inventário do grupo** — o estoque comum. Os jogadores podem **pegar** e **depositar** itens e dinheiro por conta própria, e apagar itens do estoque; transferências entre personagens podem exigir confirmação de quem recebe.
- **Ferramentas do Mestre** — descanso do grupo (com qualidade da hospedagem e PV/PM extras), pedido de rolagem de perícia para os personagens escolhidos (pública, para o Mestre, às cegas ou secreta), distribuição do dinheiro do estoque e o quadro de [parceiros](#parceiros).
- **Automações do grupo** — na aba Mestre, a lista dos poderes e magias de cada personagem que o GMTools sabe automatizar, com uma linha sobre o que cada automação faz e se ela está ligada. Ligue uma por uma ou todas de um personagem de uma vez.

Os grupos são definidos em *Gerenciar grupos*, apontando uma pasta de atores para cada um. Sem nenhuma pasta configurada, a Ficha do Grupo não aparece. A transferência de itens e dinheiro entre personagens funciona mesmo com a Ficha do Grupo desligada.

> A Ficha do Grupo veio do antigo módulo **t20-hayd-management**, que agora faz parte do GMTools. As configurações e os dados dele são mantidos; pode desativá-lo.

### Calculadora de Encontros

Monte o combate contra o seu grupo sem fazer conta: coloque o grupo de um lado e as ameaças do outro, e a janela mostra o ND do encontro, a dificuldade em relação ao grupo e o que ajustar para chegar no alvo, com botões que aplicam a mudança. Só o Mestre vê. Ela abre em dois lugares:

![Barra de ferramentas de tokens com uma seta apontando para o ícone de balança, logo abaixo do saco de moedas](docs/Icone%20de%20calculadora%20de%20encontros.png)

*Na barra de tokens, o ícone de balança fica logo abaixo do Gerador de Tesouros. Com mais de um grupo, ela pergunta para qual é o encontro.*

![Ficha do Grupo na aba Mestre, com uma seta apontando para o botão "Calculadora de encontro"](docs/Ficha%20do%20grupo%20calculadora%20de%20encontros.png)

*Na Ficha do Grupo, aba Mestre: já abre com os personagens daquele grupo.*

![Calculadora de Encontros com um grupo de quatro personagens, uma emboscada de ND 9 classificada como Desafiador, o montador de encontros e a sugestão de Defesa recomendada](docs/calculadora-de-encontros.png)

- **Ameaças** — arraste criaturas ou pastas do diretório e dos compêndios, use os tokens selecionados ou peça sugestões dos compêndios, ordenadas pelo quanto aproximam o encontro do alvo.
- **Monte um encontro pra mim** — escolha a dificuldade e clique em **Montar**: são 36 estruturas (solo com lacaios, emboscada, horda, bando, chefe final) com criaturas de todos os compêndios do mundo. Clique de novo para outra variação.
- **Temas e ambiente (experimental)** — filtre o montador por tipo e subtipo de criatura, como Morto-Vivo ou Monstro (dragão), e misture vários. Os ambientes Aquático e Aéreo só usam criaturas com natação ou voo. Depende do que está preenchido nas fichas.
- **Chefe Final** (Ameaças de Arton, p. 368) — qualquer solo ou especial vira chefe final: PV em dobro, RD, Maior que a Morte e recursos de arena. Simule só no cálculo ou aplique na ficha. Também fica no menu de contexto do ator.
- **Bando** (Ameaças de Arton, p. 388) — transforma criaturas iguais em uma ameaça só, só no encontro ou criando a ficha.
- **Tesouro do encontro** — role pelo ND do encontro ou por criatura, edite o resultado e entregue para uma pasta ou para o inventário de uma criatura.
- **Pasta de encontro** — copia as fichas do encontro para uma pasta nova, sem tocar nos originais.

### Automações de itens

O botão **Automação** nas fichas de item liga contadores e efeitos automáticos para habilidades que precisam de controle a cada rodada ou a cada uso (Sangue dos Inimigos, Combinações Desarmadas e afins). Desligar a configuração não apaga nada — religar volta tudo a funcionar.

Na **Sequência Especial**, clicar em **+** no cartão do ataque já soma o bônus no teste de ataque e no dano daquele ataque, sem rolar nada de novo.

Na aba **Efeitos** da ficha do personagem, o botão **Gerenciar automações** reúne os valores de todas essas automações e permite encerrar efeitos que ainda estejam ativos. Ali o proprietário da ficha ou o Mestre pode corrigir diretamente contadores comuns, o Sequencial do Golpe Pessoal e valores separados por inimigo de Combinações e Estudar o Adversário. A correção também sincroniza os efeitos e os cartões relacionados no chat.

O **Poder da Amizade** mostra no chat os personagens do grupo para o jogador escolher o melhor amigo. O +2 em perícias acende sozinho enquanto os dois se veem em alcance médio (em cenas de teatro da mente ou sem tokens, conta como se vendo), e o −1 PM acende ao mirar o amigo. O jogador pode ligar ou desligar os dois à mão, e o mesmo cartão permite trocar de amigo e registrar a morte dele, com a perda de PM máximos.

Em itens do tipo **Consumível**, a automação **Veneno de dano contínuo** pergunta o dano por rodada e a duração para sucesso e para falha no teste de resistência, além de **Ignora imunidade?**. O dano é sempre perda de PV: basta digitar `1d12`. Ao usar o item, o cartão traz um botão para cada resultado, que aplica o veneno nos tokens mirados; sem mira, nos alvos de quem rolou ou nos selecionados.

Cada veneno aplicado conta as próprias rodadas, sem reiniciar os outros. No início do turno da criatura, o dano de todos os venenos sai numa rolagem só no chat, para o Mestre aplicar pelos botões do cartão. A condição Envenenado acompanha a lista: entra com o primeiro veneno e sai com o último, e tirá-la à mão encerra os venenos. Criaturas imunes não são afetadas, a menos que o veneno ignore imunidade. Em **Gerenciar automações** dá para ver cada veneno ativo e mudar dano, rodadas e imunidade, ou encerrá-lo. As rodadas só correm em combate. Se o Mestre voltar para antes do turno em que o veneno rolou, a duração volta junto; a perda de PV fica para a mesa desfazer pelo cartão da rolagem.

![Cabeçalho da ficha de item com o botão "Automação" destacado ao lado de "Sheet", e a janela "Automação do item" aberta mostrando um dropdown com a lista de automações disponíveis](docs/Localizacao%20do%20botao%20automacao.png)

*O botão fica ao lado do "Sheet" no cabeçalho da ficha de item.*

Um **Diário de Automações** detalha o funcionamento de cada uma, incluindo quais efeitos são criados, como os contadores funcionam e o que acontece a cada uso. O diário é criado automaticamente na primeira vez que o módulo é ativado, e pode ser aberto a qualquer momento em *Configurar → Configurações → T20 Hayd GMTools → Automações de itens → Abrir diário de automações*.

### Parceiros

O botão **Parceiros** abre o elenco do personagem. Ele fica no cabeçalho da ficha do sistema e, na Ficha Hayd (T20 Hayd UI), nas abas Combate e Poderes, onde abre um painel pequeno com quem acompanha o personagem.

- **Galeria** — 128 parceiros prontos: os básicos e as montarias do *Tormenta20*, todos os de *Ameaças de Arton* e os de *Heróis de Arton* e *Deuses de Arton*. Escolha o nível (iniciante, veterano ou mestre) e adicione.
- **Regras aplicadas sozinhas** — trocar de nível troca o bônus, o limite de parceiros segue o nível do personagem, e bônus de dois parceiros não se somam: vale o melhor. Montarias só dão o deslocamento quando você está montado.
- **Na hora de rolar** — dano extra, CD e custo menor aparecem na janela de uso, com o limite ("1x por rodada", "1x por cena") contado para você. Os usos voltam na rodada seguinte, no fim da cena ou no descanso.
- **Editor** — mude um parceiro pronto ou crie do zero: bônus fixo, bônus em rolagem, ação, poder ou magia do compêndio e lembrete. A ação é escrita como uma magia, com execução, alcance, resistência e aprimoramentos. Na área, escreva *cone de 6m*, *quadrado de 3m* ou *esfera de 6m de raio* e o gabarito vai para a cena. Arrastar uma magia para o editor também funciona.
- **Parceiros vulneráveis** — a regra opcional do *Tormenta20* (p. 262), na própria janela de Parceiros: marque quem pode se ferir. Quando o personagem sofre dano, um cartão no chat traz um dado para rolar por parceiro. Com 1, ele fica ferido; com outro 1, já ferido, morre. As caixas Ferido e Morto podem ser mudadas à mão.
- **Gerenciar parceiros** — na Ficha do Grupo, aba Mestre: um quadro com todos os personagens para arrastar parceiros de um para outro. A **reserva** guarda os parceiros do Mestre fora de qualquer ficha, prontos para entregar, e um NPC arrastado da lista de atores vira um parceiro novo. Com Ctrl, vai uma cópia.
- **Passar a um aliado** — o parceiro vai para a ficha de outro personagem até o fim da cena.

### Entre aventuras

O botão da barraca, ao lado do Cozinhar nos controles de token, abre o tempo entre aventuras.

**O Mestre** escolhe quanto tempo passa (um mês, uma estação ou um ano), quem participa e quantas ações cada um tem. A janela pode abrir sozinha na tela dos jogadores, na hora ou depois, em **Mostrar aos jogadores**. Aberto o período, vê a mesa inteira num quadro: o que cada personagem escolheu, os testes já feitos e o que ainda depende dele. Ao encerrar, tudo fica no histórico e no diário "Entre aventuras".

**O jogador** vê a barraca brilhar enquanto tiver algo a fazer. Na janela, vê a ação do próprio personagem, com os números da ficha já calculados. Escolhe, confirma e rola dali mesmo ou pelo cartão do chat. O resultado entra na ficha: dinheiro, itens, benefícios e penalidades, cada um com a duração certa. Não precisa do Mestre conectado, a não ser no que depende dele.

- **Trabalho**: sustento (por semana, em T$ ou, com ábaco, em TO), apresentações e fabricação de itens. A fabricação abre o planejador de construção do T20 Hayd Loja, com os dias do período já marcados; sem a loja, os testes são feitos por fora.
- **Treinamento**: um benefício do próximo nível, que sai sozinho quando o personagem sobe.
- **Busca**: os três desafios, a busca ousada, recompensas e castigos já aplicados. O Mestre pode virar cada teste de falha para sucesso, ou o contrário, e trocar o que o personagem obteve: um tesouro rolado, um item ou um poder arrastado, um favor, uma informação. Um lembrete avisa que, pelo livro, habilidades que modificam perícias não valem em buscas.
- **Bases, domínios e negócios**: as obras e as ações de domínio são feitas nas fichas do T20 Hayd Bases e Domínios. As duas ações de domínio gastam a ação do regente, e um lembrete avisa que o turno de domínio acontece de qualquer jeito. Sem ele, os testes são feitos por fora.
- **Outras**: ajudar um aliado, engenhocas, tomos e mais ações de poderes, itens e livros. As que a ficha não pode usar aparecem à parte, com o motivo.
- **Dinheiro**: o que os personagens ganham sai do caixa da cidade, um Mercado do T20 Hayd Loja escolhido na abertura. Quando o caixa acaba, acaba o ganho. Sem a loja, a janela só lembra de descontar.
- **Além da ação**: o que acontece uma vez por período sem gastar a ação, como o Banquete de Aventureiros e a renda do empreendimento.

Cada teste traz a perícia recomendada. Quem tem um poder que permita pode trocar por outra ali mesmo.

Em **Regras da mesa**, o Mestre liga e desliga cada ação e muda CDs, valores e variantes. Em **Criar ação**, inventa as da própria mesa: testes, custo, dinheiro, itens e o que acontece em cada caso. Elas levam a etiqueta "Homebrew". **Refazer** tira da ficha o que uma ação deu e devolve a escolha.

Outros módulos podem acrescentar ações pelo gancho `t20-hayd-gmtools.entreAventuras`.

### Régua para efeitos (ignora diagonais)

No T20, **só o movimento** conta a diagonal como 3 m. Para os demais efeitos — alcance de ataques (corpo a corpo e à distância), de magias, de habilidades e de poderes — a diagonal é **ignorada** e vale 1,5 m, como qualquer outro quadrado. A Jambô já esclareceu isso em respostas oficiais, inclusive quanto a atacar na diagonal (por mais estranho que seja).

Para quem quiser medir desse jeito sem ficar contando na mão, o módulo disponibiliza uma régua opcional que ignora diagonais: cada quadrado na diagonal conta como um quadrado (1,5 m), e não como dois (3 m).

> **Não vale para áreas de efeito.** Explosões, cones, linhas e afins continuam usando os gabaritos (*templates*) do próprio sistema, que já aplicam as regras corretas de área.

Ela é **desligada por padrão** e precisa ser habilitada pelo Mestre em *Configurar → Configurações → T20 Hayd GMTools → Régua para efeitos*. Uma vez ligada, aparece um segundo ícone de régua na barra de ferramentas de tokens, ao lado da régua padrão.

![Barra de ferramentas de tokens com o ícone de estrela da régua para efeitos destacado](docs/Icone%20de%20regua%20novo.png)

A régua padrão do Foundry **continua existindo e funcionando exatamente como antes**. A régua de efeitos se comporta como a padrão em tudo (arrastar para medir, `Ctrl` + clique para pontos de parada, botão direito para desfazer o último ponto, `Alt` para medir sem que os outros vejam, roda do mouse com `Ctrl` para elevação); só o cálculo da distância muda.

A ferramenta só aparece em cenas com grade quadrada — em grade hexagonal ou sem grade não existe diagonal a descontar, e ela seria idêntica à régua padrão.

### Prévia da rolagem

Ao usar uma arma, magia, poder ou perícia, a janela de uso mostra logo abaixo do custo de mana o que vai ser rolado: o teste de acerto (com a margem e o multiplicador de crítico), o dano e o dano crítico. Em testes de perícia, mostra a rolagem do teste. A prévia já considera os aprimoramentos marcados na hora e os bônus do personagem, e usa o mesmo cálculo do sistema, então o que aparece é o que vai para o chat. Também há caixas para **maximizar** ou **minimizar** o dano.

### Manobra na janela de uso

A janela de uso de armas ganha o marcador **Manobra**, sempre na primeira linha da lista. Ao marcá-lo, aparecem os efeitos de uso com a opção **É um efeito de manobra?** ligada, que ficam escondidos no resto do tempo, e o modificador de tamanho de quem rola, já aplicado: Minúsculo −5, Pequeno −2, Grande +2, Enorme +5 e Colossal +10. O tamanho é um seletor na própria linha: a escolha vale para criaturas cujo modificador de manobra difere do tamanho e fica salva no ator para a próxima rolagem.

Quando o uso pula a janela, os efeitos de manobra não são aplicados.

### Flanqueamento automático

Armas corpo a corpo ganham o efeito de uso **Flanqueando** (+2 no ataque), marcado sozinho quando o alvo está flanqueado: você e um aliado ao alcance dele, com uma linha entre os dois cruzando lados opostos do alvo. Vale também para inimigos. Criaturas maiores testam uma linha a partir de cada quadrado. Alcance: até Médio 1,5m, Grande 3m, Enorme 4,5m e Colossal 9m.

Com seu token selecionado e um alvo marcado, passe o mouse em um deles (ou segure Alt) para ver as linhas de flanco no mapa.

O efeito entra na ficha na primeira vez que a janela de uso de uma arma corpo a corpo é aberta; quem nunca ataca assim não recebe nada. Depois disso, edite-o para somar dano, margem de ameaça ou outros bônus de poderes e eles valem em todo flanco. Em token não vinculado, ele fica na ficha do ator original. Se for apagado, volta ao padrão de +2 no ataque na janela seguinte.

### Correção do custo de mana

Na janela de uso de qualquer item com custo em PM (magia, poder, arma, equipamento ou consumível), o sistema soma só o custo dos aprimoramentos e ignora o custo base do próprio item. Com esta opção ligada, o *Custo de Mana Total* passa a incluir o custo base, para todos os jogadores do mundo. Recomendado ligar, a menos que a sua versão do sistema já tenha corrigido isso.

### Preparação de fichas mais leve

A cada mudança numa ficha (PV, PM, um item, um efeito), o Tormenta20 refaz as contas dela em todos os jogadores conectados, não só em quem mexeu. Com esta opção ligada (padrão), as perícias são somadas direto, sem interpretar fórmulas de rolagem, e os rótulos de acerto e dano dos itens só são montados quando alguém abre a ficha ou usa o item. Os valores não mudam; o que cai é o trabalho de cada navegador a cada atualização, o que ajuda principalmente em mesas cheias e em computadores e celulares mais fracos. A soma direta das perícias só entra nas versões do sistema em que foi conferida (1.5.015 e 1.6.5); nas demais, as perícias seguem o cálculo do sistema.

### Mensagens de dano, cura e mana com Desfazer

O cartão que o sistema envia ao aplicar dano, cura, PV/PM temporários ou gastar mana vira uma linha simples, com o retrato do personagem e o valor. Um botão **Desfazer** (e depois **Refazer**) corrige um clique errado na hora. O botão aparece para o Mestre e para quem aplicou a mudança, se for dono da ficha.

### Passar o mundo para o Foundry 14

O Tormenta20 mudou como os efeitos funcionam: no Foundry 14, o bônus de um poder ou item vale direto do item, sem a cópia que ficava na ficha. Em fichas duplicadas ou importadas a cópia pode sobrar, e o bônus passa a contar duas vezes. O módulo cuida disso em duas etapas, nas configurações dele:

1. **No Foundry 13, "Preparar o mundo"**: acerta a ligação de cada efeito com o item dele e guarda os números de todas as fichas (Defesa, PV, PM, perícias, ataques). Nenhum número muda nessa hora. Também desliga os efeitos de uso que alguém tinha apagado da ficha: no Foundry 14 eles voltariam a aparecer na janela de uso. A mesma janela avisa quais bônus ligados têm prazo (no Foundry 14 eles acabam sozinhos; um clique tira o prazo dos que devem ficar) e mostra as áreas de magia esquecidas em cada cena, com um botão para apagar as que não servem mais.
2. Faça uma cópia de segurança, atualize o Foundry e o sistema, abra o mundo e espere a migração do Tormenta20 chegar a 100%. Ela pode passar alguns minutos parada em 10%.
3. **No Foundry 14, "Revisar as fichas"**: abre sozinha para o Mestre. Tira as cópias que sobraram, devolve o nome dos poderes que ficaram com o nome da criatura, converte os efeitos dos tokens sem vínculo e lista as fichas que mudaram de número, dizendo qual efeito parou ou passou a contar.

Também no Foundry 14, itens, fichas e cenas feitos no Foundry 13 são convertidos ao entrar no mundo, e uma fórmula como "some a Constituição na Defesa" volta a contar a Constituição com os bônus.

### Configurações

Em *Configurar → Configurações → T20 Hayd GMTools*, as opções ficam agrupadas por assunto:

| Grupo | O que tem |
| --- | --- |
| Ocultação e metagame | O menu do **nível de metagame** |
| Rolagens no chat | Se os jogadores podem rerolar e inserir resultados nas próprias rolagens |
| Automações de itens | Liga o botão *Automação* nas fichas de item |
| Gerador de tesouros | Vínculos, livros e homebrew das tabelas |
| Ficha do Grupo | Liga a ficha, visibilidade de vida/mana, confirmação de transferências e avisos no chat |
| Assistente de Criação | Quando o assistente aparece (ao criar, só pelo botão ou desligado), a fórmula do dinheiro inicial e as fontes de raças, classes, poderes, magias e itens; e os atributos iniciais: método padrão da campanha, pontos sugeridos e as tabelas de custo/conversão personalizadas |
| Ferramentas de mesa | A **régua para efeitos**, a **prévia da rolagem** e as **mensagens de dano com Desfazer** |
| Correções do sistema | A **correção do custo de mana** e a **preparação de fichas mais leve** |

---

## ❤️ Apoio e Comissões

Este módulo é totalmente gratuito. Se você gosta de usá-lo e quiser apoiar seu desenvolvimento, qualquer contribuição é muito bem-vinda!

### ☕ Ko-fi

Você pode apoiar meu trabalho pelo Ko-fi:

[![Apoie no Ko-fi](https://img.shields.io/badge/Apoie_no_Ko--fi-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/haydgi)

### 🇧🇷 Pix

Se preferir, você também pode apoiar diretamente via Pix.

**Chave Pix aleatória:**

`a8baae96-f4d1-48a5-af25-45bf419fb0fb`

<p align="center">
  <img src="assets/qrcode.png" alt="QR Code Pix" width="220">
</p>

### 🛠️ Comissões

Aceito comissões para desenvolvimento de **módulos personalizados para Foundry VTT**, para Tormenta20 e vários outros sistemas.

Também aceito comissões de **mesas de RPG**, conduzindo sua campanha ou one-shot como mestre.

Se tiver interesse em contratar uma comissão, ou quiser mandar um pedido ou sugestão de funcionalidade, fale comigo direto pelo Discord `xddyahaha`.

<p align="center">
  <sub>Todo apoio é opcional e ajuda a continuar desenvolvendo e mantendo meus módulos para Foundry VTT. ❤️</sub>
</p>

## Aviso

Módulo não oficial, criado por fã, sem afiliação com a Jambô Editora ou com os autores de Tormenta20.
