/* O resto do plano no JSON do Projects (os extras). O RAID, os quadros,
   os engajamentos e a linha de base ativa voltam pela importação; os
   relatórios de status e as horas ficam no arquivo, como o histórico do
   plano de origem. As tarefas são as chaves do cronograma (no JSON do
   Projects, o id do cartão). As pessoas vêm pelo registro no SOMA de
   origem e passam pela associação da prévia, como os recursos. */

import type { TipoItem } from '../motor/cronograma';

export type TipoRaidPortavel = 'risco' | 'problema' | 'premissa' | 'decisao';
export type TipoQuadroPortavel = 'status' | 'sprint' | 'responsavel' | 'fase' | 'prioridade' | 'manual';

export interface RiscoPortavel {
  tipo: TipoRaidPortavel;
  /** o código no plano de origem (RSK-2), só para mostrar: o banco dá um novo */
  codigo: string | null;
  titulo: string;
  descricao: string | null;
  probabilidade: number | null;
  impacto: number | null;
  estrategia: string | null;
  resposta: string | null;
  gatilho: string | null;
  /** o registro no SOMA de origem */
  responsavel: number | null;
  status: 'aberto' | 'monitorando' | 'ocorreu' | 'fechado';
  revisar_em: string | null;
  /** as chaves das tarefas */
  atividades: string[];
}

export interface QuadroPortavel {
  nome: string;
  tipo: TipoQuadroPortavel;
  config: Record<string, unknown>;
  colunas: { nome: string; cor: string | null; wip: number | null; conclui: boolean }[];
  /** no quadro manual: a tarefa (a chave), a coluna (a posição em colunas, de 0) e a ordem */
  cartoes: { item: string; coluna: number; ordem: number }[];
}

export interface EngajamentoPortavel {
  /** o registro no SOMA de origem */
  registro: number;
  inicio: string;
  fim: string;
  fte: number;
  papel: string | null;
  estado: 'proposto' | 'confirmado';
  observacao: string | null;
}

export interface ItemLinhaBasePortavel {
  /** a chave da tarefa; a de uma tarefa que já tinha saído do plano não está no cronograma */
  item: string;
  pai: string | null;
  codigo: string | null;
  titulo: string;
  tipo: TipoItem;
  inicio: string | null;
  fim: string | null;
  duracao: number | null;
  trabalho_h: number | null;
  custo: number | null;
  progresso: number | null;
}

export interface LinhaBasePortavel { numero: number; nome: string; itens: ItemLinhaBasePortavel[] }

export interface ExtrasPortaveis {
  riscos: RiscoPortavel[];
  quadros: QuadroPortavel[];
  engajamentos: EngajamentoPortavel[];
  linhaBase: LinhaBasePortavel | null;
  /** o que fica no arquivo e não entra */
  historico: { status: number; horas: number };
}

export interface EscolhaExtras { riscos: boolean; quadros: boolean; engajamentos: boolean; linhaBase: boolean }

/** os limites do banco (pj_importar) */
export const LIMITES = { riscos: 1000, quadros: 50, colunas: 30, engajamentos: 1000, itensLinhaBase: 6000 };

const TIPOS_RAID: TipoRaidPortavel[] = ['risco', 'problema', 'premissa', 'decisao'];
const STATUS_RAID: RiscoPortavel['status'][] = ['aberto', 'monitorando', 'ocorreu', 'fechado'];
const ESTRATEGIAS = ['evitar', 'mitigar', 'transferir', 'aceitar', 'explorar', 'melhorar', 'compartilhar'];
const TIPOS_QUADRO: TipoQuadroPortavel[] = ['status', 'sprint', 'responsavel', 'fase', 'prioridade', 'manual'];
const TIPOS_ITEM: TipoItem[] = ['tarefa', 'fase', 'marco'];

