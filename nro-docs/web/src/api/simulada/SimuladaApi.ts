import type {
  DocsApi,
  FiltroAcervo,
  Mesa,
  NovoPedido,
  PainelQualidade,
  PedidoEmissao,
  ResultadoAcervo,
  Sessao,
} from '../DocsApi';
import { ErroDocs } from '../DocsApi';
import type {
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
  PedidoMudanca,
  Pessoa,
  Revisao,
} from '../../dominio/tipos';
import { gerarVerificador, proximaLetra, proximoNumero } from '../../dominio/codigos';
import { data, dataHora, diasEntre } from '../../dominio/datas';
import { montarCarimbo, substitutaDe } from '../../dominio/carimbo';
import { SIGNIFICADOS, sugerirRito } from '../../dominio/rito';
import { prontaParaLiberar, resumoDaOrdem, rotuloFuncao } from '../../dominio/ordem';
import { ESTADOS, ORDEM_NATUREZAS } from '../../dominio/estados';
import * as D from './dados';

/* A API simulada: a história inteira num objeto, guardado no
   navegador para que o que se aprova ou libera continue lá depois de
   recarregar. As regras (quem aprova, o que a liberação faz, o que o
   carimbo diz) são as mesmas que o módulo cascadia-nro vai aplicar no
   servidor. */

const CHAVE = 'nro-docs.simulada.v1';

interface Mundo {
  versao: 1;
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
}

