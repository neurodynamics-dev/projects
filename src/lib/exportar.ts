/* O plano calculado no modelo portável (src/portabilidade), para sair em
   MS Project XML, CSV, JSON ou iCalendar. As datas são as do cálculo;
   as pessoas saem só com o nome (o e-mail não sai do SOMA). */

import { PROJECTS_URL } from '../config';
import { dia, iso } from '../motor/datas';
import { desvioDaLinhaDeBase } from '../motor/sprints';
import { csvDoCronograma, dataBr, escreverCsv } from '../portabilidade/csv';
import { escreverIcal, type EventoIcal } from '../portabilidade/ical';
import { lerExtras, pessoasDosExtras } from '../portabilidade/extras';
import { escreverJson } from '../portabilidade/json';
import { type CronogramaPortavel, vazio } from '../portabilidade/modelo';
import { escreverMspdi } from '../portabilidade/mspdi';
import { sb } from './supabase';
import type { PlanoCalculado } from './plano';
import type { Hora, RelatorioStatus } from './tipos';

/** As descrições dos cartões (o plano só traz se tem ou não). */
export async function descricoesDe(ids: string[]): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  for (let k = 0; k < ids.length; k += 150) {
    const { data, error } = await sb.from('atividades').select('id,descricao').in('id', ids.slice(k, k + 150));
    if (error) throw new Error(error.message);
    for (const r of (data ?? []) as { id: string; descricao: string | null }[]) if (r.descricao) m.set(r.id, r.descricao);
  }
  return m;
}

export function cronogramaDoPlano(pc: PlanoCalculado, nomeDe: (r: number) => string, descricoes?: Map<string, string>): CronogramaPortavel {
  const d = pc.dados, p = d.plano, r = pc.resultado.itens;
  const c = vazio();
  c.nome = `${p.codigo} ${p.nome}`;
  c.inicio = pc.inicioProjeto;
  c.fimAlvo = p.fim_alvo;
  c.dataStatus = p.data_status;
  const excecoes: { data: string; util: boolean; nome: string | null }[] = [];
  if (p.usar_feriados) {
    let n = 0;
    for (const f of d.feriados) {
      for (let x = dia(f.inicio); x <= dia(f.fim ?? f.inicio) && n < 800; x++, n++) excecoes.push({ data: iso(x), util: false, nome: f.nome });
    }
  }
  for (const e of d.excecoes) {
    const k = excecoes.findIndex(x => x.data === e.data);
    if (k >= 0) excecoes.splice(k, 1);
    excecoes.push({ data: e.data, util: e.util, nome: e.nome });
  }
  excecoes.sort((a, b) => (a.data < b.data ? -1 : 1));
  c.calendario = { diasUteis: p.dias_uteis.map(Number), horasDia: pc.horasDia, excecoes };

  for (const no of pc.arvore.lista) {
    const it = no.item.cartao;
    const k = r.get(it.id);
    c.tarefas.push({
      chave: it.id,
      pai: no.pai?.item.id ?? null,
      titulo: it.titulo,
      tipo: no.filhos.length ? 'fase' : it.tipo,
      descricao: descricoes?.get(it.id) ?? null,
      status: it.status,
      prioridade: it.prioridade,
      inicio: k?.inicio ?? it.inicio,
      prazo: k?.prazo ?? it.prazo,
      duracao: k?.duracao ?? it.duracao,
      modo: it.modo,
      restricao: it.restricao,
      restricao_data: it.restricao_data,
      data_limite: it.data_limite,
      progresso: it.progresso,
      estimativa_h: it.estimativa_h,
      inicio_real: it.inicio_real,
      fim_real: it.fim_real,
      etiquetas: it.etiquetas,
      eap: no.eap,
      codigo: it.codigo,
      responsavel: it.responsavel,
    });
  }
  const noPlano = new Set(d.itens.map(i => i.id));
  for (const l of pc.ligacoes) if (noPlano.has(l.de) && noPlano.has(l.para)) c.relacoes.push({ de: l.de, para: l.para, tipo: l.tipo, defasagem: l.defasagem ?? 0 });
  const pessoas = new Set<number>();
  for (const a of d.alocacoes) {
    if (!noPlano.has(a.atividade_id)) continue;
    pessoas.add(a.registro);
    c.alocacoes.push({ item: a.atividade_id, recurso: `r${a.registro}`, unidades: Number(a.unidades), trabalho_h: a.trabalho_h });
  }
  // os responsáveis também, mesmo sem alocação: na importação, a prévia mostra cada pessoa que o arquivo traz
  for (const t of c.tarefas) if (t.responsavel) pessoas.add(t.responsavel);
  for (const reg of [...pessoas].sort((a, b) => a - b)) c.recursos.push({ chave: `r${reg}`, nome: nomeDe(reg), registro: reg });
  return c;
}

