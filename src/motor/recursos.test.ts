import { describe, expect, it } from 'vitest';
import { Calendario } from './calendario';
import { calcularCronograma, type ItemPlano } from './cronograma';
import { dia, inicioSemana, iso } from './datas';
import { arvoreEap, avancar, descendentes, progressoAgregado, recuar, reordenar, visiveis } from './eap';
import { cronogramaAgregado, faixaIndice, indices } from './evm';
import { agrupar, cargaDoPlano, nivelar, PESO_PRIORIDADE, superalocacoes } from './recursos';

const cal = () => new Calendario({});
const OP = { inicioProjeto: '2026-03-02' };
const t = (id: string, duracao: number, extra: Partial<ItemPlano> = {}): ItemPlano => ({ id, tipo: 'tarefa', duracao, ...extra });

describe('carga', () => {
  it('soma as horas por pessoa e dia, e acha a superalocação', () => {
    const c = cal();
    const calc = calcularCronograma([t('A', 2), t('B', 3)], [], c, OP);
    const carga = cargaDoPlano(calc, [
      { atividadeId: 'A', registro: 7, unidades: 1 },
      { atividadeId: 'B', registro: 7, unidades: 0.5 },
      { atividadeId: 'B', registro: 9, unidades: 0, trabalhoH: 12 },
    ], 8);
    expect(carga.get(7)!.get(dia('2026-03-02'))).toBe(12);
    expect(carga.get(7)!.get(dia('2026-03-04'))).toBe(4);
    expect(carga.get(9)!.get(dia('2026-03-03'))).toBe(4);
    const s = superalocacoes(carga, () => 8);
    expect(s.map(x => iso(x.dia))).toEqual(['2026-03-02', '2026-03-03']);
    const semana = agrupar(carga.get(7)!, inicioSemana);
    expect(semana.get(dia('2026-03-02'))).toBe(28);
  });
});

describe('nivelamento', () => {
  it('atrasa a de menor prioridade até caber, e as sucessoras andam junto', () => {
    const itens = [t('A', 2), t('B', 2), t('C', 1)];
    const r = nivelar({
      itens, ligacoes: [{ de: 'B', para: 'C', tipo: 'fs' }], opcoes: OP, calendario: cal(),
      alocacoes: [{ atividadeId: 'A', registro: 1, unidades: 1 }, { atividadeId: 'B', registro: 1, unidades: 1 }],
      horasDia: 8, capacidade: () => 8,
      prioridade: id => (id === 'A' ? PESO_PRIORIDADE.alta : PESO_PRIORIDADE.baixa),
    });
    expect([...r.atraso]).toEqual([['B', 2]]);
    expect(r.inicioMinimo.get('B')).toBe('2026-03-04');
    expect(r.depois.itens.get('C')!.inicio).toBe('2026-03-06');
    expect(r.naoResolvidas).toEqual([]);
  });

  it('não mexe em tarefa começada nem em manual; o que não cabe fica marcado', () => {
    const r = nivelar({
      itens: [t('A', 2, { inicioReal: '2026-03-02', progresso: 10 }), t('B', 2, { modo: 'manual', inicio: '2026-03-02', prazo: '2026-03-03' })],
      ligacoes: [], opcoes: OP, calendario: cal(),
      alocacoes: [{ atividadeId: 'A', registro: 1, unidades: 1 }, { atividadeId: 'B', registro: 1, unidades: 1 }],
      horasDia: 8, capacidade: () => 8,
    });
    expect(r.atraso.size).toBe(0);
    expect(r.naoResolvidas.sort()).toEqual(['A', 'B']);
  });

  it('dentro da folga: o que está no caminho crítico não anda', () => {
    const r = nivelar({
      itens: [t('A', 3), t('B', 3)], ligacoes: [], opcoes: OP, calendario: cal(),
      alocacoes: [{ atividadeId: 'A', registro: 1, unidades: 1 }, { atividadeId: 'B', registro: 1, unidades: 1 }],
      horasDia: 8, capacidade: () => 8, dentroDaFolga: true,
    });
    expect(r.atraso.size).toBe(0);
    expect(r.naoResolvidas.length).toBe(2);
  });

  it('meio período: duas tarefas de 0,5 FTE cabem juntas', () => {
    const r = nivelar({
      itens: [t('A', 3), t('B', 3)], ligacoes: [], opcoes: OP, calendario: cal(),
      alocacoes: [{ atividadeId: 'A', registro: 1, unidades: 0.5 }, { atividadeId: 'B', registro: 1, unidades: 0.5 }],
      horasDia: 8, capacidade: () => 8,
    });
    expect(r.atraso.size).toBe(0);
  });
});

