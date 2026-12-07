/* O cálculo do cronograma: o método do caminho crítico (CPM), com as
   regras do MS Project para o que importa no dia a dia de um PMO.

   Entra o plano como o banco guarda (pj_itens + o prazo do cartão) e sai,
   para cada item, o início, o fim, a duração, as folgas e se é crítico.

   Regras:
   - Contas em dias úteis, no calendário do plano (calendario.ts). As
     datas viram fronteiras de dia útil: início = começo do dia, fim =
     fim do dia. Uma tarefa de d dias começa em es e termina em es + d.
   - Ligações TI (fs), II (ss), TT (ff) e IT (sf), com defasagem em dias
     úteis (negativa é antecipação).
   - Restrições: o mais cedo (asap), o mais tarde (alap: anda dentro da
     folga livre), deve iniciar em (mso), deve terminar em (mfo), não
     iniciar antes/depois de (snet/snlt), não terminar antes/depois de
     (fnet/fnlt). Como no MS Project com "as tarefas sempre respeitam as
     datas de restrição": a restrição vence a ligação e o conflito fica
     marcado (e aparece como folga negativa).
   - Data limite (deadline): não move a tarefa, mas limita o fim mais
     tarde (folga negativa quando passa) e marca o atraso.
   - Fim alvo do plano: as folgas também se medem contra ele; se o plano
     passa do alvo, o caminho crítico fica com folga negativa.
   - Manual: as datas são as digitadas; a tarefa não anda, mas puxa as
     sucessoras e tem folga. Conflito com predecessora fica marcado.
   - Realizado: o início real fixa o início; o fim real fixa a tarefa
     inteira (concluída nunca é crítica).
   - Resumos (fases com filhos): ligação que entra no resumo vale para
     todos os filhos; o que sai do resumo parte do fim (ou início) dele;
     as datas do resumo são as dos filhos.
   - Ciclos (que o banco barra nas ligações, mas podem nascer da mistura
     de ligações com a hierarquia) não travam o cálculo: a ligação que
     fecha o ciclo é ignorada e os itens ficam marcados. */

import { Calendario } from './calendario';
import { type Dia, dia, iso } from './datas';

export type TipoItem = 'tarefa' | 'fase' | 'marco';
export type Modo = 'automatico' | 'manual';
export type Restricao = 'asap' | 'alap' | 'mso' | 'mfo' | 'snet' | 'snlt' | 'fnet' | 'fnlt';
export type TipoLigacao = 'fs' | 'ss' | 'ff' | 'sf';

export const TIPOS_LIGACAO: readonly TipoLigacao[] = ['fs', 'ss', 'ff', 'sf'];

export interface ItemPlano {
  id: string;
  paiId?: string | null;
  ordem?: number | null;
  tipo: TipoItem;
  modo?: Modo | null;
  inicio?: string | null;
  prazo?: string | null;
  duracao?: number | null;
  restricao?: Restricao | null;
  restricaoData?: string | null;
  dataLimite?: string | null;
  progresso?: number | null;
  inicioReal?: string | null;
  fimReal?: string | null;
  /** não antes desta data, sem ser restrição (o atraso do nivelamento) */
  inicioMinimo?: string | null;
}

export interface Ligacao {
  de: string;        // predecessora
  para: string;      // sucessora
  tipo: TipoLigacao;
  defasagem?: number | null;
}

/** Um item de outro plano ligado a este: entra como data fixa. */
export interface ItemExterno {
  id: string;
  tipo: TipoItem;
  inicio?: string | null;
  prazo?: string | null;
}

export interface OpcoesCronograma {
  /** o início do plano: nada automático começa antes */
  inicioProjeto: string;
  /** o fim alvo: as folgas também se medem contra ele */
  fimAlvo?: string | null;
  /** o que não foi feito não fica antes desta data (reprogramar após a data de status) */
  naoAntesDe?: string | null;
}

export type Conflito =
  | 'ciclo'      // está num ciclo de dependências (a ligação que fecha o ciclo foi ignorada)
  | 'restricao'  // uma restrição venceu uma ligação
  | 'limite'     // termina depois da data limite
  | 'manual'     // tarefa manual começa antes do que as predecessoras permitem
  | 'resumo';    // ligação TT/IT que entra num resumo (não se aplica aos filhos)

