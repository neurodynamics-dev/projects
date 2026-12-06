/* JSON: o plano inteiro, sem perda, para guardar, versionar no git,
   levar para outro sistema ou voltar a importar. O formato é
   'nro.projects' (versão 1), descrito em docs/FORMATOS.md. */

import type { Restricao, TipoItem, TipoLigacao } from '../motor/cronograma';
import { type ExtrasPortaveis, lerExtras, pessoasDosExtras } from './extras';
import { type CronogramaPortavel, type TarefaPortavel, vazio } from './modelo';

export interface ArquivoProjects {
  formato: 'nro.projects';
  versao: 1;
  exportado_em: string;
  origem?: string | null;
  plano: Record<string, unknown> & { codigo?: string; nome?: string };
  cronograma: CronogramaPortavel;
  /** o resto do plano (o RAID, os quadros, os engajamentos, as linhas de base, os relatórios de status e as horas), como o banco devolve */
  extras?: Record<string, unknown>;
}

export function escreverJson(a: Omit<ArquivoProjects, 'formato' | 'versao'>): string {
  const arq: ArquivoProjects = { formato: 'nro.projects', versao: 1, ...a };
  return JSON.stringify(arq, null, 2) + '\n';
}

const TIPOS: TipoItem[] = ['tarefa', 'fase', 'marco'];
const LIGS: TipoLigacao[] = ['fs', 'ss', 'ff', 'sf'];
const RESTR: Restricao[] = ['asap', 'alap', 'mso', 'mfo', 'snet', 'snlt', 'fnet', 'fnlt'];
const dataOk = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown) => (typeof v === 'string' ? v : v === null || v === undefined ? null : String(v));

/**
 * Lê o formato do Projects (ou um cronograma solto no mesmo desenho) e
 * confere campo a campo. Os extras vêm conferidos também; quem eles citam
 * e não está entre os recursos entra neles, para a associação da prévia.
 */
export function lerJson(texto: string): { cronograma: CronogramaPortavel; plano: Record<string, unknown> | null; extras: ExtrasPortaveis } {
  let bruto: unknown;
  try { bruto = JSON.parse(texto); } catch { throw new Error('O arquivo não é um JSON válido.'); }
  const o = (bruto ?? {}) as Record<string, unknown>;
  if (o.formato && o.formato !== 'nro.projects') throw new Error(`Formato desconhecido: ${String(o.formato)}.`);
  if (o.versao && Number(o.versao) > 1) throw new Error('O arquivo é de uma versão mais nova do Projects.');
  const c0 = (o.cronograma ?? o) as Record<string, unknown>;
  if (!Array.isArray(c0.tarefas)) throw new Error('O arquivo não tem a lista de tarefas.');
  const c = vazio();
  c.nome = str(c0.nome);
  c.inicio = dataOk(c0.inicio);
  c.fimAlvo = dataOk(c0.fimAlvo);
  c.dataStatus = dataOk(c0.dataStatus);
  const cal = c0.calendario as CronogramaPortavel['calendario'] | undefined;
  if (cal && Array.isArray(cal.diasUteis)) {
    c.calendario = {
      diasUteis: cal.diasUteis.map(Number).filter(d => d >= 1 && d <= 7),
      horasDia: num(cal.horasDia) ?? 8,
      excecoes: (Array.isArray(cal.excecoes) ? cal.excecoes : []).filter(e => dataOk(e?.data))
        .map(e => ({ data: e.data, util: !!e.util, nome: str(e.nome) })),
    };
  }
  const chaves = new Set<string>();
  for (const t0 of c0.tarefas as Record<string, unknown>[]) {
    const chave = str(t0?.chave);
    if (!chave || chaves.has(chave)) { c.avisos.push(`Tarefa sem chave ou repetida (${chave ?? 'vazia'}) ficou de fora.`); continue; }
    chaves.add(chave);
    const tipo = TIPOS.includes(t0.tipo as TipoItem) ? (t0.tipo as TipoItem) : 'tarefa';
    const t: TarefaPortavel = {
      chave,
      pai: str(t0.pai),
      titulo: str(t0.titulo) || 'Sem título',
      tipo,
      descricao: str(t0.descricao),
      status: (['backlog', 'a_fazer', 'fazendo', 'revisao', 'concluida'] as const).find(s => s === t0.status) ?? null,
      prioridade: (['baixa', 'media', 'alta', 'urgente'] as const).find(s => s === t0.prioridade) ?? null,
      inicio: dataOk(t0.inicio),
      prazo: dataOk(t0.prazo),
      duracao: tipo === 'marco' ? 0 : num(t0.duracao),
      modo: t0.modo === 'manual' ? 'manual' : 'automatico',
      restricao: RESTR.includes(t0.restricao as Restricao) ? (t0.restricao as Restricao) : 'asap',
      restricao_data: dataOk(t0.restricao_data),
      data_limite: dataOk(t0.data_limite),
      progresso: num(t0.progresso) ?? 0,
      estimativa_h: num(t0.estimativa_h),
      inicio_real: dataOk(t0.inicio_real),
      fim_real: dataOk(t0.fim_real),
      etiquetas: Array.isArray(t0.etiquetas) ? t0.etiquetas.map(String).slice(0, 12) : [],
      eap: str(t0.eap),
      codigo: str(t0.codigo),
      responsavel: num(t0.responsavel),
    };
    c.tarefas.push(t);
  }
  for (const t of c.tarefas) if (t.pai && !chaves.has(t.pai)) t.pai = null;
  for (const r of (Array.isArray(c0.relacoes) ? c0.relacoes : []) as Record<string, unknown>[]) {
    const de = str(r?.de), para = str(r?.para);
    if (!de || !para || !chaves.has(de) || !chaves.has(para) || de === para) continue;
    c.relacoes.push({ de, para, tipo: LIGS.includes(r.tipo as TipoLigacao) ? (r.tipo as TipoLigacao) : 'fs', defasagem: Math.round(num(r.defasagem) ?? 0) });
  }
  const recursos = new Set<string>();
  for (const r of (Array.isArray(c0.recursos) ? c0.recursos : []) as Record<string, unknown>[]) {
    const chave = str(r?.chave), nome = str(r?.nome);
    if (!chave || !nome || recursos.has(chave)) continue;
    recursos.add(chave);
    c.recursos.push({ chave, nome, email: str(r.email), registro: num(r.registro) });
  }
  for (const a of (Array.isArray(c0.alocacoes) ? c0.alocacoes : []) as Record<string, unknown>[]) {
    const item = str(a?.item), recurso = str(a?.recurso);
    if (!item || !recurso || !chaves.has(item) || !recursos.has(recurso)) continue;
    c.alocacoes.push({ item, recurso, unidades: num(a.unidades) ?? 1, trabalho_h: num(a.trabalho_h) });
  }
  const plano = o.plano && typeof o.plano === 'object' ? (o.plano as Record<string, unknown>) : null;
  const extras = lerExtras(o.extras, plano?.linha_base_ativa, chaves, c.avisos);
  const comRegistro = new Set(c.recursos.map(r => r.registro).filter(Boolean));
  for (const reg of pessoasDosExtras(extras)) {
    if (comRegistro.has(reg)) continue;
    let chave = `r${reg}`;
    while (recursos.has(chave)) chave += '_';
    recursos.add(chave);
    c.recursos.push({ chave, nome: `Registro ${reg}`, registro: reg });
  }
  return { cronograma: c, plano, extras };
}
