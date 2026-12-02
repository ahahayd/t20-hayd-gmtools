/**
 * T20 Hayd GMTools | Submenu "Combate e regras opcionais"
 *
 * As regras opcionais dos livros (combate, críticos, morte, cena, mesa) e as
 * automações de combate da janela de uso (manobra, flanco, penalidade) são
 * muitas para a lista principal de configurações. Elas continuam registradas
 * onde nasceram, cada uma no seu arquivo; aqui saem da lista (config: false)
 * e vão para uma janela própria, aberta por um botão só. Salvar grava pelo
 * `game.settings.set`, então o `onChange` de cada uma roda normalmente.
 */

import { atalhoDeMenu } from './scripts/atalho-menu.mjs';

const MODULE_ID = 't20-hayd-gmtools';
const MENU = 'regrasOpcionaisMenu';

/** Grupos da janela. `depende`: a opção só vale com a outra ligada (fica recuada). */
const GRUPOS = [
  { rotulo: 'RegrasGrupoCombate', icone: 'fa-swords', chaves: ['manobraUso', 'flanqueamento', 'investida', 'posicaoElevada', 'camuflagem', 'fortificacao', 'chancesModo', 'limitePm', 'ataquesMirados', 'penalidadeArmaduraUso'] },
  {
    rotulo: 'RegrasGrupoCriticos', icone: 'fa-burst', chaves: ['efeitosCriticos', 'efeitosCriticosRolagem', 'falhasCriticas', 'falhasCriticasTabela'],
    depende: { efeitosCriticosRolagem: 'efeitosCriticos', falhasCriticasTabela: 'falhasCriticas' }
  },
  {
    rotulo: 'RegrasGrupoMorte', icone: 'fa-skull', chaves: ['morteRegra', 'morteLesoes', 'morteFerimentoPermanente', 'morteDesafiando', 'morteDesafiandoCruel', 'morteMarcarMorto'],
    depende: { morteDesafiandoCruel: 'morteDesafiando' }
  },
  {
    rotulo: 'RegrasGrupoCena', icone: 'fa-mountain-sun', chaves: ['cenaTormenta20', 'cenaTormentaDescanso'],
    depende: { cenaTormentaDescanso: 'cenaTormenta20' }
  },
  { rotulo: 'RegrasGrupoMesa', icone: 'fa-dungeon', chaves: ['perigosComplexos', 'extrairRecursos', 'culinaria', 'culinariaAvancada'],
    depende: { culinariaAvancada: 'culinaria' } }
];

const TODAS = GRUPOS.flatMap((g) => g.chaves);

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));
const t = (chave) => game.i18n.localize(`T20HaydGMTools.${chave}`);
const loc = (texto) => (texto ? game.i18n.localize(texto) : '');
const definicao = (chave) => game.settings.settings.get(`${MODULE_ID}.${chave}`);

/** Campos que não são texto livre: escolher uma Tabela de Rolagem do mundo. */
const CAMPOS_DE_TABELA = new Set(['falhasCriticasTabela']);

function campoDeTabela(nome, valor) {
  const atual = String(valor ?? '');
  const tabelas = (game.tables?.contents ?? []).slice().sort((a, b) => a.name.localeCompare(b.name));
  const conhecida = tabelas.some((tb) => tb.uuid === atual || tb.name === atual);
  const opcoes = tabelas.map((tb) => `<option value="${esc(tb.uuid)}" ${tb.uuid === atual || tb.name === atual ? 'selected' : ''}>${esc(tb.name)}</option>`).join('');
  return `<select name="${nome}"><option value="">${esc(t('RegrasNenhumaTabela'))}</option>${opcoes}
    ${atual && !conhecida ? `<option value="${esc(atual)}" selected>${esc(atual)}</option>` : ''}</select>`;
}

