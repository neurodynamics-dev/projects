/* O desenho do que o banco devolve (pj_plano_dados, pj_carteira,
   pj_indicadores...). As datas vêm como 'AAAA-MM-DD'. */

import type { Modo, Restricao, TipoItem, TipoLigacao } from '../motor/cronograma';

export type StatusCartao = 'backlog' | 'a_fazer' | 'fazendo' | 'revisao' | 'concluida';
export type Prioridade = 'baixa' | 'media' | 'alta' | 'urgente';
export type Saude = 'nao_iniciado' | 'no_prazo' | 'em_risco' | 'fora_do_prazo' | 'concluido' | 'descontinuado';
export type TipoRelacao = TipoLigacao | 'relaciona' | 'bloqueia' | 'duplica' | 'inclui' | 'requer';

export interface Perfil {
  id: string;
  nome: string | null;
  email: string | null;
  papel: string | null;
  registro: number | null;
  papeis: string[];
}

export interface Membro {
  registro: number;
  nome: string;
  cargo?: string | null;
  departamento?: string | null;
  status?: string | null;
  grupos?: string[] | null;
  gestor_registro?: number | null;
  foto_url?: string | null;
}

export interface Grupo {
  id: number;
  nome: string;
  prefixo: string | null;
  cor: string | null;
  ativo: boolean;
  ordem?: number | null;
  chave?: string | null;
  reservado?: boolean | null;
}

export interface EuNoPlano {
  registro: number | null;
  editor: boolean;
  gestor: boolean;
  ve_custos: boolean;
  ve_quadro: boolean;
}

export interface Plano {
  id: string;
  projeto_id: string | null;
  trabalho_id: string | null;
  inicio: string | null;
  fim_alvo: string | null;
  data_status: string | null;
  modo_padrao: Modo;
  dias_uteis: number[];
  horas_dia: number | null;
  usar_feriados: boolean;
  /** a cadência própria do plano; nula, vale a da equipe (pj_config) */
  sprint_semanas: number | null;
  sprint_inicio: string | null;
  /** o plano acompanha horas lançadas; desligado (o padrão), o acompanhamento é por sprint */
  lanca_horas: boolean;
  saude: Saude;
  saude_texto: string | null;
  orcamento: number | null;
  linha_base_ativa: number;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
  codigo: string;
  nome: string;
  grupo_id: number | null;
  tipo: 'projeto' | 'trabalho';
  projeto: { id: string; codigo: string; nome: string; status: string; supervisor: number | null; logo_semente?: string | null; descricao?: string | null } | null;
  trabalho: { id: string; codigo: string; referencia: string; status: string; tipo: string; responsaveis: number[]; inicio: string | null; fim: string | null; projeto_id: string | null } | null;
  eu: EuNoPlano;
}

export interface ConfigProjects {
  horas_fte: number;
  capacidade_padrao_h: number;
  horas_dia: number;
  moeda: string;
  url_base: string;
  taxa_padrao: number | null;
  /** a cadência da equipe: quantas semanas a sprint dura e o dia em que a sprint 1 começou */
  sprint_semanas: number;
  sprint_inicio: string;
}

/** A configuração como pj_config_ler a devolve: a taxa padrão só vem para quem vê custos. */
export interface ConfigLida extends ConfigProjects {
  status: 'ok';
  atualizado_em: string;
  atualizado_por: number | null;
  ve_custos: boolean;
  /** admin, liderança e PMO */
  pode_editar: boolean;
}

/** Um item do plano: o cartão do SOMA mais os campos de cronograma. */
export interface Item {
  id: string;
  codigo: string;
  titulo: string;
  status: StatusCartao;
  prioridade: Prioridade;
  responsavel: number | null;
  pessoas: number[];
  etiquetas: string[];
  prazo: string | null;
  estimativa_h: number | null;
  grupo_id: number;
  sinalizada: boolean;
  ordem_cartao: number | null;
  concluida_em: string | null;
  tem_descricao: boolean;
  pai_id: string | null;
  ordem: number;
  tipo: TipoItem;
  modo: Modo;
  inicio: string | null;
  duracao: number | null;
  restricao: Restricao;
  restricao_data: string | null;
  data_limite: string | null;
  progresso: number;
  inicio_real: string | null;
  fim_real: string | null;
  restante_h: number | null;
  custo_fixo: number | null;
  custo: number | null;
  folga_total: number | null;
  critica: boolean;
  atualizado_em: string;
}

export interface Relacao {
  id: string;
  de_id: string;
  para_id: string;
  tipo: TipoRelacao;
  defasagem: number;
  descricao: string | null;
}

