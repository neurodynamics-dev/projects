/* A carga da equipe: o mapa de recursos de todos os planos (o Resource
   Usage do Project, o Team Planner do OpenProject), por sprint (o padrão),
   por semana ou por mês. Cada célula é o uso da capacidade: o alocado nas
   tarefas (ou o compromisso firmado nos engajamentos) sobre a capacidade
   sem as ausências. Por sprint, a medida é o FTE: as horas sobre as de uma
   pessoa em tempo integral na sprint (as horas de um FTE na semana, da
   Configuração, vezes as semanas da sprint); por semana e por mês, horas.
   A página de uma pessoa abre a carga plano a plano, a capacidade com o
   histórico, os engajamentos e as tarefas abertas. */

import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { acao } from '../lib/api';
import { chaves, useCapacidades, useCarga, useCarteira, useConfig, useEngajamentosDe, useMinhasTarefas, useNomeDoGrupo } from '../lib/consultas';
import { dataBr, dataCurta, dataMedia, horas, lerNumero, nomeMes, num, pct } from '../lib/formato';
import { useNome, useSessao } from '../lib/sessao';
import type { LinhaCarga } from '../lib/tipos';
import { dia, hoje, inicioMes, inicioSemana, iso, somarMeses } from '../motor/datas';
import { type Cadencia, cadenciaDe, fimDaSprint, inicioDaSprint, periodoDaSprint, rotuloSprint, sprintDe } from '../motor/sprints';
import { Avatar, Cab, Campo, Dialogo, Erro, Escolha, Esqueleto, Pill, STATUS_CARTAO, useAvisos, useConfirmar, Vazio } from '../ui/comum';
import { Ic } from '../ui/icones';
import { hCurta, MapaCalor, periodos } from '../ui/graficos';
import { CampoData } from './Tarefa';

type Passo = 'sprint' | 'semana' | 'mes';
type Medida = 'alocado' | 'engajado';

interface Soma { cap: number; aus: number; alocado: number; engajado: number; planos: Map<string, { alocado: number; engajado: number }> }

/** Junta as linhas de pj_carga por pessoa e período. */
function somar(linhas: LinhaCarga[]) {
  const m = new Map<string, Soma>();
  for (const r of linhas) {
    const k = `${r.registro}|${r.periodo}`;
    const x = m.get(k) ?? { cap: 0, aus: 0, alocado: 0, engajado: 0, planos: new Map() };
    if (!r.plano_id) { x.cap += Number(r.capacidade_h); x.aus += Number(r.ausente_h); }
    else {
      x.alocado += Number(r.alocado_h);
      x.engajado += Number(r.engajado_h);
      const p = x.planos.get(r.plano_codigo ?? '?') ?? { alocado: 0, engajado: 0 };
      p.alocado += Number(r.alocado_h); p.engajado += Number(r.engajado_h);
      x.planos.set(r.plano_codigo ?? '?', p);
    }
    m.set(k, x);
  }
  return m;
}

/** A janela: 6 sprints, 12 semanas ou 6 meses a partir de hoje, deslocada. */
function janela(passo: Passo, desloc: number, cad: Cadencia) {
  if (passo === 'sprint') {
    const n = sprintDe(cad, hoje()) + desloc * 6;
    return { de: iso(inicioDaSprint(cad, n)), ate: iso(fimDaSprint(cad, n + 5)) };
  }
  if (passo === 'mes') {
    const ini = somarMeses(inicioMes(hoje()), desloc * 6);
    return { de: iso(ini), ate: iso(somarMeses(ini, 6) - 1) };
  }
  const ini = inicioSemana(hoje()) + desloc * 7 * 12;
  return { de: iso(ini), ate: iso(ini + 12 * 7 - 1) };
}

