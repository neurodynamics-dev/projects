import { describe, expect, it } from 'vitest';
import { Calendario } from './calendario';
import { calcularCronograma, type ItemPlano, type Ligacao, type OpcoesCronograma } from './cronograma';

/* Março de 2026: segunda 02, sexta 06, segunda 09, sexta 13. */
const cal = () => new Calendario({ feriados: [{ inicio: '2026-04-03', nome: 'Sexta-feira Santa' }] });
const OP: OpcoesCronograma = { inicioProjeto: '2026-03-02' };

let n = 0;
function t(id: string, duracao: number, extra: Partial<ItemPlano> = {}): ItemPlano {
  return { id, tipo: 'tarefa', duracao, ordem: n++, ...extra };
}
function m(id: string, extra: Partial<ItemPlano> = {}): ItemPlano {
  return { id, tipo: 'marco', duracao: 0, ordem: n++, ...extra };
}
const fs = (de: string, para: string, defasagem = 0): Ligacao => ({ de, para, tipo: 'fs', defasagem });

function calcula(itens: ItemPlano[], ligacoes: Ligacao[] = [], op: Partial<OpcoesCronograma> = {}, externos = []) {
  const r = calcularCronograma(itens, ligacoes, cal(), { ...OP, ...op }, externos);
  const de = (id: string) => {
    const c = r.itens.get(id);
    if (!c) throw new Error(`sem ${id}`);
    return c;
  };
  return { r, de, datas: (id: string) => [de(id).inicio, de(id).prazo] };
}

describe('caminho crítico', () => {
  it('cadeia simples: TI sem defasagem', () => {
    const { de, datas, r } = calcula([t('A', 3), t('B', 2), t('C', 1)], [fs('A', 'B'), fs('B', 'C')]);
    expect(datas('A')).toEqual(['2026-03-02', '2026-03-04']);
    expect(datas('B')).toEqual(['2026-03-05', '2026-03-06']);
    expect(datas('C')).toEqual(['2026-03-09', '2026-03-09']);
    expect(de('B').duracao).toBe(2);
    for (const id of ['A', 'B', 'C']) {
      expect(de(id).folgaTotal).toBe(0);
      expect(de(id).critica).toBe(true);
    }
    expect(r.caminhoCritico).toEqual(['A', 'B', 'C']);
    expect([r.inicio, r.fim]).toEqual(['2026-03-02', '2026-03-09']);
    expect(de('B').direcionador).toEqual({ tipo: 'ligacao', id: 'A', ligacao: 'fs', defasagem: 0 });
  });

  it('caminho paralelo tem folga total e livre', () => {
    const { de } = calcula([t('A', 3), t('B', 2), t('C', 1), t('D', 2)], [fs('A', 'B'), fs('B', 'C'), fs('D', 'C')]);
    expect(de('D').folgaTotal).toBe(3);
    expect(de('D').folgaLivre).toBe(3);
    expect(de('D').critica).toBe(false);
    expect(de('D').inicioTarde).toBe('2026-03-05');
    expect(de('D').fimTarde).toBe('2026-03-06');
  });

  it('folga livre menor que a total quando a sucessora também tem folga', () => {
    // D(1) → E(1) → C ; o caminho A-B-C é mais longo
    const { de } = calcula([t('A', 3), t('B', 2), t('C', 1), t('D', 1), t('E', 1)],
      [fs('A', 'B'), fs('B', 'C'), fs('D', 'E'), fs('E', 'C')]);
    expect(de('D').folgaTotal).toBe(3);
    expect(de('D').folgaLivre).toBe(0);
    expect(de('E').folgaLivre).toBe(3);
  });

  it('defasagem e antecipação', () => {
    let x = calcula([t('A', 3), t('B', 2)], [fs('A', 'B', 2)]);
    expect(x.datas('B')).toEqual(['2026-03-09', '2026-03-10']);
    x = calcula([t('A', 3), t('B', 2)], [fs('A', 'B', -1)]);
    expect(x.datas('B')).toEqual(['2026-03-04', '2026-03-05']);
  });

  it('II, TT e IT', () => {
    let x = calcula([t('A', 3), t('B', 2)], [{ de: 'A', para: 'B', tipo: 'ss', defasagem: 1 }]);
    expect(x.datas('B')).toEqual(['2026-03-03', '2026-03-04']);
    x = calcula([t('A', 3), t('B', 2)], [{ de: 'A', para: 'B', tipo: 'ff' }]);
    expect(x.datas('B')).toEqual(['2026-03-03', '2026-03-04']);
    x = calcula([t('A', 3, { restricao: 'snet', restricaoData: '2026-03-09' }), t('B', 2)],
      [{ de: 'A', para: 'B', tipo: 'sf' }]);
    expect(x.datas('A')).toEqual(['2026-03-09', '2026-03-11']);
    expect(x.datas('B')).toEqual(['2026-03-05', '2026-03-06']);
  });

  it('feriado no meio da tarefa', () => {
    const { datas } = calcula([t('A', 2, { restricao: 'snet', restricaoData: '2026-04-02' })]);
    expect(datas('A')).toEqual(['2026-04-02', '2026-04-06']);
  });
});

