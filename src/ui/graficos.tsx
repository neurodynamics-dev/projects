/* Os gráficos do Projects, no método de dataviz da equipe: forma antes
   da cor, uma escala só, marcas finas, legenda sempre que há duas séries
   (com rótulo direto até quatro), camada de passar o mouse e a tabela
   como alternativa. As cores são papéis (--viz-*), definidas em app.css
   para os dois temas e conferidas com o validador de paleta. */

import { type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { dataCurta, dataMedia, nomeMes, num } from '../lib/formato';
import { dia, inicioSemana, iso } from '../motor/datas';

/** A largura do elemento, atualizada quando ele muda de tamanho. */
export function useLargura<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [l, setL] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setL(el.clientWidth);
    const ro = new ResizeObserver(([e]) => setL(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, l];
}

/* ---------------- dica (tooltip) ---------------- */

interface EstadoDica { x: number; y: number; conteudo: ReactNode }

/** Uma dica que segue o elemento (mouse e foco do teclado). */
export function useDica() {
  const [d, setD] = useState<EstadoDica | null>(null);
  const abrir = useCallback((el: Element, conteudo: ReactNode) => {
    const r = el.getBoundingClientRect();
    setD({ x: r.left + r.width / 2, y: r.top, conteudo });
  }, []);
  const fechar = useCallback(() => setD(null), []);
  const props = useCallback((conteudo: ReactNode) => ({
    onMouseEnter: (e: React.MouseEvent) => abrir(e.currentTarget, conteudo),
    onMouseLeave: fechar,
    onFocus: (e: React.FocusEvent) => abrir(e.currentTarget, conteudo),
    onBlur: fechar,
  }), [abrir, fechar]);
  const elemento = d ? createPortal(<Dica x={d.x} y={d.y}>{d.conteudo}</Dica>, document.body) : null;
  return { props, abrir, fechar, elemento };
}

function Dica({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y, abaixo: false });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2));
    const abaixo = y - h - 10 < 8;
    setPos({ left, top: abaixo ? y + 28 : y - h - 10, abaixo });
  }, [x, y, children]);
  return <div ref={ref} className="viz-dica" role="tooltip" style={{ left: pos.left, top: pos.top }}>{children}</div>;
}

/* ---------------- curva S (valor agregado) ---------------- */

export interface SerieCurva {
  chave: string;
  rotulo: string;
  /** o papel de cor: 1, 2 ou 3 (a ordem fixa da paleta) */
  cor: 1 | 2 | 3;
  tracejada?: boolean;
}

export interface PontoCurvaS { data: string; valores: Record<string, number | null> }