function campo(chave, def, valor) {
  const nome = esc(chave);
  if (CAMPOS_DE_TABELA.has(chave)) return campoDeTabela(nome, valor);
  if (def.choices) {
    const opcoes = Object.entries(def.choices)
      .map(([v, rotulo]) => `<option value="${esc(v)}" ${String(valor) === v ? 'selected' : ''}>${esc(loc(rotulo))}</option>`).join('');
    return `<select name="${nome}">${opcoes}</select>`;
  }
  if (def.type === Boolean) return `<input type="checkbox" name="${nome}" ${valor ? 'checked' : ''}>`;
  if (def.type === Number) return `<input type="number" name="${nome}" value="${esc(valor)}">`;
  return `<input type="text" name="${nome}" value="${esc(valor)}">`;
}

class JanelaRegrasOpcionais extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: 't20g-regras-opcionais',
    tag: 'form',
    classes: ['t20g-regras-janela'],
    window: { title: 'T20HaydGMTools.RegrasTitulo', icon: 'fa-solid fa-swords', resizable: true },
    position: { width: 560, height: 640 },
    form: { handler: JanelaRegrasOpcionais.salvar, closeOnSubmit: true }
  };

  async _renderHTML() {
    const grupos = GRUPOS.map((grupo) => {
      const linhas = grupo.chaves.map((chave) => {
        const def = definicao(chave);
        if (!def) return '';
        const pai = grupo.depende?.[chave];
        return `<div class="form-group${pai ? ' t20g-regras-filha' : ''}" ${pai ? `data-depende="${esc(pai)}"` : ''}>
            <label>${esc(loc(def.name))}</label>
            <div class="form-fields">${campo(chave, def, game.settings.get(MODULE_ID, chave))}</div>
            ${def.hint ? `<p class="hint">${esc(loc(def.hint))}</p>` : ''}
          </div>`;
      }).join('');
      return `<fieldset><legend><i class="fa-solid ${grupo.icone}"></i> ${esc(t(grupo.rotulo))}</legend>${linhas}</fieldset>`;
    }).join('');
    const corpo = document.createElement('div');
    corpo.className = 't20g-regras-corpo';
    corpo.innerHTML = `<div class="t20g-regras-lista">${grupos}</div>
      <footer class="form-footer"><button type="submit"><i class="fa-solid fa-floppy-disk"></i> ${esc(t('RegrasSalvar'))}</button></footer>`;
    return corpo;
  }

  _replaceHTML(resultado, conteudo) {
    conteudo.replaceChildren(resultado);
  }

  _onRender() {
    // Opção dependente fica apagada enquanto a opção mãe está desligada.
    const form = this.element;
    const atualizar = () => {
      for (const filha of form.querySelectorAll('[data-depende]')) {
        const mae = form.querySelector(`[name="${CSS.escape(filha.dataset.depende)}"]`);
        const ligada = mae?.type === 'checkbox' ? mae.checked : !!mae?.value;
        filha.classList.toggle('t20g-regras-inativa', !ligada);
      }
    };
    form.addEventListener('change', atualizar);
    atualizar();
  }

  static async salvar(_evento, form) {
    for (const chave of TODAS) {
      const def = definicao(chave);
      const entrada = form.elements.namedItem(chave);
      if (!def || !entrada) continue;
      let valor;
      if (entrada.type === 'checkbox') valor = entrada.checked;
      else if (def.type === Number) valor = Number(entrada.value) || 0;
      else valor = entrada.value;
      if (valor !== game.settings.get(MODULE_ID, chave)) await game.settings.set(MODULE_ID, chave, valor);
    }
  }
}

Hooks.once('init', () => {
  game.settings.registerMenu(MODULE_ID, MENU, {
    name: 'T20HaydGMTools.RegrasMenuNome',
    label: 'T20HaydGMTools.RegrasMenuBotao',
    hint: 'T20HaydGMTools.RegrasMenuDica',
    icon: 'fa-solid fa-swords',
    restricted: true,
    type: atalhoDeMenu(() => new JanelaRegrasOpcionais().render({ force: true }))
  });
});

// Depois de todo mundo registrar: as opções saem da lista principal.
Hooks.once('setup', () => {
  for (const chave of TODAS) {
    const def = definicao(chave);
    if (def) def.config = false;
  }
});
