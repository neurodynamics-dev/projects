import type {
  AutorizacaoImagem,
  Aviso,
  Capa,
  CopiaControlada,
  Emissao,
  Espaco,
  Estado,
  Finalidade,
  Item,
  ItemDetalhe,
  Natureza,
  NaoConformidade,
  OrdemMudanca,
  PastaMidia,
  PedidoMudanca,
  Pessoa,
  Projeto,
  RespostaImpacto,
  Revisao,
  SituacaoTermo,
  TipoPasta,
} from '../dominio/tipos';

/* O contrato entre a casca NRO e o motor. Hoje há duas implementações:
   a simulada (dados da história, no navegador) e o adaptador do
   Cascadia (API v1). As telas só conhecem este contrato. */

export interface FiltroAcervo {
  natureza?: Natureza;
  busca?: string;
  espacos?: string[];
  estados?: Estado[];
  donos?: string[];
  classes?: string[];
}

export interface ResultadoAcervo {
  itens: Item[];
  /** quantos itens de cada natureza passam pelos outros filtros */
  porNatureza: Record<Natureza | 'tudo', number>;
  /** os valores que existem, para a barra de filtros */
  opcoes: { espacos: string[]; estados: Estado[]; donos: string[]; classes: string[] };
}

export interface Mesa {
  pessoa: Pessoa;
  agora: string;
  suaVez: Array<
    | { tipo: 'aviso'; aviso: Aviso; titulo: string }
    | { tipo: 'triagem'; pedido: PedidoMudanca }
    | { tipo: 'aprovacao'; ordem: OrdemMudanca; funcao: string }
    | { tipo: 'liberacao'; ordem: OrdemMudanca }
    | { tipo: 'checkout'; item: Item; ordem: string; proposta: Revisao }
    | { tipo: 'submissao'; ordem: OrdemMudanca }
    | { tipo: 'revisao-periodica'; item: Item }
    | { tipo: 'recolher'; copias: CopiaControlada[]; item: Item }
  >;
  acompanhando: Array<
    | { tipo: 'ordem'; ordem: OrdemMudanca; resumo: string }
    | { tipo: 'pedido'; pedido: PedidoMudanca }
    | { tipo: 'capa'; capa: Capa }
  >;
  mudou: Array<{ item: Item; texto: string; em: string }>;
  recentes: Item[];
}

export interface NovoPedido {
  titulo: string;
  item: string;
  itensJunto: string[];
  problema: string;
  origem: string;
  evidencia?: string;
  respostas: RespostaImpacto[];
}

export interface PedidoEmissao {
  item: string;
  revisao: string;
  finalidade: Finalidade;
  destino?: string;
  folhaDeControle: boolean;
}

/** O que a validação (auth.neurodynamics.dev) responde sobre um código verificador. */
export interface Validacao {
  verificador: string;
  /** o código de controle informado confere; null quando não foi informado */
  controle: boolean | null;
  /** a situação hoje, em uma frase: "Released", "Superseded pela Rev. F em 03/12/2026" */
  situacao: string;
  /** a cópia ou o termo vale hoje */
  vale: boolean;
  copia?: { emissao: Emissao; recolhimento?: string };
  termo?: {
    codigo: string;
    /** ausente na via em branco ainda sem registro de assinatura */
    pessoa?: string;
    emitidaEm: string;
    emitidaPor: string;
    assinadaEm?: string;
    validaAte?: string;
    revogadaEm?: string;
    situacao: SituacaoTermo;
  };
}

export interface NovaPasta {
  tipo: TipoPasta;
  nome: string;
  /** a data da captação */
  data: string;
  local: string;
  espaco: string;
  /** há pessoas identificáveis nas imagens */
  pessoas: boolean;
  /** a declaração de direitos de imagem, confirmada por quem abre a pasta */
  declaracao: boolean;
  /** as pessoas identificáveis, uma por nome */
  retratados: string[];
}

export interface ArquivoEnviado {
  original: string;
  tipo: 'foto' | 'video';
  bytes: number;
  miniatura?: string;
}

export interface PainelQualidade {
  metricas: Array<{ rotulo: string; valor: string; variacao: string; tom: 'bom' | 'ruim' | 'neutro' }>;
  ordensPorEtapa: Array<{ etapa: string; n: number }>;
  copiasARecolher: Array<CopiaControlada & { titulo: string }>;
  rncs: NaoConformidade[];
  capas: Capa[];
  revisoesPeriodicas: Array<{ item: Item; vence: string }>;
  ordens: OrdemMudanca[];
  pedidos: PedidoMudanca[];
}

export interface Sessao {
  pessoa: Pessoa;
  /** a demonstração deixa trocar de pessoa para ver as telas por outros olhos */
  podeTrocar: boolean;
}

export interface DocsApi {
  readonly nome: string;
  sessao(): Promise<Sessao>;
  trocarPessoa(id: string): Promise<Sessao>;
  pessoas(): Promise<Pessoa[]>;
  espacos(): Promise<Espaco[]>;
  agora(): string;

