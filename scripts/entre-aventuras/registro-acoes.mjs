/**
 * Registro das ações entre aventuras. As do livro entram daqui de dentro;
 * outros módulos acrescentam as suas por `api.entreAventuras.registrarAcao`.
 *
 * Uma ação é um objeto:
 *   id, nome, icone, categoria ('trabalho' | 'treino' | 'busca' | 'obra' | 'especial'), ordem
 *   resumo            frase curta do cartão
 *   regra, fonte      como funciona e de onde vem
 *   ajustes           [{ id, tipo, padrao, rotulo, dica, opcoes, colunas }]: o que a mesa pode mudar
 *   homebrew          regra da casa: ganha a etiqueta "Homebrew"
 *   campanha          só serve a certa campanha: nasce desligada (true ou () => boolean)
 *   substitui         id (ou ids) da ação que esta troca: vale esta, e o Mestre pode voltar para a original
 *   versao            nome desta versão no seletor das regras (com `substitui`)
 *   acompanha         id de outra ação: só existe enquanto ela estiver em uso, e segue o interruptor dela
 *   ler()             abre o texto completo da regra
 *   aval(ctx)         true: o Mestre precisa aprovar esta escolha
 *   paga              dá dinheiro: ganha o campo da cidade, e `ap.ganhar` tira do caixa dela (true ou (ctx) => boolean)
 *   extra             não gasta a ação, uma vez por período
 *   trocavel          sem o treinamento, ainda dá para abrir (um poder pode trocar a perícia)
 *   semTroca          as perícias dos testes não podem ser trocadas
 *   exige(ctx)        null se pode; senão o motivo (a ação nem aparece; com `trocavel`, desce para "Pedem treinamento")
 *   campos(ctx)       os campos do formulário (`durante`: ainda muda entre um teste e outro)
 *   conta(ctx)        [{ rotulo, valor }]: os números já calculados, antes de confirmar
 *   validar(ctx)      null ou o que falta para confirmar
 *   pendente(ctx)     null ou o que ainda depende do Mestre
 *   iniciar(ctx, ap)  ao confirmar: paga custos, sorteia; devolver false cancela
 *   testes(ctx)       [{ id, rotulo, dia, tipo: 'pericia'|'atributo', chave, cd, bonus, oposto }]
 *   aoTestar(ctx, r)  completa o resultado de um teste (`r.nota`, `r.valor`...)
 *   parou(ctx)        true encerra antes de acabarem os testes
 *   deUmaVez          o cartão rola todos os testes de uma vez ('escolha': dá para rolar um ou todos)
 *   podeParar         o jogador pode encerrar depois de cada teste
 *   externo(ctx)      { rotulo, icone, fazer } em vez de testes (janela de outro módulo)
 *   esperaMestre      sem testes, quem conclui é o Mestre
 *   decisao(ctx)      { titulo, texto, quantas, opcoes, mestre } a escolher antes de concluir
 *   aberta(ctx)       true: sem testes, fica em andamento até alguém concluir
 *   porFora           o que foi feito em outro módulo continua na ficha ao refazer
 *   mestreDecide      o Mestre vira cada teste e troca cada resultado (`camposDoGanho`, `trocarGanho`)
 *   concluir(ctx, ap) devolve { tom: 'bom'|'ruim'|'neutro', titulo, linhas }
 *   escolha(ctx)      uma linha para o quadro do Mestre
 */
const acoes = new Map();

export const CATEGORIAS = {
  trabalho: { nome: 'Trabalho', dica: 'Ganhar dinheiro ou fabricar itens' },
  treino: { nome: 'Treinamento', dica: 'Um benefício do próximo nível' },
  busca: { nome: 'Busca', dica: 'Ir atrás do que o personagem quer' },
  obra: { nome: 'Bases, domínios e negócios', dica: 'Construir e administrar' },
  lazer: { nome: 'Lazer', dica: 'Passar o tempo' },
  especial: { nome: 'Outras ações', dica: 'De poderes, itens e livros' }
};

export function registrarAcao(def) {
  if (!def?.id || !def.nome || typeof def.concluir !== 'function') {
    console.error('t20-hayd-gmtools | Ação entre aventuras sem id, nome ou concluir()', def);
    return false;
  }
  acoes.set(def.id, { icone: 'fa-solid fa-hourglass-half', categoria: 'especial', ordem: 50, resumo: '', ...def });
  return true;
}

export const retirarAcao = (id) => acoes.delete(id);
export const acaoPorId = (id) => acoes.get(id) ?? null;
export const todasAsAcoes = () => [...acoes.values()].sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'));
