/* As leituras (TanStack Query) e a escrita com invalidação. As chaves:
   ['carteira'], ['plano', id], ['indicadores', id], ['evm', id],
   ['riscos', id], ['status', id], ['horas', id], ['cartao', codigo],
   ['comentarios', id], ['log', id], ['notificacoes', registro],
   ['carga', ...], ['capacidades'], ['config']. */

import { type QueryKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { acao, ErroApi, ler, type Resposta, rpc, tabela } from './api';
import { useSessao } from './sessao';
import { sb } from './supabase';
import type {
  Cartao, Comentario, ConfigLida, DadosPlano, Engajamento, EntradaCarteira, EventoLog, Hora, Indicadores, LinhaCarga, Notificacao,
  PontoSerie, RelatorioStatus, Risco,
} from './tipos';

export const chaves = {
  carteira: ['carteira'] as const,
  plano: (id: string) => ['plano', id] as const,
  indicadores: (id: string) => ['indicadores', id] as const,
  evm: (id: string) => ['evm', id] as const,
  riscos: (id: string) => ['riscos', id] as const,
  status: (id: string) => ['status', id] as const,
  horas: (id: string) => ['horas', id] as const,
  cartao: (codigo: string) => ['cartao', codigo] as const,
  comentarios: (id: string) => ['comentarios', id] as const,
  log: (id: string) => ['log', id] as const,
  notificacoes: (reg: number | null) => ['notificacoes', reg] as const,
  capacidades: ['capacidades'] as const,
  config: ['config'] as const,
};

export function useCarteira() {
  return useQuery({
    queryKey: chaves.carteira,
    queryFn: async () => (await rpc<EntradaCarteira[] | null>('pj_carteira')) ?? [],
    staleTime: 60_000,
  });
}

/** O grupo de um projeto ou trabalho tem nome técnico no SOMA (NRO_PROJECT_EQUIO):
    para as pessoas, aparece o nome do projeto (ou do trabalho). Os outros grupos, como estão. */
export function useNomeDoGrupo(): (nomeOuId: string | number | null | undefined) => string {
  const s = useSessao();
  const carteira = useCarteira();
  return useMemo(() => {
    const porGrupo = new Map<number, string>();
    for (const e of carteira.data ?? []) {
      if (e.grupo_id == null) continue;
      if (!porGrupo.has(e.grupo_id) || e.tipo === 'projeto') porGrupo.set(e.grupo_id, e.nome);
    }
    const porNome = new Map(s.grupos.map(g => [g.nome, g.id]));
    return (x) => {
      if (x === null || x === undefined || x === '') return '';
      const id = typeof x === 'number' ? x : porNome.get(x);
      const nome = id !== undefined ? porGrupo.get(id) : undefined;
      return nome ?? (typeof x === 'number' ? s.grupoPorId.get(x)?.nome ?? '' : x);
    };
  }, [carteira.data, s.grupos, s.grupoPorId]);
}

export function usePlano(id: string | null | undefined) {
  return useQuery({
    queryKey: chaves.plano(id ?? ''),
    queryFn: () => ler<DadosPlano & Resposta>('pj_plano_dados', { p_plano: id }) as Promise<DadosPlano>,
    enabled: !!id,
    staleTime: 20_000,
  });
}

export function useIndicadores(id: string | null | undefined) {
  return useQuery({
    queryKey: chaves.indicadores(id ?? ''),
    queryFn: () => ler<Indicadores & Resposta>('pj_indicadores', { p_plano: id }) as Promise<Indicadores>,
    enabled: !!id,
    staleTime: 60_000,
  });
}

export function useSerieEvm(id: string | null | undefined) {
  return useQuery({
    queryKey: chaves.evm(id ?? ''),
    queryFn: async () => (await ler<{ status: string; serie: PontoSerie[] }>('pj_evm_serie', { p_plano: id })).serie ?? [],
    enabled: !!id,
    staleTime: 5 * 60_000,
  });
}

export function useRiscos(planoId: string | null | undefined) {
  return useQuery({
    queryKey: chaves.riscos(planoId ?? ''),
    queryFn: () => tabela<Risco[]>(sb.from('pj_riscos').select('*').eq('plano_id', planoId!).order('numero')),
    enabled: !!planoId,
  });
}

export function useRelatorios(planoId: string | null | undefined) {
  return useQuery({
    queryKey: chaves.status(planoId ?? ''),
    queryFn: () => tabela<RelatorioStatus[]>(sb.from('pj_status').select('*').eq('plano_id', planoId!)
      .order('data', { ascending: false }).order('criado_em', { ascending: false })),
    enabled: !!planoId,
  });
}

export function useHoras(planoId: string | null | undefined) {
  return useQuery({
    queryKey: chaves.horas(planoId ?? ''),
    queryFn: () => tabela<Hora[]>(sb.from('pj_horas').select('*').eq('plano_id', planoId!)
      .order('data', { ascending: false }).limit(2000)),
    enabled: !!planoId,
  });
}

export function useCarga(de: string, ate: string, passo: 'dia' | 'semana' | 'mes' | 'sprint', registros?: number[] | null, ativa = true) {
  return useQuery({
    queryKey: ['carga', de, ate, passo, registros?.join(',') ?? 'todos'],
    queryFn: async () => (await rpc<LinhaCarga[] | null>('pj_carga', { p_de: de, p_ate: ate, p_passo: passo, p_registros: registros ?? null })) ?? [],
    staleTime: 60_000,
    enabled: ativa,
  });
}

export function useCapacidades() {
  return useQuery({
    queryKey: chaves.capacidades,
    queryFn: () => tabela<{ registro: number; desde: string; horas_semana: number; observacao: string | null }[]>(
      sb.from('pj_capacidades').select('registro,desde,horas_semana,observacao').order('registro').order('desde')),
    staleTime: 5 * 60_000,
  });
}

export function useConfig() {
  return useQuery({
    queryKey: chaves.config,
    // pela função: a tabela não entrega a taxa padrão, que só quem vê custos lê
    queryFn: () => ler<ConfigLida & Resposta>('pj_config_ler') as Promise<ConfigLida>,
    staleTime: 10 * 60_000,
  });
}

export function useCartao(codigo: string | null | undefined) {
  return useQuery({
    queryKey: chaves.cartao(codigo ?? ''),
    queryFn: async () => {
      const { data, error } = await sb.from('atividades_quadro').select('*').eq('codigo', codigo!.toUpperCase()).maybeSingle();
      if (error) throw new ErroApi(error.message, error.code);
      return (data as Cartao | null);
    },
    enabled: !!codigo,
  });
}

/** O item do plano de um cartão (se ele estiver num plano). */
export function useItemDoCartao(atividadeId: string | null | undefined) {
  return useQuery({
    queryKey: ['item', atividadeId ?? ''],
    queryFn: async () => {
      const { data, error } = await sb.from('pj_itens').select('atividade_id,plano_id,tipo,inicio,duracao,progresso,modo,restricao,restricao_data,data_limite,inicio_real,fim_real')
        .eq('atividade_id', atividadeId!).maybeSingle();
      if (error) throw new ErroApi(error.message, error.code);
      return data as { atividade_id: string; plano_id: string; tipo: string; inicio: string | null; duracao: number | null; progresso: number; modo: string; restricao: string; restricao_data: string | null; data_limite: string | null; inicio_real: string | null; fim_real: string | null } | null;
    },
    enabled: !!atividadeId,
  });
}

export function useComentarios(atividadeId: string | null | undefined) {
  return useQuery({
    queryKey: chaves.comentarios(atividadeId ?? ''),
    queryFn: () => tabela<Comentario[]>(sb.from('atividade_comentarios').select('*').eq('atividade_id', atividadeId!).order('criado_em')),
    enabled: !!atividadeId,
  });
}

export function useLog(atividadeId: string | null | undefined) {
  return useQuery({
    queryKey: chaves.log(atividadeId ?? ''),
    queryFn: () => tabela<EventoLog[]>(sb.from('atividade_log').select('*').eq('atividade_id', atividadeId!)
      .order('criado_em', { ascending: false }).limit(60)),
    enabled: !!atividadeId,
  });
}

export function useNotificacoes(registro: number | null) {
  return useQuery({
    queryKey: chaves.notificacoes(registro),
    queryFn: () => tabela<Notificacao[]>(sb.from('notificacoes').select('*').eq('registro', registro!)
      .order('criado_em', { ascending: false }).limit(40)),
    enabled: !!registro,
    refetchInterval: 90_000,
    refetchOnWindowFocus: true,
  });
}

/**
 * Escrever: chama a função (p jsonb) e invalida as leituras afetadas.
 * Devolve a resposta (com id, quando a função cria algo).
 */
export function useEscrever() {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: ({ nome, p }: { nome: string; p: Record<string, unknown>; invalidar?: QueryKey[] }) => acao(nome, p),
    onSuccess: (_r, v) => { (v.invalidar ?? []).forEach(k => qc.invalidateQueries({ queryKey: k })); },
  });
  const escrever = useCallback(
    <T extends Resposta = Resposta>(nome: string, p: Record<string, unknown>, invalidar: QueryKey[] = []) =>
      m.mutateAsync({ nome, p, invalidar }) as Promise<T>,
    [m],
  );
  return { escrever, ocupado: m.isPending };
}