  mesa(): Promise<Mesa>;
  acervo(filtro: FiltroAcervo): Promise<ResultadoAcervo>;
  item(codigo: string): Promise<ItemDetalhe>;
  buscar(texto: string): Promise<Item[]>;

  pedidos(): Promise<PedidoMudanca[]>;
  criarPedido(p: NovoPedido): Promise<PedidoMudanca>;
  ordens(): Promise<OrdemMudanca[]>;
  ordem(codigo: string): Promise<OrdemMudanca>;
  aprovarOrdem(codigo: string, a: { comentario: string; senha: string }): Promise<OrdemMudanca>;
  devolverOrdem(codigo: string, motivo: string): Promise<OrdemMudanca>;
  liberarOrdem(codigo: string, senha: string): Promise<OrdemMudanca>;

  /** Check-out da cópia de trabalho do item no branch da CO: edição exclusiva. */
  checkout(item: string, ordem: string): Promise<void>;
  /** Check-in: grava uma iteração nova e libera a cópia de trabalho. */
  checkin(item: string, ordem: string, c: { nota: string; arquivo?: string }): Promise<void>;
  /** Undo check-out: descarta a edição. A Qualidade pode desfazer o de outra pessoa. */
  desfazerCheckout(item: string, ordem: string): Promise<void>;
  /** Submete a CO: Draft para In Review (ou In Approval, no workflow Editorial), com lock do branch. */
  submeterOrdem(codigo: string): Promise<OrdemMudanca>;
  /** Lock e unlock manuais do branch da CO, pela Qualidade. */
  lockOrdem(codigo: string, nota: string): Promise<OrdemMudanca>;
  unlockOrdem(codigo: string): Promise<OrdemMudanca>;

  /** Emite a cópia: registra a emissão e devolve o PDF já carimbado.
      Quem carimba é o servidor; o arquivo nunca desce sem carimbo. */
  emitir(p: PedidoEmissao): Promise<{ emissao: Emissao; pdf: Uint8Array }>;
  /** A prévia da emissão, para a tela: o mesmo carimbo, com os códigos
      em XXXX-XXXX-XXXX e XXXXXXXX. Não registra emissão. */
  previaEmissao(p: PedidoEmissao): Promise<Uint8Array>;
  /** O arquivo da revisão para o visualizador da tela (o original do
      cofre). Não é emissão: não sai como download. */
  visualizar(item: string, revisao?: string): Promise<Uint8Array>;
  validar(verificador: string, controle?: string): Promise<Validacao | null>;

  qualidade(): Promise<PainelQualidade>;
  recolherCopia(item: string, revisao: string, numero: number): Promise<void>;
  projeto(id: string): Promise<Projeto>;
  avisos(): Promise<Aviso[]>;
  tomarCiencia(avisoId: string): Promise<Aviso>;

  /** As pastas de mídia, com a situação dos direitos de imagem na data de hoje. */
  pastas(): Promise<PastaMidia[]>;
  pasta(id: string): Promise<PastaMidia>;
  criarPasta(p: NovaPasta): Promise<PastaMidia>;
  /** Renomeia no padrão da pasta e envia à pasta do OneDrive. */
  enviarArquivos(pasta: string, arquivos: ArquivoEnviado[]): Promise<PastaMidia>;
  etiquetar(pasta: string, arquivos: string[], m: { incluir?: string[]; remover?: string[] }): Promise<PastaMidia>;
  /** As pessoas identificáveis da pasta: a lista inteira, sem repetição. */
  definirRetratados(pasta: string, nomes: string[]): Promise<PastaMidia>;

  /** O cadastro de autorizações de uso de imagem: os termos NRO-MKT-006-N, um por pessoa. */
  autorizacoes(): Promise<AutorizacaoImagem[]>;
  /** Emite um termo por pessoa e as vias em branco: um registro por folha, num PDF só. */
  emitirTermos(t: { pessoas: string[]; vias: number }): Promise<{ termos: AutorizacaoImagem[]; pdf: Uint8Array }>;
  /** O PDF de um termo já emitido, com os mesmos códigos. */
  pdfDoTermo(codigo: string): Promise<Uint8Array>;
  /** A folha assinada, recebida e arquivada: a data da assinatura e, na via em branco, o nome. */
  registrarAssinatura(codigo: string, r: { data: string; pessoa?: string }): Promise<AutorizacaoImagem>;
  /** A revogação pedida pela pessoa retratada: uso bloqueado a partir do registro. */
  revogarAutorizacao(codigo: string, r: { data: string; nota: string }): Promise<AutorizacaoImagem>;

  /** só na demonstração: volta os dados ao começo da história */
  restaurar?(): Promise<void>;
}

/** Erro que a tela mostra como está: o que houve e a condição para seguir. */
export class ErroDocs extends Error {
  constructor(
    message: string,
    readonly tipo: 'nao-encontrado' | 'proibido' | 'invalido' | 'nao-implementado' | 'rede' = 'invalido',
  ) {
    super(message);
    this.name = 'ErroDocs';
  }
}
