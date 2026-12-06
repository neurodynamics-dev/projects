import type { DocsApi, FiltroAcervo, Mesa, NovoPedido, PainelQualidade, PedidoEmissao, ResultadoAcervo, Sessao, Validacao } from '../DocsApi';
import { ErroDocs } from '../DocsApi';
import type { AutorizacaoImagem, Aviso, Emissao, Espaco, EstadoControlado, Item, ItemDetalhe, Natureza, OrdemMudanca, PastaMidia, PedidoMudanca, Pessoa, Projeto } from '../../dominio/tipos';
import { ORDEM_NATUREZAS } from '../../dominio/estados';

/* Adaptador do Cascadia PLM (API v1, docs/api/openapi.v1.json).
   Escrito a partir da documentação pública da API, sem código do
   Cascadia. Traduz os nomes do motor para os do Docs:
     Design ............ espaço           Document ......... documento controlado
     ChangeOrder ECO ... Change Order     Released ......... vigente
     Superseded ........ substituído      Obsolete ......... obsoleto
     Item lock / checkout ... check-out   Branch isLocked ... lock do branch
   O que depende do módulo cascadia-nro (naturezas novas, carimbo com
   verificador e controle, avisos e ciência, assinatura com senha,
   pastas de mídia no OneDrive) responde "nao-implementado" até a
   etapa 1 da ARQUITETURA.md. */

interface ItemV1 {
  id: string;
  itemNumber: string;
  revision?: string | null;
  name: string;
  itemType: string;
  state: string;
  designId?: string;
  createdBy?: string;
  createdAt?: string;
  modifiedAt?: string;
  description?: string;
}

interface ChangeOrderV1 extends ItemV1 {
  changeType?: 'ECO' | 'ECN' | 'Deviation' | 'MCO';
  priority?: string;
  reasonForChange?: string;
  impactDescription?: string;
  riskLevel?: 'low' | 'medium' | 'high' | 'critical';
  /** o branch da ECO, onde ficam as cópias de trabalho dos itens afetados */
  branchId?: string;
}

const ESTADO_ITEM: Record<string, EstadoControlado> = {
  Draft: 'rascunho',
  Preliminary: 'rascunho',
  'In Work': 'rascunho',
  InReview: 'em-revisao',
  'In Review': 'em-revisao',
  Released: 'vigente',
  Superseded: 'substituido',
  Obsolete: 'obsoleto',
};

const ESTADO_ORDEM: Record<string, OrdemMudanca['estado']> = {
  Draft: 'em-preparacao',
  InReview: 'em-revisao',
  'In Review': 'em-revisao',
  Approved: 'em-aprovacao',
  InApproval: 'em-aprovacao',
  Released: 'liberada',
  Implemented: 'liberada',
  Cancelled: 'cancelada',
  Rejected: 'cancelada',
};

/** Os tipos de item que o módulo cascadia-nro registra para as naturezas novas. */
const NATUREZA_POR_TIPO: Record<string, Natureza> = {
  Document: 'controlado',
  NroRecord: 'registro',
  NroWorkFile: 'nao-controlado',
  NroMedia: 'midia',
  NroExternal: 'externo',
};

/** O Cascadia fala UTC; o Docs mostra horário de Brasília (UTC-3, sem horário de verão). */
function local(iso?: string): string {
  if (!iso) return '';
  return new Date(new Date(iso).getTime() - 3 * 3600_000).toISOString().slice(0, 16);
}

export class CascadiaApi implements DocsApi {
  readonly nome = 'Cascadia';

  constructor(private readonly cfg: { base: string; designId: string }) {}