function mundoInicial(): Mundo {
  const itens = structuredClone(D.ITENS);
  const revisoes: Record<string, Revisao[]> = structuredClone(D.REVISOES);
  for (const it of itens) {
    if (it.natureza === 'controlado' && !revisoes[it.codigo]) revisoes[it.codigo] = trilhaSimples(it);
  }
  return {
    versao: 1,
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
        ordem: `OM-${String(((semente + i * 7) % 30) + 1).padStart(4, '0')}`,
        data: somarDias(fim, -(letras.length - 1 - i) * 118),
        resumo: i === 0 ? 'Primeira liberação.' : 'Revisão do conteúdo.',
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

export class SimuladaApi implements DocsApi {
  readonly nome = 'Demonstração';
  private mundo: Mundo;

  constructor(private readonly armazenamento: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null, private readonly latencia = true) {
    this.mundo = this.carregar();
  }

  private carregar(): Mundo {
    try {
      const salvo = this.armazenamento?.getItem(CHAVE);
      if (salvo) {
        const m = JSON.parse(salvo) as Mundo;
        if (m.versao === 1) return m;
      }
    } catch {
      /* dados corrompidos: recomeça a história */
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
    const ancora = D.ANCORA;
    const [dataA, horaA] = ancora.split('T');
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
    if (!p) throw new ErroDocs(`Pessoa desconhecida: ${id}`, 'nao-encontrado');
    return p;
  }

  private achar(codigo: string): Item {
    const it = this.mundo.itens.find(i => i.codigo === codigo.toUpperCase());
    if (!it) throw new ErroDocs(`Não achamos ${codigo} no acervo. Confira o código ou busque pelo título.`, 'nao-encontrado');
    return it;
  }

  private ordemDe(codigo: string): OrdemMudanca {
    const o = this.mundo.ordens.find(x => x.codigo === codigo.toUpperCase());
    if (!o) throw new ErroDocs(`Não achamos a ordem ${codigo}.`, 'nao-encontrado');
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
    if (!D.PERSONAS.some(p => p.id === id)) throw new ErroDocs('Na demonstração, dá para ver pelos olhos de Carla, Ana ou Elisa.', 'proibido');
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
      (!busca || semAcento(`${i.codigo} ${i.titulo} ${i.classe} ${i.resumo ?? ''}`).includes(busca)) &&
      (!f.espacos?.length || f.espacos.includes(i.espaco)) &&
      (!f.estados?.length || f.estados.includes(i.estado)) &&
      (!f.donos?.length || f.donos.includes(i.dono)) &&
      (!f.classes?.length || f.classes.includes(i.classe));
    const base = this.mundo.itens.filter(passaOutros);
    const porNatureza = { tudo: base.length } as ResultadoAcervo['porNatureza'];
    for (const n of ORDEM_NATUREZAS) porNatureza[n] = base.filter(i => i.natureza === n).length;
    const itens = base
      .filter(i => !f.natureza || i.natureza === f.natureza)
      .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
    const daNatureza = this.mundo.itens.filter(i => !f.natureza || i.natureza === f.natureza);
    const unicos = <T,>(xs: T[]) => [...new Set(xs)];
    return {
      itens,
      porNatureza,
      opcoes: {
        espacos: unicos(daNatureza.map(i => i.espaco)),
        estados: unicos(daNatureza.map(i => i.estado)).sort(
          (a, b) => Object.keys(ESTADOS).indexOf(a) - Object.keys(ESTADOS).indexOf(b),
        ) as Estado[],
        donos: unicos(daNatureza.map(i => i.dono)),
        classes: unicos(daNatureza.map(i => i.classe)).sort((a, b) => a.localeCompare(b, 'pt-BR')),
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

    const revisoes = this.mundo.revisoes[item.codigo] ?? [];
    return {
      item,
      revisoes,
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
        else if (l.sentido === 'gera') inversas.push({ codigo: de, tipo: 'Vem de', sentido: 'vem-de' });
        else inversas.push({ codigo: de, tipo: 'Usa este', sentido: 'vem-de' });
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
        .map(r => ({ em: `${r.data}T17:00`, pessoa: 'ana', texto: `liberou a Rev. ${r.letra} pela ${r.ordem}`, ref: r.ordem }));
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
      if (a.ciencia.some(c => c.pessoa === eu.id && !c.em)) {
        suaVez.push({ tipo: 'aviso', aviso: a, titulo: this.achar(a.item).titulo });
      }
    }
    for (const o of this.mundo.ordens) {
      const minha = o.aprovacoes.find(x => x.pessoa === eu.id && x.estado === 'pendente');
      const vez = (o.estado === 'em-aprovacao' && minha?.tipo === 'aprovacao') || (o.estado === 'em-revisao' && minha?.tipo === 'parecer');
      if (minha && vez) suaVez.push({ tipo: 'aprovacao', ordem: o, funcao: minha.funcao });
      if (qualidade && this.prontaParaLiberar(o)) suaVez.push({ tipo: 'liberacao', ordem: o });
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
      if (envolvida && o.estado !== 'liberada' && o.estado !== 'cancelada') acompanhando.push({ tipo: 'ordem', ordem: o, resumo: resumoDaOrdem(o) });
    }
    for (const p of this.mundo.pedidos) if (p.abertoPor === eu.id && p.estado === 'em-triagem') acompanhando.push({ tipo: 'pedido', pedido: p });
    for (const c of this.mundo.capas) if (c.responsavel === eu.id && c.estado !== 'eficaz') acompanhando.push({ tipo: 'capa', capa: c });

    const mudou = this.mundo.itens
      .filter(i => i.natureza === 'controlado' && i.vigenteDesde && diasEntre(i.vigenteDesde, hoje) <= 7)
      .sort((a, b) => (b.vigenteDesde ?? '').localeCompare(a.vigenteDesde ?? ''))
      .map(i => {
        const rev = (this.mundo.revisoes[i.codigo] ?? []).find(r => r.estado === 'vigente');
        return { item: i, texto: `Rev. ${i.revisao} vigente${rev?.ordem ? `, pela ${rev.ordem}` : ''}`, em: i.vigenteDesde! };
      });

    const recentes = (this.mundo.vistos[eu.id] ?? []).flatMap(c => this.mundo.itens.filter(i => i.codigo === c)).slice(0, 4);
    return { pessoa: eu, agora: this.agora(), suaVez, acompanhando, mudou, recentes };
  }

  private prontaParaLiberar(o: OrdemMudanca) {
    return prontaParaLiberar(o);
  }

  // ---------- mudanças ----------

  async pedidos() {
    await this.pausa();
    return [...this.mundo.pedidos].sort((a, b) => b.abertoEm.localeCompare(a.abertoEm));
  }

  async criarPedido(p: NovoPedido): Promise<PedidoMudanca> {
    await this.pausa();
    const item = this.achar(p.item);
    if (p.titulo.trim().length < 6) throw new ErroDocs('Dê um título curto ao pedido, com pelo menos seis letras.');
    if (p.problema.trim().length < 12) throw new ErroDocs('Conte o problema em uma ou duas frases: quem faz a triagem não estava lá.');
    if (p.respostas.length < 4) throw new ErroDocs('Responda as quatro perguntas de impacto. Na dúvida, "não sei" vale.');
    const novo: PedidoMudanca = {
      codigo: proximoNumero('PM', this.mundo.pedidos.map(x => x.codigo).concat('PM-0121')),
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
    this.registrar(item.codigo, { em: novo.abertoEm, pessoa: novo.abertoPor, texto: `pediu uma mudança: ${novo.codigo}`, ref: novo.codigo });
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
    if (senha.trim().length < 4) {
      throw new ErroDocs('A senha do SOMA não confere. Na demonstração, qualquer senha com quatro ou mais caracteres serve.', 'proibido');
    }
  }

  async aprovarOrdem(codigo: string, a: { comentario: string; senha: string }) {
    await this.pausa();
    const o = this.ordemDe(codigo);
    const eu = this.eu();
    const minha = o.aprovacoes.find(x => x.pessoa === eu.id && x.estado === 'pendente');
    if (!minha) throw new ErroDocs('Não há aprovação sua pendente nesta ordem.', 'proibido');
    if (o.estado === 'em-preparacao') throw new ErroDocs('A ordem ainda está em preparação. Quem prepara envia para revisão quando a proposta estiver pronta.', 'proibido');
    if (minha.tipo === 'aprovacao' && o.estado === 'em-revisao') throw new ErroDocs('Primeiro vem o parecer do revisor; depois, as aprovações.', 'proibido');
    this.conferirSenha(a.senha);
    const em = this.agora();
    minha.estado = minha.tipo === 'parecer' ? 'favoravel' : 'aprovou';
    minha.em = em;
    minha.significado = SIGNIFICADOS[minha.funcao];
    if (a.comentario.trim()) minha.comentario = a.comentario.trim();
    if (o.estado === 'em-revisao' && o.aprovacoes.filter(x => x.tipo === 'parecer').every(x => x.estado === 'favoravel')) o.estado = 'em-aprovacao';
    const texto = minha.tipo === 'parecer' ? 'deu parecer favorável' : `aprovou ${rotuloFuncao(minha.funcao)}`;
    o.eventos.unshift({ em, pessoa: eu.id, texto });
    for (const it of o.itens) this.registrar(it.codigo, { em, pessoa: eu.id, texto: `${texto} na ${o.codigo}`, ref: o.codigo });
    this.salvar();
    return o;
  }

  async devolverOrdem(codigo: string, motivo: string) {
    await this.pausa();
    const o = this.ordemDe(codigo);
    const eu = this.eu();
    const pode = o.aprovacoes.some(x => x.pessoa === eu.id && x.estado === 'pendente') || eu.funcoes.includes('qualidade');
    if (!pode) throw new ErroDocs('Só quem ainda vai aprovar, ou a Qualidade, pode devolver a ordem.', 'proibido');
    if (motivo.trim().length < 10) throw new ErroDocs('Escreva o motivo: quem preparou precisa saber o que ajustar.');
    const em = this.agora();
    o.estado = 'em-preparacao';
    o.devolucao = { em, pessoa: eu.id, motivo: motivo.trim() };
    for (const x of o.aprovacoes) {
      x.estado = 'pendente';
      delete x.em;
      delete x.comentario;
      delete x.significado;
    }
    o.eventos.unshift({ em, pessoa: eu.id, texto: `devolveu para ajustes: ${motivo.trim()}` });
    for (const it of o.itens) this.registrar(it.codigo, { em, pessoa: eu.id, texto: `devolveu a ${o.codigo} para ajustes`, ref: o.codigo });
    this.salvar();
    return o;
  }

  async liberarOrdem(codigo: string, senha: string) {
    await this.pausa();
    const o = this.ordemDe(codigo);
    const eu = this.eu();
    if (!eu.funcoes.includes('qualidade')) throw new ErroDocs('Quem libera é a Qualidade.', 'proibido');
    if (!this.prontaParaLiberar(o)) throw new ErroDocs('Ainda faltam aprovações. A ordem só é liberada com todas.', 'proibido');
    this.conferirSenha(senha);
    const em = this.agora();
    const hoje = this.hoje();

    for (const afetado of o.itens) {
      const item = this.achar(afetado.codigo);
      const revs = (this.mundo.revisoes[item.codigo] ??= []);
      for (const r of revs) if (r.estado === 'vigente') r.estado = 'substituido';
      const proposta = revs.find(r => r.proposta && r.ordem === o.codigo);
      if (proposta) {
        proposta.estado = 'vigente';
        proposta.data = hoje;
        delete proposta.proposta;
      } else {
        revs.unshift({ letra: afetado.para, estado: 'vigente', ordem: o.codigo, data: hoje, resumo: afetado.resumo });
      }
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

      // outras ordens abertas sobre o mesmo item passam a partir da revisão nova
      for (const outra of this.mundo.ordens) {
        if (outra === o || outra.estado === 'liberada' || outra.estado === 'cancelada') continue;
        const mesmo = outra.itens.find(x => x.codigo === item.codigo);
        if (!mesmo) continue;
        mesmo.de = afetado.para;
        mesmo.para = proximaLetra(afetado.para);
        outra.conflito = {
          ordem: o.codigo,
          item: item.codigo,
          texto: `A ${o.codigo} liberou a Rev. ${afetado.para} em ${data(hoje)}. Esta proposta agora parte dela: confira o que mudou antes de seguir.`,
        };
        item.emOrdem = outra.codigo;
        item.revisaoProposta = mesmo.para;
      }

      const antes = this.cienciaDe({ ...item, revisao: anterior });
      const projeto = this.mundo.projetos.find(p => p.espaco === item.espaco);
      const gente = new Set<string>([...(antes?.lista.map(c => c.pessoa) ?? []), ...(projeto?.equipe.map(e => e.pessoa) ?? []), item.dono]);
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
      this.registrar(item.codigo, { em, pessoa: eu.id, texto: `liberou a Rev. ${afetado.para} pela ${o.codigo}`, ref: o.codigo });
    }

    o.estado = 'liberada';
    o.liberadaEm = em;
    delete o.conflito;
    o.eventos.unshift({ em, pessoa: eu.id, texto: 'liberou a ordem: as revisões novas valem a partir de agora' });
    for (const p of this.mundo.pedidos) if (p.ordem === o.codigo) p.estado = 'aceito';
    this.salvar();
    return o;
  }

  // ---------- exportação ----------

  async emitir(p: PedidoEmissao): Promise<{ emissao: Emissao; pdf: Uint8Array }> {
    await this.pausa();
    const item = this.achar(p.item);
    const eu = this.eu();
    const revs = this.mundo.revisoes[item.codigo] ?? [];
    const revisao = item.natureza === 'controlado' ? revs.find(r => r.letra === p.revisao) ?? null : null;
    if (item.natureza === 'controlado' && !revisao && revs.length) throw new ErroDocs(`A Rev. ${p.revisao} não existe neste documento.`, 'invalido');
    const numeroCopia = p.finalidade === 'controlada' ? Math.max(0, ...this.mundo.copias.filter(c => c.item === item.codigo).map(c => c.numero)) + 1 : undefined;
    const verificador = gerarVerificador();
    const em = this.agora();
    const carimbo = montarCarimbo({
      item,
      revisao,
      substituta: this.substitutaDe(item.codigo, revisao),
      finalidade: p.finalidade,
      ...(p.destino ? { destino: p.destino } : {}),
      ...(numeroCopia ? { numeroCopia } : {}),
      pessoa: eu,
      em,
      verificador,
    });
    if (carimbo.bloqueio) throw new ErroDocs(carimbo.bloqueio, 'proibido');
    if (carimbo.falta) throw new ErroDocs(carimbo.falta, 'invalido');

    const emissao: Emissao = {
      verificador,
      item: item.codigo,
      titulo: item.titulo,
      revisao: revisao?.letra ?? item.revisao ?? '',
      estadoRevisao: revisao?.estado ?? (item.natureza === 'controlado' ? 'rascunho' : 'vigente'),
      finalidade: p.finalidade,
      ...(p.destino?.trim() ? { destino: p.destino.trim() } : {}),
      ...(numeroCopia ? { numeroCopia } : {}),
      pessoa: eu.id,
      em,
      folhaDeControle: p.folhaDeControle,
      sha256: item.sha256 ?? '',
    };
    this.mundo.emissoes.unshift(emissao);
    if (numeroCopia && revisao) {
      this.mundo.copias.push({ item: item.codigo, revisao: revisao.letra, numero: numeroCopia, local: p.destino!.trim(), emitidaEm: em, emitidaPor: eu.id });
    }
    const qual = { consulta: 'para consulta', controlada: `controlada nº ${numeroCopia}`, externa: `para ${p.destino}` }[p.finalidade];
    this.registrar(item.codigo, { em, pessoa: eu.id, texto: `baixou uma cópia ${qual}${revisao ? ` da Rev. ${revisao.letra}` : ''}` });
    this.salvar();

    // o que o servidor faz: pega o arquivo no cofre e carimba antes de entregar
    const [{ gerarPdfDoCofre }, { carimbarPdf }] = await Promise.all([import('./cofre'), import('../../exportacao/carimbarPdf')]);
    const detalhe = await this.item(item.codigo);
    const base = await gerarPdfDoCofre(detalhe, emissao.revisao, D.PESSOAS);
    const pdf = await carimbarPdf(base, carimbo, {
      rotulo: item.natureza === 'controlado' ? `${item.codigo} Rev. ${emissao.revisao}` : item.codigo,
      titulo: item.titulo,
      verificador,
      folha: p.folhaDeControle && revisao ? this.folhaDeControle(item, revisao) : null,
    });
    return { emissao, pdf };
  }

  private folhaDeControle(item: Item, revisao: Revisao) {
    const revs = this.mundo.revisoes[item.codigo] ?? [];
    const om = this.mundo.ordens.find(o => o.codigo === revisao.ordem);
    const funcaoRotulo = { dona: 'Dona do documento', revisor: 'Revisor técnico', qualidade: 'Qualidade', comite: 'Comitê de mudanças' } as const;
    const aprovacoes = om
      ? om.aprovacoes
          .filter(a => a.em)
          .map(a => ({ nome: this.pessoa(a.pessoa).nome, funcao: funcaoRotulo[a.funcao], em: dataHora(a.em), significado: a.significado ?? SIGNIFICADOS[a.funcao] }))
      : revisao.data
        ? [
            { nome: this.pessoa(item.dono).nome, funcao: funcaoRotulo.dona, em: `${data(revisao.data)}, 10:00`, significado: SIGNIFICADOS.dona },
            { nome: this.pessoa('ana').nome, funcao: funcaoRotulo.qualidade, em: `${data(revisao.data)}, 17:00`, significado: SIGNIFICADOS.qualidade },
          ]
        : [];
    return {
      codigo: item.codigo,
      titulo: item.titulo,
      ...(revisao.ordem ? { ordem: revisao.ordem } : {}),
      revisoes: revs.map(r => ({
        letra: r.letra,
        estado: r.proposta ? 'Proposta' : ESTADOS[r.estado].rotulo,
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

  async validar(verificador: string) {
    await this.pausa();
    const emissao = this.mundo.emissoes.find(e => e.verificador === verificador.trim().toUpperCase());
    if (!emissao) return null;
    const item = this.achar(emissao.item);
    const rev = (this.mundo.revisoes[item.codigo] ?? []).find(r => r.letra === emissao.revisao) ?? null;
    let estadoHoje = 'Vigente';
    if (rev?.estado === 'substituido') {
      const nova = this.substitutaDe(item.codigo, rev);
      estadoHoje = nova ? `Substituída pela Rev. ${nova.letra} em ${data(nova.data)}` : 'Substituída';
    } else if (rev) estadoHoje = ESTADOS[rev.estado].rotulo;
    else estadoHoje = ESTADOS[item.estado].rotulo;
    return { emissao, estadoHoje };
  }

  // ---------- qualidade ----------

  async qualidade(): Promise<PainelQualidade> {
    await this.pausa();
    const hoje = this.hoje();
    const abertas = this.mundo.ordens.filter(o => o.estado !== 'liberada' && o.estado !== 'cancelada');
    const etapas = [
      { etapa: 'Preparar', n: abertas.filter(o => o.estado === 'em-preparacao').length },
      { etapa: 'Revisar', n: abertas.filter(o => o.estado === 'em-revisao').length },
      { etapa: 'Aprovar', n: abertas.filter(o => o.estado === 'em-aprovacao' && !this.prontaParaLiberar(o)).length },
      { etapa: 'Liberar', n: abertas.filter(o => this.prontaParaLiberar(o)).length },
    ];
    const recolher = this.mundo.copias
      .filter(c => c.recolherDesde && !c.recolhidaEm)
      .map(c => ({ ...c, titulo: this.achar(c.item).titulo }));
    const todasCiencias = this.mundo.avisos.filter(a => diasEntre(a.publicadoEm, hoje) <= 30).flatMap(a => a.ciencia);
    const emDia = todasCiencias.length ? Math.round((100 * todasCiencias.filter(c => c.em).length) / todasCiencias.length) : 100;
    const periodicas = this.mundo.itens
      .filter(i => i.revisaoPeriodica && i.estado === 'vigente' && diasEntre(hoje, i.revisaoPeriodica) <= 45)
      .sort((a, b) => a.revisaoPeriodica!.localeCompare(b.revisaoPeriodica!))
      .map(item => ({ item, vence: item.revisaoPeriodica! }));
    const vencidas = periodicas.filter(p => diasEntre(hoje, p.vence) < 0).length;
    return {
      metricas: [
        { rotulo: 'Ordens abertas', valor: String(abertas.length), variacao: `${abertas.filter(o => o.rito === 'critico').length} de rito crítico`, tom: 'neutro' },
        { rotulo: 'Até liberar', valor: '12 dias', variacao: '3 dias a menos no trimestre', tom: 'bom' },
        { rotulo: 'Ciência em dia', valor: `${emDia}%`, variacao: 'avisos dos últimos 30 dias', tom: emDia >= 90 ? 'bom' : 'neutro' },
        { rotulo: 'Cópias a recolher', valor: String(recolher.length), variacao: recolher.length ? 'desde a última liberação' : 'nenhuma pendente', tom: recolher.length ? 'ruim' : 'bom' },
        { rotulo: 'Revisões vencidas', valor: String(vencidas), variacao: `${periodicas.length - vencidas} vencem em 45 dias`, tom: vencidas ? 'ruim' : 'neutro' },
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
    if (!c) throw new ErroDocs('Não achamos essa cópia controlada.', 'nao-encontrado');
    if (!this.eu().funcoes.includes('qualidade')) throw new ErroDocs('Quem registra o recolhimento é a Qualidade.', 'proibido');
    c.recolhidaEm = this.agora();
    this.registrar(item, { em: c.recolhidaEm, pessoa: this.mundo.pessoaAtual, texto: `recolheu a cópia controlada nº ${numero} da Rev. ${revisao} (${c.local})` });
    this.salvar();
  }

  async projeto(id: string) {
    await this.pausa();
    const p = this.mundo.projetos.find(x => x.id === id);
    if (!p) throw new ErroDocs(`O projeto ${id} ainda não tem arquivo de projeto no Docs.`, 'nao-encontrado');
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
    if (!a) throw new ErroDocs('Aviso não encontrado.', 'nao-encontrado');
    const minha: Ciencia | undefined = a.ciencia.find(c => c.pessoa === this.mundo.pessoaAtual);
    if (!minha) throw new ErroDocs('Este aviso não pede a sua ciência.', 'proibido');
    if (!minha.em) {
      minha.em = this.agora();
      this.registrar(a.item, { em: minha.em, pessoa: minha.pessoa, texto: `tomou ciência da Rev. ${a.revisao}` });
      this.salvar();
    }
    return a;
  }
}
