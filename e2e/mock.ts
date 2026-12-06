/* O Supabase de mentira do teste ponta a ponta.

   O navegador do teste fala com o mesmo endereço do Supabase de verdade,
   mas cada pedido é respondido aqui (page.route), com os dados de
   e2e/dados/demo.json: o que o banco devolveu ao Bruno Tavares (registro
   11, supervisor do Équio) numa sexta, 4/12/2026, ao meio-dia. O relógio
   do navegador fica parado nesse instante.

   - auth: a sessão já vem no localStorage (como depois do login); o
     login com senha também responde (bruno@nro.dev, senha "demo").
   - PostgREST: as leituras de tabela, com os filtros que o app usa (eq,
     neq, gt, gte, lt, lte, in, is, cs, like, or, order, limit), e o
     .single() (um objeto) e o .maybeSingle() (uma lista).
   - funções: as leituras devolvem o que o banco devolveu; pj_carga soma
     a carga diária por semana, por mês ou por sprint da equipe, como o
     banco; as escritas (as que recebem p jsonb) respondem {status: 'ok',
     id} e ficam registradas, para o teste conferir o que o app mandou.
     Algumas mudam o que a tela relê: a configuração, as horas, a
     cadência e o lançamento de horas de um plano.

   Nada sai para a rede, a não ser as fontes do Google. */