type Obj = Record<string, unknown>;
const lista = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter((x): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)) : []);
const dataOk = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const texto = (v: unknown, max = 20000) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const escala = (v: unknown) => { const n = num(v); return n !== null && Number.isInteger(n) && n >= 1 && n <= 5 ? n : null; };
const inteiroPositivo = (v: unknown) => { const n = num(v); return n !== null && Number.isInteger(n) && n > 0 && n <= 999 ? n : null; };
const plural = (n: number, um: string, muitos: string) => `${n} ${n === 1 ? um : muitos}`;

/**
 * Lê os extras do JSON do Projects (como a exportação grava), conferindo
 * campo a campo. O que não dá para importar fica de fora, com um aviso.
 * chaves são as tarefas do cronograma; linhaBaseAtiva é o número que o
 * plano de origem usava (plano.linha_base_ativa).
 */
export function lerExtras(bruto: unknown, linhaBaseAtiva: unknown, chaves: Set<string>, avisos: string[]): ExtrasPortaveis {
  const x = (bruto && typeof bruto === 'object' ? bruto : {}) as Obj;

  const riscos: RiscoPortavel[] = [];
  for (const r of lista(x.riscos)) {
    const titulo = texto(r.titulo, 200);
    if (!titulo) { avisos.push('Um registro do RAID sem título ficou de fora.'); continue; }
    riscos.push({
      tipo: TIPOS_RAID.find(t => t === r.tipo) ?? 'risco',
      codigo: texto(r.codigo, 20),
      titulo,
      descricao: texto(r.descricao),
      probabilidade: escala(r.probabilidade),
      impacto: escala(r.impacto),
      estrategia: ESTRATEGIAS.find(e => e === r.estrategia) ?? null,
      resposta: texto(r.resposta),
      gatilho: texto(r.gatilho),
      responsavel: num(r.responsavel),
      status: STATUS_RAID.find(s => s === r.status) ?? 'aberto',
      revisar_em: dataOk(r.revisar_em),
      atividades: [...new Set((Array.isArray(r.atividades) ? r.atividades : []).map(String).filter(k => chaves.has(k)))],
    });
  }
  if (riscos.length > LIMITES.riscos) {
    avisos.push(`Do RAID, entram os primeiros ${LIMITES.riscos} de ${riscos.length} registros.`);
    riscos.length = LIMITES.riscos;
  }

  const quadros: QuadroPortavel[] = [];
  for (const q of lista(x.quadros)) {
    const nome = texto(q.nome, 80);
    const tipo = TIPOS_QUADRO.find(t => t === q.tipo);
    if (!nome || !tipo) { avisos.push(`O quadro ${nome ?? 'sem nome'} ficou de fora: o tipo não é um que o Projects conhece.`); continue; }
    let config = q.config && typeof q.config === 'object' && !Array.isArray(q.config) ? (q.config as Obj) : {};
    if (JSON.stringify(config).length > 20000) { avisos.push(`O quadro ${nome} entra sem a configuração, que passa do tamanho aceito.`); config = {}; }
    const colunas = tipo !== 'manual' ? [] : lista(q.colunas).slice(0, LIMITES.colunas).map((c, k) => ({
      nome: texto(c.nome, 60) ?? `Coluna ${k + 1}`,
      cor: typeof c.cor === 'string' && /^[a-z]+$/.test(c.cor) ? c.cor : null,
      wip: inteiroPositivo(c.wip),
      conclui: c.conclui === true,
    }));
    const cartoes = tipo !== 'manual' ? [] : lista(q.cartoes).flatMap((c, k) => {
      const item = typeof c.atividade_id === 'string' ? c.atividade_id : typeof c.item === 'string' ? c.item : '';
      const coluna = num(c.coluna);
      if (!chaves.has(item) || coluna === null || !Number.isInteger(coluna) || coluna < 0 || coluna >= colunas.length) return [];
      return [{ item, coluna, ordem: num(c.ordem) ?? k + 1 }];
    });
    quadros.push({ nome, tipo, config, colunas, cartoes });
  }
  if (quadros.length > LIMITES.quadros) {
    avisos.push(`Dos quadros, entram os primeiros ${LIMITES.quadros} de ${quadros.length}.`);
    quadros.length = LIMITES.quadros;
  }

  const engajamentos: EngajamentoPortavel[] = [];
  for (const e of lista(x.engajamentos)) {
    const registro = num(e.registro), inicio = dataOk(e.inicio), fim = dataOk(e.fim), fte = num(e.fte);
    if (!registro || !inicio || !fim || fim < inicio || fte === null || fte <= 0 || fte > 2) {
      avisos.push('Um engajamento com datas ou FTE inválidos ficou de fora.');
      continue;
    }
    engajamentos.push({
      registro, inicio, fim, fte: Math.round(fte * 100) / 100,
      papel: texto(e.papel, 80),
      estado: e.estado === 'confirmado' ? 'confirmado' : 'proposto',
      observacao: texto(e.observacao),
    });
  }
  if (engajamentos.length > LIMITES.engajamentos) {
    avisos.push(`Dos engajamentos, entram os primeiros ${LIMITES.engajamentos} de ${engajamentos.length}.`);
    engajamentos.length = LIMITES.engajamentos;
  }

  let linhaBase: LinhaBasePortavel | null = null;
  const vistos = new Set<string>();
  const itens: ItemLinhaBasePortavel[] = [];
  for (const i of lista(x.linha_base_ativa)) {
    const item = typeof i.atividade_id === 'string' ? i.atividade_id : typeof i.item === 'string' ? i.item : '';
    if (!item || vistos.has(item)) continue;
    vistos.add(item);
    itens.push({
      item,
      pai: typeof i.pai_id === 'string' ? i.pai_id : typeof i.pai === 'string' ? i.pai : null,
      codigo: texto(i.codigo, 40),
      titulo: texto(i.titulo, 300) ?? 'Sem título',
      tipo: TIPOS_ITEM.find(t => t === i.tipo) ?? 'tarefa',
      inicio: dataOk(i.inicio),
      fim: dataOk(i.fim),
      duracao: num(i.duracao) === null ? null : Math.round(num(i.duracao)!),
      trabalho_h: num(i.trabalho_h),
      custo: num(i.custo),
      progresso: num(i.progresso),
    });
  }
  if (itens.length) {
    if (itens.length > LIMITES.itensLinhaBase) {
      avisos.push(`Da linha de base, entram os primeiros ${LIMITES.itensLinhaBase} de ${itens.length} itens.`);
      itens.length = LIMITES.itensLinhaBase;
    }
    const n0 = num(linhaBaseAtiva);
    const numero = n0 !== null && Number.isInteger(n0) && n0 >= 0 && n0 <= 10 ? n0 : 0;
    const dela = lista(x.linhas_base).find(l => num(l.numero) === numero);
    linhaBase = { numero, nome: texto(dela?.nome, 120) ?? `Linha de base ${numero}`, itens };
  }

  return {
    riscos, quadros, engajamentos, linhaBase,
    historico: { status: lista(x.status).length, horas: lista(x.horas).length },
  };
}