export function CurvaS({ pontos, series, unidade, dataStatus, titulo, formatar }: {
  pontos: PontoCurvaS[];
  series: SerieCurva[];
  unidade: string;
  dataStatus?: string | null;
  titulo: string;
  formatar: (v: number) => string;
}) {
  const [ref, largura] = useLargura<HTMLDivElement>();
  const [tabela, setTabela] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  // estreito (o celular): sem os rótulos no fim das linhas, que tomariam metade da largura; a legenda fica
  const estreito = largura > 0 && largura < 440;
  const altura = 260, m = { t: 14, r: estreito ? 14 : 112, b: 28, l: 52 };
  const w = Math.max(240, largura), h = altura;
  const iw = w - m.l - m.r, ih = h - m.t - m.b;

  const geo = useMemo(() => {
    if (!pontos.length) return null;
    const t0 = dia(pontos[0].data), t1 = Math.max(t0 + 1, dia(pontos[pontos.length - 1].data));
    let max = 0;
    for (const p of pontos) for (const s of series) { const v = p.valores[s.chave]; if (v != null && v > max) max = v; }
    max = max > 0 ? max : 1;
    const passo = escalaBonita(max, 4);
    const topo = Math.ceil(max / passo) * passo;
    const x = (d: string) => ((dia(d) - t0) / (t1 - t0)) * iw;
    const y = (v: number) => ih - (v / topo) * ih;
    const caminhos = series.map(s => {
      let dd = '';
      let ultimo: { x: number; y: number; v: number } | null = null;
      for (const p of pontos) {
        const v = p.valores[s.chave];
        if (v == null) continue;
        const px = x(p.data), py = y(v);
        dd += `${dd ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`;
        ultimo = { x: px, y: py, v };
      }
      return { s, d: dd, ultimo };
    });
    // rótulos diretos no fim das linhas, sem se sobrepor
    const fins = caminhos.filter(c => c.ultimo).map(c => ({ chave: c.s.chave, y: c.ultimo!.y }));
    fins.sort((a, b) => a.y - b.y);
    for (let k = 1; k < fins.length; k++) if (fins[k].y - fins[k - 1].y < 14) fins[k].y = fins[k - 1].y + 14;
    const yRotulo = new Map(fins.map(f => [f.chave, Math.min(ih, f.y)]));
    const grades: number[] = [];
    for (let v = 0; v <= topo + 1e-9; v += passo) grades.push(v);
    // marcas do eixo x: o começo de cada mês (ou de cada trimestre, se for longo)
    const meses: { x: number; rot: string }[] = [];
    const ini = new Date(Date.UTC(Number(pontos[0].data.slice(0, 4)), Number(pontos[0].data.slice(5, 7)) - 1, 1));
    const nMeses = Math.max(1, Math.round((t1 - t0) / 30));
    const saltos = nMeses > 18 ? 3 : nMeses > 9 ? 2 : 1;
    for (let k = 1; k <= nMeses + 1; k += saltos) {
      const d = new Date(ini); d.setUTCMonth(d.getUTCMonth() + k);
      const s = d.toISOString().slice(0, 10);
      if (dia(s) > t1) break;
      const mm = d.getUTCMonth() + 1;
      if (dia(s) >= t0) meses.push({ x: x(s), rot: mm === 1 || !meses.length ? `${nomeMes(mm)} ${String(d.getUTCFullYear()).slice(2)}` : nomeMes(mm) });
    }
    return { t0, t1, topo, x, y, caminhos, yRotulo, grades, meses };
  }, [pontos, series, iw, ih]);

  const mover = (e: React.PointerEvent<SVGRectElement>) => {
    if (!geo) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    let melhor = 0, dist = Infinity;
    pontos.forEach((p, k) => { const d = Math.abs(geo.x(p.data) - px); if (d < dist) { dist = d; melhor = k; } });
    setHover(melhor);
  };

  if (!pontos.length) return null;
  const ph = hover !== null ? pontos[hover] : null;

  return (
    <figure className="viz">
      <figcaption className="viz-topo">
        <span className="viz-tit">{titulo}</span>
        <span className="viz-legenda" aria-hidden={tabela}>
          {series.map(s => (
            <span key={s.chave} className="viz-leg"><i className={`viz-amostra c${s.cor}${s.tracejada ? ' trac' : ''}`} />{s.rotulo}</span>
          ))}
        </span>
        <button className="btn ghost mini" onClick={() => setTabela(t => !t)} aria-pressed={tabela}>{tabela ? 'Ver gráfico' : 'Ver tabela'}</button>
      </figcaption>
      {tabela ? (
        <div className="tabela-rola viz-tabela">
          <table className="tabela">
            <thead><tr><th>Data</th>{series.map(s => <th key={s.chave} className="num">{s.rotulo} ({unidade})</th>)}</tr></thead>
            <tbody>
              {pontos.map(p => (
                <tr key={p.data}><td>{dataCurta(p.data)}</td>{series.map(s => <td key={s.chave} className="num">{p.valores[s.chave] == null ? '' : formatar(p.valores[s.chave]!)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={ref} className="viz-corpo">
          {geo && largura > 0 && (
            <svg width={w} height={h} role="img" aria-label={`${titulo}: ${series.map(s => s.rotulo).join(', ')}`}>
              <g transform={`translate(${m.l},${m.t})`}>
                {geo.grades.map(v => (
                  <g key={v}>
                    <line className="viz-grade" x1={0} x2={iw} y1={geo.y(v)} y2={geo.y(v)} />
                    <text className="viz-eixo" x={-8} y={geo.y(v)} dy="0.32em" textAnchor="end">{formatar(v)}</text>
                  </g>
                ))}
                {geo.meses.map(mm => (
                  <text key={mm.x} className="viz-eixo" x={mm.x} y={ih + 18} textAnchor="middle">{mm.rot}</text>
                ))}
                <line className="viz-base" x1={0} x2={iw} y1={ih} y2={ih} />
                {dataStatus && dia(dataStatus) >= geo.t0 && dia(dataStatus) <= geo.t1 && (
                  <g>
                    <line className="viz-status" x1={geo.x(dataStatus)} x2={geo.x(dataStatus)} y1={0} y2={ih} />
                    {/* perto do fim, o rótulo vai para a esquerda da linha, para não sair do gráfico */}
                    {geo.x(dataStatus) > iw * 0.6
                      ? <text className="viz-eixo" x={geo.x(dataStatus) - 4} y={10} textAnchor="end">Data de status</text>
                      : <text className="viz-eixo" x={geo.x(dataStatus) + 4} y={10}>Data de status</text>}
                  </g>
                )}
                {geo.caminhos.map(c => (
                  <path key={c.s.chave} d={c.d} className={`viz-linha c${c.s.cor}${c.s.tracejada ? ' trac' : ''}`} />
                ))}
                {geo.caminhos.map(c => c.ultimo && (
                  <g key={c.s.chave} transform={`translate(${c.ultimo.x},0)`}>
                    <circle className={`viz-ponto c${c.s.cor}`} cy={c.ultimo.y} r={4} />
                    {!estreito && (
                      <text className="viz-rotulo" x={10} y={geo.yRotulo.get(c.s.chave)} dy="0.32em">
                        {c.s.rotulo} <tspan className="viz-rotulo-v">{formatar(c.ultimo.v)}</tspan>
                      </text>
                    )}
                  </g>
                ))}
                {ph && (
                  <g pointerEvents="none">
                    <line className="viz-mira" x1={geo.x(ph.data)} x2={geo.x(ph.data)} y1={0} y2={ih} />
                    {series.map(s => ph.valores[s.chave] != null && (
                      <circle key={s.chave} className={`viz-ponto c${s.cor}`} cx={geo.x(ph.data)} cy={geo.y(ph.valores[s.chave]!)} r={4} />
                    ))}
                  </g>
                )}
                <rect className="viz-alvo" x={0} y={0} width={iw} height={ih} onPointerMove={mover} onPointerLeave={() => setHover(null)} />
              </g>
            </svg>
          )}
          {ph && geo && (
            <div className="viz-dica fixa" style={{ left: Math.min(w - 180, Math.max(0, m.l + geo.x(ph.data) + 12)), top: m.t }}>
              <b>{dataMedia(ph.data)}</b>
              {series.map(s => (
                <span key={s.chave} className="viz-dica-l"><i className={`viz-amostra c${s.cor}${s.tracejada ? ' trac' : ''}`} />{s.rotulo}<b>{ph.valores[s.chave] == null ? 'sem dado' : `${formatar(ph.valores[s.chave]!)} ${unidade}`}</b></span>
              ))}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}

/** Um passo "redondo" para a grade (1, 2, 2,5 ou 5 vezes uma potência de 10). */
export function escalaBonita(max: number, partes: number): number {
  const bruto = max / Math.max(1, partes);
  const p = 10 ** Math.floor(Math.log10(bruto));
  const f = bruto / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

/* ---------------- barras por sprint (as entregas) ---------------- */

export interface BarraSprint {
  /** o número da sprint */
  numero: number;
  valor: number;
  /** o período, para a dica e a tabela: '09/11 a 22/11' */
  periodo: string;
  /** a sprint ainda corre: o número dela ainda vai mudar */
  andamento?: boolean;
}

/** O caminho de uma barra com a ponta de cima arredondada (4px) e a base reta, no eixo. */
function caminhoBarra(x: number, y: number, largura: number, base: number): string {
  const r = Math.min(4, largura / 2, base - y);
  const x1 = x + largura;
  return `M${x},${base}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}H${x1 - r}A${r},${r} 0 0 1 ${x1},${y + r}V${base}Z`;
}

/**
 * Uma série só, uma barra por sprint (a série não tem legenda: o título a
 * nomeia). Barras finas, com a média das sprints fechadas como referência,
 * e a sprint que ainda corre tracejada: o número dela ainda vai mudar.
 * Cada sprint tem a dica, no mouse e no teclado, e a tabela é a alternativa.
 */
export function BarrasSprint({ barras, titulo, unidade, media }: {
  barras: BarraSprint[];
  titulo: string;
  /** singular e plural: ['entrega', 'entregas'] */
  unidade: [string, string];
  /** a média das sprints fechadas; null não desenha a referência */
  media?: number | null;
}) {
  const [ref, largura] = useLargura<HTMLDivElement>();
  const [tabela, setTabela] = useState(false);
  const dica = useDica();
  const qtd = (v: number) => `${num(v, Number.isInteger(v) ? 0 : 1)} ${v === 1 ? unidade[0] : unidade[1]}`;
  const comMedia = media != null && Number.isFinite(media);
  const altura = 190, m = { t: 14, r: comMedia ? 70 : 12, b: 36, l: 30 };
  const w = Math.max(220, largura), iw = w - m.l - m.r, ih = altura - m.t - m.b;

  const geo = useMemo(() => {
    const max = Math.max(1, comMedia ? media! : 0, ...barras.map(b => b.valor));
    // são contagens: o passo da grade é inteiro
    const passo = Math.max(1, Math.floor(escalaBonita(max, 4)));
    const topo = Math.ceil(max / passo) * passo;
    const banda = iw / Math.max(1, barras.length);
    const lb = Math.min(22, Math.max(6, banda * 0.42));
    const y = (v: number) => ih - (v / topo) * ih;
    const grades: number[] = [];
    for (let v = 0; v <= topo; v += passo) grades.push(v);
    return { banda, lb, y, grades };
  }, [barras, iw, ih, comMedia, media]);

  const descricao = (b: BarraSprint) => `S${b.numero}, ${b.periodo}: ${qtd(b.valor)}${b.andamento ? ' até agora (em andamento)' : ''}`;

  return (
    <figure className="viz">
      <figcaption className="viz-topo">
        <span className="viz-tit">{titulo}</span>
        <button className="btn ghost mini" onClick={() => setTabela(t => !t)} aria-pressed={tabela}>{tabela ? 'Ver gráfico' : 'Ver tabela'}</button>
      </figcaption>
      {tabela ? (
        <div className="tabela-rola viz-tabela">
          <table className="tabela">
            <thead><tr><th>Sprint</th><th>Período</th><th className="num">{unidade[1][0].toUpperCase() + unidade[1].slice(1)}</th></tr></thead>
            <tbody>
              {barras.map(b => (
                <tr key={b.numero}><td>S{b.numero}{b.andamento ? ' (em andamento)' : ''}</td><td>{b.periodo}</td><td className="num">{num(b.valor, 0)}</td></tr>
              ))}
            </tbody>
            {comMedia && <tfoot><tr><td colSpan={2}>Média das sprints fechadas</td><td className="num">{num(media!, 1)}</td></tr></tfoot>}
          </table>
        </div>
      ) : (
        <div ref={ref} className="viz-corpo">
          {largura > 0 && (
            <svg width={w} height={altura} role="group" aria-label={titulo}>
              <g transform={`translate(${m.l},${m.t})`}>
                {geo.grades.map(v => (
                  <g key={v}>
                    {v > 0 && <line className="viz-grade" x1={0} x2={iw} y1={geo.y(v)} y2={geo.y(v)} />}
                    <text className="viz-eixo" x={-8} y={geo.y(v)} dy="0.32em" textAnchor="end">{num(v, 0)}</text>
                  </g>
                ))}
                {/* o alvo de cada sprint é a coluna inteira, maior que a barra */}
                {barras.map((b, k) => (
                  <rect key={`alvo-${b.numero}`} className="viz-coluna" x={k * geo.banda} y={0} width={geo.banda} height={ih}
                    tabIndex={0} role="img" aria-label={descricao(b)}
                    {...dica.props(<><b>S{b.numero} · {b.periodo}</b><span>{qtd(b.valor)}{b.andamento ? ' até agora' : ''}</span>{b.andamento && <span>A sprint ainda está em andamento.</span>}</>)} />
                ))}
                {barras.map((b, k) => b.valor > 0 && (
                  <path key={`barra-${b.numero}`} className={`viz-barra${b.andamento ? ' andamento' : ''}`} pointerEvents="none"
                    d={caminhoBarra(k * geo.banda + (geo.banda - geo.lb) / 2, geo.y(b.valor), geo.lb, ih)} />
                ))}
                <line className="viz-base" x1={0} x2={iw} y1={ih} y2={ih} />
                {comMedia && (
                  <g pointerEvents="none">
                    <line className="viz-media" x1={0} x2={iw} y1={geo.y(media!)} y2={geo.y(media!)} />
                    <text className="viz-rotulo-v viz-media-rot" x={iw + 6} y={geo.y(media!)} dy="0.32em">média {num(media!, 1)}</text>
                  </g>
                )}
                {barras.map((b, k) => {
                  const cx = (k + 0.5) * geo.banda;
                  return (
                    <g key={`eixo-${b.numero}`} pointerEvents="none">
                      <text className="viz-eixo" x={cx} y={ih + 16} textAnchor="middle">S{b.numero}</text>
                      {b.andamento && <text className="viz-eixo" x={Math.min(cx, iw + m.r - 40)} y={ih + 29} textAnchor="middle">em andamento</text>}
                    </g>
                  );
                })}
              </g>
            </svg>
          )}
        </div>
      )}
      {dica.elemento}
    </figure>
  );
}

/* ---------------- mapa de calor (carga) ---------------- */

export interface CelulaCalor {
  /** a razão (carga / capacidade); acima de 1 é superalocação */
  razao: number | null;
  texto: string;
  dica: ReactNode;
}

const FAIXAS = [0.25, 0.5, 0.75, 1];

/** O degrau da escala sequencial (0 a 4) e a superalocação. */
export function degrau(r: number | null): { k: number; acima: boolean } {
  if (r === null || !Number.isFinite(r) || r <= 0) return { k: 0, acima: false };
  if (r > 1.01) return { k: 4, acima: true };
  return { k: FAIXAS.findIndex(f => r <= f + 1e-9) + 1 || 4, acima: false };
}

export interface LegendaCalor { titulo: string; faixas: [string, string, string, string]; acima: string }
const LEGENDA_USO: LegendaCalor = { titulo: 'Uso da capacidade', faixas: ['até 25 %', 'até 50 %', 'até 75 %', 'até 100 %'], acima: 'Acima da capacidade' };

export function MapaCalor<L extends { chave: string }, C extends { chave: string }>({
  linhas, colunas, rotuloLinha, rotuloColuna, celula, titulo, legenda = LEGENDA_USO, onLinha, totais, rotuloCanto = 'Pessoa',
}: {
  linhas: L[];
  colunas: C[];
  rotuloLinha: (l: L) => ReactNode;
  rotuloColuna: (c: C) => ReactNode;
  celula: (l: L, c: C) => CelulaCalor | null;
  titulo: string;
  legenda?: LegendaCalor | null;
  onLinha?: (l: L) => void;
  /** a linha de totais (o texto de cada coluna) */
  totais?: { rotulo: string; valor: (c: C) => string };
  rotuloCanto?: string;
}) {
  const dica = useDica();
  return (
    <figure className="viz">
      {legenda ? (
        <figcaption className="viz-topo">
          <span className="viz-tit">{titulo}</span>
          <span className="viz-legenda">
            <span className="viz-leg">{legenda.titulo}</span>
            {legenda.faixas.map((t, k) => (
              <span key={t} className="viz-leg"><i className={`calor-amostra d${k + 1}`} />{t}</span>
            ))}
            <span className="viz-leg"><i className="calor-amostra acima" aria-hidden="true">!</i>{legenda.acima}</span>
          </span>
        </figcaption>
      ) : <figcaption className="sr">{titulo}</figcaption>}
      <div className="tabela-rola">
        <table className="calor" aria-label={titulo}>
          <thead>
            <tr><th scope="col" className="calor-canto">{rotuloCanto}</th>{colunas.map(c => <th key={c.chave} scope="col">{rotuloColuna(c)}</th>)}</tr>
          </thead>
          <tbody>
            {linhas.map(l => (
              <tr key={l.chave}>
                <th scope="row" className={onLinha ? 'click' : undefined} onClick={onLinha ? () => onLinha(l) : undefined}>{rotuloLinha(l)}</th>
                {colunas.map(c => {
                  const v = celula(l, c);
                  if (!v) return <td key={c.chave} className="d0" />;
                  const g = degrau(v.razao);
                  return (
                    <td key={c.chave} className={`d${g.k}${g.acima ? ' acima' : ''}`} tabIndex={0} {...dica.props(v.dica)}>
                      {g.acima && <span className="calor-marca" aria-hidden="true">!</span>}{v.texto}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {totais && (
            <tfoot>
              <tr><th scope="row">{totais.rotulo}</th>{colunas.map(c => <td key={c.chave}>{totais.valor(c)}</td>)}</tr>
            </tfoot>
          )}
        </table>
      </div>
      {dica.elemento}
    </figure>
  );
}

/** Os períodos (segunda-feira de cada semana, ou o dia 1 de cada mês) entre duas datas. */
export function periodos(de: string, ate: string, passo: 'semana' | 'mes'): string[] {
  const r: string[] = [];
  if (passo === 'mes') {
    let a = Number(de.slice(0, 4)), m = Number(de.slice(5, 7));
    while (r.length < 60) {
      const s = `${a}-${String(m).padStart(2, '0')}-01`;
      if (s > ate) break;
      r.push(s);
      m++; if (m > 12) { m = 1; a++; }
    }
    return r;
  }
  let d = inicioSemana(dia(de));
  for (let k = 0; k < 80 && iso(d) <= ate; k++, d += 7) r.push(iso(d));
  return r;
}

/** Horas como texto curto para as células. */
export const hCurta = (h: number) => (h >= 100 ? num(h, 0) : num(h, h % 1 ? 1 : 0));
