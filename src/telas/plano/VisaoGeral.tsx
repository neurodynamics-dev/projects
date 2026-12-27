/* A visão geral do plano. O tempo se mede em sprints: primeiro a sprint
   atual (o que ela entregou e o que falta entregar até o fim dela), depois
   as entregas das últimas sprints, com a previsão de término pelo ritmo
   delas ao lado da do cronograma. Em seguida, os números que a gestão
   pergunta (progresso, término previsto contra a linha de base, marcos,
   caminho crítico), o valor agregado com o cronograma agregado (Earned
   Schedule), a curva S e o que pede atenção agora. As horas só aparecem
   no plano que as lança: sem elas, o valor agregado fica no prazo (SPI e
   SPI(t)), em porcentagem do trabalho planejado. */

import { useMemo } from 'react';
import {
  type Entrega, type PrevisaoRitmo, type ResumoSprint, type TarefaDoPlano, entregasPorSprint, MINIMO_HISTORICO,
  previsaoPorRitmo, resumoDaSprint, tarefasDoPlano,
} from '../../lib/acompanhamento';
import { useIndicadores, useSerieEvm } from '../../lib/consultas';
import { dataMedia, horas, indice, moeda, nomeCurto, num, pct } from '../../lib/formato';
import { type PlanoCalculado, TEXTO_CONFLITO } from '../../lib/plano';
import { useNome } from '../../lib/sessao';
import type { Indicadores, PontoSerie } from '../../lib/tipos';
import { type Dia, dia, hoje, iso } from '../../motor/datas';
import { cronogramaAgregado, faixaIndice } from '../../motor/evm';
import { type Cadencia, desvioDaLinhaDeBase, desvioEmSprints, periodoDaSprint, rotuloSprint, sprintDe, textoDiasUteis } from '../../motor/sprints';
import { Erro, Esqueleto, Estado, Item, Marca, Nota, Secao, type Tom, Widget } from '../../ui/blocos';
import { EstadoSaude } from '../../ui/comum';
import { BarrasSprint, CurvaS, type PontoCurvaS } from '../../ui/graficos';
import { Ic } from '../../ui/icones';
import { MdVista } from '../../ui/Markdown';
import { usePlanoAtual } from './contexto';

