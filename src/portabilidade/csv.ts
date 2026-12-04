/* CSV: a planilha de cronograma, para o Excel, o Google Planilhas e o
   "Salvar como" do MS Project. Lê os cabeçalhos em português e em inglês
   (Nome/Name, Início/Start, Término/Finish, Duração/Duration,
   Predecessoras/Predecessors, Nível/Outline Level, EAP/WBS…) e a notação
   de predecessoras do MS Project ("3;5TI+2 dias;7II-1d", "3FS+2 days").
   Escreve com ponto e vírgula, vírgula decimal e BOM, como o Excel
   brasileiro abre sem perguntar nada. */

import type { Restricao, TipoLigacao } from '../motor/cronograma';
import { type CronogramaPortavel, type Prioridade, type TarefaPortavel, normalizarNome, statusPorProgresso, vazio } from './modelo';

/* ---------------- CSV cru ---------------- */

/** RFC 4180, com o separador descoberto pela primeira linha (; , ou tabulação). */
export function lerCsv(texto: string, separador?: string): string[][] {
  const t = texto.replace(/^﻿/, '');
  const primeira = t.split(/\r?\n/, 1)[0] ?? '';
  const sep = separador ?? ([';', '\t', ','] as const)
    .map(s => ({ s, n: primeira.split(s).length }))
    .sort((a, b) => b.n - a.n)[0].s;
  const linhas: string[][] = [];
  let campo = '', linha: string[] = [], aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"') {
        if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false;
      } else campo += c;
      continue;
    }
    if (c === '"' && campo === '') { aspas = true; continue; }
    if (c === sep) { linha.push(campo); campo = ''; continue; }
    if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      linha.push(campo); campo = '';
      if (linha.some(x => x.trim() !== '')) linhas.push(linha);
      linha = [];
      continue;
    }
    campo += c;
  }
  linha.push(campo);
  if (linha.some(x => x.trim() !== '')) linhas.push(linha);
  return linhas;
}

export function escreverCsv(linhas: (string | number | null | undefined)[][], sep = ';'): string {
  const cel = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? '' : typeof v === 'number' ? String(v).replace('.', ',') : v;
    return /[";\n\r,\t]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + linhas.map(l => l.map(cel).join(sep)).join('\r\n') + '\r\n';
}

/* ---------------- datas, durações e predecessoras ---------------- */

const MESES: Record<string, number> = {
  jan: 1, janeiro: 1, january: 1, fev: 2, fevereiro: 2, feb: 2, february: 2, mar: 3, marco: 3, march: 3,
  abr: 4, abril: 4, apr: 4, april: 4, mai: 5, maio: 5, may: 5, jun: 6, junho: 6, june: 6, jul: 7, julho: 7, july: 7,
  ago: 8, agosto: 8, aug: 8, august: 8, set: 9, setembro: 9, sep: 9, sept: 9, september: 9, out: 10, outubro: 10,
  oct: 10, october: 10, nov: 11, novembro: 11, november: 11, dez: 12, dezembro: 12, dec: 12, december: 12,
};

const doisDig = (n: number) => String(n).padStart(2, '0');
function montar(a: number, m: number, d: number): string | null {
  if (a < 100) a += a < 70 ? 2000 : 1900;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const x = new Date(Date.UTC(a, m - 1, d));
  if (x.getUTCMonth() !== m - 1) return null;
  return `${a}-${doisDig(m)}-${doisDig(d)}`;
}

/** Uma data de planilha: 2026-03-02, 02/03/2026, Seg 02/03/26 08:00, 2 de março de 2026, March 2, 2026. */
export function lerData(s: string | null | undefined, ordem: 'dmy' | 'mdy' = 'dmy'): string | null {
  const v = normalizarNome(String(s ?? '')).replace(/,/g, ' ');
  if (!v || v === 'na' || v === 'nd') return null;
  let m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(s));
  if (m) return montar(+m[1], +m[2], +m[3]);
  m = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(String(s));
  if (m) return ordem === 'mdy' ? montar(+m[3], +m[1], +m[2]) : montar(+m[3], +m[2], +m[1]);
  m = /(\d{1,2})(?: de)? ([a-z]+)\.?(?: de)? (\d{4})/.exec(v);
  if (m && MESES[m[2]]) return montar(+m[3], MESES[m[2]], +m[1]);
  m = /([a-z]+)\.? (\d{1,2}) (\d{4})/.exec(v);
  if (m && MESES[m[1]]) return montar(+m[3], MESES[m[1]], +m[2]);
  return null;
}

