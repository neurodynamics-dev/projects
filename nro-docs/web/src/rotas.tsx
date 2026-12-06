import { createRootRouteWithContext, createRoute, createRouter, Link } from '@tanstack/react-router';
import type { QueryClient } from '@tanstack/react-query';
import { Casca } from './casca/Casca';
import { Inicio } from './telas/Inicio';
import { Acervo } from './telas/Acervo';
import { Documento } from './telas/Documento';
import { Exportar } from './telas/Exportar';
import { Pedidos } from './telas/Pedidos';
import { NovoPedido } from './telas/NovoPedido';
import { Ordens } from './telas/Ordens';
import { Ordem } from './telas/Ordem';
import { Qualidade } from './telas/Qualidade';
import { Projeto } from './telas/Projeto';
import { Avisos } from './telas/Avisos';
import { Validar } from './telas/Validar';
import { EmBreve } from './telas/EmBreve';
import { Autorizacoes, NovaPasta, Pasta, Pastas } from './telas/Midia';
import { Vazio } from './ui/base';
import type { Estado, Finalidade, Natureza } from './dominio/tipos';
import { ORDEM_NATUREZAS } from './dominio/estados';

/* As rotas do Docs. O estado da tela que vale a pena compartilhar
   (natureza, filtros, aba, revisão) mora na URL. */

const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : typeof v === 'string' ? [v] : undefined);
const um = <T extends string>(v: unknown, validos: readonly T[]) => (validos.includes(v as T) ? (v as T) : undefined);

export type BuscaAcervo = { natureza?: Natureza; q?: string; espaco?: string[]; estado?: Estado[]; dono?: string[]; subtipo?: string[]; sel?: string };
export const ABAS_ITEM = ['documento', 'revisoes', 'ligacoes', 'ciencia', 'atividade'] as const;
export type AbaItem = (typeof ABAS_ITEM)[number];
export const ABAS_QUALIDADE = ['painel', 'rnc', 'capa', 'copias', 'revisoes'] as const;
export type AbaQualidade = (typeof ABAS_QUALIDADE)[number];

const raiz = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Casca,
  notFoundComponent: () => (
    <Vazio
      glyph="404"
      titulo="Endereço inexistente."
      acao={
        <Link className="btn ghost" to="/acervo">
          Acervo
        </Link>
      }
    />
  ),
});

const inicio = createRoute({ getParentRoute: () => raiz, path: '/', component: Inicio });

export const rotaAcervo = createRoute({
  getParentRoute: () => raiz,
  path: '/acervo',
  validateSearch: (s: Record<string, unknown>): BuscaAcervo => {
    const r: BuscaAcervo = {};
    const natureza = um(s.natureza, ORDEM_NATUREZAS);
    if (natureza) r.natureza = natureza;
    const q = texto(s.q);
    if (q) r.q = q;
    for (const k of ['espaco', 'estado', 'dono', 'subtipo'] as const) {
      const l = lista(s[k]);
      if (l?.length) (r as Record<string, unknown>)[k] = l;
    }
    const sel = texto(s.sel);
    if (sel) r.sel = sel;
    return r;
  },
  component: Acervo,
});

export const rotaItem = createRoute({
  getParentRoute: () => raiz,
  path: '/acervo/$codigo',
  validateSearch: (s: Record<string, unknown>): { aba?: AbaItem } => {
    const aba = um(s.aba, ABAS_ITEM);
    return aba ? { aba } : {};
  },
  component: Documento,
});

export const rotaExportar = createRoute({
  getParentRoute: () => raiz,
  path: '/acervo/$codigo/copia',
  validateSearch: (s: Record<string, unknown>): { rev?: string; fin?: Finalidade } => {
    const r: { rev?: string; fin?: Finalidade } = {};
    const rev = texto(s.rev);
    if (rev) r.rev = rev;
    const fin = um(s.fin, ['consulta', 'controlada', 'externa'] as const);
    if (fin) r.fin = fin;
    return r;
  },
  component: Exportar,
});

export const rotaPedidos = createRoute({
  getParentRoute: () => raiz,
  path: '/mudancas/pedidos',
  validateSearch: (s: Record<string, unknown>): { sel?: string } => {
    const sel = texto(s.sel);
    return sel ? { sel } : {};
  },
  component: Pedidos,
});

export const rotaNovoPedido = createRoute({
  getParentRoute: () => raiz,
  path: '/mudancas/pedidos/novo',
  validateSearch: (s: Record<string, unknown>): { item?: string } => {
    const item = texto(s.item);
    return item ? { item } : {};
  },
  component: NovoPedido,
});

const ordens = createRoute({ getParentRoute: () => raiz, path: '/mudancas/ordens', component: Ordens });
export const rotaOrdem = createRoute({ getParentRoute: () => raiz, path: '/mudancas/ordens/$codigo', component: Ordem });
const desvios = createRoute({ getParentRoute: () => raiz, path: '/mudancas/desvios', component: () => <EmBreve pagina="desvios" /> });

export const rotaQualidade = createRoute({
  getParentRoute: () => raiz,
  path: '/qualidade',
  validateSearch: (s: Record<string, unknown>): { aba?: AbaQualidade } => {
    const aba = um(s.aba, ABAS_QUALIDADE);
    return aba ? { aba } : {};
  },
  component: Qualidade,
});

export const rotaProjeto = createRoute({ getParentRoute: () => raiz, path: '/projetos/$id', component: Projeto });

export const rotaAvisos = createRoute({
  getParentRoute: () => raiz,
  path: '/avisos',
  validateSearch: (s: Record<string, unknown>): { id?: string } => {
    const id = texto(s.id);
    return id ? { id } : {};
  },
  component: Avisos,
});

const buscaValidar = (s: Record<string, unknown>): { k?: string } => {
  const k = texto(s.k);
  return k ? { k } : {};
};
const validarVazio = createRoute({ getParentRoute: () => raiz, path: '/validar', validateSearch: buscaValidar, component: Validar });
export const rotaValidar = createRoute({ getParentRoute: () => raiz, path: '/validar/$verificador', validateSearch: buscaValidar, component: Validar });
const pastas = createRoute({ getParentRoute: () => raiz, path: '/midia', component: Pastas });
const novaPasta = createRoute({ getParentRoute: () => raiz, path: '/midia/nova', component: NovaPasta });
export const rotaAutorizacoes = createRoute({
  getParentRoute: () => raiz,
  path: '/midia/autorizacoes',
  /* q: a busca já preenchida (uma pessoa ou um termo, vindo da pasta) */
  validateSearch: (s: Record<string, unknown>): { q?: string } => {
    const q = texto(s.q);
    return q ? { q } : {};
  },
  component: Autorizacoes,
});
export const rotaPasta = createRoute({ getParentRoute: () => raiz, path: '/midia/$id', component: Pasta });
export const rotaGestao = createRoute({ getParentRoute: () => raiz, path: '/gestao/$pagina', component: () => <EmBreve /> });

const arvore = raiz.addChildren([inicio, rotaAcervo, rotaItem, rotaExportar, rotaPedidos, rotaNovoPedido, ordens, rotaOrdem, desvios, rotaQualidade, rotaProjeto, rotaAvisos, pastas, novaPasta, rotaAutorizacoes, rotaPasta, validarVazio, rotaValidar, rotaGestao]);

export function criarRouter(queryClient: QueryClient) {
  return createRouter({ routeTree: arvore, context: { queryClient }, defaultPreload: 'intent', scrollRestoration: true });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof criarRouter>;
  }
}