export function temExtras(x: ExtrasPortaveis | null | undefined): boolean {
  return !!x && (x.riscos.length > 0 || x.quadros.length > 0 || x.engajamentos.length > 0 || !!x.linhaBase
    || x.historico.status > 0 || x.historico.horas > 0);
}

/** Os registros do SOMA de origem que os extras citam (para a associação da prévia). */
export function pessoasDosExtras(x: ExtrasPortaveis): number[] {
  const regs = new Set<number>();
  for (const r of x.riscos) if (r.responsavel) regs.add(r.responsavel);
  for (const e of x.engajamentos) regs.add(e.registro);
  for (const q of x.quadros) {
    if (q.tipo === 'responsavel') for (const k of Object.keys(wipDe(q.config))) if (/^\d+$/.test(k)) regs.add(Number(k));
    for (const r of filtroResponsavel(q.config) ?? []) regs.add(r);
  }
  return [...regs].sort((a, b) => a - b);
}

const wipDe = (config: Obj): Obj => (config.wip && typeof config.wip === 'object' && !Array.isArray(config.wip) ? (config.wip as Obj) : {});
const filtroResponsavel = (config: Obj): number[] | null => {
  const f = config.filtro as Obj | undefined;
  return f && typeof f === 'object' && Array.isArray(f.responsavel) ? f.responsavel.map(Number).filter(n => Number.isInteger(n) && n > 0) : null;
};

