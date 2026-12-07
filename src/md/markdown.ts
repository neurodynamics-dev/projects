/* Markdown como o GitHub (e como o portal, que lê os mesmos textos):
   CommonMark + tabelas, riscado, links soltos, quebra de linha que vale,
   listas de tarefas clicáveis, @Nome que vira menção e os códigos do
   SOMA (EQU-14, TRB-5, NRO-PES-007, EXT-3, RSK-2…) que viram link.

   Seguro por construção: o HTML digitado não passa (html: false), os
   links só são http(s), mailto ou rotas do app (#/…), e a saída ainda
   passa pelo DOMPurify. As convenções são as do portal (2.17.0): o que
   se escreve num lugar se lê igual no outro. */

import DOMPurify from 'dompurify';
import MarkdownIt from 'markdown-it';
import type { MarkdownIt as Md, StateCore, Token } from 'markdown-it';

export interface Pessoa { registro: number; nome: string }

export interface Referencia { href: string; titulo?: string; classe?: string }

export interface OpcoesMd {
  pessoas?: Pessoa[];
  /** o registro de quem lê: a menção a si mesmo ganha destaque */
  eu?: number | null;
  /** transforma um código em link; null deixa como texto (COVID-19 continua texto) */
  codigo?: (cod: string) => Referencia | null;
  hrefPessoa?: (registro: number) => string;
  /** as caixas das listas de tarefas ficam clicáveis */
  tarefasEditaveis?: boolean;
}

interface Env extends OpcoesMd {
  _rxMencao?: RegExp | null;
  _alvos?: Map<string, Pessoa>;
  [chave: string]: unknown;
}

