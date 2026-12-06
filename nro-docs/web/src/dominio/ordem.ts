import type { Aprovacao, OrdemMudanca } from './tipos';
import { dataHora } from './datas';

/* A Change Order para quem olha: a etapa do workflow, as aprovações
   pendentes e o que cada função assina. As mesmas frases na mesa, na
   lista de CO e na página da CO. */

export const ETAPAS_ORDEM = ['Draft', 'In Review', 'In Approval', 'Release'] as const;

export const DEFINE_CO =
  'Change Order (CO): execução de Change Request aprovado. Branch com a cópia de trabalho de cada item afetado; release conjunto das revisões novas no fim do workflow.';

export const DEFINE_ETAPAS =
  'Draft: preparação e check-out das cópias de trabalho. In Review: parecer do Reviewer. In Approval: aprovações do Owner, da Qualidade e, no workflow Critical, do CCB. Release: pela Qualidade, com todas as aprovações.';

export const FUNCAO: Record<Aprovacao['funcao'], { rotulo: string; define: string }> = {
  revisor: { rotulo: 'Reviewer', define: 'Reviewer: revisor técnico. Parecer sobre o conteúdo antes das aprovações.' },
  dona: { rotulo: 'Owner', define: 'Owner: responsável pelo documento e pela CO.' },
  qualidade: { rotulo: 'Qualidade', define: 'Qualidade: conformidade com o procedimento de controle de mudanças (NRO-PUB-005); release.' },
  comite: { rotulo: 'CCB', define: 'CCB (Change Control Board): comitê de mudanças. Aprovação final do workflow Critical.' },
};

/** Todas as aprovações e pareceres feitos: falta o release da Qualidade. */
export function prontaParaLiberar(o: OrdemMudanca): boolean {
  return o.estado === 'em-aprovacao' && o.aprovacoes.every(a => a.estado === 'aprovou' || a.estado === 'favoravel');
}

/** A etapa da CO, de 0 (Draft) a 4 (Released). */
export function etapaDaOrdem(o: OrdemMudanca): number {
  switch (o.estado) {
    case 'em-preparacao':
      return 0;
    case 'em-revisao':
      return 1;
    case 'em-aprovacao':
      return prontaParaLiberar(o) ? 3 : 2;
    case 'liberada':
      return 4;
    case 'cancelada':
      return 0;
  }
}

/** A pessoa tem assinatura pendente nesta etapa? Parecer em In Review, aprovação em In Approval. */
export function vezDe(o: OrdemMudanca, pessoa: string | undefined): Aprovacao | null {
  if (!pessoa) return null;
  const minha = o.aprovacoes.find(a => a.pessoa === pessoa && a.estado === 'pendente');
  if (!minha) return null;
  if (o.estado === 'em-revisao' && minha.tipo === 'parecer') return minha;
  if (o.estado === 'em-aprovacao' && minha.tipo === 'aprovacao') return minha;
  return null;
}

function juntar(xs: string[]): string {
  return xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}` : (xs[0] ?? '');
}

/** "In Approval. Aprovações pendentes: Qualidade e CCB." */
export function resumoDaOrdem(o: OrdemMudanca): string {
  if (o.estado === 'em-preparacao') {
    if (o.lock?.motivo === 'qualidade') return 'Draft. Branch em lock pela Qualidade.';
    return o.devolucao ? `Draft. Devolvida em ${dataHora(o.devolucao.em)}.` : 'Draft. Cópias de trabalho em edição.';
  }
  if (o.estado === 'em-revisao') return 'In Review. Parecer do Reviewer pendente.';
  if (o.estado === 'liberada') return `Released em ${dataHora(o.liberadaEm)}.`;
  if (o.estado === 'cancelada') return 'Cancelled.';
  const faltam = o.aprovacoes.filter(a => a.estado === 'pendente');
  if (!faltam.length) return 'In Approval. Aprovações concluídas; release pendente.';
  return `In Approval. ${faltam.length === 1 ? 'Aprovação pendente' : 'Aprovações pendentes'}: ${juntar(faltam.map(a => FUNCAO[a.funcao].rotulo))}.`;
}