/** A configuração do quadro com as pessoas trocadas pelas da associação (quem ficou sem pessoa sai). */
export function configParaImportar(q: QuadroPortavel, pessoaDe: (registro: number) => number | null): Obj {
  const config: Obj = { ...q.config };
  if (q.tipo === 'responsavel' && Object.keys(wipDe(config)).length) {
    const wip: Obj = {};
    for (const [k, v] of Object.entries(wipDe(config))) {
      const novo = k === '' ? '' : /^\d+$/.test(k) ? pessoaDe(Number(k)) : null;
      if (novo !== null && !(String(novo) in wip)) wip[String(novo)] = v;
    }
    config.wip = wip;
  }
  const filtro = filtroResponsavel(config);
  if (filtro) {
    config.filtro = { ...(config.filtro as Obj), responsavel: [...new Set(filtro.map(pessoaDe).filter((r): r is number => r !== null))] };
  }
  return config;
}

/**
 * Os extras escolhidos na prévia, para pj_importar. pessoaDe troca o
 * registro do arquivo pela pessoa do SOMA associada na prévia (ou null):
 * o risco sem pessoa fica sem responsável; o engajamento sem pessoa fica
 * de fora.
 */
export function extrasParaImportar(x: ExtrasPortaveis, quer: EscolhaExtras, pessoaDe: (registro: number) => number | null): Obj {
  const p: Obj = {};
  if (quer.riscos && x.riscos.length) {
    p.riscos = x.riscos.map(r => ({
      tipo: r.tipo, titulo: r.titulo, descricao: r.descricao, probabilidade: r.probabilidade, impacto: r.impacto,
      estrategia: r.estrategia, resposta: r.resposta, gatilho: r.gatilho,
      responsavel: r.responsavel ? pessoaDe(r.responsavel) : null,
      status: r.status, revisar_em: r.revisar_em, atividades: r.atividades,
    }));
  }
  if (quer.quadros && x.quadros.length) {
    p.quadros = x.quadros.map(q => ({ nome: q.nome, tipo: q.tipo, config: configParaImportar(q, pessoaDe), colunas: q.colunas, cartoes: q.cartoes }));
  }
  if (quer.engajamentos) {
    const es = x.engajamentos.flatMap(e => {
      const registro = pessoaDe(e.registro);
      return registro ? [{ ...e, registro }] : [];
    });
    if (es.length) p.engajamentos = es;
  }
  if (quer.linhaBase && x.linhaBase) p.linha_base = x.linhaBase;
  return p;
}

/** O que a importação fez, numa frase (o aviso do fim). */
export function resumoImportacao(r: { itens?: number; relacoes?: number; alocacoes?: number; riscos?: number; quadros?: number;
  engajamentos?: number; linha_base?: number | null }): string {
  const partes = [
    plural(r.itens ?? 0, 'tarefa', 'tarefas'),
    plural(r.relacoes ?? 0, 'dependência', 'dependências'),
    plural(r.alocacoes ?? 0, 'alocação', 'alocações'),
  ];
  if (r.riscos) partes.push(plural(r.riscos, 'registro do RAID', 'registros do RAID'));
  if (r.quadros) partes.push(plural(r.quadros, 'quadro', 'quadros'));
  if (r.engajamentos) partes.push(plural(r.engajamentos, 'engajamento', 'engajamentos'));
  if (r.linha_base !== null && r.linha_base !== undefined) partes.push(`a linha de base ${r.linha_base}`);
  return `Importação concluída: ${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}.`;
}