  private async chamar<T>(caminho: string, init: RequestInit & { params?: Record<string, string | number | undefined> } = {}): Promise<T> {
    const url = new URL(caminho, this.cfg.base || window.location.origin);
    for (const [k, v] of Object.entries(init.params ?? {})) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
    let r: Response;
    try {
      r = await fetch(url, {
        ...init,
        credentials: 'include',
        headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
      });
    } catch {
      throw new ErroDocs('Servidor do Docs indisponível. Verificar a conexão.', 'rede');
    }
    if (r.status === 401) throw new ErroDocs('Sessão expirada. Login com a conta Google da NeuroDynamics.', 'proibido');
    if (r.status === 403) throw new ErroDocs('Acesso negado: permissão ausente para a operação.', 'proibido');
    if (r.status === 404) throw new ErroDocs('Não encontrado no Docs.', 'nao-encontrado');
    if (!r.ok) throw new ErroDocs(`Erro do servidor do Docs (${r.status}).`, 'rede');
    if (r.status === 204) return undefined as T;
    const corpo = (await r.json()) as { data: T };
    return corpo.data;
  }

  private naoAinda(o: string): never {
    throw new ErroDocs(`${o}: depende do módulo cascadia-nro (etapa 1 da ARQUITETURA.md). Disponível na demonstração.`, 'nao-implementado');
  }

  agora(): string {
    return local(new Date().toISOString());
  }

  async sessao(): Promise<Sessao> {
    const d = await this.chamar<{ user: { id: string; name?: string; email?: string } }>('/api/v1/auth/session');
    return { pessoa: { id: d.user.id, nome: d.user.name ?? d.user.email ?? d.user.id, papel: '', funcoes: [] }, podeTrocar: false };
  }

  async trocarPessoa(): Promise<Sessao> {
    return this.naoAinda('Trocar de pessoa');
  }

  async pessoas(): Promise<Pessoa[]> {
    const d = await this.chamar<{ members: Array<{ userId: string; name?: string; email?: string; role?: string }> }>(`/api/v1/designs/${this.cfg.designId}/members`);
    return d.members.map(m => ({ id: m.userId, nome: m.name ?? m.email ?? m.userId, papel: m.role ?? '', funcoes: [] }));
  }

  async espacos(): Promise<Espaco[]> {
    const d = await this.chamar<{ designs: Array<{ id: string; name: string }> }>('/api/v1/designs');
    return d.designs.map(x => ({ id: x.id, nome: x.name, tipo: 'projeto' }));
  }

  private paraItem(i: ItemV1): Item {
    return {
      codigo: i.itemNumber,
      natureza: NATUREZA_POR_TIPO[i.itemType] ?? 'nao-controlado',
      titulo: i.name,
      espaco: i.designId ?? this.cfg.designId,
      subtipo: i.itemType,
      classe: 'controlado',
      dono: i.createdBy ?? '',
      estado: ESTADO_ITEM[i.state] ?? 'rascunho',
      ...(i.revision ? { revisao: i.revision } : {}),
      atualizadoEm: local(i.modifiedAt ?? i.createdAt),
      ...(i.description ? { resumo: i.description } : {}),
    };
  }

  async acervo(f: FiltroAcervo): Promise<ResultadoAcervo> {
    const d = await this.chamar<{ items: ItemV1[]; total: number }>('/api/v1/items', {
      params: { designId: this.cfg.designId, branch: 'main', search: f.busca, limit: 500 },
    });
    const todos = d.items.filter(i => i.itemType !== 'ChangeOrder').map(i => this.paraItem(i));
    const passa = (i: Item) =>
      (!f.estados?.length || f.estados.includes(i.estado)) &&
      (!f.donos?.length || f.donos.includes(i.dono)) &&
      (!f.classes?.length || f.classes.includes(i.subtipo));
    const base = todos.filter(passa);
    const porNatureza = { tudo: base.length } as ResultadoAcervo['porNatureza'];
    for (const n of ORDEM_NATUREZAS) porNatureza[n] = base.filter(i => i.natureza === n).length;
    const itens = base.filter(i => !f.natureza || i.natureza === f.natureza);
    return {
      itens,
      porNatureza,
      opcoes: {
        espacos: [...new Set(todos.map(i => i.espaco))],
        estados: [...new Set(todos.map(i => i.estado))],
        donos: [...new Set(todos.map(i => i.dono))],
        classes: [...new Set(todos.map(i => i.subtipo))],
      },
    };
  }

