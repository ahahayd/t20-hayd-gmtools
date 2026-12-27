/**
 * T20 Hayd GMTools | Texto das linhas da janela de uso
 *
 * O Tormenta20 1.6 (Foundry v14) escreve cada linha como "Nome: descrição". Do jeito que ele monta:
 *   - efeito sem descrição fica com os dois-pontos sobrando ("Flanqueando:");
 *   - descrição que já começa pelo nome repete tudo ("Esgrima Élfica: Esgrima Élfica: +1…");
 *   - aprimoramento repete o nome da própria magia em toda linha ("Bola de Fogo: aumenta…");
 *   - melhoria e encanto mostram o tipo no lugar do nome ("Melhoria: Precisa: +1…").
 * Aqui a linha passa a dizer cada coisa uma vez só. No v13 não há <label> nas linhas e nada muda.
 */

const TIPOS_GENERICOS = new Set(['melhoria', 'encanto', 'material especial']);

export const normalizar = (texto) => String(texto ?? '').replace(/\s+/g, ' ').trim().replace(/\s*:$/, '').toLocaleLowerCase('pt-BR');

/**
 * "Lv2 - Infusão Distante" → ["Lv2 - Infusão Distante", "Infusão Distante"]: o jogador numera os
 * poderes na ficha, e o livro agrupa alguns ("Combinação: Um-Dois", "Música: Melodia Curativa").
 */
export function formasDoNome(nome) {
  const formas = [nome];
  for (let resto = nome; ;) {
    const m = /^[^-–—:]{1,20}[-–—:]\s*(.{3,})$/.exec(resto);
    if (!m) return formas;
    formas.push(resto = m[1].trim());
  }
}

const pontuacao = /^\s*(?:[:.–—-]\s*|$)/;

/**
 * Decide o rótulo e o texto de uma linha. `rotulo` vazio = a linha fica só com o texto.
 * @param {string} nome       nome do efeito, como o sistema escreveu
 * @param {string} descricao  começo do texto que vem depois do nome
 * @param {string} dono       nome do item que está sendo usado
 */
export function arrumarLinha(nome, descricao, dono = '') {
  const rotulo = String(nome ?? '').replace(/\s+/g, ' ').trim().replace(/\s*:$/, '');
  const texto = String(descricao ?? '').replace(/\s+/g, ' ').trimStart();
  if (!texto) return { rotulo, texto: '' };
  const chave = normalizar(rotulo);
  if (chave === normalizar(dono)) return { rotulo: '', texto };
  if (TIPOS_GENERICOS.has(chave)) {
    const m = /^([^:]{2,60}):\s*(.*)$/s.exec(texto);
    return m ? { rotulo: `${m[1].trim()}:`, texto: ` ${m[2]}` } : { rotulo: '', texto };
  }
  for (const forma of formasDoNome(rotulo)) {
    if (!texto.toLocaleLowerCase('pt-BR').startsWith(forma.toLocaleLowerCase('pt-BR'))) continue;
    const resto = texto.slice(forma.length);
    const escrito = texto.slice(0, forma.length);
    // "Agite Antes de Usar (1d4)." é o nome inteiro; "Fúria Divina dá +2" é outro nome.
    if (/^\s*\([^)]*\)\.?\s*$/.test(resto)) return { rotulo: texto.trim(), texto: '' };
    const corte = pontuacao.exec(resto);
    if (!corte) continue;
    const sobra = resto.slice(corte[0].length).trimEnd();
    return sobra ? { rotulo: `${escrito}:`, texto: ` ${sobra}` } : { rotulo: escrito, texto: '' };
  }
  // A descrição é só um pedaço do nome ("Espada Justiceira Piorada: Espada Justiceira").
  const inteiro = normalizar(texto.replace(/[.\s]+$/, ''));
  if (inteiro.length > 3 && chave.startsWith(inteiro)) return { rotulo: texto.replace(/[.\s]+$/, ''), texto: '' };
  return { rotulo: `${rotulo}:`, texto: ` ${texto}` };
}

/**
 * Primeiro nó de texto com conteúdo depois do rótulo, dentro da mesma linha. As etiquetas que o
 * próprio GMTools põe ao lado do nome ("1x por rodada") não são descrição.
 */
function textoDepois(rotulo, celula) {
  const passeio = document.createTreeWalker(celula, NodeFilter.SHOW_TEXT);
  let depois = false;
  while (passeio.nextNode()) {
    const no = passeio.currentNode;
    if (rotulo.contains(no)) { depois = true; continue; }
    if (!depois || !no.data.trim()) continue;
    const etiqueta = no.parentElement.closest('[class*="t20g-"]');
    if (!etiqueta || !celula.contains(etiqueta)) return no;
  }
  return null;
}

/** De onde vem o efeito, quando o sistema não acha a origem e escreve "Unknown". */
function fonteDe(id, item, efeitos) {
  const efeito = efeitos.get(id)
    ?? item?.actor?.items?.map((i) => i.effects?.get(id)).find(Boolean)
    ?? item?.actor?.effects?.get(id);
  return efeito?.parent?.name ?? '';
}

/**
 * Magia rebatizada na ficha ("Bola de Fogo" virou "Engenhoca: Lança-Chamas") guarda o nome antigo em
 * todos os aprimoramentos. Esse nome também é o da magia, e não precisa voltar em cada linha.
 */
export function nomeAntigoDaMagia(item) {
  if (item?.type !== 'magia') return '';
  const nomes = [...(item.effects ?? [])].filter((e) => e.system?.onuse).map((e) => e.name);
  return nomes.length > 1 && new Set(nomes).size === 1 ? nomes[0] : '';
}

/**
 * Efeito com custo 0: o 1.6 esquece o campo escondido do custo, e o valor que falta vira "Truque" na
 * hora de lançar. Bastava um bônus gratuito marcado para qualquer magia sair de graça.
 */
function completarCusto(linha) {
  const marca = linha.querySelector('input[name^="aprs."][name$=".aplica"]');
  const nome = marca?.name.replace(/aplica$/, 'custo');
  if (!nome || linha.querySelector(`input[name="${nome}"]`)) return;
  const campo = Object.assign(document.createElement('input'), { type: 'hidden', name: nome, value: '0' });
  marca.closest('.item-cost').append('-', campo);
}

export function arrumarLinhasDeUso(lista, item, efeitos) {
  const desconhecida = new Set(['unknown', normalizar(game.i18n.localize('Unknown')), normalizar(game.i18n.localize('COMMON.Unknown'))]);
  const antigo = nomeAntigoDaMagia(item);
  for (const linha of lista.querySelectorAll(':scope > li')) {
    completarCusto(linha);
    const id = linha.querySelector('input[name$=".aplica"]')?.name.match(/^aprs\.([^.]+)\.aplica$/)?.[1];
    const fonte = linha.querySelector(':scope > small');
    if (id && fonte && desconhecida.has(normalizar(fonte.textContent))) fonte.textContent = fonteDe(id, item, efeitos);

    const celula = linha.querySelector(':scope > div.item-name');
    const rotulo = celula?.querySelector('label');
    if (!rotulo || rotulo.querySelector('input, select')) continue;
    const no = textoDepois(rotulo, celula);
    const novo = arrumarLinha(rotulo.textContent, no?.data ?? '',
      antigo && item.effects.get(id) ? antigo : item?.name);
    if (no) no.data = novo.texto;
    if (novo.rotulo) rotulo.textContent = novo.rotulo;
    else rotulo.remove();
  }
}
