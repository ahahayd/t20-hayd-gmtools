import { MODULE_ID, automacoesAtivas, souResponsavelPeloAtor } from './runtime.mjs';
import { ehV14 } from '../versao.mjs';
import * as dica from './dica-automacao.mjs';
import { apagarRepetido } from './efeitos.mjs';

/**
 * Reconhece o cartão criado pelo botão nativo de fim de cena do T20: "Terminar
 * Cena" no 1.5 (Foundry v13) e "Encerrar cena" no 1.6 (v14).
 */
export function ehMensagemDeCenaEncerrada(message) {
  const conteudo = String(message?.content ?? '');
  if (conteudo.includes('class="scene-ended"')) return true;
  return conteudo.includes('fa-clapperboard')
    && conteudo.includes('Cena Finalizada')
    && conteudo.includes('A cena atual foi terminada pelo mestre');
}

/** Registra uma única vez todos os pontos de integração com o Foundry. */
export function registrarHooksAutomacoes(s) {
  /** Um item mudou: os dois índices de atores precisam ser reconstruídos. */
  const invalidarIndices = () => {
    s.indiceCombinacoes.invalidar();
    s.indiceEstudo.invalidar();
    s.indiceMarca.invalidar();
    s.aura.indice.invalidar();
    s.amizade.indice.invalidar();
  };
  // Ator ou token apagado continuaria no índice e quebraria a sincronização
  // de todos os outros; um novo, com poder já na ficha, ficaria de fora.
  for (const hook of ['createActor', 'deleteActor', 'createToken', 'deleteToken']) {
    Hooks.on(hook, invalidarIndices);
  }

  /**
   * Geometria e ficha mudaram: as auras podem ter ganhado ou perdido alguém.
   *
   * São gatilhos de infraestrutura, não "um hook por poder" — qualquer aura
   * futura reusa os mesmos três laços. O early-out sai antes de qualquer
   * trabalho quando não há nenhuma aura ligada na mesa.
   */
  const aoMexerNaCena = () => {
    if (automacoesAtivas()) s.amizade.agendar();
    if (!automacoesAtivas() || !s.aura.existeAlguma()) return;
    s.aura.agendarRecalculo();
  };

  // Token: só posição, tamanho, visibilidade e disposição mexem na área
  for (const evento of ['createToken', 'deleteToken']) Hooks.on(evento, aoMexerNaCena);
  Hooks.on('updateToken', (doc, mudancas) => {
    const relevante = ['x', 'y', 'elevation', 'level', 'hidden', 'disposition', 'width', 'height']
      .some((campo) => campo in mudancas);
    if (relevante) aoMexerNaCena();
  });

  // Movimento do v13 tem hook próprio, disparado depois que a posição é
  // aplicada. `updateToken` já cobre o caso normal; este é a garantia de que
  // nenhum caminho de movimento (arrastar, teclado, régua) fique de fora.
  Hooks.on('moveToken', () => aoMexerNaCena());

  // Parede: só importa para auras que respeitam linha de visão
  for (const evento of ['createWall', 'updateWall', 'deleteWall']) Hooks.on(evento, aoMexerNaCena);

  // Prévia da área ao passar o mouse: só desenho, roda em qualquer cliente.
  // Sem o early-out de existeAlguma() — aoPassarMouse limpa a prévia anterior
  // primeiro, mesmo que a aura tenha sido cancelada com o mouse ainda em cima.
  Hooks.on('hoverToken', (token, sobre) => {
    if (!automacoesAtivas()) return;
    try { s.aura.aoPassarMouse(token, sobre); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao desenhar a prévia da aura`, err); }
  });

  // Efeito ativo: é o que faz o bônus acompanhar uma magia de atributo na fonte
  for (const evento of ['createActiveEffect', 'updateActiveEffect', 'deleteActiveEffect']) {
    Hooks.on(evento, (efeito) => {
      if (efeito?.parent?.documentName === 'Actor') aoMexerNaCena();
      if (automacoesAtivas()) s.amizade.aoMudarEfeito(efeito);
    });
  }

  Hooks.on('createActiveEffect', (efeito) => {
    if (!automacoesAtivas()) return;
    apagarRepetido(efeito).catch((err) =>
      console.error(`${MODULE_ID} | Falha ao apagar o efeito repetido`, err));
  });

  // Tirar a condição à mão encerra os venenos que dependiam dela
  Hooks.on('deleteActiveEffect', (efeito) => {
    if (!automacoesAtivas()) return;
    s.venenos.aoRemoverCondicao(efeito).catch((err) =>
      console.error(`${MODULE_ID} | Falha ao encerrar os venenos`, err));
    s.aoApagarEfeitoDeUso(efeito).catch((err) =>
      console.error(`${MODULE_ID} | Falha ao encerrar o uso do poder`, err));
  });

  Hooks.on('getItemSheetHeaderButtons', (app, buttons) => {
    if (!automacoesAtivas()) return;
    const item = app?.document ?? app?.object;
    if (item?.documentName !== 'Item' || !item.isOwner) return;
    if (buttons.some((b) => String(b.class ?? '').startsWith('t20g-automacao'))) return;
    buttons.unshift({
      label: game.i18n.localize('T20HaydGMTools.AutoBotao'),
      // Uma classe só (ver dica.anotarBotaoSugerido): o brilho entra depois de desenhar
      class: 't20g-automacao',
      icon: 'fa-solid fa-wand-magic-sparkles',
      onclick: (ev) => {
        ev?.preventDefault?.();
        s.abrirDialogoAutomacao(item);
      }
    });
    if (s.engenhocas.ehEngenhoca(item) && !buttons.some((b) => b.class === 't20g-aparatos')) {
      buttons.unshift({
        label: 'Aparatos',
        class: 't20g-aparatos',
        icon: 'fa-solid fa-gears',
        onclick: (ev) => {
          ev?.preventDefault?.();
          s.engenhocas.abrirAparatos(item);
        }
      });
    }
  });

  Hooks.on('renderActorSheet', (app, html) => {
    if (!automacoesAtivas()) return;
    try { s.injetarPainelContadores(app, html); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao montar o painel de contadores`, err); }
    try { s.engenhocas.injetarPainel(app, html); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao montar o painel de engenhocas`, err); }
    try { s.grimorio.injetarNaFichaDoSistema(app, html); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao montar o grimório na ficha`, err); }
    try { s.danoContinuo.injetarNaFicha(app, html); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao mostrar o dano contínuo na ficha`, err); }
  });

  // Dica de automação: botões "Ativar automação" da mensagem
  Hooks.on('renderChatMessageHTML', (message, html) => {
    try { dica.ligarBotoesDica(html, (item) => s.abrirDialogoAutomacao(item)); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao ligar a dica de automação`, err); }
  });
  Hooks.on('renderItemSheet', (app, html) => {
    try { dica.anotarBotaoSugerido(app, html); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao anotar o botão de automação`, err); }
  });
  // Poder com automação disponível adicionado na ficha: avisa quem adicionou
  Hooks.on('createItem', (item, options, userId) => {
    try { dica.aoCriarItem(item, userId, options); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao preparar a dica de automação`, err); }
  });
  Hooks.on('renderChatMessageHTML', (message, html) => {
    if (!automacoesAtivas()) return;
    try {
      s.injetarControlesAutomacao(message, html);
      const container = html?.querySelector ? html : (html?.[0] ?? null);
      s.engenhocas.injetarBarra(message, container);
      s.engenhocas.ligarBotoesChat(message, container);
      if (container) s.aura.ligarBotoes(message, container);
      s.injetarBotaoResistencia(message, container);
      s.venenos.injetarBotoes(message, container);
      s.injetarAvisoNaoPreparada(message, container);
      // O veredito do teste de resistência é só para o Mestre — a marca some
      // do DOM de quem não é Mestre antes de aparecer na tela, mesmo que o
      // conteúdo já tenha chegado no cliente (mesmo mecanismo do metagame).
      if (container && !game.user.isGM) {
        container.querySelectorAll('[data-gm-only]').forEach((el) => el.remove());
      }
      const zerar = container?.querySelector?.('.t20g-auto-zerar-tudo');
      if (zerar && game.user.isGM) {
        zerar.addEventListener('click', async (ev) => {
          ev.preventDefault();
          zerar.disabled = true;
          try { await s.zerarTodosContadores(); }
          catch (err) { console.error(`${MODULE_ID} | Falha ao zerar contadores`, err); }
          finally { zerar.disabled = false; }
        });
      }
    } catch (err) {
      console.error(`${MODULE_ID} | Falha ao injetar controles da automação`, err);
    }
  });

  const sincronizarAtores = async ({ reaplicar = false } = {}) => {
    const atores = s.indiceCombinacoes.listar()
      .filter((ator) => souResponsavelPeloAtor(ator));
    await Promise.all(atores.map(async (ator) => {
      await s.sincronizarCombinacoes(ator);
      if (reaplicar) await s.reaplicarEfeitosCombinacao(ator);
      s.atualizarBarrasCombinacao(ator);
    }));
  };

  // Estudar o Adversário depende do alvo mirado pelo mesmo motivo das
  // Combinações, mas tem índice próprio: os dois poderes raramente convivem
  // na mesma ficha e percorrer a lista errada faria trabalho à toa.
  const sincronizarEstudos = async () => {
    const atores = s.indiceEstudo.listar()
      .filter((ator) => souResponsavelPeloAtor(ator));
    await Promise.all(atores.map(async (ator) => {
      await s.sincronizarEstudo(ator);
      s.atualizarBarrasEstudo(ator);
    }));
  };

  // A Marca da Presa também depende da mira: o dado só vale contra a presa.
  const sincronizarMarcas = async () => {
    const atores = s.indiceMarca.listar()
      .filter((ator) => souResponsavelPeloAtor(ator));
    await Promise.all(atores.map((ator) => s.sincronizarMarca(ator)));
  };

  Hooks.on('targetToken', (usuario) => {
    if (!automacoesAtivas() || usuario?.id !== game.user.id) return;
    sincronizarMarcas().catch((err) =>
      console.error(`${MODULE_ID} | Falha ao sincronizar marcas da presa`, err)
    );
    sincronizarAtores().catch((err) =>
      console.error(`${MODULE_ID} | Falha ao sincronizar combinações`, err)
    );
    sincronizarEstudos().catch((err) =>
      console.error(`${MODULE_ID} | Falha ao sincronizar estudos`, err)
    );
    s.amizade.aoMirar().catch((err) =>
      console.error(`${MODULE_ID} | Falha ao sincronizar o Poder da Amizade`, err)
    );
  });

  Hooks.on('updateCombat', (combate, mudancas) => {
    if (!automacoesAtivas()) return;
    if (!('round' in mudancas) && !('turn' in mudancas)) return;

    (async () => {
      await s.encerrarContadoresDeTurno(combate);
      await s.encerrarUsosNoTurno(combate);
      await s.aura.aoAvancarTurno(combate);

      const novaRodada = Number(combate.round) || 0;
      const velhaRodada = Number(combate.previous?.round ?? novaRodada);
      const novoTurno = Number(combate.turn);
      const velhoTurno = Number(combate.previous?.turn);
      const combatenteAnterior = combate.previous?.combatantId
        ?? combate.previous?.combatant?.id
        ?? combate.combatants?.contents?.[velhoTurno]?.id
        ?? null;
      const avancou = novaRodada > velhaRodada
        || (novaRodada === velhaRodada
          && Number.isFinite(novoTurno) && Number.isFinite(velhoTurno)
          && novoTurno > velhoTurno);

      // Cada aplicação termina quando a iniciativa volta a quem usou o poder,
      // não simplesmente quando o número da rodada muda.
      await s.venenos.aoMudarTurno(combate, {
        recuou: novaRodada < velhaRodada
          || (novaRodada === velhaRodada && novoTurno < velhoTurno)
      });

      if (avancou) await s.expirarAplicacoesCombinacao(combate, {
        rodadaAnterior: velhaRodada,
        turnoAnterior: velhoTurno,
        combatenteAnterior
      });

      if ('round' in mudancas) {
        if (novaRodada > velhaRodada) {
          await s.apagarMensagensRetrocesso(combate.id, novaRodada);
        }
        await sincronizarAtores({ reaplicar: true });
        await s.anunciarContagensEncerradas(velhaRodada, novaRodada);
        await s.anunciarRetrocessoCombinacoes(combate, velhaRodada, novaRodada);
      } else {
        await sincronizarAtores({ reaplicar: true });
      }
    })().catch((err) =>
      console.error(`${MODULE_ID} | Falha ao processar avanço do combate`, err)
    );
  });

  /**
   * Guarda na mensagem quem estava na mira de quem rolou.
   *
   * `preCreate` roda só no cliente que está criando a mensagem — é o único
   * lugar em que a mira certa (a de quem rolou, não a de quem lê) está
   * disponível, e o dado entra na mensagem antes dela ser gravada.
   */
  Hooks.on('preCreateChatMessage', (message) => {
    if (!automacoesAtivas()) return;
    try { s.marcarAlvosDaRolagem(message); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao marcar alvos da rolagem`, err); }
    try { s.marcarContadoresDoCartao(message); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao marcar os contadores do cartão`, err); }
    try { s.marcarMagiaNaoPreparada(message); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao conferir o grimório`, err); }
    try { s.venenos.marcarCartao(message); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao marcar o cartão do veneno`, err); }
  });

  // No v14 o fim de cena apaga o combate antes de postar o cartão: o
  // deleteCombat já sugeriu zerar, e a mensagem não repete a sugestão.
  let ultimoFimDeCombate = 0;

  Hooks.on('createChatMessage', (message, options, userId) => {
    if (!automacoesAtivas()) return;

    // O botão nativo do Tormenta20 não atualiza a Scene nem o Combat. Seu
    // sinal confiável é o cartão criado depois que os efeitos de cena foram
    // removidos. Somente o GM ativo publica a sugestão para evitar duplicatas.
    if (ehMensagemDeCenaEncerrada(message)) {
      const jaSugeriu = ehV14() && Date.now() - ultimoFimDeCombate < 15000;
      if (!jaSugeriu && game.user.isGM && game.user === game.users.activeGM) {
        s.sugerirZerarContadores(
          game.i18n.localize(ehV14() ? 'T20HaydGMTools.FimCenaSistema' : 'T20HaydGMTools.FimCenaManual')
        ).catch((err) =>
          console.error(`${MODULE_ID} | Falha ao sugerir zerar contadores`, err)
        );
      }
      // Roda em todos os clientes; a eleição de responsabilidade faz cada
      // ficha ser gravada exatamente uma vez, inclusive as dos jogadores.
      s.engenhocas.resetarSupressores().catch((err) =>
        console.error(`${MODULE_ID} | Falha ao resetar supressores`, err));
      s.danoContinuo.aoEncerrarCena().catch((err) =>
        console.error(`${MODULE_ID} | Falha ao encerrar os danos contínuos`, err));
    }

    if (userId !== game.user.id) return;
    s.danoContinuo.aoCriarMensagem(message, userId).catch((err) =>
      console.error(`${MODULE_ID} | Falha ao criar o dano contínuo`, err));
    s.registrarMensagemRetroativa(message).catch((err) =>
      console.error(`${MODULE_ID} | Falha ao registrar mensagem retroativa`, err)
    );
  });

  // Mago: magia nova já entra marcada como de mago (ou não), no cliente que cria
  Hooks.on('preCreateItem', (item) => {
    if (!automacoesAtivas()) return;
    try { s.marcarMagiaNova(item); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao marcar magia nova no grimório`, err); }
  });
  Hooks.on('createItem', (item, options, userId) => {
    if (!automacoesAtivas() || userId !== game.user.id) return;
    s.grimorio.garantirPreparo(item.parent).catch(() => {});
  });

  // Poder da Amizade: o –1 PM lista as habilidades da ficha que gastam PM
  for (const evento of ['createItem', 'updateItem', 'deleteItem']) {
    Hooks.on(evento, (item) => {
      if (!item.actor) return;
      s.amizade.indice.invalidar();
      if (!automacoesAtivas() || !s.amizade.poderes(item.actor).length) return;
      s.amizade.agendar();
      s.amizade.atualizarBarras(item.actor);
    });
  }

  Hooks.on('createItem', (item) => {
    invalidarIndices();
    s.engenhocas.aoMudarItem(item);
    if (item.actor) s.engenhocas.atualizarPaineis(item.actor);
    if (item.type === 'poder') item.actor?.sheet?.render(false);
  });

  /**
   * Contagens de Combinação e de Estudo vivem em flags do ATOR. Este hook roda
   * em todos os clientes para que a mesa inteira veja o número mudar, não só
   * quem clicou. Só repinta o que já está na tela — nada é gravado aqui.
   */
  Hooks.on('updateActor', (ator, mudancas) => {
    if (!automacoesAtivas()) return;

    // O bônus da aura é o Carisma da fonte AGORA. Mudou qualquer coisa do
    // sistema na ficha (magia de atributo, edição à mão, PV que entra na cura),
    // o valor pode ter mudado junto — sem isto ele só acertava no próximo
    // movimento de alguém. É barato: o recálculo é debounced e só o Mestre
    // trabalha.
    if (mudancas?.system) aoMexerNaCena();

    const flags = mudancas?.flags?.[MODULE_ID];
    if (!flags) return;
    if ('auras' in flags || `-=auras` in flags) {
      // Repinta antes de qualquer trabalho assíncrono: quem clicou precisa ver
      // o botão virar "Cancelar" na hora, não depois do recálculo do Mestre.
      s.atualizarBarrasAura(ator);
      s.aura.aoMudarEstado(ator).catch((err) =>
        console.error(`${MODULE_ID} | Falha ao processar estado da aura`, err));
    }

    if ('marcaDaPresa' in flags || '-=marcaDaPresa' in flags
        || Object.keys(flags).some((chave) => chave.startsWith('marcaDaPresa.'))) {
      s.atualizarBarrasMarca(ator);
      // A presa quase nunca é do jogador: o Mestre põe e tira o lembrete nela.
      s.sincronizarMarcasVisuais().catch((err) =>
        console.error(`${MODULE_ID} | Falha ao sincronizar as marcas da presa`, err));
    }

    const mexeuNaContagem = ['combinacoes', 'estudarAdversario']
      .some((chave) => chave in flags || `-=${chave}` in flags);
    if (!mexeuNaContagem) return;
    s.atualizarBarrasCombinacao(ator);
    s.atualizarBarrasEstudo(ator);
    // O dano retroativo (Boca do Estômago) vive numa mensagem que só o autor
    // dela pode editar — e quem clicou no "+" pode ser outra pessoa. Roda em
    // todos os clientes; lá dentro um só assume cada mensagem.
    s.corrigirRetroativasDoAtor(ator).catch((err) =>
      console.error(`${MODULE_ID} | Falha ao corrigir dano retroativo`, err));
  });

  Hooks.on('deleteCombat', (combate) => {
    if (!automacoesAtivas()) return;
    ultimoFimDeCombate = Date.now();
    s.encerrarUsosDoCombate().catch((err) =>
      console.error(`${MODULE_ID} | Falha ao encerrar os usos do combate`, err));
    s.sugerirZerarContadores(
      game.i18n.localize('T20HaydGMTools.FimCenaCombate'),
      { combateId: combate?.id, rodada: Number(combate?.round) || 0 }
    ).catch((err) =>
      console.error(`${MODULE_ID} | Falha ao sugerir zerar contadores`, err)
    );
    s.engenhocas.resetarSupressores().catch((err) =>
      console.error(`${MODULE_ID} | Falha ao resetar supressores`, err));
  });

  Hooks.on('updateScene', (cena, mudancas) => {
    if (!automacoesAtivas() || mudancas.active !== true) return;
    s.sugerirZerarContadores(
      game.i18n.format('T20HaydGMTools.FimCenaTroca', { cena: cena.name })
    ).catch((err) => console.error(`${MODULE_ID} | Falha ao sugerir zerar contadores`, err));
    s.engenhocas.resetarSupressores().catch((err) =>
      console.error(`${MODULE_ID} | Falha ao resetar supressores`, err));
  });

  // Mago: o sol de preparar não passa do limite; trocas em combate vão ao chat
  Hooks.on('preUpdateItem', (item, mudancas) => {
    if (!automacoesAtivas()) return;
    try { return s.grimorio.antesDeMudarMagia(item, mudancas); }
    catch (err) { console.error(`${MODULE_ID} | Falha ao conferir o limite do grimório`, err); }
  });
  Hooks.on('updateItem', (item, mudancas, options, userId) => {
    if (!automacoesAtivas()) return;
    try {
      s.grimorio.aoMudarMagia(item, mudancas, userId);
      // Automação ligada agora no poder: a ficha passa a preparar magias
      if (userId === game.user.id && foundry.utils.hasProperty(mudancas, `flags.${MODULE_ID}.automacao`)) {
        s.grimorio.garantirPreparo(item.parent).catch(() => {});
      }
    } catch (err) { console.error(`${MODULE_ID} | Falha no grimório`, err); }
  });

  Hooks.on('updateItem', (item, mudancas, options, userId) => {
    invalidarIndices();
    s.engenhocas.aoMudarItem(item, mudancas);
    if (item.actor) s.engenhocas.atualizarPaineis(item.actor);
    const mudouAutomacao = foundry.utils.hasProperty(mudancas, `flags.${MODULE_ID}.automacao`)
      || foundry.utils.hasProperty(mudancas, `flags.${MODULE_ID}.-=automacao`);
    if (item.type === 'poder' && mudouAutomacao) item.actor?.sheet?.render(false);
    if (!automacoesAtivas()) return;
    // Ligar ou desligar Aura Poderosa (ou a própria aura) muda o raio agora,
    // não só no próximo movimento de alguém na cena.
    // Editar um Modelo de Aura (raio, alvos, fórmulas) também vale na hora.
    const mudouModelo = foundry.utils.hasProperty(mudancas, `flags.${MODULE_ID}.auraModelo`);
    if ((mudouAutomacao || mudouModelo) && item.actor) aoMexerNaCena();

    // Clique no contador de um cartão de ataque: o responsável pela mensagem
    // soma o bônus no ataque e no dano dela (Sequência Especial).
    if (options?.t20gCartao) {
      s.corrigirCartaoDoContador(item, options.t20gCartao).catch((err) =>
        console.error(`${MODULE_ID} | Falha ao corrigir o cartão do contador`, err));
    }

    // Roda em TODOS os clientes: a contagem é visível para a mesa inteira, e
    // sem isto os espectadores ficariam com o valor congelado no cartão.
    if (item.actor) s.atualizarRotulos(item);
    // Automação ligada com a ficha aberta: o botão "Automações" para de brilhar
    if (mudouAutomacao) {
      try { dica.apagarBrilho(item); }
      catch (err) { console.error(`${MODULE_ID} | Falha ao apagar o brilho do botão`, err); }
    }

    if (userId !== game.user.id || !item.actor?.isOwner) return;
    const def = s.definicaoDe(item);
    if (!def?.contador && !def?.golpe && !def?.usoSuspenso) return;
    if (!('name' in mudancas) && !('img' in mudancas)) return;
    if (def.contador && s.valorContador(item) <= 0) return;
    if (def.golpe && !s.golpeDoItem(item)) return;
    s.sincronizarEfeito(item).catch((err) =>
      console.error(`${MODULE_ID} | Falha ao sincronizar automação`, err)
    );
  });

  Hooks.on('deleteItem', (item, options, userId) => {
    invalidarIndices();
    s.engenhocas.aoMudarItem(item);
    if (item.actor) s.engenhocas.atualizarPaineis(item.actor);
    if (item.type === 'poder') item.actor?.sheet?.render(false);
    if (!automacoesAtivas() || userId !== game.user.id) return;
    const ator = item.actor;
    if (!ator?.isOwner) return;
    s.aura.cancelarPorItem(ator, item.id).catch((err) =>
      console.error(`${MODULE_ID} | Falha ao encerrar aura do item apagado`, err));
    s.danoContinuo.aoPerderItem(item, userId).catch((err) =>
      console.error(`${MODULE_ID} | Falha ao encerrar o dano contínuo do item apagado`, err));
    for (const efeito of s.efeitosDoItem(ator, item.id)) {
      efeito.delete().catch((err) =>
        console.error(`${MODULE_ID} | Falha ao remover efeito da automação`, err)
      );
    }
    // Sem a marca, o Espreitar perde o bônus que dependia dela.
    if (s.definicaoDe(item)?.marca) {
      s.sincronizarMarca(ator).catch((err) =>
        console.error(`${MODULE_ID} | Falha ao sincronizar as marcas da presa`, err));
    }
  });

  Hooks.on('canvasReady', () => {
    invalidarIndices();
    if (automacoesAtivas()) s.amizade.agendar();
    s.aura.aoTrocarCena(canvas?.scene?.id).catch((err) =>
      console.error(`${MODULE_ID} | Falha ao trocar a cena das auras`, err));
  });
}
