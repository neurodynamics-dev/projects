import { describe, expect, it } from 'vitest';
import { dia, iso } from './datas';
import {
  cadenciaDe, CADENCIA_PADRAO, desvioDaLinhaDeBase, desvioEmSprints, diasPorSprint, fimDaSprint, inicioDaSprint,
  lerDuracao, numeroSprints, rotuloSprints, sprintDe, sprintDoCartao, sprintsDaTarefa, textoDiasUteis, textoSprints,
} from './sprints';

const equipe = { sprint_semanas: 2, sprint_inicio: '2026-01-05' };

describe('a cadência', () => {
  it('a do plano vale mais que a da equipe, campo a campo', () => {
    expect(cadenciaDe(null, equipe)).toEqual({ semanas: 2, inicio: dia('2026-01-05') });
    expect(cadenciaDe({ sprint_semanas: 3, sprint_inicio: null }, equipe)).toEqual({ semanas: 3, inicio: dia('2026-01-05') });
    expect(cadenciaDe({ sprint_semanas: null, sprint_inicio: '2026-11-30' }, equipe)).toEqual({ semanas: 2, inicio: dia('2026-11-30') });
  });
  it('sem nada, a padrão: duas semanas desde 05/01/2026', () => {
    expect(cadenciaDe()).toEqual(CADENCIA_PADRAO);
    expect(cadenciaDe({ sprint_semanas: 12 }, null).semanas).toBe(2);
  });
});

describe('a sprint de cada dia, como pj_sprint_de() no banco', () => {
  const c = cadenciaDe(null, equipe);
  it('a 1 começa no dia da equipe e dura duas semanas corridas', () => {
    expect(sprintDe(c, dia('2026-01-05'))).toBe(1);
    expect(sprintDe(c, dia('2026-01-18'))).toBe(1);
    expect(sprintDe(c, dia('2026-01-19'))).toBe(2);
  });
  it('hoje, 04/12/2026, é a sprint 24, de 23/11 a 06/12', () => {
    expect(sprintDe(c, dia('2026-12-04'))).toBe(24);
    expect(iso(inicioDaSprint(c, 24))).toBe('2026-11-23');
    expect(iso(fimDaSprint(c, 24))).toBe('2026-12-06');
  });
  it('antes da sprint 1 vêm a 0 e as negativas', () => {
    expect(sprintDe(c, dia('2026-01-04'))).toBe(0);
    expect(sprintDe(c, dia('2025-12-22'))).toBe(0);
    expect(sprintDe(c, dia('2025-12-21'))).toBe(-1);
    expect(iso(inicioDaSprint(c, 0))).toBe('2025-12-22');
  });
  it('com outra cadência', () => {
    const tres = cadenciaDe({ sprint_semanas: 3, sprint_inicio: '2026-11-30' });
    expect(sprintDe(tres, dia('2026-12-20'))).toBe(1);
    expect(sprintDe(tres, dia('2026-12-21'))).toBe(2);
  });
});

describe('os rótulos', () => {
  it('uma sprint ou um intervalo', () => {
    expect(rotuloSprints(24, 24)).toBe('S24');
    expect(rotuloSprints(24, 26)).toBe('S24–S26');
    expect(rotuloSprints(null, 25)).toBe('S25');
    expect(rotuloSprints(null, null)).toBe('');
  });
});

