/* O gráfico de Gantt, em SVG. As barras vão de início a término em dias
   corridos; os fins de semana e feriados ficam sombreados; as sprints se
   alternam no fundo, com a atual destacada. A barra clara é o que está
   planejado e o trecho cheio é o que já foi feito; depois dela, a folga
   em hachura (ainda pode atrasar); o caminho crítico leva a cor do erro;
   a linha de base é o traço fino embaixo. Quem edita arrasta a
   barra (muda o início), estica a ponta (muda a duração) e puxa a
   bolinha do fim até outra barra (cria a dependência término-início). */

import { type PointerEvent as PE, useMemo, useRef, useState } from 'react';
import { nomeCurto, dataBr, dataCurta } from '../../lib/formato';
import type { ItemMotor, PlanoCalculado } from '../../lib/plano';
import { useNome } from '../../lib/sessao';
import { type Dia, dia, diaSemana, hoje, iso, partes, somarMeses, inicioMes } from '../../motor/datas';
import type { NoEap } from '../../motor/eap';
import { type Cadencia, fimDaSprint, inicioDaSprint, rotuloSprint, rotuloSprints, sprintDe, textoDiasUteis, textoSprints } from '../../motor/sprints';

export const ALTURA_LINHA = 36;
export const ALTURA_CAB = 58;
/** metade da altura da barra */
const MB = 8;

export type Escala = 'dia' | 'semana' | 'sprint' | 'mes' | 'trimestre';
export const ESCALAS: readonly Escala[] = ['dia', 'semana', 'sprint', 'mes', 'trimestre'];
export const PX_DIA: Record<Escala, number> = { dia: 30, semana: 13, sprint: 7, mes: 4.2, trimestre: 1.5 };