/** Os períodos da janela: o primeiro dia de cada sprint, a segunda de cada semana ou o dia 1 de cada mês. */
function periodosDe(passo: Passo, de: string, ate: string, cad: Cadencia): string[] {
  if (passo !== 'sprint') return periodos(de, ate, passo);
  const r: string[] = [];
  for (let n = sprintDe(cad, dia(de)); inicioDaSprint(cad, n) <= dia(ate); n++) r.push(iso(inicioDaSprint(cad, n)));
  return r;
}

/** A medida da tela: a cadência da equipe e, por sprint, o FTE; por semana e por mês, as horas. */
function useMedida(passo: Passo) {
  const cfg = useConfig();
  return useMemo(() => {
    const cad = cadenciaDe(null, cfg.data);
    const hFte = Number(cfg.data?.horas_fte) || 40;
    // as horas de uma pessoa em tempo integral no período (a sprint)
    const base = hFte * cad.semanas;
    const fte = passo === 'sprint';
    return {
      cad, fte, hFte, pronta: !!cfg.data || cfg.isError,
      /** o valor curto, para a célula */
      curto: (h: number) => (fte ? num(h / base, 2) : hCurta(h)),
      /** com a unidade, para a dica e os totais */
      longo: (h: number) => (fte ? `${num(h / base, 2)} FTE` : horas(h)),
      /** por período, em média: '2,6 FTE' */
      media: (h: number, periodos: number) => (fte ? `${num(h / base / Math.max(1, periodos), 1)} FTE` : horas(h, 0)),
      rotulo: (p: string) => (passo === 'mes' ? `${nomeMes(Number(p.slice(5, 7)))} ${p.slice(2, 4)}` : passo === 'sprint' ? rotuloSprint(sprintDe(cad, dia(p))) : dataCurta(p).slice(0, 5)),
      /** o período por extenso, para a dica */
      extenso: (p: string) => (passo === 'mes' ? `${nomeMes(Number(p.slice(5, 7)))} ${p.slice(2, 4)}` : passo === 'sprint'
        ? `${rotuloSprint(sprintDe(cad, dia(p)))} (${periodoDaSprint(cad, sprintDe(cad, dia(p)))})` : `semana de ${dataBr(p)}`),
      /** o cabeçalho da coluna: na sprint, o número e o primeiro dia */
      cabecalho: (p: string) => (passo === 'sprint'
        ? <>{rotuloSprint(sprintDe(cad, dia(p)))} <span className="ca-col-dia">{dataCurta(p).slice(0, 5)}</span></>
        : passo === 'mes' ? `${nomeMes(Number(p.slice(5, 7)))} ${p.slice(2, 4)}` : dataCurta(p).slice(0, 5)),
    };
  }, [cfg.data, cfg.isError, passo]);
}

function Controles({ passo, setPasso, medida, setMedida, desloc, setDesloc, de, ate }: {
  passo: Passo; setPasso: (p: Passo) => void; medida: Medida; setMedida: (m: Medida) => void;
  desloc: number; setDesloc: (f: (d: number) => number) => void; de: string; ate: string;
}) {
  const passos = passo === 'mes' ? '6 meses' : passo === 'sprint' ? '6 sprints' : '12 semanas';
  return (
    <>
      <div className="seg" role="group" aria-label="Período">
        <button className={passo === 'sprint' ? 'on' : ''} aria-pressed={passo === 'sprint'} onClick={() => { setPasso('sprint'); setDesloc(() => 0); }}>Sprints</button>
        <button className={passo === 'semana' ? 'on' : ''} aria-pressed={passo === 'semana'} onClick={() => { setPasso('semana'); setDesloc(() => 0); }}>Semanas</button>
        <button className={passo === 'mes' ? 'on' : ''} aria-pressed={passo === 'mes'} onClick={() => { setPasso('mes'); setDesloc(() => 0); }}>Meses</button>
      </div>
      <div className="seg" role="group" aria-label="Medida">
        <button className={medida === 'alocado' ? 'on' : ''} aria-pressed={medida === 'alocado'} onClick={() => setMedida('alocado')} title="O trabalho das tarefas em que a pessoa está alocada">Alocado</button>
        <button className={medida === 'engajado' ? 'on' : ''} aria-pressed={medida === 'engajado'} onClick={() => setMedida('engajado')} title="O compromisso firmado nos engajamentos (FTE)">Engajado</button>
      </div>
      <button className="icbtn" aria-label={`${passos} antes`} onClick={() => setDesloc(d => d - 1)}><Ic n="esquerda" /></button>
      <span className="rc-periodo">{dataMedia(de)} a {dataMedia(ate)}</span>
      <button className="icbtn" aria-label={`${passos} depois`} onClick={() => setDesloc(d => d + 1)}><Ic n="direita" /></button>
      {desloc !== 0 && <button className="btn ghost mini" onClick={() => setDesloc(() => 0)}><Ic n="hoje" />Hoje</button>}
    </>
  );
}

