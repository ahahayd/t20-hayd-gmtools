/**
 * Indicador deslizante dos seletores de uma opção só. A janela é redesenhada a
 * cada clique, então ele nasce onde a opção ativa estava e desliza até a nova.
 * Só anima quando a opção muda: abrir ou redesenhar põe direto no lugar.
 */
export function deslizar(raiz, memoria) {
  const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  for (const grupo of raiz.querySelectorAll('[data-pill]')) {
    const opcoes = [...grupo.children].filter((el) => el.dataset.valor !== undefined);
    const alvo = opcoes.find((el) => el.classList.contains('ativo'));
    const nome = grupo.dataset.pill;
    if (!alvo) { memoria.delete(nome); continue; }
    const pill = document.createElement('span');
    pill.className = 't20g-parc-pill';
    pill.setAttribute('aria-hidden', 'true');
    grupo.prepend(pill);
    const por = (el) => {
      pill.style.transform = `translate(${el.offsetLeft}px, ${el.offsetTop}px)`;
      pill.style.width = `${el.offsetWidth}px`;
      pill.style.height = `${el.offsetHeight}px`;
    };
    const antes = memoria.get(nome);
    const velho = antes !== undefined && antes !== alvo.dataset.valor && !reduzir ? opcoes.find((el) => el.dataset.valor === antes) : null;
    pill.style.transition = 'none';
    por(velho ?? alvo);
    void pill.offsetWidth;
    pill.style.transition = '';
    if (velho) requestAnimationFrame(() => por(alvo));
    memoria.set(nome, alvo.dataset.valor);
  }
}