  async buscar(texto: string): Promise<Item[]> {
    const d = await this.chamar<{ items: ItemV1[] }>('/api/v1/items', { params: { designId: this.cfg.designId, branch: 'main', search: texto, limit: 8 } });
    return d.items.map(i => this.paraItem(i));
  }

  private async idDe(codigo: string): Promise<string> {
    const d = await this.chamar<{ items: ItemV1[] }>('/api/v1/items', { params: { designId: this.cfg.designId, search: codigo, limit: 5 } });
    const it = d.items.find(i => i.itemNumber === codigo);
    if (!it) throw new ErroDocs(`${codigo}: código não encontrado no acervo.`, 'nao-encontrado');
    return it.id;
  }

  async item(codigo: string): Promise<ItemDetalhe> {
    const id = await this.idDe(codigo);
    const [{ item }, hist] = await Promise.all([
      this.chamar<{ item: ItemV1 }>(`/api/v1/items/${id}`),
      this.chamar<{ history: Array<{ revision: string; state: string; modifiedAt?: string; changeOrderNumber?: string; description?: string }> }>(`/api/v1/items/${id}/history`).catch(() => ({ history: [] })),
    ]);
    return {
      item: this.paraItem(item),
      revisoes: hist.history.map(h => ({
        letra: h.revision,
        estado: ESTADO_ITEM[h.state] ?? 'substituido',
        ...(h.changeOrderNumber ? { ordem: h.changeOrderNumber } : {}),
        ...(h.modifiedAt ? { data: local(h.modifiedAt).slice(0, 10) } : {}),
        resumo: h.description ?? '',
      })),
      ordens: [],
      ligacoes: [],
      ciencia: null,
      eventos: [],
      conteudo: null,
      copias: [],
    };
  }

  private paraOrdem(c: ChangeOrderV1): OrdemMudanca {
    return {
      codigo: c.itemNumber,
      titulo: c.name,
      rito: c.riskLevel === 'high' || c.riskLevel === 'critical' ? 'critico' : c.riskLevel === 'low' ? 'editorial' : 'padrao',
      estado: ESTADO_ORDEM[c.state] ?? 'em-preparacao',
      dona: c.createdBy ?? '',
      abertaEm: local(c.createdAt),
      origem: [],
      itens: [],
      impacto: c.impactDescription ? [{ pergunta: 'Impacto', resposta: c.impactDescription }] : [],
      aprovacoes: [],
      depois: [],
      eventos: [],
    };
  }

  async ordens(): Promise<OrdemMudanca[]> {
    const d = await this.chamar<{ changeOrders: ChangeOrderV1[] }>('/api/v1/change-orders');
    return d.changeOrders.filter(c => c.changeType !== 'Deviation').map(c => this.paraOrdem(c));
  }

  private async ordemV1(codigo: string): Promise<ChangeOrderV1> {
    const d = await this.chamar<{ changeOrders: ChangeOrderV1[] }>('/api/v1/change-orders');
    const c = d.changeOrders.find(x => x.itemNumber === codigo);
    if (!c) throw new ErroDocs(`${codigo}: Change Order não encontrada.`, 'nao-encontrado');
    return c;
  }

  async ordem(codigo: string): Promise<OrdemMudanca> {
    const c = await this.ordemV1(codigo);
    const [{ changeOrder }, afetados] = await Promise.all([
      this.chamar<{ changeOrder: ChangeOrderV1 }>(`/api/v1/change-orders/${c.id}`),
      this.chamar<{ affectedItems: Array<{ affectedItemDetails: { itemNumber: string; revision?: string } }> }>(`/api/v1/change-orders/${c.id}/affected-items`),
    ]);
    const o = this.paraOrdem(changeOrder);
    o.itens = afetados.affectedItems.map(a => ({ codigo: a.affectedItemDetails.itemNumber, de: a.affectedItemDetails.revision ?? '', para: '', resumo: '' }));
    return o;
  }

