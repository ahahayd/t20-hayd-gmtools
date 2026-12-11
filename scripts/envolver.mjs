/**
 * T20 Hayd GMTools | Envolver métodos do sistema
 *
 * Com o libWrapper ativo, registra o envoltório por ele: assim o GMTools e
 * outros módulos que mexem no mesmo método (o t20-hayd-itens envolve o `roll`
 * dos itens) se encadeiam sem o aviso de conflito ao entrar no mundo. Sem o
 * libWrapper, troca o método direto, como antes.
 *
 * `fn(original, ...args)` roda com `this` = o documento; `original(...args)`
 * chama o próximo da cadeia (também aceita `original.call(this, ...args)`).
 */

const MODULE_ID = 't20-hayd-gmtools';

/**
 * @param {string} caminho  caminho a partir de globalThis, ex.
 *   'CONFIG.Item.documentClass.prototype.roll'
 * @param {Function} fn
 * @param {'WRAPPER'|'MIXED'|'OVERRIDE'} tipo  MIXED quando `fn` pode não
 *   chamar o original (bloquear o uso, por exemplo)
 * @returns {boolean} se o envoltório foi instalado
 */
export function envolverMetodo(caminho, fn, tipo = 'WRAPPER') {
  const partes = caminho.split('.');
  const metodo = partes.pop();
  const dono = partes.reduce((obj, chave) => obj?.[chave], globalThis);
  if (typeof dono?.[metodo] !== 'function') return false;

  if (globalThis.libWrapper && game.modules.get('lib-wrapper')?.active) {
    libWrapper.register(MODULE_ID, caminho, function (original, ...args) {
      return fn.call(this, (...a) => original(...a), ...args);
    }, tipo);
    return true;
  }

  const original = dono[metodo];
  dono[metodo] = function (...args) {
    return fn.call(this, (...a) => original.apply(this, a), ...args);
  };
  return true;
}
