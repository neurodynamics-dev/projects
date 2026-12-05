/* O cronograma num formato neutro: o meio do caminho entre os arquivos
   (MS Project XML, CSV, JSON, iCal) e o banco (pj_importar,
   pj_plano_dados). Ler um arquivo dá um CronogramaPortavel; exportar parte
   de um. As chaves são as do arquivo (o UID do MS Project, a linha do
   CSV): o banco devolve o mapa chave → id na importação. */

import type { Restricao, TipoItem, TipoLigacao } from '../motor/cronograma';

export type StatusCartao = 'backlog' | 'a_fazer' | 'fazendo' | 'revisao' | 'concluida';
export type Prioridade = 'baixa' | 'media' | 'alta' | 'urgente';

export interface TarefaPortavel {
  chave: string;
  pai?: string | null;
  titulo: string;
  tipo: TipoItem;
  descricao?: string | null;
  status?: StatusCartao | null;
  prioridade?: Prioridade | null;
  inicio?: string | null;
  prazo?: string | null;
  duracao?: number | null;
  modo?: 'automatico' | 'manual';
  restricao?: Restricao;
  restricao_data?: string | null;
  data_limite?: string | null;
  progresso?: number | null;
  estimativa_h?: number | null;
  inicio_real?: string | null;
  fim_real?: string | null;
  etiquetas?: string[];
  /** a numeração da EAP do arquivo, só para mostrar */
  eap?: string | null;
  /** o código no SOMA (na exportação) */
  codigo?: string | null;
  /** responsável no SOMA (na exportação) */
  responsavel?: number | null;
}

export interface RelacaoPortavel {
  de: string;
  para: string;
  tipo: TipoLigacao;
  /** em dias úteis */
  defasagem: number;
}

export interface RecursoPortavel {
  chave: string;
  nome: string;
  email?: string | null;
  /** o registro no SOMA, quando já se sabe quem é */
  registro?: number | null;
}

export interface AlocacaoPortavel {
  item: string;
  recurso: string;
  /** FTE: 1 = 100 % */
  unidades: number;
  trabalho_h?: number | null;
}

export interface ExcecaoPortavel { data: string; util: boolean; nome?: string | null }

export interface CronogramaPortavel {
  nome?: string | null;
  inicio?: string | null;
  fimAlvo?: string | null;
  dataStatus?: string | null;
  calendario?: {
    diasUteis: number[];
    horasDia: number;
    excecoes: ExcecaoPortavel[];
  };
  tarefas: TarefaPortavel[];
  relacoes: RelacaoPortavel[];
  recursos: RecursoPortavel[];
  alocacoes: AlocacaoPortavel[];
  /** o que se perdeu ou se ajustou na leitura, para mostrar antes de importar */
  avisos: string[];
}

export function vazio(): CronogramaPortavel {
  return { tarefas: [], relacoes: [], recursos: [], alocacoes: [], avisos: [] };
}

/** O status do cartão a partir do progresso, para o que vem de fora. */
export function statusPorProgresso(p: number | null | undefined): StatusCartao {
  const x = p ?? 0;
  if (x >= 100) return 'concluida';
  if (x > 0) return 'fazendo';
  return 'a_fazer';
}

/** Prioridade do MS Project (0 a 1000, 500 é a normal) para a do SOMA, e de volta. */
export function prioridadeDeMsp(n: number | null | undefined): Prioridade {
  const x = n ?? 500;
  if (x >= 900) return 'urgente';
  if (x >= 650) return 'alta';
  if (x >= 350) return 'media';
  return 'baixa';
}
export function prioridadeParaMsp(p: Prioridade | null | undefined): number {
  return { urgente: 1000, alta: 700, media: 500, baixa: 200 }[p ?? 'media'] ?? 500;
}

/**
 * A carga para pj_importar: as tarefas já em ordem de pai antes do filho,
 * os recursos trocados pela pessoa do SOMA que registroDe escolhe (a
 * associação da prévia; quem ficou sem pessoa fica de fora) e o status a
 * partir do progresso. O responsável que o arquivo traz (um registro do
 * SOMA, no JSON do Projects) passa pela mesma associação: vale o que se
 * escolheu para o recurso com esse registro.
 */
