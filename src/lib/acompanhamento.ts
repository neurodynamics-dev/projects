/* O acompanhamento por sprint: o que a sprint tem a entregar e o que já
   entregou, as entregas das últimas sprints e a previsão de término pelo
   ritmo delas, ao lado da previsão do cronograma. As definições são as de
   pj_indicadores no banco (o retrato que o relatório de status guarda):
   entrega é a tarefa concluída (marcos e fases não contam); "pendente" é
   a tarefa aberta que termina na sprint ou antes dela, as atrasadas
   inclusive.

   A previsão pelo ritmo é a das equipes ágeis: em vez de perguntar a cada
   pessoa quanto falta, sorteia o futuro a partir das entregas que de fato
   aconteceram (Monte Carlo). Com poucas sprints de histórico, não há
   previsão: é melhor não dizer nada do que inventar um número. */

import { type Dia, dia } from '../motor/datas';
import { type Cadencia, fimDaSprint, inicioDaSprint, sprintDe } from '../motor/sprints';
import type { Item } from './tipos';
import type { PlanoCalculado } from './plano';

export interface TarefaDoPlano {
  id: string;
  codigo: string;
  titulo: string;
  marco: boolean;
  concluida: boolean;
  /** já começou (tem início real) */
  comecou: boolean;
  /** o início calculado (o real, se começou) */
  inicio: Dia;
  /** o término calculado */
  fim: Dia;
  /** quando foi entregue: o fim real da concluída (ou o término, se faltar) */
  entrega: Dia | null;
}

/** As tarefas do plano (as folhas, sem as fases) como o acompanhamento as vê. */
export function tarefasDoPlano(pc: PlanoCalculado): TarefaDoPlano[] {
  const r: TarefaDoPlano[] = [];
  for (const no of pc.arvore.lista) {
    const it: Item = no.item.cartao;
    const c = pc.resultado.itens.get(it.id);
    if (!c || no.filhos.length || it.tipo === 'fase') continue;
    const concluida = it.status === 'concluida';
    r.push({
      id: it.id, codigo: it.codigo, titulo: it.titulo, marco: it.tipo === 'marco', concluida, comecou: !!it.inicio_real,
      inicio: dia(it.inicio_real ?? c.inicio), fim: dia(c.prazo), entrega: concluida ? dia(it.fim_real ?? c.prazo) : null,
    });
  }
  return r;
}

export interface ResumoSprint {
  numero: number;
  inicio: Dia;
  fim: Dia;
  /** as tarefas concluídas na sprint */
  entregues: TarefaDoPlano[];
  /** as tarefas abertas que terminam na sprint ou antes (as atrasadas inclusive), pelo término */
  pendentes: TarefaDoPlano[];
  /** das pendentes, as que já passaram do término */
  atrasadas: TarefaDoPlano[];
  /** as que começaram e não terminaram */
  emAndamento: TarefaDoPlano[];
  /** os marcos abertos da sprint, pela data */
  marcos: TarefaDoPlano[];
}

/** A sprint n do plano, vista no dia hoje. */
export function resumoDaSprint(c: Cadencia, hoje: Dia, n: number, tarefas: TarefaDoPlano[]): ResumoSprint {
  const inicio = inicioDaSprint(c, n), fim = fimDaSprint(c, n);
  const trabalho = tarefas.filter(t => !t.marco);
  const pendentes = trabalho.filter(t => !t.concluida && t.fim <= fim).sort((a, b) => a.fim - b.fim || (a.codigo < b.codigo ? -1 : 1));
  return {
    numero: n, inicio, fim,
    entregues: trabalho.filter(t => t.concluida && t.entrega !== null && t.entrega >= inicio && t.entrega <= fim),
    pendentes,
    atrasadas: pendentes.filter(t => t.fim < hoje),
    emAndamento: trabalho.filter(t => t.comecou && !t.concluida),
    marcos: tarefas.filter(t => t.marco && !t.concluida && t.fim >= inicio && t.fim <= fim).sort((a, b) => a.fim - b.fim),
  };
}

export interface Entrega { numero: number; entregues: number }

/** As entregas das últimas `quantas` sprints, até a atual, desde a primeira
    sprint com trabalho (o começo do plano ou a primeira entrega). */
export function entregasPorSprint(c: Cadencia, atual: number, tarefas: TarefaDoPlano[], quantas = 6): Entrega[] {
  const datas = tarefas.flatMap(t => (t.entrega !== null ? [t.inicio, t.entrega] : [t.inicio]));
  const primeira = datas.length ? sprintDe(c, Math.min(...datas)) : atual;
  const de = Math.min(atual, Math.max(atual - quantas + 1, primeira));
  const r: Entrega[] = [];
  for (let n = de; n <= atual; n++) {
    r.push({ numero: n, entregues: tarefas.filter(t => !t.marco && t.concluida && t.entrega !== null && sprintDe(c, t.entrega) === n).length });
  }
  return r;
}

/** Um gerador de números com semente (mulberry32): a mesma previsão a cada vez que a tela desenha. */
function sorteio(semente: number) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PrevisaoRitmo {
  /** quantas sprints, contando a atual, em metade das simulações */
  p50: number;
  /** e em 85 % delas (a previsão para assumir compromisso) */
  p85: number;
  /** a média de entregas por sprint no histórico */
  media: number;
}

/** O mínimo de sprints fechadas para prever pelo ritmo. */
export const MINIMO_HISTORICO = 3;

/**
 * Quantas sprints faltam para entregar `restantes` tarefas, sorteando, para
 * cada sprint futura, as entregas de uma sprint passada (Monte Carlo). A
 * sprint atual conta como a primeira. null quando o histórico é curto
 * demais ou não teve entrega nenhuma.
 */
export function previsaoPorRitmo(historico: number[], restantes: number, rodadas = 2000, semente = 2026): PrevisaoRitmo | null {
  if (historico.length < MINIMO_HISTORICO || !historico.some(x => x > 0)) return null;
  const media = historico.reduce((t, x) => t + x, 0) / historico.length;
  if (restantes <= 0) return { p50: 0, p85: 0, media };
  const rnd = sorteio(semente);
  const k: number[] = [];
  for (let r = 0; r < rodadas; r++) {
    let falta = restantes, n = 0;
    while (falta > 0 && n < 1000) { falta -= historico[Math.floor(rnd() * historico.length)]; n++; }
    k.push(n);
  }
  k.sort((a, b) => a - b);
  return { p50: k[Math.ceil(rodadas * 0.5) - 1], p85: k[Math.ceil(rodadas * 0.85) - 1], media };
}
