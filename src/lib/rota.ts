/* O roteador: o caminho mora no hash (#/p/NEB/gantt), como no SOMA, para
   o GitHub Pages servir um index.html só e os links das notificações
   (https://projects.neurodynamics.dev/#/...) abrirem direto na tela. */

import { useSyncExternalStore } from 'react';

function ler(): string {
  const h = window.location.hash.replace(/^#/, '');
  if (!h || h === '/') return '/';
  // um hash que não é rota (o retorno de um login, uma âncora) cai no início
  if (!h.startsWith('/')) return '/';
  return h.replace(/\/+$/, '') || '/';
}

function assinar(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

/** o caminho atual, sem o '#', sem a barra do fim e sem a consulta */
export function useCaminho(): string {
  const c = useSyncExternalStore(assinar, ler, () => '/');
  return c.split('?')[0];
}

/** a consulta do hash (#/p/NEB/gantt?item=...) */
export function useConsulta(): URLSearchParams {
  const c = useSyncExternalStore(assinar, ler, () => '/');
  return new URLSearchParams(c.includes('?') ? c.slice(c.indexOf('?') + 1) : '');
}

export function ir(caminho: string, op: { substituir?: boolean } = {}) {
  const alvo = '#' + (caminho.startsWith('/') ? caminho : `/${caminho}`);
  if (op.substituir) {
    window.history.replaceState(null, '', alvo);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = alvo;
  }
}

/** Casa '/p/:codigo/gantt' com '/p/NEB/gantt' → { codigo: 'NEB' }. */
export function casar(padrao: string, caminho: string): Record<string, string> | null {
  const a = padrao.split('/').filter(Boolean);
  const b = caminho.split('/').filter(Boolean);
  const curinga = a[a.length - 1] === '*';
  if (curinga ? b.length < a.length - 1 : a.length !== b.length) return null;
  const r: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '*') { r['*'] = b.slice(i).join('/'); break; }
    if (a[i].startsWith(':')) {
      try { r[a[i].slice(1)] = decodeURIComponent(b[i]); } catch { r[a[i].slice(1)] = b[i]; }
    } else if (a[i] !== b[i]) return null;
  }
  return r;
}

/** As rotas que existem no Projects (o resto do hash é do portal). */
const ROTAS_PROJECTS = /^\/(?:$|p\/|t\/|r\/|minhas\b|horas\b|carga\b|pessoas\/)/;

/** Um href de notificação ou de referência: decide se abre aqui ou fora. */
export function destino(href: string, origemProjects: string): { interno: string } | { externo: string } {
  if (href.startsWith('#/')) {
    const c = href.slice(1);
    // o cartão do quadro do SOMA abre na página da tarefa daqui
    const cartao = /^\/atividades\/card\/([A-Za-z0-9-]+)/.exec(c);
    if (cartao) return { interno: `/t/${cartao[1].toUpperCase()}` };
    // o resto do portal (#/arquivos, #/studio...) abre no SOMA
    return ROTAS_PROJECTS.test(c) ? { interno: c } : { externo: href };
  }
  try {
    const u = new URL(href);
    const o = new URL(origemProjects);
    if (u.host === o.host || u.host === window.location.host) {
      const h = u.hash.replace(/^#/, '');
      return { interno: h.startsWith('/') ? h : '/' };
    }
  } catch { /* não é URL: abre como veio */ }
  return { externo: href };
}
