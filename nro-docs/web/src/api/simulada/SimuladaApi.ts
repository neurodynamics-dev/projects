import type {
  ArquivoEnviado,
  DocsApi,
  FiltroAcervo,
  Mesa,
  NovaPasta,
  NovoPedido,
  PainelQualidade,
  PedidoEmissao,
  ResultadoAcervo,
  Sessao,
  Validacao,
} from '../DocsApi';
import { ErroDocs } from '../DocsApi';
import type {
  AutorizacaoImagem,
  Aviso,
  Ciencia,
  Emissao,
  Estado,
  Evento,
  Item,
  ItemDetalhe,
  Ligacao,
  Natureza,
  OrdemMudanca,
  PastaMidia,
  PedidoMudanca,
  Pessoa,
  Retratado,
  Revisao,
} from '../../dominio/tipos';
import { calcularControle, gerarVerificador, normalizarVerificador, proximaLetra, proximoNumero } from '../../dominio/codigos';
import { data, dataHora, diasEntre } from '../../dominio/datas';
import { conteudoDoControle, montarCarimbo, substitutaDe, type Carimbo } from '../../dominio/carimbo';
import { SIGNIFICADOS, sugerirRito } from '../../dominio/rito';
import { FUNCAO, prontaParaLiberar, resumoDaOrdem } from '../../dominio/ordem';
import { ESTADOS, ESTADOS_ORDEM, ORDEM_NATUREZAS } from '../../dominio/estados';
import { propostaNaOrdem, semCheckin, semCheckout, semSubmissao } from '../../dominio/edicao';
import {
  ANTECEDENCIA_MAXIMA,
  AVISO_VENCIMENTO,
  caminhoOneDrive,
  conteudoDoTermo,
  DECLARACAO_COM_PESSOAS,
  DECLARACAO_SEM_PESSOAS,
  MAXIMO_FOLHAS,
  nomeDoArquivo,
  grafiaDoCadastro,
  nomeSeguro,
  ORDEM_TIPOS,
  pessoasDaLista,
  situacaoDireitos,
  situacaoDoTermo,
  SITUACAO_TERMO,
  TERMO_IMAGEM,
  termoDaPessoa,
  ultimaSequencia,
} from '../../dominio/midia';
import * as D from './dados';

/* A API simulada: a história inteira num objeto, guardado no
   navegador para que o que se aprova ou libera continue lá depois de
   recarregar. As regras (quem aprova, o que o release faz, o que o
   carimbo diz, quem faz check-out) são as mesmas que o módulo
   cascadia-nro aplica no servidor. */

const CHAVE = 'nro-docs.simulada.v3';

interface Mundo {
  versao: 3;
  inicioReal: number;
  pessoaAtual: string;
  itens: Item[];
  revisoes: Record<string, Revisao[]>;
  ligacoes: Record<string, Ligacao[]>;
  ciencias: typeof D.CIENCIAS;
  eventosItem: Record<string, Evento[]>;
  copias: typeof D.COPIAS;
  emissoes: Emissao[];
  ordens: OrdemMudanca[];
  pedidos: PedidoMudanca[];
  rncs: typeof D.RNCS;
  capas: typeof D.CAPAS;
  avisos: Aviso[];
  projetos: typeof D.PROJETOS;
  vistos: Record<string, string[]>;
  pastas: D.PastaGuardada[];
  autorizacoes: D.TermoGuardado[];
}

function mundoInicial(): Mundo {
  const itens = structuredClone(D.ITENS);
  const revisoes: Record<string, Revisao[]> = structuredClone(D.REVISOES);
  for (const it of itens) {
    if (it.natureza === 'controlado' && !revisoes[it.codigo]) revisoes[it.codigo] = trilhaSimples(it);
  }
  return {
    versao: 3,
    inicioReal: Date.now(),
    pessoaAtual: 'carla',
    itens,
    revisoes,
    ligacoes: structuredClone(D.LIGACOES),
    ciencias: structuredClone(D.CIENCIAS),
    eventosItem: structuredClone(D.EVENTOS_ITEM),
    copias: structuredClone(D.COPIAS),
    emissoes: structuredClone(D.EMISSOES),
    ordens: structuredClone(D.ORDENS),
    pedidos: structuredClone(D.PEDIDOS),
    rncs: structuredClone(D.RNCS),
    capas: structuredClone(D.CAPAS),
    avisos: structuredClone(D.AVISOS),
    projetos: structuredClone(D.PROJETOS),
    vistos: structuredClone(D.VISTOS),
    pastas: structuredClone(D.PASTAS),
    autorizacoes: structuredClone(D.AUTORIZACOES),
  };
}

/** Uma trilha de revisões plausível para os documentos que a história não conta. */
function trilhaSimples(it: Item): Revisao[] {
  if (!it.revisao) return [];
  const letras: string[] = [];
  for (let l = 'A'; ; l = proximaLetra(l)) {
    letras.push(l);
    if (l === it.revisao || letras.length > 30) break;
  }
  const semente = [...it.codigo].reduce((a, c) => a + c.charCodeAt(0), 0);
  const fim = it.vigenteDesde ?? it.atualizadoEm.slice(0, 10);
  return letras
    .map((letra, i): Revisao => {
      const ultima = i === letras.length - 1;
      const estado = ultima ? (it.estado === 'obsoleto' ? 'obsoleto' : 'vigente') : 'substituido';
      return {
        letra,
        estado,
        ordem: `CO-${String(((semente + i * 7) % 30) + 1).padStart(4, '0')}`,
        data: somarDias(fim, -(letras.length - 1 - i) * 118),
        resumo: i === 0 ? 'Emissão inicial.' : 'Revisão do conteúdo.',
      };
    })
    .reverse();
}

function somarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(a!, m! - 1, d! + dias)).toISOString().slice(0, 10);
}