describe('marcos', () => {
  it('marco depois de tarefa fica no dia do fim; a sucessora começa no dia seguinte', () => {
    const { datas, de } = calcula([t('A', 3), m('M'), t('B', 1)], [fs('A', 'M'), fs('M', 'B')]);
    expect(datas('M')).toEqual(['2026-03-04', '2026-03-04']);
    expect(de('M').duracao).toBe(0);
    expect(datas('B')).toEqual(['2026-03-05', '2026-03-05']);
    expect(de('M').critica).toBe(true);
  });

  it('marco de partida fica no início do plano e não empurra a sucessora', () => {
    const { datas } = calcula([m('K'), t('A', 2)], [fs('K', 'A')]);
    expect(datas('K')).toEqual(['2026-03-02', '2026-03-02']);
    expect(datas('A')).toEqual(['2026-03-02', '2026-03-03']);
  });

  it('marco numa sexta, sucessora na segunda', () => {
    const { datas } = calcula([t('A', 5), m('M'), t('B', 1)], [fs('A', 'M'), fs('M', 'B')]);
    expect(datas('M')).toEqual(['2026-03-06', '2026-03-06']);
    expect(datas('B')).toEqual(['2026-03-09', '2026-03-09']);
  });

  it('marco manual fica na data digitada', () => {
    const { datas, de } = calcula([m('M', { modo: 'manual', inicio: '2026-03-20', prazo: '2026-03-20' }), t('B', 1)], [fs('M', 'B')]);
    expect(datas('M')).toEqual(['2026-03-20', '2026-03-20']);
    expect(datas('B')).toEqual(['2026-03-23', '2026-03-23']);
    expect(de('M').critica).toBe(true);
  });
});

describe('restrições e limites', () => {
  it('não iniciar antes de', () => {
    const { datas, de } = calcula([t('A', 3), t('B', 2, { restricao: 'snet', restricaoData: '2026-03-11' })], [fs('A', 'B')]);
    expect(datas('B')).toEqual(['2026-03-11', '2026-03-12']);
    expect(de('B').direcionador).toEqual({ tipo: 'restricao', restricao: 'snet' });
    expect(de('A').folgaTotal).toBe(4);
  });

  it('deve iniciar em vence a ligação e gera folga negativa', () => {
    const { datas, de } = calcula([t('A', 3), t('B', 2, { restricao: 'mso', restricaoData: '2026-03-03' })], [fs('A', 'B')]);
    expect(datas('B')).toEqual(['2026-03-03', '2026-03-04']);
    expect(de('B').conflitos).toContain('restricao');
    expect(de('A').folgaTotal).toBe(-2);
    expect(de('A').critica).toBe(true);
  });

  it('não terminar depois de puxa a tarefa e marca o conflito', () => {
    const { datas, de } = calcula([t('A', 3), t('B', 2, { restricao: 'fnlt', restricaoData: '2026-03-05' })], [fs('A', 'B')]);
    expect(datas('B')).toEqual(['2026-03-04', '2026-03-05']);
    expect(de('B').conflitos).toContain('restricao');
  });

  it('não terminar antes de e deve terminar em', () => {
    let x = calcula([t('A', 2, { restricao: 'fnet', restricaoData: '2026-03-10' })]);
    expect(x.datas('A')).toEqual(['2026-03-09', '2026-03-10']);
    x = calcula([t('A', 2, { restricao: 'mfo', restricaoData: '2026-03-13' })]);
    expect(x.datas('A')).toEqual(['2026-03-12', '2026-03-13']);
    expect(x.de('A').folgaTotal).toBe(0);
  });

  it('data limite não move a tarefa, mas marca o atraso e a folga negativa', () => {
    const { datas, de } = calcula([t('A', 3), t('B', 2), t('C', 1, { dataLimite: '2026-03-06' })], [fs('A', 'B'), fs('B', 'C')]);
    expect(datas('C')).toEqual(['2026-03-09', '2026-03-09']);
    expect(de('C').atrasoLimite).toBe(1);
    expect(de('C').conflitos).toContain('limite');
    expect(de('A').folgaTotal).toBe(-1);
  });

  it('data limite folgada dá folga ao caminho', () => {
    const { de } = calcula([t('A', 3)], [], { fimAlvo: null });
    expect(de('A').folgaTotal).toBe(0);
    const x = calcula([t('A', 3, { dataLimite: '2026-03-20' }), t('B', 10)]);
    expect(x.de('A').folgaTotal).toBe(7);
  });

  it('o mais tarde possível anda dentro da folga livre', () => {
    const { datas, de } = calcula([t('A', 3), t('B', 2), t('C', 1), t('D', 2, { restricao: 'alap' })],
      [fs('A', 'B'), fs('B', 'C'), fs('D', 'C')]);
    expect(datas('D')).toEqual(['2026-03-05', '2026-03-06']);
    expect(de('D').folgaTotal).toBe(0);
    expect(datas('C')).toEqual(['2026-03-09', '2026-03-09']);
  });

  it('fim alvo antes do fim calculado deixa o caminho crítico negativo', () => {
    const { de } = calcula([t('A', 3), t('B', 2), t('X', 1)], [fs('A', 'B')], { fimAlvo: '2026-03-05' });
    expect(de('B').folgaTotal).toBe(-1);
    expect(de('A').folgaTotal).toBe(-1);
    expect(de('X').folgaTotal).toBe(3);
  });
});

