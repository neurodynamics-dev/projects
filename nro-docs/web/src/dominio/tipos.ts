/* Os objetos do Docs, como a interface os entende.
   Os nomes seguem o CONCEITO.md; o adaptador do Cascadia traduz os do
   motor (Document, ChangeOrder, Released...) para estes. */

export type Natureza = 'controlado' | 'registro' | 'nao-controlado' | 'midia' | 'externo';

export type EstadoControlado = 'rascunho' | 'em-revisao' | 'vigente' | 'substituido' | 'obsoleto';
export type EstadoRegistro = 'em-preenchimento' | 'em-verificacao' | 'aprovado' | 'anulado';
export type EstadoNaoControlado = 'ativo' | 'arquivado';
export type EstadoMidia = 'ativa' | 'arquivada';
export type EstadoExterno = 'em-uso' | 'substituida' | 'retirada';
export type Estado = EstadoControlado | EstadoRegistro | EstadoNaoControlado | EstadoMidia | EstadoExterno;

/** Tom do conjunto funcional: vale, em andamento, substituído, fora de uso, ainda não vale. */
export type Tom = 'nominal' | 'signal' | 'caution' | 'critical' | 'idle';

export type Rito = 'editorial' | 'padrao' | 'critico';

export interface Pessoa {
  id: string;
  nome: string;
  papel: string;
  /** papéis do Docs que valem para as regras: quem aprova o quê */
  funcoes: Array<'qualidade' | 'comite' | 'supervisao' | 'escrita' | 'revisao'>;
}

export interface Espaco {
  id: string;
  nome: string;
  tipo: 'institucional' | 'departamento' | 'projeto';
}

export interface Item {
  codigo: string;
  natureza: Natureza;
  titulo: string;
  espaco: string;
  classe: string;
  dono: string;
  estado: Estado;
  /** documento controlado: a letra vigente (ou a do rascunho); não controlado: v4; externo: a edição */
  revisao?: string;
  vigenteDesde?: string;
  atualizadoEm: string;
  /** a ordem de mudança aberta sobre o item, se houver */
  emOrdem?: string;
  /** a letra que a ordem propõe; nunca é a letra vigente */
  revisaoProposta?: string;
  resumo?: string;
  nota?: string;
  confidencial?: boolean;
  formato?: string;
  paginas?: number;
  tamanho?: string;
  sha256?: string;
  /** documentos controlados: quando a revisão periódica vence */
  revisaoPeriodica?: string;
  /** registros: série e prazo de guarda */
  modelo?: string;
  guarda?: string;
  /** externos: quem publica e se a cópia é licenciada */
  publicador?: string;
  licenciado?: boolean;
  /** mídia */
  midia?: MidiaInfo;
}

export type Consentimento = 'sem-pessoas' | 'valido' | 'vence' | 'sem-termo';

export interface MidiaInfo {
  tipo: 'foto' | 'video' | 'modelo';
  autor: string;
  local: string;
  capturadaEm: string;
  pessoas: number;
  consentimento: Consentimento;
  termoVence?: string;
  /** uma cor de família para o quadro de espera, até a foto de verdade chegar */
  familia: 'cortex' | 'ion' | 'neuron' | 'glia' | 'retina' | 'lumen' | 'ritmo' | 'iris';
  usos: string[];
}

export interface Revisao {
  letra: string;
  estado: EstadoControlado;
  ordem?: string;
  data?: string;
  resumo: string;
  /** a revisão proposta numa ordem ainda não tem letra gasta */
  proposta?: boolean;
}

export interface Ligacao {
  codigo: string;
  tipo: string;
  sentido: string;
}

export interface Ciencia {
  pessoa: string;
  em?: string;
}

export interface Evento {
  em: string;
  pessoa: string;
  texto: string;
  ref?: string;
}

export interface LinhaConteudo {
  id?: string;
  texto: string;
  /** a letra em que a linha entrou no documento */
  desde?: string;
  /** o texto novo e a revisão que o traz */
  novo?: { letra: string; texto: string };
}

export interface Conteudo {
  /** a folha de exemplo que a prévia mostra: seções e requisitos */
  secoes: Array<{ titulo: string; linhas: LinhaConteudo[] }>;
}