export interface Externo {
  id: string;
  codigo: string;
  titulo: string;
  status: StatusCartao;
  tipo: TipoItem;
  inicio: string | null;
  prazo: string | null;
  plano_id: string;
  plano_codigo: string;
}

export interface AlocacaoRow {
  atividade_id: string;
  registro: number;
  unidades: number;
  trabalho_h: number | null;
}

export interface Engajamento {
  id: string;
  plano_id: string;
  registro: number;
  inicio: string;
  fim: string;
  fte: number;
  papel: string | null;
  estado: 'proposto' | 'confirmado';
  observacao: string | null;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
}

export interface LinhaBase {
  id: string;
  numero: number;
  nome: string;
  criado_por: number | null;
  criado_em: string;
}

export interface ItemLinhaBase {
  atividade_id: string;
  codigo: string;
  titulo: string;
  tipo: TipoItem;
  pai_id: string | null;
  inicio: string | null;
  fim: string | null;
  duracao: number | null;
  trabalho_h: number | null;
  progresso: number | null;
  custo: number | null;
}

export type TipoQuadro = 'status' | 'sprint' | 'responsavel' | 'fase' | 'prioridade' | 'manual';

export interface ColunaQuadro {
  id: string;
  quadro_id: string;
  nome: string;
  ordem: number;
  cor: string | null;
  wip: number | null;
  conclui: boolean;
}

export interface ConfigQuadro {
  /** limite de cartões por coluna (chave: o valor da coluna; no quadro por sprint, 'sprint' vale para todas) */
  wip?: Record<string, number>;
  /** no quadro por sprint: quantas sprints depois da atual têm coluna (1 a 8; 3 se faltar) */
  sprints?: number;
  wip_estrito?: boolean;
  /** raias: agrupar as linhas por outro campo */
  raias?: 'nenhuma' | 'responsavel' | 'prioridade' | 'fase' | 'etiqueta';
  /** filtro salvo */
  so_folhas?: boolean;
  [chave: string]: unknown;
}

export interface Quadro {
  id: string;
  plano_id: string;
  nome: string;
  tipo: TipoQuadro;
  config: ConfigQuadro;
  ordem: number;
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
  colunas: ColunaQuadro[];
  cartoes: { atividade_id: string; coluna_id: string; ordem: number }[];
}

export interface DadosPlano {
  status: 'ok';
  plano: Plano;
  config: ConfigProjects | null;
  feriados: { inicio: string; fim: string; nome: string | null }[];
  excecoes: { data: string; util: boolean; nome: string | null }[];
  itens: Item[];
  relacoes: Relacao[];
  externos: Externo[];
  alocacoes: AlocacaoRow[];
  engajamentos: Engajamento[];
  linhas_base: LinhaBase[];
  linha_base: ItemLinhaBase[];
  quadros: Quadro[];
  riscos_abertos: number;
  horas_pendentes: number;
}

export interface EntradaCarteira {
  tipo: 'projeto' | 'trabalho';
  id: string;
  codigo: string;
  nome: string;
  status: string;
  ativo: boolean;
  grupo_id: number | null;
  logo_semente: string | null;
  supervisor: number | null;
  responsaveis: number[];
  projeto_id: string | null;
  vejo: boolean;
  plano_id: string | null;
  saude: Saude | null;
  inicio: string | null;
  fim: string | null;
  fim_alvo: string | null;
  fim_linha_base: string | null;
  /** fim previsto menos o da linha de base, em dias úteis (positivo é atraso) */
  desvio_fim: number | null;
  progresso: number | null;
  tarefas: number;
  concluidas: number;
  atrasadas: number;
  criticas: number;
  marcos_atrasados: number;
  proximo_marco: { data: string; codigo: string | null; titulo: string | null } | null;
  atualizado_em: string | null;
  /** o plano lança horas */
  lanca_horas: boolean;
  /** a cadência das sprints: a do plano ou, sem ela, a da equipe */
  sprint_semanas: number;
  sprint_inicio: string;
  /** os dias úteis de uma sprint do plano (para mostrar o desvio em sprints) */
  dias_sprint: number | null;
}

