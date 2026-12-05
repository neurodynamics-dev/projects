import { useId, type ReactNode } from 'react';
import { Lock, PenLine } from 'lucide-react';
import type { Estado, EstadoOrdem, Natureza, OrdemMudanca, OrdemResumo, PedidoMudanca, Revisao, Tom } from '../dominio/tipos';
import { DEFINE_ESTADO, DEFINE_ESTADO_ORDEM, DEFINE_ESTADO_PEDIDO, ESTADOS, ESTADOS_ORDEM, ESTADOS_PEDIDO } from '../dominio/estados';
import { MOTIVO_LOCK } from '../dominio/edicao';
import { compararLetras } from '../dominio/codigos';
import { data, dataHora } from '../dominio/datas';
import { cx } from './base';

/* As visualizações do processo, desenhadas em SVG próprio, como o
   Cascadia as mostra: o grafo de branches e revisões do item (a linha
   principal com os releases, um branch por Change Order com as
   iterações de check-in, o lock e o check-out), o ciclo de vida com o
   estado atual em destaque e o workflow da Change Order. As cores vêm
   das variáveis --g-* (claro e escuro). */

/* ------------------------------------------------------------------ */
/* grafo de revisões                                                   */
/* ------------------------------------------------------------------ */

type Ponto =
  | { tipo: 'origem'; t: number }
  | { tipo: 'release'; t: number; rev: Revisao; atual: boolean }
  | { tipo: 'iteracao'; t: number; ramo: string; rotulo: string; pessoa: string; em: string; nota: string }
  | { tipo: 'meio'; t: number; ramo: string };

interface Ramo {
  chave: string;
  ordem?: string;
  /** a faixa abaixo da linha principal: 1, 2... (atribuída depois das colunas) */
  faixa: number;
  /** a revisão de onde o branch sai (null: a origem do item) */
  base: Revisao | null;
  /** a revisão em que o branch volta (release); null: branch aberto */
  release: Revisao | null;
  proposta: Revisao | null;
  resumo?: OrdemResumo;
}

const tempo = (iso?: string) => (iso ? Date.parse(iso.length <= 10 ? `${iso}T12:00:00` : iso) : NaN);