export default function Carga({ registro }: { registro?: number }) {
  return registro ? <Pessoa registro={registro} /> : <Equipe />;
}

/* ---------------- a equipe ---------------- */

function Equipe() {
  const s = useSessao();
  const nome = useNome();
  const [passo, setPasso] = useState<Passo>('sprint');
  const [medida, setMedida] = useState<Medida>('alocado');
  const [desloc, setDesloc] = useState(0);
  const [grupo, setGrupo] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [soComCarga, setSoComCarga] = useState(false);
  const [ordem, setOrdem] = useState<'nome' | 'carga'>('nome');
  const u = useMedida(passo);
  const { de, ate } = janela(passo, desloc, u.cad);
  const q = useCarga(de, ate, passo, null, u.pronta);
  const colunas = useMemo(() => periodosDe(passo, de, ate, u.cad).map(p => ({ chave: p, p })), [de, ate, passo, u.cad]);
  const mapa = useMemo(() => somar(q.data ?? []), [q.data]);
  const valor = (x: Soma) => medida === 'alocado' ? x.alocado : x.engajado;

  const pessoas = useMemo(() => {
    const regs = [...new Set((q.data ?? []).map(r => r.registro))];
    const t = busca.trim().toLowerCase();
    const pico = new Map<number, number>();
    const carga = new Map<number, number>();
    for (const r of regs) {
      let mx = 0, tot = 0;
      for (const c of colunas) {
        const x = mapa.get(`${r}|${c.p}`);
        if (!x) continue;
        const cap = Math.max(0, x.cap - x.aus);
        const v = valor(x);
        tot += v;
        mx = Math.max(mx, cap > 0 ? v / cap : v > 0 ? 2 : 0);
      }
      pico.set(r, mx); carga.set(r, tot);
    }
    const lista = regs.filter(r => {
      const m = s.porRegistro.get(r);
      if (grupo && !(m?.grupos ?? []).includes(grupo)) return false;
      if (t && !nome(r).toLowerCase().includes(t)) return false;
      if (soComCarga && !(carga.get(r) ?? 0)) return false;
      return true;
    });
    lista.sort((a, b) => ordem === 'carga' ? (pico.get(b) ?? 0) - (pico.get(a) ?? 0) || nome(a).localeCompare(nome(b), 'pt-BR') : nome(a).localeCompare(nome(b), 'pt-BR'));
    return { lista, pico };
  }, [q.data, mapa, colunas, grupo, busca, soComCarga, ordem, medida, s.porRegistro, nome]);

  const resumo = useMemo(() => {
    let cap = 0, uso = 0, livre = 0;
    for (const r of pessoas.lista) {
      for (const c of colunas) {
        const x = mapa.get(`${r}|${c.p}`);
        if (!x) continue;
        const cp = Math.max(0, x.cap - x.aus);
        const v = valor(x);
        cap += cp; uso += v; livre += Math.max(0, cp - v);
      }
    }
    const acima = pessoas.lista.filter(r => (pessoas.pico.get(r) ?? 0) > 1.01).length;
    return { cap, uso, livre, acima };
  }, [pessoas, colunas, mapa, medida]);

  const nomeDoGrupo = useNomeDoGrupo();
  const opcoesGrupo = useMemo(() => s.grupos.filter(g => !g.reservado).map(g => ({ valor: g.nome as string | null, rotulo: nomeDoGrupo(g.id) }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR')), [s.grupos, nomeDoGrupo]);
  const unidade = passo === 'mes' ? 'mês' : passo === 'sprint' ? 'sprint' : 'semana';

  return (
    <>
      <Cab titulo="Carga da equipe" lead={<>A soma de todos os planos, pessoa a pessoa: quanto da capacidade de cada {unidade} já está tomado. A capacidade desconta feriados e, para quem pode ver, férias e afastamentos.</>} />
      <div className="ferramentas">
        <Controles {...{ passo, setPasso, medida, setMedida, desloc, setDesloc, de, ate }} />
      </div>
      <div className="ferramentas">
        <div className="busca"><Ic n="busca" /><input type="search" placeholder="Buscar pessoa" aria-label="Buscar pessoa" value={busca} onChange={e => setBusca(e.target.value)} /></div>
        <Escolha valor={grupo} opcoes={[{ valor: null, rotulo: 'Todos os grupos' }, ...opcoesGrupo]} onMudar={setGrupo} rotulo="Grupo" vazio="Todos os grupos" className="ca-grupo" />
        <button className={`chip${soComCarga ? ' on' : ''}`} aria-pressed={soComCarga} onClick={() => setSoComCarga(v => !v)}>Só com carga</button>
        <div className="seg" role="group" aria-label="Ordenar">
          <button className={ordem === 'nome' ? 'on' : ''} aria-pressed={ordem === 'nome'} onClick={() => setOrdem('nome')}>Por nome</button>
          <button className={ordem === 'carga' ? 'on' : ''} aria-pressed={ordem === 'carga'} onClick={() => setOrdem('carga')}>Mais carregados</button>
        </div>
        <span className="total">{pessoas.lista.length} {pessoas.lista.length === 1 ? 'pessoa' : 'pessoas'}</span>
      </div>

      {q.isError ? <Erro erro={q.error} tentar={() => q.refetch()} /> : q.isLoading || !u.pronta ? <Esqueleto linhas={10} /> : (
        <>
          <div className="metricas">
            <div className="metrica"><span className="rot">Uso da capacidade</span><span className="val">{resumo.cap > 0 ? pct(100 * resumo.uso / resumo.cap) : 'n/d'}</span>
              <span className="var">{u.fte ? `${u.media(resumo.uso, colunas.length)} de ${u.media(resumo.cap, colunas.length)} por sprint` : `${horas(resumo.uso, 0)} de ${horas(resumo.cap, 0)}`}</span></div>
            <div className="metrica"><span className="rot">Capacidade livre</span><span className="val">{u.media(resumo.livre, colunas.length)}</span>
              <span className="var">{u.fte ? 'por sprint, em média, somando quem tem folga' : 'no período, somando quem tem folga'}</span></div>
            <div className={`metrica${resumo.acima ? ' st-critical' : ''}`}><span className="rot">Acima da capacidade</span><span className="val">{resumo.acima}</span><span className="var">{resumo.acima === 1 ? 'pessoa' : 'pessoas'} em {passo === 'mes' ? 'algum mês' : passo === 'sprint' ? 'alguma sprint' : 'alguma semana'}</span></div>
          </div>
          {!pessoas.lista.length ? <Vazio icone="carga" titulo="Ninguém neste filtro" /> : (
            <MapaCalor titulo={`Carga por ${unidade} (${u.fte ? (medida === 'alocado' ? 'FTE alocado' : 'FTE engajado') : (medida === 'alocado' ? 'horas alocadas' : 'horas engajadas')} em todos os planos)`}
              linhas={pessoas.lista.map(r => ({ chave: String(r), registro: r }))} colunas={colunas}
              rotuloLinha={l => <a href={`#/pessoas/${l.registro}`} className="rc-pessoa"><Avatar registro={l.registro} tamanho={20} decorativo />{nome(l.registro)}</a>}
              rotuloColuna={c => u.cabecalho(c.p)}
              celula={(l, c) => {
                const x = mapa.get(`${l.registro}|${c.p}`);
                if (!x) return null;
                const cap = Math.max(0, x.cap - x.aus);
                const v = valor(x);
                if (v <= 0 && x.aus <= 0) return null;
                return {
                  razao: cap > 0 ? v / cap : v > 0 ? 2 : 0,
                  texto: v > 0 ? u.curto(v) : 'aus.',
                  dica: <>
                    <b>{nome(l.registro)}, {u.extenso(c.p)}</b>
                    <span>Capacidade: {u.longo(cap)}{u.fte ? ` (${horas(cap)})` : ''}{x.aus > 0 ? `; ${u.longo(x.aus)} de ausência` : ''}</span>
                    <span>Alocado: {u.longo(x.alocado)}; engajado: {u.longo(x.engajado)}</span>
                    {[...x.planos].filter(([, p]) => p.alocado > 0 || p.engajado > 0).map(([k, p]) => <span key={k}>{k}: {u.longo(medida === 'alocado' ? p.alocado : p.engajado)}</span>)}
                  </>,
                };
              }}
              totais={{
                rotulo: 'Equipe',
                valor: c => {
                  let cap = 0, v = 0;
                  for (const r of pessoas.lista) { const x = mapa.get(`${r}|${c.p}`); if (x) { cap += Math.max(0, x.cap - x.aus); v += valor(x); } }
                  return cap > 0 ? pct(100 * v / cap) : '';
                },
              }} />
          )}
        </>
      )}
    </>
  );
}

/* ---------------- uma pessoa ---------------- */

function Pessoa({ registro }: { registro: number }) {
  const nomeDoGrupo = useNomeDoGrupo();
  const s = useSessao();
  const nome = useNome();
  const m = s.porRegistro.get(registro);
  const [passo, setPasso] = useState<Passo>('sprint');
  const [medida, setMedida] = useState<Medida>('alocado');
  const [desloc, setDesloc] = useState(0);
  const u = useMedida(passo);
  const { de, ate } = janela(passo, desloc, u.cad);
  const q = useCarga(de, ate, passo, [registro], u.pronta);
  const carteira = useCarteira();
  const colunas = useMemo(() => periodosDe(passo, de, ate, u.cad).map(p => ({ chave: p, p })), [de, ate, passo, u.cad]);
  const planoPorCodigo = useMemo(() => new Map((carteira.data ?? []).map(e => [e.codigo, e])), [carteira.data]);

  const dadosPlanos = useMemo(() => {
    const cap = new Map<string, number>();
    const por = new Map<string, Map<string, { alocado: number; engajado: number }>>();
    for (const r of q.data ?? []) {
      if (!r.plano_id) { cap.set(r.periodo, (cap.get(r.periodo) ?? 0) + Number(r.capacidade_h) - Number(r.ausente_h)); continue; }
      const k = r.plano_codigo ?? '?';
      const mm = por.get(k) ?? new Map();
      const x = mm.get(r.periodo) ?? { alocado: 0, engajado: 0 };
      x.alocado += Number(r.alocado_h); x.engajado += Number(r.engajado_h);
      mm.set(r.periodo, x); por.set(k, mm);
    }
    return { cap, por };
  }, [q.data]);

  if (!m) return <Vazio icone="alerta" titulo="Pessoa não encontrada" texto={`Não há membro com o registro ${registro}.`}><a className="btn ghost mini" href="#/carga">Carga da equipe</a></Vazio>;

  const linhas = [{ chave: '__total', codigo: null as string | null }, ...[...dadosPlanos.por.keys()].sort().map(k => ({ chave: k, codigo: k as string | null }))];
  const v = (x: { alocado: number; engajado: number } | undefined) => !x ? 0 : medida === 'alocado' ? x.alocado : x.engajado;
  const totalDe = (p: string) => [...dadosPlanos.por.values()].reduce((t, mm) => t + v(mm.get(p)), 0);

  return (
    <>
      <Cab voltar={{ href: '#/carga', rotulo: 'Carga da equipe' }} titulo={<span className="ca-titulo"><Avatar registro={registro} tamanho={36} decorativo />{m.nome}</span>}
        meta={<>{m.cargo && <span>{m.cargo}</span>}{m.departamento && <span>{m.departamento}</span>}{(m.grupos ?? []).length > 0 && <span>{(m.grupos ?? []).map(nomeDoGrupo).join(', ')}</span>}</>} />
      <div className="ferramentas"><Controles {...{ passo, setPasso, medida, setMedida, desloc, setDesloc, de, ate }} /></div>
      {q.isError ? <Erro erro={q.error} tentar={() => q.refetch()} /> : q.isLoading || !u.pronta ? <Esqueleto linhas={4} /> : (
        <MapaCalor titulo={`Carga por plano (${u.fte ? (medida === 'alocado' ? 'FTE alocado' : 'FTE engajado') : (medida === 'alocado' ? 'horas alocadas' : 'horas engajadas')})`} rotuloCanto="Plano"
          linhas={linhas} colunas={colunas}
          rotuloLinha={l => l.codigo === null ? <b>Todos os planos</b> : planoPorCodigo.get(l.codigo)
            ? <a href={`#/p/${l.codigo}/recursos`}><span className="cod">{l.codigo}</span> {planoPorCodigo.get(l.codigo)!.nome}</a> : <span className="cod">{l.codigo}</span>}
          rotuloColuna={c => u.cabecalho(c.p)}
          celula={(l, c) => {
            const cap = Math.max(0, dadosPlanos.cap.get(c.p) ?? 0);
            const h = l.codigo === null ? totalDe(c.p) : v(dadosPlanos.por.get(l.codigo)?.get(c.p));
            if (h <= 0) return null;
            return {
              razao: cap > 0 ? h / cap : 2,
              texto: u.curto(h),
              dica: <>
                <b>{l.codigo ?? 'Todos os planos'}, {u.extenso(c.p)}</b>
                <span>{u.longo(h)} de {u.longo(cap)} de capacidade ({cap > 0 ? pct(100 * h / cap) : 'sem capacidade'})</span>
              </>,
            };
          }}
          totais={{ rotulo: 'Capacidade', valor: c => u.curto(Math.max(0, dadosPlanos.cap.get(c.p) ?? 0)) }} />
      )}
      <div className="ca-grade">
        <Capacidade registro={registro} />
        <EngajamentosDe registro={registro} />
      </div>
      <TarefasDe registro={registro} />
      <p className="mini">{registro === s.perfil.registro ? 'Esta é a sua página.' : `Registro ${registro}.`} {nome(registro)} aparece na carga de todos os planos em que está engajado ou alocado.</p>
    </>
  );
}

function Capacidade({ registro }: { registro: number }) {
  const s = useSessao();
  const q = useCapacidades();
  const cfg = useConfig();
  const qc = useQueryClient();
  const { avisar, falhou } = useAvisos();
  const { confirmar, elemento } = useConfirmar();
  const [editando, setEditando] = useState<{ desde: string | null; horas_semana: number; observacao: string | null } | null>(null);
  const pode = registro === s.perfil.registro || s.gestao;
  const hist = (q.data ?? []).filter(c => c.registro === registro).sort((a, b) => b.desde.localeCompare(a.desde));
  const hj = iso(hoje());
  const vigente = hist.find(c => c.desde <= hj);
  const padrao = cfg.data?.capacidade_padrao_h ?? 20;

  const excluir = async (desde: string) => {
    if (!await confirmar('Excluir esta capacidade?', `A capacidade a partir de ${dataBr(desde)} sai do histórico; vale a anterior (ou o padrão).`, { sim: 'Excluir', perigo: true })) return;
    try {
      await acao('pj_capacidade_salvar', { registro, desde, excluir: true });
      await Promise.all([qc.invalidateQueries({ queryKey: chaves.capacidades }), qc.invalidateQueries({ queryKey: ['carga'] })]);
      avisar('Capacidade excluída.');
    } catch (e) { falhou(e); }
  };

  return (
    <section className="painel">
      <div className="painel-cab">
        <h2>Capacidade</h2>
        {pode && <button className="btn ghost mini" onClick={() => setEditando({ desde: hj, horas_semana: vigente?.horas_semana ?? padrao, observacao: null })}><Ic n="mais" />Mudar</button>}
      </div>
      {q.isLoading ? <Esqueleto linhas={2} /> : q.isError ? <Erro erro={q.error} tentar={() => q.refetch()} /> : (
        <>
          <p className="ca-cap"><span className="val">{num(vigente?.horas_semana ?? padrao, 1)} h</span> por semana, {num((vigente?.horas_semana ?? padrao) / (Number(cfg.data?.horas_fte) || 40), 2)} FTE{!vigente && <span className="mini"> (o padrão da organização)</span>}</p>
          {hist.length > 0 && (
            <div className="tabela-rola"><table className="tabela">
              <thead><tr><th>Desde</th><th className="num">Horas por semana</th><th>Observação</th>{pode && <th><span className="sr">Ações</span></th>}</tr></thead>
              <tbody>
                {hist.map(c => (
                  <tr key={c.desde}>
                    <td>{dataBr(c.desde)}{c === vigente && <span className="mini"> (vigente)</span>}</td>
                    <td className="num">{num(c.horas_semana, 1)}</td>
                    <td>{c.observacao ?? ''}</td>
                    {pode && (
                      <td className="acoes">
                        <button className="icbtn sm" aria-label={`Editar a capacidade de ${dataBr(c.desde)}`} onClick={() => setEditando({ ...c })}><Ic n="editar" /></button>
                        <button className="icbtn sm" aria-label={`Excluir a capacidade de ${dataBr(c.desde)}`} onClick={() => void excluir(c.desde)}><Ic n="lixo" /></button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
          <p className="mini">A capacidade conta 5 dias por semana; feriados e ausências saem dela na carga.</p>
        </>
      )}
      {editando && <EditorCapacidade registro={registro} inicial={editando} onFechar={() => setEditando(null)} />}
      {elemento}
    </section>
  );
}

function EditorCapacidade({ registro, inicial, onFechar }: { registro: number; inicial: { desde: string | null; horas_semana: number; observacao: string | null }; onFechar: () => void }) {
  const qc = useQueryClient();
  const { avisar, falhou } = useAvisos();
  const [desde, setDesde] = useState<string | null>(inicial.desde);
  const [h, setH] = useState(num(inicial.horas_semana, 1));
  const [obs, setObs] = useState(inicial.observacao ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const salvar = async () => {
    const n = lerNumero(h);
    if (!desde) { setErro('Escolha a data a partir da qual vale.'); return; }
    if (n === null || n < 0 || n > 80) { setErro('As horas por semana vão de 0 a 80.'); return; }
    setOcupado(true);
    try {
      await acao('pj_capacidade_salvar', { registro, desde, horas_semana: n, observacao: obs });
      await Promise.all([qc.invalidateQueries({ queryKey: chaves.capacidades }), qc.invalidateQueries({ queryKey: ['carga'] })]);
      avisar('Capacidade salva.');
      onFechar();
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };
  return (
    <Dialogo aberto onFechar={onFechar} titulo="Capacidade"
      rodape={<><button className="btn ghost" onClick={onFechar}>Cancelar</button><button className="btn claro" disabled={ocupado} onClick={() => void salvar()}>{ocupado ? 'Salvando' : 'Salvar'}</button></>}>
      <div className="form-grade">
        <Campo rotulo="A partir de" htmlFor="cap-desde"><CampoData id="cap-desde" valor={desde} onMudar={setDesde} /></Campo>
        <Campo rotulo="Horas por semana" htmlFor="cap-h" ajuda="Meio período: 20. Sem horas no Projects: 0."><input id="cap-h" inputMode="decimal" value={h} onChange={e => setH(e.target.value)} /></Campo>
      </div>
      <Campo rotulo="Observação" htmlFor="cap-obs"><input id="cap-obs" value={obs} onChange={e => setObs(e.target.value)} placeholder="Por exemplo: estágio de 30 horas" /></Campo>
      {erro && <p className="erro-tx">{erro}</p>}
    </Dialogo>
  );
}

function EngajamentosDe({ registro }: { registro: number }) {
  const q = useEngajamentosDe(registro);
  const carteira = useCarteira();
  const planoDe = useMemo(() => new Map((carteira.data ?? []).filter(e => e.plano_id).map(e => [e.plano_id!, e])), [carteira.data]);
  const hj = iso(hoje());
  const lista = (q.data ?? []).filter(e => e.fim >= hj);
  const passados = (q.data ?? []).length - lista.length;
  return (
    <section className="painel">
      <div className="painel-cab"><h2>Engajamentos</h2><span className="mini">vigentes e futuros{passados ? `; ${passados} encerrados` : ''}</span></div>
      {q.isLoading ? <Esqueleto linhas={2} /> : q.isError ? <Erro erro={q.error} tentar={() => q.refetch()} /> : !lista.length ? (
        <p className="mini">Nenhum engajamento em curso. Quem gere um plano engaja as pessoas na aba Recursos.</p>
      ) : (
        <div className="tabela-rola"><table className="tabela">
          <thead><tr><th>Plano</th><th>Papel</th><th>Período</th><th className="num">FTE</th><th>Estado</th></tr></thead>
          <tbody>
            {lista.map(e => {
              const p = planoDe.get(e.plano_id);
              return (
                <tr key={e.id}>
                  <td>{p ? <a href={`#/p/${p.codigo}/recursos`}><span className="cod">{p.codigo}</span> {p.nome}</a> : 'Plano'}</td>
                  <td>{e.papel ?? ''}</td>
                  <td>{dataBr(e.inicio)} a {dataBr(e.fim)}</td>
                  <td className="num">{num(Number(e.fte), 2)}</td>
                  <td>{e.estado === 'confirmado' ? <Pill tom="nominal">Confirmado</Pill> : <Pill tom="caution">Proposto</Pill>}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      )}
    </section>
  );
}

function TarefasDe({ registro }: { registro: number }) {
  const q = useMinhasTarefas(registro, false);
  const hj = iso(hoje());
  const lista = q.data ?? [];
  return (
    <section className="painel">
      <div className="painel-cab"><h2>Tarefas abertas</h2><span className="mini">{lista.length ? `${lista.length} no total, as que você pode ver` : ''}</span></div>
      {q.isLoading ? <Esqueleto linhas={3} /> : q.isError ? <Erro erro={q.error} tentar={() => q.refetch()} /> : !lista.length ? <p className="mini">Nenhuma tarefa aberta visível para você.</p> : (
        <div className="tabela-rola"><table className="tabela trabalho">
          <thead><tr><th>Código</th><th>Tarefa</th><th>Status</th><th>Prazo</th></tr></thead>
          <tbody>
            {lista.slice(0, 15).map(c => (
              <tr key={c.id}>
                <td className="reg">{c.codigo}</td>
                <td className="nome"><a href={`#/t/${c.codigo}`}>{c.titulo}</a>{c.item?.critica && <span className="qd-critica" title="No caminho crítico do plano">Crítica</span>}</td>
                <td>{STATUS_CARTAO[c.status]}</td>
                <td className={c.prazo && c.prazo < hj ? 'atrasado' : undefined}>{c.prazo ? dataBr(c.prazo) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </section>
  );
}