describe('as durações em sprints', () => {
  const c = cadenciaDe(null, equipe);
  const por = diasPorSprint(c, 5);
  it('uma sprint de duas semanas tem 10 dias úteis; com sábado, 12', () => {
    expect(por).toBe(10);
    expect(diasPorSprint(c, 6)).toBe(12);
    expect(diasPorSprint(cadenciaDe({ sprint_semanas: 3 }), 5)).toBe(15);
  });
  it('mostra em sprints, até duas casas, no singular abaixo de 2', () => {
    expect(numeroSprints(15, por)).toBe('1,5');
    expect(numeroSprints(20, por)).toBe('2');
    expect(numeroSprints(1, 15)).toBe('0,07');
    expect(textoSprints(5, por)).toBe('0,5 sprint');
    expect(textoSprints(15, por)).toBe('1,5 sprint');
    expect(textoSprints(20, por)).toBe('2 sprints');
    // um desvio, com uma casa: o plural segue o número arredondado
    expect(textoSprints(20.6, 14, 1)).toBe('1,5 sprint');
    expect(textoSprints(19.8, 10, 1)).toBe('2 sprints');
    expect(desvioEmSprints(4, por)).toBe('+0,4 sprint');
    expect(desvioEmSprints(-15, por)).toBe('−1,5 sprint');
    expect(desvioEmSprints(0, por)).toBe('0 sprint');
    expect(desvioEmSprints(-20.6, 14, false)).toBe('1,5 sprint');
    // numa sprint de oito semanas, um dia não chega a 0,1 sprint, mas não é zero
    expect(desvioEmSprints(1, 40)).toBe('+<0,1 sprint');
    expect(desvioDaLinhaDeBase(4, por)).toBe('+0,4 sprint da linha de base');
    expect(desvioDaLinhaDeBase(0, por)).toBe('Na linha de base');
    expect(textoDiasUteis(1)).toBe('1 dia útil');
    expect(textoDiasUteis(15)).toBe('15 dias úteis');
  });
  it('lê em sprints, o padrão, ou em dias úteis e semanas', () => {
    expect(lerDuracao('1,5', por)).toBe(15);
    expect(lerDuracao('1.5', por)).toBe(15);
    expect(lerDuracao(',5', por)).toBe(5);
    expect(lerDuracao('2 sprints', por)).toBe(20);
    expect(lerDuracao('1 sprint', por)).toBe(10);
    expect(lerDuracao('1s', por)).toBe(10);
    expect(lerDuracao('3d', por)).toBe(3);
    expect(lerDuracao('3 dias úteis', por)).toBe(3);
    expect(lerDuracao(' 1 DIA ', por)).toBe(1);
    expect(lerDuracao('1 sem', por)).toBe(5);
    expect(lerDuracao('2 semanas', por, 6)).toBe(12);
    expect(lerDuracao('0', por)).toBe(0);
  });
  it('arredonda para o dia útil e recusa o que não é duração', () => {
    expect(lerDuracao('0,33', 15)).toBe(5);
    expect(lerDuracao('0,01', por)).toBe(0);
    for (const t of ['', 'abc', '-1', '1,5x', '1 mês', '1,2,3']) expect(lerDuracao(t, por)).toBeNull();
  });
});

describe('o quadro por sprint, como pj_sprint_do_cartao() no banco', () => {
  const c = cadenciaDe(null, equipe);
  const hj = dia('2026-12-04');   // S24
  it('o cartão fica na sprint em que a tarefa começa', () => {
    expect(sprintDoCartao(c, hj, dia('2027-01-04'), dia('2027-01-08'), false)).toBe(27);
    expect(sprintDoCartao(c, hj, dia('2026-11-23'), dia('2026-12-18'), false)).toBe(24);
  });
  it('a atrasada e a sem data ficam na sprint atual', () => {
    expect(sprintDoCartao(c, hj, dia('2026-10-01'), dia('2026-10-10'), false)).toBe(24);
    expect(sprintDoCartao(c, hj, null, null, false)).toBe(24);
  });
  it('a concluída antes da sprint atual sai; a concluída nesta fica', () => {
    expect(sprintDoCartao(c, hj, dia('2026-10-01'), dia('2026-11-20'), true)).toBe('feitas');
    expect(sprintDoCartao(c, hj, dia('2026-10-01'), dia('2026-11-23'), true)).toBe(24);
    expect(sprintDoCartao(c, hj, null, null, true)).toBe(24);
  });
  it('as sprints de uma tarefa: o que sobrou da atrasada conta a partir da atual', () => {
    expect(sprintsDaTarefa(c, hj, dia('2026-12-07'), dia('2027-01-08'), false)).toEqual({ de: 25, ate: 27 });
    expect(sprintsDaTarefa(c, hj, dia('2026-10-26'), dia('2026-11-13'), false)).toEqual({ de: 24, ate: 24 });
    expect(sprintsDaTarefa(c, hj, dia('2026-10-26'), dia('2026-11-13'), true)).toEqual({ de: 22, ate: 23 });
    expect(sprintsDaTarefa(c, hj, dia('2027-01-14'), dia('2027-01-14'), false)).toEqual({ de: 27, ate: 27 });
  });
});
