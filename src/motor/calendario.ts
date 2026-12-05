/* O calendário de trabalho de um plano, com as mesmas regras de
   pj_dias_uteis() no banco: um dia é útil se uma exceção do plano diz
   que é; senão, se cai num dos dias úteis da semana do plano e não é
   feriado da equipe (quando o plano usa os feriados).

   O cronograma conta em dias úteis. Cada dia útil ganha um índice
   inteiro, e as contas de duração, defasagem e folga viram somas de
   inteiros. Os índices são "fronteiras": o índice i é o começo do dia
   útil i, que é também o fim do dia útil i - 1. Uma tarefa de 3 dias
   que começa em i ocupa i, i+1 e i+2 e termina na fronteira i+3. */

import { type Dia, dia, diaSemana } from './datas';

export interface Feriado { inicio: string; fim?: string | null; nome?: string | null }
export interface Excecao { data: string; util: boolean; nome?: string | null }

export interface DefCalendario {
  /** dias úteis da semana, ISO (1 = segunda … 7 = domingo). Padrão: segunda a sexta. */
  diasUteis?: number[] | null;
  usarFeriados?: boolean | null;
  feriados?: Feriado[];
  excecoes?: Excecao[];
}

const PASSO = 370;            // quantos dias se varre por vez
const LIMITE_VARREDURA = 40;  // ~40 anos sem um dia útil: o calendário está quebrado

export class Calendario {
  private readonly semana: boolean[] = new Array(8).fill(false);
  private readonly folgas = new Set<Dia>();
  private readonly excecoes = new Map<Dia, boolean>();
  private readonly nomes = new Map<Dia, string>();
  /** dias úteis já varridos, em ordem; uteis[0] tem o índice base */
  private uteis: Dia[] = [];
  private base = 0;
  private de: Dia;
  private ate: Dia;

  constructor(def: DefCalendario = {}, ancora: Dia = dia('2026-01-01')) {
    const dias = def.diasUteis && def.diasUteis.length ? def.diasUteis : [1, 2, 3, 4, 5];
    for (const d of dias) if (d >= 1 && d <= 7) this.semana[d] = true;
    if (def.usarFeriados !== false) {
      for (const f of def.feriados ?? []) {
        const a = dia(f.inicio), b = f.fim ? dia(f.fim) : a;
        for (let d = a; d <= b && d - a < 400; d++) {
          this.folgas.add(d);
          if (f.nome) this.nomes.set(d, f.nome);
        }
      }
    }
    for (const e of def.excecoes ?? []) {
      const d = dia(e.data);
      this.excecoes.set(d, !!e.util);
      if (e.nome) this.nomes.set(d, e.nome);
    }
    this.de = ancora;
    this.ate = ancora - 1;
  }

  /** O dia é útil? */
  util(d: Dia): boolean {
    const e = this.excecoes.get(d);
    if (e !== undefined) return e;
    return this.semana[diaSemana(d)] && !this.folgas.has(d);
  }

  /** O nome do feriado ou da exceção, se houver. */
  nome(d: Dia): string | undefined {
    return this.nomes.get(d);
  }

  /** O índice do primeiro dia útil a partir de d (inclusive): a fronteira de início de d. */
  indiceInicio(d: Dia): number {
    this.cobrir(d);
    let p = limiteInferior(this.uteis, d);
    for (let n = 0; p >= this.uteis.length; n++) {
      if (n > LIMITE_VARREDURA) throw new Error('calendário sem dias úteis');
      this.estenderFrente(this.ate + PASSO);
      p = limiteInferior(this.uteis, d);
    }
    return this.base + p;
  }

  /** A fronteira de fim de d: o índice do último dia útil até d (inclusive), mais 1. */
  indiceFim(d: Dia): number {
    this.cobrir(d);
    let p = limiteSuperior(this.uteis, d) - 1;
    for (let n = 0; p < 0; n++) {
      if (n > LIMITE_VARREDURA) throw new Error('calendário sem dias úteis');
      this.estenderTras(this.de - PASSO);
      p = limiteSuperior(this.uteis, d) - 1;
    }
    return this.base + p + 1;
  }

  /** O dia útil de índice i. */
  diaDoIndice(i: number): Dia {
    for (let n = 0; i < this.base; n++) {
      if (n > LIMITE_VARREDURA) throw new Error('calendário sem dias úteis');
      this.estenderTras(this.de - PASSO);
    }
    for (let n = 0; i - this.base >= this.uteis.length; n++) {
      if (n > LIMITE_VARREDURA) throw new Error('calendário sem dias úteis');
      this.estenderFrente(this.ate + PASSO);
    }
    return this.uteis[i - this.base];
  }

  /** Quantos dias úteis há em [de, ate], inclusive (0 se ate < de). Como pj_n_dias_uteis. */
  contar(de: Dia, ate: Dia): number {
    if (ate < de) return 0;
    return Math.max(0, this.indiceFim(ate) - this.indiceInicio(de));
  }

  proximoUtil(d: Dia): Dia {
    return this.diaDoIndice(this.indiceInicio(d));
  }

  anteriorUtil(d: Dia): Dia {
    return this.diaDoIndice(this.indiceFim(d) - 1);
  }

  /** O fim de uma tarefa de n dias úteis que começa em d (n ≥ 1). */
  fimDe(inicio: Dia, n: number): Dia {
    return this.diaDoIndice(this.indiceInicio(inicio) + Math.max(1, n) - 1);
  }

  /** Soma n dias úteis a partir de d (n pode ser negativo). */
  somar(d: Dia, n: number): Dia {
    return this.diaDoIndice(this.indiceInicio(d) + n);
  }

  /** Quantos dias úteis a semana do plano tem (sem contar feriados). */
  diasPorSemana(): number {
    return this.semana.filter(Boolean).length || 5;
  }

  private cobrir(d: Dia) {
    if (d > this.ate) this.estenderFrente(d + PASSO);
    if (d < this.de) this.estenderTras(d - PASSO);
  }

  private estenderFrente(novoAte: Dia) {
    for (let d = this.ate + 1; d <= novoAte; d++) if (this.util(d)) this.uteis.push(d);
    this.ate = Math.max(this.ate, novoAte);
  }

  private estenderTras(novoDe: Dia) {
    const novos: Dia[] = [];
    for (let d = novoDe; d < this.de; d++) if (this.util(d)) novos.push(d);
    if (novos.length) {
      this.uteis = novos.concat(this.uteis);
      this.base -= novos.length;
    }
    this.de = Math.min(this.de, novoDe);
  }
}

/** primeira posição com v[p] >= x */
function limiteInferior(v: number[], x: number): number {
  let lo = 0, hi = v.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (v[m] < x) lo = m + 1; else hi = m;
  }
  return lo;
}

/** primeira posição com v[p] > x */
function limiteSuperior(v: number[], x: number): number {
  let lo = 0, hi = v.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (v[m] <= x) lo = m + 1; else hi = m;
  }
  return lo;
}
