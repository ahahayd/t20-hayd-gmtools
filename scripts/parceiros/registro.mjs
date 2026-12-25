/** Erro de uma tarefa solta: vai para o console com o nome do que falhou. */
export const registrarErro = (oque) => (err) => console.error(`t20-hayd-gmtools | Falha ao ${oque}`, err);
