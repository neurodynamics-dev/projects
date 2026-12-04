/* MS Project XML (MSPDI): o formato aberto do MS Project, que também
   abrem e gravam o ProjectLibre, o GanttProject e as ferramentas que usam
   a biblioteca MPXJ. Lê e escreve tarefas, EAP, ligações com
   defasagem, restrições, datas limite, realizado, calendário com
   exceções, recursos e atribuições.

   Unidades do formato: duração e trabalho em ISO 8601 de tempo útil
   (PT24H0M0S = 3 dias de 8 h); defasagem em décimos de minuto; prioridade
   de 0 a 1000; dias da semana de 1 (domingo) a 7 (sábado). */

import type { Restricao, TipoLigacao } from '../motor/cronograma';
import { type CronogramaPortavel, type TarefaPortavel, prioridadeDeMsp, prioridadeParaMsp, vazio } from './modelo';

const RESTRICOES: Restricao[] = ['asap', 'alap', 'mso', 'mfo', 'snet', 'snlt', 'fnet', 'fnlt'];
const LIGACAO_DE_MSP: Record<string, TipoLigacao> = { '0': 'ff', '1': 'fs', '2': 'sf', '3': 'ss' };
const LIGACAO_PARA_MSP: Record<TipoLigacao, number> = { ff: 0, fs: 1, sf: 2, ss: 3 };

/* ---------------- leitura ---------------- */

