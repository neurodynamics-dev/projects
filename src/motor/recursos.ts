/* Recursos: a carga de cada pessoa dia a dia, as superalocações e o
   nivelamento (atrasar tarefas até a carga caber na capacidade).

   A conta da carga é a mesma de pj_carga_base() no banco: uma alocação
   de u FTE põe u × horas do dia do plano em cada dia útil da tarefa; se
   a alocação tem o trabalho em horas, ele se divide pelos dias úteis. */

import { Calendario } from './calendario';
import { calcularCronograma, type ItemExterno, type ItemPlano, type Ligacao, type OpcoesCronograma,
  type ResultadoCronograma } from './cronograma';
import { type Dia, iso } from './datas';

export interface Alocacao {
  atividadeId: string;
  registro: number;
  /** FTE (1 = tempo integral) */
  unidades: number;
  /** trabalho fixo em horas (opcional): vence as unidades */
  trabalhoH?: number | null;
}

/** As horas por dia de uma alocação numa tarefa de d dias úteis. */
export function horasPorDia(a: Alocacao, duracao: number, horasDia: number): number {
  if (a.trabalhoH != null) return duracao > 0 ? a.trabalhoH / duracao : 0;
  return a.unidades * horasDia;
}

/** Carga (horas) por pessoa e dia, a partir do cronograma calculado. */
export function cargaDoPlano(
  calc: ResultadoCronograma,
  alocacoes: Alocacao[],
  horasDia: number,
  filtro?: (id: string) => boolean,
): Map<number, Map<Dia, number>> {
  const cal = calc.calendario;
  const carga = new Map<number, Map<Dia, number>>();
  for (const a of alocacoes) {
    const c = calc.itens.get(a.atividadeId);
    if (!c || c.resumo || c.duracao <= 0) continue;
    if (filtro && !filtro(a.atividadeId)) continue;
    const h = horasPorDia(a, c.cf - c.ce, horasDia);
    if (!(h > 0)) continue;
    let m = carga.get(a.registro);
    if (!m) carga.set(a.registro, (m = new Map()));
    for (let i = c.ce; i < c.cf; i++) {
      const d = cal.diaDoIndice(i);
      m.set(d, (m.get(d) ?? 0) + h);
    }
  }
  return carga;
}

export interface Superalocacao { registro: number; dia: Dia; carga: number; capacidade: number }

/** Os dias em que a carga passa da capacidade (com 1 % de tolerância). */
export function superalocacoes(
  carga: Map<number, Map<Dia, number>>,
  capacidade: (registro: number, d: Dia) => number,
): Superalocacao[] {
  const r: Superalocacao[] = [];
  for (const [reg, dias] of carga) {
    for (const [d, h] of dias) {
      const cap = capacidade(reg, d);
      if (h > cap * 1.01 + 1e-6) r.push({ registro: reg, dia: d, carga: h, capacidade: cap });
    }
  }
  return r.sort((a, b) => a.dia - b.dia || a.registro - b.registro);
}

/** Agrupa a carga em semanas (segunda) ou meses, para o mapa de calor. */
export function agrupar(dias: Map<Dia, number>, passo: (d: Dia) => Dia): Map<Dia, number> {
  const r = new Map<Dia, number>();
  for (const [d, h] of dias) {
    const k = passo(d);
    r.set(k, (r.get(k) ?? 0) + h);
  }
  return r;
}

export interface EntradaNivelamento {
  itens: ItemPlano[];
  ligacoes: Ligacao[];
  externos?: ItemExterno[];
  opcoes: OpcoesCronograma;
  calendario: Calendario;
  alocacoes: Alocacao[];
  horasDia: number;
  /** horas disponíveis da pessoa no dia (já sem ausências e sem a carga de outros planos, se for o caso) */
  capacidade: (registro: number, d: Dia) => number;
  /** maior primeiro (urgente > alta > média > baixa) */
  prioridade?: (id: string) => number;
  /** só atrasa dentro da folga total (não empurra o fim do plano) */
  dentroDaFolga?: boolean;
  /** até onde procurar espaço, em dias úteis depois do fim do plano */
  horizonte?: number;
}

export interface ResultadoNivelamento {
  /** id → o novo início mínimo ('AAAA-MM-DD') das tarefas atrasadas */
  inicioMinimo: Map<string, string>;
  /** id → dias úteis de atraso em relação ao cronograma sem nivelamento */
  atraso: Map<string, number>;
  /** tarefas que continuam superalocadas (não cabem, ou não podem andar) */
  naoResolvidas: string[];
  antes: ResultadoCronograma;
  depois: ResultadoCronograma;
}

/**
 * Nivelamento por atraso, como o "Nivelar agora" do MS Project: varre os
 * dias em ordem; no primeiro dia em que uma pessoa passa da capacidade,
 * atrasa a tarefa de menor prioridade (e, no empate, a de mais folga e a
 * que começa por último) até o primeiro ponto em que ela cabe. Repete com
 * o cronograma recalculado (as sucessoras andam junto). Não mexe em
 * tarefa manual, começada, concluída ou com data obrigatória (deve
 * iniciar/terminar em).
 */
