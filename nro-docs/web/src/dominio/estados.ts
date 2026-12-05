import type { Capa, Classe, Consentimento, Estado, EstadoOrdem, NaoConformidade, Natureza, PedidoMudanca, Rito, Tom } from './tipos';

/* Cada estado tem um nome e um tom do conjunto funcional. O tom nunca
   aparece sozinho: a pill sempre traz o nome escrito. Os estados do
   ciclo de vida usam os termos técnicos do PLM, em inglês, como o
   Cascadia e o mercado os escrevem; a definição de cada um mora no
   ícone de informação. */
export const ESTADOS: Record<Estado, { rotulo: string; tom: Tom }> = {
  rascunho: { rotulo: 'Draft', tom: 'idle' },
  'em-revisao': { rotulo: 'In Review', tom: 'signal' },
  vigente: { rotulo: 'Released', tom: 'nominal' },
  substituido: { rotulo: 'Superseded', tom: 'caution' },
  obsoleto: { rotulo: 'Obsolete', tom: 'critical' },
  'em-preenchimento': { rotulo: 'In Work', tom: 'idle' },
  'em-verificacao': { rotulo: 'In Review', tom: 'signal' },
  aprovado: { rotulo: 'Approved', tom: 'nominal' },
  anulado: { rotulo: 'Void', tom: 'critical' },
  ativo: { rotulo: 'Active', tom: 'nominal' },
  arquivado: { rotulo: 'Archived', tom: 'idle' },
  ativa: { rotulo: 'Active', tom: 'nominal' },
  arquivada: { rotulo: 'Archived', tom: 'idle' },
  'em-uso': { rotulo: 'In Use', tom: 'nominal' },
  substituida: { rotulo: 'Superseded', tom: 'caution' },
  retirada: { rotulo: 'Withdrawn', tom: 'critical' },
};

/** Definição de cada estado: o que é, antes do que fazer. */
export const DEFINE_ESTADO: Record<Estado, string> = {
  rascunho: 'Draft: documento em elaboração, sem revisão liberada. Sem validade para execução.',
  'em-revisao': 'In Review: primeira revisão em aprovação numa Change Order. Sem validade para execução.',
  vigente: 'Released: revisão aprovada e liberada por Change Order. É a revisão em vigor.',
  substituido: 'Superseded: revisão que esteve em vigor e foi substituída por uma revisão mais nova. Mantida para consulta.',
  obsoleto: 'Obsolete: documento retirado de uso, sem substituto. Mantido no acervo para consulta.',
  'em-preenchimento': 'In Work: registro em preenchimento.',
  'em-verificacao': 'In Review: registro preenchido, em verificação antes da aprovação.',
  aprovado: 'Approved: registro aprovado. Imutável; correção somente por outro registro ligado.',
  anulado: 'Void: registro anulado por erro de preenchimento. Mantido para a trilha; sem valor de prova.',
  ativo: 'Active: documento não controlado em uso, com versões automáticas.',
  arquivado: 'Archived: fora de uso. Permanece na busca.',
  ativa: 'Active: mídia em uso, dentro dos limites da autorização de uso de imagem.',
  arquivada: 'Archived: fora de uso. Permanece na busca.',
  'em-uso': 'In Use: edição do documento externo adotada pela NeuroDynamics.',
  substituida: 'Superseded: existe edição mais nova em uso.',
  retirada: 'Withdrawn: documento externo fora de uso, sem edição substituta.',
};

export const NATUREZAS: Record<Natureza, { rotulo: string; plural: string; curto: string; define: string }> = {
  controlado: {
    rotulo: 'Documento controlado',
    plural: 'Documentos controlados',
    curto: 'Controlado',
    define: 'Documento controlado: define como se executa uma atividade. Alteração somente por Change Order; cada release consome uma letra de revisão.',
  },
  registro: {
    rotulo: 'Registro',
    plural: 'Registros',
    curto: 'Registro',
    define: 'Registro: evidência de uma atividade executada. Imutável depois de aprovado; correção por outro registro ligado.',
  },
  'nao-controlado': {
    rotulo: 'Documento não controlado',
    plural: 'Não controlados',
    curto: 'Não controlado',
    define: 'Documento não controlado: material de trabalho e de consulta. Alteração livre, com versões automáticas.',
  },
  midia: {
    rotulo: 'Mídia',
    plural: 'Mídia',
    curto: 'Mídia',
    define: 'Mídia: foto, vídeo ou modelo 3D. Substituição em vez de edição. Com pessoas identificáveis, uso condicionado à autorização de uso de imagem.',
  },
  externo: {
    rotulo: 'Documento externo',
    plural: 'Externos',
    curto: 'Externo',
    define: 'Documento externo: norma, regulamento ou manual de terceiros adotado pela NeuroDynamics. Controle da edição em uso.',
  },
};

export const ORDEM_NATUREZAS: Natureza[] = ['controlado', 'registro', 'nao-controlado', 'midia', 'externo'];

