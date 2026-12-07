/* A ponte com o banco. Toda escrita passa por uma função do Projects que
   recebe p jsonb e devolve {status, campo?, detalhe?, id?}: aqui o status
   vira uma frase que diz o que houve e como resolver. */

import { sb } from './supabase';

export interface Resposta {
  status: string;
  campo?: string;
  detalhe?: string;
  id?: string;
  [chave: string]: unknown;
}

export class ErroApi extends Error {
  readonly status: string;
  readonly campo?: string;
  constructor(mensagem: string, status = 'erro', campo?: string) {
    super(mensagem);
    this.name = 'ErroApi';
    this.status = status;
    this.campo = campo;
  }
}

/** o nome do campo, do jeito que a tela o chama */
const CAMPOS: Record<string, string> = {
  titulo: 'o título', nome: 'o nome', inicio: 'o início', prazo: 'o término', fim: 'o fim', fim_alvo: 'o fim desejado',
  duracao: 'a duração', data: 'a data', horas: 'as horas', fte: 'o FTE', registro: 'a pessoa', responsavel: 'o responsável',
  defasagem: 'a defasagem', tipo: 'o tipo', modo: 'o modo', restricao: 'a restrição', restricao_data: 'a data da restrição',
  data_limite: 'a data-limite', progresso: 'o progresso', estimativa_h: 'a estimativa', dias_uteis: 'os dias úteis',
  horas_dia: 'as horas por dia', orcamento: 'o orçamento', probabilidade: 'a probabilidade', impacto: 'o impacto',
  resumo: 'o resumo', saude: 'a saúde', itens: 'a lista de tarefas', unidades: 'as unidades', categoria: 'a categoria',
  pai_id: 'a tarefa-resumo', coluna: 'a coluna', colunas: 'as colunas', wip: 'o limite de cartões', valor_hora: 'o valor da hora',
  horas_semana: 'as horas por semana', numero: 'o número da linha de base', ids: 'a seleção', estado: 'o estado',
  inicio_real: 'o início real', fim_real: 'o término real', para: 'o destino', codigo: 'o código', relacoes: 'as dependências',
  // a configuração
  horas_fte: 'a semana de 1 FTE', capacidade_padrao_h: 'a capacidade padrão', taxa_padrao: 'a taxa padrão', moeda: 'a moeda',
  url_base: 'o endereço do app', sprint_semanas: 'a duração da sprint', sprint_inicio: 'o começo da sprint 1',
  lanca_horas: 'o lançamento de horas',
  // a importação
  plano_id: 'o plano', chave: 'as chaves das tarefas', pai: 'a tarefa-resumo', hierarquia: 'a hierarquia das tarefas',
  datas: 'as datas', relacao: 'uma dependência', alocacao: 'uma alocação', risco: 'um registro do RAID', riscos: 'o RAID',
  quadro: 'um quadro', quadros: 'os quadros', engajamento: 'um engajamento', engajamentos: 'os engajamentos',
  linha_base: 'a linha de base',
};

export function rotuloCampo(campo?: string): string {
  return (campo && CAMPOS[campo]) || (campo ? campo.replace(/_/g, ' ') : 'um campo');
}

/** A frase para o status que a função devolveu. */
export function mensagem(r: Partial<Resposta> | null | undefined): string {
  const st = r?.status ?? 'erro';
  const det = typeof r?.detalhe === 'string' && r.detalhe.trim() ? r.detalhe.trim() : '';
  switch (st) {
    case 'ok': return 'Feito.';
    case 'sem_registro':
      return 'Sua conta ainda não está ligada a um registro de membro. Peça ao Depto. de Pessoal para fazer o vínculo no SOMA.';
    case 'sem_permissao':
      return det || 'Você não tem permissão para isso. Quem edita um plano são os responsáveis pelo projeto ou trabalho e a gestão.';
    case 'invalido':
      return det ? `Confira ${rotuloCampo(r?.campo)}: ${det}` : `Confira ${rotuloCampo(r?.campo)}.`;
    case 'nao_encontrado': return det || 'Não encontrei o que você pediu. Pode ter sido removido por outra pessoa.';
    case 'duplicado': return det || 'Isso já existe.';
    case 'ciclo': return 'Essa dependência fecharia um ciclo: a tarefa acabaria esperando por ela mesma.';
    case 'limite': return det || 'A coluna já está no limite de cartões. Termine algo antes de puxar outro.';
    default: return det || 'Não deu certo. Tente de novo em instantes.';
  }
}

/** Traduz um erro de rede ou do PostgREST para uma frase útil. */
export function traduzirErro(e: { message?: string; code?: string } | null | undefined): string {
  const msg = e?.message ?? '';
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(msg)) {
    return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
  }
  if (/jwt expired|invalid jwt|not authenticated/i.test(msg)) return 'Sua sessão expirou. Entre de novo.';
  if (e?.code === 'PGRST202' || /could not find the function/i.test(msg)) {
    return 'O banco ainda não tem esta função do Projects. A migração db/projects_1.0.0.sql precisa ser aplicada.';
  }
  if (e?.code === '42501' || /permission denied/i.test(msg)) return 'O banco recusou: sem permissão para isso.';
  return msg || 'Algo falhou no servidor.';
}

/** Chama uma função do banco e devolve o que ela retornou. */
export async function rpc<T = unknown>(nome: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb.rpc(nome, args);
  if (error) throw new ErroApi(traduzirErro(error), error.code || 'erro');
  return data as T;
}

/** Uma leitura que devolve {status, ...}: lança se o status não for ok. */
export async function ler<T extends Resposta>(nome: string, args?: Record<string, unknown>): Promise<T> {
  const r = await rpc<T>(nome, args);
  if (!r || (typeof r === 'object' && 'status' in r && r.status !== 'ok')) {
    throw new ErroApi(mensagem(r), r?.status, r?.campo);
  }
  return r;
}

/** Uma escrita (p jsonb): lança ErroApi com a frase certa se não der ok. */
export async function acao<T extends Resposta = Resposta>(nome: string, p: Record<string, unknown>): Promise<T> {
  return ler<T>(nome, { p });
}

/** Lê uma tabela ou visão com o filtro dado; lança com a frase traduzida. */
export async function tabela<T>(consulta: PromiseLike<{ data: T | null; error: { message: string; code?: string } | null }>): Promise<T> {
  const { data, error } = await consulta;
  if (error) throw new ErroApi(traduzirErro(error), error.code || 'erro');
  return (data ?? ([] as unknown as T));
}
