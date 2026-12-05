import type { Aprovacao, OrdemMudanca } from './tipos';
import { dataHora } from './datas';

/* Como a ordem de mudança se explica para quem olha: em que etapa
   está, quem falta e o que cada função assina. As mesmas frases na
   mesa, na lista de ordens e na página da ordem. */

export const ETAPAS_ORDEM = ['Preparar', 'Revisar', 'Aprovar', 'Liberar'] as const;

export const FUNCAO: Record<Aprovacao['funcao'], { rotulo: string; curto: string; como: string }> = {
  revisor: { rotulo: 'Revisor técnico', curto: 'revisor', como: 'como revisor' },
  dona: { rotulo: 'Dona do documento', curto: 'dona', como: 'como dona' },
  qualidade: { rotulo: 'Qualidade', curto: 'Qualidade', como: 'pela Qualidade' },
  comite: { rotulo: 'Comitê de mudanças', curto: 'comitê', como: 'pelo comitê de mudanças' },
};

export function rotuloFuncao(f: Aprovacao['funcao']): string {
  return FUNCAO[f].como;
}

/** Todas as aprovações e pareceres feitos: só falta a Qualidade liberar. */
export function prontaParaLiberar(o: OrdemMudanca): boolean {
  return o.estado === 'em-aprovacao' && o.aprovacoes.every(a => a.estado === 'aprovou' || a.estado === 'favoravel');
}

/** A etapa em que a ordem está, de 0 (preparar) a 4 (liberada). */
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

/** É a vez desta pessoa assinar nesta ordem? Parecer na revisão, aprovação depois. */
export function vezDe(o: OrdemMudanca, pessoa: string | undefined): Aprovacao | null {
  if (!pessoa) return null;
  const minha = o.aprovacoes.find(a => a.pessoa === pessoa && a.estado === 'pendente');
  if (!minha) return null;
  if (o.estado === 'em-revisao' && minha.tipo === 'parecer') return minha;
  if (o.estado === 'em-aprovacao' && minha.tipo === 'aprovacao') return minha;
  return null;
}

/** "Etapa 3 de 4. Faltam duas aprovações: Qualidade e comitê." */
export function resumoDaOrdem(o: OrdemMudanca): string {
  if (o.estado === 'em-preparacao') return o.devolucao ? `Devolvida para ajustes em ${dataHora(o.devolucao.em)}.` : 'Etapa 1 de 4. A proposta está sendo preparada.';
  if (o.estado === 'em-revisao') return 'Etapa 2 de 4. Esperando o parecer do revisor.';
  if (o.estado === 'liberada') return `Liberada em ${dataHora(o.liberadaEm)}.`;
  if (o.estado === 'cancelada') return 'Cancelada.';
  const faltam = o.aprovacoes.filter(a => a.estado === 'pendente');
  if (!faltam.length) return 'Etapa 4 de 4. Aprovada: falta a Qualidade liberar.';
  const nomes = faltam.map(a => FUNCAO[a.funcao].curto);
  const n = faltam.length === 1 ? 'Falta uma aprovação' : `Faltam ${['', 'uma', 'duas', 'três', 'quatro'][faltam.length]} aprovações`;
  return `Etapa 3 de 4. ${n}: ${nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes.at(-1) : nomes[0]}.`;
}