export type Direcionador =
  | { tipo: 'inicio_projeto' }
  | { tipo: 'ligacao'; id: string; ligacao: TipoLigacao; defasagem: number }
  | { tipo: 'resumo'; id: string }
  | { tipo: 'restricao'; restricao: Restricao }
  | { tipo: 'real' }
  | { tipo: 'manual' }
  | { tipo: 'nao_antes_de' }
  | { tipo: 'nivelamento' };

export interface ItemCalculado {
  id: string;
  resumo: boolean;
  /** as datas a gravar (as digitadas, no manual e no concluído) */
  inicio: string;
  prazo: string;
  duracao: number;
  /** cedo e tarde, em fronteiras de dia útil */
  ce: number; cf: number; te: number; tf: number;
  /** datas do mais tarde (para a tabela e o Gantt) */
  inicioTarde: string;
  fimTarde: string;
  folgaTotal: number;
  folgaLivre: number;
  critica: boolean;
  /** dias úteis depois da data limite (0 se não passa) */
  atrasoLimite: number;
  conflitos: Conflito[];
  /** o que fixou o início (o "inspetor de tarefa" do MS Project) */
  direcionador: Direcionador;
}

export interface ResultadoCronograma {
  itens: Map<string, ItemCalculado>;
  /** início e fim do plano calculado */
  inicio: string | null;
  fim: string | null;
  /** fronteira do fim do plano */
  fimIndice: number;
  /** as folhas críticas, na ordem do início */
  caminhoCritico: string[];
  /** ids em ciclo */
  emCiclo: string[];
  calendario: Calendario;
}

type Papel = 'folha' | 'portao' | 'resumo' | 'externo';

interface Aresta {
  de: No;
  para: No;
  /** 'h' é hierarquia: portão → filho, ou filho → resumo */
  tipo: TipoLigacao | 'h';
  lag: number;
  /** ignorada por fechar um ciclo */
  ciclo: boolean;
}

interface No {
  k: number;
  papel: Papel;
  id: string;
  item?: ItemPlano;
  ordem: number;
  d: number;
  es: number; ef: number;
  ls: number; lf: number;
  /** limite de início tarde vindo de II/IT que saem do resumo */
  lsLim: number;
  feito: boolean;
  feitoTras: boolean;
  /** marco que fica no fim do dia (veio de um fim) */
  pontoFim: boolean;
  entrada: Aresta[];
  saida: Aresta[];
  conflitos: Set<Conflito>;
  direcionador: Direcionador;
  fixo: boolean; // não anda (manual, concluída, externo)
}

const INF = Number.POSITIVE_INFINITY;

