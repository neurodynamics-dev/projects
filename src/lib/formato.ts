/* Números, datas e horas no jeito brasileiro (vírgula decimal, dd/mm). */

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const partes = (iso: string) => ({ a: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)), d: Number(iso.slice(8, 10)) });

/** '2026-03-02' → '02/03/2026' */
export function dataBr(iso: string | null | undefined): string {
  if (!iso) return '';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** '2026-03-02' → '02/03/26' (tabelas densas) */
export function dataCurta(iso: string | null | undefined): string {
  if (!iso) return '';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`;
}

/** '2026-03-02' → '2 mar 2026' (ou '2 mar' se for do ano de referência) */
export function dataMedia(iso: string | null | undefined, anoRef?: number): string {
  if (!iso) return '';
  const { a, m, d } = partes(iso);
  return a === anoRef ? `${d} ${MESES[m - 1]}` : `${d} ${MESES[m - 1]} ${a}`;
}

/** '2026-03-02' → 'seg' */
export function diaDaSemana(iso: string): string {
  const { a, m, d } = partes(iso);
  return DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
}

export const nomeMes = (m: number) => MESES[m - 1];

const nf = new Map<string, Intl.NumberFormat>();
function fmt(min: number, max: number): Intl.NumberFormat {
  const k = `${min}:${max}`;
  let f = nf.get(k);
  if (!f) { f = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max }); nf.set(k, f); }
  return f;
}

/** 1234.5 → '1.234,5' */
export function num(v: number | null | undefined, casas = 1, minimo = 0): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '';
  return fmt(minimo, casas).format(v);
}

/** 12.5 → '12,5 h' */
export function horas(v: number | null | undefined, casas = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '';
  return `${num(v, casas)} h`;
}

/** 45.25 → '45%' */
export function pct(v: number | null | undefined, casas = 0): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '';
  return `${num(v, casas)}%`;
}

/** índice (SPI, CPI): sempre duas casas */
export function indice(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '';
  return fmt(2, 2).format(v);
}

export function moeda(v: number | null | undefined, codigo = 'BRL'): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '';
  try {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: codigo, maximumFractionDigits: 0 }).format(v);
  } catch {
    return `${codigo} ${num(v, 0)}`;
  }
}

/** duração em dias úteis: 1 → '1 dia', 0 → 'marco' não; só o número e a unidade */
export function dias(n: number | null | undefined): string {
  if (n === null || n === undefined) return '';
  return `${num(n, 1)} ${Math.abs(n) === 1 ? 'dia' : 'dias'}`;
}

/** '2026-03-02T15:04:00Z' → 'há 3 min', 'ontem', '2 mar' */
export function relativo(ts: string | null | undefined, agora = Date.now()): string {
  if (!ts) return '';
  const t = Date.parse(ts);
  if (!Number.isFinite(t)) return '';
  const s = Math.round((agora - t) / 1000);
  if (s < 45) return 'agora';
  const min = Math.round(s / 60);
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  if (d === 1) return 'ontem';
  if (d < 7) return `há ${d} dias`;
  const iso = new Date(t).toISOString().slice(0, 10);
  return dataMedia(iso, new Date(agora).getUTCFullYear());
}

/** data e hora local: '02/03/2026 15:04' */
export function dataHora(ts: string | null | undefined): string {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
}

/** iniciais para o avatar: 'Ana Souza Lima' → 'AL' */
export function iniciais(nome: string | null | undefined): string {
  const p = String(nome ?? '').trim().split(/\s+/).filter(Boolean);
  if (!p.length) return '?';
  return ((p[0][0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

/** 'Ana Souza Lima' → 'Ana Lima' (o nome curto do SOMA) */
export function nomeCurto(nome: string | null | undefined): string {
  const p = String(nome ?? '').trim().split(/\s+/).filter(Boolean);
  return p.length > 2 ? `${p[0]} ${p[p.length - 1]}` : p.join(' ');
}

/** lê '12,5' ou '12.5' */
export function lerNumero(s: string): number | null {
  const t = s.trim().replace(/\s/g, '');
  if (!t) return null;
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) ? n : null;
}