describe('resumos', () => {
  const itens = () => [
    t('P', 1),
    { id: 'F', tipo: 'fase', ordem: n++ } as ItemPlano,
    t('X', 2, { paiId: 'F' }),
    t('Y', 3, { paiId: 'F' }),
    t('Z', 1),
    t('Q', 1),
  ];

  it('a ligação que entra no resumo vale para os filhos; a que sai parte do fim', () => {
    const { datas, de } = calcula(itens(), [fs('P', 'F'), fs('X', 'Y'), fs('F', 'Z'), { de: 'F', para: 'Q', tipo: 'ss', defasagem: 1 }]);
    expect(datas('X')).toEqual(['2026-03-03', '2026-03-04']);
    expect(datas('Y')).toEqual(['2026-03-05', '2026-03-09']);
    expect(datas('F')).toEqual(['2026-03-03', '2026-03-09']);
    expect(de('F').resumo).toBe(true);
    expect(de('F').duracao).toBe(5);
    expect(datas('Z')).toEqual(['2026-03-10', '2026-03-10']);
    expect(datas('Q')).toEqual(['2026-03-04', '2026-03-04']);
    expect(de('F').critica).toBe(true);
    expect(de('Y').critica).toBe(true);
    expect(de('Q').folgaTotal).toBe(4);
  });

  it('filho sem ligação própria herda a folga do que sai do resumo', () => {
    const { de } = calcula([
      { id: 'F', tipo: 'fase', ordem: 0 } as ItemPlano,
      t('X', 1, { paiId: 'F' }), t('Y', 3, { paiId: 'F' }), t('Z', 1),
    ], [fs('F', 'Z')]);
    expect(de('X').folgaTotal).toBe(2);
    expect(de('Y').folgaTotal).toBe(0);
  });

  it('resumos aninhados', () => {
    const { datas } = calcula([
      t('A', 2),
      { id: 'F', tipo: 'fase', ordem: 10 } as ItemPlano,
      { id: 'G', tipo: 'fase', ordem: 11, paiId: 'F' } as ItemPlano,
      t('H', 1, { paiId: 'G', ordem: 12 }),
    ], [fs('A', 'F')]);
    expect(datas('H')).toEqual(['2026-03-04', '2026-03-04']);
    expect(datas('G')).toEqual(['2026-03-04', '2026-03-04']);
    expect(datas('F')).toEqual(['2026-03-04', '2026-03-04']);
  });
});