export function calcularCronograma(
  itens: ItemPlano[],
  ligacoes: Ligacao[],
  calendario: Calendario,
  opcoes: OpcoesCronograma,
  externos: ItemExterno[] = [],
): ResultadoCronograma {
  const cal = calendario;
  const iS = (d: string) => cal.indiceInicio(dia(d));
  const iF = (d: string) => cal.indiceFim(dia(d));
  const inicioProjeto = iS(opcoes.inicioProjeto);
  const naoAntes = opcoes.naoAntesDe ? iS(opcoes.naoAntesDe) : null;

  // ---------- a árvore ----------
  const porId = new Map<string, ItemPlano>();
  itens.forEach(i => porId.set(i.id, i));
  const filhos = new Map<string, ItemPlano[]>();
  for (const i of itens) {
    const p = i.paiId && porId.has(i.paiId) && i.paiId !== i.id ? i.paiId : null;
    if (p) {
      if (!filhos.has(p)) filhos.set(p, []);
      filhos.get(p)!.push(i);
    }
  }
  const ehResumo = (id: string) => (filhos.get(id)?.length ?? 0) > 0;
  const paiDe = (i: ItemPlano) => (i.paiId && porId.has(i.paiId) && i.paiId !== i.id ? i.paiId : null);

  // a ordem da EAP, para desempates estáveis
  const ordemEap = new Map<string, number>();
  {
    let n = 0;
    const raiz = itens.filter(i => !paiDe(i)).sort(porOrdem);
    const visitar = (i: ItemPlano, prof: number) => {
      if (ordemEap.has(i.id) || prof > 64) return;
      ordemEap.set(i.id, n++);
      for (const f of (filhos.get(i.id) ?? []).slice().sort(porOrdem)) visitar(f, prof + 1);
    };
    raiz.forEach(i => visitar(i, 0));
    itens.forEach(i => { if (!ordemEap.has(i.id)) ordemEap.set(i.id, n++); }); // hierarquia em ciclo
  }

  // ---------- os nós ----------
  const nos: No[] = [];
  const novo = (papel: Papel, id: string, item?: ItemPlano): No => {
    const no: No = {
      k: nos.length, papel, id, item, ordem: ordemEap.get(id) ?? nos.length, d: 0,
      es: 0, ef: 0, ls: INF, lf: INF, lsLim: INF, feito: false, feitoTras: false, pontoFim: false,
      entrada: [], saida: [], conflitos: new Set(), direcionador: { tipo: 'inicio_projeto' }, fixo: false,
    };
    nos.push(no);
    return no;
  };
  const folha = new Map<string, No>();
  const portao = new Map<string, No>();
  const resumo = new Map<string, No>();
  for (const i of itens) {
    if (ehResumo(i.id)) {
      portao.set(i.id, novo('portao', i.id, i));
      resumo.set(i.id, novo('resumo', i.id, i));
    } else {
      const no = novo('folha', i.id, i);
      no.d = duracaoDe(i, cal);
      folha.set(i.id, no);
    }
  }
  const externo = new Map<string, No>();
  for (const x of externos) {
    if (porId.has(x.id)) continue;
    const no = novo('externo', x.id);
    no.fixo = true;
    const ini = x.inicio ?? x.prazo, fim = x.prazo ?? x.inicio;
    if (!ini || !fim) { nos.pop(); continue; }
    if (x.tipo === 'marco') { no.es = no.ef = iF(fim); no.pontoFim = true; }
    else { no.es = iS(ini); no.ef = Math.max(no.es, iF(fim)); }
    no.d = no.ef - no.es;
    no.ls = no.es; no.lf = no.ef;
    no.feito = no.feitoTras = true;
    externo.set(x.id, no);
  }
  const entradaDe = (id: string) => portao.get(id) ?? folha.get(id) ?? externo.get(id);
  const saidaDe = (id: string) => resumo.get(id) ?? folha.get(id) ?? externo.get(id);

  const ligar = (de: No, para: No, tipo: Aresta['tipo'], lag: number) => {
    const a: Aresta = { de, para, tipo, lag, ciclo: false };
    de.saida.push(a);
    para.entrada.push(a);
  };

  // hierarquia
  for (const i of itens) {
    const p = paiDe(i);
    if (!p) continue;
    ligar(portao.get(p)!, entradaDe(i.id)!, 'h', 0);
    ligar(saidaDe(i.id)!, resumo.get(p)!, 'h', 0);
  }
  // ligações (externo só como predecessora ou sucessora fixa)
  const vistas = new Set<string>();
  for (const l of ligacoes) {
    if (l.de === l.para || !TIPOS_LIGACAO.includes(l.tipo)) continue;
    const chave = `${l.de}>${l.para}`;
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    const de = saidaDe(l.de), para = entradaDe(l.para);
    if (!de || !para) continue;
    if (de.papel === 'externo' && para.papel === 'externo') continue;
    ligar(de, para, l.tipo, Math.round(l.defasagem ?? 0));
  }

  // ---------- a ordem (Kahn, com quebra de ciclo) ----------
  const emCicloNos = componentesEmCiclo(nos);
  const ordem = ordenar(nos);

  // ---------- ida: o mais cedo ----------
  for (const no of ordem) {
    if (no.papel === 'externo') continue;
    if (no.papel === 'portao') idaPortao(no);
    else if (no.papel === 'resumo') idaResumo(no);
    else idaFolha(no);
    no.feito = true;
  }

  function idaPortao(no: No) {
    const it = no.item!;
    let lim = inicioProjeto;
    let dir: Direcionador = { tipo: 'inicio_projeto' };
    for (const a of no.entrada) {
      if (!a.de.feito || a.ciclo) continue;
      let v: number;
      if (a.tipo === 'h') { v = a.de.es; if (v > lim) { lim = v; dir = { tipo: 'resumo', id: a.de.id }; } continue; }
      if (a.tipo === 'fs') v = a.de.ef + a.lag;
      else if (a.tipo === 'ss') v = a.de.es + a.lag;
      else { no.conflitos.add('resumo'); continue; }
      if (v > lim) { lim = v; dir = { tipo: 'ligacao', id: a.de.id, ligacao: a.tipo, defasagem: a.lag }; }
    }
    const r = it.restricao ?? 'asap';
    if ((r === 'snet' || r === 'mso') && it.restricaoData) {
      const v = iS(it.restricaoData);
      if (v > lim) { lim = v; dir = { tipo: 'restricao', restricao: r }; }
    }
    no.es = no.ef = lim;
    no.direcionador = dir;
  }

  function idaResumo(no: No) {
    let es = INF, ef = -INF;
    for (const a of no.entrada) {
      if (a.tipo !== 'h' || !a.de.feito) continue;
      es = Math.min(es, a.de.es);
      ef = Math.max(ef, a.de.ef);
    }
    const g = portao.get(no.id)!;
    if (es === INF) { es = g.es; ef = g.es; }
    no.es = es; no.ef = Math.max(es, ef);
    no.d = no.ef - no.es;
  }

  function idaFolha(no: No) {
    const it = no.item!;
    const marco = it.tipo === 'marco';
    const manual = it.modo === 'manual';
    const r: Restricao = it.restricao ?? 'asap';
    let d = no.d;

    // o limite que vem das predecessoras, do resumo e do início do plano
    let lim = inicioProjeto, fimSrc = false;
    let dir: Direcionador = { tipo: 'inicio_projeto' };
    const subir = (v: number, fim: boolean, dd: Direcionador) => {
      if (v > lim) { lim = v; fimSrc = fim; dir = dd; }
      else if (v === lim && fim && !fimSrc) { fimSrc = true; dir = dd; }
    };
    for (const a of no.entrada) {
      if (!a.de.feito || a.ciclo) continue;
      const p = a.de;
      if (a.tipo === 'h') { subir(p.es, false, p.direcionador.tipo === 'inicio_projeto' ? dir : { tipo: 'resumo', id: p.id }); continue; }
      const dd: Direcionador = { tipo: 'ligacao', id: p.id, ligacao: a.tipo, defasagem: a.lag };
      if (a.tipo === 'fs') subir(p.ef + a.lag, true, dd);
      else if (a.tipo === 'ss') subir(p.es + a.lag, false, dd);
      else if (a.tipo === 'ff') subir(p.ef + a.lag - d, true, dd);
      else subir(p.es + a.lag - d, false, dd);
    }

    // concluída: o realizado manda
    if (it.fimReal) {
      const fim = iF(it.fimReal);
      if (marco) { no.es = no.ef = fim; no.pontoFim = true; no.d = 0; }
      else {
        const ini = Math.min(iS(it.inicioReal ?? it.inicio ?? it.fimReal), fim - 1);
        no.es = ini; no.ef = Math.max(fim, ini + 1); no.d = no.ef - no.es;
      }
      no.fixo = true;
      no.direcionador = { tipo: 'real' };
      return;
    }

    // manual: as datas digitadas
    if (manual) {
      if (marco) {
        const dt = it.prazo ?? it.inicio;
        if (dt) { no.es = no.ef = iF(dt); no.pontoFim = true; }
        else { no.es = no.ef = lim; no.pontoFim = fimSrc; }
      } else {
        const ini = it.inicioReal ?? it.inicio;
        no.es = ini ? iS(ini) : lim;
        no.ef = it.prazo ? Math.max(iF(it.prazo), no.es + 1) : no.es + d;
        no.d = no.ef - no.es;
      }
      if (lim > no.es && !it.inicioReal) no.conflitos.add('manual');
      no.fixo = true;
      no.direcionador = { tipo: 'manual' };
      return;
    }

    if (naoAntes !== null && !it.inicioReal) subir(naoAntes, false, { tipo: 'nao_antes_de' });
    if (it.inicioMinimo && !it.inicioReal) subir(iS(it.inicioMinimo), false, { tipo: 'nivelamento' });

    let es = lim;
    const dt = it.restricaoData ?? null;
    if (dt && r !== 'asap' && r !== 'alap') {
      const rd: Direcionador = { tipo: 'restricao', restricao: r };
      if (r === 'snet') { const v = iS(dt); if (v > es) { es = v; fimSrc = false; dir = rd; } }
      else if (r === 'fnet') { const v = iF(dt) - d; if (v > es) { es = v; fimSrc = true; dir = rd; } }
      else if (r === 'mso') { const v = iS(dt); if (lim > v) no.conflitos.add('restricao'); es = v; fimSrc = false; dir = rd; }
      else if (r === 'mfo') { const v = iF(dt) - d; if (lim > v) no.conflitos.add('restricao'); es = v; fimSrc = true; dir = rd; }
      else if (r === 'snlt') { const v = iS(dt); if (es > v) { no.conflitos.add('restricao'); es = v; fimSrc = false; dir = rd; } }
      else if (r === 'fnlt') { const v = iF(dt) - d; if (es > v) { no.conflitos.add('restricao'); es = v; fimSrc = true; dir = rd; } }
    }

    // em andamento: o início real fixa o início
    if (it.inicioReal) {
      es = iS(it.inicioReal);
      fimSrc = false;
      dir = { tipo: 'real' };
    }
    let ef = es + d;
    if (it.inicioReal && naoAntes !== null && !marco) {
      const resta = Math.ceil(d * (1 - Math.min(100, Math.max(0, it.progresso ?? 0)) / 100));
      if (resta > 0 && naoAntes + resta > ef) ef = naoAntes + resta;
      d = ef - es;
    }
    no.es = es; no.ef = ef; no.d = d;
    no.pontoFim = marco && fimSrc;
    no.direcionador = dir;
  }

  // ---------- o fim do plano ----------
  let fimPlano = -INF;
  for (const no of nos) if (no.papel === 'folha') fimPlano = Math.max(fimPlano, no.ef);
  if (fimPlano === -INF) fimPlano = inicioProjeto;
  const limite = opcoes.fimAlvo ? Math.min(fimPlano, iF(opcoes.fimAlvo)) : fimPlano;

  // ---------- volta: o mais tarde ----------
  for (let x = ordem.length - 1; x >= 0; x--) {
    const no = ordem[x];
    if (no.papel === 'externo') continue;
    if (no.papel === 'portao') voltaPortao(no);
    else if (no.papel === 'resumo') voltaResumo(no);
    else voltaFolha(no);
    no.feitoTras = true;
  }

  function limiteDeSaida(a: Aresta, d: number): number | null {
    const s = a.para;
    if (!s.feitoTras || a.ciclo) return null;
    if (s.papel === 'portao') {
      if (a.tipo === 'fs') return s.ls - a.lag;
      if (a.tipo === 'ss') return s.ls - a.lag + d;
      return null;
    }
    if (s.papel === 'externo') {
      if (a.tipo === 'fs') return s.es - a.lag;
      if (a.tipo === 'ss') return s.es - a.lag + d;
      if (a.tipo === 'ff') return s.ef - a.lag;
      if (a.tipo === 'sf') return s.ef - a.lag + d;
      return null;
    }
    if (a.tipo === 'fs') return s.ls - a.lag;
    if (a.tipo === 'ss') return s.ls - a.lag + d;
    if (a.tipo === 'ff') return s.lf - a.lag;
    if (a.tipo === 'sf') return s.lf - a.lag + d;
    return null;
  }

  function restricoesTarde(it: ItemPlano, d: number, lf: number): number {
    const r = it.restricao ?? 'asap';
    const dt = it.restricaoData;
    if (dt) {
      if (r === 'fnlt' || r === 'mfo') lf = Math.min(lf, iF(dt));
      else if (r === 'snlt' || r === 'mso') lf = Math.min(lf, iS(dt) + d);
    }
    if (it.dataLimite) lf = Math.min(lf, iF(it.dataLimite));
    return lf;
  }

  function voltaFolha(no: No) {
    const it = no.item!;
    let lf = limite;
    for (const a of no.saida) {
      if (a.tipo === 'h') {
        const r = a.para;
        if (!r.feitoTras) continue;
        lf = Math.min(lf, r.lf);
        if (r.lsLim < INF && no.es === r.es) lf = Math.min(lf, r.lsLim + no.d);
        continue;
      }
      const v = limiteDeSaida(a, no.d);
      if (v !== null) lf = Math.min(lf, v);
    }
    lf = restricoesTarde(it, no.d, lf);
    no.lf = lf;
    no.ls = lf - no.d;
  }

  function voltaResumo(no: No) {
    const it = no.item!;
    let lf = limite, lsLim = INF;
    for (const a of no.saida) {
      const s = a.para;
      if (!s.feitoTras || a.ciclo) continue;
      if (a.tipo === 'h') {
        lf = Math.min(lf, s.lf);
        if (s.lsLim < INF && no.es === s.es) lsLim = Math.min(lsLim, s.lsLim);
        continue;
      }
      const ref = s.papel === 'externo' ? { ls: s.es, lf: s.ef } : s;
      if (a.tipo === 'fs') lf = Math.min(lf, ref.ls - a.lag);
      else if (a.tipo === 'ff' && s.papel !== 'portao') lf = Math.min(lf, ref.lf - a.lag);
      else if (a.tipo === 'ss') lsLim = Math.min(lsLim, ref.ls - a.lag);
      else if (a.tipo === 'sf' && s.papel !== 'portao') lsLim = Math.min(lsLim, ref.lf - a.lag);
    }
    const r = it.restricao ?? 'asap';
    if (it.restricaoData && (r === 'fnlt' || r === 'mfo')) lf = Math.min(lf, iF(it.restricaoData));
    if (it.dataLimite) lf = Math.min(lf, iF(it.dataLimite));
    no.lf = lf;
    no.lsLim = lsLim;
    no.ls = lf; // provisório: o real vem dos filhos, no fim
  }

  function voltaPortao(no: No) {
    let ls = INF;
    for (const a of no.saida) {
      if (a.tipo !== 'h' || !a.para.feitoTras) continue;
      ls = Math.min(ls, a.para.ls);
    }
    no.ls = no.lf = ls === INF ? limite : ls;
  }

  // ---------- o mais tarde possível (alap): anda dentro da folga livre ----------
  let moveuAlap = false;
  for (let x = ordem.length - 1; x >= 0; x--) {
    const no = ordem[x];
    const it = no.item;
    if (no.papel !== 'folha' || !it || no.fixo || it.inicioReal || (it.restricao ?? 'asap') !== 'alap') continue;
    const livre = Math.min(folgaLivreDe(no), no.lf - no.ef);
    if (livre > 0) {
      no.es += livre; no.ef += livre;
      moveuAlap = true;
      if (no.pontoFim === false && it.tipo === 'marco') no.pontoFim = true;
    }
  }
  if (moveuAlap) {
    // os resumos acompanham os filhos
    for (const no of ordem) if (no.papel === 'resumo') idaResumo(no);
  }

  function folgaLivreDe(no: No): number {
    let livre = INF;
    const olhar = (a: Aresta, base: No) => {
      const s = a.para;
      if (a.ciclo || !s.feito) return;
      const ref = s.papel === 'portao' ? resumo.get(s.id)! : s;
      if (a.tipo === 'fs') livre = Math.min(livre, ref.es - a.lag - base.ef);
      else if (a.tipo === 'ss') livre = Math.min(livre, ref.es - a.lag - base.es);
      else if (a.tipo === 'ff') livre = Math.min(livre, ref.ef - a.lag - base.ef);
      else if (a.tipo === 'sf') livre = Math.min(livre, ref.ef - a.lag - base.es);
    };
    for (const a of no.saida) if (a.tipo !== 'h') olhar(a, no);
    // o que sai dos resumos acima (pelo fim) também segura
    let it = no.item;
    let guarda = 0;
    while (it && guarda++ < 64) {
      const p = paiDe(it);
      if (!p) break;
      const r = resumo.get(p)!;
      for (const a of r.saida) if (a.tipo === 'fs' || a.tipo === 'ff') olhar(a, { ...r, es: no.es, ef: no.ef } as No);
      it = porId.get(p);
    }
    if (livre === INF) livre = fimPlano - no.ef;
    return livre;
  }

  // ---------- saída ----------
  const saida = new Map<string, ItemCalculado>();
  const emCiclo = new Set<string>();
  for (const no of emCicloNos) if (no.papel !== 'externo') emCiclo.add(no.id);

  const dataDoInicio = (i: number) => iso(cal.diaDoIndice(i));
  const dataDoFim = (f: number) => iso(cal.diaDoIndice(f - 1));

  for (const [id, no] of folha) {
    const it = no.item!;
    const marco = it.tipo === 'marco';
    let inicio: string, prazo: string, duracao: number;
    if (no.fixo && it.modo === 'manual' && !it.fimReal && (it.inicio || it.prazo)) {
      // manual: as datas digitadas ficam como estão (o início real, se houver, manda no começo)
      inicio = it.inicioReal ?? it.inicio ?? it.prazo!;
      prazo = it.prazo ?? it.inicio!;
      if (prazo < inicio) prazo = inicio;
      duracao = marco ? 0 : Math.max(1, cal.contar(dia(inicio), dia(prazo)));
    } else if (marco) {
      inicio = prazo = no.pontoFim ? dataDoFim(no.es) : dataDoInicio(no.es);
      duracao = 0;
    } else {
      inicio = dataDoInicio(no.es);
      prazo = dataDoFim(no.ef);
      duracao = no.ef - no.es;
    }
    const concluida = !!it.fimReal || (it.progresso ?? 0) >= 100;
    const folgaTotal = no.lf - no.ef;
    const livre = Math.min(folgaLivreDe(no), Math.max(folgaTotal, 0));
    const conflitos = new Set(no.conflitos);
    if (emCiclo.has(id)) conflitos.add('ciclo');
    const atrasoLimite = it.dataLimite ? Math.max(0, no.ef - iF(it.dataLimite)) : 0;
    if (atrasoLimite > 0) conflitos.add('limite');
    saida.set(id, {
      id, resumo: false, inicio, prazo, duracao,
      ce: no.es, cf: no.ef, te: no.ls, tf: no.lf,
      inicioTarde: marco && no.pontoFim ? dataDoFim(no.ls) : dataDoInicio(no.ls),
      fimTarde: marco ? (no.pontoFim ? dataDoFim(no.lf) : dataDoInicio(no.lf)) : dataDoFim(no.lf),
      folgaTotal, folgaLivre: Math.max(0, livre),
      critica: !concluida && folgaTotal <= 0,
      atrasoLimite,
      conflitos: [...conflitos],
      direcionador: no.direcionador,
    });
  }

  // resumos: de baixo para cima (a ordem da ida põe o resumo depois dos filhos)
  for (const no of ordem) {
    if (no.papel !== 'resumo') continue;
    const it = no.item!;
    let ini: Dia = INF, fim: Dia = -INF, folga = INF, critica = false, te = INF, tf = -INF;
    const conflitos = new Set<Conflito>();
    for (const f of filhos.get(no.id) ?? []) {
      const c = saida.get(f.id);
      if (!c) continue;
      ini = Math.min(ini, dia(c.inicio));
      fim = Math.max(fim, dia(c.prazo));
      folga = Math.min(folga, c.folgaTotal);
      critica ||= c.critica;
      te = Math.min(te, c.te);
      tf = Math.max(tf, c.tf);
      if (c.conflitos.includes('ciclo')) conflitos.add('ciclo');
    }
    if (ini === INF) { ini = cal.diaDoIndice(no.es); fim = ini; folga = limite - no.ef; te = no.es; tf = no.ef; }
    const g = portao.get(no.id)!;
    g.conflitos.forEach(c => conflitos.add(c));
    if (emCiclo.has(no.id)) conflitos.add('ciclo');
    const atrasoLimite = it.dataLimite ? Math.max(0, no.ef - iF(it.dataLimite)) : 0;
    if (atrasoLimite > 0) conflitos.add('limite');
    saida.set(no.id, {
      id: no.id, resumo: true, inicio: iso(ini), prazo: iso(fim),
      duracao: Math.max(1, cal.contar(ini, fim)),
      ce: no.es, cf: no.ef, te, tf,
      inicioTarde: dataDoInicio(te), fimTarde: dataDoFim(Math.max(tf, te + 1)),
      folgaTotal: folga === INF ? 0 : folga, folgaLivre: 0, critica,
      atrasoLimite, conflitos: [...conflitos], direcionador: g.direcionador,
    });
  }

  const caminhoCritico = [...folha.values()]
    .filter(no => saida.get(no.id)!.critica)
    .sort((a, b) => a.es - b.es || a.ordem - b.ordem)
    .map(no => no.id);

  let iniP: Dia | null = null, fimP: Dia | null = null;
  for (const c of saida.values()) {
    if (c.resumo) continue;
    const a = dia(c.inicio), b = dia(c.prazo);
    iniP = iniP === null ? a : Math.min(iniP, a);
    fimP = fimP === null ? b : Math.max(fimP, b);
  }

  return {
    itens: saida,
    inicio: iniP === null ? null : iso(iniP),
    fim: fimP === null ? null : iso(fimP),
    fimIndice: fimPlano,
    caminhoCritico,
    emCiclo: [...emCiclo],
    calendario: cal,
  };
}

