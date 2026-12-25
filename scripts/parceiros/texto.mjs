/**
 * Parceiros em palavras: rótulos das chaves e a frase curta de cada benefício
 * ("Defesa +2", "+1d8 de dano corpo a corpo, 1x por rodada").
 */

import { lerArea, metrosEmTexto } from './area.mjs';
import { NIVEIS, porNivel, temNivel } from './regras.mjs';

export const t = (chave, dados) => (dados
  ? game.i18n.format(`T20HaydGMTools.Parc.${chave}`, dados)
  : game.i18n.localize(`T20HaydGMTools.Parc.${chave}`));

export const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));

const loc = (valor) => (valor ? game.i18n.localize(valor) : '');
const rotuloDe = (tabela, chave) => { const v = tabela?.[chave]; return loc(v?.label ?? v) || chave; };

export const rotuloNivel = (nivel) => t(`Nivel.${NIVEIS[nivel] ?? NIVEIS[0]}`);
export const rotuloTipo = (tipo) => { const c = `T20HaydGMTools.Parc.Tipo.${tipo}`; return game.i18n.has(c) ? game.i18n.localize(c) : tipo; };
export const rotuloPericia = (k) => rotuloDe(CONFIG.T20.pericias, k);
export const rotuloDano = (k) => rotuloDe({ ...CONFIG.T20.damageTypes, ...CONFIG.T20.healingTypes }, k);
export const rotuloAtributo = (k) => rotuloDe(CONFIG.T20.atributos, k);
export const rotuloAlcance = (k) => rotuloDe(CONFIG.T20.distanceUnits, k);
export const rotuloExecucao = (k) => rotuloDe(CONFIG.T20.abilityActivationTypes, k);
export const rotuloDuracao = (k) => rotuloDe(CONFIG.T20.timePeriods, k);
export const rotuloEscola = (k) => rotuloDe(CONFIG.T20.spellSchools, k);
export const rotuloCondicao = (id) => loc(CONFIG.statusEffects.find((c) => c.id === id)?.name) || id;

/** Tipos de dano de verdade (sem o "dano" genérico e a perda de vida). */
export const tiposDeDano = () => Object.keys(CONFIG.T20.damageTypes).filter((k) => !['dano', 'perda'].includes(k));

/** Chaves de bônus sempre ativo, agrupadas para o seletor do editor. */
export function catalogoDeBonus() {
  const grupo = (nome, itens) => ({ nome: t(`GrupoBonus.${nome}`), itens });
  const fixas = (...chaves) => chaves.map((c) => [c, rotuloChave(c)]);
  return [
    grupo('defesas', fixas('defesa', 'resistencias')),
    grupo('ataque', fixas('ataque', 'ataque.cac', 'ataque.ad', 'dano', 'dano.cac', 'dano.ad', 'dano.mag')),
    grupo('pericias', [['pericia.', t('Escolher')], ['pericias', rotuloChave('pericias')],
      ...Object.keys(CONFIG.T20.pericias).map((k) => [`pericia.${k}`, rotuloPericia(k)])]),
    grupo('atributos', Object.keys(CONFIG.T20.atributos).map((k) => [`atributo.${k}`, rotuloAtributo(k)])),
    grupo('deslocamento', [...Object.keys(CONFIG.T20.movementTypes).map((k) => [`desloc.${k}`, rotuloChave(`desloc.${k}`)]), ['desloc.todos', rotuloChave('desloc.todos')]]),
    grupo('reducao', [['rd.dano', rotuloChave('rd.dano')], ...tiposDeDano().map((k) => [`rd.${k}`, rotuloChave(`rd.${k}`)])]),
    grupo('sentidos', Object.keys(CONFIG.T20.senses).map((k) => [`sentido.${k}`, rotuloChave(`sentido.${k}`)])),
    grupo('outros', [...fixas('carga', 'vestidos'), ['livre.', t('Chave.livre')]])
  ];
}

export function rotuloChave(chave) {
  const [grupo, alvo] = String(chave ?? '').split(/\.(.*)/s);
  switch (grupo) {
    case 'pericia': return alvo ? rotuloPericia(alvo) : t('EscolhaPericia');
    case 'atributo': return rotuloAtributo(alvo);
    case 'desloc':
      if (alvo === 'todos') return t('Chave.deslocTodos');
      return alvo === 'walk' ? t('Chave.desloc') : rotuloDe(CONFIG.T20.movementTypes, alvo);
    case 'rd': return alvo === 'dano' ? t('Chave.rd') : t('Chave.rdDe', { tipo: rotuloDano(alvo).toLowerCase() });
    case 'sentido': return rotuloDe(CONFIG.T20.senses, alvo);
    case 'livre': return alvo || t('Chave.livre');
    default: return t(`Chave.${String(chave).replace('.', '_')}`);
  }
}

const comSinal = (v) => (/^[+-]/.test(v) ? v : `+${v}`);

export function descreverLimite(limite) {
  if (!limite?.periodo) return '';
  return t(`Por.${limite.periodo}`, { vezes: Math.max(1, Number(limite.vezes) || 1) });
}

function descreverFiltro(filtro) {
  if (!filtro) return '';
  const partes = [];
  if (filtro.circulos?.length) partes.push(t('FiltroCirculos', { lista: filtro.circulos.map((c) => `${c}º`).join(', ') }));
  if (filtro.escolas?.length) partes.push(filtro.escolas.map(rotuloEscola).join(', '));
  if (filtro.pericias?.length) partes.push(filtro.pericias.map(rotuloPericia).join(', '));
  if (filtro.nome) partes.push(filtro.nome);
  return partes.join(', ');
}

