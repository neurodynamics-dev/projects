import type { OrdemMudanca, Pessoa, Revisao, Tom } from './tipos';
import { ESTADOS_ORDEM } from './estados';

/* Check-out, check-in e lock, como o Cascadia os aplica: cada Change
   Order tem um branch com a cópia de trabalho de cada item afetado
   (a revisão proposta). O check-out é a edição exclusiva dessa cópia;
   o check-in grava uma iteração nova (D.1, D.2...). O lock do branch
   fecha todos os itens afetados da CO: automático na submissão, ou
   manual pela Qualidade; o unlock vem na devolução da CO ou pela
   Qualidade. A revisão Released é somente leitura. */

export type EstadoEdicao = 'somente-leitura' | 'disponivel' | 'checkout' | 'lock';

export const EDICAO: Record<EstadoEdicao, { rotulo: string; tom: Tom; define: string }> = {
  'somente-leitura': {
    rotulo: 'Read-only',
    tom: 'idle',
    define: 'Read-only: revisão Released ou item fora de Change Order. Alteração somente por Change Request e Change Order.',
  },
  disponivel: {
    rotulo: 'Available',
    tom: 'nominal',
    define: 'Available: item afetado de Change Order em Draft, sem check-out. Check-out: edição exclusiva da cópia de trabalho.',
  },
  checkout: {
    rotulo: 'Checked out',
    tom: 'signal',
    define: 'Checked out: cópia de trabalho em edição exclusiva. Check-in grava uma iteração nova; undo check-out descarta a edição.',
  },
  lock: {
    rotulo: 'Locked',
    tom: 'caution',
    define: 'Locked: branch da Change Order fechado para check-out. Automático na submissão (In Review, In Approval) ou pela Qualidade; unlock na devolução da CO ou pela Qualidade.',
  },
};

export const MOTIVO_LOCK: Record<NonNullable<OrdemMudanca['lock']>['motivo'], string> = {
  submissao: 'Lock de submissão',
  qualidade: 'Lock da Qualidade',
};

/** A cópia de trabalho do item no branch da CO. */
export function propostaNaOrdem(revisoes: Revisao[], ordem: string): Revisao | undefined {
  return revisoes.find(r => r.proposta && r.ordem === ordem);
}

/** "D.3": a letra proposta e a última iteração. */
export function rotuloIteracao(r: Pick<Revisao, 'letra' | 'iteracoes'>): string {
  const n = r.iteracoes?.length ? r.iteracoes[r.iteracoes.length - 1]!.n : 1;
  return `${r.letra}.${n}`;
}

const aberta = (o: Pick<OrdemMudanca, 'estado'>) => o.estado !== 'liberada' && o.estado !== 'cancelada';

export function estadoEdicao(proposta: Revisao | undefined, ordem: Pick<OrdemMudanca, 'estado' | 'lock'> | undefined): EstadoEdicao {
  if (!proposta || !ordem || !aberta(ordem)) return 'somente-leitura';
  if (proposta.checkout) return 'checkout';
  if (ordem.lock || ordem.estado !== 'em-preparacao') return 'lock';
  return 'disponivel';
}

/** Por que a pessoa não pode fazer check-out da cópia de trabalho; null se pode. */
export function semCheckout(
  proposta: Revisao | undefined,
  ordem: Pick<OrdemMudanca, 'codigo' | 'estado' | 'lock' | 'dona'> | undefined,
  pessoa: Pick<Pessoa, 'id' | 'funcoes'>,
  nome: (id: string) => string,
): string | null {
  if (!proposta || !ordem) return 'Check-out somente de item afetado de Change Order.';
  if (!aberta(ordem)) return `${ordem.codigo} em ${ESTADOS_ORDEM[ordem.estado].rotulo}: revisão somente leitura.`;
  if (proposta.checkout) return `Checked out: ${nome(proposta.checkout.pessoa)}.`;
  if (ordem.lock?.motivo === 'qualidade') return `Branch em lock pela Qualidade${ordem.lock.nota ? `: ${ordem.lock.nota}` : '.'}`;
  if (ordem.lock || ordem.estado !== 'em-preparacao') return `Branch em lock: ${ordem.codigo} em ${ESTADOS_ORDEM[ordem.estado].rotulo}.`;
  if (!pessoa.funcoes.includes('escrita') && ordem.dona !== pessoa.id) return 'Check-out somente por autores (função de escrita) e pelo owner da CO.';
  return null;
}

/** Por que a pessoa não pode fazer check-in (ou undo check-out); null se pode.
    A Qualidade pode desfazer o check-out de outra pessoa (force undo). */
export function semCheckin(proposta: Revisao | undefined, pessoa: Pick<Pessoa, 'id' | 'funcoes'>, desfazer = false): string | null {
  if (!proposta?.checkout) return 'Cópia de trabalho sem check-out.';
  if (proposta.checkout.pessoa === pessoa.id) return null;
  if (desfazer && pessoa.funcoes.includes('qualidade')) return null;
  return desfazer ? 'Undo check-out pela pessoa do check-out ou pela Qualidade.' : 'Check-in somente pela pessoa do check-out.';
}

/** Por que a CO não pode ser submetida; null se pode. */
export function semSubmissao(
  ordem: Pick<OrdemMudanca, 'estado' | 'dona' | 'lock'>,
  propostas: Array<{ codigo: string; proposta: Revisao | undefined }>,
  pessoa: Pick<Pessoa, 'id' | 'funcoes'>,
  nome: (id: string) => string,
): string | null {
  if (ordem.estado !== 'em-preparacao') return 'Submissão somente de Change Order em Draft.';
  if (ordem.dona !== pessoa.id) return 'Submissão pelo owner da CO.';
  if (ordem.lock) return 'Branch em lock pela Qualidade: submissão após o unlock.';
  const semProposta = propostas.find(p => !p.proposta);
  if (semProposta) return `${semProposta.codigo} sem cópia de trabalho no branch.`;
  const aberto = propostas.find(p => p.proposta?.checkout);
  if (aberto) return `${aberto.codigo} checked out (${nome(aberto.proposta!.checkout!.pessoa)}): check-in ou undo check-out antes da submissão.`;
  const sem = propostas.find(p => (p.proposta?.iteracoes?.length ?? 0) < 2);
  if (sem) return `${sem.codigo} sem check-in desde a criação da cópia de trabalho.`;
  return null;
}