/** O código de qualquer coisa do SOMA: documentos NRO-XXX-000(-n) e o padrão PREFIXO-número. */
export const RX_CODIGO = /(?<![\p{L}\p{N}\-/#.])(NRO-[A-Z]{3}-\d{3}(?:-\d+)?|[A-Z][A-Z0-9]{1,15}-\d+)(?![\p{L}\p{N}-])/gu;

/** O nome curto de quem se menciona: o primeiro e o último (como no portal). */
export function rotuloMencao(p: Pick<Pessoa, 'nome'>): string {
  const ps = String(p?.nome || '').split(/\s+/).filter(Boolean);
  return ps.length > 1 ? `${ps[0]} ${ps[ps.length - 1]}` : (ps[0] || '');
}

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function preparar(env: Env) {
  if (env._rxMencao !== undefined) return;
  const alvos = new Map<string, Pessoa>();
  for (const p of env.pessoas ?? []) {
    if (!p?.nome) continue;
    for (const r of new Set([p.nome.trim(), rotuloMencao(p)])) if (r && !alvos.has(r)) alvos.set(r, p);
  }
  env._alvos = alvos;
  const nomes = [...alvos.keys()].sort((a, b) => b.length - a.length).map(escRe);
  env._rxMencao = nomes.length ? new RegExp(`(?<![\\p{L}\\p{N}@])@(${nomes.join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null;
}

/** Quem é mencionado no texto (sem contar quem escreve). */
export function mencoesNoTexto(texto: string, pessoas: Pessoa[], eu?: number | null): number[] {
  const env: Env = { pessoas };
  preparar(env);
  if (!env._rxMencao) return [];
  const r = new Set<number>();
  for (const m of String(texto || '').matchAll(env._rxMencao)) {
    const p = env._alvos!.get(m[1]);
    if (p && p.registro !== eu) r.add(p.registro);
  }
  return [...r];
}

/* ---------------- as regras ---------------- */

function regraReferencias(state: StateCore) {
  const env = state.env as Env;
  preparar(env);
  for (const blk of state.tokens) {
    if (blk.type !== 'inline' || !blk.children) continue;
    let emLink = 0;
    const novos: Token[] = [];
    for (const t of blk.children) {
      if (t.type === 'link_open') emLink++;
      if (t.type === 'link_close') emLink--;
      if (t.type !== 'text' || emLink > 0) { novos.push(t); continue; }
      novos.push(...dividir(t.content, state, env));
    }
    blk.children = novos;
  }
}

function dividir(texto: string, state: StateCore, env: Env): Token[] {
  type Achado = { ini: number; fim: number; tokens: Token[] };
  const achados: Achado[] = [];
  const link = (href: string, rotulo: string, classe: string, titulo?: string): Token[] => {
    const a = new state.Token('link_open', 'a', 1);
    a.attrs = [['href', href], ['class', classe]];
    if (titulo) a.attrs.push(['title', titulo]);
    const tx = new state.Token('text', '', 0);
    tx.content = rotulo;
    return [a, tx, new state.Token('link_close', 'a', -1)];
  };
  if (env._rxMencao) {
    for (const m of texto.matchAll(env._rxMencao)) {
      const p = env._alvos!.get(m[1]);
      if (!p) continue;
      const href = env.hrefPessoa ? env.hrefPessoa(p.registro) : `#/pessoas/${p.registro}`;
      achados.push({ ini: m.index!, fim: m.index! + m[0].length,
        tokens: link(href, m[0], p.registro === env.eu ? 'mencao eu' : 'mencao', p.nome) });
    }
  }
  if (env.codigo) {
    for (const m of texto.matchAll(RX_CODIGO)) {
      const ini = m.index!, fim = ini + m[0].length;
      if (achados.some(a => ini < a.fim && fim > a.ini)) continue;
      const ref = env.codigo(m[1]);
      if (!ref) continue;
      achados.push({ ini, fim, tokens: link(ref.href, m[1], ref.classe ?? 'md-cod', ref.titulo) });
    }
  }
  if (!achados.length) {
    const t = new state.Token('text', '', 0);
    t.content = texto;
    return [t];
  }
  achados.sort((a, b) => a.ini - b.ini);
  const r: Token[] = [];
  let pos = 0;
  for (const a of achados) {
    if (a.ini > pos) { const t = new state.Token('text', '', 0); t.content = texto.slice(pos, a.ini); r.push(t); }
    r.push(...a.tokens);
    pos = a.fim;
  }
  if (pos < texto.length) { const t = new state.Token('text', '', 0); t.content = texto.slice(pos); r.push(t); }
  return r;
}

const RX_MARCA_TAREFA = /^\[([ xX])\][ \t]/;

function regraTarefas(state: StateCore) {
  const env = state.env as Env;
  const toks = state.tokens;
  const listas: Token[] = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.type === 'bullet_list_open' || t.type === 'ordered_list_open') { listas.push(t); continue; }
    if (t.type === 'bullet_list_close' || t.type === 'ordered_list_close') { listas.pop(); continue; }
    if (t.type !== 'list_item_open') continue;
    const inline = toks[i + 2];
    if (!inline || inline.type !== 'inline' || toks[i + 1]?.type !== 'paragraph_open') continue;
    const m = RX_MARCA_TAREFA.exec(inline.content);
    if (!m) continue;
    const primeiro = inline.children?.[0];
    if (!primeiro || primeiro.type !== 'text' || !RX_MARCA_TAREFA.test(primeiro.content)) continue;
    const feita = m[1] !== ' ';
    primeiro.content = primeiro.content.replace(RX_MARCA_TAREFA, '');
    inline.content = inline.content.replace(RX_MARCA_TAREFA, '');
    const caixa = new state.Token('html_inline', '', 0);
    const linha = t.map ? t.map[0] : -1;
    caixa.content = `<input type="checkbox" class="md-check" data-linha="${linha}"${feita ? ' checked' : ''}`
      + `${env.tarefasEditaveis ? '' : ' disabled'} aria-label="${feita ? 'Feita' : 'A fazer'}">`;
    inline.children!.unshift(caixa);
    t.attrJoin('class', feita ? 'tarefa feita' : 'tarefa');
    listas[listas.length - 1]?.attrJoin('class', 'tem-tarefas');
  }
}