export function GrafoRevisoes({ revisoes, ordens, nome, rotulo = 'Grafo de revisões e branches' }: { revisoes: Revisao[]; ordens: OrdemResumo[]; nome: (id?: string) => string; rotulo?: string }) {
  const releases = revisoes.filter(r => !r.proposta && r.data).sort((a, b) => compararLetras(a.letra, b.letra));
  const propostas = revisoes.filter(r => r.proposta);
  if (!releases.length && !propostas.length) return null;

  // os branches: um por release (a CO que liberou) e um por proposta aberta
  const ramos: Ramo[] = [];
  releases.forEach((r, i) => {
    ramos.push({ chave: `rel-${r.letra}`, ...(r.ordem ? { ordem: r.ordem } : {}), faixa: 0, base: releases[i - 1] ?? null, release: r, proposta: null, ...achar(ordens, r.ordem) });
  });
  propostas
    .slice()
    .sort((a, b) => tempo(a.iteracoes?.[0]?.em) - tempo(b.iteracoes?.[0]?.em) || (a.ordem ?? '').localeCompare(b.ordem ?? ''))
    .forEach(p => {
      const inicio = tempo(p.iteracoes?.[0]?.em);
      const base = [...releases].reverse().find(r => !(tempo(r.data) > inicio)) ?? releases[releases.length - 1] ?? null;
      ramos.push({ chave: `prop-${p.ordem ?? p.letra}`, ...(p.ordem ? { ordem: p.ordem } : {}), faixa: 0, base, release: null, proposta: p, ...achar(ordens, p.ordem) });
    });

  // os pontos no tempo; colunas na ordem cronológica
  const pontos: Ponto[] = [];
  const t0 = Math.min(...[...releases.map(r => tempo(r.data)), ...propostas.flatMap(p => (p.iteracoes ?? []).map(i => tempo(i.em)))].filter(n => !Number.isNaN(n)));
  pontos.push({ tipo: 'origem', t: (Number.isFinite(t0) ? t0 : 0) - 1 });
  for (const r of releases) pontos.push({ tipo: 'release', t: tempo(r.data), rev: r, atual: r.estado === 'vigente' });
  for (const ramo of ramos) {
    const its = ramo.release?.iteracoes ?? ramo.proposta?.iteracoes ?? [];
    const letra = ramo.release?.letra ?? ramo.proposta?.letra ?? '';
    if (its.length) {
      for (const it of its) pontos.push({ tipo: 'iteracao', t: tempo(it.em), ramo: ramo.chave, rotulo: `${letra}.${it.n}`, pessoa: it.pessoa, em: it.em, nota: it.nota });
    } else if (ramo.release) {
      // branch já fechado, sem iterações registradas: um ponto no meio, para a curva
      const a = ramo.base ? tempo(ramo.base.data) : pontos[0]!.t;
      pontos.push({ tipo: 'meio', t: (a + tempo(ramo.release.data)) / 2, ramo: ramo.chave });
    }
  }
  const ordenados = pontos
    .map((p, i) => ({ p, i }))
    .sort((a, b) => (Number.isNaN(a.p.t) ? 1 : 0) - (Number.isNaN(b.p.t) ? 1 : 0) || a.p.t - b.p.t || a.i - b.i)
    .map(x => x.p);
  const coluna = new Map<Ponto, number>(ordenados.map((p, i) => [p, i]));
  const abertos = ramos.filter(r => !r.release);
  const ultima = ordenados.length - 1;
  const colCauda = ultima + 1;
  const colRelease = (r: Revisao | null) => (r ? coluna.get(ordenados.find(p => p.tipo === 'release' && p.rev === r)!) ?? 0 : 0);

  // as faixas: a primeira livre no intervalo do branch (encostar na ponta é permitido)
  const ocupadas: Array<Array<[number, number]>> = [];
  ramos
    .map(r => ({ r, ini: r.base ? colRelease(r.base) : 0, fim: r.release ? colRelease(r.release) : Infinity }))
    .sort((a, b) => a.ini - b.ini || a.fim - b.fim)
    .forEach(({ r, ini, fim }) => {
      let f = 0;
      while (ocupadas[f]?.some(([a, b]) => ini < b && a < fim)) f++;
      (ocupadas[f] ??= []).push([ini, fim]);
      r.faixa = f + 1;
    });

  // medidas
  const PASSO = 62;
  const FAIXA = 46;
  const X0 = 26;
  const Y0 = 40;
  const D = PASSO * 0.62;
  const faixas = Math.max(1, ...ramos.map(r => r.faixa));
  const x = (c: number) => X0 + c * PASSO;
  const y = (f: number) => Y0 + f * FAIXA;
  const larg = x(abertos.length ? colCauda : ultima) + (abertos.length ? 230 : 40);
  const alt = y(faixas) + 30;

  const fimPrincipal = releases.length ? colRelease(releases[releases.length - 1]!) : 0;
  const descricao = [
    releases.length ? `Releases: ${releases.map(r => `Rev. ${r.letra} (${ESTADOS[r.estado].rotulo}${r.data ? `, ${data(r.data)}` : ''})`).join('; ')}.` : 'Sem release.',
    ...abertos.map(r => {
      const p = r.proposta!;
      const it = p.iteracoes?.length ? `${p.letra}.${p.iteracoes[p.iteracoes.length - 1]!.n}` : p.letra;
      return `Branch ${r.ordem ?? ''} aberto, Rev. ${p.letra} proposta, iteração ${it}${p.checkout ? `, checked out por ${nome(p.checkout.pessoa)}` : ''}${r.resumo?.lock ? ', locked' : ''}.`;
    }),
  ].join(' ');

  return (
    <div className="grafo-rolagem">
      <svg className="grafo" width={larg} height={alt} viewBox={`0 0 ${larg} ${alt}`} role="img" aria-label={rotulo}>
        <desc>{descricao}</desc>

        {/* a linha principal: as revisões Released, da origem ao último release */}
        <line className="g-principal" x1={x(0)} y1={y(0)} x2={x(fimPrincipal)} y2={y(0)} />
        {abertos.length > 0 && <line className="g-principal g-futuro" x1={x(fimPrincipal)} y1={y(0)} x2={x(colCauda)} y2={y(0)} />}

        {/* os branches */}
        {ramos.map(ramo => {
          const its = ordenados.filter(p => (p.tipo === 'iteracao' || p.tipo === 'meio') && p.ramo === ramo.chave);
          const cIni = ramo.base ? colRelease(ramo.base) : 0;
          const cols = its.map(p => coluna.get(p)!);
          const yl = y(ramo.faixa);
          const xi = x(cIni);
          const primeira = cols.length ? x(Math.min(...cols)) : x(cIni + 1);
          let d = `M ${xi} ${y(0)} C ${xi + D * 0.55} ${y(0)}, ${xi + D * 0.45} ${yl}, ${xi + D} ${yl} L ${Math.max(primeira, xi + D)} ${yl}`;
          const ultimaCol = cols.length ? Math.max(...cols) : cIni + 1;
          let cauda: ReactNode = null;
          if (ramo.release) {
            const xm = x(colRelease(ramo.release));
            d += ` L ${xm - D} ${yl} C ${xm - D * 0.45} ${yl}, ${xm - D * 0.55} ${y(0)}, ${xm} ${y(0)}`;
          } else {
            d += ` L ${x(ultimaCol)} ${yl}`;
            const p = ramo.proposta!;
            const xc = x(colCauda);
            const editando = !!p.checkout;
            const lock = ramo.resumo?.lock;
            cauda = (
              <g key={`${ramo.chave}-cauda`}>
                <line className={cx('g-ramo', 'g-pendente', editando && 'g-edicao')} x1={x(ultimaCol)} y1={yl} x2={xc - 9} y2={yl} />
                <circle className="g-fantasma" cx={xc} cy={yl} r={9}>
                  <title>{`Rev. ${p.letra} proposta: release pela ${ramo.ordem ?? 'Change Order'}.`}</title>
                </circle>
                <text className="g-letra" x={xc} y={yl + 3.6} textAnchor="middle">
                  {p.letra}
                </text>
                <text className="g-ordem" x={xc + 16} y={yl - 3}>
                  {ramo.ordem}
                  {ramo.resumo ? `, ${ESTADOS_ORDEM[ramo.resumo.estado].rotulo}` : ''}
                </text>
                {lock ? (
                  <g className="g-lock">
                    <Lock x={xc + 16} y={yl + 3} width={12} height={12} strokeWidth={2} aria-hidden />
                    <text x={xc + 32} y={yl + 13}>
                      {`Locked, ${MOTIVO_LOCK[lock.motivo].toLowerCase()}`}
                      <title>{`${MOTIVO_LOCK[lock.motivo]}: ${nome(lock.pessoa)}, ${dataHora(lock.em)}${lock.nota ? `. ${lock.nota}` : ''}`}</title>
                    </text>
                  </g>
                ) : editando ? (
                  <g className="g-co">
                    <PenLine x={xc + 16} y={yl + 3} width={12} height={12} strokeWidth={2} aria-hidden />
                    <text x={xc + 32} y={yl + 13}>
                      {`Checked out: ${nome(p.checkout!.pessoa)}`}
                      <title>{`Check-out de ${nome(p.checkout!.pessoa)} em ${dataHora(p.checkout!.em)}`}</title>
                    </text>
                  </g>
                ) : (
                  <text className="g-sub" x={xc + 16} y={yl + 13}>
                    Available
                  </text>
                )}
              </g>
            );
          }
          // o código da CO que fechou o branch, acima da faixa, no meio dele
          const meioX = cols.length ? (x(Math.min(...cols)) + x(Math.max(...cols))) / 2 : (xi + x(colRelease(ramo.release))) / 2;
          return (
            <g key={ramo.chave}>
              <path className={cx('g-ramo', ramo.release && 'g-fechado')} d={d} />
              {ramo.release && ramo.ordem && (
                <text className="g-sub" x={meioX} y={yl - 10} textAnchor="middle">
                  {ramo.ordem}
                </text>
              )}
              {cauda}
            </g>
          );
        })}

        {/* as iterações de check-in */}
        {ordenados.map((p, i) =>
          p.tipo === 'iteracao' ? (
            <g key={`it-${i}`} className="g-iteracao">
              <circle cx={x(coluna.get(p)!)} cy={y(ramos.find(r => r.chave === p.ramo)!.faixa)} r={4.6}>
                <title>{`${p.rotulo}: check-in de ${nome(p.pessoa)}, ${dataHora(p.em)}. ${p.nota}`}</title>
              </circle>
              <text x={x(coluna.get(p)!)} y={y(ramos.find(r => r.chave === p.ramo)!.faixa) + 17} textAnchor="middle">
                {p.rotulo}
              </text>
            </g>
          ) : null,
        )}

        {/* a origem e os releases */}
        <g className="g-origem">
          <circle cx={x(0)} cy={y(0)} r={3.5}>
            <title>Criação do item (Draft).</title>
          </circle>
        </g>
        {ordenados.map((p, i) => {
          if (p.tipo !== 'release') return null;
          const cx0 = x(coluna.get(p)!);
          const r = p.rev;
          const tag = `Rev. ${r.letra}`;
          const w = 12 + tag.length * 6.2;
          return (
            <g key={`rel-${i}`} className={cx('g-release', p.atual && 'atual', r.estado === 'obsoleto' && 'obsoleta')}>
              <rect className="g-tag" x={cx0 - w / 2} y={y(0) - 30} width={w} height={17} rx={8.5} />
              <text className="g-tag-tx" x={cx0} y={y(0) - 18.2} textAnchor="middle">
                {tag}
              </text>
              <circle cx={cx0} cy={y(0)} r={p.atual ? 7 : 5.5}>
                <title>{`Rev. ${r.letra}, ${ESTADOS[r.estado].rotulo}${r.data ? `, release em ${data(r.data)}` : ''}${r.ordem ? ` pela ${r.ordem}` : ''}. ${r.resumo}`}</title>
              </circle>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function achar(ordens: OrdemResumo[], codigo?: string): { resumo?: OrdemResumo } {
  const o = codigo ? ordens.find(x => x.codigo === codigo) : undefined;
  return o ? { resumo: o } : {};
}

export function LegendaGrafo() {
  return (
    <ul className="g-legenda" aria-label="Legenda">
      <li>
        <span className="sw sw-principal" aria-hidden="true" />
        Linha principal (Released)
      </li>
      <li>
        <span className="sw sw-ramo" aria-hidden="true" />
        Branch de Change Order
      </li>
      <li>
        <span className="sw sw-iteracao" aria-hidden="true" />
        Iteração (check-in)
      </li>
      <li>
        <span className="sw sw-release" aria-hidden="true" />
        Release
      </li>
      <li>
        <span className="sw sw-edicao" aria-hidden="true" />
        Checked out
      </li>
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* ciclo de vida                                                       */
/* ------------------------------------------------------------------ */

const CICLOS: Record<Natureza, { linha: Estado[]; desvios: Array<{ de: Estado; para: Estado }> }> = {
  controlado: { linha: ['rascunho', 'em-revisao', 'vigente', 'substituido'], desvios: [{ de: 'vigente', para: 'obsoleto' }] },
  registro: { linha: ['em-preenchimento', 'em-verificacao', 'aprovado'], desvios: [{ de: 'aprovado', para: 'anulado' }] },
  'nao-controlado': { linha: ['ativo', 'arquivado'], desvios: [] },
  midia: { linha: ['ativa', 'arquivada'], desvios: [] },
  externo: { linha: ['em-uso', 'substituida'], desvios: [{ de: 'em-uso', para: 'retirada' }] },
};

interface NoFluxo {
  chave: string;
  rotulo: string;
  tom: Tom;
  define: string;
  col: number;
  lin: number;
  passo: 'feito' | 'atual' | 'futuro' | 'fora';
  nota?: string;
}

/** O ciclo de vida do item, com o estado atual em destaque. */
export function CicloDeVida({ natureza, estado }: { natureza: Natureza; estado: Estado }) {
  const c = CICLOS[natureza];
  const iAtual = c.linha.indexOf(estado);
  const desvioAtual = c.desvios.find(d => d.para === estado);
  const iBase = iAtual >= 0 ? iAtual : desvioAtual ? c.linha.indexOf(desvioAtual.de) : -1;
  const nos: NoFluxo[] = c.linha.map((e, i) => ({
    chave: e,
    rotulo: ESTADOS[e].rotulo,
    tom: ESTADOS[e].tom,
    define: DEFINE_ESTADO[e],
    col: i,
    lin: 0,
    passo: e === estado ? 'atual' : i < iAtual || (desvioAtual && i <= iBase) ? 'feito' : 'futuro',
  }));
  const arestas: Aresta[] = c.linha.slice(1).map((e, i) => ({ de: c.linha[i]!, para: e }));
  for (const d of c.desvios) {
    const col = c.linha.indexOf(d.de) + 1;
    nos.push({ chave: d.para, rotulo: ESTADOS[d.para].rotulo, tom: ESTADOS[d.para].tom, define: DEFINE_ESTADO[d.para], col, lin: 1, passo: d.para === estado ? 'atual' : 'futuro' });
    arestas.push({ de: d.de, para: d.para, tipo: 'desvio', titulo: `${ESTADOS[d.de].rotulo} para ${ESTADOS[d.para].rotulo}.` });
  }
  const resumo = `Ciclo de vida: ${c.linha.map(e => ESTADOS[e].rotulo).join(', ')}${c.desvios.map(d => `; ${ESTADOS[d.para].rotulo} a partir de ${ESTADOS[d.de].rotulo}`).join('')}. Estado atual: ${ESTADOS[estado].rotulo}.`;
  return <Fluxo nos={nos} arestas={arestas} rotulo={resumo} W={108} />;
}

/* ------------------------------------------------------------------ */
/* workflow da Change Order                                            */
/* ------------------------------------------------------------------ */

const LINHA_ORDEM: EstadoOrdem[] = ['em-preparacao', 'em-revisao', 'em-aprovacao', 'liberada'];

/** O workflow da CO: Draft, In Review, In Approval, Released; Cancelled fora da linha. */
export function FluxoOrdem({ ordem }: { ordem: Pick<OrdemMudanca, 'estado' | 'rito' | 'lock' | 'devolucao'> }) {
  const semRevisao = ordem.rito === 'editorial';
  const iAtual = LINHA_ORDEM.indexOf(ordem.estado);
  const nos: NoFluxo[] = LINHA_ORDEM.map((e, i) => ({
    chave: e,
    rotulo: ESTADOS_ORDEM[e].rotulo,
    tom: ESTADOS_ORDEM[e].tom,
    define: e === 'em-revisao' && semRevisao ? 'In Review: etapa fora do workflow Editorial (sem Reviewer).' : DEFINE_ESTADO_ORDEM[e],
    col: i,
    lin: 0,
    passo: e === 'em-revisao' && semRevisao ? 'fora' : e === ordem.estado ? 'atual' : ordem.estado === 'cancelada' ? 'futuro' : i < iAtual ? 'feito' : 'futuro',
    ...(e === 'em-revisao' && semRevisao ? { nota: 'Editorial: n/a' } : {}),
  }));
  nos.push({
    chave: 'cancelada',
    rotulo: ESTADOS_ORDEM.cancelada.rotulo,
    tom: ESTADOS_ORDEM.cancelada.tom,
    define: DEFINE_ESTADO_ORDEM.cancelada,
    col: 2,
    lin: 1,
    passo: ordem.estado === 'cancelada' ? 'atual' : 'futuro',
  });
  const arestas: Aresta[] = semRevisao
    ? [
        { de: 'em-preparacao', para: 'em-aprovacao', tipo: 'salto', titulo: 'Submissão: Draft para In Approval (workflow Editorial, sem Reviewer).' },
        { de: 'em-aprovacao', para: 'liberada', titulo: 'Release pela Qualidade, com todas as aprovações.' },
      ]
    : [
        { de: 'em-preparacao', para: 'em-revisao', titulo: 'Submissão pelo Owner, com lock do branch.' },
        { de: 'em-revisao', para: 'em-aprovacao', titulo: 'Parecer favorável do Reviewer.' },
        { de: 'em-aprovacao', para: 'liberada', titulo: 'Release pela Qualidade, com todas as aprovações.' },
      ];
  arestas.push({ de: 'em-preparacao', para: 'cancelada', tipo: 'desvio', titulo: 'Cancelamento: a partir de qualquer estado aberto.' });
  arestas.push({ de: 'em-aprovacao', para: 'em-preparacao', tipo: 'volta', titulo: 'Devolução: In Review ou In Approval para Draft, com unlock do branch.' });
  const atual = ESTADOS_ORDEM[ordem.estado].rotulo;
  const resumo = `Workflow da Change Order: Draft, ${semRevisao ? '' : 'In Review, '}In Approval, Released; Cancelled fora da linha; devolução para Draft. Estado atual: ${atual}${ordem.lock ? ', branch em lock' : ''}.`;
  return <Fluxo nos={nos} arestas={arestas} rotulo={resumo} lock={ordem.lock ? { no: ordem.estado, texto: MOTIVO_LOCK[ordem.lock.motivo] } : undefined} devolvida={!!ordem.devolucao} />;
}

const SAIDAS_PEDIDO = ['aceito', 'juntado', 'recusado'] as const;

/** O workflow do Change Request: triagem e as três decisões. Sem estado, o desenho genérico. */
export function FluxoPedido({ estado }: { estado?: PedidoMudanca['estado'] }) {
  const decidido = !!estado && estado !== 'em-triagem';
  const nos: NoFluxo[] = [
    {
      chave: 'em-triagem',
      rotulo: ESTADOS_PEDIDO['em-triagem'].rotulo,
      tom: ESTADOS_PEDIDO['em-triagem'].tom,
      define: DEFINE_ESTADO_PEDIDO['em-triagem'],
      col: 0,
      lin: 0,
      passo: estado === 'em-triagem' ? 'atual' : decidido ? 'feito' : 'futuro',
    },
    ...SAIDAS_PEDIDO.map(
      (e, i): NoFluxo => ({
        chave: e,
        rotulo: ESTADOS_PEDIDO[e].rotulo,
        tom: ESTADOS_PEDIDO[e].tom,
        define: DEFINE_ESTADO_PEDIDO[e],
        col: 1,
        lin: i,
        passo: estado === e ? 'atual' : decidido ? 'fora' : 'futuro',
        ...(e === 'aceito' ? { nota: 'Change Order nova' } : e === 'juntado' ? { nota: 'CO aberta' } : {}),
      }),
    ),
  ];
  const arestas: Aresta[] = [
    { de: 'em-triagem', para: 'aceito', titulo: 'Aceite: Change Order nova a partir do CR.' },
    { de: 'em-triagem', para: 'juntado', tipo: 'desvio', titulo: 'Merge: CR incorporado a uma Change Order aberta sobre o mesmo item.' },
    { de: 'em-triagem', para: 'recusado', tipo: 'desvio', titulo: 'Recusa: motivo registrado.' },
  ];
  const resumo = `Workflow do Change Request: Triage; decisão Accepted (Change Order nova), Merged (CO aberta) ou Rejected.${estado ? ` Estado atual: ${ESTADOS_PEDIDO[estado].rotulo}.` : ''}`;
  return <Fluxo nos={nos} arestas={arestas} rotulo={resumo} />;
}

/* ------------------------------------------------------------------ */
/* o desenho dos fluxos                                                */
/* ------------------------------------------------------------------ */

interface Aresta {
  de: string;
  para: string;
  tipo?: 'desvio' | 'volta' | 'salto';
  titulo?: string;
}

function Fluxo({
  nos,
  arestas,
  rotulo,
  lock,
  devolvida,
  W = 122,
}: {
  nos: NoFluxo[];
  arestas: Aresta[];
  rotulo: string;
  lock?: { no: string; texto: string } | undefined;
  devolvida?: boolean;
  /** a largura de cada nó */
  W?: number;
}) {
  const seta = `seta-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const H = 36;
  const GX = 38;
  const GY = 26;
  const temVolta = arestas.some(a => a.tipo === 'volta');
  const X0 = 6;
  const Y0 = temVolta ? 34 : 10;
  const cols = Math.max(...nos.map(n => n.col)) + 1;
  const lins = Math.max(...nos.map(n => n.lin)) + 1;
  const larg = X0 * 2 + cols * W + (cols - 1) * GX;
  const alt = Y0 + lins * H + (lins - 1) * GY + 10;
  const pos = new Map(nos.map(n => [n.chave, { x: X0 + n.col * (W + GX), y: Y0 + n.lin * (H + GY) }]));

  return (
    <div className="grafo-rolagem">
      <svg className="fluxo" width={larg} height={alt} viewBox={`0 0 ${larg} ${alt}`} role="img" aria-label={rotulo}>
        <defs>
          <marker id={seta} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 9 5 L 0 9 z" className="f-seta" />
          </marker>
        </defs>
        {arestas.map(a => {
          const p = pos.get(a.de)!;
          const q = pos.get(a.para)!;
          let d: string;
          if (a.tipo === 'desvio') {
            // desce da base do nó de origem e entra pela esquerda do destino
            const x1 = p.x + W / 2;
            d = `M ${x1} ${p.y + H} L ${x1} ${q.y + H / 2 - 6} Q ${x1} ${q.y + H / 2} ${x1 + 6} ${q.y + H / 2} L ${q.x - 2} ${q.y + H / 2}`;
          } else if (a.tipo === 'volta') {
            // a devolução: por cima, da direita para a esquerda
            const x1 = p.x + W / 2;
            const x2 = q.x + W / 2;
            d = `M ${x1} ${p.y} C ${x1} ${p.y - 26}, ${x2} ${q.y - 26}, ${x2} ${q.y - 2}`;
          } else if (a.tipo === 'salto') {
            const x1 = p.x + W;
            const x2 = q.x;
            const yy = p.y + H / 2;
            d = `M ${x1} ${yy} C ${x1 + 46} ${yy + 34}, ${x2 - 46} ${yy + 34}, ${x2 - 2} ${yy}`;
          } else {
            d = `M ${p.x + W} ${p.y + H / 2} L ${q.x - 2} ${q.y + H / 2}`;
          }
          return (
            <path key={`${a.de}-${a.para}`} d={d} className={cx('f-aresta', a.tipo && `f-${a.tipo}`, a.tipo === 'volta' && devolvida && 'f-usada')} markerEnd={`url(#${seta})`}>
              {a.titulo && <title>{a.titulo}</title>}
            </path>
          );
        })}
        {nos.map(n => {
          const p = pos.get(n.chave)!;
          return (
            <g key={n.chave} className={cx('f-no', `f-${n.passo}`, `gs-${n.tom}`)} aria-current={n.passo === 'atual' ? 'step' : undefined}>
              <title>{n.define}</title>
              <rect x={p.x} y={p.y} width={W} height={H} rx={9} />
              <text x={p.x + W / 2} y={p.y + (n.nota ? 15 : H / 2 + 4.2)} textAnchor="middle">
                {n.rotulo}
              </text>
              {n.nota && (
                <text className="f-nota" x={p.x + W / 2} y={p.y + 28} textAnchor="middle">
                  {n.nota}
                </text>
              )}
              {lock && lock.no === n.chave && (
                <g className="f-lock">
                  <circle cx={p.x + W - 2} cy={p.y + 2} r={9} />
                  <Lock x={p.x + W - 8} y={p.y - 4} width={12} height={12} strokeWidth={2.2} aria-hidden />
                  <title>{`${lock.texto}: branch fechado para check-out.`}</title>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
