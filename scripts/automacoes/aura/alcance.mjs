/**
 * Auras — geometria.
 *
 * Responde "quem está dentro da aura", que é a única parte que precisa do
 * canvas. As regras (raio efetivo, elegibilidade) ficam em `regras.mjs`, puras.
 */
import { dentroDoRaio, alvoElegivel } from './regras.mjs';
import { ehV14, tokensDaCena } from '../../versao.mjs';

/** Nome da disposição do token ('FRIENDLY', 'HOSTILE', 'NEUTRAL', 'SECRET'). */
export function nomeDaDisposicao(token) {
  const valor = token?.document?.disposition ?? token?.disposition;
  const tabela = CONST.TOKEN_DISPOSITIONS ?? {};
  return Object.keys(tabela).find((chave) => tabela[chave] === valor) ?? null;
}

/**
 * Posição JÁ GRAVADA do token — nunca a que está sendo animada.
 *
 * A animação de movimento escreve as coordenadas interpoladas dentro do
 * próprio documento, quadro a quadro (`mergeObject(this.document, …)` em
 * `Token##animateFrame`). Ou seja: no meio de um passo, `doc.x` ainda é quase
 * a posição ANTERIOR. Só `_source` guarda o destino confirmado.
 *
 * Era exatamente isto que fazia o bônus entrar e sair só no movimento
 * seguinte: o recálculo acontecia durante a animação e media a posição velha.
 * O pf2e lê `_source` pelo mesmo motivo ("coordinates are changed in real time
 * over the course of movement animation").
 */
function posicaoGravada(doc) {
  const fonte = doc?._source ?? doc ?? {};
  return {
    x: fonte.x ?? doc?.x ?? 0,
    y: fonte.y ?? doc?.y ?? 0,
    elevation: fonte.elevation ?? doc?.elevation ?? 0,
    width: fonte.width ?? doc?.width ?? 1,
    height: fonte.height ?? doc?.height ?? 1
  };
}

/** Centro do token na posição gravada, com elevação (para teste de parede). */
export function centroGravado(token) {
  const doc = token?.document;
  const posicao = posicaoGravada(doc);
  const centro = doc?.getCenterPoint?.(posicao) ?? { x: posicao.x, y: posicao.y };
  return { x: centro.x, y: centro.y, elevation: posicao.elevation };
}

/**
 * Pontos de medição de um token: o centro de cada quadrado que ele ocupa.
 *
 * Uma criatura Grande "a 9 m" está na aura se QUALQUER quadrado dela estiver —
 * medir só pelo centro deixaria de fora criaturas encostadas na borda. Fora de
 * grade (`getOccupiedGridSpaceOffsets` devolve []) sobra o centro mesmo.
 */
function pontosDoToken(token) {
  const doc = token?.document;
  const grade = canvas?.grid;
  const posicao = posicaoGravada(doc);
  const centro = doc?.getCenterPoint?.(posicao) ?? { x: posicao.x, y: posicao.y };

  const offsets = doc?.getOccupiedGridSpaceOffsets?.(posicao) ?? [];
  if (!offsets.length || !grade?.getCenterPoint) return [centro];

  return offsets.map((offset) => grade.getCenterPoint(offset));
}

/**
 * Distância entre dois pontos pela régua padrão do próprio Tormenta20: a
 * grade REAL da cena, sem espelhar nada. É a mesma conta que qualquer alcance
 * de poder ou magia do sistema usa — inclusive a diagonal dobrada, que é o
 * que faz a área de verdade ser um losango, não um círculo (visível em
 * qualquer template nativo do Foundry sobre uma cena do T20).
 *
 * Não é `scripts/grade.mjs` (esse espelha a grade SEM diagonal dobrada, regra
 * que vale só para a régua opcional) nem distância reta em pixels (essa
 * ignora a diagonal dobrada por completo) — as duas davam área maior do que
 * os 9 m reais em várias direções.
 */
