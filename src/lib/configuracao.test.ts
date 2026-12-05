import { describe, expect, it } from 'vitest';
import { conferirConfig, doBanco, type Form } from './configuracao';
import type { ConfigLida } from './tipos';

const banco: ConfigLida = {
  status: 'ok', horas_fte: 40, capacidade_padrao_h: 20, horas_dia: 8, moeda: 'BRL', url_base: 'https://projects.neurodynamics.dev',
  taxa_padrao: 1500, atualizado_em: '2026-12-04T15:00:00+00:00', atualizado_por: 4, ve_custos: true, pode_editar: true,
  sprint_semanas: 2, sprint_inicio: '2026-01-05',
};
const form = (x: Partial<Form> = {}): Form => ({ ...doBanco(banco), ...x });

describe('a configuração no formulário', () => {
  it('mostra os números com vírgula e a taxa com centavos', () => {
    expect(doBanco(banco)).toEqual({
      sprint_semanas: '2', sprint_inicio: '2026-01-05',
      horas_fte: '40', horas_dia: '8', capacidade_padrao_h: '20', moeda: 'BRL', taxa_padrao: '1.500,00', url_base: 'https://projects.neurodynamics.dev',
    });
    expect(doBanco({ ...banco, horas_fte: 37.5, taxa_padrao: null }).horas_fte).toBe('37,5');
    expect(doBanco({ ...banco, taxa_padrao: null }).taxa_padrao).toBe('');
  });

  it('devolve os valores prontos: vírgula, maiúsculas, a barra do fim, a taxa vazia', () => {
    const r = conferirConfig(form({ horas_fte: '37,5', moeda: ' usd ', taxa_padrao: '', url_base: 'http://localhost:5173/' }), true);
    expect(r.erros).toEqual({});
    expect(r.valores).toEqual({
      sprint_semanas: 2, sprint_inicio: '2026-01-05',
      horas_fte: 37.5, horas_dia: 8, capacidade_padrao_h: 20, moeda: 'USD', taxa_padrao: null, url_base: 'http://localhost:5173',
    });
    expect(conferirConfig(form(), true).valores.taxa_padrao).toBe(1500);
  });

  it('aponta cada campo com a regra dele, como o banco', () => {
    const r = conferirConfig(form({ horas_fte: '0', horas_dia: '8h', capacidade_padrao_h: '81', moeda: 'real', taxa_padrao: '-1', url_base: 'javascript:alert(1)' }), true);
    expect(Object.keys(r.erros).sort()).toEqual(['capacidade_padrao_h', 'horas_dia', 'horas_fte', 'moeda', 'taxa_padrao', 'url_base']);
    expect(conferirConfig(form({ horas_fte: '6' }), true).erros).toEqual({ horas_dia: 'O dia não passa da semana de 1 FTE.' });
    expect(conferirConfig(form({ capacidade_padrao_h: '0' }), true).erros).toEqual({});
    expect(conferirConfig(form({ horas_dia: '' }), true).erros).toEqual({ horas_dia: 'Informe as horas.' });
    for (const url of ['https://x.dev/?a=1', 'https://x.dev#a', 'https://', 'ftp://x.dev', 'https://x .dev']) {
      expect(conferirConfig(form({ url_base: url }), true).erros, url).toHaveProperty('url_base');
    }
  });

  it('a sprint dura de 1 a 8 semanas e começa num dia de verdade', () => {
    expect(conferirConfig(form({ sprint_semanas: '3', sprint_inicio: '2026-11-30' }), true).erros).toEqual({});
    for (const s of ['0', '9', '2,5', '']) expect(conferirConfig(form({ sprint_semanas: s }), true).erros, s).toHaveProperty('sprint_semanas');
    for (const d of ['', '05/01/2026', '2026-02-30', '1999-12-27']) expect(conferirConfig(form({ sprint_inicio: d }), true).erros, d).toHaveProperty('sprint_inicio');
  });

  it('sem ver custos, a moeda e a taxa nem entram', () => {
    const r = conferirConfig(form({ moeda: 'xx', taxa_padrao: 'abc' }), false);
    expect(r.erros).toEqual({});
    expect(r.valores).not.toHaveProperty('moeda');
    expect(r.valores).not.toHaveProperty('taxa_padrao');
  });
});