/** A duração, em dias úteis, de um item folha como o banco guarda. */
export function duracaoDe(i: ItemPlano, cal: Calendario): number {
  if (i.tipo === 'marco') return 0;
  if (i.duracao != null && i.duracao > 0) return Math.round(i.duracao);
  if (i.inicio && i.prazo) return Math.max(1, cal.contar(dia(i.inicio), dia(i.prazo)));
  return 1;
}

function porOrdem(a: ItemPlano, b: ItemPlano): number {
  return (a.ordem ?? 0) - (b.ordem ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Ordem topológica (Kahn). Num ciclo, libera o nó de menor ordem e marca as arestas que o fecham. */
function ordenar(nos: No[]): No[] {
  const grau = new Map<No, number>();
  for (const no of nos) grau.set(no, no.entrada.length);
  const prontos: No[] = nos.filter(n => grau.get(n) === 0);
  const fila = new FilaPorOrdem(prontos);
  const ordem: No[] = [];
  const feitos = new Set<No>();
  while (ordem.length < nos.length) {
    let no = fila.tirar();
    if (!no) {
      // ciclo: libera o de menor ordem entre os que faltam
      no = nos.filter(n => !feitos.has(n)).sort((a, b) => a.ordem - b.ordem || a.k - b.k)[0];
      for (const a of no.entrada) if (!feitos.has(a.de)) a.ciclo = true;
    }
    if (feitos.has(no)) continue;
    feitos.add(no);
    ordem.push(no);
    for (const a of no.saida) {
      const g = (grau.get(a.para) ?? 0) - 1;
      grau.set(a.para, g);
      if (g === 0 && !feitos.has(a.para)) fila.pôr(a.para);
    }
  }
  return ordem;
}

/** Os nós que estão em algum ciclo (componentes fortemente conexas de Tarjan, com mais de um nó). */
function componentesEmCiclo(nos: No[]): No[] {
  let indice = 0;
  const idx = new Map<No, number>(), baixo = new Map<No, number>();
  const pilha: No[] = [], naPilha = new Set<No>();
  const res: No[] = [];
  // iterativo, para planos grandes não estourarem a pilha
  for (const inicio of nos) {
    if (idx.has(inicio)) continue;
    const trabalho: { no: No; i: number }[] = [{ no: inicio, i: 0 }];
    idx.set(inicio, indice); baixo.set(inicio, indice); indice++;
    pilha.push(inicio); naPilha.add(inicio);
    while (trabalho.length) {
      const topo = trabalho[trabalho.length - 1];
      const { no } = topo;
      if (topo.i < no.saida.length) {
        const w = no.saida[topo.i++].para;
        if (!idx.has(w)) {
          idx.set(w, indice); baixo.set(w, indice); indice++;
          pilha.push(w); naPilha.add(w);
          trabalho.push({ no: w, i: 0 });
        } else if (naPilha.has(w)) {
          baixo.set(no, Math.min(baixo.get(no)!, idx.get(w)!));
        }
        continue;
      }
      trabalho.pop();
      if (trabalho.length) {
        const pai = trabalho[trabalho.length - 1].no;
        baixo.set(pai, Math.min(baixo.get(pai)!, baixo.get(no)!));
      }
      if (baixo.get(no) === idx.get(no)) {
        const comp: No[] = [];
        let w: No;
        do { w = pilha.pop()!; naPilha.delete(w); comp.push(w); } while (w !== no);
        if (comp.length > 1) res.push(...comp);
      }
    }
  }
  return res;
}

/** Fila de prioridade pela ordem da EAP (min-heap). */
class FilaPorOrdem {
  private h: No[] = [];
  constructor(iniciais: No[]) { iniciais.forEach(n => this.pôr(n)); }
  pôr(n: No) {
    const h = this.h;
    h.push(n);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (menor(h[p], h[i])) break;
      [h[p], h[i]] = [h[i], h[p]];
      i = p;
    }
  }
  tirar(): No | undefined {
    const h = this.h;
    if (!h.length) return undefined;
    const topo = h[0];
    const ult = h.pop()!;
    if (h.length) {
      h[0] = ult;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < h.length && menor(h[l], h[m])) m = l;
        if (r < h.length && menor(h[r], h[m])) m = r;
        if (m === i) break;
        [h[m], h[i]] = [h[i], h[m]];
        i = m;
      }
    }
    return topo;
  }
}

function menor(a: No, b: No): boolean {
  if (a.ordem !== b.ordem) return a.ordem < b.ordem;
  // o portão antes da folha e do resumo do mesmo item
  const pa = a.papel === 'portao' ? 0 : a.papel === 'resumo' ? 2 : 1;
  const pb = b.papel === 'portao' ? 0 : b.papel === 'resumo' ? 2 : 1;
  return pa < pb || (pa === pb && a.k < b.k);
}