describe('EAP', () => {
  const itens = [
    { id: 'f1', ordem: 10, tipo: 'fase', progresso: 0 },
    { id: 'a', paiId: 'f1', ordem: 10, tipo: 'tarefa', progresso: 100 },
    { id: 'b', paiId: 'f1', ordem: 20, tipo: 'tarefa', progresso: 0 },
    { id: 'm', paiId: 'f1', ordem: 30, tipo: 'marco', progresso: 0 },
    { id: 'c', ordem: 20, tipo: 'tarefa', progresso: 50 },
  ];
  it('numera e percorre', () => {
    const arv = arvoreEap(itens);
    expect(arv.lista.map(n => `${n.eap}:${n.item.id}`)).toEqual(['1:f1', '1.1:a', '1.2:b', '1.3:m', '2:c']);
    expect(descendentes(arv.porId.get('f1')!)).toEqual(['f1', 'a', 'b', 'm']);
    expect(visiveis(arv, new Set(['f1'])).map(n => n.item.id)).toEqual(['f1', 'c']);
    expect(progressoAgregado(arv.porId.get('f1')!, id => (id === 'a' ? 1 : 3))).toBe(25);
  });
  it('move, recua e avança', () => {
    const arv = arvoreEap(itens);
    expect(recuar(arv, 'c')).toEqual([{ id: 'c', paiId: 'f1', ordem: 40 }]);
    expect(avancar(arv, 'b')).toEqual([{ id: 'b', paiId: null, ordem: 20 }, { id: 'c', paiId: null, ordem: 30 }]);
    expect(reordenar(arv, 'f1', { paiId: 'a' })).toEqual([]); // não entra em si mesmo
    expect(reordenar(arv, 'm', { paiId: 'f1', antesDe: 'a' })).toEqual([
      { id: 'm', paiId: 'f1', ordem: 10 }, { id: 'a', paiId: 'f1', ordem: 20 }, { id: 'b', paiId: 'f1', ordem: 30 },
    ]);
  });
});

describe('valor agregado', () => {
  it('índices e projeções', () => {
    const x = indices({ bac: 1000, pv: 400, ev: 300, ac: 500 });
    expect(x.sv).toBe(-100);
    expect(x.cv).toBe(-200);
    expect(x.spi).toBe(0.75);
    expect(x.cpi).toBe(0.6);
    expect(x.eacCpi).toBe(1666.67);
    expect(x.eacPlanejado).toBe(1200);
    expect(x.eacCpiSpi).toBe(2055.56);
    expect(x.tcpi).toBe(1.4);
    expect(faixaIndice(x.spi)).toBe('critical');
    expect(faixaIndice(0.9)).toBe('caution');
    expect(faixaIndice(null)).toBe('idle');
    const vazio = indices({ bac: 0, pv: 0, ev: 0, ac: 0 });
    expect(vazio.spi).toBeNull();
  });

  it('cronograma agregado', () => {
    // PV sobe 10 por semana; aos 28 dias o EV é 30 (o PV de 21 dias)
    const curva = [7, 14, 21, 28, 35, 42].map((k, i) => ({
      data: iso(dia('2026-03-01') + k), pv: (i + 1) * 10, ev: i < 4 ? [8, 15, 22, 30][i] : null, ac: null,
    }));
    const r = cronogramaAgregado(curva, '2026-03-29', '2026-03-01', '2026-04-12');
    expect(r.at).toBe(28);
    expect(r.es).toBe(21);
    expect(r.svt).toBe(-7);
    expect(r.spit).toBe(0.75);
    expect(r.terminoProjetado).toBe('2026-04-26');
  });
});