function distanciaReal(a, b, spec = null) {
  const grade = canvas?.grid;
  // Modelo de Aura que ignora a diagonal: toda casa vizinha, reta ou
  // diagonal, conta 1 quadrado — a área vira um quadrado em vez de losango.
  if (spec?.ignoraDiagonal && grade?.getOffset && !grade.isGridless) {
    const de = grade.getOffset({ x: a.x, y: a.y });
    const para = grade.getOffset({ x: b.x, y: b.y });
    const casas = Math.max(Math.abs(de.i - para.i), Math.abs(de.j - para.j));
    return casas * (grade.distance || 1);
  }
  if (!grade?.measurePath) return null;
  // A aura é plana: mede só x/y. No v14 a grade é 3D — os espaços ocupados
  // pelo token trazem `k` e o centro vem com elevação, enquanto os quadrados
  // testados vêm só de {i, j}; misturar os dois dava distância NaN e a aura
  // ficava sem área. No v13 o resultado é o mesmo de antes.
  const d = grade.measurePath([{ x: a.x, y: a.y }, { x: b.x, y: b.y }])?.distance;
  return Number.isFinite(d) ? d : null;
}

/**
 * Menor distância entre dois tokens.
 *
 * Compara todos os pares de quadrados ocupados: é o mesmo critério do "quadrado
 * mais próximo" que a mesa usa para alcance.
 */
export function distanciaEntre(origem, alvo) {
  const de = pontosDoToken(origem);
  const para = pontosDoToken(alvo);

  let menor = Infinity;
  for (const a of de) {
    for (const b of para) {
      const d = distanciaReal(a, b);
      if (d !== null && d < menor) menor = d;
    }
  }
  return Number.isFinite(menor) ? menor : null;
}

/**
 * Algum quadrado do alvo está realmente coberto pela aura?
 *
 * Alcance e parede precisam ser conferidos no MESMO quadrado. Antes, a menor
 * distância podia vir do canto de uma criatura Grande, mas a parede era
 * testada até o centro do token; quando só aquele canto estava na área, o
 * centro bloqueado descartava a criatura inteira mesmo com o quadrado pintado.
 */
export function tokenDentroDaAura(fonte, alvo, spec, raio) {
  const origem = pontosDoToken(fonte);
  const deOnde = centroGravado(fonte);
  const andar = andarDe(fonte);

  for (const ponto of pontosDoToken(alvo)) {
    let menor = Infinity;
    for (const a of origem) {
      const d = distanciaReal(a, ponto, spec);
      if (d !== null && d < menor) menor = d;
    }

    if (!dentroDoRaio(menor, raio)) continue;
    if (spec?.bloqueavel
      && pontoBloqueado(deOnde, { ...ponto, elevation: deOnde.elevation }, andar)) continue;
    return true;
  }
  return false;
}

/** Andar em que o token está (v14); sem andares, `undefined`. */
const andarDe = (token) => token?.document?._source?.level ?? token?.document?.level;

/**
 * Existe parede entre dois pontos?
 *
 * Usa o mesmo teste de linha de visão do Foundry — é o que faz o efeito sair
 * quando alguém fecha uma porta entre a fonte e o aliado. No v14 cada andar
 * tem as suas paredes: valem as do andar da fonte, não as do que está na tela.
 */
export function pontoBloqueado(de, para, andar) {
  const backend = CONFIG?.Canvas?.polygonBackends?.sight;
  if (!backend?.testCollision) return false;
  try {
    const level = ehV14() && andar ? canvas.scene?.levels?.get(andar) : null;
    return backend.testCollision(de, para, { type: 'sight', mode: 'any', ...(level ? { level } : {}) });
  } catch {
    // Cena sem paredes carregadas: não bloquear é o comportamento seguro.
    return false;
  }
}

/** Existe parede entre os dois tokens? */
export function paredeBloqueia(origem, alvo) {
  return pontoBloqueado(centroGravado(origem), centroGravado(alvo), andarDe(origem));
}

/**
 * Há um piso entre os dois tokens?
 *
 * No v14 os andares são da própria cena: vale o piso desenhado nela e, sem
 * piso, o andar que nenhum dos dois enxerga. No v13 os andares são do módulo
 * Levels.
 */
