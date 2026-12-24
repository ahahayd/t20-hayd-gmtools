/**
 * t20-hayd-gmtools | Bônus de contador num cartão de ataque já rolado
 *
 * Sequência Especial: o bônus vale para o ataque que o fez subir, mas o
 * contador só sobe depois da rolagem. Aqui fica a conta, sem Foundry: recebe
 * o JSON da rolagem (o mesmo que a mensagem guarda) e soma a DIFERENÇA num
 * termo próprio, marcado com o id do poder. Nada é rolado de novo.
 *
 * Trabalhar com a diferença, e não com o valor do bônus, dispensa adivinhar
 * qual dos números da fórmula é o do poder, e continua certo quando uma
 * rerrolagem refaz os termos e perde a marca.
 */

/** Opção do termo que guarda o id do poder dono daquele bônus. */
export const MARCA_CONTADOR = 't20gContador';

const ehOperador = (termo) => termo?.class === 'OperatorTerm' || termo?.operator !== undefined;

/** Rótulos do sistema que não são tipo de dano. */
const NAO_SAO_TIPO = ['danoCritico', 'danoMultiplicavel'];

/** O bônus entra com o tipo do dano da arma, como o sistema faz com os efeitos de uso. */
function tipoDoDano(termos) {
  return termos.map((t) => t?.options?.flavor).find((f) => f && !NAO_SAO_TIPO.includes(f)) ?? null;
}

/** Posição de um termo na contagem sem operadores (a de `t20gFontes`). */
const posicaoSemOperadores = (termos, indice) => termos.slice(0, indice).filter((t) => !ehOperador(t)).length;

/** Vale para o teste de ataque (d20) e para as rolagens de dano. */
export function recebeBonus(roll) {
  const tipo = roll?.options?.type;
  if (tipo === 'damage') return true;
  return tipo === 'attack' && Number(roll.terms?.[0]?.faces) === 20;
}

/**
 * Soma `diferenca` ao bônus do poder nesta rolagem. Altera `roll` no lugar e
 * devolve true se mudou algo.
 *
 * @param {object} roll        rolagem em JSON (termos, total, options)
 * @param {string} id          id do poder
 * @param {number} diferenca   quanto somar (negativo tira)
 * @param {string} fonte       nome mostrado em "Fontes da rolagem"
 */
export function somarNaRolagem(roll, id, diferenca, fonte) {
  const termos = roll?.terms;
  if (!termos?.length || !diferenca) return false;
  roll.options ??= {};
  const fontes = roll.options.t20gFontes;

  let i = termos.findIndex((t) => t?.options?.[MARCA_CONTADOR] === id);
  if (i < 0) {
    const n = posicaoSemOperadores(termos, termos.length);
    const tipo = roll.options.type === 'damage' ? tipoDoDano(termos) : null;
    termos.push(
      { class: 'OperatorTerm', operator: '+', evaluated: true, options: {} },
      { class: 'NumericTerm', number: 0, evaluated: true, options: { ...(tipo ? { flavor: tipo } : {}), [MARCA_CONTADOR]: id } }
    );
    i = termos.length - 1;
    // Só completa uma lista que já cobria a rolagem inteira.
    if (fontes?.at(-1)?.fim === n) fontes.push({ fonte, ini: n, fim: n + 1 });
  }

  const operador = termos[i - 1];
  const valor = (operador.operator === '-' ? -1 : 1) * (Number(termos[i].number) || 0) + diferenca;
  if (valor) {
    // O dano aplicado lê o sinal no operador, não no número.
    operador.operator = valor < 0 ? '-' : '+';
    termos[i].number = Math.abs(valor);
  } else {
    const p = posicaoSemOperadores(termos, i);
    termos.splice(i - 1, 2);
    if (fontes) {
      roll.options.t20gFontes = fontes
        .filter((f) => !(f.ini === p && f.fim === p + 1))
        .map((f) => ({ ...f, ini: f.ini > p ? f.ini - 1 : f.ini, fim: f.fim > p ? f.fim - 1 : f.fim }));
    }
  }
  roll.total = (Number(roll.total) || 0) + diferenca;
  return true;
}
