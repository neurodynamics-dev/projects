/* A sprint, a unidade de tempo da equipe. Os planos do Projects são
   tocados por gente com pouca disponibilidade, e acompanhar em horas não
   funciona: o cronograma se mede em sprints (em geral de duas semanas).
   A cadência é a da equipe (a Configuração) ou a do plano (os ajustes
   dele): quantas semanas a sprint dura e o dia em que a sprint 1
   começou, para a numeração bater com a da equipe. As contas são as de
   pj_sprint_de() no banco.

   Por dentro, o cronograma continua em dias úteis: as dependências, os
   feriados e as folgas são contas de dias. A sprint é como a duração se
   mostra e se digita: numa sprint de duas semanas, com cinco dias úteis
   em cada uma, 1,5 sprint são 15 dias úteis. */

import { type Dia, dia, iso } from './datas';

export interface Cadencia {
  /** quantas semanas a sprint dura (1 a 8) */
  semanas: number;
  /** o primeiro dia da sprint 1 */
  inicio: Dia;
}

/** duas semanas, desde segunda, 05/01/2026 (o padrão de pj_config) */
export const CADENCIA_PADRAO: Readonly<Cadencia> = { semanas: 2, inicio: dia('2026-01-05') };

interface ComCadencia { sprint_semanas?: number | null; sprint_inicio?: string | null }

/** A cadência que vale, campo a campo como pj_sprint_cadencia(): a do
    plano, se ele tem; senão, a da equipe; senão, a padrão. */
export function cadenciaDe(plano?: ComCadencia | null, equipe?: ComCadencia | null): Cadencia {
  const s = Number(plano?.sprint_semanas ?? equipe?.sprint_semanas ?? CADENCIA_PADRAO.semanas);
  const i = plano?.sprint_inicio || equipe?.sprint_inicio;
  return {
    semanas: Number.isInteger(s) && s >= 1 && s <= 8 ? s : CADENCIA_PADRAO.semanas,
    inicio: i ? dia(i) : CADENCIA_PADRAO.inicio,
  };
}

const corridos = (c: Cadencia) => 7 * c.semanas;

/** O número da sprint de um dia. A 1 começa no início da cadência; antes dela vêm a 0, a -1… */
export function sprintDe(c: Cadencia, d: Dia): number {
  return Math.floor((d - c.inicio) / corridos(c)) + 1;
}

/** O primeiro dia (corrido) da sprint n. */
export function inicioDaSprint(c: Cadencia, n: number): Dia {
  return c.inicio + (n - 1) * corridos(c);
}

/** O último dia (corrido) da sprint n. */
export function fimDaSprint(c: Cadencia, n: number): Dia {
  return c.inicio + n * corridos(c) - 1;
}

/** 'S24' */
export function rotuloSprint(n: number): string {
  return `S${n}`;
}

const diaMes = (d: Dia) => { const s = iso(d); return `${s.slice(8, 10)}/${s.slice(5, 7)}`; };

/** O período da sprint n, do primeiro ao último dia (corrido): '07/12 a 20/12'. */
export function periodoDaSprint(c: Cadencia, n: number): string {
  return `${diaMes(inicioDaSprint(c, n))} a ${diaMes(fimDaSprint(c, n))}`;
}

/** As sprints de um intervalo: 'S24', ou 'S24–S26' quando passa de uma. */
export function rotuloSprints(a: number | null | undefined, b: number | null | undefined): string {
  const x = a ?? b, y = b ?? a;
  if (x === null || x === undefined || y === null || y === undefined) return '';
  return x === y ? rotuloSprint(x) : `${rotuloSprint(Math.min(x, y))}–${rotuloSprint(Math.max(x, y))}`;
}

/** Os dias úteis de uma sprint do plano: as semanas vezes os dias úteis da
    semana. É a régua para converter durações; os feriados não entram. */
export function diasPorSprint(c: Cadencia, diasUteisSemana: number): number {
  const n = Number.isFinite(diasUteisSemana) ? Math.round(diasUteisSemana) : 5;
  return c.semanas * Math.min(7, Math.max(1, n));
}

