/* Datas como números inteiros de dia (dias desde 1970-01-01, em UTC).
   O cronograma é feito de dias, não de instantes: com inteiros não há
   fuso nem horário de verão para errar uma conta. O banco guarda date;
   aqui, 'AAAA-MM-DD' entra e sai. */

export type Dia = number;

const MS_DIA = 86_400_000;

/** 'AAAA-MM-DD' → número do dia. Aceita também um timestamp ISO (usa a data). */
export function dia(iso: string): Dia {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) throw new Error(`data inválida: ${iso}`);
  return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / MS_DIA);
}

/** número do dia → 'AAAA-MM-DD' */
export function iso(d: Dia): string {
  return new Date(d * MS_DIA).toISOString().slice(0, 10);
}

export function diaOuNulo(v: string | null | undefined): Dia | null {
  return v ? dia(v) : null;
}

/** Dia da semana ISO: 1 = segunda … 7 = domingo. 1970-01-01 foi uma quinta. */
export function diaSemana(d: Dia): number {
  return (((d + 3) % 7) + 7) % 7 + 1;
}

/** Segunda-feira da semana do dia (como date_trunc('week') do Postgres). */
export function inicioSemana(d: Dia): Dia {
  return d - (diaSemana(d) - 1);
}

export function inicioMes(d: Dia): Dia {
  const x = new Date(d * MS_DIA);
  return Math.floor(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1) / MS_DIA);
}

export function somarMeses(d: Dia, n: number): Dia {
  const x = new Date(d * MS_DIA);
  return Math.floor(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1) / MS_DIA);
}

export function partes(d: Dia): { ano: number; mes: number; dia: number } {
  const x = new Date(d * MS_DIA);
  return { ano: x.getUTCFullYear(), mes: x.getUTCMonth() + 1, dia: x.getUTCDate() };
}

/** Hoje no fuso da equipe (America/Sao_Paulo), como pj_hoje() no banco. */
export function hoje(agora: Date = new Date()): Dia {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(agora);
  return dia(p);
}

/** Semana ISO 8601 (para rótulos de escala). */
export function semanaIso(d: Dia): number {
  const quinta = d - diaSemana(d) + 4;
  const { ano } = partes(quinta);
  const primeiro = Math.floor(Date.UTC(ano, 0, 1) / MS_DIA);
  return Math.floor((quinta - primeiro) / 7) + 1;
}