export function pisoBloqueia(origem, alvo) {
  const [a, b] = [origem?.document, alvo?.document];
  const [de, para] = [centroGravado(origem), centroGravado(alvo)];
  try {
    const cena = a?.parent;
    if (cena?.testSurfaceCollision) {
      const [andarA, andarB] = [a._source?.level ?? a.level, b?._source?.level ?? b?.level];
      if (!andarA || !andarB || andarA === andarB) return false;
      const enxerga = (x, y) => cena.levels.get(x)?.visibility?.levels?.has(y);
      if (!enxerga(andarA, andarB) && !enxerga(andarB, andarA)) return true;
      return !!cena.testSurfaceCollision(de, para, { type: 'sight', mode: 'any', level: andarA });
    }
    const levels = CONFIG.Levels?.API;
    if (!levels?.testCollision || de.elevation === para.elevation) return false;
    return !!levels.testCollision(
      { x: de.x, y: de.y, z: origem.losHeight ?? de.elevation },
      { x: para.x, y: para.y, z: alvo.losHeight ?? para.elevation }, 'sight');
  } catch { return false; }
}

/**
 * Quadrados da grade cobertos pela aura — a área que a prévia pinta.
 *
 * Usa exatamente o mesmo critério do efeito (mesma régua, mesma parede), então
 * o que aparece pintado é o que de fato recebe o bônus. Quadrado atrás de
 * parede fica de fora.
 *
 * @returns {{x: number, y: number}[]} cantos superiores esquerdos dos quadrados
 */
export function quadradosNaAura(fonte, spec, raio) {
  const grade = canvas?.grid;
  if (!fonte || !grade || grade.isGridless || !(raio > 0)) return [];
  if (!grade.getOffset || !grade.getCenterPoint || !grade.getTopLeftPoint) return [];

  const origem = pontosDoToken(fonte);
  const deOnde = centroGravado(fonte);
  const centro = grade.getOffset(deOnde);
  // +1 de folga: a caixa é medida em quadrados, o raio não precisa fechar neles
  const alcance = Math.ceil(raio / (grade.distance || 1)) + 1;

  const saida = [];
  for (let i = centro.i - alcance; i <= centro.i + alcance; i += 1) {
    for (let j = centro.j - alcance; j <= centro.j + alcance; j += 1) {
      const ponto = grade.getCenterPoint({ i, j });

      let menor = Infinity;
      for (const a of origem) {
        const d = distanciaReal(a, ponto, spec);
        if (d !== null && d < menor) menor = d;
      }
      if (!dentroDoRaio(menor, raio)) continue;
      if (spec?.bloqueavel && pontoBloqueado(deOnde, { ...ponto, elevation: deOnde.elevation }, andarDe(fonte))) continue;

      saida.push(grade.getTopLeftPoint({ i, j }));
    }
  }
  return saida;
}

/**
 * Tokens da cena que estão dentro da aura.
 *
 * @param {Token}  fonte   Token de quem emana a aura
 * @param {object} spec    Bloco `aura` do catálogo (disposições, bloqueável…)
 * @param {number} raio    Raio efetivo em metros, já com os modificadores
 * @returns {Token[]}
 */
export function tokensNaAura(fonte, spec, raio) {
  if (!fonte || !canvas?.tokens) return [];

  const saida = [];
  for (const token of tokensDaCena()) {
    if (!token?.actor) continue;

    const ehFonte = token.id === fonte.id;
    const elegivel = alvoElegivel({
      disposicao: nomeDaDisposicao(token),
      oculto: !!token.document?.hidden,
      ehFonte
    }, spec);
    if (!elegivel) continue;

    // A fonte não precisa de medição nem de linha de visão consigo mesma.
    if (!ehFonte) {
      if (!tokenDentroDaAura(fonte, token, spec, raio)) continue;
      if (spec?.bloqueavel && pisoBloqueia(fonte, token)) continue;
    }

    saida.push(token);
  }
  return saida;
}