/** O que muda num plano: o plano, os indicadores e a carteira. */
export const doPlano = (id: string): QueryKey[] => [chaves.plano(id), chaves.indicadores(id), chaves.evm(id), chaves.carteira];

/** Um cartão meu (responsável ou pessoa), com o lugar dele num plano, se estiver num. */
export type MinhaTarefa = Pick<Cartao, 'id' | 'codigo' | 'titulo' | 'status' | 'prioridade' | 'prazo' | 'responsavel' | 'pessoas'
  | 'grupo' | 'grupo_prefixo' | 'sinalizada' | 'atrasada' | 'estimativa_h' | 'concluida_em'> & {
  item: { plano_id: string; inicio: string | null; critica: boolean; folga_total: number | null; tipo: string; progresso: number } | null;
};

export function useMinhasTarefas(registro: number | null | undefined, concluidas = false) {
  return useQuery({
    queryKey: ['minhas', registro ?? 0, concluidas],
    queryFn: async () => {
      let q = sb.from('atividades_quadro')
        .select('id,codigo,titulo,status,prioridade,prazo,responsavel,pessoas,grupo,grupo_prefixo,sinalizada,atrasada,estimativa_h,concluida_em')
        .or(`responsavel.eq.${Number(registro)},pessoas.cs.{${Number(registro)}}`).eq('arquivada', false);
      q = concluidas ? q.eq('status', 'concluida').order('concluida_em', { ascending: false }).limit(60) : q.neq('status', 'concluida').order('prazo', { ascending: true, nullsFirst: false }).limit(500);
      const cartoes = await tabela<Omit<MinhaTarefa, 'item'>[]>(q);
      const ids = cartoes.map(c => c.id);
      const itens = new Map<string, NonNullable<MinhaTarefa['item']>>();
      for (let k = 0; k < ids.length; k += 150) {
        const r = await tabela<(NonNullable<MinhaTarefa['item']> & { atividade_id: string })[]>(
          sb.from('pj_itens').select('atividade_id,plano_id,inicio,critica,folga_total,tipo,progresso').in('atividade_id', ids.slice(k, k + 150)));
        for (const x of r) itens.set(x.atividade_id, x);
      }
      return cartoes.map(c => ({ ...c, item: itens.get(c.id) ?? null })) as MinhaTarefa[];
    },
    enabled: !!registro,
    staleTime: 30_000,
  });
}

/** As horas de uma pessoa num intervalo (a folha semanal). */
export function useHorasDe(registro: number | null | undefined, de: string, ate: string) {
  return useQuery({
    queryKey: ['horas-de', registro ?? 0, de, ate],
    queryFn: () => tabela<Hora[]>(sb.from('pj_horas').select('*').eq('registro', registro!).gte('data', de).lte('data', ate).order('data').order('criado_em')),
    enabled: !!registro,
  });
}

/** Os engajamentos de uma pessoa em todos os planos. */
export function useEngajamentosDe(registro: number | null | undefined) {
  return useQuery({
    queryKey: ['engajamentos-de', registro ?? 0],
    queryFn: () => tabela<Engajamento[]>(sb.from('pj_engajamentos').select('*').eq('registro', registro!).order('inicio', { ascending: false })),
    enabled: !!registro,
  });
}