  /* A assinatura: o voto vai ao Cascadia; a senha e o significado vão
     junto, para o gancho beforeVote do módulo cascadia-nro conferir a
     senha (reautenticação) e gravar o significado. */
  async aprovarOrdem(codigo: string, a: { comentario: string; senha: string }): Promise<OrdemMudanca> {
    const c = await this.ordemV1(codigo);
    await this.chamar(`/api/v1/change-orders/${c.id}/approvals`, {
      method: 'POST',
      body: JSON.stringify({ vote: 'approved', comments: a.comentario, nro: { senha: a.senha } }),
    });
    return this.ordem(codigo);
  }

  async devolverOrdem(codigo: string, motivo: string): Promise<OrdemMudanca> {
    const c = await this.ordemV1(codigo);
    await this.chamar(`/api/v1/change-orders/${c.id}/approvals`, { method: 'POST', body: JSON.stringify({ vote: 'rejected', comments: motivo }) });
    return this.ordem(codigo);
  }

  async liberarOrdem(codigo: string, senha: string): Promise<OrdemMudanca> {
    const c = await this.ordemV1(codigo);
    await this.chamar(`/api/v1/change-orders/${c.id}/workflow/transition`, {
      method: 'POST',
      body: JSON.stringify({ toStateId: 'Released', comments: 'Release pela Qualidade no NRO Docs.', nro: { senha } }),
    });
    return this.ordem(codigo);
  }

  /* Check-out, check-in e lock: as rotas do Cascadia. O check-out pela
     ECO cria a cópia de trabalho no branch dela; o check-in e o undo
     check-out pedem o branch; o lock do branch é a flag isLocked. */
  private async branchDa(codigo: string): Promise<{ co: ChangeOrderV1; branchId: string }> {
    const co = await this.ordemV1(codigo);
    const { changeOrder } = await this.chamar<{ changeOrder: ChangeOrderV1 }>(`/api/v1/change-orders/${co.id}`);
    if (!changeOrder.branchId) throw new ErroDocs(`${codigo}: Change Order sem branch no Cascadia.`, 'invalido');
    return { co, branchId: changeOrder.branchId };
  }

  async checkout(item: string, ordem: string): Promise<void> {
    const [co, itemId] = await Promise.all([this.ordemV1(ordem), this.idDe(item)]);
    await this.chamar(`/api/v1/change-orders/${co.id}/checkout`, { method: 'POST', body: JSON.stringify({ itemId }) });
  }

  async checkin(item: string, ordem: string, c: { nota: string; arquivo?: string }): Promise<void> {
    const [{ branchId }, itemId] = await Promise.all([this.branchDa(ordem), this.idDe(item)]);
    await this.chamar(`/api/v1/items/${itemId}/checkin`, { method: 'POST', body: JSON.stringify({ branchId, nro: { nota: c.nota, arquivo: c.arquivo } }) });
  }

  async desfazerCheckout(item: string, ordem: string): Promise<void> {
    const [{ branchId }, itemId] = await Promise.all([this.branchDa(ordem), this.idDe(item)]);
    await this.chamar(`/api/v1/items/${itemId}/checkout`, { method: 'DELETE', body: JSON.stringify({ branchId }) });
  }

  async submeterOrdem(codigo: string): Promise<OrdemMudanca> {
    const c = await this.ordemV1(codigo);
    await this.chamar(`/api/v1/change-orders/${c.id}/workflow/transition`, { method: 'POST', body: JSON.stringify({ toStateId: 'InReview', comments: 'Submissão no NRO Docs.' }) });
    return this.ordem(codigo);
  }

