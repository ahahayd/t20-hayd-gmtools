/**
 * T20 Hayd GMTools | Aviso de alvo não marcado
 *
 * Na janela de uso de arma, logo acima do botão "Usar habilidade", uma linha
 * "Nenhum alvo marcado" quando o usuário não tem alvo. Não impede o ataque.
 * Some sozinha se o jogador marcar um alvo com a janela aberta.
 */

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ''));

function atualizar(aviso) {
  aviso.hidden = (game.user?.targets?.size ?? 0) > 0;
}

Hooks.on('renderAbilityUseDialog', (app, html) => {
  if (app?.item?.type !== 'arma') return;
  const raiz = html?.[0] ?? html;
  const form = raiz?.querySelector?.('#ability-use-form') ?? raiz?.querySelector?.('form');
  if (!form || raiz.querySelector('.t20g-aviso-alvo')) return;

  const aviso = document.createElement('div');
  aviso.className = 't20g-aviso-alvo';
  aviso.innerHTML = `<i class="fa-solid fa-crosshairs"></i>
    <span>${esc(game.i18n.localize('T20HaydGMTools.AvisoSemAlvo'))}</span>`;
  // Fora da parte que rola: numa ficha com muitas linhas o aviso sumiria.
  const botoes = form.closest('.window-content')?.querySelector(':scope > .dialog-buttons');
  if (botoes) botoes.before(aviso);
  else form.appendChild(aviso);
  atualizar(aviso);
  app.setPosition?.({ height: 'auto' });
});

Hooks.on('targetToken', (usuario) => {
  if (usuario !== game.user) return;
  for (const aviso of document.querySelectorAll('.t20g-aviso-alvo')) atualizar(aviso);
});
