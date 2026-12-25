/**
 * Editor de parceiro: identidade, montaria e a lista de benefícios, com os três
 * níveis lado a lado. Trabalha num rascunho; nada vai para a ficha antes de Salvar.
 *
 * Uma ação é escrita como magia (execução, alcance, área em texto, resistência,
 * aprimoramentos) e vira um poder comum do Tormenta20.
 */

import { lerArea, metrosEmTexto, normalizarArea, quadradosDaArea } from './area.mjs';
import { deslizar } from './deslizar.mjs';
import { substituir } from './estado.mjs';
import { guardarModelo } from './modelos.mjs';
import { PRESETS } from './presets.mjs';
import { registrarErro } from './registro.mjs';
import { NIVEIS, PERIODOS, TIPOS_DE_BENEFICIO, completarParceiro, porNivel } from './regras.mjs';
import {
  ICONE_DO_TIPO, catalogoDeBonus, descreverBeneficio, descreverOpcao, esc, rotuloAlcance, rotuloAtributo, rotuloCondicao, rotuloDano,
  rotuloDuracao, rotuloEscola, rotuloExecucao, rotuloNivel, rotuloPericia, rotuloTipo, t, tiposDeDano
} from './texto.mjs';
import { mudancasDe, modoDaMudanca, usoDe } from '../versao.mjs';

const TIPOS = ['adepto', 'ajudante', 'assassino', 'atirador', 'combatente', 'companheiro', 'destruidor', 'fortao', 'guardiao',
  'magivocador', 'medico', 'perseguidor', 'vigilante', 'carga', 'familiar', 'mascote', 'melhorAmigo', 'escudeiro', 'genio'];
const CHAVES_DE_ROLAGEM = ['dano', 'danoDados', 'ataque', 'roll', 'melhor2', 'cd', 'margem', 'multiplicador', 'passos', 'ignoraRD', 'alcance', 'condicao'];
const ONDE = ['arma', 'cac', 'dist', 'magia', 'pericia', 'atributo', 'poder', 'consumivel'];
const CURAS = ['curapv', 'curatpv', 'curapm', 'curatpm'];
const EXEMPLOS_DE_AREA = ['cone de 6m', 'esfera de 6m de raio', 'quadrado de 3m', 'cubo de 4,5m', 'linha de 9m'];

const VAZIO = { fonte: '', nota: '' };

/** Benefício novo de cada tipo, já com os três níveis. */
const NOVO = {
  bonus: () => ({ tipo: 'bonus', chave: 'defesa', valores: ['1', '2', '3'] }),
  rolagem: () => ({ tipo: 'rolagem', onde: 'cac', nome: '', auto: true, mudancas: [{ chave: 'dano', valores: ['1d6', '1d8', '1d10'] }], custo: ['', '', ''], limite: { periodo: 'rodada', vezes: 1 } }),
  acao: () => ({
    tipo: 'acao', nome: t('AcaoNova'), niveis: [true, true, true], execucao: 'action', custo: ['1', '1', '1'], formula: ['2d6', '2d6', '2d6'],
    tipoDano: 'fogo', alcance: 'short', area: '', limite: { periodo: 'cena', vezes: 1 }, opcoes: []
  }),
  poder: () => ({ tipo: 'poder', nome: '', uuid: '', niveis: [true, true, true], seTiver: { custo: '', cd: '' } }),
  texto: () => ({ tipo: 'texto', textos: ['', '', ''] })
};

/* ─── Campos ─────────────────────────────────────────────────────────────── */

const opcao = (valor, rotulo, atual) => `<option value="${esc(valor)}" ${String(valor) === String(atual ?? '') ? 'selected' : ''}>${esc(rotulo)}</option>`;
const lista = (pares, atual) => pares.map(([v, r]) => opcao(v, r, atual)).join('');
const seletor = (campo, pares, atual, extra = '') => `<select class="t20g-campo" data-campo="${campo}" ${extra}>${lista(pares, atual)}</select>`;
const entrada = (campo, valor, extra = '') => `<input type="text" class="t20g-campo" data-campo="${campo}" value="${esc(valor)}" ${extra}>`;
const caixa = (campo, ligado, rotulo, dica = '', extra = '') => `<label class="t20g-parc-caixa" ${dica ? `data-tooltip="${esc(dica)}"` : ''}>
  <input type="checkbox" data-campo="${campo}" ${ligado ? 'checked' : ''} ${extra}> ${esc(rotulo)}</label>`;
const grupo = (rotulo, corpo, classe = '') => `<div class="t20g-grupo-campo ${classe}"><label>${esc(rotulo)}</label>${corpo}</div>`;

const doConfig = (tabela, rotulo, vazio) => [...(vazio === undefined ? [] : [['', vazio]]), ...Object.keys(tabela).map((k) => [k, rotulo(k)])];

/** Uma linha com um campo por nível. */
const tresNiveis = (rotulo, campo, valores, extra = '') => {
  const v = porNivel(valores);
  return `<div class="t20g-parc-tres"><span>${rotulo}</span>${[0, 1, 2].map((i) => entrada(`${campo}.${i}`, v[i], `placeholder="-" aria-label="${esc(rotuloNivel(i))}" ${extra}`)).join('')}</div>`;
};
const cabecaDosNiveis = () => `<div class="t20g-parc-tres t20g-parc-tres--topo"><span></span>${[0, 1, 2].map((i) => `<b>${esc(rotuloNivel(i))}</b>`).join('')}</div>`;
const niveisAtivos = (campo, niveis) => `<div class="t20g-parc-tres"><span>${esc(t('DisponivelNo'))}</span>${[0, 1, 2]
  .map((i) => `<label class="t20g-parc-nivel-caixa"><input type="checkbox" data-campo="${campo}.${i}" ${niveis?.[i] ? 'checked' : ''} aria-label="${esc(rotuloNivel(i))}"></label>`).join('')}</div>`;