  async lockOrdem(codigo: string, nota: string): Promise<OrdemMudanca> {
    const { branchId } = await this.branchDa(codigo);
    await this.chamar(`/api/v1/branches/${branchId}`, { method: 'PUT', body: JSON.stringify({ isLocked: true, nro: { nota } }) });
    return this.ordem(codigo);
  }

  async unlockOrdem(codigo: string): Promise<OrdemMudanca> {
    const { branchId } = await this.branchDa(codigo);
    await this.chamar(`/api/v1/branches/${branchId}`, { method: 'PUT', body: JSON.stringify({ isLocked: false }) });
    return this.ordem(codigo);
  }

  async mesa(): Promise<Mesa> {
    return this.naoAinda('Mesa');
  }
  async pedidos(): Promise<PedidoMudanca[]> {
    return this.naoAinda('Change Requests');
  }
  async criarPedido(_: NovoPedido): Promise<PedidoMudanca> {
    return this.naoAinda('Abertura de Change Request');
  }
  async emitir(_: PedidoEmissao): Promise<{ emissao: Emissao; pdf: Uint8Array }> {
    return this.naoAinda('Emissão de cópia autenticada');
  }
  async previaEmissao(_: PedidoEmissao): Promise<Uint8Array> {
    return this.naoAinda('Prévia da emissão');
  }
  async visualizar(_: string): Promise<Uint8Array> {
    return this.naoAinda('Visualizador de arquivo');
  }
  async validar(): Promise<Validacao | null> {
    return this.naoAinda('Validação de cópia');
  }
  async qualidade(): Promise<PainelQualidade> {
    return this.naoAinda('Painel da Qualidade');
  }
  async recolherCopia(): Promise<void> {
    return this.naoAinda('Recolhimento de cópias');
  }
  async projeto(_: string): Promise<Projeto> {
    return this.naoAinda('Arquivo de projeto');
  }
  async avisos(): Promise<Aviso[]> {
    return this.naoAinda('Avisos de revisão');
  }
  async tomarCiencia(_: string): Promise<Aviso> {
    return this.naoAinda('Ciência');
  }

  /* As pastas de mídia moram no OneDrive (Microsoft Graph): o módulo
     cascadia-nro cria a pasta, recebe o envio em sessão de upload e
     renomeia no padrão da pasta. O cadastro de autorizações de imagem
     (termos NRO-MKT-006-N, um por pessoa) é do mesmo módulo. */
  async pastas(): Promise<PastaMidia[]> {
    return this.naoAinda('Pastas de mídia');
  }
  async pasta(_: string): Promise<PastaMidia> {
    return this.naoAinda('Pastas de mídia');
  }
  async criarPasta(): Promise<PastaMidia> {
    return this.naoAinda('Abertura de pasta de mídia');
  }
  async enviarArquivos(): Promise<PastaMidia> {
    return this.naoAinda('Envio ao OneDrive');
  }
  async etiquetar(): Promise<PastaMidia> {
    return this.naoAinda('Tags de mídia');
  }
  async definirRetratados(): Promise<PastaMidia> {
    return this.naoAinda('Pessoas identificáveis da pasta');
  }
  async autorizacoes(): Promise<AutorizacaoImagem[]> {
    return this.naoAinda('Autorizações de imagem');
  }
  async emitirTermos(): Promise<{ termos: AutorizacaoImagem[]; pdf: Uint8Array }> {
    return this.naoAinda('Termo de autorização de uso de imagem');
  }
  async pdfDoTermo(): Promise<Uint8Array> {
    return this.naoAinda('Termo de autorização de uso de imagem');
  }
  async registrarAssinatura(): Promise<AutorizacaoImagem> {
    return this.naoAinda('Registro de assinatura do termo');
  }
  async revogarAutorizacao(): Promise<AutorizacaoImagem> {
    return this.naoAinda('Revogação de autorização de imagem');
  }
}