describe('manual, realizado e reprogramação', () => {
  it('tarefa manual não anda, marca o conflito e puxa a sucessora', () => {
    const { datas, de } = calcula([t('A', 3), t('N', 2, { modo: 'manual', inicio: '2026-03-02', prazo: '2026-03-03' }), t('S', 1)],
      [fs('A', 'N'), fs('N', 'S')]);
    expect(datas('N')).toEqual(['2026-03-02', '2026-03-03']);
    expect(de('N').conflitos).toContain('manual');
    expect(datas('S')).toEqual(['2026-03-04', '2026-03-04']);
  });

  it('início real fixa o começo; fim real fixa a tarefa nas datas reais e tira do caminho crítico', () => {
    let x = calcula([t('A', 3, { inicioReal: '2026-03-03', progresso: 50 }), t('B', 1)], [fs('A', 'B')]);
    expect(x.datas('A')).toEqual(['2026-03-03', '2026-03-05']);
    expect(x.datas('B')).toEqual(['2026-03-06', '2026-03-06']);
    x = calcula([t('A', 3, { inicio: '2026-03-02', prazo: '2026-03-04', inicioReal: '2026-03-02', fimReal: '2026-03-03', progresso: 100 }), t('B', 1)],
      [fs('A', 'B')]);
    expect(x.datas('A')).toEqual(['2026-03-02', '2026-03-03']); // concluída: as datas são as reais (o plano fica na linha de base)
    expect(x.datas('B')).toEqual(['2026-03-04', '2026-03-04']); // e a sucessora parte do fim real
    expect(x.de('A').critica).toBe(false);
  });

  it('reprogramar o que falta para depois da data de status', () => {
    const { datas, de } = calcula([t('A', 4, { inicioReal: '2026-03-02', progresso: 25 }), t('B', 2), t('C', 1)],
      [fs('A', 'C')], { naoAntesDe: '2026-03-09' });
    // faltam 3 dos 4 dias: de 09 a 11
    expect(datas('A')).toEqual(['2026-03-02', '2026-03-11']);
    expect(de('A').duracao).toBe(8);
    // o que não começou também vai para depois da data
    expect(datas('B')).toEqual(['2026-03-09', '2026-03-10']);
    expect(datas('C')).toEqual(['2026-03-12', '2026-03-12']);
  });
});

describe('outros planos e ciclos', () => {
  it('predecessora de outro plano entra como data fixa', () => {
    const { datas, de } = calcula([t('T', 1)], [fs('EXT', 'T')], {}, [{ id: 'EXT', tipo: 'tarefa', inicio: '2026-03-09', prazo: '2026-03-10' }] as never);
    expect(datas('T')).toEqual(['2026-03-11', '2026-03-11']);
    expect(de('T').direcionador).toMatchObject({ tipo: 'ligacao', id: 'EXT' });
  });

  it('sucessora de outro plano limita o mais tarde', () => {
    const { de } = calcula([t('T', 1), t('L', 10)], [fs('T', 'EXT')], {},
      [{ id: 'EXT', tipo: 'tarefa', inicio: '2026-03-05', prazo: '2026-03-05' }] as never);
    expect(de('T').folgaTotal).toBe(2);
  });

  it('ciclo pela hierarquia não trava o cálculo', () => {
    const { r, de } = calcula([
      { id: 'S1', tipo: 'fase', ordem: 0 } as ItemPlano, t('a1', 1, { paiId: 'S1', ordem: 1 }),
      { id: 'S2', tipo: 'fase', ordem: 2 } as ItemPlano, t('b1', 1, { paiId: 'S2', ordem: 3 }),
    ], [fs('S2', 'S1'), fs('a1', 'b1')]);
    expect(r.emCiclo.length).toBeGreaterThan(0);
    expect(de('a1').conflitos).toContain('ciclo');
    expect(de('b1').inicio >= de('a1').prazo).toBe(true);
  });

  it('plano vazio e itens sem duração', () => {
    let x = calcula([]);
    expect(x.r.inicio).toBeNull();
    x = calcula([{ id: 'A', tipo: 'tarefa', ordem: 0 }]);
    expect(x.datas('A')).toEqual(['2026-03-02', '2026-03-02']);
    x = calcula([{ id: 'A', tipo: 'tarefa', ordem: 0, inicio: '2026-03-02', prazo: '2026-03-06' }]);
    expect(x.de('A').duracao).toBe(5);
  });

  it('mil tarefas em cadeia calculam rápido', () => {
    const itens: ItemPlano[] = [];
    const lig: Ligacao[] = [];
    for (let i = 0; i < 1000; i++) {
      itens.push(t(`T${i}`, 1 + (i % 3)));
      if (i) lig.push(fs(`T${i - 1}`, `T${i}`));
    }
    const t0 = performance.now();
    const { r } = calcula(itens, lig);
    expect(performance.now() - t0).toBeLessThan(1500);
    expect(r.caminhoCritico.length).toBe(1000);
  });
});