const fmt = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/** Dias úteis em sprints, como número para mostrar: 15 numa sprint de 10 → '1,5'. Até duas casas. */
export function numeroSprints(diasUteis: number, porSprint: number): string {
  return fmt.format(diasUteis / porSprint);
}

/** A duração por extenso: '0,5 sprint', '1,5 sprint', '2 sprints' (abaixo de 2, no singular).
    Até duas casas; um desvio pede uma ('casas'). */
export function textoSprints(diasUteis: number, porSprint: number, casas = 2): string {
  const f = casas === 2 ? fmt : new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas });
  const n = Number((diasUteis / porSprint).toFixed(casas));
  return `${f.format(n)} ${Math.abs(n) < 2 ? 'sprint' : 'sprints'}`;
}

/** Um desvio em sprints, com uma casa e sinal: '+0,4 sprint', '−1,5 sprint',
    '0 sprint'. O que não chega a 0,1 sprint fica '+<0,1 sprint', para não
    parecer zero. Sem 'sinal', só o tamanho: '0,4 sprint'. */
export function desvioEmSprints(dias: number, porSprint: number, sinal = true): string {
  const t = textoSprints(Math.abs(dias), porSprint, 1);
  const texto = dias !== 0 && t.startsWith('0 ') ? '<0,1 sprint' : t;
  return sinal && dias !== 0 ? `${dias > 0 ? '+' : '−'}${texto}` : texto;
}

/** O desvio do término previsto: '+0,4 sprint da linha de base' ou 'Na linha de base'. */
export function desvioDaLinhaDeBase(diasUteis: number, porSprint: number): string {
  return diasUteis === 0 ? 'Na linha de base' : `${desvioEmSprints(diasUteis, porSprint)} da linha de base`;
}

/** Dias úteis por extenso: '1 dia útil', '15 dias úteis'. */
export function textoDiasUteis(diasUteis: number): string {
  return `${fmt.format(diasUteis)} ${Math.abs(diasUteis) < 2 ? 'dia útil' : 'dias úteis'}`;
}

/** Lê uma duração digitada e devolve os dias úteis (inteiros), ou null.
    O número sozinho é em sprints ('1,5', '2 sprints', '1s'); com d, em
    dias úteis ('3d', '3 dias'); com sem, em semanas ('1 sem'). */
export function lerDuracao(texto: string, porSprint: number, porSemana = porSprint / 2): number | null {
  const t = texto.trim().toLowerCase().replace(/\s+/g, ' ');
  const m = /^(\d+(?:[.,]\d+)?|[.,]\d+) ?(s|sprints?|d|dias?(?: úteis| uteis| útil| util)?|du|sem|semanas?)?$/.exec(t);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  const u = m[2] ?? 's';
  const fator = u.startsWith('d') ? 1 : u.startsWith('sem') ? porSemana : porSprint;
  return Math.round(n * fator);
}

/** A coluna de um cartão no quadro por sprint, como pj_sprint_do_cartao()
    no banco: a sprint em que a tarefa começa; a que já devia ter começado e
    não terminou fica na sprint atual; a concluída fica na atual se terminou
    nela, e sai do quadro ('feitas') se terminou antes. */
export function sprintDoCartao(c: Cadencia, hoje: Dia, inicio: Dia | null, fim: Dia | null, concluida: boolean): number | 'feitas' {
  const atual = sprintDe(c, hoje);
  if (concluida) return fim !== null && sprintDe(c, fim) < atual ? 'feitas' : atual;
  return Math.max(inicio === null ? atual : sprintDe(c, inicio), atual);
}

/** As sprints em que a tarefa tem trabalho, da que começa à que termina
    (para filtrar pela sprint). A que não terminou não fica para trás: o
    que sobrou dela conta da sprint atual em diante. */
export function sprintsDaTarefa(c: Cadencia, hoje: Dia, inicio: Dia, fim: Dia, concluida: boolean): { de: number; ate: number } {
  const de = sprintDe(c, inicio), ate = sprintDe(c, Math.max(inicio, fim));
  if (concluida) return { de, ate };
  const atual = sprintDe(c, hoje);
  return { de: Math.max(de, atual), ate: Math.max(ate, atual) };
}