import { expect, type Page, type Request, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';

export const SUPABASE = 'https://rxzmkyjttzzpwtodqkve.supabase.co';
/** sexta, 4/12/2026, meio-dia em São Paulo: o "hoje" da demonstração */
export const AGORA = new Date('2026-12-04T12:00:00-03:00');
export const SENHA = 'demo';

type Linha = Record<string, unknown>;
type LinhaCarga = [number, string, string | null, string | null, number, number, number, number];

export interface Demo {
  hoje: string;
  usuario: { id: string; registro: number; email: string };
  sessao: { conta_ativa: boolean; papeis: string[]; perfil: Linha; membros: Linha[]; grupos: Linha[] };
  rpc: {
    pj_carteira: Linha[];
    pj_plano_dados: Record<string, Linha>;
    pj_indicadores: Record<string, Linha>;
    pj_evm_serie: Record<string, Linha>;
    posso_editar_atividade: Record<string, boolean>;
    pj_config_ler: Linha;
  };
  carga: LinhaCarga[];
  tabelas: Record<string, Linha[]>;
}

export const demo: Demo = JSON.parse(readFileSync(new URL('./dados/demo.json', import.meta.url), 'utf8'));

/** o id do plano de um projeto ou trabalho (EQUIO, TRB-5) */
export function planoId(codigo: string): string {
  const e = demo.rpc.pj_carteira.find(x => x.codigo === codigo);
  if (!e?.plano_id) throw new Error(`sem plano: ${codigo}`);
  return String(e.plano_id);
}

export interface Cartao { id: string; codigo: string; titulo: string; status: string; prazo: string | null; descricao: string | null; [k: string]: unknown }

/** um cartão da demonstração, pelo título */
export function cartao(titulo: string): Cartao {
  const c = demo.tabelas.atividades_quadro.find(x => x.titulo === titulo);
  if (!c) throw new Error(`sem cartão: ${titulo}`);
  return c as Cartao;
}

/** o item do plano (o cronograma gravado) de um cartão */
export function itemGravado(titulo: string): Linha {
  const c = cartao(titulo);
  for (const d of Object.values(demo.rpc.pj_plano_dados)) {
    const i = (d.itens as Linha[]).find(x => x.id === c.id);
    if (i) return i;
  }
  throw new Error(`sem item: ${titulo}`);
}

// ------------------------------------------------------------
// a sessão do Supabase (auth-js)
// ------------------------------------------------------------
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

function sessao() {
  const agora = Math.floor(AGORA.getTime() / 1000);
  const user = {
    id: demo.usuario.id, aud: 'authenticated', role: 'authenticated', email: demo.usuario.email,
    email_confirmed_at: '2026-02-01T12:00:00Z', app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {}, identities: [], created_at: '2026-02-01T12:00:00Z', updated_at: '2026-12-01T12:00:00Z',
  };
  const access_token = [b64({ alg: 'HS256', typ: 'JWT' }),
    b64({ sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', iat: agora, exp: agora + 86400, session_id: 'demo' }),
    'assinatura'].join('.');
  return { access_token, token_type: 'bearer', expires_in: 86400, expires_at: agora + 86400, refresh_token: 'renovar-demo', user };
}

// ------------------------------------------------------------
// o PostgREST: filtros, ordem e limite
// ------------------------------------------------------------
/** separa por vírgula, respeitando (), {} e aspas */
function partes(s: string): string[] {
  const r: string[] = [];
  let nivel = 0, aspas = false, atual = '';
  for (const ch of s) {
    if (ch === '"') aspas = !aspas;
    if (!aspas && (ch === '(' || ch === '{')) nivel++;
    if (!aspas && (ch === ')' || ch === '}')) nivel--;
    if (ch === ',' && !nivel && !aspas) { r.push(atual); atual = ''; continue; }
    atual += ch;
  }
  if (atual) r.push(atual);
  return r.map(x => x.trim());
}
const semAspas = (s: string) => (s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1) : s);

function igual(v: unknown, s: string): boolean {
  if (v === null || v === undefined) return s === 'null';
  if (typeof v === 'boolean') return String(v) === s;
  if (typeof v === 'number') return Number(s) === v;
  return String(v) === s;
}
function comparar(v: unknown, s: string): number {
  if (v === null || v === undefined) return NaN;
  if (typeof v === 'number') return v - Number(s);
  return String(v) < s ? -1 : String(v) > s ? 1 : 0;
}

function condicao(linha: Linha, coluna: string, expr: string): boolean {
  let [op, ...resto] = expr.split('.');
  let arg = resto.join('.');
  let negar = false;
  if (op === 'not') { negar = true; [op, ...resto] = arg.split('.'); arg = resto.join('.'); }
  const v = linha[coluna];
  let r: boolean;
  switch (op) {
    case 'eq': r = igual(v, arg); break;
    case 'neq': r = !igual(v, arg); break;
    case 'gt': r = comparar(v, arg) > 0; break;
    case 'gte': r = comparar(v, arg) >= 0; break;
    case 'lt': r = comparar(v, arg) < 0; break;
    case 'lte': r = comparar(v, arg) <= 0; break;
    case 'in': r = partes(arg.replace(/^\(|\)$/g, '')).map(semAspas).some(x => igual(v, x)); break;
    case 'is': r = arg === 'null' ? v == null : String(v) === arg; break;
    case 'cs': {
      const quer = partes(arg.replace(/^\{|\}$/g, '')).map(semAspas);
      r = Array.isArray(v) && quer.every(x => v.some(y => igual(y, x)));
      break;
    }
    case 'like': case 'ilike': {
      const rx = new RegExp(`^${arg.split('*').map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, op === 'ilike' ? 'i' : '');
      r = v != null && rx.test(String(v));
      break;
    }
    default: throw new Error(`o simulador não conhece o operador ${op} (${coluna}=${expr})`);
  }
  return negar ? !r : r;
}

function filtrar(linhas: Linha[], params: URLSearchParams): Linha[] {
  let r = linhas;
  for (const [k, v] of params) {
    if (k === 'select' || k === 'order' || k === 'limit' || k === 'offset') continue;
    if (k === 'or') {
      const conds = partes(v.replace(/^\(|\)$/g, ''));
      r = r.filter(l => conds.some(c => {
        const i = c.indexOf('.');
        return condicao(l, c.slice(0, i), c.slice(i + 1));
      }));
      continue;
    }
    r = r.filter(l => condicao(l, k, v));
  }
  const ordem = params.get('order');
  if (ordem) {
    const crit = partes(ordem).map(o => {
      const [col, dir = 'asc', nulos] = o.split('.');
      return { col, desc: dir === 'desc', nulosPrimeiro: nulos ? nulos === 'nullsfirst' : dir === 'desc' };
    });
    r = [...r].sort((a, b) => {
      for (const c of crit) {
        const x = a[c.col], y = b[c.col];
        if (x == null && y == null) continue;
        if (x == null) return c.nulosPrimeiro ? -1 : 1;
        if (y == null) return c.nulosPrimeiro ? 1 : -1;
        const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt-BR');
        if (d) return c.desc ? -d : d;
      }
      return 0;
    });
  }
  const offset = Number(params.get('offset') ?? 0);
  const limite = params.get('limit');
  return r.slice(offset, limite ? offset + Number(limite) : undefined);
}

// ------------------------------------------------------------
// a carga: o banco soma por semana (segunda), por mês ou por sprint
// da equipe (o primeiro dia dela)
// ------------------------------------------------------------
const isoDe = (d: Date) => d.toISOString().slice(0, 10);
function segunda(dia: string): string {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return isoDe(d);
}
const MS_DIA = 86_400_000;
function comecoDaSprint(dia: string, semanas: number, inicio: string): string {
  const d = Date.parse(`${dia}T00:00:00Z`), i = Date.parse(`${inicio}T00:00:00Z`), passo = 7 * semanas * MS_DIA;
  return isoDe(new Date(i + Math.floor((d - i) / passo) * passo));
}
function carga(a: { p_de: string; p_ate: string; p_passo?: string; p_registros?: number[] | null }, config: Linha) {
  const limite = new Date(`${a.p_de}T00:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + 400);
  const ate = a.p_ate < isoDe(limite) ? a.p_ate : isoDe(limite);
  const regs = a.p_registros ? new Set(a.p_registros.map(Number)) : null;
  const soma = new Map<string, { registro: number; periodo: string; plano_id: string | null; plano_codigo: string | null;
    capacidade_h: number; ausente_h: number; engajado_h: number; alocado_h: number }>();
  for (const [registro, dia, plano_id, plano_codigo, cap, aus, eng, alo] of demo.carga) {
    if (dia < a.p_de || dia > ate || (regs && !regs.has(registro))) continue;
    const periodo = a.p_passo === 'dia' ? dia : a.p_passo === 'mes' ? `${dia.slice(0, 8)}01`
      : a.p_passo === 'sprint' ? comecoDaSprint(dia, Number(config.sprint_semanas ?? 2), String(config.sprint_inicio ?? '2026-01-05'))
      : segunda(dia);
    const k = `${registro}|${periodo}|${plano_id ?? ''}`;
    let x = soma.get(k);
    if (!x) soma.set(k, x = { registro, periodo, plano_id, plano_codigo, capacidade_h: 0, ausente_h: 0, engajado_h: 0, alocado_h: 0 });
    x.capacidade_h += cap; x.ausente_h += aus; x.engajado_h += eng; x.alocado_h += alo;
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return [...soma.values()].map(x => ({ ...x, capacidade_h: r2(x.capacidade_h), ausente_h: r2(x.ausente_h),
    engajado_h: r2(x.engajado_h), alocado_h: r2(x.alocado_h) }));
}

// ------------------------------------------------------------
// o simulador
// ------------------------------------------------------------
export interface Chamada { nome: string; args: Record<string, unknown> }
type Resposta = unknown | { _status: number; corpo: unknown };

export class Simulador {
  /** todas as chamadas de função (rpc), na ordem */
  readonly chamadas: Chamada[] = [];
  /** as tabelas, que o teste pode mudar antes de abrir a tela */
  readonly tabelas: Record<string, Linha[]> = structuredClone(demo.tabelas);
  readonly rpc = structuredClone(demo.rpc);
  /** os erros do console e da página (o teste termina conferindo que não houve) */
  readonly erros: string[] = [];
  private respostas = new Map<string, (args: Record<string, unknown>) => Resposta>();
  private ignorados: RegExp[] = [];
  private seq = 0;

  constructor(readonly page: Page) {}

  /** as escritas (as funções que recebem p jsonb) com esse nome, na ordem */
  escritas(nome: string): Record<string, any>[] {
    return this.chamadas.filter(c => c.nome === nome && 'p' in c.args).map(c => c.args.p as Record<string, any>);
  }

  /** espera a n-ésima escrita com esse nome chegar (a primeira, sem n) e devolve ela */
  async escrita(nome: string, n = 1): Promise<Record<string, any>> {
    await expect.poll(() => this.escritas(nome).length, { message: `esperando ${nome}` }).toBeGreaterThanOrEqual(n);
    return this.escritas(nome)[n - 1];
  }

  /** troca a resposta de uma função (para simular recusa, erro, conflito) */
  responder(nome: string, fn: (args: Record<string, unknown>) => Resposta) { this.respostas.set(nome, fn); }

  /** erros do console que o teste espera (um login recusado, por exemplo) */
  ignorar(rx: RegExp) { this.ignorados.push(rx); }

  novoId(): string { return `00000000-0000-4000-8000-${String(++this.seq).padStart(12, '0')}`; }

  registrarErro(texto: string) {
    if (!this.ignorados.some(rx => rx.test(texto))) this.erros.push(texto);
  }

  private funcao(nome: string, a: Record<string, any>): Resposta {
    const propria = this.respostas.get(nome);
    if (propria) return propria(a);
    switch (nome) {
      case 'conta_ativa': return demo.sessao.conta_ativa;
      case 'papeis_atuais': return demo.sessao.papeis;
      case 'pj_carteira': return this.rpc.pj_carteira;
      case 'pj_plano_dados': return this.rpc.pj_plano_dados[a.p_plano] ?? { status: 'nao_encontrado' };
      case 'pj_indicadores': return this.rpc.pj_indicadores[a.p_plano] ?? { status: 'nao_encontrado' };
      case 'pj_evm_serie': return this.rpc.pj_evm_serie[a.p_plano] ?? { status: 'nao_encontrado' };
      case 'posso_editar_atividade': return this.rpc.posso_editar_atividade[a.p_id] ?? false;
      case 'pj_config_ler': return this.rpc.pj_config_ler;
      case 'pj_config_salvar': return this.salvarConfig(a.p as Linha);
      case 'pj_carga': return carga(a as never, this.rpc.pj_config_ler);
      case 'notificacoes_marcar_lidas':
        for (const n of this.tabelas.notificacoes) if ((a.p_ids as number[]).includes(n.id as number)) n.lida = true;
        return null;
      case 'pj_plano_abrir': return this.abrirPlano(a.p as Record<string, unknown>);
      // algumas escritas mudam o que a tela relê, como o banco faria
      case 'atividade_editar': return this.editarCartao(a.p as Linha);
      case 'atividade_comentar': return this.comentar(a.p as Linha);
      case 'pj_horas_salvar': return this.salvarHoras(a.p as Linha);
      case 'pj_plano_salvar': return this.salvarPlano(a.p as Linha);
      case 'pj_horas_decidir': return this.decidirHoras(a.p as Linha);
    }
    if ('p' in a) return { status: 'ok', id: (a.p as Linha)?.id ?? this.novoId() };
    return { _status: 404, corpo: { code: 'PGRST202', message: `Could not find the function public.${nome} (simulador)` } };
  }

  private agora() { return AGORA.toISOString(); }

  private editarCartao(p: Linha) {
    const c = this.tabelas.atividades_quadro.find(x => x.id === p.id);
    if (!c) return { status: 'nao_encontrado' };
    for (const [k, v] of Object.entries(p)) if (k !== 'id') c[k] = v;
    c.atualizado_em = this.agora();
    return { status: 'ok', id: c.id };
  }

  /** como o banco: só o que veio muda, e quem salvou fica marcado */
  private salvarConfig(p: Linha) {
    const c = this.rpc.pj_config_ler;
    if (!c.pode_editar) return { status: 'sem_permissao', detalhe: 'A configuração é de admin, da liderança e do PMO.' };
    const n = (v: unknown) => (v === null || v === '' ? null : Number(String(v).replace(',', '.')));
    for (const k of ['horas_fte', 'capacidade_padrao_h', 'horas_dia', 'taxa_padrao', 'sprint_semanas']) if (k in p) c[k] = n(p[k]);
    if ('sprint_inicio' in p) c.sprint_inicio = p.sprint_inicio;
    if ('moeda' in p) c.moeda = String(p.moeda).trim().toUpperCase();
    if ('url_base' in p) c.url_base = String(p.url_base).trim().replace(/\/+$/, '');
    Object.assign(c, { atualizado_em: this.agora(), atualizado_por: demo.usuario.registro });
    return { status: 'ok' };
  }

  private comentar(p: Linha) {
    const id = this.novoId();
    this.tabelas.atividade_comentarios.push({ id, atividade_id: p.atividade_id, registro: demo.usuario.registro, corpo: p.corpo,
      mencionados: p.mencionados ?? [], criado_em: this.agora(), editado_em: null });
    return { status: 'ok', id };
  }

  /** a cadência e o lançamento de horas mudam o plano que a tela relê (e a carteira); o resto só fica registrado */
  private salvarPlano(p: Linha) {
    const d = this.rpc.pj_plano_dados[String(p.id)] as { plano: Linha } | undefined;
    if (!d) return { status: 'nao_encontrado' };
    const e = this.rpc.pj_carteira.find(x => x.plano_id === p.id);
    for (const k of ['sprint_semanas', 'sprint_inicio', 'lanca_horas']) {
      if (!(k in p)) continue;
      d.plano[k] = p[k] === '' ? null : p[k];
      if (e && k === 'lanca_horas') e.lanca_horas = p[k];
    }
    return { status: 'ok', id: p.id };
  }

  private salvarHoras(p: Linha) {
    const h = p.id ? this.tabelas.pj_horas.find(x => x.id === p.id) : undefined;
    const plano = (this.rpc.pj_plano_dados[String(p.plano_id)] as { plano: Linha } | undefined)?.plano;
    if (!h && plano && !plano.lanca_horas) {
      return { status: 'sem_horas', detalhe: 'Este plano não lança horas: o acompanhamento dele é por sprint. Quem gere o plano liga as horas nos ajustes.' };
    }
    if (h) { Object.assign(h, p, { estado: 'enviado', motivo: null, atualizado_em: this.agora() }); return { status: 'ok', id: h.id }; }
    const id = this.novoId();
    this.tabelas.pj_horas.push({ id, plano_id: p.plano_id, atividade_id: p.atividade_id ?? null, registro: demo.usuario.registro,
      data: p.data ?? demo.hoje, horas: p.horas, categoria: p.categoria ?? 'desenvolvimento', descricao: p.descricao ?? null,
      estado: 'enviado', motivo: null, decidido_em: null, decidido_por: null, criado_em: this.agora(), atualizado_em: this.agora() });
    return { status: 'ok', id };
  }

  private decidirHoras(p: Linha) {
    const ids = (p.ids as string[]) ?? [];
    for (const h of this.tabelas.pj_horas) {
      if (!ids.includes(h.id as string)) continue;
      Object.assign(h, { estado: p.estado, motivo: p.motivo ?? null, decidido_por: demo.usuario.registro, decidido_em: this.agora() });
    }
    return { status: 'ok', n: ids.length };
  }

  /** abrir um plano: o que existe devolve o id; o que não existe nasce vazio, como no banco */
  private abrirPlano(p: Record<string, unknown>) {
    const e = this.rpc.pj_carteira.find(x => x.codigo === String(p.codigo ?? '').toUpperCase());
    if (!e) return { status: 'nao_encontrado' };
    if (e.plano_id) return { status: 'ok', id: e.plano_id, criado: false };
    const id = this.novoId();
    const modelo = structuredClone(this.rpc.pj_plano_dados[planoId('TRB-5')]) as Linha & { plano: Linha };
    modelo.plano = { ...modelo.plano, id, trabalho_id: e.id, codigo: e.codigo, nome: e.nome, inicio: demo.hoje, fim_alvo: null,
      data_status: null, saude: 'nao_iniciado', saude_texto: null, linha_base_ativa: 0,
      trabalho: { ...(modelo.plano.trabalho as Linha), id: e.id, codigo: e.codigo, referencia: e.nome } };
    Object.assign(modelo, { itens: [], relacoes: [], externos: [], alocacoes: [], engajamentos: [], linhas_base: [], linha_base: [],
      riscos_abertos: 0, horas_pendentes: 0 });
    modelo.quadros = [{ id: this.novoId(), plano_id: id, nome: 'Por status', tipo: 'status', config: {}, ordem: 1, colunas: [], cartoes: [] }];
    this.rpc.pj_plano_dados[id] = modelo;
    this.rpc.pj_indicadores[id] = { ...this.rpc.pj_indicadores[planoId('TRB-5')], tarefas: 0, concluidas: 0, progresso: 0, proximos_marcos: [] };
    this.rpc.pj_evm_serie[id] = { status: 'ok', serie: [] };
    Object.assign(e, { plano_id: id, saude: 'nao_iniciado', inicio: demo.hoje });
    return { status: 'ok', id, criado: true };
  }

  private tabela(nome: string): Linha[] | null {
    if (nome === 'perfis') return [demo.sessao.perfil];
    if (nome === 'membros') return demo.sessao.membros;
    if (nome === 'grupos') return demo.sessao.grupos;
    if (nome === 'atividades') return this.tabelas.atividades_quadro;
    return this.tabelas[nome] ?? null;
  }

  async atender(route: Route, req: Request) {
    const url = new URL(req.url());
    const cors = {
      'access-control-allow-origin': req.headers().origin ?? '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
      'access-control-expose-headers': 'content-range',
    };
    const json = (corpo: unknown, status = 200) =>
      route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(corpo) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });

    const caminho = url.pathname;
    // auth
    if (caminho.startsWith('/auth/v1/')) {
      if (caminho === '/auth/v1/token') {
        const corpo = req.postDataJSON() ?? {};
        if (url.searchParams.get('grant_type') === 'password' && (corpo.email !== demo.usuario.email || corpo.password !== SENHA)) {
          return json({ code: 'invalid_credentials', error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' }, 400);
        }
        return json(sessao());
      }
      if (caminho === '/auth/v1/user') return json(sessao().user);
      if (caminho === '/auth/v1/logout') return route.fulfill({ status: 204, headers: cors });
      return json({ msg: 'não simulado' }, 404);
    }
    // funções
    const rpc = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(caminho);
    if (rpc) {
      const args = (req.postDataJSON() ?? {}) as Record<string, unknown>;
      this.chamadas.push({ nome: rpc[1], args });
      const r = this.funcao(rpc[1], args);
      if (r && typeof r === 'object' && '_status' in r) {
        const { _status, corpo } = r as { _status: number; corpo?: unknown };
        return json(corpo ?? null, _status);
      }
      return json(r ?? null);
    }
    // tabelas
    const tab = /^\/rest\/v1\/([a-z0-9_]+)$/.exec(caminho);
    if (tab && req.method() === 'GET') {
      const linhas = this.tabela(tab[1]);
      if (!linhas) return json({ code: 'PGRST205', message: `Could not find the table public.${tab[1]} (simulador)` }, 404);
      const r = filtrar(linhas, url.searchParams);
      if ((req.headers().accept ?? '').includes('vnd.pgrst.object')) {
        if (r.length !== 1) return json({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }, 406);
        return json(r[0]);
      }
      return json(r);
    }
    return json({ message: `o simulador não atende ${req.method()} ${caminho}` }, 405);
  }
}

export interface Opcoes {
  /** entrar já com a sessão (o padrão) ou começar na tela de login */
  sessao?: boolean;
  tema?: 'escuro' | 'claro';
}

/** Prepara a página: o relógio, a sessão, o tema e o Supabase de mentira. */
export async function preparar(page: Page, op: Opcoes = {}): Promise<Simulador> {
  const sim = new Simulador(page);
  await page.clock.setFixedTime(AGORA);
  await page.addInitScript(({ s, tema }) => {
    // só na primeira carga: depois de sair, o teste quer ver a tela de login
    if (!sessionStorage.getItem('e2e.preparado')) {
      sessionStorage.setItem('e2e.preparado', '1');
      if (s) localStorage.setItem('nd.projects.auth', JSON.stringify(s));
      localStorage.setItem('nd.tema', tema);
    }
  }, { s: op.sessao === false ? null : sessao(), tema: op.tema ?? 'escuro' });
  await page.route(`${SUPABASE}/**`, (route, req) => sim.atender(route, req));
  page.on('console', m => { if (m.type() === 'error') sim.registrarErro(m.text()); });
  page.on('pageerror', e => sim.registrarErro(String(e)));
  return sim;
}