export function paraImportar(c: CronogramaPortavel, planoId: string, registroDe: (r: RecursoPortavel) => number | null) {
  const regs = new Map<string, number>();
  for (const r of c.recursos) {
    const reg = registroDe(r);
    if (reg) regs.set(r.chave, reg);
  }
  const pessoaDe = pessoaDoArquivo(c, registroDe);
  const responsavelDe = (t: TarefaPortavel) => (t.responsavel ? pessoaDe(t.responsavel) : null);
  const porItem = new Map<string, AlocacaoPortavel[]>();
  for (const a of c.alocacoes) {
    if (!porItem.has(a.item)) porItem.set(a.item, []);
    porItem.get(a.item)!.push(a);
  }
  const chaves = new Set(c.tarefas.map(t => t.chave));
  const itens = ordenarPaiAntes(c.tarefas).map(t => {
    const als = (porItem.get(t.chave) ?? []).filter(a => regs.has(a.recurso));
    const pessoas = [...new Set(als.map(a => regs.get(a.recurso)!))];
    return {
      chave: t.chave,
      pai: t.pai && chaves.has(t.pai) ? t.pai : null,
      titulo: (t.titulo || 'Sem título').slice(0, 300),
      tipo: t.tipo,
      descricao: t.descricao || null,
      status: t.status ?? statusPorProgresso(t.progresso),
      prioridade: t.prioridade ?? 'media',
      responsavel: responsavelDe(t) ?? pessoas[0] ?? null,
      pessoas,
      etiquetas: t.etiquetas ?? [],
      inicio: t.inicio ?? null,
      prazo: t.prazo ?? null,
      duracao: t.tipo === 'marco' ? 0 : t.duracao ?? null,
      modo: t.modo ?? 'automatico',
      restricao: t.restricao ?? 'asap',
      restricao_data: t.restricao && t.restricao !== 'asap' && t.restricao !== 'alap' ? t.restricao_data ?? null : null,
      data_limite: t.data_limite ?? null,
      progresso: Math.max(0, Math.min(100, t.progresso ?? 0)),
      estimativa_h: t.estimativa_h ?? null,
    };
  });
  return {
    plano_id: planoId,
    itens,
    relacoes: c.relacoes.filter(r => chaves.has(r.de) && chaves.has(r.para) && r.de !== r.para)
      .map(r => ({ de: r.de, para: r.para, tipo: r.tipo, defasagem: Math.max(-2000, Math.min(2000, Math.round(r.defasagem))) })),
    alocacoes: c.alocacoes.filter(a => regs.has(a.recurso) && chaves.has(a.item))
      .map(a => ({ item: a.item, registro: regs.get(a.recurso)!, unidades: Math.round(a.unidades * 100) / 100, trabalho_h: a.trabalho_h ?? null })),
  };
}

/**
 * A pessoa do SOMA para um registro que o arquivo traz (o responsável de
 * uma tarefa ou de um risco, a pessoa de um engajamento): vale o que se
 * escolheu na prévia para o recurso com esse registro. Sem recurso, sem
 * pessoa: nada entra sem passar pela prévia.
 */
export function pessoaDoArquivo(c: CronogramaPortavel, registroDe: (r: RecursoPortavel) => number | null): (registro: number) => number | null {
  const porRegistro = new Map<number, RecursoPortavel>();
  for (const r of c.recursos) if (r.registro && !porRegistro.has(r.registro)) porRegistro.set(r.registro, r);
  return reg => {
    const r = porRegistro.get(reg);
    return r ? registroDe(r) ?? null : null;
  };
}

/** Pai antes do filho (o banco exige), mantendo a ordem do arquivo. */
export function ordenarPaiAntes(ts: TarefaPortavel[]): TarefaPortavel[] {
  const porChave = new Map(ts.map(t => [t.chave, t]));
  const feitos = new Set<string>();
  const r: TarefaPortavel[] = [];
  const pôr = (t: TarefaPortavel, prof = 0) => {
    if (feitos.has(t.chave)) return;
    const p = t.pai ? porChave.get(t.pai) : undefined;
    if (p && prof < 64) pôr(p, prof + 1);
    if (feitos.has(t.chave)) return;
    feitos.add(t.chave);
    r.push(t);
  };
  ts.forEach(t => pôr(t));
  return r;
}

/** Normaliza um nome para comparar pessoas (sem acento, minúsculo, espaços simples). */
export function normalizarNome(s: string): string {
  return String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9@. ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Acha a pessoa do SOMA para um recurso do arquivo: pelo e-mail, pelo nome inteiro ou pelo primeiro e último. */
export function associarRecurso(r: RecursoPortavel, pessoas: { registro: number; nome: string; emails?: (string | null | undefined)[] }[]): number | null {
  const email = normalizarNome(r.email ?? '');
  if (email) {
    const p = pessoas.find(x => (x.emails ?? []).some(e => e && normalizarNome(e) === email));
    if (p) return p.registro;
  }
  const n = normalizarNome(r.nome);
  if (!n) return null;
  const exato = pessoas.filter(x => normalizarNome(x.nome) === n);
  if (exato.length === 1) return exato[0].registro;
  const curto = (s: string) => { const ps = normalizarNome(s).split(' '); return ps.length > 1 ? `${ps[0]} ${ps[ps.length - 1]}` : ps[0]; };
  const c = pessoas.filter(x => curto(x.nome) === curto(r.nome));
  return c.length === 1 ? c[0].registro : null;
}
