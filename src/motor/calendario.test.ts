import { describe, expect, it } from 'vitest';
import { Calendario } from './calendario';
import { dia, diaSemana, hoje, inicioSemana, iso, semanaIso } from './datas';

const FERIADOS = [
  { inicio: '2026-04-03', nome: 'Sexta-feira Santa' },
  { inicio: '2026-04-21', nome: 'Tiradentes' },
  { inicio: '2026-12-24', fim: '2026-12-25', nome: 'Natal' },
];

describe('datas', () => {
  it('converte ida e volta', () => {
    for (const d of ['1999-12-31', '2026-03-02', '2028-02-29']) expect(iso(dia(d))).toBe(d);
  });
  it('dia da semana ISO', () => {
    expect(diaSemana(dia('2026-03-02'))).toBe(1); // segunda
    expect(diaSemana(dia('2026-03-08'))).toBe(7); // domingo
    expect(iso(inicioSemana(dia('2026-03-08')))).toBe('2026-03-02');
  });
  it('semana ISO', () => {
    expect(semanaIso(dia('2026-01-01'))).toBe(1);
    expect(semanaIso(dia('2026-12-31'))).toBe(53);
  });
  it('hoje no fuso de São Paulo', () => {
    // 02:00 UTC do dia 5 ainda é dia 4 em São Paulo
    expect(iso(hoje(new Date('2026-12-05T02:00:00Z')))).toBe('2026-12-04');
  });
});

describe('calendário', () => {
  const cal = new Calendario({ feriados: FERIADOS });

  it('segunda a sexta, fora os feriados', () => {
    expect(cal.util(dia('2026-03-06'))).toBe(true);
    expect(cal.util(dia('2026-03-07'))).toBe(false);
    expect(cal.util(dia('2026-04-03'))).toBe(false);
    expect(cal.nome(dia('2026-04-21'))).toBe('Tiradentes');
    expect(cal.util(dia('2026-12-25'))).toBe(false);
  });

  it('conta dias úteis como pj_n_dias_uteis', () => {
    expect(cal.contar(dia('2026-03-02'), dia('2026-03-13'))).toBe(10);
    expect(cal.contar(dia('2026-03-07'), dia('2026-03-08'))).toBe(0);
    expect(cal.contar(dia('2026-03-13'), dia('2026-03-02'))).toBe(0);
    expect(cal.contar(dia('2026-03-30'), dia('2026-04-10'))).toBe(9); // Sexta-feira Santa
  });

  it('fim de uma tarefa de n dias', () => {
    expect(iso(cal.fimDe(dia('2026-03-02'), 5))).toBe('2026-03-06');
    expect(iso(cal.fimDe(dia('2026-03-06'), 2))).toBe('2026-03-09');
    expect(iso(cal.fimDe(dia('2026-04-02'), 2))).toBe('2026-04-06');
    expect(iso(cal.fimDe(dia('2026-03-07'), 1))).toBe('2026-03-09'); // começa no sábado: vai para segunda
  });

  it('fronteiras de início e de fim', () => {
    expect(cal.indiceInicio(dia('2026-03-07'))).toBe(cal.indiceInicio(dia('2026-03-09')));
    expect(cal.indiceFim(dia('2026-03-07'))).toBe(cal.indiceFim(dia('2026-03-06')));
    expect(cal.indiceFim(dia('2026-03-06'))).toBe(cal.indiceInicio(dia('2026-03-09')));
    expect(iso(cal.proximoUtil(dia('2026-04-03')))).toBe('2026-04-06');
    expect(iso(cal.anteriorUtil(dia('2026-04-05')))).toBe('2026-04-02');
  });

  it('anda para trás e para frente além da âncora', () => {
    expect(cal.contar(dia('2020-01-06'), dia('2020-01-10'))).toBe(5);
    expect(cal.contar(dia('2031-03-03'), dia('2031-03-07'))).toBe(5);
    const i = cal.indiceInicio(dia('2020-01-06'));
    expect(iso(cal.diaDoIndice(i))).toBe('2020-01-06');
    expect(iso(cal.diaDoIndice(i + 5))).toBe('2020-01-13');
    expect(iso(cal.somar(dia('2026-03-09'), -1))).toBe('2026-03-06');
  });

  it('exceções vencem a semana e os feriados', () => {
    const c = new Calendario({
      feriados: FERIADOS,
      excecoes: [{ data: '2026-03-07', util: true }, { data: '2026-03-09', util: false }, { data: '2026-04-03', util: true }],
    });
    expect(c.util(dia('2026-03-07'))).toBe(true);
    expect(c.util(dia('2026-03-09'))).toBe(false);
    expect(c.util(dia('2026-04-03'))).toBe(true);
    expect(c.contar(dia('2026-03-02'), dia('2026-03-13'))).toBe(10);
  });

  it('semana própria e sem feriados', () => {
    const seis = new Calendario({ diasUteis: [1, 2, 3, 4, 5, 6] });
    expect(seis.contar(dia('2026-03-02'), dia('2026-03-08'))).toBe(6);
    const semFeriado = new Calendario({ feriados: FERIADOS, usarFeriados: false });
    expect(semFeriado.util(dia('2026-04-21'))).toBe(true);
    const vazio = new Calendario({ diasUteis: [] });
    expect(vazio.diasPorSemana()).toBe(5);
  });
});
