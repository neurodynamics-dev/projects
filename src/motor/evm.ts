/* Valor agregado (EVM) e cronograma agregado (Earned Schedule).

   O banco calcula PV, EV e AC (pj_evm_em, pj_evm_serie); aqui ficam os
   índices e as projeções, para a tela e para o relatório de status:
   - SV = EV − PV, CV = EV − AC, SPI = EV / PV, CPI = EV / AC;
   - EAC por três métodos (o do PMBOK que se aplica a cada caso):
       desempenho de custo continua:   EAC = BAC / CPI
       o resto sai como planejado:      EAC = AC + (BAC − EV)
       custo e prazo pesam no resto:    EAC = AC + (BAC − EV) / (CPI × SPI)
   - ETC = EAC − AC, VAC = BAC − EAC, TCPI = (BAC − EV) / (BAC − AC);
   - cronograma agregado (Lipke): ES é o instante em que o PV alcançou o
     EV de hoje; SPI(t) = ES / AT e a projeção de término
     IEAC(t) = duração planejada / SPI(t). Diferente do SPI clássico, não
     volta a 1 no fim de um projeto atrasado. */

import { type Dia, dia, iso } from './datas';

export interface Valores { bac: number; pv: number; ev: number; ac: number }

export interface Indices {
  sv: number; cv: number;
  spi: number | null; cpi: number | null;
  eacCpi: number | null; eacPlanejado: number; eacCpiSpi: number | null;
  etc: number | null; vac: number | null; tcpi: number | null;
  percentualPlanejado: number | null; percentualRealizado: number | null;
}

const div = (a: number, b: number) => (b ? a / b : null);
const r2 = (x: number | null) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);

export function indices({ bac, pv, ev, ac }: Valores): Indices {
  const spi = div(ev, pv), cpi = div(ev, ac);
  const eacCpi = cpi ? bac / cpi : null;
  const eacPlanejado = ac + (bac - ev);
  const eacCpiSpi = cpi && spi ? ac + (bac - ev) / (cpi * spi) : null;
  const eac = eacCpi ?? eacPlanejado;
  return {
    sv: ev - pv,
    cv: ev - ac,
    spi: r2(spi),
    cpi: r2(cpi),
    eacCpi: r2(eacCpi),
    eacPlanejado: r2(eacPlanejado) ?? eacPlanejado,
    eacCpiSpi: r2(eacCpiSpi),
    etc: r2(eac - ac),
    vac: r2(bac - eac),
    tcpi: r2(div(bac - ev, bac - ac)),
    percentualPlanejado: r2(div(pv * 100, bac)),
    percentualRealizado: r2(div(ev * 100, bac)),
  };
}

export interface PontoCurva { data: string; pv: number | null; ev: number | null; ac: number | null }

export interface CronogramaAgregado {
  /** a data em que o PV valia o EV de hoje */
  esData: string | null;
  /** tempo agregado e tempo real, em dias corridos desde o início */
  es: number | null;
  at: number;
  /** SV(t) em dias (negativo = atraso) e SPI(t) */
  svt: number | null;
  spit: number | null;
  /** término projetado: início + duração planejada / SPI(t) */
  terminoProjetado: string | null;
}

/**
 * Earned Schedule a partir da curva S (pontos em ordem de data). PV é
 * cumulativo; EV de hoje é o último EV conhecido até a data de status.
 */
export function cronogramaAgregado(curva: PontoCurva[], dataStatus: string, inicio: string, fimPlanejado: string): CronogramaAgregado {
  const t0 = dia(inicio), ds = dia(dataStatus), tf = dia(fimPlanejado);
  const at = Math.max(0, ds - t0);
  const pontos = curva.filter(p => p.pv !== null).map(p => ({ t: dia(p.data), pv: p.pv!, ev: p.ev }));
  const evHoje = [...curva].filter(p => p.ev !== null && dia(p.data) <= ds + 6).pop()?.ev ?? null;
  if (!pontos.length || evHoje === null) {
    return { esData: null, es: null, at, svt: null, spit: null, terminoProjetado: null };
  }
  // começa do zero no início do plano
  const serie = [{ t: t0, pv: 0 }, ...pontos.filter(p => p.t > t0)];
  let es: number | null = null;
  if (evHoje <= 0) es = 0;
  else {
    for (let k = 0; k < serie.length - 1; k++) {
      const a = serie[k], b = serie[k + 1];
      if (evHoje >= a.pv && evHoje <= b.pv) {
        es = b.pv === a.pv ? b.t - t0 : (a.t - t0) + (evHoje - a.pv) / (b.pv - a.pv) * (b.t - a.t);
        break;
      }
    }
    if (es === null) es = (serie[serie.length - 1].t - t0); // EV acima do PV final: terminou o planejado
  }
  const spit = at > 0 ? es / at : null;
  const duracao = Math.max(1, tf - t0);
  const termino = spit && spit > 0 ? t0 + Math.round(duracao / spit) : null;
  return {
    esData: iso(t0 + Math.round(es)),
    es: Math.round(es * 10) / 10,
    at,
    svt: Math.round((es - at) * 10) / 10,
    spit: spit === null ? null : Math.round(spit * 100) / 100,
    terminoProjetado: termino === null ? null : iso(termino as Dia),
  };
}

/** Faixa de leitura dos índices: ≥ 0,95 bom, ≥ 0,85 atenção, abaixo crítico. */
export function faixaIndice(x: number | null | undefined): 'nominal' | 'caution' | 'critical' | 'idle' {
  if (x === null || x === undefined || !Number.isFinite(x)) return 'idle';
  if (x >= 0.95) return 'nominal';
  if (x >= 0.85) return 'caution';
  return 'critical';
}
