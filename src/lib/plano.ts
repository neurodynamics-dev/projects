/* Do banco para o motor e de volta. O cronograma é calculado aqui, no
   navegador, com o motor (src/motor); o banco guarda o resultado. Toda
   edição feita no Projects já sai recalculada (a tarefa editada e as que
   andam com ela, numa gravação só, como no MS Project). O que mudou por
   fora (um prazo trocado no quadro do SOMA, um feriado novo) aparece como
   diferença, e quem edita o plano decide gravar. */

import { Calendario } from '../motor/calendario';
import {
  calcularCronograma, type ItemCalculado, type ItemExterno, type ItemPlano, type Ligacao, type ResultadoCronograma,
  TIPOS_LIGACAO, type TipoLigacao,
} from '../motor/cronograma';
import { dia, hoje, iso } from '../motor/datas';
import { arvoreEap, type Arvore } from '../motor/eap';
import type { Alocacao } from '../motor/recursos';
import { type Cadencia, cadenciaDe, diasPorSprint } from '../motor/sprints';
import type { DadosPlano, Item, ItemLinhaBase } from './tipos';

/** o item como o motor o vê, com o cartão junto (para a tabela e o Gantt) */
export interface ItemMotor extends ItemPlano { cartao: Item }

export interface PlanoCalculado {
  dados: DadosPlano;
  calendario: Calendario;
  horasDia: number;
  entrada: ItemMotor[];
  ligacoes: Ligacao[];
  externos: ItemExterno[];
  resultado: ResultadoCronograma;
  arvore: Arvore<ItemMotor>;
  porId: Map<string, Item>;
  linhaBase: Map<string, ItemLinhaBase>;
  alocacoes: Alocacao[];
  inicioProjeto: string;
  /** a cadência das sprints do plano (a dele ou a da equipe) */
  cadencia: Cadencia;
  /** os dias úteis de uma sprint do plano: a régua das durações */
  diasSprint: number;
}

export type Edicao = Partial<Omit<ItemPlano, 'id'>>;

export function horasDoDia(d: DadosPlano): number {
  return Number(d.plano.horas_dia ?? d.config?.horas_dia ?? 8) || 8;
}

/** A cadência das sprints do plano: a dele, se tem; senão, a da equipe. */
export function cadenciaDoPlano(d: Pick<DadosPlano, 'plano' | 'config'>): Cadencia {
  return cadenciaDe(d.plano, d.config);
}

/** Os dias úteis de uma sprint do plano (as semanas vezes os dias úteis da semana). */
export function diasSprintDe(d: Pick<DadosPlano, 'plano' | 'config'>): number {
  return diasPorSprint(cadenciaDoPlano(d), d.plano.dias_uteis?.length || 5);
}

export function calendarioDe(d: DadosPlano): Calendario {
  const ancora = d.plano.inicio ?? d.itens.find(i => i.inicio)?.inicio ?? iso(hoje());
  return new Calendario({
    diasUteis: d.plano.dias_uteis,
    usarFeriados: d.plano.usar_feriados,
    feriados: d.feriados,
    excecoes: d.excecoes,
  }, dia(ancora));
}

export function paraMotor(i: Item): ItemMotor {
  return {
    id: i.id, paiId: i.pai_id, ordem: i.ordem, tipo: i.tipo, modo: i.modo,
    inicio: i.inicio, prazo: i.prazo, duracao: i.duracao,
    restricao: i.restricao, restricaoData: i.restricao_data, dataLimite: i.data_limite,
    progresso: i.progresso, inicioReal: i.inicio_real, fimReal: i.fim_real,
    cartao: i,
  };
}

const ehLigacao = (t: string): t is TipoLigacao => (TIPOS_LIGACAO as readonly string[]).includes(t);

/** O início do plano: o gravado, ou o primeiro início, ou hoje. */
export function inicioDoPlano(d: DadosPlano): string {
  if (d.plano.inicio) return d.plano.inicio;
  let m: string | null = null;
  for (const i of d.itens) if (i.inicio && (!m || i.inicio < m)) m = i.inicio;
  return m ?? iso(hoje());
}

