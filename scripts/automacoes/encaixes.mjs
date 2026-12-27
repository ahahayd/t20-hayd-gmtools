/**
 * Pontos em que um módulo complementar pode entrar no teste de resistência dos
 * cartões. Vazios, o GMTools funciona sozinho: rola nos tokens selecionados, com
 * as teclas do sistema.
 */
export const encaixes = {
  /** `(cartao) => TokenDocument[]`: alvos guardados no cartão. */
  alvosDoCartao: null,
  /** `({ atores, nome, chave, ev, janela }) => { chave, ev } | null`: antes de rolar; null desiste. */
  prepararTeste: null,
  /** `(cartao) => string`: id da mensagem a que o teste responde. */
  cartaoDoTeste: null,
  /** `() => string`: dica do botão de rolar a resistência. */
  dicaDoBotao: null,
  /** `(message) => void`, no preCreateChatMessage: o cartão passou a pedir um teste. */
  aoPedirResistencia: null
};