/** 'S32, 22 mar 2027': a sprint e o dia */
function sprintEData(c: Cadencia, data: string, ano: number) {
  return <><b>{rotuloSprint(sprintDe(c, dia(data)))}</b>, {dataMedia(data, ano)}</>;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export default function VisaoGeral() {
  const { id, dados, pc, codigo, gestor } = usePlanoAtual();
  const ind = useIndicadores(id);
  const serie = useSerieEvm(id);
  const ano = new Date().getFullYear();
  const p = dados.plano;
  // a data de status: o dia a que os números se referem (hoje, se o plano não tem)
  const ds = dia(p.data_status ?? iso(hoje()));
  const comHoras = p.lanca_horas || (ind.data?.horas_pendentes ?? 0) > 0;

  const acomp = useMemo(() => {
    const cad = pc.cadencia, atual = sprintDe(cad, ds);
    const tarefas = tarefasDoPlano(pc);
    const entregas = entregasPorSprint(cad, atual, tarefas);
    // a previsão usa as sprints fechadas do gráfico: a atual ainda não terminou
    const fechadas = entregas.filter(e => e.numero < atual);
    const restantes = tarefas.filter(t => !t.marco && !t.concluida).length;
    return {
      atual, tarefas, entregas, fechadas, restantes,
      resumo: resumoDaSprint(cad, ds, atual, tarefas),
      ritmo: previsaoPorRitmo(fechadas.map(e => e.entregues), restantes),
    };
  }, [pc, ds]);

  const atencao = useMemo(() => {
    const d = iso(ds);
    const r: { id: string; codigo: string; titulo: string; texto: string; tom: Tom }[] = [];
    for (const no of pc.arvore.lista) {
      const it = no.item.cartao;
      const c = pc.resultado.itens.get(it.id);
      if (!c || no.filhos.length) continue;
      if (it.status !== 'concluida' && c.prazo < d) {
        r.push({ id: it.id, codigo: it.codigo, titulo: it.titulo, tom: 'erro', texto: `Atrasada: o término era ${dataMedia(c.prazo, ano)}.` });
      } else if (c.atrasoLimite > 0) {
        r.push({ id: it.id, codigo: it.codigo, titulo: it.titulo, tom: 'erro', texto: `Passa ${textoDiasUteis(c.atrasoLimite)} da data-limite.` });
      }
      for (const k of c.conflitos) if (k !== 'limite') r.push({ id: it.id, codigo: it.codigo, titulo: it.titulo, tom: 'atencao', texto: TEXTO_CONFLITO[k] });
      if (it.status !== 'concluida' && it.inicio && it.inicio < d && !it.inicio_real && it.progresso === 0 && c.inicio < d) {
        r.push({ id: it.id, codigo: it.codigo, titulo: it.titulo, tom: 'atencao', texto: `Devia ter começado em ${dataMedia(c.inicio, ano)} e não tem início real.` });
      }
    }
    return r.slice(0, 12);
  }, [pc, ds, ano]);

  if (ind.isLoading) return <Esqueleto linhas={8} />;
  if (ind.isError) return <Erro erro={ind.error} tentar={() => ind.refetch()} />;
  const i = ind.data!;

  return (
    <>
      <Numeros i={i} ano={ano} fimCalculado={pc.resultado.fim} cad={pc.cadencia} diasSprint={pc.diasSprint} codigo={codigo} />

      <div className="n-objeto vg">
        <div>
          <SprintAtual r={acomp.resumo} tarefas={acomp.tarefas} pc={pc} ds={ds} codigo={codigo} ano={ano} />
          <RitmoEPrevisao entregas={acomp.entregas} fechadas={acomp.fechadas} atual={acomp.atual} restantes={acomp.restantes}
            ritmo={acomp.ritmo} pc={pc} i={i} ano={ano} />
          <ValorAgregado i={i} serie={serie.data ?? []} codigo={codigo} gestor={gestor} comHoras={p.lanca_horas} cad={pc.cadencia} ano={ano} />
        </div>

        <aside className="n-lateral">
          <Secao titulo="Pede atenção" acoes={atencao.length > 0 && <a href={`#/p/${codigo}/gantt`}>Cronograma</a>}>
            {atencao.length ? (
              <ul className="n-lista">
                {atencao.map((a, k) => (
                  <Item key={`${a.id}-${k}`} href={`#/t/${a.codigo}`} antes={<Marca tom={a.tom} />} titulo={a.titulo} sub={<><span className="n-cod">{a.codigo}</span> {a.texto}</>} />
                ))}
              </ul>
            ) : <p className="dim">Nada atrasado nem em conflito.</p>}
          </Secao>

          <Secao titulo="Próximos marcos">
            {i.proximos_marcos.length ? (
              <ul className="n-lista lista-marcos">
                {i.proximos_marcos.map(m => (
                  <Item key={m.id} href={`#/t/${m.codigo}`} antes={<Ic n="marco" />} titulo={m.titulo}
                    sub={<><span className="n-cod">{m.codigo}</span>{m.critica && <Estado tom="erro" marca="vencido" fraco>Crítico</Estado>}</>}
                    fim={<span className="lm-data" title={periodoDaSprint(pc.cadencia, sprintDe(pc.cadencia, dia(m.data)))}>{dataMedia(m.data, ano)}<small>{rotuloSprint(sprintDe(pc.cadencia, dia(m.data)))}</small></span>} />
                ))}
              </ul>
            ) : <p className="dim">Nenhum marco pela frente.</p>}
          </Secao>

          <Secao titulo="Saúde" acoes={<a href={`#/p/${codigo}/status`}>Relatórios</a>}>
            <EstadoSaude saude={p.saude} />
            <MdVista fonte={p.saude_texto} plano={codigo} vazio="Sem comentário de saúde. Escreva um no relatório de status." />
          </Secao>

          <Secao titulo={comHoras ? 'Riscos e horas' : 'Riscos'}>
            <dl className="n-pares">
              <div><dt><a href={`#/p/${codigo}/riscos`}>Riscos abertos</a></dt><dd>{i.riscos_abertos}{i.riscos_altos > 0 && <span className="t-erro tx"> {i.riscos_altos} {i.riscos_altos === 1 ? 'alto' : 'altos'}</span>}</dd></div>
              <div><dt>Problemas abertos</dt><dd>{i.problemas_abertos}</dd></div>
              <div><dt>Revisões vencidas</dt><dd>{i.revisoes_vencidas}</dd></div>
              {comHoras && <>
                <div><dt><a href={`#/p/${codigo}/horas`}>Horas lançadas</a></dt><dd>{horas(i.horas_lancadas)}</dd></div>
                <div><dt>Aprovadas</dt><dd>{horas(i.horas_aprovadas)}</dd></div>
                <div><dt>A aprovar</dt><dd>{horas(i.horas_pendentes)}</dd></div>
              </>}
            </dl>
          </Secao>
        </aside>
      </div>
    </>
  );
}

/** O andamento, com o véu até onde o plano chegou; o término contra a linha de base; o que segura a data. */
function Numeros({ i, ano, fimCalculado, cad, diasSprint, codigo }: { i: Indicadores; ano: number; fimCalculado: string | null; cad: Cadencia; diasSprint: number; codigo: string }) {
  const fim = fimCalculado ?? i.fim;
  // em dias corridos (o desvio da linha de base vem em dias úteis)
  const desvioAlvo = fim && i.fim_alvo ? dia(fim) - dia(i.fim_alvo) : null;
  return (
    <div className="n-mosaico">
      <Widget titulo="Andamento" n="visao" tom="ion" cols={6} grande veu={i.progresso / 100} valor={pct(i.progresso)} un="do trabalho feito"
        pe={<ul className="n-tipos">
          <li className="t-ok"><span><b>{i.concluidas}</b> de {plural(i.tarefas, 'tarefa', 'tarefas')}</span></li>
          <li className={i.atrasadas ? 't-erro' : undefined}><span>{i.atrasadas ? <><b>{i.atrasadas}</b> {i.atrasadas === 1 ? 'atrasada' : 'atrasadas'}</> : 'Nenhuma atrasada'}</span></li>
        </ul>} />
      <Widget titulo="Término previsto" n="plano" tom="retina" cols={3} valor={fim ? rotuloSprint(sprintDe(cad, dia(fim))) : 'Sem datas'} un={fim ? dataMedia(fim, ano) : undefined}
        pe={i.desvio_fim !== null ? (
          <span className={i.desvio_fim > 0 ? 't-erro tx' : 't-ok tx'} title={i.desvio_fim ? `${textoDiasUteis(Math.abs(i.desvio_fim))} ${i.desvio_fim > 0 ? 'depois' : 'antes'} da linha de base` : undefined}>
            {desvioDaLinhaDeBase(i.desvio_fim, diasSprint)}
          </span>
        ) : desvioAlvo !== null ? (
          <span className={desvioAlvo > 0 ? 't-erro tx' : 't-ok tx'}>
            {desvioAlvo > 0 ? `${desvioEmSprints(desvioAlvo, 7 * cad.semanas, false)} depois do fim desejado` : 'Dentro do fim desejado'}
          </span>
        ) : 'Sem linha de base'} />
      <Widget titulo="Caminho crítico" n="alerta" tom="impulso" cols={3} href={`#/p/${codigo}/gantt`} valor={i.criticas} un={i.criticas === 1 ? 'tarefa aberta sem folga' : 'tarefas abertas sem folga'}
        pe={<>Marcos: {i.marcos_concluidos} de {i.marcos}{i.marcos_atrasados ? <span className="t-erro tx">, {plural(i.marcos_atrasados, 'atrasado', 'atrasados')}</span> : ', nenhum atrasado'}</>} />
    </div>
  );
}

/* ---------------- a sprint atual ---------------- */

function Numero({ rotulo, valor, nota, tom }: { rotulo: string; valor: number; nota: string; tom?: Tom }) {
  return (
    <div className="n-metrica indice">
      <span className="rot">{rotulo}</span>
      <b className="val">{valor}</b>
      <small className={tom && `t-${tom} tx`}>{nota}</small>
    </div>
  );
}

function SprintAtual({ r, tarefas, pc, ds, codigo, ano }: { r: ResumoSprint; tarefas: TarefaDoPlano[]; pc: PlanoCalculado; ds: Dia; codigo: string; ano: number }) {
  const nome = useNome();
  const cad = pc.cadencia;
  const uteis = pc.calendario.contar(r.inicio, r.fim);
  const decorridos = pc.calendario.contar(r.inicio, Math.min(ds, r.fim));
  const prox = r.numero + 1;
  const aComecar = tarefas.filter(t => !t.marco && !t.concluida && !t.comecou && sprintDe(cad, t.inicio) === prox).length;
  const quem = (id: string) => { const it = pc.porId.get(id); return it?.responsavel ? nomeCurto(nome(it.responsavel)) : null; };
  const linha = (t: TarefaDoPlano, tom: Tom, texto: string) => {
    const q = quem(t.id);
    return <Item key={t.id} href={`#/t/${t.codigo}`} antes={<Marca tom={tom} n={tom === 'neutro' ? 'andamento2' : undefined} />} titulo={t.titulo}
      sub={<><span className="n-cod">{t.codigo}</span> {q}</>} fim={<span className={tom === 'erro' ? 't-erro tx' : undefined}>{texto}</span>} className="quebra" />;
  };
  return (
    <Secao titulo={`Sprint atual: ${rotuloSprint(r.numero)}`} acoes={<span className="n-ajuda">{periodoDaSprint(cad, r.numero)}, {uteis ? `dia útil ${decorridos} de ${uteis}` : 'sem dias úteis'}</span>}>
      {/* um traço por dia útil: cheio já foi, hachurado falta */}
      {uteis > 0 && <div className="n-partes vg-dias" aria-hidden="true">{Array.from({ length: uteis }, (_, k) => <i key={k} className={k < decorridos ? undefined : 'falta'} />)}</div>}
      <div className="n-metricas">
        <Numero rotulo="Entregues" valor={r.entregues.length} nota="nesta sprint" />
        <Numero rotulo="A entregar" valor={r.pendentes.length} tom={r.atrasadas.length ? 'erro' : undefined}
          nota={r.atrasadas.length ? plural(r.atrasadas.length, 'atrasada', 'atrasadas') : 'até o fim da sprint'} />
        <Numero rotulo="Em andamento" valor={r.emAndamento.length} nota="começaram e não terminaram" />
        <Numero rotulo="Marcos" valor={r.marcos.length} nota="nesta sprint" />
      </div>
      {r.pendentes.length > 0 ? (
        <>
          <h3>A entregar até o fim da sprint</h3>
          <ul className="n-lista">
            {r.pendentes.map(t => (t.fim < ds
              ? linha(t, 'erro', `Atrasada: o término era ${dataMedia(iso(t.fim), ano)}`)
              : linha(t, 'neutro', `Termina em ${dataMedia(iso(t.fim), ano)}`)))}
          </ul>
        </>
      ) : <p className="dim">Nada a entregar até o fim da sprint.</p>}
      {r.entregues.length > 0 && (
        <>
          <h3>Entregues nesta sprint</h3>
          <ul className="n-lista">
            {r.entregues.map(t => linha(t, 'ok', `Entregue em ${dataMedia(iso(t.entrega!), ano)}`))}
          </ul>
        </>
      )}
      <p className="n-ajuda vg-prox">
        A próxima, {rotuloSprint(prox)}, vai de {periodoDaSprint(cad, prox)}
        {aComecar ? ` e tem ${plural(aComecar, 'tarefa', 'tarefas')} para começar.` : '.'}
        {' '}<a href={`#/p/${codigo}/quadro`}>Abrir o quadro</a>
      </p>
    </Secao>
  );
}

/* ---------------- o ritmo e a previsão ---------------- */

function RitmoEPrevisao({ entregas, fechadas, atual, restantes, ritmo, pc, i, ano }: {
  entregas: Entrega[]; fechadas: Entrega[]; atual: number; restantes: number; ritmo: PrevisaoRitmo | null;
  pc: PlanoCalculado; i: Indicadores; ano: number;
}) {
  const cad = pc.cadencia;
  const barras = entregas.map(e => ({ numero: e.numero, valor: e.entregues, periodo: periodoDaSprint(cad, e.numero), andamento: e.numero === atual }));
  // a média é das sprints fechadas: com uma só, ou sem entrega, não é referência
  const soma = fechadas.reduce((t, e) => t + e.entregues, 0);
  const media = fechadas.length >= 2 && soma > 0 ? soma / fechadas.length : null;
  const nenhuma = entregas.every(e => e.entregues === 0);
  const fim = pc.resultado.fim ?? i.fim;
  const sCrono = fim ? sprintDe(cad, dia(fim)) : null;
  // a sprint atual conta como a primeira da simulação
  const s50 = ritmo && restantes ? atual + ritmo.p50 - 1 : null;
  const s85 = ritmo && restantes ? atual + ritmo.p85 - 1 : null;
  const de = fechadas.length ? rotuloSprint(fechadas[0].numero) : null, ate = fechadas.length ? rotuloSprint(fechadas[fechadas.length - 1].numero) : null;
  const semRitmo = fechadas.length < MINIMO_HISTORICO
    ? `Prever pelo ritmo pede ${MINIMO_HISTORICO} sprints fechadas desde o começo do plano; ${fechadas.length === 0 ? 'ainda não há nenhuma' : fechadas.length === 1 ? 'há 1' : `há ${fechadas.length}`}.`
    : 'Nenhuma entrega nas sprints fechadas do gráfico: ainda não há ritmo para prever.';
  return (
    <Secao titulo="Ritmo e previsão" acoes={<span className="n-ajuda">{restantes ? `${plural(restantes, 'tarefa aberta', 'tarefas abertas')} no plano` : 'Todas as tarefas entregues'}</span>}>
      {nenhuma ? (
        <p className="dim">
          Nenhuma tarefa entregue {entregas.length > 1 ? `de ${rotuloSprint(entregas[0].numero)} a ${rotuloSprint(atual)}` : `na ${rotuloSprint(atual)}`}:
          as entregas por sprint aparecem aqui a partir da primeira tarefa concluída.
        </p>
      ) : <BarrasSprint titulo="Entregas por sprint" unidade={['entrega', 'entregas']} barras={barras} media={media} />}
      <h3>Previsão de término</h3>
      <dl className="n-pares">
        <div><dt>Pelo cronograma</dt>
        <dd>{fim ? sprintEData(cad, fim, ano) : 'Sem datas'}</dd></div>
        <div><dt>Pelo ritmo das entregas</dt>
        <dd>
          {!restantes ? 'Nada a entregar' : ritmo && s50 !== null && s85 !== null ? (
            <><b>{rotuloSprint(s50)}</b> em metade das simulações; <b>{rotuloSprint(s85)}</b> com 85% de confiança</>
          ) : <span className="n-ajuda">{semRitmo}</span>}
        </dd></div>
        {i.fim_alvo && <><div><dt>Fim desejado</dt><dd>{sprintEData(cad, i.fim_alvo, ano)}</dd></div></>}
        {i.fim_linha_base && <><div><dt>Linha de base</dt><dd>{sprintEData(cad, i.fim_linha_base, ano)}</dd></div></>}
      </dl>
      {ritmo && s50 !== null && sCrono !== null && s50 > sCrono && (
        <Nota tom="atencao" className="vg-aviso">No ritmo das últimas sprints, o mais provável é terminar depois do cronograma: reveja o escopo ou o que está em andamento.</Nota>
      )}
      {ritmo && restantes > 0 && (
        <p className="n-ajuda">
          O ritmo sorteia, para cada sprint a partir da atual, as entregas de uma das sprints fechadas do gráfico ({de === ate ? de : `${de} a ${ate}`}),
          até cobrir as {restantes} tarefas abertas, em 2.000 simulações. Supõe tarefas de tamanho parecido; o cronograma considera a duração de cada uma.
        </p>
      )}
    </Secao>
  );
}

/* ---------------- o valor agregado ---------------- */

const TOM_FAIXA: Record<ReturnType<typeof faixaIndice>, { tom: Tom; texto: string }> = {
  nominal: { tom: 'ok', texto: 'Bom' }, caution: { tom: 'atencao', texto: 'Atenção' }, critical: { tom: 'erro', texto: 'Crítico' }, idle: { tom: 'neutro', texto: 'Sem dado' },
};

function Indice({ rotulo, valor, dica, faixa }: { rotulo: string; valor: number | null; dica: string; faixa?: ReturnType<typeof faixaIndice> }) {
  const f = TOM_FAIXA[faixa ?? faixaIndice(valor)];
  return (
    <div className="n-metrica indice" data-dica={dica}>
      <span className="rot">{rotulo}</span>
      <b className="val">{valor === null ? 'n/d' : indice(valor)}</b>
      <small><Estado tom={f.tom} fraco>{f.texto}</Estado></small>
    </div>
  );
}

/** TCPI: até 1 cabe no orçamento; até 1,1 pede esforço; acima disso é difícil de recuperar. */
function faixaTcpi(x: number | null): ReturnType<typeof faixaIndice> {
  if (x === null || !Number.isFinite(x)) return 'idle';
  return x <= 1 ? 'nominal' : x <= 1.1 ? 'caution' : 'critical';
}

function ValorAgregado({ i, serie, codigo, gestor, comHoras, cad, ano }: {
  i: Indicadores; serie: PontoSerie[]; codigo: string; gestor: boolean; comHoras: boolean; cad: Cadencia; ano: number;
}) {
  const e = i.evm;
  const es = useMemo(() => {
    const inicio = i.inicio_linha_base ?? i.inicio;
    const fim = i.fim_linha_base ?? i.fim;
    if (!inicio || !fim || !serie.length || !e.com_linha_base) return null;
    return cronogramaAgregado(serie.map(p => ({ data: p.data, pv: p.pv_h, ev: p.ev_h, ac: p.ac_h })), i.data_status, inicio, fim);
  }, [serie, i, e.com_linha_base]);

  // sem horas, o trabalho planejado é a régua: PV e EV em porcentagem do total (BAC)
  const bac = e.bac_h;
  const doTotal = (h: number | null) => (h === null || !(bac > 0) ? null : (h / bac) * 100);
  const pontos = useMemo(() => {
    const total = (h: number | null) => (h === null || !(bac > 0) ? null : (h / bac) * 100);
    return serie.map((p): PontoCurvaS => ({ data: p.data, valores: comHoras ? { pv: p.pv_h, ev: p.ev_h, ac: p.ac_h } : { pv: total(p.pv_h), ev: total(p.ev_h) } }));
  }, [serie, comHoras, bac]);

  if (!e.com_linha_base) {
    return (
      <Secao titulo="Valor agregado">
        <Nota tom="info" titulo="Sem linha de base"
          acao={gestor ? <a className="btn solid mini" href={`#/p/${codigo}/ajustes`}><Ic n="bandeira" />Gravar a linha de base</a> : undefined}>
          O valor agregado compara o feito com o planejado. Para isso o plano precisa de uma linha de base: a fotografia das datas e do trabalho aprovados.
        </Nota>
      </Secao>
    );
  }
  // SV(t) vem em dias corridos; a sprint tem 7 vezes as semanas dela
  const svt = es?.svt ?? null;
  const sinal = svt === null ? '' : svt > 0 ? '+' : svt < 0 ? '−' : '';
  const textoSvt = svt === null ? 'n/d'
    : `${desvioEmSprints(svt, 7 * cad.semanas)}${comHoras ? ` (${sinal}${num(Math.abs(svt), 1)} dias corridos)` : ''}`;
  const termino = es?.terminoProjetado ? sprintEData(cad, es.terminoProjetado, ano) : 'n/d';
  const svPontos = e.bac_h > 0 ? ((e.ev_h - e.pv_h) / e.bac_h) * 100 : null;
  return (
    <Secao titulo="Valor agregado" acoes={<span className="n-ajuda">{comHoras ? 'em horas' : 'pelo trabalho planejado'}, na data de status {dataMedia(i.data_status)}</span>}>
      {comHoras ? (
        <div className="n-metricas">
          <Indice rotulo="SPI" valor={e.spi} dica="Índice de desempenho de prazo: valor agregado sobre o planejado (EV/PV)." />
          <Indice rotulo="CPI" valor={e.cpi} dica="Índice de desempenho de custo, em horas: valor agregado sobre o realizado (EV/AC)." />
          <Indice rotulo="SPI(t)" valor={es?.spit ?? null} dica="Cronograma agregado: o tempo agregado sobre o tempo decorrido. Não volta a 1 no fim de um projeto atrasado." />
          <Indice rotulo="TCPI" valor={e.tcpi} faixa={faixaTcpi(e.tcpi)} dica="A eficiência que falta para terminar no orçamento: (BAC − EV)/(BAC − AC). Acima de 1, o resto precisa render mais do que rendeu até aqui." />
        </div>
      ) : (
        <div className="n-metricas">
          <Indice rotulo="SPI" valor={e.spi} dica="Índice de desempenho de prazo: o trabalho agregado sobre o planejado até a data de status (EV/PV)." />
          <Indice rotulo="SPI(t)" valor={es?.spit ?? null} dica="Cronograma agregado: o tempo agregado sobre o tempo decorrido. Não volta a 1 no fim de um projeto atrasado." />
        </div>
      )}
      <dl className="n-pares duas">
        {comHoras ? <>
          <div><dt>Orçamento no término (BAC)</dt><dd>{horas(e.bac_h, 0)}</dd></div>
          <div><dt>Planejado até hoje (PV)</dt><dd>{horas(e.pv_h, 0)}</dd></div>
          <div><dt>Agregado (EV)</dt><dd>{horas(e.ev_h, 0)}</dd></div>
          <div><dt>Realizado (AC)</dt><dd>{horas(e.ac_h, 0)}</dd></div>
          <div><dt>Variação de prazo (SV)</dt><dd className={e.sv_h < 0 ? 'neg' : undefined}>{horas(e.sv_h, 0)}</dd></div>
          <div><dt>Variação de custo (CV)</dt><dd className={e.cv_h < 0 ? 'neg' : undefined}>{horas(e.cv_h, 0)}</dd></div>
          <div><dt>Estimativa no término (EAC)</dt><dd>{horas(e.eac_h, 0)}</dd></div>
          <div><dt>Para terminar (ETC)</dt><dd>{horas(e.etc_h, 0)}</dd></div>
          <div><dt>Variação no término (VAC)</dt><dd className={e.vac_h < 0 ? 'neg' : undefined}>{horas(e.vac_h, 0)}</dd></div>
        </> : <>
          <div><dt>Planejado até hoje (PV)</dt><dd>{pct(doTotal(e.pv_h))} do trabalho</dd></div>
          <div><dt>Agregado (EV)</dt><dd>{pct(doTotal(e.ev_h))} do trabalho</dd></div>
          <div><dt>Variação de prazo (SV)</dt><dd className={(svPontos ?? 0) < 0 ? 'neg' : undefined}>{svPontos === null ? 'n/d' : `${svPontos > 0 ? '+' : ''}${num(svPontos, 0)} pontos percentuais`}</dd></div>
        </>}
        {es && <>
          <div><dt>Variação de prazo no tempo, SV(t)</dt><dd className={(svt ?? 0) < 0 ? 'neg' : undefined}>{textoSvt}</dd></div>
          <div><dt>Término projetado pelo SPI(t)</dt><dd>{termino}</dd></div>
        </>}
        {e.bac !== undefined && <>
          <div><dt>Orçamento (custo)</dt><dd>{moeda(e.bac, e.moeda)}</dd></div>
          <div><dt>Agregado (custo)</dt><dd>{moeda(e.ev, e.moeda)}</dd></div>
          {comHoras && <>
            <div><dt>Realizado (custo)</dt><dd>{moeda(e.ac, e.moeda)}</dd></div>
            <div><dt>CPI de custo</dt><dd>{e.cpi_custo == null ? 'n/d' : indice(e.cpi_custo)}</dd></div>
            <div><dt>Estimativa no término (custo)</dt><dd>{moeda(e.eac, e.moeda)}</dd></div>
          </>}
        </>}
      </dl>
      {pontos.length > 1 && (comHoras ? (
        <CurvaS titulo="Curva S (horas acumuladas)" unidade="h" dataStatus={i.data_status} pontos={pontos} formatar={v => num(v, 0)}
          series={[
            { chave: 'pv', rotulo: 'Planejado (PV)', cor: 1, tracejada: true },
            { chave: 'ev', rotulo: 'Agregado (EV)', cor: 2 },
            { chave: 'ac', rotulo: 'Realizado (AC)', cor: 3 },
          ]} />
      ) : e.bac_h > 0 && (
        <CurvaS titulo="Curva S (% do trabalho planejado)" unidade="%" dataStatus={i.data_status} pontos={pontos} formatar={v => num(v, 0)}
          series={[
            { chave: 'pv', rotulo: 'Planejado (PV)', cor: 1, tracejada: true },
            { chave: 'ev', rotulo: 'Agregado (EV)', cor: 2 },
          ]} />
      ))}
    </Secao>
  );
}
