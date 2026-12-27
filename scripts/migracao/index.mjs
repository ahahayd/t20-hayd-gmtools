/**
 * Migração do Foundry 13 para o 14, do lado do Tormenta20. Três partes:
 *   - a janela que prepara o mundo (v13) e revisa o que sobrou (v14);
 *   - a conversão de tudo que entra num mundo v14 no formato antigo;
 *   - remendos para o sistema: a ficha que quebra com poder de ataque, a
 *     fórmula com atributo que ignorava os bônus, o dano no começo do turno e o
 *     efeito preso a um item que aparecia em todos e os botões de condição do
 *     cartão, que o sistema achava no meio de outras palavras.
 */

import { atalhoDeMenu } from '../atalho-menu.mjs';
import { aguardarMigracaoDoSistema, comCondicoesProntas, ehV14 } from '../versao.mjs';
import { registrarErro } from '../parceiros/registro.mjs';
import { converterAtor, converterEfeito, converterItem } from './converter.mjs';
import { abrirMigracao, conferirMigracao } from './janela.mjs';
import { ehAntigo } from './plano.mjs';
import { aceitarOrigemDeCompendio, acertarCondicoes, adiarAtributos, cartaoSemUso, danoNoTurno, darPropriedades, destrancarLocais, ignorarGuardados, marcarEfeitos, restringirPorNome } from './remendo.mjs';

const MODULE_ID = 't20-hayd-gmtools';

Hooks.once('init', () => {
  // As fichas são calculadas logo depois do init: no setup já seria tarde.
  if (ehV14()) {
    darPropriedades(CONFIG.Item.dataModels);
    adiarAtributos(foundry.documents.ActiveEffect);
    aceitarOrigemDeCompendio(CONFIG.ActiveEffect.documentClass);
    danoNoTurno(CONFIG.Combat.documentClass);
    restringirPorNome(CONFIG.Item.documentClass);
    ignorarGuardados(CONFIG.Item.documentClass, CONFIG.Actor.documentClass);
    cartaoSemUso(CONFIG.Item.documentClass);
  } else Hooks.on('preUpdateCombat', marcarEfeitos);
  game.settings.register(MODULE_ID, 'migracaoRevista', { scope: 'world', config: false, type: String, default: '' });
  const v = ehV14() ? '14' : '13';
  game.settings.registerMenu(MODULE_ID, 'migracaoMenu', {
    name: `T20HaydGMTools.Migracao.Menu${v}Nome`,
    label: `T20HaydGMTools.Migracao.Menu${v}Botao`,
    hint: `T20HaydGMTools.Migracao.Menu${v}Dica`,
    icon: 'fa-solid fa-truck-arrow-right',
    restricted: true,
    type: atalhoDeMenu(abrirMigracao)
  });
});

// Os compêndios só existem depois do setup. A migração do sistema já começou, mas chega neles no fim.
Hooks.once('ready', () => {
  if (!ehV14()) return;
  const feita = game.settings.get('tormenta20', 'systemMigrationVersion');
  if (!game.users.activeGM?.isSelf || !feita || !foundry.utils.isNewerVersion('1.6.0', feita)) return;
  Promise.all([destrancarLocais(game.packs, game.modules), aguardarMigracaoDoSistema()])
    .then(([trancar]) => trancar()).catch(registrarErro('destrancar os compêndios da campanha'));
});

/**
 * As últimas mensagens são desenhadas enquanto o sistema ainda prepara as condições, e o botão delas
 * fica escrito "@STATUS[lento]". Com tudo pronto, desenha essas de novo.
 */
comCondicoesProntas(() => {
  if (!ehV14()) return;
  for (const li of ui.chat?.element?.querySelectorAll('[data-message-id]') ?? []) {
    const msg = li.textContent.includes('@STATUS[') && game.messages.get(li.dataset.messageId);
    if (msg) ui.chat.updateMessage(msg, { notify: false });
  }
});

Hooks.on('preCreateChatMessage', (doc) => {
  if (!ehV14() || !doc.content?.includes('item-card')) return;
  const [, ator] = /data-actor-id="([^"]*)"/.exec(doc.content) ?? [];
  const [, id] = /data-item-id="([^"]*)"/.exec(doc.content) ?? [];
  const dono = ChatMessage.getSpeakerActor?.(doc.speaker) ?? game.actors.get(ator);
  const novo = acertarCondicoes(doc.content, {
    descricao: dono?.items.get(id)?.system.description?.value ?? '',
    condicoes: CONFIG.statusEffects.map((s) => ({ id: s.id, nome: game.i18n.localize(s.name) })),
    automaticos: [...(dono?.allApplicableEffects?.() ?? [])].filter((ef) => ef.getFlag(MODULE_ID, 'automacaoOrigem')).map((ef) => ef.description)
  });
  if (novo !== doc.content) doc.updateSource({ content: novo });
});

/* ── O que entra no mundo no formato antigo ────────────────────── */

const temAntigo = (dados) => dados.effects?.some(ehAntigo) || dados.items?.some((i) => i.effects?.some(ehAntigo));

/** Troca as listas inteiras: aqui o documento ainda não existe no servidor. */
const trocar = (doc, mudancas) => doc.updateSource(mudancas, { recursive: false });

Hooks.on('preCreateActor', (doc) => {
  if (!ehV14()) return;
  const antes = doc.toObject();
  const antigo = temAntigo(antes);
  // Sem nada no formato antigo e sem cópia na ficha não há o que casar.
  if (!antigo && !antes.effects?.length) return;
  const depois = converterAtor(antes);
  if (!antigo && depois.effects.length === antes.effects.length) return;
  trocar(doc, { effects: depois.effects, items: depois.items });
});

Hooks.on('preCreateItem', (doc) => {
  if (!ehV14()) return;
  const antes = doc.toObject();
  if (temAntigo(antes)) trocar(doc, { effects: converterItem(antes).effects });
});

Hooks.on('preCreateActiveEffect', (doc) => {
  if (!ehV14()) return;
  const antes = doc.toObject();
  if (!ehAntigo(antes)) return;
  const { _id, _stats, ...depois } = converterEfeito(antes, doc.parent, { naFicha: doc.parent?.documentName === 'Actor' });
  trocar(doc, depois);
});

/** As mudanças que um token sem vínculo guarda por cima da ficha. */
function deltaConvertido(token) {
  if (!token.delta || !temAntigo(token.delta)) return null;
  const dono = { name: game.actors.get(token.actorId)?.name ?? token.name };
  return {
    ...token.delta,
    items: (token.delta.items ?? []).map(converterItem),
    effects: (token.delta.effects ?? []).map((ef) => converterEfeito(ef, dono, { naFicha: true }))
  };
}

Hooks.on('preCreateToken', (doc) => {
  if (!ehV14() || !doc._source.delta) return;
  const delta = deltaConvertido(doc.toObject());
  if (delta) doc.updateSource({ delta });
});

Hooks.on('preCreateScene', (doc) => {
  if (!ehV14() || !doc._source.tokens?.some((k) => k.delta && temAntigo(k.delta))) return;
  trocar(doc, { tokens: doc.toObject().tokens.map((k) => { const delta = deltaConvertido(k); return delta ? { ...k, delta } : k; }) });
});

Hooks.once('ready', async () => {
  if (!ehV14() || !game.users.activeGM?.isSelf) return;
  await aguardarMigracaoDoSistema();
  await conferirMigracao().catch(registrarErro('conferir a migração'));
});