const blocoDoLimite = (base, limite) => grupo(t('LimiteDeUso'), `<div class="t20g-parc-lado">
  ${limite?.periodo ? `<input type="number" min="1" class="t20g-campo t20g-parc-curto" data-campo="${base}.limite.vezes" value="${Number(limite.vezes) || 1}" aria-label="${esc(t('Vezes'))}">` : ''}
  ${seletor(`${base}.limite.periodo`, [['', t('SemLimite')], ...PERIODOS.map((p) => [p, t(`PorPeriodo.${p}`)])], limite?.periodo, 'data-refaz')}</div>`);

const tiposDaRolagem = () => [['', t('SemTipo')], ...tiposDeDano().map((k) => [k, rotuloDano(k)]), ['perda', rotuloDano('perda')], ...CURAS.filter((k) => CONFIG.T20.healingTypes?.[k]).map((k) => [k, rotuloDano(k)])];
const condicoes = () => [['', t('Nenhuma')], ...CONFIG.statusEffects.map((c) => [c.id, rotuloCondicao(c.id)]).sort((a, b) => a[1].localeCompare(b[1]))];

/** Desenho da área em quadrados de 1,5m, com quem usa na origem. */
export function desenhoDaArea(texto) {
  const area = lerArea(texto);
  if (!String(texto ?? '').trim()) return `<p class="t20g-apoio">${esc(t('AreaVazia'))}</p>`;
  if (!area) return `<p class="t20g-parc-area-aviso"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(t('AreaNaoLida'))}</p>`;
  const cels = quadradosDaArea(area);
  const circulo = area.forma === 'circulo';
  const xs = [...cels.map((c) => c.x), ...(circulo ? [] : [-1])], ys = cels.map((c) => c.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), l = Math.max(...xs) - x0 + 1, a = Math.max(...ys) - y0 + 1;
  const dono = circulo ? '<circle cx="0" cy="0" r="0.28" class="dono"/>' : `<circle cx="-0.5" cy="${area.forma === 'quadrado' ? a / 2 : 0.5}" r="0.32" class="dono"/>`;
  return `<div class="t20g-parc-area"><svg viewBox="${x0 - 0.1} ${y0 - 0.1} ${l + 0.2} ${a + 0.2}" aria-hidden="true">
      ${cels.map((c) => `<rect x="${c.x + 0.04}" y="${c.y + 0.04}" width="0.92" height="0.92" rx="0.12"/>`).join('')}${dono}</svg>
      <p><b>${esc(normalizarArea(texto))}</b><small>${esc(t('AreaLida', { quadrados: Math.round(area.metros / 1.5 * 10) / 10, metros: metrosEmTexto(area.metros) }))}</small></p></div>`;
}

/* ─── De um item do sistema para uma ação editável ───────────────────────── */

/** Muitas magias do compêndio trazem a resistência só no texto ("Reflexos reduz à metade"). */
function resistenciaDe({ pericia = '', atributo = '', txt = '' } = {}) {
  const achada = pericia ? null : /^(fort|refl|vont)[a-zç]*\s*/i.exec(txt);
  return achada ? { pericia: achada[1].toLowerCase(), atributo, txt: txt.slice(achada[0].length) } : { pericia, atributo, txt };
}

export function acaoDoItem(item) {
  const sys = item.system ?? {};
  const dano = (sys.rolls ?? []).find((r) => r.type === 'dano');
  const ativos = [true, true, true];
  const custoBase = Number(sys.ativacao?.custo) || 0;
  return {
    tipo: 'acao', nome: item.name, img: item.img, niveis: ativos,
    execucao: sys.ativacao?.execucao || 'action', custo: [custoBase, custoBase, custoBase].map(String),
    formula: [0, 1, 2].map(() => (dano?.parts ?? []).map((p) => p[0]).filter(Boolean).join(' + ')), tipoDano: dano?.parts?.[0]?.[1] ?? '',
    alcance: sys.alcance || '', area: sys.area ?? '', duracao: sys.duracao?.units || 'inst', duracaoValor: sys.duracao?.value || '',
    efeitoTexto: sys.alvo || sys.efeito || '',
    resistencia: resistenciaDe(sys.resistencia),
    limite: null,
    opcoes: [...(item.effects ?? [])].filter((e) => usoDe(e).onuse && usoDe(e).tipos.has('self')).map((e) => ({
      nivel: 0, custo: usoDe(e).custo ?? '', aumenta: usoDe(e).aumenta, exclusiva: false,
      nome: String(e.system?.abilityUse?.description || e.name).replace(/<[^>]+>/g, ''),
      mudancas: mudancasDe(e).map((c) => ({ key: c.key, mode: modoDaMudanca(c), value: String(c.value) }))
    }))
  };
}

/* ─── Janela ─────────────────────────────────────────────────────────────── */

