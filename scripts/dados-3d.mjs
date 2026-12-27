/**
 * O Dice So Nice segura a mensagem até o dado 3D parar; o que vem depois dela (cartão de crítico, dado
 * em cima do token) espera junto, para não entregar o resultado com o dado ainda rolando.
 */

/** Teto de espera, caso o Dice So Nice não avise. */
const ESPERA_3D = 8000;

export async function depoisDo3D(message) {
  // O Dice So Nice marca a mensagem no mesmo gancho de quem chama: a marca só aparece depois dele.
  await Promise.resolve();
  if (!message._dice3danimating) return;
  await new Promise((pronto) => {
    const fim = () => { clearTimeout(prazo); Hooks.off('diceSoNiceRollComplete', gancho); pronto(); };
    const gancho = Hooks.on('diceSoNiceRollComplete', (id) => { if (id === message.id) fim(); });
    const prazo = setTimeout(fim, ESPERA_3D);
  });
}