/** dd/mm ou mm/dd? Olha a coluna inteira: um número acima de 12 decide. */
export function ordemDasDatas(valores: string[], ingles: boolean): 'dmy' | 'mdy' {
  for (const v of valores) {
    const m = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(v ?? '');
    if (!m) continue;
    if (+m[1] > 12) return 'dmy';
    if (+m[2] > 12) return 'mdy';
  }
  return ingles ? 'mdy' : 'dmy';
}

/** A duração em dias úteis: "3 dias", "3d", "3 days", "24h", "2 sem", "1 mês", "4,5". */
export function lerDuracao(s: string | null | undefined, horasDia = 8): number | null {
  const v = normalizarNome(String(s ?? '').replace(',', '.')).replace(/\?$/, '');
  const m = /^(-?\d+(?:\.\d+)?)\s*([a-z]*)/.exec(v);
  if (!m) return null;
  const n = Number(m[1]);
  return n * fatorUnidade(m[2], horasDia);
}

function fatorUnidade(u: string, horasDia: number): number {
  if (!u || /^(d|dia|dias|day|days|dd|ed|edias)$/.test(u)) return 1;
  if (/^(h|hr|hrs|hora|horas|hour|hours)$/.test(u)) return 1 / horasDia;
  if (/^(m|min|mins|minuto|minutos|minute|minutes)$/.test(u)) return 1 / (horasDia * 60);
  if (/^(s|sem|sems|semana|semanas|w|wk|wks|week|weeks)$/.test(u)) return 5;
  if (/^(ms|mes|meses|mo|mon|mons|month|months)$/.test(u)) return 20;
  return 1;
}

const LIG: Record<string, TipoLigacao> = { ti: 'fs', fs: 'fs', ii: 'ss', ss: 'ss', tt: 'ff', ff: 'ff', it: 'sf', sf: 'sf' };

/** "3;5TI+2 dias;7II-1d" → [{id:'3',tipo:'fs',defasagem:0}, …] */
export function lerPredecessoras(s: string | null | undefined, horasDia = 8): { id: string; tipo: TipoLigacao; defasagem: number }[] {
  const r: { id: string; tipo: TipoLigacao; defasagem: number }[] = [];
  const bruto = String(s ?? '');
  for (const parte of bruto.split(bruto.includes(';') ? ';' : ',')) {
    const v = parte.trim();
    if (!v) continue;
    const m = /^([A-Za-z]*-?\d+(?:\.\d+)*)\s*(TI|II|TT|IT|FS|SS|FF|SF)?\s*(?:([+-])\s*(\d+(?:[.,]\d+)?)\s*([A-Za-zçê]*))?\s*$/i.exec(v);
    if (!m) continue;
    const tipo = LIG[(m[2] ?? 'fs').toLowerCase()] ?? 'fs';
    const lag = m[4] ? Number(m[4].replace(',', '.')) * fatorUnidade(normalizarNome(m[5] ?? ''), horasDia) * (m[3] === '-' ? -1 : 1) : 0;
    r.push({ id: m[1], tipo, defasagem: Math.round(lag) });
  }
  return r;
}

/* ---------------- o cronograma ---------------- */

const COLUNAS: Record<string, string[]> = {
  id: ['id', 'n', 'no', 'num', 'numero', 'linha', 'row'],
  titulo: ['nome', 'nome da tarefa', 'titulo', 'tarefa', 'name', 'task name', 'task', 'atividade', 'resumo da tarefa'],
  nivel: ['nivel', 'nivel da estrutura de topicos', 'nivel de estrutura de topicos', 'outline level', 'level'],
  eap: ['eap', 'wbs', 'edt', 'numero da estrutura de topicos', 'outline number'],
  inicio: ['inicio', 'start', 'data de inicio', 'start date', 'comeco', 'data inicial'],
  fim: ['termino', 'fim', 'finish', 'end', 'data de termino', 'finish date', 'end date', 'prazo', 'data final', 'due date'],
  duracao: ['duracao', 'duration', 'duracao dias', 'dias'],
  predecessoras: ['predecessoras', 'predecessores', 'predecessors', 'depende de', 'dependencias'],
  progresso: ['concluida', 'concluido', 'porcentagem concluida', 'complete', 'percent complete', 'progresso', 'progress'],
  recursos: ['nomes dos recursos', 'recursos', 'resource names', 'resources', 'responsavel', 'responsaveis', 'assignee', 'assigned to'],
  marco: ['marco', 'milestone'],
  resumo: ['resumo', 'summary'],
  descricao: ['notas', 'anotacoes', 'notes', 'descricao', 'description'],
  prioridade: ['prioridade', 'priority'],
  data_limite: ['data limite', 'deadline', 'prazo final'],
  tipo: ['tipo', 'type', 'tipo do item'],
  restricao: ['tipo de restricao', 'constraint type', 'restricao'],
  restricao_data: ['data da restricao', 'constraint date'],
  estimativa: ['trabalho', 'work', 'estimativa', 'estimativa h', 'horas estimadas'],
  etiquetas: ['etiquetas', 'tags', 'labels'],
  modo: ['modo', 'modo da tarefa', 'task mode', 'agendamento'],
  inicio_real: ['inicio real', 'actual start'],
  fim_real: ['termino real', 'fim real', 'actual finish'],
};

