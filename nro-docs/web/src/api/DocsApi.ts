import type {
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
  PedidoMudanca,
  Pessoa,
  Projeto,
  RespostaImpacto,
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

  /** Emite a cópia: registra a emissão e devolve o PDF já carimbado.
      Quem carimba é o servidor; o arquivo nunca desce sem carimbo. */
  emitir(p: PedidoEmissao): Promise<{ emissao: Emissao; pdf: Uint8Array }>;
  validar(verificador: string): Promise<{ emissao: Emissao; estadoHoje: string } | null>;

  qualidade(): Promise<PainelQualidade>;
  recolherCopia(item: string, revisao: string, numero: number): Promise<void>;
  projeto(id: string): Promise<Projeto>;
  avisos(): Promise<Aviso[]>;
  tomarCiencia(avisoId: string): Promise<Aviso>;

  /** só na demonstração: volta os dados ao começo da história */
  restaurar?(): Promise<void>;
}

/** Erro que a tela pode mostrar como está: diz o que houve e como resolver. */
export class ErroDocs extends Error {
  constructor(
    message: string,
    readonly tipo: 'nao-encontrado' | 'proibido' | 'invalido' | 'nao-implementado' | 'rede' = 'invalido',
  ) {
    super(message);
    this.name = 'ErroDocs';
  }
}
