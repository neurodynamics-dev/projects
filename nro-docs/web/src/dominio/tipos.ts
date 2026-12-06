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

/** A classe de acesso, como o SOMA (Arquivos) a define: quem lê. */
export type Classe = 'publico' | 'controlado' | 'confidencial';

/** Check-out: a cópia de trabalho de um item afetado, no branch de uma
    Change Order, retirada para edição exclusiva de uma pessoa. */
export interface Checkout {
  pessoa: string;
  em: string;
}

/** Lock do branch de uma Change Order: nenhum item afetado aceita
    check-out. Automático na submissão; manual pela Qualidade. */
export interface Lock {
  motivo: 'submissao' | 'qualidade';
  pessoa: string;
  em: string;
  nota?: string;
}

export interface Item {
  codigo: string;
  natureza: Natureza;
  titulo: string;
  espaco: string;
  /** o subtipo do SOMA: política, procedimento, formulário... */
  subtipo: string;
  classe: Classe;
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

/** Uma iteração da cópia de trabalho: cada check-in grava uma (D.1, D.2...). */
export interface Iteracao {
  n: number;
  pessoa: string;
  em: string;
  nota: string;
  arquivo?: string;
}

export interface Revisao {
  letra: string;
  estado: EstadoControlado;
  ordem?: string;
  data?: string;
  resumo: string;
  /** a revisão proposta numa ordem ainda não tem letra gasta */
  proposta?: boolean;
  /** a revisão proposta: o histórico de check-in da cópia de trabalho */
  iteracoes?: Iteracao[];
  /** a revisão proposta: quem está com a cópia de trabalho em check-out */
  checkout?: Checkout;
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

/** O que a página de um documento precisa saber de cada CO que o afeta. */
export type OrdemResumo = Pick<OrdemMudanca, 'codigo' | 'titulo' | 'estado' | 'rito' | 'dona' | 'lock' | 'abertaEm' | 'liberadaEm'>;

export interface ItemDetalhe {
  item: Item;
  revisoes: Revisao[];
  /** as Change Orders que têm o item entre os afetados: um branch cada */
  ordens: OrdemResumo[];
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
  /** o branch da CO em lock: na submissão, ou pela Qualidade */
  lock?: Lock;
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
  /** o código de controle: 8 caracteres calculados sobre o que foi emitido */
  controle: string;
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

/* ---------- mídia: pastas de mídia e autorizações de imagem ---------- */

/** O tipo da pasta: o que se fotografou ou filmou. */
export type TipoPasta = 'evento' | 'sessao' | 'gravacao' | 'outro';

/** Um arquivo de uma pasta de mídia, já com o nome do padrão. */
export interface ArquivoMidia {
  id: string;
  /** o nome com que chegou */
  original: string;
  /** o nome no OneDrive: nome da pasta, data e sequência */
  nome: string;
  tipo: 'foto' | 'video';
  bytes: number;
  tags: string[];
  enviadoPor: string;
  enviadoEm: string;
  /** a miniatura (data URL), para a grade; os da história usam a cor da família */
  miniatura?: string;
  familia?: MidiaInfo['familia'];
}

/** A situação de um termo de autorização de uso de imagem na data de hoje. */
export type SituacaoTermo = 'aguardando' | 'valida' | 'a-vencer' | 'vencida' | 'revogada';

/** Termo de autorização de uso de imagem: um registro NRO-MKT-006-N por
    pessoa, para divulgação em geral, sem vínculo com pasta, evento ou
    situação. Vale cinco anos a contar da assinatura. */
export interface AutorizacaoImagem {
  codigo: string;
  /** a pessoa retratada; ausente na via em branco até o registro da assinatura */
  pessoa?: string;
  /** emitido sem nome: o nome veio no registro da assinatura, a folha não o imprime */
  emBranco?: true;
  verificador: string;
  controle: string;
  emitidaEm: string;
  emitidaPor: string;
  /** a folha assinada, recebida e arquivada */
  assinatura?: { data: string; registradaPor: string; registradaEm: string };
  /** o pedido de revogação da pessoa retratada */
  revogacao?: { data: string; nota: string; registradaPor: string; registradaEm: string };
  /** calculada na leitura, pela data de hoje */
  situacao: SituacaoTermo;
  /** o último dia de validade: cinco anos depois da assinatura */
  validaAte?: string;
  /** as pastas em que a pessoa aparece, quando este é o termo que a cobre */
  pastas: string[];
}

/** O termo que cobre uma pessoa da pasta hoje. */
export type TermoDaPessoa = Pick<AutorizacaoImagem, 'codigo' | 'situacao' | 'validaAte' | 'verificador' | 'controle'>;

/** Uma pessoa identificável numa pasta e o termo dela, do cadastro de autorizações. */
export interface Retratado {
  nome: string;
  /** o termo válido de validade mais longa; sem ele, o mais recente; ausente se nunca houve */
  termo?: TermoDaPessoa;
}

/** Os direitos de imagem da pasta: a declaração da abertura e as pessoas identificáveis. */
export interface DireitosImagem {
  /** há pessoas identificáveis nas imagens? */
  pessoas: boolean;
  /** autorizado: termo válido de todas as pessoas listadas; calculada na leitura */
  situacao: 'sem-pessoas' | 'autorizado' | 'pendente';
  /** a declaração de quem abriu a pasta */
  declaracao: { pessoa: string; em: string; texto: string };
  /** as pessoas identificáveis nas imagens, uma por nome */
  retratados: Retratado[];
}

export interface PastaMidia {
  id: string;
  tipo: TipoPasta;
  nome: string;
  /** a data da captação: do evento, da sessão ou da gravação */
  data: string;
  local: string;
  espaco: string;
  criadaPor: string;
  criadaEm: string;
  /** o caminho da pasta no OneDrive */
  onedrive: string;
  direitos: DireitosImagem;
  arquivos: ArquivoMidia[];
}