const RESTRICAO_TEXTO: [RegExp, Restricao][] = [
  [/(o )?mais cedo|as soon/, 'asap'], [/(o )?mais tarde|as late/, 'alap'],
  [/deve (iniciar|comecar)|must start/, 'mso'], [/deve terminar|must finish/, 'mfo'],
  [/nao (iniciar|comecar) antes|start no earlier/, 'snet'], [/nao (iniciar|comecar) depois|start no later/, 'snlt'],
  [/nao terminar antes|finish no earlier/, 'fnet'], [/nao terminar depois|finish no later/, 'fnlt'],
];

const lerBool = (s: string | undefined) => /^(sim|s|yes|y|true|1|verdadeiro|x)$/i.test(String(s ?? '').trim());

export function cronogramaDeCsv(texto: string, op: { horasDia?: number } = {}): CronogramaPortavel {
  const horasDia = op.horasDia ?? 8;
  const linhas = lerCsv(texto);
  if (linhas.length < 2) throw new Error('A planilha precisa de um cabeçalho e ao menos uma linha.');
  const cab = linhas[0].map(h => normalizarNome(h).replace(/[%()]/g, ' ').replace(/\s+/g, ' ').trim());
  const col: Record<string, number> = {};
  // o primeiro nome da lista que aparece vence ("Nomes dos recursos" antes de "Responsável")
  for (const [campo, nomes] of Object.entries(COLUNAS)) {
    for (const nome of nomes) {
      const k = cab.indexOf(nome);
      if (k >= 0) { col[campo] = k; break; }
    }
  }
  if (col.titulo === undefined) throw new Error('Não achei a coluna do nome da tarefa (Nome, Título, Name ou Task Name).');
  const ingles = cab.some(h => ['name', 'task name', 'start', 'finish', 'duration'].includes(h));
  const v = (l: string[], campo: string) => (col[campo] === undefined ? undefined : (l[col[campo]] ?? '').trim());
  const corpo = linhas.slice(1).filter(l => (v(l, 'titulo') ?? '') !== '');
  const ordem = ordemDasDatas(corpo.flatMap(l => [v(l, 'inicio') ?? '', v(l, 'fim') ?? '']), ingles);
  const c = vazio();
  const chaveDe = new Map<string, string>(); // id da planilha → chave
  const pilha: string[] = [];
  const porEap = new Map<string, string>();
  const recursos = new Map<string, string>();

  corpo.forEach((l, i) => {
    const chave = String(i + 1);
    const idPlanilha = v(l, 'id') || chave;
    chaveDe.set(idPlanilha, chave);
    // a hierarquia: pelo nível, ou pela EAP (1.2.3 é filho de 1.2)
    let pai: string | null = null;
    const nivel = Number(v(l, 'nivel'));
    const eap = v(l, 'eap');
    if (Number.isFinite(nivel) && nivel >= 1) {
      pilha.length = nivel - 1;
      pai = nivel > 1 ? pilha[nivel - 2] ?? null : null;
      pilha[nivel - 1] = chave;
    } else if (eap) {
      porEap.set(eap, chave);
      const p = eap.includes('.') ? eap.slice(0, eap.lastIndexOf('.')) : null;
      pai = p ? porEap.get(p) ?? null : null;
    }
    const tipoTexto = normalizarNome(v(l, 'tipo') ?? '');
    const marco = lerBool(v(l, 'marco')) || /^(marco|milestone)$/.test(tipoTexto);
    const resumo = lerBool(v(l, 'resumo')) || /^(fase|resumo|summary|phase)$/.test(tipoTexto);
    let duracao = lerDuracao(v(l, 'duracao'), horasDia);
    const inicio = lerData(v(l, 'inicio'), ordem);
    let prazo = lerData(v(l, 'fim'), ordem);
    const ehMarco = marco || (!resumo && duracao === 0);
    if (ehMarco) { duracao = 0; prazo = prazo ?? inicio; }
    const progTexto = (v(l, 'progresso') ?? '').replace('%', '').replace(',', '.').trim();
    const prog = progTexto === '' ? 0 : Math.max(0, Math.min(100, Number(progTexto) <= 1 && progTexto.includes('.') ? Number(progTexto) * 100 : Number(progTexto) || 0));
    const rt = normalizarNome(v(l, 'restricao') ?? '');
    const restricao = (RESTRICAO_TEXTO.find(([rx]) => rx.test(rt))?.[1]) ?? (/^(asap|alap|mso|mfo|snet|snlt|fnet|fnlt)$/.test(rt) ? rt as Restricao : 'asap');
    const prioTexto = normalizarNome(v(l, 'prioridade') ?? '');
    const prioridade: Prioridade | null = /urgent/.test(prioTexto) ? 'urgente' : /alta|high/.test(prioTexto) ? 'alta'
      : /baixa|low/.test(prioTexto) ? 'baixa' : /media|medium|normal/.test(prioTexto) ? 'media'
      : /^\d+$/.test(prioTexto) ? (+prioTexto >= 900 ? 'urgente' : +prioTexto >= 650 ? 'alta' : +prioTexto >= 350 ? 'media' : 'baixa') : null;
    // a coluna de trabalho: número solto é hora; com unidade ("24h", "3 dias"), converte
    const estTexto = v(l, 'estimativa') ?? '';
    let estimativaH: number | null = null;
    if (estTexto) {
      const num = Number(estTexto.replace(',', '.'));
      if (Number.isFinite(num)) estimativaH = num;
      else {
        const dias = lerDuracao(estTexto, horasDia);
        estimativaH = dias === null ? null : Math.round(dias * horasDia * 10) / 10;
      }
    }
    const tarefa: TarefaPortavel = {
      chave, pai,
      titulo: v(l, 'titulo')!.slice(0, 300),
      tipo: resumo ? 'fase' : ehMarco ? 'marco' : 'tarefa',
      descricao: v(l, 'descricao') || null,
      status: statusPorProgresso(prog),
      prioridade,
      inicio: ehMarco ? prazo ?? inicio : inicio,
      prazo: prazo ?? (ehMarco ? inicio : null),
      duracao: resumo ? null : duracao === null ? null : ehMarco ? 0 : Math.max(1, Math.round(duracao)),
      modo: /manual/.test(normalizarNome(v(l, 'modo') ?? '')) ? 'manual' : 'automatico',
      restricao,
      restricao_data: restricao === 'asap' || restricao === 'alap' ? null : lerData(v(l, 'restricao_data'), ordem),
      data_limite: lerData(v(l, 'data_limite'), ordem),
      progresso: prog,
      estimativa_h: estimativaH,
      inicio_real: lerData(v(l, 'inicio_real'), ordem),
      fim_real: lerData(v(l, 'fim_real'), ordem),
      etiquetas: (v(l, 'etiquetas') ?? '').split(/[,;]/).map(x => x.trim()).filter(Boolean).slice(0, 12),
      eap: eap ?? null,
    };
    if (tarefa.inicio && tarefa.prazo && tarefa.prazo < tarefa.inicio) tarefa.prazo = tarefa.inicio;
    c.tarefas.push(tarefa);

    for (const parte of (v(l, 'recursos') ?? '').split(/[;,](?![^[]*\])/)) {
      const nome = parte.replace(/\[[^\]]*\]/g, '').trim();
      if (!nome) continue;
      const unidades = /\[(\d+(?:[.,]\d+)?)\s*%\]/.exec(parte);
      const k = normalizarNome(nome);
      if (!recursos.has(k)) { recursos.set(k, `r${recursos.size + 1}`); c.recursos.push({ chave: recursos.get(k)!, nome }); }
      c.alocacoes.push({ item: chave, recurso: recursos.get(k)!, unidades: unidades ? Number(unidades[1].replace(',', '.')) / 100 : 1 });
    }
  });
  // as predecessoras, depois de todas as linhas (podem apontar para a frente)
  corpo.forEach((l, i) => {
    for (const p of lerPredecessoras(v(l, 'predecessoras'), horasDia)) {
      const de = chaveDe.get(p.id);
      if (!de) { c.avisos.push(`Linha ${i + 2}: a predecessora ${p.id} não existe na planilha.`); continue; }
      c.relacoes.push({ de, para: String(i + 1), tipo: p.tipo, defasagem: p.defasagem });
    }
  });
  // tarefa com filhos é fase
  const comFilhos = new Set(c.tarefas.map(t => t.pai).filter(Boolean));
  for (const t of c.tarefas) if (comFilhos.has(t.chave) && t.tipo !== 'fase') { t.tipo = 'fase'; t.duracao = null; }
  return c;
}