export function baixar(nome: string, conteudo: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const nomeArquivo = (pc: PlanoCalculado, sufixo: string) => `${pc.dados.plano.codigo}-${sufixo}`;

export function exportarMspdi(pc: PlanoCalculado, c: CronogramaPortavel, autor: string | null) {
  baixar(nomeArquivo(pc, 'cronograma.xml'), escreverMspdi(c, { nome: c.nome ?? pc.dados.plano.codigo, autor: autor ?? undefined }), 'application/xml;charset=utf-8');
}

export function exportarCsv(pc: PlanoCalculado, c: CronogramaPortavel, nomeDe: (r: number) => string) {
  const r = pc.resultado.itens;
  const csv = csvDoCronograma(c, {
    nomeResponsavel: t => (t.responsavel ? nomeDe(t.responsavel) : ''),
    folga: t => r.get(t.chave)?.folgaTotal ?? null,
    critica: t => r.get(t.chave)?.critica ?? false,
  });
  baixar(nomeArquivo(pc, 'cronograma.csv'), csv, 'text/csv;charset=utf-8');
}

/**
 * O plano inteiro em JSON: o cronograma e o resto (extras). Quem os extras
 * citam (o responsável de um risco, quem está engajado, as colunas de um
 * quadro por pessoa) entra nos recursos, com o nome: na importação, a
 * prévia mostra cada pessoa que o arquivo traz.
 */
export async function exportarJson(pc: PlanoCalculado, c: CronogramaPortavel, nomeDe: (r: number) => string) {
  const id = pc.dados.plano.id;
  const [riscos, status, horas] = await Promise.all([
    sb.from('pj_riscos').select('*').eq('plano_id', id).order('numero'),
    sb.from('pj_status').select('*').eq('plano_id', id).order('data'),
    sb.from('pj_horas').select('id,atividade_id,registro,data,horas,categoria,descricao,estado').eq('plano_id', id).order('data'),
  ]);
  const { eu: _eu, ...plano } = pc.dados.plano;
  const extras = {
    linhas_base: pc.dados.linhas_base,
    linha_base_ativa: pc.dados.linha_base,
    engajamentos: pc.dados.engajamentos,
    quadros: pc.dados.quadros.map(q => ({
      nome: q.nome, tipo: q.tipo, config: q.config,
      colunas: q.colunas.map(k => ({ nome: k.nome, ordem: k.ordem, cor: k.cor, wip: k.wip, conclui: k.conclui })),
      // no quadro manual, onde cada cartão está: a coluna é a posição dela em colunas
      cartoes: q.tipo !== 'manual' ? [] : q.cartoes
        .map(k => ({ atividade_id: k.atividade_id, coluna: q.colunas.findIndex(x => x.id === k.coluna_id), ordem: k.ordem }))
        .filter(k => k.coluna >= 0),
    })),
    riscos: (riscos.data ?? []) as Record<string, unknown>[],
    status: status.data ?? [],
    horas: horas.data ?? [],
  };
  const temRecurso = new Set(c.recursos.map(r => r.registro));
  const recursos = [...c.recursos];
  for (const reg of pessoasDosExtras(lerExtras(extras, plano.linha_base_ativa, new Set(c.tarefas.map(t => t.chave)), []))) {
    if (!temRecurso.has(reg)) recursos.push({ chave: `r${reg}`, nome: nomeDe(reg), registro: reg });
  }
  recursos.sort((a, b) => (a.registro ?? 0) - (b.registro ?? 0));
  const texto = escreverJson({
    exportado_em: new Date().toISOString(),
    origem: `${PROJECTS_URL}/#/p/${pc.dados.plano.codigo}`,
    plano,
    cronograma: { ...c, recursos },
    extras,
  });
  baixar(nomeArquivo(pc, 'plano.json'), texto, 'application/json;charset=utf-8');
}

export function exportarIcal(pc: PlanoCalculado, todas: boolean) {
  const r = pc.resultado.itens;
  const eventos: EventoIcal[] = [];
  for (const no of pc.arvore.lista) {
    const it = no.item.cartao;
    const k = r.get(it.id);
    if (!k) continue;
    if (!todas && it.tipo !== 'marco') continue;
    if (todas && no.filhos.length) continue;
    eventos.push({
      uid: `${it.id}@projects.neurodynamics.dev`,
      titulo: `${it.tipo === 'marco' ? 'Marco: ' : ''}${it.titulo} (${it.codigo})`,
      inicio: it.tipo === 'marco' ? k.prazo : k.inicio,
      fim: k.prazo,
      descricao: `${pc.dados.plano.codigo} ${pc.dados.plano.nome}${k.critica ? '\nNo caminho crítico' : ''}`,
      url: `${PROJECTS_URL}/#/t/${it.codigo}`,
      categorias: [pc.dados.plano.codigo],
    });
  }
  baixar(nomeArquivo(pc, todas ? 'tarefas.ics' : 'marcos.ics'), escreverIcal(`${pc.dados.plano.codigo} ${todas ? 'tarefas' : 'marcos'}`, eventos), 'text/calendar;charset=utf-8');
}

/** As horas do plano numa planilha (para a folha de pagamento, a prestação de contas). */
export function exportarHorasCsv(codigo: string, hs: Hora[], nomeDe: (r: number) => string, codigoDe: (id: string | null) => string) {
  const linhas: (string | number | null)[][] = [['Data', 'Registro', 'Pessoa', 'Tarefa', 'Categoria', 'Horas', 'Descrição', 'Estado', 'Motivo']];
  for (const h of [...hs].sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : a.registro - b.registro))) {
    linhas.push([dataBr(h.data), h.registro, nomeDe(h.registro), codigoDe(h.atividade_id), h.categoria, Number(h.horas), h.descricao, h.estado, h.motivo]);
  }
  baixar(`${codigo}-horas.csv`, escreverCsv(linhas), 'text/csv;charset=utf-8');
}