export interface Indicadores {
  status: 'ok';
  data_status: string;
  tarefas: number;
  concluidas: number;
  em_andamento: number;
  atrasadas: number;
  sem_datas: number;
  criticas: number;
  marcos: number;
  marcos_concluidos: number;
  marcos_atrasados: number;
  progresso: number;
  inicio: string | null;
  fim: string | null;
  fim_alvo: string | null;
  proximos_marcos: { id: string; codigo: string; titulo: string; data: string; critica: boolean }[];
  linha_base: number | null;
  inicio_linha_base: string | null;
  fim_linha_base: string | null;
  desvio_fim: number | null;
  evm: {
    com_linha_base: boolean;
    bac_h: number; pv_h: number; ev_h: number; ac_h: number;
    sv_h: number; cv_h: number;
    spi: number | null; cpi: number | null;
    eac_h: number; etc_h: number; vac_h: number; tcpi: number | null;
    moeda?: string; orcamento?: number | null;
    bac?: number; pv?: number; ev?: number; ac?: number; cpi_custo?: number | null; eac?: number;
  };
  /** a sprint da data de status: o que ela entregou, o que falta entregar
      até o fim dela e as entregas das últimas sprints (o relatório de
      status guarda este retrato) */
  sprint?: {
    numero: number;
    inicio: string;
    fim: string;
    semanas: number;
    entregues: number;
    pendentes: number;
    entregas: { numero: number; entregues: number }[];
  };
  horas_lancadas: number;
  horas_aprovadas: number;
  horas_pendentes: number;
  riscos_abertos: number;
  riscos_altos: number;
  problemas_abertos: number;
  revisoes_vencidas: number;
}

export interface PontoSerie {
  data: string;
  pv_h: number;
  ev_h: number | null;
  ac_h: number | null;
  pv: number | null;
  ev: number | null;
  ac: number | null;
}

export interface LinhaCarga {
  registro: number;
  periodo: string;
  plano_id: string | null;
  plano_codigo: string | null;
  capacidade_h: number;
  ausente_h: number;
  engajado_h: number;
  alocado_h: number;
}

export interface Hora {
  id: string;
  plano_id: string;
  atividade_id: string | null;
  registro: number;
  data: string;
  horas: number;
  categoria: 'desenvolvimento' | 'pesquisa' | 'teste' | 'documentacao' | 'reuniao' | 'gestao' | 'outro';
  descricao: string | null;
  estado: 'enviado' | 'aprovado' | 'recusado';
  decidido_por: number | null;
  decidido_em: string | null;
  motivo: string | null;
  criado_em: string;
  atualizado_em: string;
}

export type TipoRaid = 'risco' | 'problema' | 'premissa' | 'decisao';

export interface Risco {
  id: string;
  numero: number;
  tipo: TipoRaid;
  codigo: string;
  plano_id: string;
  titulo: string;
  descricao: string | null;
  probabilidade: number | null;
  impacto: number | null;
  estrategia: 'evitar' | 'mitigar' | 'transferir' | 'aceitar' | 'explorar' | 'melhorar' | 'compartilhar' | null;
  resposta: string | null;
  gatilho: string | null;
  responsavel: number | null;
  status: 'aberto' | 'monitorando' | 'ocorreu' | 'fechado';
  revisar_em: string | null;
  atividades: string[];
  criado_por: number | null;
  criado_em: string;
  atualizado_em: string;
}

export interface RelatorioStatus {
  id: string;
  plano_id: string;
  data: string;
  saude: Saude;
  resumo: string;
  realizacoes: string | null;
  proximos: string | null;
  indicadores: Record<string, unknown>;
  autor: number | null;
  criado_em: string;
}

/** A linha da visão atividades_quadro do SOMA (o cartão inteiro). */
export interface Cartao {
  id: string;
  codigo: string;
  grupo_id: number;
  titulo: string;
  descricao: string | null;
  status: StatusCartao;
  prioridade: Prioridade;
  responsavel: number | null;
  criado_por: number | null;
  prazo: string | null;
  estimativa_h: number | null;
  sinalizada: boolean;
  sinalizada_motivo: string | null;
  ordem: number;
  arquivada: boolean;
  criado_em: string;
  atualizado_em: string;
  concluida_em: string | null;
  grupo: string;
  grupo_prefixo: string | null;
  grupo_cor: string | null;
  responsavel_nome: string | null;
  criado_por_nome: string | null;
  comentarios: number;
  atrasada: boolean;
  pessoas: number[];
  etiquetas: string[];
}

export interface Comentario {
  id: string;
  atividade_id: string;
  registro: number | null;
  corpo: string;
  mencionados: number[] | null;
  criado_em: string;
  editado_em?: string | null;
}

export interface EventoLog {
  id: number;
  atividade_id: string;
  registro: number | null;
  tipo: string;
  campo: string | null;
  de: string | null;
  para: string | null;
  criado_em: string;
}

export interface Notificacao {
  id: number;
  registro: number;
  tipo: string;
  titulo: string;
  corpo: string | null;
  href: string | null;
  lida: boolean;
  criado_em: string;
}