function semAcento(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const espera = (ms = 140 + Math.random() * 160) => new Promise(r => setTimeout(r, ms));
const aberta = (o: OrdemMudanca) => o.estado !== 'liberada' && o.estado !== 'cancelada';
/* A numeração das pastas de mídia é da organização inteira: a
   PAS-2026-0020 e a 0021 são de espaços fora da demonstração. */
const PAS_DE_OUTROS_ESPACOS = ['PAS-2026-0020', 'PAS-2026-0021'];
const numeroDoTermo = (codigo: string) => Number(codigo.split('-').pop());

/** A demonstração responde como uma API HTTP: cada resposta é uma cópia,
    nunca o objeto vivo do mundo simulado. Sem isso, o cache de consultas
    recebe a mesma referência já alterada e a tela não se atualiza. */
export function comoHttp<T extends object>(api: T): T {
  return new Proxy(api, {
    get(alvo, chave) {
      const v: unknown = Reflect.get(alvo, chave);
      if (typeof v !== 'function') return v;
      return (...args: unknown[]) => {
        const r: unknown = (v as (...a: unknown[]) => unknown).apply(alvo, args);
        return r instanceof Promise ? r.then(x => structuredClone(x)) : r;
      };
    },
  });
}

export class SimuladaApi implements DocsApi {
  readonly nome = 'Demonstração';
  private mundo: Mundo;

  constructor(
    private readonly armazenamento: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null,
    private readonly latencia = true,
  ) {
    this.mundo = this.carregar();
  }

  private carregar(): Mundo {
    try {
      for (const v of ['v1', 'v2']) this.armazenamento?.removeItem(`nro-docs.simulada.${v}`);
      const salvo = this.armazenamento?.getItem(CHAVE);
      if (salvo) {
        const m = JSON.parse(salvo) as Mundo;
        if (m.versao === 3) return m;
      }
    } catch {
      /* dados corrompidos: a história recomeça */
    }
    return mundoInicial();
  }

  private salvar() {
    try {
      this.armazenamento?.setItem(CHAVE, JSON.stringify(this.mundo));
    } catch {
      /* sem espaço: segue só na memória */
    }
  }

  private async pausa() {
    if (this.latencia) await espera();
  }

  agora(): string {
    const [dataA, horaA] = D.ANCORA.split('T');
    const [a, m, d] = dataA!.split('-').map(Number);
    const [h, min] = horaA!.split(':').map(Number);
    const base = Date.UTC(a!, m! - 1, d!, h!, min!);
    return new Date(base + Math.max(0, Date.now() - this.mundo.inicioReal)).toISOString().slice(0, 16);
  }

  private hoje() {
    return this.agora().slice(0, 10);
  }

  private eu(): Pessoa {
    return this.pessoa(this.mundo.pessoaAtual);
  }

  private pessoa(id: string): Pessoa {
    const p = D.PESSOAS.find(x => x.id === id);
    if (!p) throw new ErroDocs(`Pessoa desconhecida: ${id}.`, 'nao-encontrado');
    return p;
  }

  private nomeDe = (id: string) => D.PESSOAS.find(x => x.id === id)?.nome ?? id;

  private achar(codigo: string): Item {
    const it = this.mundo.itens.find(i => i.codigo === codigo.toUpperCase());
    if (!it) throw new ErroDocs(`${codigo}: código não encontrado no acervo.`, 'nao-encontrado');
    return it;
  }

  private ordemDe(codigo: string): OrdemMudanca {
    const o = this.mundo.ordens.find(x => x.codigo === codigo.toUpperCase());
    if (!o) throw new ErroDocs(`${codigo}: Change Order não encontrada.`, 'nao-encontrado');
    return o;
  }

  private registrar(codigoItem: string, evento: Evento) {
    (this.mundo.eventosItem[codigoItem] ??= []).unshift(evento);
  }

  // ---------- sessão ----------

  async sessao(): Promise<Sessao> {
    return { pessoa: this.eu(), podeTrocar: true };
  }

  async trocarPessoa(id: string): Promise<Sessao> {
    if (!D.PERSONAS.some(p => p.id === id)) throw new ErroDocs('Demonstração: personas disponíveis Carla Mendes, Ana Ribeiro e Elisa Rocha.', 'proibido');
    this.mundo.pessoaAtual = id;
    this.salvar();
    return this.sessao();
  }

  async pessoas() {
    return D.PESSOAS;
  }

  async espacos() {
    return D.ESPACOS;
  }

  async restaurar() {
    this.mundo = mundoInicial();
    this.armazenamento?.removeItem(CHAVE);
  }

  // ---------- acervo ----------

  async acervo(f: FiltroAcervo): Promise<ResultadoAcervo> {
    await this.pausa();
    const busca = semAcento(f.busca?.trim() ?? '');
    const passaOutros = (i: Item) =>
      (!busca || semAcento(`${i.codigo} ${i.titulo} ${i.subtipo} ${i.resumo ?? ''}`).includes(busca)) &&
      (!f.espacos?.length || f.espacos.includes(i.espaco)) &&
      (!f.estados?.length || f.estados.includes(i.estado)) &&
      (!f.donos?.length || f.donos.includes(i.dono)) &&
      (!f.classes?.length || f.classes.includes(i.subtipo));
    const base = this.mundo.itens.filter(passaOutros);
    const porNatureza = { tudo: base.length } as ResultadoAcervo['porNatureza'];
    for (const n of ORDEM_NATUREZAS) porNatureza[n] = base.filter(i => i.natureza === n).length;
    const itens = base.filter(i => !f.natureza || i.natureza === f.natureza).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
    const daNatureza = this.mundo.itens.filter(i => !f.natureza || i.natureza === f.natureza);
    const unicos = <T,>(xs: T[]) => [...new Set(xs)];
    return {
      itens,
      porNatureza,
      opcoes: {
        espacos: unicos(daNatureza.map(i => i.espaco)),
        estados: unicos(daNatureza.map(i => i.estado)).sort((a, b) => Object.keys(ESTADOS).indexOf(a) - Object.keys(ESTADOS).indexOf(b)) as Estado[],
        donos: unicos(daNatureza.map(i => i.dono)),
        classes: unicos(daNatureza.map(i => i.subtipo)).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      },
    };
  }

  async buscar(texto: string): Promise<Item[]> {
    await this.pausa();
    const q = semAcento(texto.trim());
    if (!q) return [];
    return this.mundo.itens
      .filter(i => semAcento(`${i.codigo} ${i.titulo}`).includes(q))
      .sort((a, b) => Number(b.estado === 'vigente') - Number(a.estado === 'vigente'))
      .slice(0, 8);
  }

  async item(codigo: string): Promise<ItemDetalhe> {
    await this.pausa();
    const item = this.achar(codigo);
    const vistos = (this.mundo.vistos[this.mundo.pessoaAtual] ??= []);
    this.mundo.vistos[this.mundo.pessoaAtual] = [item.codigo, ...vistos.filter(c => c !== item.codigo)].slice(0, 6);
    this.salvar();
    return this.detalhe(item);
  }

  private detalhe(item: Item): ItemDetalhe {
    const revisoes = this.mundo.revisoes[item.codigo] ?? [];
    const ordensDaTrilha = new Set(revisoes.map(r => r.ordem));
    const ordens = this.mundo.ordens
      .filter(o => o.itens.some(x => x.codigo === item.codigo) || ordensDaTrilha.has(o.codigo))
      .map(({ codigo, titulo, estado, rito, dona, lock, abertaEm, liberadaEm }) => ({
        codigo,
        titulo,
        estado,
        rito,
        dona,
        abertaEm,
        ...(lock ? { lock } : {}),
        ...(liberadaEm ? { liberadaEm } : {}),
      }));
    return {
      item,
      revisoes,
      ordens,
      ligacoes: this.ligacoesDe(item.codigo),
      ciencia: this.cienciaDe(item),
      eventos: this.eventosDe(item, revisoes),
      conteudo: D.conteudoDe(item.codigo),
      copias: this.mundo.copias.filter(c => c.item === item.codigo),
    };
  }

  private ligacoesDe(codigo: string): ItemDetalhe['ligacoes'] {
    const diretas = this.mundo.ligacoes[codigo] ?? [];
    const inversas: Ligacao[] = [];
    for (const [de, lista] of Object.entries(this.mundo.ligacoes)) {
      for (const l of lista) {
        if (l.codigo !== codigo || diretas.some(x => x.codigo === de)) continue;
        if (l.sentido === 'vem-de') inversas.push({ codigo: de, tipo: 'Deriva deste', sentido: 'gera' });
        else if (l.sentido === 'gera') inversas.push({ codigo: de, tipo: 'Origem', sentido: 'vem-de' });
        else inversas.push({ codigo: de, tipo: 'Referencia este', sentido: 'vem-de' });
      }
    }
    return [...diretas, ...inversas].flatMap(l => {
      const alvo = this.mundo.itens.find(i => i.codigo === l.codigo);
      return alvo ? [{ ...l, titulo: alvo.titulo, estado: alvo.estado, natureza: alvo.natureza }] : [];
    });
  }

  private cienciaDe(item: Item): ItemDetalhe['ciencia'] {
    const aviso = this.mundo.avisos.find(a => a.item === item.codigo && a.revisao === item.revisao);
    if (aviso) return { revisao: aviso.revisao, exige: aviso.exige, lista: aviso.ciencia };
    const c = this.mundo.ciencias[item.codigo];
    return c && c.revisao === item.revisao ? c : null;
  }

  private eventosDe(item: Item, revisoes: Revisao[]): Evento[] {
    const proprios = this.mundo.eventosItem[item.codigo];
    if (proprios?.length) return proprios;
    if (item.natureza === 'controlado') {
      return revisoes
        .filter(r => r.data)
        .map(r => ({ em: `${r.data}T17:00`, pessoa: 'ana', texto: `fez o release da Rev. ${r.letra} pela ${r.ordem}`, ref: r.ordem }));
    }
    const verbo: Record<Natureza, string> = {
      controlado: 'criou o documento',
      registro: item.estado === 'aprovado' ? 'aprovou o registro' : 'abriu o registro',
      'nao-controlado': `enviou a ${item.revisao ?? 'v1'}`,
      midia: 'enviou o arquivo',
      externo: 'cadastrou a edição em uso',
    };
    return [{ em: item.atualizadoEm, pessoa: item.dono, texto: verbo[item.natureza] }];
  }

  // ---------- mesa ----------

  async mesa(): Promise<Mesa> {
    await this.pausa();
    const eu = this.eu();
    const hoje = this.hoje();
    const qualidade = eu.funcoes.includes('qualidade');
    const suaVez: Mesa['suaVez'] = [];

    for (const a of this.mundo.avisos) {
      if (a.ciencia.some(c => c.pessoa === eu.id && !c.em)) suaVez.push({ tipo: 'aviso', aviso: a, titulo: this.achar(a.item).titulo });
    }
    for (const o of this.mundo.ordens) {
      const minha = o.aprovacoes.find(x => x.pessoa === eu.id && x.estado === 'pendente');
      const vez = (o.estado === 'em-aprovacao' && minha?.tipo === 'aprovacao') || (o.estado === 'em-revisao' && minha?.tipo === 'parecer');
      if (minha && vez) suaVez.push({ tipo: 'aprovacao', ordem: o, funcao: minha.funcao });
      if (qualidade && prontaParaLiberar(o)) suaVez.push({ tipo: 'liberacao', ordem: o });
      if (o.dona === eu.id && o.estado === 'em-preparacao' && !semSubmissao(o, this.propostasDa(o), eu, this.nomeDe)) suaVez.push({ tipo: 'submissao', ordem: o });
    }
    for (const [codigo, revs] of Object.entries(this.mundo.revisoes)) {
      for (const r of revs) {
        if (r.proposta && r.checkout?.pessoa === eu.id && r.ordem) suaVez.push({ tipo: 'checkout', item: this.achar(codigo), ordem: r.ordem, proposta: r });
      }
    }
    for (const p of this.mundo.pedidos) {
      if (p.estado !== 'em-triagem') continue;
      const dono = this.mundo.itens.find(i => i.codigo === p.item)?.dono;
      if (dono === eu.id || qualidade) suaVez.push({ tipo: 'triagem', pedido: p });
    }
    for (const it of this.mundo.itens) {
      if (it.revisaoPeriodica && it.estado === 'vigente' && (it.dono === eu.id || qualidade) && diasEntre(hoje, it.revisaoPeriodica) <= 30) {
        suaVez.push({ tipo: 'revisao-periodica', item: it });
      }
    }
    if (qualidade) {
      const porItem = new Map<string, typeof this.mundo.copias>();
      for (const c of this.mundo.copias) if (c.recolherDesde && !c.recolhidaEm) porItem.set(c.item, [...(porItem.get(c.item) ?? []), c]);
      for (const [cod, copias] of porItem) suaVez.push({ tipo: 'recolher', copias, item: this.achar(cod) });
    }

    const acompanhando: Mesa['acompanhando'] = [];
    for (const o of this.mundo.ordens) {
      const envolvida = o.dona === eu.id || o.aprovacoes.some(a => a.pessoa === eu.id);
      if (envolvida && aberta(o)) acompanhando.push({ tipo: 'ordem', ordem: o, resumo: resumoDaOrdem(o) });
    }
    for (const p of this.mundo.pedidos) if (p.abertoPor === eu.id && p.estado === 'em-triagem') acompanhando.push({ tipo: 'pedido', pedido: p });
    for (const c of this.mundo.capas) if (c.responsavel === eu.id && c.estado !== 'eficaz') acompanhando.push({ tipo: 'capa', capa: c });

    const mudou = this.mundo.itens
      .filter(i => i.natureza === 'controlado' && i.vigenteDesde && diasEntre(i.vigenteDesde, hoje) <= 7)
      .sort((a, b) => (b.vigenteDesde ?? '').localeCompare(a.vigenteDesde ?? ''))
      .map(i => {
        const rev = (this.mundo.revisoes[i.codigo] ?? []).find(r => r.estado === 'vigente');
        return { item: i, texto: `Rev. ${i.revisao} em Released${rev?.ordem ? ` pela ${rev.ordem}` : ''}`, em: i.vigenteDesde! };
      });

    const recentes = (this.mundo.vistos[eu.id] ?? []).flatMap(c => this.mundo.itens.filter(i => i.codigo === c)).slice(0, 4);
    return { pessoa: eu, agora: this.agora(), suaVez, acompanhando, mudou, recentes };
  }

  // ---------- mudanças ----------

  async pedidos() {
    await this.pausa();
    return [...this.mundo.pedidos].sort((a, b) => b.abertoEm.localeCompare(a.abertoEm));
  }

  async criarPedido(p: NovoPedido): Promise<PedidoMudanca> {
    await this.pausa();
    const item = this.achar(p.item);
    if (p.titulo.trim().length < 6) throw new ErroDocs('Título: mínimo de seis caracteres.');
    if (p.problema.trim().length < 12) throw new ErroDocs('Descrição do problema: mínimo de 12 caracteres.');
    if (p.respostas.length < 4) throw new ErroDocs('Análise de impacto: os quatro critérios são obrigatórios ("Indefinido" é aceito).');
    const novo: PedidoMudanca = {
      codigo: proximoNumero('CR', this.mundo.pedidos.map(x => x.codigo).concat('CR-0122')),
      titulo: p.titulo.trim(),
      item: item.codigo,
      itensJunto: p.itensJunto,
      problema: p.problema.trim(),
      origem: p.origem,
      ...(p.evidencia?.trim() ? { evidencia: p.evidencia.trim() } : {}),
      respostas: p.respostas,
      rito: sugerirRito(p.respostas).rito,
      estado: 'em-triagem',
      abertoPor: this.mundo.pessoaAtual,
      abertoEm: this.agora(),
    };
    this.mundo.pedidos.unshift(novo);
    this.registrar(item.codigo, { em: novo.abertoEm, pessoa: novo.abertoPor, texto: `abriu o ${novo.codigo}`, ref: novo.codigo });
    this.salvar();
    return novo;
  }

  async ordens() {
    await this.pausa();
    return [...this.mundo.ordens].sort((a, b) => b.codigo.localeCompare(a.codigo));
  }

  async ordem(codigo: string) {
    await this.pausa();
    return this.ordemDe(codigo);
  }

  private conferirSenha(senha: string) {
    if (senha.trim().length < 4) throw new ErroDocs('Senha do SOMA inválida. Demonstração: qualquer senha com quatro ou mais caracteres.', 'proibido');
  }

  /** As cópias de trabalho de cada item afetado, no branch da CO. */
  private propostasDa(o: OrdemMudanca) {
    return o.itens.map(x => ({ codigo: x.codigo, proposta: propostaNaOrdem(this.mundo.revisoes[x.codigo] ?? [], o.codigo) }));
  }

  async aprovarOrdem(codigo: string, a: { comentario: string; senha: string }) {
    await this.pausa();
    const o = this.ordemDe(codigo);
    const eu = this.eu();
    const minha = o.aprovacoes.find(x => x.pessoa === eu.id && x.estado === 'pendente');
    if (!minha) throw new ErroDocs(`Nenhuma aprovação pendente de ${eu.nome} na ${o.codigo}.`, 'proibido');
    if (o.estado === 'em-preparacao') throw new ErroDocs(`${o.codigo} em Draft: aprovação somente após a submissão.`, 'proibido');
    if (minha.tipo === 'aprovacao' && o.estado === 'em-revisao') throw new ErroDocs('Workflow: parecer do Reviewer antes das aprovações.', 'proibido');
    this.conferirSenha(a.senha);
    const em = this.agora();
    minha.estado = minha.tipo === 'parecer' ? 'favoravel' : 'aprovou';
    minha.em = em;
    minha.significado = SIGNIFICADOS[minha.funcao];
    if (a.comentario.trim()) minha.comentario = a.comentario.trim();
    if (o.estado === 'em-revisao' && o.aprovacoes.filter(x => x.tipo === 'parecer').every(x => x.estado === 'favoravel')) o.estado = 'em-aprovacao';
    const texto = minha.tipo === 'parecer' ? `emitiu parecer favorável (${FUNCAO[minha.funcao].rotulo})` : `aprovou (${FUNCAO[minha.funcao].rotulo})`;
    o.eventos.unshift({ em, pessoa: eu.id, texto });
    for (const it of o.itens) this.registrar(it.codigo, { em, pessoa: eu.id, texto: `${texto.replace(/ \(/, ` na ${o.codigo} (`)}`, ref: o.codigo });
    this.salvar();
    return o;
  }

  async devolverOrdem(codigo: string, motivo: string) {
    await this.pausa();
    const o = this.ordemDe(codigo);
    const eu = this.eu();
    const pode = o.aprovacoes.some(x => x.pessoa === eu.id && x.estado === 'pendente') || eu.funcoes.includes('qualidade');
    if (!pode) throw new ErroDocs('Devolução somente por aprovador com pendência na CO ou pela Qualidade.', 'proibido');
    if (o.estado === 'em-preparacao' || !aberta(o)) throw new ErroDocs(`${o.codigo} em ${ESTADOS_ORDEM[o.estado].rotulo}: devolução somente em In Review ou In Approval.`, 'proibido');
    if (motivo.trim().length < 10) throw new ErroDocs('Motivo da devolução: mínimo de 10 caracteres.');
    const em = this.agora();
    o.estado = 'em-preparacao';
    o.devolucao = { em, pessoa: eu.id, motivo: motivo.trim() };
    for (const x of o.aprovacoes) {
      x.estado = 'pendente';
      delete x.em;
      delete x.comentario;
      delete x.significado;
    }
    // a devolução reabre o branch: unlock do lock de submissão
    const tinhaLock = o.lock?.motivo === 'submissao';
    if (tinhaLock) delete o.lock;
    for (const p of this.propostasDa(o)) if (p.proposta) p.proposta.estado = 'rascunho';
    o.eventos.unshift({ em, pessoa: eu.id, texto: `devolveu para Draft${tinhaLock ? ' (unlock do branch)' : ''}: ${motivo.trim()}` });
    for (const it of o.itens) this.registrar(it.codigo, { em, pessoa: eu.id, texto: `devolveu a ${o.codigo} para Draft`, ref: o.codigo });
    this.salvar();
    return o;
  }

  async liberarOrdem(codigo: string, senha: string) {
    await this.pausa();
    const o = this.ordemDe(codigo);
    const eu = this.eu();
    if (!eu.funcoes.includes('qualidade')) throw new ErroDocs('Release somente pela Qualidade.', 'proibido');
    if (!prontaParaLiberar(o)) throw new ErroDocs('Aprovações pendentes: release bloqueado.', 'proibido');
    this.conferirSenha(senha);
    const em = this.agora();
    const hoje = this.hoje();

    for (const afetado of o.itens) {
      const item = this.achar(afetado.codigo);
      const revs = (this.mundo.revisoes[item.codigo] ??= []);
      for (const r of revs) if (r.estado === 'vigente') r.estado = 'substituido';
      const proposta = propostaNaOrdem(revs, o.codigo);
      if (proposta) {
        proposta.estado = 'vigente';
        proposta.data = hoje;
        proposta.letra = afetado.para;
        delete proposta.proposta;
        delete proposta.checkout;
      } else {
        revs.unshift({ letra: afetado.para, estado: 'vigente', ordem: o.codigo, data: hoje, resumo: afetado.resumo });
      }
      // a mais nova primeiro: as propostas abertas, depois as liberadas
      revs.sort((a, b) => Number(!!b.proposta) - Number(!!a.proposta) || (b.data ?? '9').localeCompare(a.data ?? '9'));
      const anterior = item.revisao;
      item.revisao = afetado.para;
      item.estado = 'vigente';
      item.vigenteDesde = hoje;
      item.atualizadoEm = em;
      delete item.emOrdem;
      delete item.revisaoProposta;

      for (const c of this.mundo.copias) {
        if (c.item === item.codigo && c.revisao === anterior && !c.recolhidaEm) c.recolherDesde = hoje;
      }

      // as outras CO abertas sobre o mesmo item passam a partir da revisão nova
      for (const outra of this.mundo.ordens) {
        if (outra === o || !aberta(outra)) continue;
        const mesmo = outra.itens.find(x => x.codigo === item.codigo);
        if (!mesmo) continue;
        mesmo.de = afetado.para;
        mesmo.para = proximaLetra(afetado.para);
        const dela = propostaNaOrdem(revs, outra.codigo);
        if (dela) dela.letra = mesmo.para;
        outra.conflito = {
          ordem: o.codigo,
          item: item.codigo,
          texto: `${o.codigo}: release da Rev. ${afetado.para} em ${data(hoje)}. Proposta desta CO a partir da Rev. ${afetado.para}; verificação do merge antes da submissão.`,
        };
        outra.eventos.unshift({ em, pessoa: eu.id, texto: `release da ${o.codigo}: ${item.codigo} passa a partir da Rev. ${afetado.para}` });
        item.emOrdem = outra.codigo;
        item.revisaoProposta = mesmo.para;
      }

      const antes = this.cienciaDe({ ...item, revisao: anterior });
      const projeto = this.mundo.projetos.find(p => p.espaco === item.espaco);
      const gente = new Set<string>([...(antes?.lista.map(c => c.pessoa) ?? []), ...(projeto?.equipe.map(e => e.pessoa) ?? []), item.dono]);
      if (o.rito !== 'editorial') {
        const aviso: Aviso = {
          id: proximoNumero('AV', this.mundo.avisos.map(a => a.id)),
          ordem: o.codigo,
          item: item.codigo,
          revisao: afetado.para,
          anterior: anterior ?? '',
          publicadoEm: em,
          exige: 'ciencia',
          ...(o.origem[0] ? { origem: o.origem[0] } : {}),
          mudancas: [{ secao: `Rev. ${afetado.para}`, texto: afetado.resumo }],
          ciencia: [...gente].map(p => (p === eu.id ? { pessoa: p, em } : { pessoa: p })),
        };
        this.mundo.avisos.unshift(aviso);
      }
      this.registrar(item.codigo, { em, pessoa: eu.id, texto: `fez o release da Rev. ${afetado.para} pela ${o.codigo}`, ref: o.codigo });
    }

    o.estado = 'liberada';
    o.liberadaEm = em;
    delete o.conflito;
    delete o.lock;
    o.eventos.unshift({ em, pessoa: eu.id, texto: 'fez o release: revisões novas em Released, anteriores em Superseded' });
    for (const p of this.mundo.pedidos) if (p.ordem === o.codigo) p.estado = 'aceito';
    this.salvar();
    return o;
  }

  // ---------- check-out, check-in e lock ----------

  private ramo(codigoItem: string, codigoOrdem: string) {
    const item = this.achar(codigoItem);
    const o = this.ordemDe(codigoOrdem);
    if (!o.itens.some(x => x.codigo === item.codigo)) throw new ErroDocs(`${item.codigo} não é item afetado da ${o.codigo}.`, 'invalido');
    const proposta = propostaNaOrdem(this.mundo.revisoes[item.codigo] ?? [], o.codigo);
    return { item, o, proposta };
  }

  async checkout(codigoItem: string, codigoOrdem: string) {
    await this.pausa();
    const { item, o, proposta } = this.ramo(codigoItem, codigoOrdem);
    const eu = this.eu();
    const motivo = semCheckout(proposta, o, eu, this.nomeDe);
    if (motivo) throw new ErroDocs(motivo, 'proibido');
    const em = this.agora();
    proposta!.checkout = { pessoa: eu.id, em };
    o.eventos.unshift({ em, pessoa: eu.id, texto: `fez check-out da ${item.codigo} (Rev. ${proposta!.letra} proposta)` });
    this.registrar(item.codigo, { em, pessoa: eu.id, texto: `fez check-out da Rev. ${proposta!.letra} proposta`, ref: o.codigo });
    this.salvar();
  }

  async checkin(codigoItem: string, codigoOrdem: string, c: { nota: string; arquivo?: string }) {
    await this.pausa();
    const { item, o, proposta } = this.ramo(codigoItem, codigoOrdem);
    const eu = this.eu();
    const motivo = semCheckin(proposta, eu);
    if (motivo) throw new ErroDocs(motivo, 'proibido');
    if (c.nota.trim().length < 6) throw new ErroDocs('Nota do check-in: mínimo de seis caracteres.');
    const em = this.agora();
    const iteracoes = (proposta!.iteracoes ??= []);
    const n = (iteracoes.at(-1)?.n ?? 0) + 1;
    iteracoes.push({ n, pessoa: eu.id, em, nota: c.nota.trim(), ...(c.arquivo ? { arquivo: c.arquivo } : {}) });
    delete proposta!.checkout;
    item.atualizadoEm = em;
    o.eventos.unshift({ em, pessoa: eu.id, texto: `fez check-in da ${item.codigo}: iteração ${proposta!.letra}.${n}` });
    this.registrar(item.codigo, { em, pessoa: eu.id, texto: `fez check-in da iteração ${proposta!.letra}.${n}`, ref: o.codigo });
    this.salvar();
  }

  async desfazerCheckout(codigoItem: string, codigoOrdem: string) {
    await this.pausa();
    const { item, o, proposta } = this.ramo(codigoItem, codigoOrdem);
    const eu = this.eu();
    const motivo = semCheckin(proposta, eu, true);
    if (motivo) throw new ErroDocs(motivo, 'proibido');
    const de = proposta!.checkout!.pessoa;
    const em = this.agora();
    delete proposta!.checkout;
    const texto = de === eu.id ? `desfez o check-out da ${item.codigo}` : `desfez o check-out de ${this.nomeDe(de)} na ${item.codigo} (force undo)`;
    o.eventos.unshift({ em, pessoa: eu.id, texto });
    this.registrar(item.codigo, { em, pessoa: eu.id, texto: texto.replace(` da ${item.codigo}`, '').replace(` na ${item.codigo}`, ''), ref: o.codigo });
    this.salvar();
  }

  async submeterOrdem(codigo: string) {
    await this.pausa();
    const o = this.ordemDe(codigo);
    const eu = this.eu();
    const motivo = semSubmissao(o, this.propostasDa(o), eu, this.nomeDe);
    if (motivo) throw new ErroDocs(motivo, 'proibido');
    const em = this.agora();
    const temParecer = o.aprovacoes.some(a => a.tipo === 'parecer');
    o.estado = temParecer ? 'em-revisao' : 'em-aprovacao';
    o.lock = { motivo: 'submissao', pessoa: eu.id, em };
    delete o.devolucao;
    for (const p of this.propostasDa(o)) if (p.proposta) p.proposta.estado = 'em-revisao';
    const estado = ESTADOS_ORDEM[o.estado].rotulo;
    o.eventos.unshift({ em, pessoa: eu.id, texto: `submeteu a CO: ${estado}; branch em lock` });
    for (const it of o.itens) this.registrar(it.codigo, { em, pessoa: eu.id, texto: `submeteu a ${o.codigo}: ${estado}, item em lock`, ref: o.codigo });
    this.salvar();
    return o;
  }

  async lockOrdem(codigo: string, nota: string) {
    await this.pausa();
    const o = this.ordemDe(codigo);
    const eu = this.eu();
    if (!eu.funcoes.includes('qualidade')) throw new ErroDocs('Lock manual somente pela Qualidade.', 'proibido');
    if (!aberta(o)) throw new ErroDocs(`${o.codigo} em ${ESTADOS_ORDEM[o.estado].rotulo}: lock não aplicável.`, 'invalido');
    if (o.lock) throw new ErroDocs(`Branch da ${o.codigo} já em lock.`, 'invalido');
    if (nota.trim().length < 6) throw new ErroDocs('Motivo do lock: mínimo de seis caracteres.');
    const aberto = this.propostasDa(o).find(p => p.proposta?.checkout);
    if (aberto) throw new ErroDocs(`${aberto.codigo} checked out (${this.nomeDe(aberto.proposta!.checkout!.pessoa)}): check-in ou undo check-out antes do lock.`, 'proibido');
    const em = this.agora();
    o.lock = { motivo: 'qualidade', pessoa: eu.id, em, nota: nota.trim() };
    o.eventos.unshift({ em, pessoa: eu.id, texto: `aplicou lock no branch: ${nota.trim()}` });
    for (const it of o.itens) this.registrar(it.codigo, { em, pessoa: eu.id, texto: `aplicou lock no branch da ${o.codigo}`, ref: o.codigo });
    this.salvar();
    return o;
  }

  async unlockOrdem(codigo: string) {
    await this.pausa();
    const o = this.ordemDe(codigo);
    const eu = this.eu();
    if (!eu.funcoes.includes('qualidade')) throw new ErroDocs('Unlock manual somente pela Qualidade.', 'proibido');
    if (!o.lock) throw new ErroDocs(`Branch da ${o.codigo} sem lock.`, 'invalido');
    if (o.lock.motivo === 'submissao') throw new ErroDocs(`Lock de submissão: unlock pela devolução da ${o.codigo} para Draft.`, 'proibido');
    const em = this.agora();
    delete o.lock;
    o.eventos.unshift({ em, pessoa: eu.id, texto: 'removeu o lock do branch (unlock)' });
    for (const it of o.itens) this.registrar(it.codigo, { em, pessoa: eu.id, texto: `removeu o lock do branch da ${o.codigo}`, ref: o.codigo });
    this.salvar();
    return o;
  }

  // ---------- exportação ----------

  /* O pedido de carimbo de uma emissão: o mesmo na prévia e na emissão. */
  private pedidoDeCarimbo(p: PedidoEmissao, verificador: string, em: string) {
    const item = this.achar(p.item);
    const eu = this.eu();
    const revs = this.mundo.revisoes[item.codigo] ?? [];
    const revisao = item.natureza === 'controlado' ? revs.find(r => r.letra === p.revisao && !r.proposta) ?? revs.find(r => r.letra === p.revisao) ?? null : null;
    if (item.natureza === 'controlado' && !revisao && revs.length) throw new ErroDocs(`Rev. ${p.revisao}: revisão inexistente neste documento.`, 'invalido');
    const numeroCopia = p.finalidade === 'controlada' ? Math.max(0, ...this.mundo.copias.filter(c => c.item === item.codigo).map(c => c.numero)) + 1 : undefined;
    const destino = p.destino?.trim() ?? '';
    return {
      item,
      revisao,
      eu,
      pedido: {
        item,
        revisao,
        substituta: this.substitutaDe(item.codigo, revisao),
        finalidade: p.finalidade,
        ...(destino ? { destino } : {}),
        ...(numeroCopia ? { numeroCopia } : {}),
        pessoa: eu,
        em,
        verificador,
      },
    };
  }

  /* O que o servidor faz: pega o arquivo no cofre e carimba antes de entregar. */
  private async arquivoCarimbado(item: Item, revisao: Revisao | null, carimbo: Carimbo, verificador: string, controle: string, folha: boolean): Promise<Uint8Array> {
    const [{ gerarPdfDoCofre }, { carimbarPdf }] = await Promise.all([import('./cofre'), import('../../exportacao/carimbarPdf')]);
    const letra = revisao?.letra ?? item.revisao ?? '';
    const base = await gerarPdfDoCofre(this.detalhe(item), letra, D.PESSOAS);
    return carimbarPdf(base, {
      carimbo,
      item,
      ...(item.natureza === 'controlado' && letra ? { revisao: letra } : {}),
      verificador,
      controle,
      folha: folha && revisao ? this.folhaDeControle(item, revisao) : null,
    });
  }

  async previaEmissao(p: PedidoEmissao): Promise<Uint8Array> {
    await this.pausa();
    const verificador = 'XXXX-XXXX-XXXX';
    const controle = 'XXXXXXXX';
    const { item, revisao, pedido } = this.pedidoDeCarimbo(p, verificador, this.agora());
    const carimbo = montarCarimbo({ ...pedido, controle });
    return this.arquivoCarimbado(item, revisao, carimbo, verificador, controle, p.folhaDeControle);
  }

  async visualizar(codigo: string, revisao?: string): Promise<Uint8Array> {
    await this.pausa();
    const item = this.achar(codigo);
    const { gerarPdfDoCofre } = await import('./cofre');
    const letra = item.natureza === 'controlado' ? revisao ?? item.revisao ?? '' : '';
    return gerarPdfDoCofre(this.detalhe(item), letra, D.PESSOAS);
  }

  async emitir(p: PedidoEmissao): Promise<{ emissao: Emissao; pdf: Uint8Array }> {
    await this.pausa();
    const verificador = gerarVerificador();
    const em = this.agora();
    const { item, revisao, eu, pedido } = this.pedidoDeCarimbo(p, verificador, em);
    const sha256 = item.sha256 ?? '';
    const controle = await calcularControle(conteudoDoControle({ ...pedido, sha256 }));
    const carimbo = montarCarimbo({ ...pedido, controle });
    if (carimbo.bloqueio) throw new ErroDocs(carimbo.bloqueio, 'proibido');
    if (carimbo.falta) throw new ErroDocs(carimbo.falta, 'invalido');
    const destino = pedido.destino ?? '';
    const numeroCopia = pedido.numeroCopia;

    const emissao: Emissao = {
      verificador,
      controle,
      item: item.codigo,
      titulo: item.titulo,
      revisao: revisao?.letra ?? item.revisao ?? '',
      estadoRevisao: revisao?.estado ?? (item.natureza === 'controlado' ? 'rascunho' : 'vigente'),
      finalidade: p.finalidade,
      ...(destino ? { destino } : {}),
      ...(numeroCopia ? { numeroCopia } : {}),
      pessoa: eu.id,
      em,
      folhaDeControle: p.folhaDeControle,
      sha256,
    };
    this.mundo.emissoes.unshift(emissao);
    if (numeroCopia && revisao) {
      this.mundo.copias.push({ item: item.codigo, revisao: revisao.letra, numero: numeroCopia, local: destino, emitidaEm: em, emitidaPor: eu.id });
    }
    const qual = { consulta: 'cópia de consulta', controlada: `a cópia controlada nº ${numeroCopia}`, externa: `cópia para envio externo (${destino})` }[p.finalidade];
    this.registrar(item.codigo, { em, pessoa: eu.id, texto: `emitiu ${qual}${revisao ? ` da Rev. ${revisao.letra}` : ''}` });
    this.salvar();

    const pdf = await this.arquivoCarimbado(item, revisao, carimbo, verificador, controle, p.folhaDeControle);
    return { emissao, pdf };
  }

  private folhaDeControle(item: Item, revisao: Revisao) {
    const revs = (this.mundo.revisoes[item.codigo] ?? []).filter(r => !r.proposta || r === revisao);
    const om = this.mundo.ordens.find(o => o.codigo === revisao.ordem);
    const aprovacoes = om
      ? om.aprovacoes
          .filter(a => a.em)
          .map(a => ({ nome: this.nomeDe(a.pessoa), funcao: FUNCAO[a.funcao].rotulo, em: dataHora(a.em), significado: a.significado ?? SIGNIFICADOS[a.funcao] }))
      : revisao.data
        ? [
            { nome: this.nomeDe(item.dono), funcao: FUNCAO.dona.rotulo, em: `${data(revisao.data)}, 10:00`, significado: SIGNIFICADOS.dona },
            { nome: this.nomeDe('ana'), funcao: FUNCAO.qualidade.rotulo, em: `${data(revisao.data)}, 17:00`, significado: SIGNIFICADOS.qualidade },
          ]
        : [];
    return {
      codigo: item.codigo,
      titulo: item.titulo,
      revisao: revisao.letra,
      estado: revisao.proposta ? 'Proposta' : ESTADOS[revisao.estado].rotulo,
      ...(revisao.ordem ? { ordem: revisao.ordem } : {}),
      ...(revisao.data ? { data: data(revisao.data) } : {}),
      revisoes: revs.map(r => ({
        letra: r.letra,
        estado: r.proposta ? `Proposta (${ESTADOS[r.estado].rotulo})` : ESTADOS[r.estado].rotulo,
        ...(r.data ? { data: data(r.data) } : {}),
        ...(r.ordem ? { ordem: r.ordem } : {}),
        resumo: r.resumo,
      })),
      aprovacoes,
    };
  }

  substitutaDe(codigo: string, revisao: Revisao | null): Revisao | null {
    return substitutaDe(this.mundo.revisoes[codigo] ?? [], revisao);
  }

  async validar(verificador: string, controle?: string): Promise<Validacao | null> {
    await this.pausa();
    const v = normalizarVerificador(verificador);
    if (!v) return null;
    const ctl = controle?.trim().toUpperCase().replace(/[^0-9A-F]/g, '') || null;

    const emissao = this.mundo.emissoes.find(e => e.verificador === v);
    if (emissao) {
      const item = this.achar(emissao.item);
      const rev = (this.mundo.revisoes[item.codigo] ?? []).find(r => r.letra === emissao.revisao && !r.proposta) ?? null;
      let situacao: string;
      let vale: boolean;
      if (item.natureza === 'controlado' && rev) {
        if (rev.estado === 'substituido') {
          const nova = this.substitutaDe(item.codigo, rev);
          situacao = nova ? `Superseded pela Rev. ${nova.letra} em ${data(nova.data)}` : 'Superseded';
        } else situacao = ESTADOS[rev.estado].rotulo;
        vale = rev.estado === 'vigente';
      } else if (item.natureza === 'controlado') {
        situacao = emissao.estadoRevisao === 'em-revisao' ? 'Proposta, sem release' : ESTADOS[emissao.estadoRevisao].rotulo;
        vale = false;
      } else {
        situacao = ESTADOS[item.estado].rotulo;
        vale = ['aprovado', 'ativo', 'ativa', 'em-uso'].includes(item.estado);
      }
      const copia = emissao.numeroCopia ? this.mundo.copias.find(c => c.item === emissao.item && c.numero === emissao.numeroCopia) : undefined;
      const recolhimento = copia?.recolhidaEm
        ? `Recolhida em ${dataHora(copia.recolhidaEm)}`
        : copia?.recolherDesde
          ? `Recolhimento pendente desde ${data(copia.recolherDesde)}`
          : undefined;
      return {
        verificador: v,
        controle: ctl ? ctl === emissao.controle : null,
        situacao,
        vale,
        copia: { emissao, ...(recolhimento ? { recolhimento } : {}) },
      };
    }

    const termo = this.mundo.autorizacoes.find(a => a.verificador === v);
    if (termo) {
      const t = this.termoHoje(termo);
      const s = SITUACAO_TERMO[t.situacao];
      const situacao =
        t.situacao === 'revogada'
          ? `${s.rotulo} em ${data(t.revogacao?.data)}`
          : t.situacao === 'aguardando'
            ? s.rotulo
            : `${s.rotulo} ${t.situacao === 'valida' ? 'até' : 'em'} ${data(t.validaAte)}`;
      return {
        verificador: v,
        controle: ctl ? ctl === t.controle : null,
        situacao,
        vale: s.uso,
        termo: {
          codigo: t.codigo,
          ...(t.pessoa ? { pessoa: t.pessoa } : {}),
          emitidaEm: t.emitidaEm,
          emitidaPor: t.emitidaPor,
          ...(t.assinatura ? { assinadaEm: t.assinatura.data } : {}),
          ...(t.validaAte ? { validaAte: t.validaAte } : {}),
          ...(t.revogacao ? { revogadaEm: t.revogacao.data } : {}),
          situacao: t.situacao,
        },
      };
    }
    return null;
  }

  // ---------- qualidade ----------

  async qualidade(): Promise<PainelQualidade> {
    await this.pausa();
    const hoje = this.hoje();
    const abertas = this.mundo.ordens.filter(aberta);
    const etapas = [
      { etapa: 'Draft', n: abertas.filter(o => o.estado === 'em-preparacao').length },
      { etapa: 'In Review', n: abertas.filter(o => o.estado === 'em-revisao').length },
      { etapa: 'In Approval', n: abertas.filter(o => o.estado === 'em-aprovacao' && !prontaParaLiberar(o)).length },
      { etapa: 'Release', n: abertas.filter(o => prontaParaLiberar(o)).length },
    ];
    const recolher = this.mundo.copias.filter(c => c.recolherDesde && !c.recolhidaEm).map(c => ({ ...c, titulo: this.achar(c.item).titulo }));
    const todasCiencias = this.mundo.avisos.filter(a => diasEntre(a.publicadoEm, hoje) <= 30).flatMap(a => a.ciencia);
    const emDia = todasCiencias.length ? Math.round((100 * todasCiencias.filter(c => c.em).length) / todasCiencias.length) : 100;
    const periodicas = this.mundo.itens
      .filter(i => i.revisaoPeriodica && i.estado === 'vigente' && diasEntre(hoje, i.revisaoPeriodica) <= 45)
      .sort((a, b) => a.revisaoPeriodica!.localeCompare(b.revisaoPeriodica!))
      .map(item => ({ item, vence: item.revisaoPeriodica! }));
    const vencidas = periodicas.filter(p => diasEntre(hoje, p.vence) < 0).length;
    return {
      metricas: [
        { rotulo: 'Change Orders abertas', valor: String(abertas.length), variacao: `${abertas.filter(o => o.rito === 'critico').length} no workflow Critical`, tom: 'neutro' },
        { rotulo: 'Lead time até o release', valor: '12 dias', variacao: '3 dias a menos no trimestre', tom: 'bom' },
        { rotulo: 'Ciência em dia', valor: `${emDia}%`, variacao: 'avisos dos últimos 30 dias', tom: emDia >= 90 ? 'bom' : 'neutro' },
        { rotulo: 'Cópias a recolher', valor: String(recolher.length), variacao: recolher.length ? 'desde o último release' : 'nenhuma pendente', tom: recolher.length ? 'ruim' : 'bom' },
        { rotulo: 'Revisões periódicas vencidas', valor: String(vencidas), variacao: `${periodicas.length - vencidas} a vencer em 45 dias`, tom: vencidas ? 'ruim' : 'neutro' },
      ],
      ordensPorEtapa: etapas,
      copiasARecolher: recolher,
      rncs: this.mundo.rncs,
      capas: this.mundo.capas,
      revisoesPeriodicas: periodicas,
      ordens: abertas,
      pedidos: this.mundo.pedidos.filter(p => p.estado === 'em-triagem'),
    };
  }

  async recolherCopia(item: string, revisao: string, numero: number) {
    await this.pausa();
    const c = this.mundo.copias.find(x => x.item === item && x.revisao === revisao && x.numero === numero);
    if (!c) throw new ErroDocs('Cópia controlada não encontrada.', 'nao-encontrado');
    if (!this.eu().funcoes.includes('qualidade')) throw new ErroDocs('Recolhimento registrado somente pela Qualidade.', 'proibido');
    c.recolhidaEm = this.agora();
    this.registrar(item, { em: c.recolhidaEm, pessoa: this.mundo.pessoaAtual, texto: `registrou o recolhimento da cópia controlada nº ${numero} da Rev. ${revisao} (${c.local})` });
    this.salvar();
  }

  async projeto(id: string) {
    await this.pausa();
    const p = this.mundo.projetos.find(x => x.id === id);
    if (!p) throw new ErroDocs(`Projeto ${id} sem arquivo de projeto no Docs.`, 'nao-encontrado');
    return p;
  }

  // ---------- avisos ----------

  async avisos(): Promise<Aviso[]> {
    await this.pausa();
    const eu = this.mundo.pessoaAtual;
    const pendente = (a: Aviso) => a.ciencia.some(c => c.pessoa === eu && !c.em);
    return this.mundo.avisos
      .filter(a => a.ciencia.some(c => c.pessoa === eu))
      .sort((a, b) => Number(pendente(b)) - Number(pendente(a)) || b.publicadoEm.localeCompare(a.publicadoEm));
  }

  async tomarCiencia(avisoId: string): Promise<Aviso> {
    await this.pausa();
    const a = this.mundo.avisos.find(x => x.id === avisoId);
    if (!a) throw new ErroDocs('Aviso de revisão não encontrado.', 'nao-encontrado');
    const minha: Ciencia | undefined = a.ciencia.find(c => c.pessoa === this.mundo.pessoaAtual);
    if (!minha) throw new ErroDocs(`Aviso sem ciência pendente de ${this.eu().nome}.`, 'proibido');
    if (!minha.em) {
      minha.em = this.agora();
      this.registrar(a.item, { em: minha.em, pessoa: minha.pessoa, texto: `tomou ciência da Rev. ${a.revisao}` });
      this.salvar();
    }
    return a;
  }

  // ---------- mídia: pastas e autorizações de imagem ----------

  /** O termo com a situação da data de hoje. */
  private termoHoje(t: D.TermoGuardado): AutorizacaoImagem {
    const { situacao, validaAte } = situacaoDoTermo(t, this.hoje());
    return { ...t, situacao, ...(validaAte ? { validaAte } : {}), pastas: [] };
  }

  /** O cadastro na data de hoje, com as pastas de cada pessoa no termo que a cobre. */
  private termosHoje(): AutorizacaoImagem[] {
    const termos = this.mundo.autorizacoes.map(t => this.termoHoje(t));
    for (const p of this.mundo.pastas) {
      if (!p.direitos.pessoas) continue;
      for (const nome of p.direitos.retratados) {
        const t = termoDaPessoa(nome, termos);
        if (t && !t.pastas.includes(p.id)) t.pastas.push(p.id);
      }
    }
    return termos;
  }

  /** A pasta com o termo de cada pessoa e a situação dos direitos na data de hoje. */
  private pastaHoje(p: D.PastaGuardada, termos = this.termosHoje()): PastaMidia {
    const retratados: Retratado[] = p.direitos.retratados.map(nome => {
      const t = termoDaPessoa(nome, termos);
      if (!t) return { nome };
      return { nome, termo: { codigo: t.codigo, situacao: t.situacao, verificador: t.verificador, controle: t.controle, ...(t.validaAte ? { validaAte: t.validaAte } : {}) } };
    });
    return { ...p, direitos: { ...p.direitos, retratados, situacao: situacaoDireitos({ pessoas: p.direitos.pessoas, retratados }) } };
  }

  private pastaDe(id: string): D.PastaGuardada {
    const p = this.mundo.pastas.find(x => x.id === id.toUpperCase());
    if (!p) throw new ErroDocs(`${id}: pasta de mídia não encontrada.`, 'nao-encontrado');
    return p;
  }

  private termoDe(codigo: string): D.TermoGuardado {
    const t = this.mundo.autorizacoes.find(x => x.codigo === codigo.trim().toUpperCase());
    if (!t) throw new ErroDocs(`${codigo}: termo de autorização não encontrado.`, 'nao-encontrado');
    return t;
  }

  /** Os nomes de uma lista de pessoas: sem repetição, com três caracteres ou mais e na grafia do cadastro. */
  private nomesValidos(nomes: string[]): string[] {
    const lista = pessoasDaLista(nomes);
    const curto = lista.find(n => n.length < 3);
    if (curto) throw new ErroDocs(`Nome "${curto}": mínimo de três caracteres.`);
    const cadastro = this.termosHoje();
    return lista.map(n => grafiaDoCadastro(n, cadastro));
  }

  async pastas(): Promise<PastaMidia[]> {
    await this.pausa();
    const termos = this.termosHoje();
    return [...this.mundo.pastas].sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id)).map(p => this.pastaHoje(p, termos));
  }

  async pasta(id: string): Promise<PastaMidia> {
    await this.pausa();
    return this.pastaHoje(this.pastaDe(id));
  }

  async criarPasta(n: NovaPasta): Promise<PastaMidia> {
    await this.pausa();
    const eu = this.eu();
    const nome = nomeSeguro(n.nome);
    if (!ORDEM_TIPOS.includes(n.tipo)) throw new ErroDocs('Tipo da pasta obrigatório.');
    if (nome.length < 4) throw new ErroDocs('Nome: mínimo de quatro caracteres.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(n.data)) throw new ErroDocs('Data obrigatória.');
    if (diasEntre(this.hoje(), n.data) > ANTECEDENCIA_MAXIMA) throw new ErroDocs(`Data: no máximo ${ANTECEDENCIA_MAXIMA} dias após a data atual.`);
    if (!n.local.trim()) throw new ErroDocs('Local obrigatório.');
    if (!n.declaracao) throw new ErroDocs('Declaração de direitos de imagem obrigatória para abrir a pasta.', 'proibido');
    const retratados = n.pessoas ? this.nomesValidos(n.retratados) : [];
    const onedrive = caminhoOneDrive(nome, n.data);
    if (this.mundo.pastas.some(p => p.onedrive === onedrive)) throw new ErroDocs(`Pasta já existente no OneDrive: ${onedrive}.`, 'invalido');
    const ano = n.data.slice(0, 4);
    const em = this.agora();
    const pasta: D.PastaGuardada = {
      id: proximoNumero(`PAS-${ano}`, this.mundo.pastas.map(p => p.id).concat(PAS_DE_OUTROS_ESPACOS)),
      tipo: n.tipo,
      nome,
      data: n.data,
      local: n.local.trim(),
      espaco: n.espaco,
      criadaPor: eu.id,
      criadaEm: em,
      onedrive,
      direitos: {
        pessoas: n.pessoas,
        declaracao: { pessoa: eu.id, em, texto: n.pessoas ? DECLARACAO_COM_PESSOAS : DECLARACAO_SEM_PESSOAS },
        retratados,
      },
      arquivos: [],
    };
    this.mundo.pastas.unshift(pasta);
    this.salvar();
    return this.pastaHoje(pasta);
  }

  async enviarArquivos(id: string, arquivos: ArquivoEnviado[]): Promise<PastaMidia> {
    await this.pausa();
    const p = this.pastaDe(id);
    const eu = this.eu();
    if (!arquivos.length) throw new ErroDocs('Nenhum arquivo de foto ou vídeo selecionado.');
    const em = this.agora();
    let n = ultimaSequencia(p.arquivos);
    for (const a of arquivos) {
      n++;
      p.arquivos.push({
        id: `${p.id}-${String(n).padStart(3, '0')}`,
        original: a.original,
        nome: nomeDoArquivo(p.nome, p.data, n, a.original),
        tipo: a.tipo,
        bytes: a.bytes,
        tags: [],
        enviadoPor: eu.id,
        enviadoEm: em,
        ...(a.miniatura ? { miniatura: a.miniatura } : {}),
      });
    }
    this.salvar();
    return this.pastaHoje(p);
  }

  async etiquetar(id: string, arquivos: string[], m: { incluir?: string[]; remover?: string[] }): Promise<PastaMidia> {
    await this.pausa();
    const p = this.pastaDe(id);
    const incluir = (m.incluir ?? []).map(t => t.trim().replace(/\s+/g, ' ')).filter(Boolean);
    const remover = new Set((m.remover ?? []).map(t => t.trim()));
    if (incluir.some(t => t.length > 40)) throw new ErroDocs('Tag: máximo de 40 caracteres.');
    const alvo = new Set(arquivos);
    if (!alvo.size) throw new ErroDocs('Nenhum arquivo selecionado.');
    for (const a of p.arquivos) {
      if (!alvo.has(a.id)) continue;
      const tags = a.tags.filter(t => !remover.has(t));
      for (const t of incluir) if (!tags.some(x => x.toLowerCase() === t.toLowerCase())) tags.push(t);
      a.tags = tags;
    }
    this.salvar();
    return this.pastaHoje(p);
  }

  async definirRetratados(id: string, nomes: string[]): Promise<PastaMidia> {
    await this.pausa();
    const p = this.pastaDe(id);
    if (!p.direitos.pessoas) throw new ErroDocs('Pasta sem pessoas identificáveis: lista de pessoas não aplicável.', 'invalido');
    p.direitos.retratados = this.nomesValidos(nomes);
    this.salvar();
    return this.pastaHoje(p);
  }

  async autorizacoes(): Promise<AutorizacaoImagem[]> {
    await this.pausa();
    return this.termosHoje().sort((a, b) => numeroDoTermo(b.codigo) - numeroDoTermo(a.codigo));
  }

  private async pdfDe(termos: D.TermoGuardado[]): Promise<Uint8Array> {
    const { gerarTermos } = await import('../../exportacao/termoImagem');
    return gerarTermos(
      termos.map(t => ({
        codigo: t.codigo,
        revisao: TERMO_IMAGEM.revisao,
        verificador: t.verificador,
        controle: t.controle,
        emitidaEm: t.emitidaEm,
        emitidaPor: this.nomeDe(t.emitidaPor),
        // a via em branco sai como foi emitida: o nome registrado depois não entra na folha
        ...(t.pessoa && !t.emBranco ? { pessoa: t.pessoa } : {}),
      })),
    );
  }

  async emitirTermos(t: { pessoas: string[]; vias: number }): Promise<{ termos: AutorizacaoImagem[]; pdf: Uint8Array }> {
    await this.pausa();
    const eu = this.eu();
    const pessoas = this.nomesValidos(t.pessoas);
    const vias = Math.max(0, Math.floor(Number(t.vias) || 0));
    if (!pessoas.length && !vias) throw new ErroDocs('Termos: pessoas ou vias em branco obrigatórias.');
    if (pessoas.length + vias > MAXIMO_FOLHAS) throw new ErroDocs(`Termos: máximo de ${MAXIMO_FOLHAS} folhas por emissão.`);
    const cadastro = this.termosHoje();
    for (const nome of pessoas) {
      const atual = termoDaPessoa(nome, cadastro);
      if (atual?.situacao === 'valida')
        throw new ErroDocs(`${nome}: autorização válida até ${data(atual.validaAte)}, ${atual.codigo}. Termo novo a partir de ${AVISO_VENCIMENTO} dias do vencimento.`);
      if (atual?.situacao === 'aguardando') throw new ErroDocs(`${nome}: termo ${atual.codigo} aguardando assinatura.`);
    }
    let n = this.mundo.autorizacoes.reduce((m, a) => Math.max(m, numeroDoTermo(a.codigo)), 0);
    const emitidaEm = this.agora();
    const novos: D.TermoGuardado[] = [];
    for (const pessoa of [...pessoas, ...Array.from({ length: vias }, () => null)]) {
      const codigo = `${TERMO_IMAGEM.serie}-${++n}`;
      const verificador = gerarVerificador();
      const controle = await calcularControle(conteudoDoTermo({ codigo, ...(pessoa ? { pessoa } : {}), emitidaPor: eu.nome, emitidaEm, verificador }));
      novos.push({ codigo, ...(pessoa ? { pessoa } : { emBranco: true as const }), verificador, controle, emitidaEm, emitidaPor: eu.id });
    }
    this.mundo.autorizacoes.push(...novos);
    this.salvar();
    const pdf = await this.pdfDe(novos);
    const hoje = this.termosHoje();
    return { termos: novos.map(x => hoje.find(h => h.codigo === x.codigo)!), pdf };
  }

  async pdfDoTermo(codigo: string): Promise<Uint8Array> {
    await this.pausa();
    return this.pdfDe([this.termoDe(codigo)]);
  }

  async registrarAssinatura(codigo: string, r: { data: string; pessoa?: string }): Promise<AutorizacaoImagem> {
    await this.pausa();
    const t = this.termoDe(codigo);
    if (t.assinatura) throw new ErroDocs(`${t.codigo}: assinatura já registrada, de ${data(t.assinatura.data)}.`, 'invalido');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.data)) throw new ErroDocs('Data da assinatura obrigatória.');
    if (r.data < t.emitidaEm.slice(0, 10)) throw new ErroDocs(`Data da assinatura: a partir da emissão do termo, ${data(t.emitidaEm)}.`);
    if (r.data > this.hoje()) throw new ErroDocs('Data da assinatura: no máximo a data atual.');
    let pessoa = t.pessoa;
    if (!pessoa) {
      pessoa = grafiaDoCadastro(r.pessoa ?? '', this.termosHoje());
      if (pessoa.length < 3) throw new ErroDocs('Via em branco: nome da pessoa retratada obrigatório, mínimo de três caracteres.');
    }
    t.pessoa = pessoa;
    t.assinatura = { data: r.data, registradaPor: this.eu().id, registradaEm: this.agora() };
    this.salvar();
    return this.termosHoje().find(x => x.codigo === t.codigo)!;
  }

  async revogarAutorizacao(codigo: string, r: { data: string; nota: string }): Promise<AutorizacaoImagem> {
    await this.pausa();
    const t = this.termoDe(codigo);
    if (t.revogacao) throw new ErroDocs(`${t.codigo}: revogação já registrada, em ${data(t.revogacao.data)}.`, 'invalido');
    if (!t.assinatura) throw new ErroDocs(`${t.codigo}: revogação somente de termo assinado.`, 'invalido');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.data)) throw new ErroDocs('Data do pedido obrigatória.');
    if (r.data < t.assinatura.data) throw new ErroDocs(`Data do pedido: a partir da assinatura, ${data(t.assinatura.data)}.`);
    if (r.data > this.hoje()) throw new ErroDocs('Data do pedido: no máximo a data atual.');
    const nota = r.nota.trim().replace(/\s+/g, ' ');
    if (nota.length < 10) throw new ErroDocs('Registro do pedido: mínimo de dez caracteres.');
    t.revogacao = { data: r.data, nota, registradaPor: this.eu().id, registradaEm: this.agora() };
    this.salvar();
    return this.termosHoje().find(x => x.codigo === t.codigo)!;
  }
}