/** Um relatório de status em Markdown (para colar num e-mail, num wiki ou no git). */
export function exportarStatusMd(codigo: string, nomePlano: string, r: RelatorioStatus, rotuloSaude: string, autor: string, sprint?: number, diasSprint?: number) {
  const partes = [
    `# ${codigo} ${nomePlano}: status ${sprint !== undefined ? `da S${sprint} (${dataBr(r.data)})` : `de ${dataBr(r.data)}`}`,
    '',
    `**Saúde:** ${rotuloSaude}  `,
    `**Autor:** ${autor}`,
    '',
    '## Resumo',
    '',
    r.resumo,
  ];
  if (r.realizacoes) partes.push('', '## Realizações', '', r.realizacoes);
  if (r.proximos) partes.push('', '## Próximos passos', '', r.proximos);
  const i = r.indicadores as Record<string, unknown>;
  if (i && typeof i === 'object' && 'progresso' in i) {
    const evm = (i.evm ?? {}) as Record<string, unknown>;
    partes.push('', '## Indicadores', '', '| Indicador | Valor |', '| --- | --- |',
      `| Progresso | ${String(i.progresso ?? '')}% |`,
      `| Tarefas concluídas | ${String(i.concluidas ?? '')} de ${String(i.tarefas ?? '')} |`);
    const sp = i.sprint as { numero?: number; entregues?: number; pendentes?: number } | undefined;
    if (sp && typeof sp.numero === 'number') {
      partes.push(`| Entregues na S${sp.numero} | ${String(sp.entregues ?? '')} |`, `| A entregar na S${sp.numero} | ${String(sp.pendentes ?? '')} |`);
    }
    partes.push(
      `| Atrasadas | ${String(i.atrasadas ?? '')} |`,
      `| Marcos atrasados | ${String(i.marcos_atrasados ?? '')} |`);
    if (typeof i.desvio_fim === 'number' && diasSprint) {
      partes.push(`| Término | ${desvioDaLinhaDeBase(i.desvio_fim, diasSprint)} |`);
    }
    partes.push(`| SPI | ${evm.spi == null ? 'n/d' : String(evm.spi).replace('.', ',')} |`);
    if (evm.cpi != null) partes.push(`| CPI | ${String(evm.cpi).replace('.', ',')} |`);
  }
  partes.push('', `<sub>${PROJECTS_URL}/#/p/${codigo}/status</sub>`, '');
  baixar(`${codigo}-status-${r.data}.md`, partes.join('\n'), 'text/markdown;charset=utf-8');
}