/** Calcula o plano, com edições ainda não gravadas por cima (para prever). */
export function calcular(d: DadosPlano, edicoes?: Map<string, Edicao>, op: { naoAntesDe?: string | null; inicioMinimo?: Map<string, string> } = {}): PlanoCalculado {
  const calendario = calendarioDe(d);
  const entrada = d.itens.map(i => {
    const base = paraMotor(i);
    const e = edicoes?.get(i.id);
    const m = op.inicioMinimo?.get(i.id);
    return { ...base, ...(e ?? {}), ...(m ? { inicioMinimo: m } : {}), cartao: i } as ItemMotor;
  });
  const ligacoes: Ligacao[] = d.relacoes
    .filter(r => ehLigacao(r.tipo))
    .map(r => ({ de: r.de_id, para: r.para_id, tipo: r.tipo as TipoLigacao, defasagem: r.defasagem }));
  const externos: ItemExterno[] = d.externos.map(x => ({ id: x.id, tipo: x.tipo, inicio: x.inicio, prazo: x.prazo }));
  const inicioProjeto = inicioDoPlano(d);
  const resultado = calcularCronograma(entrada, ligacoes, calendario,
    { inicioProjeto, fimAlvo: d.plano.fim_alvo, naoAntesDe: op.naoAntesDe ?? null }, externos);
  return {
    dados: d, calendario, horasDia: horasDoDia(d), entrada, ligacoes, externos, resultado,
    arvore: arvoreEap(entrada),
    porId: new Map(d.itens.map(i => [i.id, i])),
    linhaBase: new Map(d.linha_base.map(b => [b.atividade_id, b])),
    alocacoes: d.alocacoes.map(a => ({ atividadeId: a.atividade_id, registro: a.registro, unidades: Number(a.unidades), trabalhoH: a.trabalho_h })),
    inicioProjeto,
    cadencia: cadenciaDoPlano(d),
    diasSprint: diasSprintDe(d),
  };
}

/** Uma linha de pj_itens_salvar: só os campos que mudaram. */
export interface LinhaSalvar {
  id: string;
  [campo: string]: unknown;
}

/** O que o cálculo mudou em relação ao gravado (datas, duração, folga, caminho crítico). */
export function diferencas(pc: PlanoCalculado, alem?: Map<string, Edicao>): LinhaSalvar[] {
  const r: LinhaSalvar[] = [];
  for (const i of pc.dados.itens) {
    const c = pc.resultado.itens.get(i.id);
    if (!c) continue;
    const l: LinhaSalvar = { id: i.id };
    let mudou = false;
    const por = (campo: string, v: unknown) => { l[campo] = v; mudou = true; };
    if (c.inicio !== i.inicio) por('inicio', c.inicio);
    if (c.prazo !== i.prazo) por('prazo', c.prazo);
    const dur = i.tipo === 'marco' && !c.resumo ? 0 : c.duracao;
    if (dur !== i.duracao) por('duracao', dur);
    if (c.folgaTotal !== i.folga_total) por('folga_total', c.folgaTotal);
    if (c.critica !== i.critica) por('critica', c.critica);
    // os campos editados à mão vão junto, mesmo que o cálculo não os mude
    const e = alem?.get(i.id);
    if (e) {
      for (const [k, v] of Object.entries(e)) {
        const campo = CAMPO_BANCO[k];
        if (campo && !(campo in l)) por(campo, v ?? null);
      }
    }
    if (mudou) {
      // o banco confere prazo >= início com os dois; mande sempre o par
      if ('inicio' in l || 'prazo' in l) { l.inicio = c.inicio; l.prazo = c.prazo; }
      r.push(l);
    }
  }
  return r;
}