function filhos(el: Element, nome: string): Element[] {
  const r: Element[] = [];
  for (const c of Array.from(el.children)) if (c.localName === nome) r.push(c);
  return r;
}
function filho(el: Element | null | undefined, nome: string): Element | null {
  if (!el) return null;
  for (const c of Array.from(el.children)) if (c.localName === nome) return c;
  return null;
}
function texto(el: Element | null | undefined, nome: string): string | null {
  const f = filho(el, nome);
  const t = f?.textContent?.trim();
  return t ? t : null;
}
function numero(el: Element | null | undefined, nome: string): number | null {
  const t = texto(el, nome);
  if (t === null) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
const bool = (el: Element | null | undefined, nome: string) => texto(el, nome) === '1' || texto(el, nome) === 'true';

/** 'PT24H30M0S' → horas */
export function horasDeIso(d: string | null): number | null {
  if (!d) return null;
  const m = /^-?P(?:(\d+(?:\.\d+)?)Y)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(d.trim());
  if (!m) return null;
  const [, , , dd, h, mi, s] = m.map(x => (x === undefined ? 0 : Number(x))) as number[];
  const total = dd * 24 + h + mi / 60 + s / 3600;
  return d.trim().startsWith('-') ? -total : total;
}

export function isoDeHoras(h: number): string {
  const min = Math.round(h * 60);
  return `PT${Math.floor(min / 60)}H${min % 60}M0S`;
}

/** A data de um campo de data e hora; um fim à meia-noite é do dia anterior. */
function data(t: string | null, fim = false): string | null {
  if (!t) return null;
  const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?/.exec(t);
  if (!m) return null;
  if (fim && m[2] === '00' && m[3] === '00') {
    const d = new Date(`${m[1]}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  return m[1];
}

export function lerMspdi(xml: string): CronogramaPortavel {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const erro = doc.getElementsByTagName('parsererror')[0];
  if (erro) throw new Error('O arquivo não é um XML válido.');
  const proj = doc.documentElement;
  if (!proj || proj.localName !== 'Project') throw new Error('O arquivo não é um MS Project XML (falta o elemento Project).');

  const c = vazio();
  const minDia = numero(proj, 'MinutesPerDay') || 480;
  const horasDia = minDia / 60;
  c.nome = texto(proj, 'Title') ?? texto(proj, 'Name');
  c.inicio = data(texto(proj, 'StartDate'));
  c.dataStatus = data(texto(proj, 'StatusDate'));

  // o calendário do projeto
  const calUid = texto(proj, 'CalendarUID');
  const cals = filhos(filho(proj, 'Calendars') ?? proj, 'Calendar');
  const cal = cals.find(x => texto(x, 'UID') === calUid) ?? cals.find(x => bool(x, 'IsBaseCalendar')) ?? cals[0];
  const diasUteis: number[] = [];
  const excecoes: { data: string; util: boolean; nome?: string | null }[] = [];
  const expandir = (de: string | null, ate: string | null, util: boolean, nome: string | null) => {
    const a = data(de), b = data(ate, true) ?? a;
    if (!a || !b) return;
    let d = new Date(`${a}T00:00:00Z`);
    const fim = new Date(`${b}T00:00:00Z`);
    for (let n = 0; d <= fim && n < 400; n++) {
      excecoes.push({ data: d.toISOString().slice(0, 10), util, nome });
      d = new Date(d.getTime() + 86_400_000);
    }
  };
  if (cal) {
    for (const wd of filhos(filho(cal, 'WeekDays') ?? cal, 'WeekDay')) {
      const tipo = numero(wd, 'DayType');
      const util = bool(wd, 'DayWorking');
      if (tipo && tipo >= 1 && tipo <= 7) { if (util) diasUteis.push(tipo === 1 ? 7 : tipo - 1); }
      else if (tipo === 0) {
        const tp = filho(wd, 'TimePeriod');
        expandir(texto(tp, 'FromDate'), texto(tp, 'ToDate'), util, null);
      }
    }
    for (const ex of filhos(filho(cal, 'Exceptions') ?? cal, 'Exception')) {
      const tp = filho(ex, 'TimePeriod');
      const tipo = texto(ex, 'Type');
      if (tipo && tipo !== '1') c.avisos.push(`A exceção de calendário "${texto(ex, 'Name') ?? ''}" se repete; entrou só a primeira ocorrência.`);
      expandir(texto(tp, 'FromDate'), texto(tp, 'ToDate'), bool(ex, 'DayWorking'), texto(ex, 'Name'));
    }
  }
  c.calendario = { diasUteis: diasUteis.length ? diasUteis.sort() : [1, 2, 3, 4, 5], horasDia, excecoes };

  // as tarefas, na ordem do ID, com a hierarquia pelo nível
  const tarefasXml = filhos(filho(proj, 'Tasks') ?? proj, 'Task')
    .sort((a, b) => (numero(a, 'ID') ?? 0) - (numero(b, 'ID') ?? 0));
  const pilha: string[] = [];
  const duracoes = new Map<string, number>();
  const ligacoesXml: { para: string; el: Element }[] = [];
  let externas = 0, inativas = 0, porcento = 0, corridas = 0;
  for (const t of tarefasXml) {
    const uid = texto(t, 'UID');
    if (!uid || bool(t, 'IsNull')) continue;
    const nivel = numero(t, 'OutlineLevel') ?? 1;
    if (nivel === 0 || uid === '0') { c.nome ??= texto(t, 'Name'); continue; }
    if (bool(t, 'ExternalTask')) { externas++; continue; }
    if (texto(t, 'Active') === '0') { inativas++; continue; }
    pilha.length = Math.max(0, nivel - 1);
    const pai = nivel > 1 ? pilha[nivel - 2] ?? null : null;
    pilha[nivel - 1] = uid;

    const resumo = bool(t, 'Summary');
    let marco = bool(t, 'Milestone');
    const horas = horasDeIso(texto(t, 'Duration'));
    let dias = horas === null ? null : Math.round((horas / horasDia) * 100) / 100;
    if (marco && dias && dias > 0) {
      c.avisos.push(`"${texto(t, 'Name')}" era marco com duração; entrou como marco (duração zero).`);
      dias = 0;
    }
    if (!resumo && !marco && dias === 0) marco = true;
    const ct = numero(t, 'ConstraintType') ?? 0;
    const restricao = RESTRICOES[ct] ?? 'asap';
    const prog = numero(t, 'PercentComplete') ?? 0;
    const tarefa: TarefaPortavel = {
      chave: uid,
      pai,
      titulo: texto(t, 'Name') ?? 'Sem título',
      tipo: resumo ? 'fase' : marco ? 'marco' : 'tarefa',
      descricao: texto(t, 'Notes'),
      prioridade: prioridadeDeMsp(numero(t, 'Priority')),
      inicio: data(texto(t, 'Start')),
      prazo: data(texto(t, 'Finish'), !marco),
      duracao: resumo ? null : marco ? 0 : dias === null ? null : Math.max(1, Math.round(dias)),
      modo: bool(t, 'Manual') ? 'manual' : 'automatico',
      restricao,
      restricao_data: restricao === 'asap' || restricao === 'alap' ? null : data(texto(t, 'ConstraintDate'), restricao.startsWith('f') || restricao === 'mfo'),
      data_limite: data(texto(t, 'Deadline'), true),
      progresso: prog,
      estimativa_h: resumo ? null : (() => { const w = horasDeIso(texto(t, 'Work')); return w && w > 0 ? Math.round(w * 10) / 10 : null; })(),
      inicio_real: data(texto(t, 'ActualStart')),
      fim_real: data(texto(t, 'ActualFinish'), !marco),
      eap: texto(t, 'WBS') ?? texto(t, 'OutlineNumber'),
    };
    if (marco && tarefa.prazo) tarefa.inicio = tarefa.prazo;
    if (tarefa.inicio && tarefa.prazo && tarefa.prazo < tarefa.inicio) tarefa.prazo = tarefa.inicio;
    if (dias !== null) duracoes.set(uid, dias);
    c.tarefas.push(tarefa);
    for (const pl of filhos(t, 'PredecessorLink')) ligacoesXml.push({ para: uid, el: pl });
  }
  const chaves = new Set(c.tarefas.map(t => t.chave));
  for (const { para, el } of ligacoesXml) {
    const de = texto(el, 'PredecessorUID');
    if (bool(el, 'CrossProject')) { externas++; continue; }
    if (!de || !chaves.has(de)) continue;
    const tipo = LIGACAO_DE_MSP[texto(el, 'Type') ?? '1'] ?? 'fs';
    const bruto = numero(el, 'LinkLag') ?? 0;
    const formato = numero(el, 'LagFormat') ?? 7;
    let dias: number;
    if (formato === 19 || formato === 20) {
      porcento++;
      dias = ((bruto / 10) / 100) * (duracoes.get(de) ?? 0);
    } else if ([4, 6, 8, 10, 12].includes(formato)) {
      corridas++;
      dias = (bruto / 10 / 60 / 24) * (5 / 7);
    } else {
      dias = bruto / 10 / minDia;
    }
    c.relacoes.push({ de, para, tipo, defasagem: Math.round(dias) });
  }
  if (externas) c.avisos.push(`${externas} tarefa(s) ou ligação(ões) de outros projetos ficaram de fora.`);
  if (inativas) c.avisos.push(`${inativas} tarefa(s) inativa(s) ficaram de fora.`);
  if (porcento) c.avisos.push(`${porcento} defasagem(ns) em porcentagem viraram dias úteis aproximados.`);
  if (corridas) c.avisos.push(`${corridas} defasagem(ns) em dias corridos viraram dias úteis aproximados.`);

  // recursos de trabalho e atribuições
  for (const r of filhos(filho(proj, 'Resources') ?? proj, 'Resource')) {
    const uid = texto(r, 'UID'), nome = texto(r, 'Name');
    if (!uid || !nome || texto(r, 'Type') === '0' || texto(r, 'Type') === '2') continue;
    c.recursos.push({ chave: uid, nome, email: texto(r, 'EmailAddress') });
  }
  const recursos = new Set(c.recursos.map(r => r.chave));
  for (const a of filhos(filho(proj, 'Assignments') ?? proj, 'Assignment')) {
    const item = texto(a, 'TaskUID'), recurso = texto(a, 'ResourceUID');
    if (!item || !recurso || !chaves.has(item) || !recursos.has(recurso)) continue;
    const w = horasDeIso(texto(a, 'Work'));
    c.alocacoes.push({ item, recurso, unidades: numero(a, 'Units') ?? 1, trabalho_h: w && w > 0 ? Math.round(w * 10) / 10 : null });
  }
  return c;
}

/* ---------------- escrita ---------------- */

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  // XML 1.0 não aceita a maior parte dos caracteres de controle
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const tag = (nome: string, v: string | number | null | undefined) =>
  v === null || v === undefined || v === '' ? '' : `<${nome}>${typeof v === 'number' ? String(v) : esc(v)}</${nome}>`;

export interface OpcoesEscrita {
  /** o nome do plano (título do projeto) */
  nome: string;
  autor?: string | null;
  /** a data de criação (para testes) */
  agora?: string;
}

export function escreverMspdi(c: CronogramaPortavel, op: OpcoesEscrita): string {
  const horasDia = c.calendario?.horasDia ?? 8;
  const minDia = Math.round(horasDia * 60);
  const dias = c.calendario?.diasUteis?.length ? c.calendario.diasUteis : [1, 2, 3, 4, 5];
  const fimDia = (() => {
    const h = 8 + horasDia + (horasDia > 4 ? 1 : 0); // uma hora de almoço
    return `${String(Math.min(23, Math.floor(h))).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}:00`;
  })();
  const turnos = horasDia > 4
    ? `<WorkingTimes><WorkingTime><FromTime>08:00:00</FromTime><ToTime>12:00:00</ToTime></WorkingTime><WorkingTime><FromTime>13:00:00</FromTime><ToTime>${fimDia}</ToTime></WorkingTime></WorkingTimes>`
    : `<WorkingTimes><WorkingTime><FromTime>08:00:00</FromTime><ToTime>${fimDia}</ToTime></WorkingTime></WorkingTimes>`;
  const agora = op.agora ?? new Date().toISOString().slice(0, 19);

  // UIDs: 1, 2, 3… na ordem da EAP
  const uid = new Map<string, number>();
  c.tarefas.forEach((t, i) => uid.set(t.chave, i + 1));
  const nivel = new Map<string, number>();
  const numeros = new Map<string, string>();
  const contagem = new Map<string | null, number>();
  for (const t of c.tarefas) {
    const p = t.pai && uid.has(t.pai) ? t.pai : null;
    const n = (contagem.get(p) ?? 0) + 1;
    contagem.set(p, n);
    nivel.set(t.chave, p ? (nivel.get(p) ?? 1) + 1 : 1);
    numeros.set(t.chave, p ? `${numeros.get(p) ?? '1'}.${n}` : String(n));
  }
  const predecessoras = new Map<string, typeof c.relacoes>();
  for (const r of c.relacoes) {
    if (!uid.has(r.de) || !uid.has(r.para)) continue;
    if (!predecessoras.has(r.para)) predecessoras.set(r.para, []);
    predecessoras.get(r.para)!.push(r);
  }

  const dt = (d: string | null | undefined, hora: string) => (d ? `${d}T${hora}` : null);
  const tarefas = c.tarefas.map(t => {
    const marco = t.tipo === 'marco';
    const resumo = t.tipo === 'fase' && c.tarefas.some(x => x.pai === t.chave);
    const d = marco ? 0 : Math.max(1, t.duracao ?? 1);
    const r = t.restricao ?? 'asap';
    const links = (predecessoras.get(t.chave) ?? []).map(l => `<PredecessorLink>${tag('PredecessorUID', uid.get(l.de)!)}`
      + `${tag('Type', LIGACAO_PARA_MSP[l.tipo])}<CrossProject>0</CrossProject>${tag('LinkLag', Math.round(l.defasagem * minDia * 10))}`
      + '<LagFormat>7</LagFormat></PredecessorLink>').join('');
    return '<Task>'
      + tag('UID', uid.get(t.chave)!) + tag('ID', uid.get(t.chave)!) + tag('Name', t.titulo)
      + '<Type>0</Type><IsNull>0</IsNull>' + tag('CreateDate', agora)
      + tag('WBS', numeros.get(t.chave)!) + tag('OutlineNumber', numeros.get(t.chave)!) + tag('OutlineLevel', nivel.get(t.chave)!)
      + tag('Priority', prioridadeParaMsp(t.prioridade))
      + tag('Start', dt(t.inicio, marco ? fimDia : '08:00:00')) + tag('Finish', dt(t.prazo ?? t.inicio, fimDia))
      + (resumo ? '' : tag('Duration', isoDeHoras(d * horasDia)) + '<DurationFormat>7</DurationFormat>')
      + (t.estimativa_h ? tag('Work', isoDeHoras(t.estimativa_h)) : '')
      + tag('Manual', t.modo === 'manual' ? 1 : 0)
      + tag('Milestone', marco ? 1 : 0) + tag('Summary', resumo ? 1 : 0)
      + tag('PercentComplete', Math.round(t.progresso ?? 0))
      + tag('ActualStart', dt(t.inicio_real, '08:00:00')) + tag('ActualFinish', dt(t.fim_real, fimDia))
      + tag('ConstraintType', RESTRICOES.indexOf(r))
      + (r !== 'asap' && r !== 'alap' && t.restricao_data ? tag('ConstraintDate', dt(t.restricao_data, r.startsWith('f') || r === 'mfo' ? fimDia : '08:00:00')) : '')
      + tag('Deadline', dt(t.data_limite, fimDia))
      + tag('Notes', t.descricao ? `${t.codigo ? `${t.codigo}\n` : ''}${t.descricao}` : t.codigo ?? null)
      + '<Active>1</Active>'
      + links
      + '</Task>';
  }).join('\n');

  const ruid = new Map<string, number>();
  c.recursos.forEach((r, i) => ruid.set(r.chave, i + 1));
  const recursos = c.recursos.map(r => '<Resource>' + tag('UID', ruid.get(r.chave)!) + tag('ID', ruid.get(r.chave)!)
    + tag('Name', r.nome) + '<Type>1</Type><IsNull>0</IsNull><MaxUnits>1.00</MaxUnits><CalendarUID>1</CalendarUID></Resource>').join('\n');
  const duracaoDe = (chave: string) => {
    const t = c.tarefas.find(x => x.chave === chave);
    return t && t.tipo !== 'marco' ? Math.max(1, t.duracao ?? 1) : 0;
  };
  const atribuicoes = c.alocacoes.filter(a => uid.has(a.item) && ruid.has(a.recurso)).map((a, i) => '<Assignment>'
    + tag('UID', i + 1) + tag('TaskUID', uid.get(a.item)!) + tag('ResourceUID', ruid.get(a.recurso)!)
    + tag('Units', Math.round(a.unidades * 100) / 100)
    + tag('Work', isoDeHoras(a.trabalho_h ?? a.unidades * horasDia * duracaoDe(a.item)))
    + '</Assignment>').join('\n');

  const semana = [1, 2, 3, 4, 5, 6, 7].map(dt => {
    const iso = dt === 1 ? 7 : dt - 1;
    const util = dias.includes(iso);
    return `<WeekDay><DayType>${dt}</DayType><DayWorking>${util ? 1 : 0}</DayWorking>${util ? turnos : ''}</WeekDay>`;
  }).join('');
  const excecoes = (c.calendario?.excecoes ?? []).map(e => '<Exception><EnteredByOccurrences>0</EnteredByOccurrences>'
    + `<TimePeriod><FromDate>${e.data}T00:00:00</FromDate><ToDate>${e.data}T23:59:00</ToDate></TimePeriod>`
    + '<Occurrences>1</Occurrences>' + tag('Name', e.nome ?? (e.util ? 'Dia útil' : 'Folga'))
    + `<Type>1</Type><DayWorking>${e.util ? 1 : 0}</DayWorking>${e.util ? turnos : ''}</Exception>`).join('');

  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + '<Project xmlns="http://schemas.microsoft.com/project">\n'
    + '<SaveVersion>14</SaveVersion>' + tag('Name', `${op.nome}.xml`) + tag('Title', op.nome) + tag('Author', op.autor ?? null)
    + tag('CreationDate', agora) + tag('LastSaved', agora)
    + '<ScheduleFromStart>1</ScheduleFromStart>' + tag('StartDate', dt(c.inicio, '08:00:00'))
    + tag('StatusDate', dt(c.dataStatus, fimDia))
    + '<CalendarUID>1</CalendarUID><DefaultStartTime>08:00:00</DefaultStartTime>' + tag('DefaultFinishTime', fimDia)
    + tag('MinutesPerDay', minDia) + tag('MinutesPerWeek', minDia * dias.length) + '<DaysPerMonth>20</DaysPerMonth>'
    + '<DurationFormat>7</DurationFormat><WorkFormat>2</WorkFormat><NewTasksEffortDriven>0</NewTasksEffortDriven>'
    + '<HonorConstraints>1</HonorConstraints><MultipleCriticalPaths>0</MultipleCriticalPaths>\n'
    + `<Calendars><Calendar><UID>1</UID><Name>Padrão</Name><IsBaseCalendar>1</IsBaseCalendar><WeekDays>${semana}</WeekDays>`
    + (excecoes ? `<Exceptions>${excecoes}</Exceptions>` : '') + '</Calendar></Calendars>\n'
    + `<Tasks>\n${tarefas}\n</Tasks>\n<Resources>\n${recursos}\n</Resources>\n<Assignments>\n${atribuicoes}\n</Assignments>\n</Project>\n`;
}