/** as escalas em que as sprints aparecem no fundo do desenho */
const COM_SPRINTS = new Set<Escala>(['dia', 'semana', 'sprint']);

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIA1 = ['', 'S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

export interface Faixa { de: Dia; ate: Dia }

/** A faixa de datas do desenho: do começo ao fim do plano, com folga, alinhada à escala. */
export function faixaDoPlano(pc: PlanoCalculado, escala: Escala): Faixa {
  let de = pc.resultado.inicio ? dia(pc.resultado.inicio) : hoje();
  let ate = pc.resultado.fim ? dia(pc.resultado.fim) : hoje() + 30;
  for (const b of pc.dados.linha_base) {
    if (b.inicio) de = Math.min(de, dia(b.inicio));
    if (b.fim) ate = Math.max(ate, dia(b.fim));
  }
  if (pc.dados.plano.fim_alvo) ate = Math.max(ate, dia(pc.dados.plano.fim_alvo));
  const hj = hoje();
  de = Math.min(de, hj + 3650) - (escala === 'dia' ? 4 : escala === 'semana' ? 10 : 20);
  ate = Math.max(ate, Math.min(hj, ate + 400)) + (escala === 'dia' ? 21 : escala === 'semana' ? 42 : escala === 'sprint' ? 70 : 120);
  if (escala === 'dia' || escala === 'semana') de -= diaSemana(de) - 1; // segunda
  else if (escala === 'sprint') de = inicioDaSprint(pc.cadencia, sprintDe(pc.cadencia, de)); // o começo da sprint
  else de = inicioMes(de);
  return { de, ate: Math.min(ate, de + 365 * 12) };
}

interface Arrasto {
  id: string;
  modo: 'mover' | 'esticar' | 'ligar';
  x0: number;
  dx: number;
  /** para ligar: onde o ponteiro está */
  px?: number;
  py?: number;
}

export function Gantt({
  linhas, pc, escala, faixa, selecionado, onSelecionar, onAbrir, linhaBase, critico, editavel, onMover, onEsticar, onLigar,
}: {
  linhas: NoEap<ItemMotor>[];
  pc: PlanoCalculado;
  escala: Escala;
  faixa: Faixa;
  selecionado: string | null;
  onSelecionar: (id: string) => void;
  onAbrir: (id: string) => void;
  linhaBase: boolean;
  critico: boolean;
  editavel: boolean;
  onMover: (id: string, dias: number) => void;
  onEsticar: (id: string, novoFim: Dia) => void;
  onLigar: (de: string, para: string) => void;
}) {
  const px = PX_DIA[escala];
  const W = Math.ceil((faixa.ate - faixa.de + 1) * px);
  const H = Math.max(linhas.length * ALTURA_LINHA, ALTURA_LINHA * 3);
  const x = (d: Dia) => (d - faixa.de) * px;
  const nome = useNome();
  const svg = useRef<SVGSVGElement>(null);
  const [arr, setArr] = useState<Arrasto | null>(null);
  const cal = pc.calendario;
  const hj = hoje();
  const r = pc.resultado.itens;

  // a geometria de cada linha visível
  const geo = useMemo(() => {
    const m = new Map<string, { y: number; x1: number; x2: number; marco: boolean; resumo: boolean }>();
    linhas.forEach((n, k) => {
      const c = r.get(n.item.id);
      if (!c) return;
      const marco = n.item.tipo === 'marco' && !c.resumo;
      const a = dia(c.inicio), b = dia(c.prazo);
      const y = k * ALTURA_LINHA + ALTURA_LINHA / 2;
      if (marco) { const cx = x(b) + px / 2; m.set(n.item.id, { y, x1: cx, x2: cx, marco, resumo: false }); }
      else m.set(n.item.id, { y, x1: x(a), x2: x(b + 1), marco, resumo: c.resumo });
    });
    return m;
  }, [linhas, r, faixa.de, px]);

  // dias não úteis sombreados (só nas escalas em que se vê o dia)
  const folgas = useMemo(() => {
    if (escala !== 'dia' && escala !== 'semana' && escala !== 'sprint') return [];
    const out: { d: Dia; nome?: string }[] = [];
    for (let d = faixa.de; d <= faixa.ate; d++) if (!cal.util(d)) out.push({ d, nome: cal.nome(d) });
    return out;
  }, [cal, faixa, escala]);

  // as sprints no fundo: uma sim, uma não, sombreada; a atual, destacada
  const cad = pc.cadencia;
  const atual = sprintDe(cad, hj);
  const sprints = useMemo(() => {
    if (!COM_SPRINTS.has(escala)) return [];
    const out: { n: number; a: Dia; b: Dia }[] = [];
    for (let n = sprintDe(cad, faixa.de); inicioDaSprint(cad, n) <= faixa.ate && out.length < 400; n++) {
      out.push({ n, a: Math.max(faixa.de, inicioDaSprint(cad, n)), b: Math.min(faixa.ate, fimDaSprint(cad, n)) });
    }
    return out;
  }, [cad, faixa, escala]);

  const pontoDoEvento = (e: PE) => {
    const b = svg.current!.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };

  const comecar = (e: PE, id: string, modo: Arrasto['modo']) => {
    if (!editavel || e.button !== 0) return;
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    const p = pontoDoEvento(e);
    setArr({ id, modo, x0: p.x, dx: 0, px: p.x, py: p.y });
    onSelecionar(id);
  };
  const mexer = (e: PE) => {
    if (!arr) return;
    const p = pontoDoEvento(e);
    setArr({ ...arr, dx: p.x - arr.x0, px: p.x, py: p.y });
  };
  const soltar = (e: PE) => {
    if (!arr) return;
    const p = pontoDoEvento(e);
    const passos = Math.round((p.x - arr.x0) / px);
    const a = arr;
    setArr(null);
    if (a.modo === 'mover' && passos !== 0) onMover(a.id, passos);
    if (a.modo === 'esticar' && passos !== 0) {
      const c = r.get(a.id);
      if (c) onEsticar(a.id, Math.max(dia(c.inicio), dia(c.prazo) + passos));
    }
    if (a.modo === 'ligar') {
      const k = Math.floor(p.y / ALTURA_LINHA);
      const alvo = linhas[k]?.item.id;
      if (alvo && alvo !== a.id) onLigar(a.id, alvo);
    }
  };

  // as dependências visíveis
  const setas = useMemo(() => {
    const out: { k: string; d: string; critica: boolean }[] = [];
    for (const l of pc.ligacoes) {
      const a = geo.get(l.de), b = geo.get(l.para);
      if (!a || !b) continue;
      const saiDoFim = l.tipo === 'fs' || l.tipo === 'ff';
      const chegaNoInicio = l.tipo === 'fs' || l.tipo === 'ss';
      const x1 = saiDoFim ? a.x2 + (a.marco ? 6 : 0) : a.x1 - (a.marco ? 6 : 0);
      const x2 = chegaNoInicio ? b.x1 - (b.marco ? 7 : 1) : b.x2 + (b.marco ? 7 : 1);
      const y1 = a.y, y2 = b.y;
      const ex = saiDoFim ? x1 + 7 : x1 - 7;
      const ax = chegaNoInicio ? x2 - 7 : x2 + 7;
      let d: string;
      if (chegaNoInicio && saiDoFim && ax >= ex) d = `M${x1},${y1} H${ax} V${y2} H${x2}`;
      else if (!chegaNoInicio && !saiDoFim && ax <= ex) d = `M${x1},${y1} H${ax} V${y2} H${x2}`;
      else {
        const ym = y2 > y1 ? y2 - ALTURA_LINHA / 2 : y2 + ALTURA_LINHA / 2;
        d = `M${x1},${y1} H${ex} V${ym} H${ax} V${y2} H${x2}`;
      }
      const ca = r.get(l.de)?.critica, cb = r.get(l.para)?.critica;
      out.push({ k: `${l.de}>${l.para}`, d, critica: !!(critico && ca && cb) });
    }
    return out;
  }, [pc.ligacoes, geo, r, critico]);

  const dataStatus = pc.dados.plano.data_status ? dia(pc.dados.plano.data_status) : null;

  return (
    <svg ref={svg} className="gt-svg" width={W} height={H} role="img" aria-label="Gráfico de Gantt do plano"
      onPointerMove={mexer} onPointerUp={soltar} onPointerCancel={() => setArr(null)}>
      <defs>
        <marker id="gt-seta" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L8,4 L0,8 z" className="gt-ponta" />
        </marker>
        <marker id="gt-seta-c" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L8,4 L0,8 z" className="gt-ponta critica" />
        </marker>
        <pattern id="gt-hachura" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
          <line x1="0" x2="0" y1="0" y2="6" className="gt-risca" />
        </pattern>
      </defs>
      {/* fundo: as sprints, as folgas e a linha selecionada */}
      {sprints.map(s => (s.n === atual || s.n % 2 === 0) && (
        <rect key={`s${s.n}`} x={x(s.a)} y={0} width={x(s.b + 1) - x(s.a)} height={H} className={s.n === atual ? 'gt-sprint atual' : 'gt-sprint'} />
      ))}
      {sprints.map(s => <line key={`sd${s.n}`} x1={x(s.a)} x2={x(s.a)} y1={0} y2={H} className="gt-sprint-div" />)}
      {folgas.map(f => <rect key={f.d} x={x(f.d)} y={0} width={px} height={H} className={f.nome ? 'gt-feriado' : 'gt-folga'}><title>{f.nome ?? 'Dia não útil'}</title></rect>)}
      {linhas.map((n, k) => (
        <rect key={n.item.id} x={0} y={k * ALTURA_LINHA} width={W} height={ALTURA_LINHA}
          className={`gt-fundo${n.item.id === selecionado ? ' escolhida' : ''}`} onClick={() => onSelecionar(n.item.id)} onDoubleClick={() => onAbrir(n.item.id)} />
      ))}
      {hj >= faixa.de && hj <= faixa.ate && <line x1={x(hj)} x2={x(hj)} y1={0} y2={H} className="gt-hoje" />}
      {dataStatus !== null && dataStatus >= faixa.de && dataStatus <= faixa.ate && (
        <line x1={x(dataStatus + 1)} x2={x(dataStatus + 1)} y1={0} y2={H} className="gt-status"><title>Data de status</title></line>
      )}
      {pc.dados.plano.fim_alvo && (
        <line x1={x(dia(pc.dados.plano.fim_alvo) + 1)} x2={x(dia(pc.dados.plano.fim_alvo) + 1)} y1={0} y2={H} className="gt-alvo"><title>Fim desejado</title></line>
      )}

      {/* a linha de base */}
      {linhaBase && linhas.map((n, k) => {
        const b = pc.linhaBase.get(n.item.id);
        if (!b?.inicio || !b.fim) return null;
        const y = k * ALTURA_LINHA + ALTURA_LINHA / 2 + MB + 4;
        if (n.item.tipo === 'marco') {
          const cx = x(dia(b.fim)) + px / 2;
          return <path key={`lb${n.item.id}`} d={`M${cx},${y - 3} l3,3 l-3,3 l-3,-3z`} className="gt-lb" />;
        }
        return <rect key={`lb${n.item.id}`} x={x(dia(b.inicio))} y={y - 1.5} width={Math.max(2, x(dia(b.fim) + 1) - x(dia(b.inicio)))} height={3} className="gt-lb" />;
      })}

      {/* as dependências */}
      <g className="gt-setas">
        {setas.map(s => <path key={s.k} d={s.d} className={s.critica ? 'critica' : ''} markerEnd={`url(#${s.critica ? 'gt-seta-c' : 'gt-seta'})`} />)}
      </g>

      {/* as barras */}
      {linhas.map(n => {
        const c = r.get(n.item.id);
        const g = geo.get(n.item.id);
        if (!c || !g) return null;
        const it = n.item.cartao;
        const desloc = arr && arr.id === n.item.id && arr.modo === 'mover' ? arr.dx : 0;
        const estica = arr && arr.id === n.item.id && arr.modo === 'esticar' ? arr.dx : 0;
        const crit = critico && c.critica;
        const fixo = it.modo === 'manual';
        const titulo = `${it.codigo} ${it.titulo}\n${dataBr(c.inicio)} a ${dataBr(c.prazo)}`
          + `${g.marco ? '' : ` (${textoSprints(c.duracao, pc.diasSprint)}, ${textoDiasUteis(c.duracao)})`}`
          + `\nSprint: ${rotuloSprints(sprintDe(cad, dia(c.inicio)), sprintDe(cad, dia(c.prazo)))}`
          + `\nFolga total: ${textoSprints(c.folgaTotal, pc.diasSprint)} (${textoDiasUteis(c.folgaTotal)})`
          + `${c.critica ? '\nNo caminho crítico' : ''}${fixo ? '\nAgendada à mão' : ''}`;
        const y = g.y;
        if (g.marco) {
          const cx = g.x1 + desloc;
          return (
            <g key={n.item.id} className={`gt-marco${crit ? ' critica' : ''}${it.status === 'concluida' ? ' feito' : ''}`}
              onPointerDown={e => comecar(e, n.item.id, 'mover')} onDoubleClick={() => onAbrir(n.item.id)}>
              <title>{titulo}</title>
              <path d={`M${cx},${y - 8} L${cx + 8},${y} L${cx},${y + 8} L${cx - 8},${y} Z`} />
              <text x={cx + 13} y={y + 4} className="gt-rot">{dataBr(c.prazo).slice(0, 5)}</text>
              {editavel && <circle cx={cx + 9} cy={y} r={4} className="gt-alca" onPointerDown={e => comecar(e, n.item.id, 'ligar')} />}
            </g>
          );
        }
        if (g.resumo) {
          const w = g.x2 - g.x1;
          return (
            <g key={n.item.id} className={`gt-resumo${crit ? ' critica' : ''}`} onClick={() => onSelecionar(n.item.id)} onDoubleClick={() => onAbrir(n.item.id)}>
              <title>{titulo}</title>
              <path d={`M${g.x1},${y - 5} h${w} v10 l-5,-4 h${-(w - 10)} l-5,4 z`} />
            </g>
          );
        }
        const w = Math.max(px * 0.6, g.x2 - g.x1 + estica);
        // a folga vai até o último dia em que a tarefa pode terminar sem atrasar o plano
        const sobra = !c.critica && c.folgaTotal > 0 && it.status !== 'concluida'
          ? x(Math.min(faixa.ate, cal.somar(dia(c.prazo), Math.round(c.folgaTotal))) + 1) - g.x2 : 0;
        const resp = it.responsavel ? nomeCurto(nome(it.responsavel)) : '';
        return (
          <g key={n.item.id} className={`gt-barra${crit ? ' critica' : ''}${fixo ? ' manual' : ''}${it.status === 'concluida' ? ' feito' : ''}${c.conflitos.length ? ' conflito' : ''}`}
            onDoubleClick={() => onAbrir(n.item.id)}>
            <title>{titulo}</title>
            {sobra > 2 && <rect x={g.x2 + desloc} y={y - 3} width={sobra} height={6} className="gt-sobra" />}
            <rect x={g.x1 + desloc} y={y - MB} width={w} height={2 * MB} rx={4} className="gt-corpo"
              onPointerDown={e => comecar(e, n.item.id, 'mover')} style={{ cursor: editavel ? 'grab' : 'pointer' }} />
            {it.progresso > 0 && (
              <rect x={g.x1 + desloc} y={y - MB} width={w * Math.min(100, it.progresso) / 100} height={2 * MB} rx={4} className="gt-prog" pointerEvents="none" />
            )}
            {editavel && <rect x={g.x1 + desloc + w - 5} y={y - MB} width={6} height={2 * MB} className="gt-ponta-est" onPointerDown={e => comecar(e, n.item.id, 'esticar')} />}
            {editavel && <circle cx={g.x1 + desloc + w + 6} cy={y} r={4} className="gt-alca" onPointerDown={e => comecar(e, n.item.id, 'ligar')} />}
            {resp && <text x={g.x1 + desloc + w + Math.max(0, sobra) + 14} y={y + 4} className="gt-rot">{resp}</text>}
            {it.data_limite && (() => {
              const lx = x(dia(it.data_limite) + 1);
              return <path d={`M${lx - 4},${y - 15} h8 l-4,5 z`} className={`gt-limite${c.atrasoLimite > 0 ? ' estourou' : ''}`}><title>{`Data-limite ${dataBr(it.data_limite)}`}</title></path>;
            })()}
          </g>
        );
      })}

      {/* a linha que puxa uma dependência */}
      {arr?.modo === 'ligar' && (() => {
        const g = geo.get(arr.id);
        if (!g) return null;
        return <path d={`M${g.x2 + 6},${g.y} L${arr.px},${arr.py}`} className="gt-puxando" markerEnd="url(#gt-seta)" />;
      })()}
      {arr && arr.modo === 'mover' && Math.round(arr.dx / px) !== 0 && (() => {
        const g = geo.get(arr.id);
        return g ? <text x={g.x1 + arr.dx} y={g.y - 11} className="gt-dica">{Math.round(arr.dx / px) > 0 ? '+' : ''}{Math.round(arr.dx / px)} d</text> : null;
      })()}
    </svg>
  );
}

/** O cabeçalho do tempo: dois níveis (mês e dia, mês e semana, mês e sprint, ano e mês, ano e trimestre). */
export function CabecalhoTempo({ escala, faixa, cadencia }: { escala: Escala; faixa: Faixa; cadencia: Cadencia }) {
  const px = PX_DIA[escala];
  const W = Math.ceil((faixa.ate - faixa.de + 1) * px);
  const x = (d: Dia) => (d - faixa.de) * px;
  const cima: { a: Dia; b: Dia; t: string }[] = [];
  const baixo: { a: Dia; b: Dia; t: string; fds?: boolean; sub?: string }[] = [];
  const meio = 24;

  if (escala === 'dia' || escala === 'semana' || escala === 'sprint') {
    for (let m = inicioMes(faixa.de); m <= faixa.ate; m = somarMeses(m, 1)) {
      const p = partes(m);
      cima.push({ a: Math.max(m, faixa.de), b: Math.min(somarMeses(m, 1) - 1, faixa.ate), t: `${MESES[p.mes - 1]} ${p.ano}` });
    }
    if (escala === 'dia') {
      for (let d = faixa.de; d <= faixa.ate; d++) baixo.push({ a: d, b: d, t: `${partes(d).dia}`, fds: diaSemana(d) >= 6 });
    } else if (escala === 'semana') {
      for (let d = faixa.de; d <= faixa.ate; d += 7) baixo.push({ a: d, b: d + 6, t: `${partes(d).dia}` });
    } else {
      // uma coluna por sprint: o número e o primeiro dia dela
      for (let n = sprintDe(cadencia, faixa.de); inicioDaSprint(cadencia, n) <= faixa.ate; n++) {
        const a = Math.max(faixa.de, inicioDaSprint(cadencia, n)), b = Math.min(faixa.ate, fimDaSprint(cadencia, n));
        baixo.push({ a, b, t: rotuloSprint(n), sub: dataCurta(iso(inicioDaSprint(cadencia, n))).slice(0, 5) });
      }
    }
  } else {
    for (let a = partes(faixa.de).ano; a <= partes(faixa.ate).ano; a++) {
      const ia = dia(`${a}-01-01`), fa = dia(`${a}-12-31`);
      cima.push({ a: Math.max(ia, faixa.de), b: Math.min(fa, faixa.ate), t: String(a) });
    }
    const passo = escala === 'mes' ? 1 : 3;
    let m = inicioMes(faixa.de);
    if (escala === 'trimestre') m = somarMeses(m, -((partes(m).mes - 1) % 3));
    for (; m <= faixa.ate; m = somarMeses(m, passo)) {
      const p = partes(m);
      baixo.push({ a: Math.max(m, faixa.de), b: Math.min(somarMeses(m, passo) - 1, faixa.ate), t: escala === 'mes' ? MES3[p.mes - 1] : `T${Math.floor((p.mes - 1) / 3) + 1}` });
    }
  }
  const hj = hoje();
  return (
    <svg className="gt-cab-svg" width={W} height={ALTURA_CAB} aria-hidden="true">
      {cima.map(c => (
        <g key={`c${c.a}`}>
          <line x1={x(c.a)} x2={x(c.a)} y1={0} y2={meio} className="gt-div" />
          <text x={x(c.a) + 8} y={meio - 7} className="gt-cab-t">{x(c.b + 1) - x(c.a) > 60 ? c.t : c.t.slice(0, 3)}</text>
        </g>
      ))}
      <line x1={0} x2={W} y1={meio} y2={meio} className="gt-div" />
      {baixo.map(c => {
        const w = x(c.b + 1) - x(c.a);
        const agora = c.a <= hj && hj <= c.b;
        return (
          <g key={`b${c.a}`}>
            {escala === 'sprint' && agora && <rect x={x(c.a)} y={meio} width={w} height={ALTURA_CAB - meio} className="gt-cab-atual" />}
            <line x1={x(c.a)} x2={x(c.a)} y1={meio} y2={ALTURA_CAB} className="gt-div" />
            {c.sub && w >= 44 ? (
              <text x={x(c.a) + 8} y={meio + 14} className={`gt-cab-s${agora ? ' hoje' : ''}`}>
                {c.t}<tspan className="gt-cab-sub" x={x(c.a) + 8} dy={14}>{c.sub}</tspan>
              </text>
            ) : w >= 14 && <text x={x(c.a) + w / 2} y={escala === 'dia' ? ALTURA_CAB - 6 : meio + 21} className={`gt-cab-b${c.fds ? ' fds' : ''}${agora ? ' hoje' : ''}`} textAnchor="middle">{c.t}</text>}
          </g>
        );
      })}
      {escala === 'dia' && baixo.map(c => (
        <text key={`w${c.a}`} x={x(c.a) + px / 2} y={meio + 13} className="gt-cab-w" textAnchor="middle">{DIA1[diaSemana(c.a)]}</text>
      ))}
    </svg>
  );
}

/** a posição (em px) de uma data, para rolar até ela */
export function xDe(d: Dia, faixa: Faixa, escala: Escala) { return (d - faixa.de) * PX_DIA[escala]; }
export { iso as isoDe };
