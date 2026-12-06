import { describe, expect, it } from 'vitest';
import { dia } from '../motor/datas';
import { cadenciaDe } from '../motor/sprints';
import { entregasPorSprint, MINIMO_HISTORICO, previsaoPorRitmo, resumoDaSprint, type TarefaDoPlano } from './acompanhamento';

const c = cadenciaDe(null, { sprint_semanas: 2, sprint_inicio: '2026-01-05' });
const hoje = dia('2026-12-04');   // S24, de 23/11 a 06/12

let seq = 0;
type Dados = Omit<Partial<TarefaDoPlano>, 'inicio' | 'fim' | 'entrega'> & { inicio: string; fim: string; entrega?: string };
const t = (o: Dados): TarefaDoPlano => ({
  id: `t${++seq}`, codigo: `EQU-${seq}`, titulo: `Tarefa ${seq}`, marco: false, concluida: !!o.entrega, comecou: !!o.comecou || !!o.entrega,
  ...o, inicio: dia(o.inicio), fim: dia(o.fim), entrega: o.entrega ? dia(o.entrega) : null,
});

const tarefas = [
  t({ inicio: '2026-10-05', fim: '2026-10-15', entrega: '2026-10-15' }),   // S21
  t({ inicio: '2026-10-16', fim: '2026-10-23', entrega: '2026-10-23' }),   // S21
  t({ inicio: '2026-10-26', fim: '2026-11-18', entrega: '2026-11-18' }),   // S23
  t({ inicio: '2026-11-03', fim: '2026-11-10', entrega: '2026-11-25' }),   // terminou atrasada, na S24
  t({ inicio: '2026-11-12', fim: '2026-12-03', comecou: true }),           // atrasada, aberta
  t({ inicio: '2026-10-26', fim: '2026-12-08', comecou: true }),           // termina na S25
  t({ inicio: '2026-12-01', fim: '2026-12-04' }),                          // termina hoje: pendente, não atrasada
  t({ inicio: '2026-12-09', fim: '2026-12-16' }),
  { ...t({ inicio: '2026-12-02', fim: '2026-12-02' }), marco: true },      // um marco da sprint
  { ...t({ inicio: '2026-10-23', fim: '2026-10-23', entrega: '2026-10-23' }), marco: true },
];

describe('a sprint', () => {
  const s = resumoDaSprint(c, hoje, 24, tarefas);
  it('as datas', () => {
    expect([s.inicio, s.fim]).toEqual([dia('2026-11-23'), dia('2026-12-06')]);
  });
  it('entregues: as tarefas concluídas nela (o marco não conta)', () => {
    expect(s.entregues.map(x => x.codigo)).toEqual([tarefas[3].codigo]);
  });
  it('pendentes: as abertas que terminam nela ou antes; atrasadas, as que já passaram', () => {
    expect(s.pendentes.map(x => x.codigo)).toEqual([tarefas[4].codigo, tarefas[6].codigo]);
    expect(s.atrasadas.map(x => x.codigo)).toEqual([tarefas[4].codigo]);
  });
  it('em andamento e os marcos', () => {
    expect(s.emAndamento.map(x => x.codigo)).toEqual([tarefas[4].codigo, tarefas[5].codigo]);
    expect(s.marcos.map(x => x.codigo)).toEqual([tarefas[8].codigo]);
  });
});

describe('as entregas por sprint', () => {
  it('desde a primeira sprint com trabalho, até a atual', () => {
    expect(entregasPorSprint(c, 24, tarefas)).toEqual([
      { numero: 20, entregues: 0 }, { numero: 21, entregues: 2 }, { numero: 22, entregues: 0 },
      { numero: 23, entregues: 1 }, { numero: 24, entregues: 1 },
    ]);
  });
  it('no máximo as últimas seis', () => {
    expect(entregasPorSprint(c, 30, tarefas).map(e => e.numero)).toEqual([25, 26, 27, 28, 29, 30]);
  });
  it('o plano que ainda não começou tem só a sprint atual', () => {
    expect(entregasPorSprint(c, 24, [t({ inicio: '2027-02-01', fim: '2027-02-12' })])).toEqual([{ numero: 24, entregues: 0 }]);
  });
});

describe('a previsão pelo ritmo (Monte Carlo)', () => {
  it('sem histórico bastante, ou sem entrega nenhuma, não prevê', () => {
    expect(previsaoPorRitmo([2, 1], 5)).toBeNull();
    expect(previsaoPorRitmo([0, 0, 0], 5)).toBeNull();
    expect(MINIMO_HISTORICO).toBe(3);
  });
  it('um ritmo constante dá a conta exata', () => {
    expect(previsaoPorRitmo([2, 2, 2], 7)).toEqual({ p50: 4, p85: 4, media: 2 });
    expect(previsaoPorRitmo([2, 2, 2], 0)).toEqual({ p50: 0, p85: 0, media: 2 });
  });
  it('o ritmo irregular pede mais sprints para ter 85 % de confiança', () => {
    const p = previsaoPorRitmo([0, 2, 0, 3, 1], 6)!;
    expect(p.media).toBeCloseTo(1.2);
    expect(p.p50).toBeGreaterThanOrEqual(4);
    expect(p.p85).toBeGreaterThan(p.p50);
    // a mesma semente, a mesma previsão
    expect(previsaoPorRitmo([0, 2, 0, 3, 1], 6)).toEqual(p);
  });
});
