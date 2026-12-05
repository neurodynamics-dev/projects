/* A visão geral do plano: os números que a gestão pergunta (progresso,
   término previsto contra a linha de base, marcos, caminho crítico), o
   valor agregado com o cronograma agregado (Earned Schedule), a curva S
   e o que pede atenção agora. */

import { useMemo } from 'react';
import { useIndicadores, useSerieEvm } from '../../lib/consultas';
import { dataMedia, dias, horas, indice, moeda, num, pct } from '../../lib/formato';
import { TEXTO_CONFLITO } from '../../lib/plano';
import type { Indicadores } from '../../lib/tipos';
import { dia, hoje, iso } from '../../motor/datas';
import { cronogramaAgregado, faixaIndice } from '../../motor/evm';
import { Alerta, Barra, Erro, Esqueleto, PillSaude, type Tom } from '../../ui/comum';
import { CurvaS } from '../../ui/graficos';
import { Ic } from '../../ui/icones';
import { MdVista } from '../../ui/Markdown';
import { usePlanoAtual } from './contexto';

export default function VisaoGeral() {
  const { id, dados, pc, codigo, gestor } = usePlanoAtual();
  const ind = useIndicadores(id);
  const serie = useSerieEvm(id);
  const ano = new Date().getFullYear();
  const p = dados.plano;

  const atencao = useMemo(() => {
    const ds = p.data_status ?? iso(hoje());
    const r: { id: string; codigo: string; titulo: string; texto: string; tom: Tom }[] = [];
    for (const no of pc.arvore.lista) {
      const it = no.item.cartao;
      const c = pc.resultado.itens.get(it.id);
      if (!c || no.filhos.length) continue;
      if (it.status !== 'concluida' && c.prazo < ds) {
        r.push({ id: it.id, codigo: it.codigo, titulo: it.titulo, tom: 'critical', texto: `Atrasada: o término era ${dataMedia(c.prazo, ano)}.` });
      } else if (c.atrasoLimite > 0) {
        r.push({ id: it.id, codigo: it.codigo, titulo: it.titulo, tom: 'critical', texto: `Passa ${dias(c.atrasoLimite)} da data-limite.` });
      }
      for (const k of c.conflitos) if (k !== 'limite') r.push({ id: it.id, codigo: it.codigo, titulo: it.titulo, tom: 'caution', texto: TEXTO_CONFLITO[k] });
      if (it.status !== 'concluida' && it.inicio && it.inicio < ds && !it.inicio_real && it.progresso === 0 && c.inicio < ds) {
        r.push({ id: it.id, codigo: it.codigo, titulo: it.titulo, tom: 'caution', texto: `Devia ter começado em ${dataMedia(c.inicio, ano)} e não tem início real.` });
      }
    }
    return r.slice(0, 12);
  }, [pc, p.data_status, ano]);

  if (ind.isLoading) return <Esqueleto linhas={8} />;
  if (ind.isError) return <Erro erro={ind.error} tentar={() => ind.refetch()} />;
  const i = ind.data!;

  return (
    <div className="vg">
      <Metricas i={i} ano={ano} fimCalculado={pc.resultado.fim} />

      <div className="vg-grade">
        <section className="vg-principal">
          <ValorAgregado i={i} serie={serie.data ?? []} codigo={codigo} gestor={gestor} />
        </section>

        <aside className="vg-lado">
          <section className="painel">
            <div className="painel-cab"><h2>Saúde</h2><a className="btn ghost mini" href={`#/p/${codigo}/status`}>Relatórios</a></div>
            <PillSaude saude={p.saude} />
            <MdVista fonte={p.saude_texto} plano={codigo} vazio="Sem comentário de saúde. Escreva um no relatório de status." />
          </section>

          <section className="painel">
            <div className="painel-cab"><h2>Próximos marcos</h2></div>
            {i.proximos_marcos.length ? (
              <ul className="lista-marcos">
                {i.proximos_marcos.map(m => (
                  <li key={m.id}>
                    <span className="lm-data">{dataMedia(m.data, ano)}</span>
                    <a href={`#/t/${m.codigo}`}><span className="cod">{m.codigo}</span> {m.titulo}</a>
                    {m.critica && <span className="pill st-critical"><span className="dt" aria-hidden="true" />Crítico</span>}
                  </li>
                ))}
              </ul>
            ) : <p className="mini">Nenhum marco pela frente.</p>}
          </section>

          <section className="painel">
            <div className="painel-cab"><h2>Pede atenção</h2>{atencao.length > 0 && <a className="btn ghost mini" href={`#/p/${codigo}/gantt`}>Cronograma</a>}</div>
            {atencao.length ? (
              <ul className="lista-atencao">
                {atencao.map((a, k) => (
                  <li key={`${a.id}-${k}`} className={`st-${a.tom}`}>
                    <span className="dt" aria-hidden="true" />
                    <div><a href={`#/t/${a.codigo}`}><span className="cod">{a.codigo}</span> {a.titulo}</a><p>{a.texto}</p></div>
                  </li>
                ))}
              </ul>
            ) : <p className="mini">Nada atrasado nem em conflito.</p>}
          </section>

          <section className="painel">
            <div className="painel-cab"><h2>Riscos e horas</h2></div>
            <dl className="spec">
              <dt><a href={`#/p/${codigo}/riscos`}>Riscos abertos</a></dt><dd>{i.riscos_abertos}{i.riscos_altos > 0 && <span className="vg-nota st-critical"> {i.riscos_altos} {i.riscos_altos === 1 ? 'alto' : 'altos'}</span>}</dd>
              <dt>Problemas abertos</dt><dd>{i.problemas_abertos}</dd>
              <dt>Revisões vencidas</dt><dd>{i.revisoes_vencidas}</dd>
              <dt><a href={`#/p/${codigo}/horas`}>Horas lançadas</a></dt><dd>{horas(i.horas_lancadas)}</dd>
              <dt>Aprovadas</dt><dd>{horas(i.horas_aprovadas)}</dd>
              <dt>A aprovar</dt><dd>{horas(i.horas_pendentes)}</dd>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Metricas({ i, ano, fimCalculado }: { i: Indicadores; ano: number; fimCalculado: string | null }) {
  const fim = fimCalculado ?? i.fim;
  const desvioAlvo = fim && i.fim_alvo ? dia(fim) - dia(i.fim_alvo) : null;
  return (
    <div className="metricas">
      <div className="metrica">
        <span className="rot">Progresso</span>
        <span className="val">{pct(i.progresso)}</span>
        <Barra valor={i.progresso} />
      </div>
      <div className="metrica">
        <span className="rot">Término previsto</span>
        <span className="val">{fim ? dataMedia(fim, ano) : 'Sem datas'}</span>
        {i.desvio_fim !== null ? (
          <span className={`var ${i.desvio_fim > 0 ? 'st-critical' : 'st-nominal'}`}>
            {i.desvio_fim === 0 ? 'Na linha de base' : `${i.desvio_fim > 0 ? '+' : ''}${dias(i.desvio_fim)} da linha de base`}
          </span>
        ) : desvioAlvo !== null ? (
          <span className={`var ${desvioAlvo > 0 ? 'st-critical' : 'st-nominal'}`}>
            {desvioAlvo > 0 ? `${dias(desvioAlvo)} depois do fim desejado` : 'Dentro do fim desejado'}
          </span>
        ) : <span className="var">Sem linha de base</span>}
      </div>
      <div className="metrica">
        <span className="rot">Tarefas concluídas</span>
        <span className="val">{i.concluidas} <small>de {i.tarefas}</small></span>
        <span className={`var${i.atrasadas ? ' st-critical' : ''}`}>{i.atrasadas ? `${i.atrasadas} ${i.atrasadas === 1 ? 'atrasada' : 'atrasadas'}` : 'Nenhuma atrasada'}</span>
      </div>
      <div className="metrica">
        <span className="rot">Marcos</span>
        <span className="val">{i.marcos_concluidos} <small>de {i.marcos}</small></span>
        <span className={`var${i.marcos_atrasados ? ' st-critical' : ''}`}>{i.marcos_atrasados ? `${i.marcos_atrasados} ${i.marcos_atrasados === 1 ? 'atrasado' : 'atrasados'}` : 'Nenhum atrasado'}</span>
      </div>
      <div className="metrica">
        <span className="rot">Caminho crítico</span>
        <span className="val">{i.criticas}</span>
        <span className="var">{i.criticas === 1 ? 'tarefa aberta sem folga' : 'tarefas abertas sem folga'}</span>
      </div>
    </div>
  );
}

function Indice({ rotulo, valor, dica, faixa }: { rotulo: string; valor: number | null; dica: string; faixa?: ReturnType<typeof faixaIndice> }) {
  const f = faixa ?? faixaIndice(valor);
  return (
    <div className={`indice st-${f}`} title={dica}>
      <span className="rot">{rotulo}</span>
      <span className="val">{valor === null ? 'n/d' : indice(valor)}</span>
      <span className="var"><span className="dt" aria-hidden="true" />{f === 'nominal' ? 'Bom' : f === 'caution' ? 'Atenção' : f === 'critical' ? 'Crítico' : 'Sem dado'}</span>
    </div>
  );
}

/** TCPI: até 1 cabe no orçamento; até 1,1 pede esforço; acima disso é difícil de recuperar. */
function faixaTcpi(x: number | null): ReturnType<typeof faixaIndice> {
  if (x === null || !Number.isFinite(x)) return 'idle';
  return x <= 1 ? 'nominal' : x <= 1.1 ? 'caution' : 'critical';
}

function ValorAgregado({ i, serie, codigo, gestor }: { i: Indicadores; serie: { data: string; pv_h: number; ev_h: number | null; ac_h: number | null; pv: number | null; ev: number | null; ac: number | null }[]; codigo: string; gestor: boolean }) {
  const e = i.evm;
  const es = useMemo(() => {
    const inicio = i.inicio_linha_base ?? i.inicio;
    const fim = i.fim_linha_base ?? i.fim;
    if (!inicio || !fim || !serie.length || !e.com_linha_base) return null;
    return cronogramaAgregado(serie.map(p => ({ data: p.data, pv: p.pv_h, ev: p.ev_h, ac: p.ac_h })), i.data_status, inicio, fim);
  }, [serie, i, e.com_linha_base]);

  const pontos = useMemo(() => serie.map(p => ({ data: p.data, valores: { pv: p.pv_h, ev: p.ev_h, ac: p.ac_h } })), [serie]);

  if (!e.com_linha_base) {
    return (
      <section className="painel">
        <div className="painel-cab"><h2>Valor agregado</h2></div>
        <Alerta tom="signal" titulo="Sem linha de base"
          acao={gestor ? <a className="btn claro mini" href={`#/p/${codigo}/ajustes`}><Ic n="bandeira" />Gravar a linha de base</a> : undefined}>
          O valor agregado compara o feito com o planejado. Para isso o plano precisa de uma linha de base: a fotografia das datas e do trabalho aprovados.
        </Alerta>
      </section>
    );
  }
  return (
    <section className="painel">
      <div className="painel-cab"><h2>Valor agregado</h2><span className="mini">em horas, na data de status {dataMedia(i.data_status)}</span></div>
      <div className="indices">
        <Indice rotulo="SPI" valor={e.spi} dica="Índice de desempenho de prazo: valor agregado sobre o planejado (EV/PV)." />
        <Indice rotulo="CPI" valor={e.cpi} dica="Índice de desempenho de custo, em horas: valor agregado sobre o realizado (EV/AC)." />
        <Indice rotulo="SPI(t)" valor={es?.spit ?? null} dica="Cronograma agregado: o tempo agregado sobre o tempo decorrido. Não volta a 1 no fim de um projeto atrasado." />
        <Indice rotulo="TCPI" valor={e.tcpi} faixa={faixaTcpi(e.tcpi)} dica="A eficiência que falta para terminar no orçamento: (BAC − EV)/(BAC − AC). Acima de 1, o resto precisa render mais do que rendeu até aqui." />
      </div>
      <dl className="spec spec-evm">
        <dt>Orçamento no término (BAC)</dt><dd>{horas(e.bac_h, 0)}</dd>
        <dt>Planejado até hoje (PV)</dt><dd>{horas(e.pv_h, 0)}</dd>
        <dt>Agregado (EV)</dt><dd>{horas(e.ev_h, 0)}</dd>
        <dt>Realizado (AC)</dt><dd>{horas(e.ac_h, 0)}</dd>
        <dt>Variação de prazo (SV)</dt><dd className={e.sv_h < 0 ? 'neg' : undefined}>{horas(e.sv_h, 0)}</dd>
        <dt>Variação de custo (CV)</dt><dd className={e.cv_h < 0 ? 'neg' : undefined}>{horas(e.cv_h, 0)}</dd>
        <dt>Estimativa no término (EAC)</dt><dd>{horas(e.eac_h, 0)}</dd>
        <dt>Para terminar (ETC)</dt><dd>{horas(e.etc_h, 0)}</dd>
        <dt>Variação no término (VAC)</dt><dd className={e.vac_h < 0 ? 'neg' : undefined}>{horas(e.vac_h, 0)}</dd>
        {es && <>
          <dt>Variação de prazo no tempo, SV(t)</dt><dd className={(es.svt ?? 0) < 0 ? 'neg' : undefined}>{es.svt === null ? 'n/d' : `${num(es.svt, 1)} dias corridos`}</dd>
          <dt>Término projetado pelo SPI(t)</dt><dd>{es.terminoProjetado ? dataMedia(es.terminoProjetado) : 'n/d'}</dd>
        </>}
        {e.bac !== undefined && <>
          <dt>Orçamento (custo)</dt><dd>{moeda(e.bac, e.moeda)}</dd>
          <dt>Agregado (custo)</dt><dd>{moeda(e.ev, e.moeda)}</dd>
          <dt>Realizado (custo)</dt><dd>{moeda(e.ac, e.moeda)}</dd>
          <dt>CPI de custo</dt><dd>{e.cpi_custo == null ? 'n/d' : indice(e.cpi_custo)}</dd>
          <dt>Estimativa no término (custo)</dt><dd>{moeda(e.eac, e.moeda)}</dd>
        </>}
      </dl>
      {pontos.length > 1 && (
        <CurvaS titulo="Curva S (horas acumuladas)" unidade="h" dataStatus={i.data_status} pontos={pontos} formatar={v => num(v, 0)}
          series={[
            { chave: 'pv', rotulo: 'Planejado (PV)', cor: 1, tracejada: true },
            { chave: 'ev', rotulo: 'Agregado (EV)', cor: 2 },
            { chave: 'ac', rotulo: 'Realizado (AC)', cor: 3 },
          ]} />
      )}
    </section>
  );
}