class EditorParceiroApp extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes: ['t20g-ui', 't20g-parceiros', 't20g-parc-editor'],
    window: { icon: 'fa-solid fa-paw', resizable: true },
    position: { width: 980, height: 720 }
  };

  constructor(ator, parceiro, { novo = false, gravar = null } = {}) {
    super({ id: `t20g-parceiro-editor-${parceiro?.id ?? 'novo'}` });
    /** Onde salvar: na ficha ou, para o Mestre, na reserva. */
    this.gravar = gravar ?? ((p) => substituir(ator, p));
    this.novo = novo || !parceiro;
    this.pills = new Map();
    this.rascunho = completarParceiro(parceiro ?? { ...VAZIO, nome: t('ParceiroNovo'), emCena: true });
    this.abertos = new Set(this.rascunho.beneficios.filter((b) => b.chave === 'pericia.').map((b) => b.id));
  }

  get title() { return this.novo ? t('EditorNovo') : t('EditorDe', { nome: this.rascunho.nome }); }

  async _renderHTML() {
    const p = this.rascunho;
    return `<div class="t20g-parc-ficha" data-rola="ficha">
        <button type="button" class="t20g-parc-foto" data-acao="imagem" data-tooltip="${esc(t('TrocarImagem'))}" aria-label="${esc(t('TrocarImagem'))}"><img src="${esc(p.img)}" alt=""><span><i class="fa-solid fa-camera"></i></span></button>
        ${grupo(t('Nome'), entrada('nome', p.nome))}
        ${p.semNivel ? '' : grupo(t('NivelRotulo'), `<div class="t20g-parc-seletor" data-pill="nivel">${NIVEIS.map((_, i) => `<button type="button" class="${i === p.nivel ? 'ativo' : ''}" data-acao="nivel" data-valor="${i}">${esc(rotuloNivel(i))}</button>`).join('')}</div>`)}
        <section class="t20g-parc-agora"><h4>${esc(t('NesteNivel'))}</h4><ul data-agora>${this.htmlDoAgora()}</ul></section>
        ${grupo(t('Tipos'), `<div class="t20g-parc-chips">${[...new Set([...TIPOS, ...p.tipos.filter((x) => x !== 'montaria')])].map((x) => `<button type="button" class="t20g-parc-tipo ${p.tipos.includes(x) ? 'ativo' : ''}" aria-pressed="${p.tipos.includes(x)}" data-acao="tipo" data-valor="${x}">${esc(rotuloTipo(x))}</button>`).join('')}</div>`)}
        <div class="t20g-parc-caixas">
          ${caixa('montaria', !!p.montaria, t('EhMontaria'), t('EhMontariaDica'), 'data-refaz')}
          ${p.montaria ? grupo(t('TamanhoRotulo'), seletor('montaria.tamanho', doConfig(CONFIG.T20.actorSizes, (k) => game.i18n.localize(CONFIG.T20.actorSizes[k])), p.montaria.tamanho)) : ''}
          ${caixa('animal', p.animal, t('EhAnimal'), t('EhAnimalDica'))}
          ${caixa('contaNoLimite', p.contaNoLimite !== false, t('ContaNoLimite'), t('ContaNoLimiteDica'), 'data-refaz')}
          ${p.contaNoLimite !== false ? grupo(t('Peso'), `<input type="number" min="1" max="5" class="t20g-campo t20g-parc-curto" data-campo="peso" value="${Number(p.peso) || 1}">`) : ''}
        </div>
        ${grupo(t('Notas'), `<textarea class="t20g-campo" rows="3" data-campo="nota">${esc(p.nota)}</textarea>`)}
      </div>
      <div class="t20g-parc-oficina">
        <header><h3>${esc(t('Beneficios'))}</h3>
          <select class="t20g-campo" data-copiar aria-label="${esc(t('CopiarDe'))}"><option value="">${esc(t('CopiarDe'))}</option>${PRESETS.filter((x) => x.beneficios.length)
    .map((x) => [x.id, x.nome]).sort((a, b) => a[1].localeCompare(b[1])).map(([v, r]) => opcao(v, r)).join('')}</select></header>
        <div class="t20g-parc-lista" data-rola="lista">
          ${p.beneficios.map((b, i) => this.htmlDoBeneficio(b, i)).join('') || `<p class="t20g-parc-nada">${esc(t('SemBeneficios'))}</p>`}
          <div class="t20g-parc-novos"><span>${esc(t('AdicionarBeneficio'))}</span>${TIPOS_DE_BENEFICIO.map((x) => `<button type="button" data-acao="novo" data-valor="${x}">
            <i class="${ICONE_DO_TIPO[x]}"></i><b>${esc(t(`Ben.${x}`))}</b><small>${esc(t(`BenDica.${x}`))}</small></button>`).join('')}</div>
          <p class="t20g-parc-solte"><i class="fa-solid fa-hand-pointer"></i> ${esc(t('SolteItem'))}</p>
        </div>
        <footer>
          <button type="button" class="t20g-btn t20g-btn--fantasma" data-acao="modelo"><i class="fa-solid fa-bookmark"></i> ${esc(t('GuardarModelo'))}</button>
          <span class="t20g-parc-espaco"></span>
          <button type="button" class="t20g-btn" data-acao="cancelar">${esc(t('Cancelar'))}</button>
          <button type="button" class="t20g-btn t20g-btn--primario" data-acao="salvar"><i class="fa-solid fa-check"></i> ${esc(t('Salvar'))}</button>
        </footer>
      </div>`;
  }

  htmlDoAgora() {
    const p = this.rascunho;
    return p.beneficios.map((b) => [b, descreverBeneficio(b, p.nivel)]).filter(([, x]) => x)
      .map(([b, x]) => `<li><i class="${ICONE_DO_TIPO[b.tipo]}"></i><span>${esc(x)}</span></li>`).join('') || `<li><span>${esc(t('SemBeneficio'))}</span></li>`;
  }

  resumoDo(b) {
    const { nivel } = this.rascunho;
    const agora = descreverBeneficio(b, nivel);
    if (agora) return esc(agora);
    const depois = [0, 1, 2].find((n) => descreverBeneficio(b, n));
    return depois === undefined ? `<em>${esc(t('Vazio'))}</em>` : `<em>${esc(t('SoNo', { nivel: rotuloNivel(depois).toLowerCase() }))}</em> ${esc(descreverBeneficio(b, depois))}`;
  }

  htmlDoBeneficio(b, i) {
    const aberto = this.abertos.has(b.id);
    return `<article class="t20g-parc-ben ${aberto ? 'aberto' : ''}" data-ben="${i}">
        <header><button type="button" class="t20g-parc-ben-abrir" data-acao="abrir" data-valor="${esc(b.id)}" aria-expanded="${aberto}">
            <i class="${ICONE_DO_TIPO[b.tipo]}"></i><span><small>${esc(t(`Ben.${b.tipo}`))}</small><b data-resumo>${this.resumoDo(b)}</b></span><i class="fa-solid fa-chevron-down"></i></button>
          <button type="button" class="t20g-btn t20g-btn--fantasma t20g-btn--icone" data-acao="subir" data-valor="${i}" ${i ? '' : 'disabled'} data-tooltip="${esc(t('Subir'))}" aria-label="${esc(t('Subir'))}"><i class="fa-solid fa-arrow-up"></i></button>
          <button type="button" class="t20g-btn t20g-btn--fantasma t20g-btn--icone" data-acao="duplicar" data-valor="${i}" data-tooltip="${esc(t('Duplicar'))}" aria-label="${esc(t('Duplicar'))}"><i class="fa-solid fa-copy"></i></button>
          <button type="button" class="t20g-btn t20g-btn--fantasma t20g-btn--icone t20g-parc-perigo" data-acao="tirar" data-valor="${i}" data-tooltip="${esc(t('Tirar'))}" aria-label="${esc(t('Tirar'))}"><i class="fa-solid fa-trash"></i></button>
        </header>${aberto ? `<div class="t20g-parc-ben-corpo">${this[`corpo_${b.tipo}`](b, `beneficios.${i}`)}${this.htmlComum(b, `beneficios.${i}`)}</div>` : ''}</article>`;
  }

  /** Opções que valem para vários tipos. */
  htmlComum(b, base) {
    const partes = [];
    if (this.rascunho.montaria && b.tipo !== 'texto') partes.push(caixa(`${base}.quando`, b.quando === 'montado', t('SoMontadoRotulo')));
    if (['bonus', 'rolagem'].includes(b.tipo)) partes.push(caixa(`${base}.acumula`, b.acumula, t('Acumula'), t('AcumulaDica')));
    return partes.length ? `<div class="t20g-parc-caixas t20g-parc-caixas--linha">${partes.join('')}</div>` : '';
  }

  corpo_bonus(b, base) {
    const livre = String(b.chave).startsWith('livre.');
    const chaves = catalogoDeBonus().map((g) => `<optgroup label="${esc(g.nome)}">${g.itens.map(([v, r]) => opcao(v, r, livre ? 'livre.' : b.chave)).join('')}</optgroup>`).join('');
    const sentido = String(b.chave).startsWith('sentido.');
    return `${grupo(t('OQueMuda'), `<select class="t20g-campo" data-campo="${base}.chave" data-refaz>${chaves}</select>`)}
      ${livre ? `<div class="t20g-parc-grade2">${grupo(t('ChaveDoSistema'), `<input type="text" class="t20g-campo" data-livre="${base}.chave" value="${esc(b.chave.slice(6))}" placeholder="system.attributes.pv.temp">`)}
        ${grupo(t('Modo'), seletor(`${base}.modo`, [2, 5, 4, 3, 1, 0].map((m) => [m, t(`Modos.${m}`)]), b.modo ?? 2))}</div>` : ''}
      ${cabecaDosNiveis()}${sentido ? this.sentidoPorNivel(b, base) : tresNiveis(esc(t('Valor')), `${base}.valores`, b.valores)}`;
  }

  sentidoPorNivel(b, base) {
    return `<div class="t20g-parc-tres"><span>${esc(t('DisponivelNo'))}</span>${[0, 1, 2].map((i) => `<label class="t20g-parc-nivel-caixa"><input type="checkbox" data-um data-campo="${base}.valores.${i}" ${porNivel(b.valores)[i] ? 'checked' : ''}></label>`).join('')}</div>`;
  }

  corpo_rolagem(b, base) {
    const f = b.filtro ?? {};
    const filtros = b.onde === 'magia' ? `${grupo(t('Circulos'), entrada(`${base}.filtro.circulos`, (f.circulos ?? []).join(', '), `data-numeros placeholder="${esc(t('Todos'))}"`))}
        ${grupo(t('Escola'), seletor(`${base}.filtro.escolas`, doConfig(CONFIG.T20.spellSchools, rotuloEscola, t('Todas')), f.escolas?.length === 1 ? f.escolas[0] : '', 'data-lista'))}`
      : b.onde === 'pericia' ? grupo(t('Pericia'), seletor(`${base}.filtro.pericias`, doConfig(CONFIG.T20.pericias, rotuloPericia, t('Todas')), f.pericias?.length === 1 ? f.pericias[0] : '', 'data-lista')) : '';
    const varios = (f.escolas?.length > 1 || f.pericias?.length > 1)
      ? `<p class="t20g-apoio">${esc(t('ValePara', { lista: [...(f.escolas ?? []).map(rotuloEscola), ...(f.pericias ?? []).map(rotuloPericia)].join(', ') }))}</p>` : '';
    return `<div class="t20g-parc-grade2">
        ${grupo(t('OndeAparece'), seletor(`${base}.onde`, ONDE.map((o) => [o, t(`Onde.${o}`)]), b.onde, 'data-refaz'))}
        ${grupo(t('Situacao'), entrada(`${base}.nome`, b.nome ?? '', `placeholder="${esc(t('SituacaoExemplo'))}"`))}
        ${filtros}${blocoDoLimite(base, b.limite)}
      </div>${varios}
      ${cabecaDosNiveis()}
      ${(b.mudancas ?? []).map((m, j) => tresNiveis(`${seletor(`${base}.mudancas.${j}.chave`, CHAVES_DE_ROLAGEM.map((c) => [c, t(`ChaveRolagem.${c}`)]), m.chave, 'data-refaz')}
          ${m.chave === 'dano' ? seletor(`${base}.mudancas.${j}.tipo`, tiposDaRolagem(), m.tipo) : ''}
          <button type="button" class="t20g-btn t20g-btn--fantasma t20g-btn--icone" data-acao="tirar-mudanca" data-valor="${base}.mudancas.${j}" aria-label="${esc(t('Tirar'))}"><i class="fa-solid fa-xmark"></i></button>`,
    `${base}.mudancas.${j}.valores`, m.valores)).join('')}
      ${tresNiveis(esc(t('CustoEmPM')), `${base}.custo`, b.custo)}
      <button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="mais-mudanca" data-valor="${base}"><i class="fa-solid fa-plus"></i> ${esc(t('MaisMudanca'))}</button>
      <div class="t20g-parc-caixas t20g-parc-caixas--linha">${caixa(`${base}.auto`, b.auto, t('VemMarcado'), t('VemMarcadoDica'))}</div>`;
  }

  corpo_acao(b, base) {
    const r = b.resistencia ?? {};
    return `<div class="t20g-parc-grade3">
        ${grupo(t('Nome'), entrada(`${base}.nome`, b.nome ?? ''), 'dois')}
        ${blocoDoLimite(base, b.limite)}
        ${grupo(t('Execucao'), seletor(`${base}.execucao`, doConfig(CONFIG.T20.abilityActivationTypes, rotuloExecucao), b.execucao || 'action'))}
        ${grupo(t('Alcance'), seletor(`${base}.alcance`, doConfig(CONFIG.T20.distanceUnits, rotuloAlcance).filter(([k]) => !['m', 'km'].includes(k)), b.alcance || 'none'))}
        ${grupo(t('Duracao'), seletor(`${base}.duracao`, doConfig(CONFIG.T20.timePeriods, rotuloDuracao), b.duracao || 'inst'))}
        ${grupo(t('Alvo'), entrada(`${base}.efeitoTexto`, b.efeitoTexto ?? '', `placeholder="${esc(t('AlvoExemplo'))}"`))}
        ${grupo(t('Area'), `${entrada(`${base}.area`, b.area ?? '', `data-area list="t20g-parc-areas" placeholder="${esc(t('AreaExemplo'))}"`)}
          <datalist id="t20g-parc-areas">${EXEMPLOS_DE_AREA.map((a) => `<option value="${esc(a)}">`).join('')}</datalist>`)}
        <div class="t20g-parc-area-caixa" data-desenho="${base}">${desenhoDaArea(b.area)}</div>
        ${grupo(t('Resistencia'), seletor(`${base}.resistencia.pericia`, [['', t('Nenhuma')], ...['fort', 'refl', 'vont'].map((k) => [k, rotuloPericia(k)])], r.pericia))}
        ${grupo(t('AtributoCD'), seletor(`${base}.resistencia.atributo`, doConfig(CONFIG.T20.atributos, rotuloAtributo, '-'), r.atributo))}
        ${grupo(t('EfeitoResistencia'), entrada(`${base}.resistencia.txt`, r.txt ?? '', `placeholder="${esc(t('ResistenciaExemplo'))}"`))}
        ${grupo(t('TipoDeDano'), seletor(`${base}.tipoDano`, tiposDaRolagem(), b.tipoDano))}
        ${grupo(t('CausaCondicao'), seletor(`${base}.efeito.condicao`, condicoes(), b.efeito?.condicao))}
      </div>
      ${cabecaDosNiveis()}${niveisAtivos(`${base}.niveis`, b.niveis)}
      ${tresNiveis(esc(t('Rolagem')), `${base}.formula`, b.formula)}${tresNiveis(esc(t('CustoEmPM')), `${base}.custo`, b.custo)}
      ${grupo(t('Descricao'), `<textarea class="t20g-campo" rows="2" data-campo="${base}.descricao">${esc(b.descricao ?? '')}</textarea>`)}
      ${this.htmlDoEfeito(b, base)}
      <section class="t20g-parc-opcoes"><h4>${esc(t('Aprimoramentos'))}</h4><p class="t20g-apoio">${esc(t('AprimoramentosDica'))}</p>
        ${(b.opcoes ?? []).map((op, j) => this.htmlDaOpcao(op, `${base}.opcoes.${j}`)).join('')}
        <button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="mais-opcao" data-valor="${base}"><i class="fa-solid fa-plus"></i> ${esc(t('MaisOpcao'))}</button></section>`;
  }

  /** Bônus temporário que a ação entrega a quem ela ajuda. */
  htmlDoEfeito(b, base) {
    const mud = b.efeito?.mudancas ?? [];
    const chaves = (atual) => catalogoDeBonus().map((g) => `<optgroup label="${esc(g.nome)}">${g.itens.filter(([v]) => !v.endsWith('.')).map(([v, r]) => opcao(v, r, atual)).join('')}</optgroup>`).join('');
    return `<section class="t20g-parc-opcoes"><h4>${esc(t('EfeitoEmQuemRecebe'))}</h4><p class="t20g-apoio">${esc(t('EfeitoEmQuemRecebeDica'))}</p>
      ${mud.map((m, j) => `<div class="t20g-parc-lado"><select class="t20g-campo" data-campo="${base}.efeito.mudancas.${j}.chave">${chaves(m.chave)}</select>
        ${entrada(`${base}.efeito.mudancas.${j}.valor`, m.valor, `aria-label="${esc(t('Valor'))}"`)}
        <button type="button" class="t20g-btn t20g-btn--fantasma t20g-btn--icone" data-acao="tirar-mudanca" data-valor="${base}.efeito.mudancas.${j}" aria-label="${esc(t('Tirar'))}"><i class="fa-solid fa-xmark"></i></button></div>`).join('')}
      <div class="t20g-parc-lado"><button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="mais-efeito" data-valor="${base}"><i class="fa-solid fa-plus"></i> ${esc(t('MaisBonus'))}</button>
      ${mud.length ? grupo(t('Rodadas'), entrada(`${base}.efeito.rodadas`, b.efeito?.rodadas ?? '', `placeholder="${esc(t('AteFimDaCena'))}"`)) : ''}</div></section>`;
  }

  htmlDaOpcao(op, base) {
    const copiada = op.mudancas?.length;
    return `<div class="t20g-parc-opcao"><div class="t20g-parc-opcao-topo">
        <span class="t20g-parc-custo">+${entrada(`${base}.custo`, op.custo ?? '', `inputmode="numeric" aria-label="${esc(t('CustoEmPM'))}"`)} PM</span>
        ${entrada(`${base}.nome`, op.nome ?? '', `placeholder="${esc(descreverOpcao(op))}" aria-label="${esc(t('Descricao'))}"`)}
        ${seletor(`${base}.nivel`, [0, 1, 2].map((n) => [n, t('APartirDe', { nivel: rotuloNivel(n).toLowerCase() })]), op.nivel ?? 0, `aria-label="${esc(t('NivelRotulo'))}"`)}
        <button type="button" class="t20g-btn t20g-btn--fantasma t20g-btn--icone t20g-parc-perigo" data-acao="tirar-mudanca" data-valor="${base}" aria-label="${esc(t('Tirar'))}"><i class="fa-solid fa-trash"></i></button></div>
      ${copiada ? `<p class="t20g-apoio">${esc(t('OpcaoCopiada', { lista: op.mudancas.map((m) => `${m.key} ${m.value}`).join('; ') }))}</p>` : `<div class="t20g-parc-grade4">
        ${grupo(t('MudaDano'), entrada(`${base}.dano`, op.dano ?? '', 'placeholder="4d6"'))}
        ${grupo(t('Como'), seletor(`${base}.modoDano`, [['', t('ModoMuda')], ['soma', t('ModoSoma')]], op.modoDano))}
        ${grupo(t('MudaTipo'), seletor(`${base}.tipoDano`, [['', '-'], ...tiposDaRolagem().slice(1)], op.tipoDano))}
        ${grupo(t('MudaAlcance'), seletor(`${base}.alcance`, [['', '-'], ...['short', 'medium', 'long'].map((k) => [rotuloAlcance(k).toLowerCase(), rotuloAlcance(k)])], op.alcance))}
        ${grupo(t('MudaArea'), entrada(`${base}.area`, op.area ?? '', `data-area list="t20g-parc-areas" placeholder="${esc(t('AreaExemplo'))}"`))}
        ${grupo(t('SomaCD'), entrada(`${base}.cd`, op.cd ?? '', 'placeholder="2"'))}
        ${grupo(t('CausaCondicao'), seletor(`${base}.condicao`, condicoes(), op.condicao))}
        <div class="t20g-parc-caixas">${caixa(`${base}.aumenta`, op.aumenta, t('Aumenta'), t('AumentaDica'))}</div></div>`}</div>`;
  }

  corpo_poder(b, base) {
    return `<div class="t20g-parc-solte t20g-parc-solte--dentro ${b.nome ? 'cheio' : ''}" data-solte="${base}">${b.nome
      ? `<i class="fa-solid ${b.especie === 'magia' ? 'fa-wand-magic-sparkles' : 'fa-star'}"></i> <b>${esc(b.nome)}</b> ${b.uuid || b.dados ? '' : `<small>${esc(t('ProcuradoPeloNome'))}</small>`}
        <button type="button" class="t20g-btn t20g-btn--pequeno" data-acao="virar-acao" data-valor="${base}"><i class="fa-solid fa-pen"></i> ${esc(t('VirarAcao'))}</button>`
      : `<i class="fa-solid fa-hand-pointer"></i> ${esc(t('SolteAqui'))}`}</div>
      <div class="t20g-parc-grade3">${blocoDoLimite(base, b.limite)}
        ${grupo(t('SeTiverCusto'), entrada(`${base}.seTiver.custo`, b.seTiver?.custo ?? '', 'placeholder="-1"'))}
        ${grupo(t('SeTiverCD'), entrada(`${base}.seTiver.cd`, b.seTiver?.cd ?? '', 'placeholder="2"'))}</div>
      ${cabecaDosNiveis()}${niveisAtivos(`${base}.niveis`, b.niveis)}`;
  }

  corpo_texto(b, base) {
    return `<div class="t20g-parc-textos">${[0, 1, 2].map((i) => grupo(rotuloNivel(i), `<textarea class="t20g-campo" rows="2" data-campo="${base}.textos.${i}">${esc(porNivel(b.textos)[i])}</textarea>`)).join('')}</div>`;
  }

  /* ─── Render e eventos ──────────────────────────────────────────────── */

  _replaceHTML(html, conteudo) {
    const rolagens = [...conteudo.querySelectorAll('[data-rola]')].map((el) => [el.dataset.rola, el.scrollTop]);
    const foco = conteudo.contains(document.activeElement) ? document.activeElement?.dataset?.campo : null;
    conteudo.innerHTML = html;
    for (const [nome, topo] of rolagens) { const el = conteudo.querySelector(`[data-rola="${nome}"]`); if (el) el.scrollTop = topo; }
    if (foco) conteudo.querySelector(`[data-campo="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  }

  async _onRender(contexto, opcoes) {
    await super._onRender(contexto, opcoes);
    deslizar(this.element, this.pills);
  }

  async _onFirstRender(contexto, opcoes) {
    await super._onFirstRender(contexto, opcoes);
    const el = this.element;
    el.addEventListener('click', (ev) => {
      const alvo = ev.target.closest('[data-acao]');
      if (alvo && !alvo.disabled) this.agir(alvo.dataset.acao, alvo.dataset.valor).catch(registrarErro('editar o parceiro'));
    });
    el.addEventListener('input', (ev) => { if (ev.target.type !== 'checkbox' && ev.target.tagName !== 'SELECT') this.escrever(ev.target); });
    el.addEventListener('change', (ev) => {
      if (ev.target.matches('[data-copiar]')) return this.copiarDe(ev.target.value);
      if (ev.target.type === 'checkbox' || ev.target.tagName === 'SELECT') this.escrever(ev.target);
      return undefined;
    });
    el.addEventListener('dragover', (ev) => { ev.preventDefault(); el.classList.add('soltando'); });
    el.addEventListener('dragleave', (ev) => { if (!el.contains(ev.relatedTarget)) el.classList.remove('soltando'); });
    el.addEventListener('drop', (ev) => { el.classList.remove('soltando'); this.soltar(ev).catch(registrarErro('soltar no editor')); });
  }

  /** Leva um campo para o rascunho e atualiza só o que depende dele. */
  escrever(campo) {
    const p = this.rascunho;
    if (campo.dataset.livre) { foundry.utils.setProperty(p, campo.dataset.livre, `livre.${campo.value.trim()}`); return this.atualizarResumos(); }
    const caminho = campo.dataset.campo;
    if (!caminho) return undefined;
    let valor = campo.type === 'checkbox' ? campo.checked : campo.type === 'number' ? Number(campo.value) || 1 : campo.value;
    if (caminho === 'montaria') {
      p.montaria = valor ? { tamanho: 'gra', pericia: 'cava' } : null;
      p.tipos = p.tipos.filter((x) => x !== 'montaria');
      if (valor) p.tipos.unshift('montaria');
      return this.render();
    }
    if (caminho.endsWith('.quando')) valor = valor ? 'montado' : 'sempre';
    if ('um' in campo.dataset) valor = valor ? '1' : '';
    if ('numeros' in campo.dataset) valor = (valor.match(/\d+/g) ?? []).map(Number);
    if ('lista' in campo.dataset) valor = valor ? [valor] : [];
    if (caminho.endsWith('.nivel')) valor = Number(valor);

    const partes = caminho.split('.');
    let dono = p;
    for (const parte of partes.slice(0, -1)) dono = dono[parte] ??= {};
    dono[partes.at(-1)] = valor;
    if (caminho.endsWith('limite.periodo') && !valor) {
      const pai = partes.slice(0, -2).reduce((o, k) => o[k], p);
      pai.limite = null;
    }
    // Trocar o lugar da rolagem solta o filtro do lugar antigo.
    if (caminho.endsWith('.onde')) partes.slice(0, -1).reduce((o, k) => o[k], p).filtro = undefined;
    if ('refaz' in campo.dataset) return this.render();
    if ('area' in campo.dataset && !caminho.includes('.opcoes.')) {
      const desenho = this.element.querySelector(`[data-desenho="${CSS.escape(partes.slice(0, -1).join('.'))}"]`);
      if (desenho) desenho.innerHTML = desenhoDaArea(valor);
    }
    if ('area' in campo.dataset) campo.classList.toggle('invalido', !!String(valor).trim() && !normalizarArea(valor));
    return this.atualizarResumos();
  }

  atualizarResumos() {
    const el = this.element;
    el.querySelector('[data-agora]').innerHTML = this.htmlDoAgora();
    for (const art of el.querySelectorAll('[data-ben]')) {
      const b = this.rascunho.beneficios[Number(art.dataset.ben)];
      if (b) art.querySelector('[data-resumo]').innerHTML = this.resumoDo(b);
    }
  }

  juntar(novos) {
    for (const b of novos) {
      const novo = { ...foundry.utils.deepClone(b), id: `b${foundry.utils.randomID(6)}` };
      this.rascunho.beneficios.push(novo);
      if (novos.length === 1) this.abertos.add(novo.id);
    }
    return this.render().then(() => { const l = this.element.querySelector('[data-rola="lista"]'); l?.querySelector('.t20g-parc-ben:last-of-type')?.scrollIntoView({ block: 'nearest' }); });
  }

  copiarDe(id) {
    const preset = PRESETS.find((x) => x.id === id);
    if (!preset) return null;
    if (preset.montaria && !this.rascunho.montaria) {
      this.rascunho.montaria = { ...preset.montaria };
      if (!this.rascunho.tipos.includes('montaria')) this.rascunho.tipos.unshift('montaria');
    }
    for (const tipo of preset.tipos) if (!this.rascunho.tipos.includes(tipo)) this.rascunho.tipos.push(tipo);
    return this.juntar(preset.beneficios);
  }

  /** Magia ou poder solto no editor: vira um benefício que entrega o item. */
  async soltar(ev) {
    ev.preventDefault();
    const dados = foundry.applications.ux.TextEditor.implementation.getDragEventData(ev);
    if (dados?.type !== 'Item') return null;
    const item = await fromUuid(dados.uuid);
    if (!item || !['magia', 'poder'].includes(item.type)) return ui.notifications.warn(t('SoMagiaOuPoder'));
    const novo = { ...NOVO.poder(), nome: item.name, especie: item.type, uuid: item.pack ? item.uuid : '' };
    // Item de uma ficha ou do mundo pode sumir: guarda uma cópia dele.
    if (!item.pack) novo.dados = item.toObject();
    const base = ev.target.closest?.('[data-solte]')?.dataset.solte;
    if (!base) return this.juntar([novo]);
    const i = Number(base.split('.')[1]);
    this.rascunho.beneficios[i] = { ...this.rascunho.beneficios[i], ...novo, dados: novo.dados, id: this.rascunho.beneficios[i].id };
    return this.render();
  }

  async virarAcao(base) {
    const i = Number(base.split('.')[1]);
    const b = this.rascunho.beneficios[i];
    const item = b.dados ?? (b.uuid ? await fromUuid(b.uuid) : null);
    if (!item) return ui.notifications.warn(t('ItemSumiu', { nome: b.nome }));
    this.rascunho.beneficios[i] = { ...acaoDoItem(item), niveis: b.niveis, limite: b.limite ?? null, quando: b.quando, id: b.id };
    return this.render();
  }

  async agir(acao, valor) {
    const p = this.rascunho;
    const em = (caminho) => caminho.split('.').reduce((o, k) => o?.[k], p);
    switch (acao) {
      case 'nivel': p.nivel = Number(valor); return this.render();
      case 'tipo': p.tipos = p.tipos.includes(valor) ? p.tipos.filter((x) => x !== valor) : [...p.tipos, valor]; return this.render();
      case 'imagem': return this.escolherImagem();
      case 'abrir': if (!this.abertos.delete(valor)) this.abertos.add(valor); return this.render();
      case 'novo': return this.juntar([{ ...NOVO[valor](), ...(p.montaria && valor !== 'texto' ? { quando: 'montado' } : {}) }]);
      case 'tirar': p.beneficios.splice(Number(valor), 1); return this.render();
      case 'duplicar': return this.juntar([p.beneficios[Number(valor)]]);
      case 'subir': { const i = Number(valor); p.beneficios.splice(i - 1, 0, ...p.beneficios.splice(i, 1)); return this.render(); }
      case 'mais-mudanca': (em(valor).mudancas ??= []).push({ chave: 'ataque', valores: ['1', '1', '2'] }); return this.render();
      case 'mais-opcao': (em(valor).opcoes ??= []).push({ nivel: 0, custo: '1', dano: '' }); return this.render();
      case 'mais-efeito': { const b = em(valor); b.efeito ??= {}; (b.efeito.mudancas ??= []).push({ chave: 'defesa', valor: '2' }); return this.render(); }
      case 'tirar-mudanca': { const partes = valor.split('.'); const i = Number(partes.pop()); em(partes.join('.')).splice(i, 1); return this.render(); }
      case 'virar-acao': return this.virarAcao(valor);
      case 'modelo': await guardarModelo(p); return ui.notifications.info(t('ModeloGuardado', { nome: p.nome }));
      case 'cancelar': return this.close();
      case 'salvar': return this.salvar();
      default: return null;
    }
  }

  escolherImagem() {
    const Seletor = foundry.applications.apps.FilePicker.implementation;
    return new Seletor({ type: 'image', current: this.rascunho.img, callback: (img) => { this.rascunho.img = img; this.render(); } }).render(true);
  }

  async salvar() {
    const p = this.rascunho;
    p.nome = p.nome.trim() || t('ParceiroNovo');
    const ruins = p.beneficios.filter((b) => b.tipo === 'acao' && String(b.area ?? '').trim() && !normalizarArea(b.area));
    if (ruins.length) ui.notifications.warn(t('AreaNaoLidaSalvar', { nome: ruins[0].nome }));
    await this.gravar(p);
    this.aoSalvar?.();
    return this.close();
  }
}

/** Abre o editor. Sem `parceiro`, começa um do zero. */
export function abrirEditor(ator, parceiro, opcoes) {
  const app = new EditorParceiroApp(ator, parceiro, opcoes);
  app.aoSalvar = opcoes?.aoSalvar;
  app.render(true);
  return app;
}