function criar(): Md {
  const md = new MarkdownIt('default', { html: false, linkify: true, breaks: true, typographer: false });
  md.validateLink = (url: string) => /^(https?:\/\/|mailto:|#\/)/i.test(url.trim());
  md.core.ruler.after('linkify', 'nro_referencias', regraReferencias);
  md.core.ruler.after('nro_referencias', 'nro_tarefas', regraTarefas);

  // # vira h3: o h1 e o h2 são da tela (como no portal)
  const nivel = (tag: string) => `h${Math.min(6, Number(tag.slice(1)) + 2)}`;
  md.renderer.rules.heading_open = (tokens, idx) => `<${nivel(tokens[idx].tag)}>`;
  md.renderer.rules.heading_close = (tokens, idx) => `</${nivel(tokens[idx].tag)}>\n`;
  const linkPadrao = md.renderer.rules.link_open ?? ((tokens, idx, op, _env, self) => self.renderToken(tokens, idx, op));
  md.renderer.rules.link_open = (tokens, idx, op, env, self) => {
    const href = String(tokens[idx].attrGet('href') ?? '');
    if (!href.startsWith('#/')) {
      tokens[idx].attrSet('target', '_blank');
      tokens[idx].attrSet('rel', 'noopener noreferrer');
    }
    return linkPadrao(tokens, idx, op, env, self);
  };
  md.renderer.rules.table_open = () => '<div class="md-tabela"><table>\n';
  md.renderer.rules.table_close = () => '</table></div>\n';
  return md;
}

let instancia: Md | null = null;
const md = () => (instancia ??= criar());

/** Markdown → HTML seguro. */
export function renderizar(fonte: string, op: OpcoesMd = {}): string {
  const env: Env = { ...op };
  const html = md().render(String(fonte ?? '').replace(/\r\n?/g, '\n'), env as Record<PropertyKey, unknown>);
  return DOMPurify.sanitize(html, {
    ADD_ATTR: ['target', 'data-linha', 'checked', 'disabled'],
    FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'iframe'],
  });
}

/** Só o texto, sem marcação (para resumos de uma linha e para a busca). */
export function textoPuro(fonte: string, limite = 240): string {
  const t = String(fonte ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/gm, '')
    .replace(/[*_~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return t.length > limite ? `${t.slice(0, limite - 1)}…` : t;
}

/** Marca ou desmarca a tarefa da linha (0-based), como o GitHub faz ao clicar na caixa. */
export function alternarTarefa(fonte: string, linha: number): string {
  const linhas = String(fonte ?? '').replace(/\r\n?/g, '\n').split('\n');
  const l = linhas[linha];
  if (l === undefined) return fonte;
  const rx = /^(\s*(?:>\s?)*\s*(?:[-*+]|\d{1,9}[.)])\s+)\[([ xX])\]/;
  const m = rx.exec(l);
  if (!m) return fonte;
  linhas[linha] = l.replace(rx, `$1[${m[2] === ' ' ? 'x' : ' '}]`);
  return linhas.join('\n');
}

/** Quantas tarefas há no texto e quantas estão feitas ("3 de 5", como no GitHub). */
export function contarTarefas(fonte: string): { feitas: number; total: number } {
  const toks = md().parse(String(fonte ?? '').replace(/\r\n?/g, '\n'), {});
  let feitas = 0, total = 0;
  // a regra das tarefas já marcou cada item com a classe
  for (const t of toks) {
    if (t.type !== 'list_item_open') continue;
    const c = String(t.attrGet('class') ?? '');
    if (!/\btarefa\b/.test(c)) continue;
    total++;
    if (/\bfeita\b/.test(c)) feitas++;
  }
  return { feitas, total };
}

/** Os códigos citados num texto (para ligar riscos a tarefas, por exemplo). */
export function codigosNoTexto(fonte: string): string[] {
  return [...new Set([...String(fonte ?? '').matchAll(RX_CODIGO)].map(m => m[1]))];
}
