/* A configuração do Projects no formulário: os campos como texto (com a
   vírgula do português) e a conferência deles, a mesma que o banco faz em
   pj_config_salvar, para o erro aparecer no campo antes de ir. */

import { lerNumero, num } from './formato';
import type { ConfigLida } from './tipos';

export type Chave = 'sprint_semanas' | 'sprint_inicio' | 'horas_fte' | 'horas_dia' | 'capacidade_padrao_h' | 'moeda' | 'taxa_padrao' | 'url_base';
export type Form = Record<Chave, string>;
export type Erros = Partial<Record<Chave, string>>;

/* o mesmo endereço que o banco aceita: http(s), o host, a porta e o caminho, sem ? nem # */
export const URL_OK = /^https?:\/\/[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:\d{1,5})?(\/[A-Za-z0-9._~%/-]*)?$/;

/** uma data de verdade, AAAA-MM-DD, entre 2000 e 2100 (como o banco aceita) */
export function dataValida(t: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && t >= '2000-01-01' && t <= '2100-12-31';
}

/** os valores do banco como o formulário os mostra */
export const doBanco = (c: ConfigLida): Form => ({
  sprint_semanas: String(c.sprint_semanas ?? 2),
  sprint_inicio: c.sprint_inicio ?? '2026-01-05',
  horas_fte: num(Number(c.horas_fte), 2),
  horas_dia: num(Number(c.horas_dia), 2),
  capacidade_padrao_h: num(Number(c.capacidade_padrao_h), 2),
  moeda: c.moeda,
  taxa_padrao: c.taxa_padrao === null || c.taxa_padrao === undefined ? '' : num(Number(c.taxa_padrao), 2, 2),
  url_base: c.url_base,
});

/** Confere o formulário como o banco confere, e devolve os valores prontos para salvar. */
export function conferirConfig(f: Form, veCustos: boolean): { erros: Erros; valores: Partial<Record<Chave, string | number | null>> } {
  const erros: Erros = {};
  const horas = (k: Chave, zero: boolean, max: number, faixa: string) => {
    const t = f[k].trim();
    if (!t) { erros[k] = 'Informe as horas.'; return null; }
    const n = lerNumero(t);
    if (n === null) { erros[k] = 'Use um número, como 40 ou 37,5.'; return null; }
    if (n > max || n < 0 || (!zero && n === 0)) { erros[k] = faixa; return null; }
    return Math.round(n * 100) / 100;
  };
  const fte = horas('horas_fte', false, 80, 'Acima de zero e até 80 horas.');
  const dia = horas('horas_dia', false, 24, 'Acima de zero e até 24 horas.');
  const cap = horas('capacidade_padrao_h', true, 80, 'De 0 a 80 horas.');
  if (fte !== null && dia !== null && dia > fte) erros.horas_dia = 'O dia não passa da semana de 1 FTE.';
  const valores: Partial<Record<Chave, string | number | null>> = { horas_fte: fte, horas_dia: dia, capacidade_padrao_h: cap };

  const semanas = f.sprint_semanas.trim();
  if (!/^[1-8]$/.test(semanas)) erros.sprint_semanas = 'De 1 a 8 semanas.';
  valores.sprint_semanas = Number(semanas);
  const comeco = f.sprint_inicio.trim();
  if (!dataValida(comeco)) erros.sprint_inicio = 'Informe o dia, de 2000 a 2100.';
  valores.sprint_inicio = comeco;

  if (veCustos) {
    const moeda = f.moeda.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(moeda)) erros.moeda = 'Três letras, como BRL, USD ou EUR.';
    valores.moeda = moeda;
    const t = f.taxa_padrao.trim();
    const taxa = t ? lerNumero(t) : null;
    if (t && taxa === null) erros.taxa_padrao = 'Use um número, como 25 ou 37,50, ou deixe vazio.';
    else if (taxa !== null && (taxa < 0 || taxa >= 1e8)) erros.taxa_padrao = 'De 0 a 99.999.999,99.';
    valores.taxa_padrao = taxa === null ? null : Math.round(taxa * 100) / 100;
  }

  const url = f.url_base.trim().replace(/\/+$/, '');
  if (url.length > 200 || !URL_OK.test(url)) erros.url_base = 'Um endereço http:// ou https://, sem ? nem #, como https://projects.neurodynamics.dev.';
  valores.url_base = url;
  return { erros, valores };
}
