/* O vocabulário do Projects sobre os blocos: os recados, as perguntas e o
   nome, a cor e a marca de cada saúde, status e prioridade. */

import { createContext, type ReactNode, useContext, useMemo } from 'react';
import type { Saude } from '../lib/tipos';
import { Estado, type Tom } from './blocos';
import type { NomeEstado } from './icones';

/* ---------------- recados e perguntas ---------------- */

type TipoAviso = 'ok' | 'erro' | 'aviso' | 'info';
interface AcaoAviso { rotulo: string; fazer: () => void }
interface CtxAvisos { avisar(texto: string, tipo?: TipoAviso, acao?: AcaoAviso): void; falhou(e: unknown): void }
const Avisos = createContext<CtxAvisos | null>(null);

function avisar(texto: string, tipo: TipoAviso = 'ok', acao?: AcaoAviso) {
  const r = NRO.recado(texto, { erro: tipo === 'erro', acao });
  if (tipo === 'erro') r.setAttribute('role', 'alert');
}

export function ProvedorAvisos({ children }: { children: ReactNode }) {
  const valor = useMemo(() => ({ avisar, falhou: (e: unknown) => avisar(e instanceof Error ? e.message : String(e), 'erro') }), []);
  return <Avisos.Provider value={valor}>{children}</Avisos.Provider>;
}

export function useAvisos(): CtxAvisos {
  const c = useContext(Avisos);
  if (!c) throw new Error('useAvisos fora do ProvedorAvisos');
  return c;
}

/** Pergunta e espera: resolve com true ou false. */
export const confirmar = (titulo: string, texto: string, op: { sim?: string; perigo?: boolean } = {}) =>
  NRO.perguntar({ titulo, texto, botao: op.sim ?? 'Confirmar', perigo: op.perigo });

/* ---------------- saúde, status, prioridade ---------------- */

export const SAUDE: Record<Saude, { rotulo: string; tom: Tom; marca: NomeEstado }> = {
  nao_iniciado: { rotulo: 'Não iniciado', tom: 'neutro', marca: 'rascunho' },
  no_prazo: { rotulo: 'No prazo', tom: 'ok', marca: 'andamento2' },
  em_risco: { rotulo: 'Em risco', tom: 'atencao', marca: 'espera' },
  fora_do_prazo: { rotulo: 'Fora do prazo', tom: 'erro', marca: 'vencido' },
  concluido: { rotulo: 'Concluído', tom: 'info', marca: 'aprovado' },
  descontinuado: { rotulo: 'Descontinuado', tom: 'neutro', marca: 'cancelado' },
};

export function EstadoSaude({ saude }: { saude: Saude | null | undefined }) {
  if (!saude) return <Estado marca="rascunho" fraco>Sem plano</Estado>;
  const s = SAUDE[saude];
  return <Estado tom={s.tom} marca={s.marca}>{s.rotulo}</Estado>;
}

export const STATUS_CARTAO = {
  backlog: 'Backlog', a_fazer: 'A fazer', fazendo: 'Fazendo', revisao: 'Revisão', concluida: 'Concluída',
} as const;

export const MARCA_STATUS: Record<keyof typeof STATUS_CARTAO, { tom: Tom; marca: NomeEstado }> = {
  backlog: { tom: 'neutro', marca: 'rascunho' },
  a_fazer: { tom: 'neutro', marca: 'aberto' },
  fazendo: { tom: 'info', marca: 'andamento2' },
  revisao: { tom: 'atencao', marca: 'espera' },
  concluida: { tom: 'ok', marca: 'aprovado' },
};

export function EstadoCartao({ status }: { status: string }) {
  const m = MARCA_STATUS[status as keyof typeof STATUS_CARTAO] ?? MARCA_STATUS.backlog;
  return <Estado tom={m.tom} marca={m.marca} fraco>{STATUS_CARTAO[status as keyof typeof STATUS_CARTAO] ?? status}</Estado>;
}

export const PRIORIDADE = { urgente: 'Urgente', alta: 'Alta', media: 'Média', baixa: 'Baixa' } as const;
/** a prioridade que pede atenção ganha cor; as outras, só a palavra */
export const TOM_PRIORIDADE: Record<string, Tom> = { urgente: 'erro', alta: 'atencao', media: 'neutro', baixa: 'neutro' };