/** o nome do campo no banco, para cada campo do motor */
export const CAMPO_BANCO: Record<string, string> = {
  paiId: 'pai_id', ordem: 'ordem', tipo: 'tipo', modo: 'modo', inicio: 'inicio', prazo: 'prazo', duracao: 'duracao',
  restricao: 'restricao', restricaoData: 'restricao_data', dataLimite: 'data_limite', progresso: 'progresso',
  inicioReal: 'inicio_real', fimReal: 'fim_real',
};

/** Prevê uma edição e devolve o que gravar (a tarefa e as que andam com ela). */
export function planejar(d: DadosPlano, edicoes: Map<string, Edicao>, op: { naoAntesDe?: string | null } = {}): { pc: PlanoCalculado; linhas: LinhaSalvar[] } {
  const pc = calcular(d, edicoes, op);
  return { pc, linhas: diferencas(pc, edicoes) };
}

/** O texto curto do que fixou o início de uma tarefa (o inspetor). */
export function textoDirecionador(c: ItemCalculado, porId: Map<string, Item>, externos: DadosPlano['externos']): string {
  const d = c.direcionador;
  const nomeDe = (id: string) => {
    const i = porId.get(id);
    if (i) return `${i.codigo} ${i.titulo}`;
    const x = externos.find(e => e.id === id);
    return x ? `${x.codigo} ${x.titulo} (plano ${x.plano_codigo})` : 'outra tarefa';
  };
  const LIG: Record<TipoLigacao, string> = { fs: 'término-início', ss: 'início-início', ff: 'término-término', sf: 'início-término' };
  const RES: Record<string, string> = {
    asap: 'o mais breve possível', alap: 'o mais tarde possível', mso: 'deve iniciar em', mfo: 'deve terminar em',
    snet: 'não iniciar antes de', snlt: 'não iniciar depois de', fnet: 'não terminar antes de', fnlt: 'não terminar depois de',
  };
  switch (d.tipo) {
    case 'inicio_projeto': return 'O início do plano.';
    case 'ligacao': {
      const lag = d.defasagem ? ` com ${d.defasagem > 0 ? '+' : ''}${d.defasagem} ${Math.abs(d.defasagem) === 1 ? 'dia' : 'dias'}` : '';
      return `A dependência ${LIG[d.ligacao]} de ${nomeDe(d.id)}${lag}.`;
    }
    case 'resumo': return `A tarefa-resumo ${nomeDe(d.id)} (as dependências dela valem para os filhos).`;
    case 'restricao': return `A restrição: ${RES[d.restricao] ?? d.restricao}.`;
    case 'real': return 'O início real (a tarefa já começou).';
    case 'manual': return 'Agendada à mão: as datas digitadas valem.';
    case 'nao_antes_de': return 'O trabalho restante foi reprogramado para depois da data de status.';
    case 'nivelamento': return 'O nivelamento de recursos atrasou a tarefa.';
  }
}

export const TEXTO_CONFLITO: Record<string, string> = {
  ciclo: 'Está num ciclo de dependências: uma das ligações foi ignorada.',
  restricao: 'Uma restrição venceu uma dependência: a sucessora começa antes do que a ligação pede.',
  limite: 'Termina depois da data-limite.',
  manual: 'Agendada à mão antes do que as predecessoras permitem.',
  resumo: 'Uma ligação término-término ou início-término numa tarefa-resumo não se aplica aos filhos.',
};

/** Ordem nova para inserir depois de um item (no mesmo pai). */
export function ordemDepois(d: DadosPlano, paiId: string | null, depoisDe?: string | null): number {
  const irmaos = d.itens.filter(i => (i.pai_id ?? null) === paiId).sort((a, b) => a.ordem - b.ordem);
  if (!irmaos.length) return 10;
  if (!depoisDe) return irmaos[irmaos.length - 1].ordem + 10;
  const k = irmaos.findIndex(i => i.id === depoisDe);
  if (k < 0 || k === irmaos.length - 1) return irmaos[irmaos.length - 1].ordem + 10;
  return (irmaos[k].ordem + irmaos[k + 1].ordem) / 2;
}
