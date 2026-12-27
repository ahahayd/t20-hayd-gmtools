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
 * O libWrapper recusa o mesmo módulo registrar o mesmo método duas vezes (o
 * roll dos itens é envolvido pelas engenhocas e pela sincronização da mira).
 * Cada caminho é registrado uma vez só e os envoltórios do GMTools se
 * encadeiam aqui, na ordem de antes: o último instalado fica por fora.
 * caminho -> { fns: Function[], tipo }
 */
const cadeias = new Map();
const PESO = { WRAPPER: 0, MIXED: 1, OVERRIDE: 2 };

/*
 * Barrar o uso (item destruído, sem munição, sem PM...) é não chamar o resto da cadeia, e o libWrapper
 * avisa disso ao Mestre como conflito entre módulos. Entre os módulos da família é o comportamento normal.
 */
const daFamilia = (id) => /^(t20-)?hayd-/.test(id ?? '');
globalThis.Hooks?.on('libWrapper.ConflictDetected', (id, outro) => (daFamilia(id) && daFamilia(outro) ? false : undefined));

/** Chama `fns[i]` com `this`; o "original" de cada um é o anterior da lista. */
export function chamarCadeia(fns, original, self, args) {
  const passo = (i, a) => (i < 0 ? original(...a) : fns[i].call(self, (...b) => passo(i - 1, b), ...a));
  return passo(fns.length - 1, args);
}

/** O tipo mais forte da cadeia: basta um envoltório poder barrar para ser MIXED. */
export function tipoDaCadeia(atual, novo) {
  return (PESO[novo] ?? 0) > (PESO[atual] ?? 0) ? novo : atual;
}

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
    let cadeia = cadeias.get(caminho);
    if (!cadeia) {
      cadeia = { fns: [], tipo };
      cadeias.set(caminho, cadeia);
    } else {
      const novoTipo = tipoDaCadeia(cadeia.tipo, tipo);
      if (novoTipo !== cadeia.tipo) {
        // o tipo não muda depois de registrado: tira e registra de novo
        libWrapper.unregister(MODULE_ID, caminho);
        cadeia.registrado = false;
        cadeia.tipo = novoTipo;
      }
    }
    cadeia.fns.push(fn);
    if (!cadeia.registrado) {
      libWrapper.register(MODULE_ID, caminho, function (original, ...args) {
        return chamarCadeia(cadeia.fns, original, this, args);
      }, cadeia.tipo);
      cadeia.registrado = true;
    }
    return true;
  }

  const original = dono[metodo];
  dono[metodo] = function (...args) {
    return fn.call(this, (...a) => original.apply(this, a), ...args);
  };
  return true;
}