/* ---------------- escrita ---------------- */

const LIG_PT: Record<TipoLigacao, string> = { fs: 'TI', ss: 'II', ff: 'TT', sf: 'IT' };
const TIPO_PT: Record<string, string> = { tarefa: 'Tarefa', fase: 'Fase', marco: 'Marco' };
const RESTRICAO_PT: Record<Restricao, string> = {
  asap: 'O mais cedo possível', alap: 'O mais tarde possível', mso: 'Deve iniciar em', mfo: 'Deve terminar em',
  snet: 'Não iniciar antes de', snlt: 'Não iniciar depois de', fnet: 'Não terminar antes de', fnlt: 'Não terminar depois de',
};
const STATUS_PT: Record<string, string> = { backlog: 'Backlog', a_fazer: 'A fazer', fazendo: 'Fazendo', revisao: 'Revisão', concluida: 'Concluída' };
const PRIO_PT: Record<string, string> = { baixa: 'Baixa', media: 'Média', alta: 'Alta', urgente: 'Urgente' };

export const dataBr = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

export interface ExtrasCsv {
  nomeResponsavel?: (t: TarefaPortavel) => string;
  folga?: (t: TarefaPortavel) => number | null;
  critica?: (t: TarefaPortavel) => boolean;
}

export function csvDoCronograma(c: CronogramaPortavel, x: ExtrasCsv = {}): string {
  const id = new Map(c.tarefas.map((t, i) => [t.chave, i + 1]));
  const nivel = new Map<string, number>();
  for (const t of c.tarefas) nivel.set(t.chave, t.pai && nivel.has(t.pai) ? nivel.get(t.pai)! + 1 : 1);
  const preds = new Map<string, string[]>();
  for (const r of c.relacoes) {
    if (!id.has(r.de) || !id.has(r.para)) continue;
    const lag = r.defasagem ? `${r.defasagem > 0 ? '+' : '-'}${Math.abs(r.defasagem)} ${Math.abs(r.defasagem) === 1 ? 'dia' : 'dias'}` : '';
    const txt = `${id.get(r.de)}${r.tipo === 'fs' && !lag ? '' : LIG_PT[r.tipo]}${lag}`;
    if (!preds.has(r.para)) preds.set(r.para, []);
    preds.get(r.para)!.push(txt);
  }
  const nomesRec = new Map(c.recursos.map(r => [r.chave, r.nome]));
  const recursosDe = (chave: string) => c.alocacoes.filter(a => a.item === chave)
    .map(a => `${nomesRec.get(a.recurso) ?? ''}${a.unidades !== 1 ? `[${Math.round(a.unidades * 100)}%]` : ''}`).filter(Boolean).join('; ');
  const cab = ['Id', 'EAP', 'Código', 'Nome', 'Tipo', 'Nível', 'Status', 'Prioridade', 'Responsável', 'Recursos', 'Início', 'Término',
    'Duração', '% concluída', 'Predecessoras', 'Folga total', 'Crítica', 'Data limite', 'Restrição', 'Data da restrição',
    'Estimativa (h)', 'Início real', 'Término real', 'Modo', 'Etiquetas', 'Descrição'];
  const linhas = c.tarefas.map(t => [
    id.get(t.chave)!, t.eap ?? '', t.codigo ?? '', t.titulo, TIPO_PT[t.tipo] ?? t.tipo, nivel.get(t.chave)!,
    t.status ? STATUS_PT[t.status] ?? t.status : '', t.prioridade ? PRIO_PT[t.prioridade] ?? t.prioridade : '',
    x.nomeResponsavel?.(t) ?? '', recursosDe(t.chave), dataBr(t.inicio), dataBr(t.prazo),
    t.tipo === 'fase' ? '' : `${t.tipo === 'marco' ? 0 : t.duracao ?? ''} ${(t.duracao ?? 0) === 1 ? 'dia' : 'dias'}`,
    t.progresso ?? 0, (preds.get(t.chave) ?? []).join(';'),
    x.folga ? x.folga(t) ?? '' : '', x.critica ? (x.critica(t) ? 'Sim' : 'Não') : '',
    dataBr(t.data_limite), RESTRICAO_PT[t.restricao ?? 'asap'], dataBr(t.restricao_data),
    t.estimativa_h ?? '', dataBr(t.inicio_real), dataBr(t.fim_real), t.modo === 'manual' ? 'Manual' : 'Automático',
    (t.etiquetas ?? []).join(', '), t.descricao ?? '',
  ]);
  return escreverCsv([cab, ...linhas]);
}