function descreverMudanca({ chave, tipo }, valor) {
  switch (chave) {
    case 'dano': return t('Muda.dano', { valor: comSinal(valor), tipo: tipo ? ` (${rotuloDano(tipo).toLowerCase()})` : '' });
    case 'condicao': return t('Muda.condicao', { valor: rotuloCondicao(valor).toLowerCase() });
    case 'melhor2': return t('Muda.melhor2');
    case 'danoDados': case 'passos': return t(`Muda.${chave}${Math.abs(Number(valor)) > 1 ? 'Varios' : ''}`, { valor: comSinal(valor) });
    case 'ignoraRD': case 'alcance': return t(`Muda.${chave}`, { valor });
    default: return t(`Muda.${chave}`, { valor: comSinal(valor) });
  }
}

/** Um aprimoramento de ação em palavras: "muda o dano para 4d6". */
export function descreverOpcao(op) {
  const partes = [];
  if (op.dano === '-') partes.push(t('Op.semDano'));
  else if (op.dano) partes.push(t(op.modoDano === 'soma' ? 'Op.somaDano' : 'Op.dano', { valor: op.dano }));
  if (op.tipoDano) partes.push(t('Op.tipo', { valor: rotuloDano(op.tipoDano).toLowerCase() }));
  if (op.execucao) partes.push(t('Op.execucao', { valor: op.execucao }));
  if (op.alcance) partes.push(t('Op.alcance', { valor: op.alcance }));
  if (op.area) partes.push(t('Op.area', { valor: op.area }));
  if (op.duracao) partes.push(t('Op.duracao', { valor: op.duracao }));
  if (op.cd) partes.push(t('Op.cd', { valor: comSinal(op.cd) }));
  if (op.condicao) partes.push(t('Op.condicao', { valor: rotuloCondicao(op.condicao).toLowerCase() }));
  return partes.join(', ') || t('Op.vazia');
}

/** O nome do efeito leva só o que ele faz; o limite aparece à parte na janela. */
export function descreverRolagem(ben, nivel) {
  const muda = (ben.mudancas ?? []).map((m) => [m, porNivel(m.valores)[nivel]])
    .filter(([, v]) => v !== '').map(([m, v]) => descreverMudanca(m, v));
  const custo = Number(porNivel(ben.custo)[nivel]);
  if (custo < 0) muda.push(t('Muda.custo', { valor: custo }));
  return muda.join(', ');
}

/** Frase curta do benefício no nível, ou '' quando ele não existe ali. */
export function descreverBeneficio(ben, nivel) {
  switch (ben.tipo) {
    case 'bonus': {
      const valor = porNivel(ben.valores)[nivel];
      if (valor === '') return '';
      const grupo = String(ben.chave).split('.')[0];
      if (ben.chave === 'pericia.') return `${rotuloChave(ben.chave)} ${comSinal(valor)}`;
      if (grupo === 'sentido') return rotuloChave(ben.chave);
      if (grupo === 'desloc' && ben.chave !== 'desloc.todos') return `${rotuloChave(ben.chave)} ${valor}m`;
      if (grupo === 'rd') return `${rotuloChave(ben.chave)} ${valor}`;
      return `${rotuloChave(ben.chave)} ${comSinal(valor)}`;
    }
    case 'rolagem': {
      const corpo = descreverRolagem(ben, nivel);
      if (!corpo) return '';
      const custo = Number(porNivel(ben.custo)[nivel]);
      const onde = descreverFiltro(ben.filtro) || t(`Onde.${ben.onde}`);
      const frase = [`${corpo} (${ben.nome ? `${ben.nome}` : onde})`, custo > 0 ? `${custo} PM` : '', descreverLimite(ben.limite)];
      return frase.filter(Boolean).join(', ');
    }
    case 'acao': {
      if (!temNivel(ben.niveis, nivel)) return '';
      const custo = Number(porNivel(ben.custo)[nivel]) || 0;
      const formula = porNivel(ben.formula)[nivel];
      const melhor = (ben.opcoes ?? []).filter((o) => o.dano && o.dano !== '-' && nivel >= (o.nivel ?? 0)).at(-1);
      const area = lerArea(ben.area);
      return [
        custo ? `${ben.nome} (${custo} PM)` : ben.nome,
        formula ? `${formula} ${rotuloDano(ben.tipoDano || 'dano').toLowerCase()}` : '',
        melhor ? t('AteCusto', { formula: melhor.dano, custo: custo + (Number(melhor.custo) || 0) }) : '',
        area ? `${area.nome} de ${metrosEmTexto(area.metros)}m` : '',
        descreverLimite(ben.limite)
      ].filter(Boolean).join(', ');
    }
    case 'poder': return temNivel(ben.niveis, nivel) && ben.nome ? t('UsaPoder', { nome: ben.nome }) : '';
    case 'texto': return porNivel(ben.textos)[nivel];
    default: return '';
  }
}

export const ICONE_DO_TIPO = {
  bonus: 'fa-solid fa-shield-halved', rolagem: 'fa-solid fa-dice-d20', acao: 'fa-solid fa-bolt',
  poder: 'fa-solid fa-book-sparkles', texto: 'fa-solid fa-note-sticky'
};

/** Os benefícios que o parceiro dá num nível: { ben, texto, montado }. */
export function beneficiosNoNivel(parceiro, nivel = parceiro.nivel) {
  return (parceiro.beneficios ?? [])
    .map((ben) => ({ ben, texto: descreverBeneficio(ben, nivel) }))
    .filter(({ texto }) => texto);
}
