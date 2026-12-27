/** Campos das ações e das regras da mesa em HTML. */
import { esc } from './texto.mjs';

const opcoesHtml = (opcoes, atual) => (opcoes ?? []).map((o) => `<option value="${esc(o.valor)}" ${String(o.valor) === String(atual) ? 'selected' : ''}>${esc(o.rotulo)}</option>`).join('');

/** Poucas opções curtas viram um seletor deslizante; o resto, uma lista. */
const letras = (c) => c.opcoes.reduce((n, o) => n + o.rotulo.length, 0);
const cabeEmPilulas = (c) => c.opcoes.length > 1 && c.opcoes.length <= 4 && letras(c) <= 44;

function controle(c, valor, travado) {
  const attr = `data-campo="${esc(c.id)}" ${travado ? 'disabled' : ''}`;
  if (c.tipo === 'area') return `<textarea class="t20g-campo" rows="3" ${attr} placeholder="${esc(c.exemplo ?? '')}">${esc(valor)}</textarea>`;
  if (c.tipo === 'numero') {
    const lim = `${c.min !== undefined ? `min="${c.min}"` : ''} ${c.max !== undefined ? `max="${c.max}"` : ''}`;
    return `<input type="number" class="t20g-campo" ${attr} ${lim} step="any" value="${esc(valor)}">`;
  }
  if (c.grupos) return `<select class="t20g-campo" ${attr}>${c.grupos.map((g) => `<optgroup label="${esc(g.rotulo)}">${opcoesHtml(g.opcoes, valor)}</optgroup>`).join('')}</select>`;
  if (c.tipo === 'select') {
    if (cabeEmPilulas(c)) return `<div class="t20g-parc-seletor" data-pill="campo-${esc(c.id)}" role="radiogroup">${c.opcoes.map((o) => `
      <button type="button" role="radio" aria-checked="${String(o.valor) === String(valor)}" class="${String(o.valor) === String(valor) ? 'ativo' : ''}" data-acao="opcao" data-id="${esc(c.id)}" data-valor="${esc(o.valor)}" ${travado ? 'disabled' : ''}>${esc(o.rotulo)}</button>`).join('')}</div>`;
    return `<select class="t20g-campo" ${attr}>${opcoesHtml(c.opcoes, valor)}</select>`;
  }
  if (c.tipo === 'item') {
    const doc = valor ? fromUuidSync(valor) : null;
    if (!valor) return `<div class="t20g-ea-solta" data-solta="${esc(c.id)}"><i class="fa-solid fa-hand-holding" aria-hidden="true"></i><span>${esc(c.dica ?? 'Arraste um item para cá.')}</span></div>`;
    return `<div class="t20g-ea-solta cheia" data-solta="${esc(c.id)}">${doc?.img ? `<img src="${esc(doc.img)}" alt="">` : ''}<span>${esc(doc?.name ?? 'Item')}</span>
      ${travado ? '' : `<button type="button" class="t20g-btn t20g-btn--icone t20g-btn--fantasma" data-acao="tirar-item" data-id="${esc(c.id)}" aria-label="Tirar" data-tooltip="Tirar"><i class="fa-solid fa-xmark"></i></button>`}</div>`;
  }
  return `<input type="text" class="t20g-campo" ${attr} value="${esc(valor)}" placeholder="${esc(c.exemplo ?? '')}">`;
}

export function htmlDoCampo(c, valor, { travado = false } = {}) {
  if (c.tipo === 'aviso') return `<p class="t20g-ea-aviso"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> ${esc(c.texto)}</p>`;
  if (c.tipo === 'caixa') return `<label class="t20g-ea-caixa" ${c.dica ? `data-tooltip="${esc(c.dica)}"` : ''}><input type="checkbox" data-campo="${esc(c.id)}" ${valor ? 'checked' : ''} ${travado ? 'disabled' : ''}><span>${esc(c.rotulo)}</span></label>`;
  const largo = ['area', 'item'].includes(c.tipo) ? 'largo' : c.largo || (c.tipo === 'select' && !c.grupos && cabeEmPilulas(c) && letras(c) + 3 * c.opcoes.length > 34) ? 'duplo' : '';
  return `<div class="t20g-grupo-campo ${largo} t20g-ea-${c.tipo}"><label>${esc(c.rotulo)}</label>${controle(c, valor, travado)}${c.dica && c.tipo !== 'item' ? `<small>${esc(c.dica)}</small>` : ''}</div>`;
}

/** Tabela editável das regras (as mesas de jogo, por exemplo). */
export function htmlDaTabela(a, linhas) {
  return `<div class="t20g-ea-tabela largo"><span class="t20g-ea-rotulo">${esc(a.rotulo)}</span><table><thead><tr>${a.colunas.map((c) => `<th>${esc(c.rotulo)}</th>`).join('')}<th></th></tr></thead>
    <tbody>${linhas.map((l, i) => `<tr>${a.colunas.map((c) => `<td>${c.opcoes
    ? `<select class="t20g-campo" data-tabela="${esc(a.id)}" data-linha="${i}" data-coluna="${esc(c.id)}">${opcoesHtml(c.opcoes, l[c.id])}</select>`
    : `<input class="t20g-campo" type="${c.tipo === 'numero' ? 'number' : 'text'}" data-tabela="${esc(a.id)}" data-linha="${i}" data-coluna="${esc(c.id)}" value="${esc(l[c.id])}">`}</td>`).join('')}
      <td><button type="button" class="t20g-btn t20g-btn--icone t20g-btn--fantasma" data-acao="tirar-linha" data-tabela="${esc(a.id)}" data-linha="${i}" aria-label="Tirar a linha" data-tooltip="Tirar"><i class="fa-solid fa-xmark"></i></button></td></tr>`).join('')}</tbody></table>
    <button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="por-linha" data-tabela="${esc(a.id)}"><i class="fa-solid fa-plus"></i> Acrescentar</button></div>`;
}

export function valorDoCampo(el) {
  if (el.type === 'checkbox') return el.checked;
  if (el.type === 'number') return el.value === '' ? 0 : Number(el.value);
  return el.value;
}