export interface ItemDetalhe {
  item: Item;
  revisoes: Revisao[];
  ligacoes: Array<Ligacao & { titulo: string; estado: Estado; natureza: Natureza }>;
  ciencia: { revisao: string; exige: 'ciencia' | 'treinamento'; lista: Ciencia[] } | null;
  eventos: Evento[];
  conteudo: Conteudo | null;
  copias: CopiaControlada[];
}

export type RespostaImpacto = 'sim' | 'nao' | 'nao-sei';

export interface PedidoMudanca {
  codigo: string;
  titulo: string;
  item: string;
  itensJunto: string[];
  problema: string;
  origem: string;
  evidencia?: string;
  respostas: RespostaImpacto[];
  rito: Rito;
  estado: 'em-triagem' | 'aceito' | 'recusado' | 'juntado';
  abertoPor: string;
  abertoEm: string;
  ordem?: string;
}

export type EtapaOrdem = 'preparar' | 'revisar' | 'aprovar' | 'liberar';
export type EstadoOrdem = 'em-preparacao' | 'em-revisao' | 'em-aprovacao' | 'liberada' | 'cancelada';

export interface Aprovacao {
  funcao: 'dona' | 'revisor' | 'qualidade' | 'comite';
  pessoa: string;
  tipo: 'parecer' | 'aprovacao';
  estado: 'pendente' | 'aprovou' | 'favoravel' | 'devolveu';
  em?: string;
  comentario?: string;
  /** o significado da assinatura, como pede a prática de assinatura eletrônica */
  significado?: string;
}

export interface ItemAfetado {
  codigo: string;
  de: string;
  para: string;
  resumo: string;
}

export interface OrdemMudanca {
  codigo: string;
  titulo: string;
  rito: Rito;
  estado: EstadoOrdem;
  dona: string;
  abertaEm: string;
  origem: string[];
  itens: ItemAfetado[];
  impacto: Array<{ pergunta: string; resposta: string }>;
  aprovacoes: Aprovacao[];
  conflito?: { ordem: string; item: string; texto: string };
  devolucao?: { em: string; pessoa: string; motivo: string };
  liberadaEm?: string;
  depois: string[];
  eventos: Evento[];
}

export interface CopiaControlada {
  item: string;
  revisao: string;
  numero: number;
  local: string;
  emitidaEm: string;
  emitidaPor: string;
  recolherDesde?: string;
  recolhidaEm?: string;
}

export type Finalidade = 'consulta' | 'controlada' | 'externa';

export interface Emissao {
  verificador: string;
  item: string;
  titulo: string;
  revisao: string;
  estadoRevisao: EstadoControlado;
  finalidade: Finalidade;
  destino?: string;
  numeroCopia?: number;
  pessoa: string;
  em: string;
  folhaDeControle: boolean;
  sha256: string;
}

export interface NaoConformidade {
  codigo: string;
  titulo: string;
  estado: 'aberta' | 'em-analise' | 'em-acao' | 'fechada';
  abertaEm: string;
  responsavel: string;
}

export interface Capa {
  codigo: string;
  titulo: string;
  estado: 'em-acao' | 'verificar' | 'eficaz';
  origem: string;
  prazo: string;
  responsavel: string;
}

export interface Aviso {
  id: string;
  ordem: string;
  item: string;
  revisao: string;
  anterior: string;
  publicadoEm: string;
  exige: 'ciencia' | 'treinamento';
  mudancas: Array<{ secao: string; texto: string }>;
  origem?: string;
  /** quem precisa tomar ciência, e quando tomou */
  ciencia: Ciencia[];
}

export interface FaseProjeto {
  id: string;
  nome: string;
  estado: 'feita' | 'atual' | 'futura';
  entregas: Array<{ codigo?: string; titulo: string }>;
}

export interface Projeto {
  id: string;
  nome: string;
  espaco: string;
  descricao: string;
  fases: FaseProjeto[];
  linhasDeBase: Array<{ nome: string; data: string; itens: number; nota: string }>;
  equipe: Array<{ pessoa: string; papel: string }>;
}
