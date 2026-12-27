/**
 * T20 Hayd GMTools | Categorias na janela de uso
 *
 * Com muitos aprimoramentos a lista vira uma sopa. A lista ganha títulos
 * discretos, cada um só quando o grupo dele tem alguma linha:
 *
 *   Manobra / Flanqueando / Investida / Posição elevada / Ataque mirado  ← topo fixo, sem título
 *   Melhorias e encantos      ← efeitos cujo dono é o próprio item
 *   Outros                    ← o resto
 *
 * Só reordena linhas que o sistema e os outros scripts já desenharam; nada
 * muda no formulário enviado. Este arquivo carrega por último no module.json
 * para rodar depois da Manobra e do Flanqueando.
 */

import { ID_EFEITO_FLANCO } from './scripts/flanco.mjs';
import { ID_EFEITO_ELEVADA, ID_EFEITO_INVESTIDA } from './scripts/situacionais.mjs';
import { idsOcultos } from './scripts/janela-uso-ocultar.mjs';
import { arrumarLinhasDeUso } from './scripts/linhas-de-uso.mjs';

const t = (chave) => game.i18n.localize(`T20HaydGMTools.${chave}`);

function idDaLinha(linha) {
  return linha.querySelector('input[name$=".aplica"]')?.name.match(/^aprs\.([^.]+)\.aplica$/)?.[1];
}

function ehDoItem(efeito, item) {
  const dono = efeito?.parent;
  if (!dono || dono.documentName !== 'Item') return false;
  return dono.id === item.id || (!!dono.uuid && dono.uuid === item.uuid);
}

function titulo(texto) {
  const li = document.createElement('li');
  li.className = 't20g-categoria';
  li.textContent = texto;
  return li;
}

/**
 * Topo fixo, sempre nesta ordem: Manobra (com as linhas dela), Flanqueando,
 * Investida, Posição elevada e Ataque mirado. Cada script põe a sua linha
 * onde dá; este, que roda por último, arruma a ordem.
 */
function ordenarTopo(lista) {
  const daLinha = (id) => lista.querySelector(`input[name="aprs.${id}.aplica"]`)?.closest('li');
  const ordem = [
    lista.querySelector(':scope > .t20g-manobra'),
    ...lista.querySelectorAll(':scope > .t20g-manobra-filha'),
    daLinha(ID_EFEITO_FLANCO),
    daLinha(ID_EFEITO_INVESTIDA),
    daLinha(ID_EFEITO_ELEVADA),
    lista.querySelector(':scope > .t20g-mirado')
  ].filter(Boolean);
  const cabecalho = lista.querySelector(':scope > .items-header');
  if (cabecalho) cabecalho.after(...ordem);
  else lista.prepend(...ordem);
}

Hooks.on('renderAbilityUseDialog', (app, html) => {
  const item = app?.item;
  const raiz = html?.[0] ?? html;
  const form = raiz?.querySelector?.('#ability-use-form') ?? raiz;
  const lista = form?.querySelector?.('.aprimoramentos-list');
  if (!lista) return;
  ordenarTopo(lista);
  const efeitos = new Map((item?.applicableOnUseEffects ?? item?.validOnUseEffects ?? []).map((ef) => [ef.id, ef]));
  arrumarLinhasDeUso(lista, item, efeitos);
  // Linhas que o jogador escondeu (Gerenciar automações): somem e não se aplicam.
  for (const id of idsOcultos(item?.actor)) {
    const linha = lista.querySelector(`input[name="aprs.${id}.aplica"]`)?.closest('li');
    if (!linha) continue;
    linha.classList.add('t20g-oculto');
    const caixa = linha.querySelector('input[type=checkbox]');
    if (caixa) caixa.checked = caixa.defaultChecked = false;
  }
  // Armas: "Melhorias e encantos"; magias: "Aprimoramentos" (os da própria magia).
  const rotulo = { arma: 'CategoriaMelhorias', magia: 'CategoriaAprimoramentos' }[item?.type];
  if (!rotulo || lista.querySelector('.t20g-categoria')) return;

  const melhorias = [];
  const outros = [];
  for (const linha of lista.children) {
    // Manobra, Flanqueando e as situações de combate (Investida, Posição elevada) ficam no topo.
    // Linhas ocultas (as duas do Ataque mirado) não contam: senão criam um "Outros" vazio.
    if (linha.matches('.items-header, .t20g-manobra, .t20g-manobra-filha, .t20g-situacional, .t20g-mirado, .t20g-oculto')) continue;
    const id = idDaLinha(linha);
    if (id === ID_EFEITO_FLANCO) continue;
    (ehDoItem(efeitos.get(id), item) ? melhorias : outros).push(linha);
  }
  if (melhorias.length) lista.append(titulo(t(rotulo)), ...melhorias);
  if (outros.length) lista.append(titulo(t('CategoriaOutros')), ...outros);
});
