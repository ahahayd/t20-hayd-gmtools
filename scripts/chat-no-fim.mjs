/**
 * T20 Hayd GMTools | O chat acompanha o cartão que cresce
 *
 * Os alvos, o dano de cada um e os botões das automações entram no cartão depois que o Foundry já
 * rolou o chat até a última mensagem. Sem isto, o que chega por último fica escondido abaixo da
 * borda. Quem subiu para ler continua onde está, e abrir a descrição de um cartão não puxa a tela.
 */

/** Tempo, em ms, em que um crescimento ainda conta como resposta ao toque de quem está lendo. */
const TOQUE = 800;

/** Folga, em px, para ainda considerar que a pessoa estava no fim. */
const FOLGA = 12;

/**
 * `falta` já inclui o que cresceu: descontando, sobra onde a pessoa estava antes. (O `isAtBottom` do
 * Foundry não serve: a rolagem dele e o crescimento do cartão podem cair no mesmo quadro.)
 * @param {{ cresceu: number, desdeOToque: number, falta: number }} estado  px, ms e px até o fim
 * @returns {boolean} se o chat deve descer até o fim
 */
export function deveDescer({ cresceu, desdeOToque, falta }) {
  return cresceu > 0 && falta > 1 && falta - cresceu <= FOLGA && desdeOToque > TOQUE;
}

function acompanhar(_app, html) {
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  const lista = raiz?.querySelector('.chat-log');
  if (!lista || lista.dataset.t20gNoFim) return;
  lista.dataset.t20gNoFim = '1';
  const rolo = lista.closest('.chat-scroll') ?? lista;
  let toque = -Infinity;
  for (const evento of ['pointerdown', 'keydown']) {
    rolo.addEventListener(evento, () => { toque = performance.now(); }, { capture: true, passive: true });
  }
  let altura = lista.offsetHeight;
  new ResizeObserver(() => {
    const nova = lista.offsetHeight;
    const cresceu = nova - altura;
    altura = nova;
    const falta = rolo.scrollHeight - rolo.scrollTop - rolo.clientHeight;
    if (deveDescer({ cresceu, falta, desdeOToque: performance.now() - toque })) rolo.scrollTop = rolo.scrollHeight;
  }).observe(lista);
}

globalThis.Hooks?.on('renderChatLog', acompanhar);