/* A classe de acesso, como o SOMA (Arquivos) a escreve. */
export const CLASSES: Record<Classe, { rotulo: string; define: string }> = {
  publico: { rotulo: 'Público', define: 'Público: leitura por toda a equipe.' },
  controlado: { rotulo: 'Controlado', define: 'Controlado: leitura pelo grupo do emissor, pela equipe do projeto, pelo grupo revisor e pelos grupos de leitura.' },
  confidencial: { rotulo: 'Confidencial', define: 'Confidencial: leitura somente pelos grupos de leitura e pelo grupo revisor. Cópias com o nome de quem baixou em marca d’água.' },
};

export const ESTADOS_ORDEM: Record<EstadoOrdem, { rotulo: string; tom: Tom }> = {
  'em-preparacao': { rotulo: 'Draft', tom: 'idle' },
  'em-revisao': { rotulo: 'In Review', tom: 'signal' },
  'em-aprovacao': { rotulo: 'In Approval', tom: 'signal' },
  liberada: { rotulo: 'Released', tom: 'nominal' },
  cancelada: { rotulo: 'Cancelled', tom: 'critical' },
};

export const DEFINE_ESTADO_ORDEM: Record<EstadoOrdem, string> = {
  'em-preparacao': 'Draft: Change Order em preparação. Check-out liberado para os itens afetados.',
  'em-revisao': 'In Review: proposta em revisão técnica. Itens afetados em lock.',
  'em-aprovacao': 'In Approval: proposta em aprovação. Itens afetados em lock.',
  liberada: 'Released: revisões novas em vigor; revisões anteriores em Superseded.',
  cancelada: 'Cancelled: Change Order encerrada sem release.',
};

export const RITOS_ROTULO: Record<Rito, string> = {
  editorial: 'Editorial',
  padrao: 'Standard',
  critico: 'Critical',
};

export const CONSENTIMENTO: Record<Consentimento, { rotulo: string; tom: Tom; pode: boolean }> = {
  'sem-pessoas': { rotulo: 'Sem pessoas', tom: 'idle', pode: true },
  valido: { rotulo: 'Autorização válida', tom: 'nominal', pode: true },
  vence: { rotulo: 'Autorização a vencer', tom: 'caution', pode: true },
  'sem-termo': { rotulo: 'Sem autorização', tom: 'critical', pode: false },
};

export function estadoDe(e: Estado) {
  return ESTADOS[e];
}

/** Os estados possíveis de uma natureza, na ordem do ciclo de vida. */
export const ESTADOS_POR_NATUREZA: Record<Natureza, Estado[]> = {
  controlado: ['rascunho', 'em-revisao', 'vigente', 'substituido', 'obsoleto'],
  registro: ['em-preenchimento', 'em-verificacao', 'aprovado', 'anulado'],
  'nao-controlado': ['ativo', 'arquivado'],
  midia: ['ativa', 'arquivada'],
  externo: ['em-uso', 'substituida', 'retirada'],
};

export const ESTADOS_PEDIDO: Record<PedidoMudanca['estado'], { rotulo: string; tom: Tom }> = {
  'em-triagem': { rotulo: 'Triage', tom: 'signal' },
  aceito: { rotulo: 'Accepted', tom: 'nominal' },
  recusado: { rotulo: 'Rejected', tom: 'critical' },
  juntado: { rotulo: 'Merged', tom: 'idle' },
};

export const DEFINE_ESTADO_PEDIDO: Record<PedidoMudanca['estado'], string> = {
  'em-triagem': 'Triage: avaliação do Change Request pela Qualidade e pelo Owner do item, com confirmação do workflow.',
  aceito: 'Accepted: Change Request aprovado na triagem; origem de uma Change Order.',
  recusado: 'Rejected: Change Request recusado na triagem, com motivo registrado.',
  juntado: 'Merged: Change Request incorporado a uma Change Order aberta sobre o mesmo item.',
};

export const ESTADOS_RNC: Record<NaoConformidade['estado'], { rotulo: string; tom: Tom }> = {
  aberta: { rotulo: 'Open', tom: 'caution' },
  'em-analise': { rotulo: 'Investigation', tom: 'signal' },
  'em-acao': { rotulo: 'Action', tom: 'signal' },
  fechada: { rotulo: 'Closed', tom: 'nominal' },
};

export const DEFINE_ESTADO_RNC: Record<NaoConformidade['estado'], string> = {
  aberta: 'Open: não conformidade registrada, sem análise de causa.',
  'em-analise': 'Investigation: análise de causa em andamento.',
  'em-acao': 'Action: contenção ou ação corretiva em execução.',
  fechada: 'Closed: tratamento concluído e verificado.',
};

export const ESTADOS_CAPA: Record<Capa['estado'], { rotulo: string; tom: Tom }> = {
  'em-acao': { rotulo: 'In Progress', tom: 'signal' },
  verificar: { rotulo: 'Effectiveness Check', tom: 'caution' },
  eficaz: { rotulo: 'Effective', tom: 'nominal' },
};

export const DEFINE_ESTADO_CAPA: Record<Capa['estado'], string> = {
  'em-acao': 'In Progress: ação corretiva em execução.',
  verificar: 'Effectiveness Check: ação concluída; verificação de eficácia pendente.',
  eficaz: 'Effective: eficácia verificada; CAPA encerrada.',
};
