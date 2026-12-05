/**
 * Peças das otimizações do sistema — sem Foundry, testáveis.
 *
 * As duas existem para tirar trabalho da preparação de fichas, que roda em
 * TODOS os clientes a cada atualização de ator, item ou efeito.
 */

const INTEIRO = /^[+-]?\d+$/;
const REFERENCIA = /^@([a-z0-9_-]+)$/i;

/**
 * Valor de uma parcela de fórmula, quando ela é um inteiro puro ou uma
 * referência `@chave` que aponta para um inteiro. Qualquer outra coisa (dado,
 * parênteses, fração, texto vazio, chave que não existe) devolve `null` — e
 * quem chama deixa a conta com o sistema.
 */
export function parcelaInteira(parte, dados) {
  if (typeof parte === 'number') return Number.isSafeInteger(parte) ? parte : null;
  if (typeof parte !== 'string') return null;

  const texto = parte.trim();
  if (INTEIRO.test(texto)) return Number(texto);

  const chave = REFERENCIA.exec(texto)?.[1];
  if (!chave || !dados || !Object.hasOwn(dados, chave)) return null;

  const valor = dados[chave];
  if (typeof valor === 'number') return Number.isSafeInteger(valor) ? valor : null;
  if (typeof valor === 'string' && INTEIRO.test(valor.trim())) return Number(valor.trim());
  return null;
}

/**
 * Soma das parcelas, ou `null` se alguma não for um inteiro simples.
 *
 * É o resultado que a simplificação de fórmula do sistema daria para o mesmo
 * conjunto — só que sem montar e interpretar uma rolagem para somar números.
 */
export function somaInteira(partes, dados) {
  let soma = 0;
  for (const parte of partes) {
    const valor = parcelaInteira(parte, dados);
    if (valor === null) return null;
    soma += valor;
  }
  return soma;
}

/**
 * Adia um cálculo até a primeira leitura da propriedade.
 *
 * A propriedade continua existindo, enumerável e gravável: quem lê recebe o
 * valor já calculado, e quem grava por cima (a próxima preparação) descarta o
 * cálculo pendente. O objeto atual da propriedade é preservado — `calcular`
 * escreve dentro dele, como faria se rodasse na hora.
 */
export function adiarPropriedade(alvo, nome, calcular) {
  const base = alvo[nome];
  const fixar = (dono, valor) => Object.defineProperty(dono, nome, {
    value: valor, writable: true, configurable: true, enumerable: true
  });

  Object.defineProperty(alvo, nome, {
    configurable: true,
    enumerable: true,
    get() {
      // Fixa antes de calcular: o cálculo lê e escreve na própria propriedade.
      fixar(this, base);
      calcular.call(this);
      return this[nome];
    },
    set(valor) { fixar(this, valor); }
  });
}

/** Assinatura de um trecho de código, ignorando espaços e quebras de linha. */
export function assinatura(fonte) {
  const texto = String(fonte).replace(/\s+/g, '');
  let hash = 5381;
  for (let i = 0; i < texto.length; i++) hash = ((hash * 33) ^ texto.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}