export function nivelar(e: EntradaNivelamento): ResultadoNivelamento {
  const cal = e.calendario;
  const prio = e.prioridade ?? (() => 0);
  const horizonte = e.horizonte ?? 520;
  const base = new Map(e.itens.map(i => [i.id, i]));
  const minimo = new Map<string, number>(); // id → índice de início mínimo
  const ignorados = new Set<string>();       // registro:dia sem solução
  const porTarefa = new Map<string, Alocacao[]>();
  for (const a of e.alocacoes) {
    if (!porTarefa.has(a.atividadeId)) porTarefa.set(a.atividadeId, []);
    porTarefa.get(a.atividadeId)!.push(a);
  }
  const movel = (id: string) => {
    const i = base.get(id);
    if (!i || i.modo === 'manual' || i.inicioReal || i.fimReal || (i.progresso ?? 0) > 0) return false;
    const r = i.restricao ?? 'asap';
    return r !== 'mso' && r !== 'mfo';
  };

  const calcular = () => calcularCronograma(
    e.itens.map(i => minimo.has(i.id) ? { ...i, inicioMinimo: iso(cal.diaDoIndice(minimo.get(i.id)!)) } : i),
    e.ligacoes, cal, e.opcoes, e.externos ?? []);

  const antes = calcular();
  let atual = antes;
  for (let volta = 0; volta < 4000; volta++) {
    // a carga atual, por pessoa e índice de dia útil, com quem está em cada dia
    const carga = new Map<number, Map<number, { h: number; ids: string[] }>>();
    for (const [id, als] of porTarefa) {
      const c = atual.itens.get(id);
      if (!c || c.resumo || c.cf <= c.ce) continue;
      const it = base.get(id);
      if (it?.fimReal) continue;
      for (const a of als) {
        const h = horasPorDia(a, c.cf - c.ce, e.horasDia);
        if (!(h > 0)) continue;
        let m = carga.get(a.registro);
        if (!m) carga.set(a.registro, (m = new Map()));
        for (let i = c.ce; i < c.cf; i++) {
          const x = m.get(i) ?? { h: 0, ids: [] };
          x.h += h; x.ids.push(id);
          m.set(i, x);
        }
      }
    }
    // o primeiro conflito
    let conflito: { reg: number; i: number; ids: string[] } | null = null;
    for (const [reg, m] of carga) {
      for (const [i, x] of m) {
        if (ignorados.has(`${reg}:${i}`)) continue;
        if (x.h <= e.capacidade(reg, cal.diaDoIndice(i)) * 1.01 + 1e-6) continue;
        if (!conflito || i < conflito.i || (i === conflito.i && reg < conflito.reg)) conflito = { reg, i, ids: x.ids };
      }
    }
    if (!conflito) break;

    // quem anda: a de menor prioridade, depois a de mais folga, depois a que começa por último
    const candidatas = [...new Set(conflito.ids)].filter(movel)
      .filter(id => !e.dentroDaFolga || (atual.itens.get(id)!.folgaTotal > 0))
      .sort((a, b) => {
        const ca = atual.itens.get(a)!, cb = atual.itens.get(b)!;
        return prio(a) - prio(b) || cb.folgaTotal - ca.folgaTotal || cb.ce - ca.ce || (a < b ? 1 : -1);
      });
    if (candidatas.length < 1 || (candidatas.length === 1 && new Set(conflito.ids).size === 1)) {
      // sozinha não cabe, ou ninguém pode andar: fica como está
      ignorados.add(`${conflito.reg}:${conflito.i}`);
      continue;
    }
    const vitima = candidatas[0];
    const c = atual.itens.get(vitima)!;
    const d = c.cf - c.ce;
    const als = porTarefa.get(vitima)!;
    // o primeiro início em que ela cabe, com a carga dos outros
    const cabe = (s: number) => {
      for (let i = s; i < s + d; i++) {
        for (const a of als) {
          const outros = (carga.get(a.registro)?.get(i)?.h ?? 0) - (i >= c.ce && i < c.cf ? horasPorDia(a, d, e.horasDia) : 0);
          if (outros + horasPorDia(a, d, e.horasDia) > e.capacidade(a.registro, cal.diaDoIndice(i)) * 1.01 + 1e-6) return false;
        }
      }
      return true;
    };
    let s = c.ce + 1;
    const ate = atual.fimIndice + horizonte;
    while (s <= ate && !cabe(s)) s++;
    if (s > ate || (e.dentroDaFolga && s - c.ce > c.folgaTotal)) {
      ignorados.add(`${conflito.reg}:${conflito.i}`);
      continue;
    }
    minimo.set(vitima, s);
    atual = calcular();
  }

  const inicioMinimo = new Map<string, string>();
  const atraso = new Map<string, number>();
  for (const [id, s] of minimo) {
    const a = antes.itens.get(id), b = atual.itens.get(id);
    if (!a || !b || b.ce <= a.ce) continue;
    inicioMinimo.set(id, iso(cal.diaDoIndice(s)));
    atraso.set(id, b.ce - a.ce);
  }
  // o que ainda passa da capacidade no fim
  const restantes = superalocacoes(cargaDoPlano(atual, e.alocacoes, e.horasDia, id => !base.get(id)?.fimReal), e.capacidade);
  const ainda = new Set<string>();
  if (restantes.length) {
    for (const s of restantes) {
      for (const [id, als] of porTarefa) {
        const c = atual.itens.get(id);
        if (!c || !als.some(a => a.registro === s.registro)) continue;
        const i = cal.indiceInicio(s.dia);
        if (i >= c.ce && i < c.cf) ainda.add(id);
      }
    }
  }
  return { inicioMinimo, atraso, naoResolvidas: [...ainda], antes, depois: atual };
}

export const PESO_PRIORIDADE: Record<string, number> = { urgente: 4, alta: 3, media: 2, baixa: 1 };
