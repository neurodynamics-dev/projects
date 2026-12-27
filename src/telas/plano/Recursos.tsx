/* Os recursos do plano: a distribuição de FTE por sprint (quem está no
   projeto, de quando a quando, com quanto do tempo), a carga de cada
   pessoa por sprint somando todos os planos e o nivelamento (atrasar
   tarefas até a carga caber na capacidade, como o "Nivelar recursos" do
   MS Project). A distribuição segue as sprints do plano; a carga, que
   soma os planos, as da equipe. */

import { useMemo, useState } from 'react';
import { acao } from '../../lib/api';
import { useCarga } from '../../lib/consultas';
import { dataBr, dataCurta, dataMedia, dias, horas, lerNumero, num } from '../../lib/formato';
import { ativoNaEquipe, useNome, useSessao } from '../../lib/sessao';
import type { Engajamento } from '../../lib/tipos';
import { type Dia, dia, hoje, iso } from '../../motor/datas';
import { cargaDoPlano, nivelar, PESO_PRIORIDADE } from '../../motor/recursos';
import { Campo, Erro, Escolha, Esqueleto, Estado, Janela, Retrato, Vazio } from '../../ui/blocos';
import { confirmar, useAvisos } from '../../ui/comum';
import { type Cadencia, cadenciaDe, fimDaSprint, inicioDaSprint, periodoDaSprint, rotuloSprint, sprintDe } from '../../motor/sprints';
import { MapaCalor } from '../../ui/graficos';
import { Ic } from '../../ui/icones';
import { CampoData } from '../Tarefa';
import { usePlanoAtual } from './contexto';

type Aba = 'equipe' | 'carga' | 'nivelar';

export default function Recursos() {
  const [aba, setAba] = useState<Aba>('equipe');
  return (
    <div className="rc">
      <div className="n-secoes" role="tablist" aria-label="Recursos">
        {([['equipe', 'Equipe e FTE'], ['carga', 'Carga das pessoas'], ['nivelar', 'Nivelamento']] as [Aba, string][]).map(([k, r]) => (
          <button key={k} role="tab" aria-selected={aba === k} className={aba === k ? 'on' : ''} onClick={() => setAba(k)}>{r}</button>
        ))}
      </div>
      {aba === 'equipe' && <Equipe />}
      {aba === 'carga' && <CargaDoPlano />}
      {aba === 'nivelar' && <Nivelamento />}
    </div>
  );
}

/** A coluna da sprint: o número e, embaixo, o primeiro dia. */
function cabecalhoSprint(c: Cadencia, n: number) {
  return <>{rotuloSprint(n)} <span className="ca-col-dia">{dataCurta(iso(inicioDaSprint(c, n))).slice(0, 5)}</span></>;
}

/* ---------------- equipe e FTE ---------------- */

function Equipe() {
  const { dados, pc, gestor, recarregar } = usePlanoAtual();
  const nome = useNome();
  const { avisar, falhou } = useAvisos();
  const [editando, setEditando] = useState<Engajamento | 'novo' | null>(null);
  const horasFte = dados.config?.horas_fte ?? 40;

  // as sprints do plano (ou dos engajamentos, se forem além), na cadência do plano
  const sprints = useMemo(() => {
    let a = pc.resultado.inicio ?? pc.inicioProjeto, b = pc.resultado.fim ?? a;
    for (const e of dados.engajamentos) { if (e.inicio < a) a = e.inicio; if (e.fim > b) b = e.fim; }
    const r: number[] = [];
    for (let n = sprintDe(pc.cadencia, dia(a)); n <= sprintDe(pc.cadencia, dia(b)) && r.length < 60; n++) r.push(n);
    return r;
  }, [pc, dados.engajamentos]);

  // FTE engajado e FTE alocado em tarefas, por pessoa e sprint (sobre os dias úteis da sprint)
  const tabela = useMemo(() => {
    const cal = pc.calendario, cad = pc.cadencia;
    const carga = cargaDoPlano(pc.resultado, pc.alocacoes, pc.horasDia);
    const pessoas = new Set<number>([...dados.engajamentos.map(e => e.registro), ...carga.keys()]);
    const eng = new Map<string, number>(), alo = new Map<string, number>();
    const uteis = new Map<number, number>();
    for (const n of sprints) uteis.set(n, Math.max(1, cal.contar(inicioDaSprint(cad, n), fimDaSprint(cad, n))));
    for (const e of dados.engajamentos) {
      for (const n of sprints) {
        const de = Math.max(inicioDaSprint(cad, n), dia(e.inicio)), ate = Math.min(fimDaSprint(cad, n), dia(e.fim));
        if (ate < de) continue;
        const k = `${e.registro}|${n}`;
        eng.set(k, (eng.get(k) ?? 0) + Number(e.fte) * cal.contar(de, ate) / uteis.get(n)!);
      }
    }
    for (const [reg, porDia] of carga) {
      for (const [d, h] of porDia) {
        const k = `${reg}|${sprintDe(cad, d)}`;
        alo.set(k, (alo.get(k) ?? 0) + h);
      }
    }
    for (const [k, h] of alo) { const n = Number(k.split('|')[1]); alo.set(k, h / (pc.horasDia * (uteis.get(n) ?? pc.diasSprint))); }
    const linhas = [...pessoas].sort((a, b) => nome(a).localeCompare(nome(b), 'pt-BR')).map(r => ({ chave: String(r), registro: r }));
    return { linhas, eng, alo };
  }, [pc, dados.engajamentos, sprints, nome]);

  const excluir = async (e: Engajamento) => {
    if (!await confirmar('Tirar do plano?', `O engajamento de ${nome(e.registro)} (${dataBr(e.inicio)} a ${dataBr(e.fim)}) sai do plano. As alocações nas tarefas continuam.`, { sim: 'Tirar', perigo: true })) return;
    try { await acao('pj_engajamento_excluir', { id: e.id }); await recarregar(); avisar('Engajamento removido.'); } catch (err) { falhou(err); }
  };

  const colunas = sprints.map(n => ({ chave: String(n), n }));
  const ano = new Date().getFullYear();
  const engajamentos = [...dados.engajamentos].sort((a, b) => nome(a.registro).localeCompare(nome(b.registro), 'pt-BR') || (a.inicio < b.inicio ? -1 : 1));

  return (
    <>
      <div className="n-secao-topo rc-cab">
        <h2>Distribuição de FTE</h2>
        {gestor && <button className="btn solid mini" onClick={() => setEditando('novo')}><Ic n="mais" />Engajar pessoa</button>}
      </div>
      <p className="n-ajuda rc-ajuda">O engajamento é a reserva do tempo de alguém no projeto (1 FTE = {num(horasFte, 0)} h por semana). A alocação é o trabalho nas tarefas do cronograma. Os dois juntos mostram se o plano cabe na equipe.</p>
      {tabela.linhas.length === 0 ? (
        <Vazio titulo="Ninguém engajado ainda" texto="Engaje as pessoas no plano (o FTE de cada uma por período) e aloque-as nas tarefas, no inspetor do cronograma." />
      ) : (
        <MapaCalor titulo="FTE engajado por sprint" linhas={tabela.linhas} colunas={colunas}
          legenda={{ titulo: 'FTE engajado', faixas: ['até 0,25', 'até 0,5', 'até 0,75', 'até 1'], acima: 'Acima de 1 FTE' }}
          rotuloLinha={l => <span className="rc-pessoa"><Retrato registro={l.registro} tam="p" decorativo />{nome(l.registro)}</span>}
          rotuloColuna={c => cabecalhoSprint(pc.cadencia, c.n)}
          celula={(l, c) => {
            const e = tabela.eng.get(`${l.registro}|${c.n}`) ?? 0;
            const a = tabela.alo.get(`${l.registro}|${c.n}`) ?? 0;
            if (e <= 0.004 && a <= 0.004) return null;
            return {
              razao: e,
              texto: e > 0.004 ? num(e, 2) : '',
              dica: <><b>{nome(l.registro)}, {rotuloSprint(c.n)} ({periodoDaSprint(pc.cadencia, c.n)})</b><span>Engajado: {num(e, 2)} FTE</span><span>Alocado nas tarefas: {num(a, 2)} FTE</span>{a > e + 0.05 && <span className="t-atencao">Alocado acima do engajado</span>}</>,
            };
          }}
          totais={{ rotulo: 'Total', valor: c => { let t = 0; for (const l of tabela.linhas) t += tabela.eng.get(`${l.registro}|${c.n}`) ?? 0; return t > 0.004 ? num(t, 2) : ''; } }} />
      )}

      {engajamentos.length > 0 && (
        <div className="n-rola">
          <table className="n-tabela">
            <thead>
              <tr><th>Pessoa</th><th>Papel</th><th>Período</th><th className="num">FTE</th><th className="num">h/semana</th><th>Estado</th>{gestor && <th><span className="sr">Ações</span></th>}</tr>
            </thead>
            <tbody>
              {engajamentos.map(e => (
                <tr key={e.id}>
                  <td className="nome"><span className="rc-pessoa"><Retrato registro={e.registro} tam="p" decorativo />{nome(e.registro)}</span></td>
                  <td>{e.papel ?? ''}</td>
                  <td>{dataMedia(e.inicio, ano)} a {dataMedia(e.fim, ano)}</td>
                  <td className="num">{num(Number(e.fte), 2)}</td>
                  <td className="num">{num(Number(e.fte) * horasFte, 1)}</td>
                  <td>{e.estado === 'confirmado' ? <Estado tom="ok">Confirmado</Estado> : <Estado tom="neutro">Proposto</Estado>}</td>
                  {gestor && (
                    <td className="acoes">
                      <button className="n-bic p" aria-label={`Editar o engajamento de ${nome(e.registro)}`} onClick={() => setEditando(e)}><Ic n="editar" /></button>
                      <button className="n-bic p" aria-label={`Tirar ${nome(e.registro)} do plano`} onClick={() => void excluir(e)}><Ic n="lixo" /></button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editando && <EditorEngajamento e={editando === 'novo' ? null : editando} onFechar={() => setEditando(null)} />}
    </>
  );
}

function EditorEngajamento({ e, onFechar }: { e: Engajamento | null; onFechar: () => void }) {
  const { id: planoId, pc, dados, recarregar } = usePlanoAtual();
  const s = useSessao();
  const { avisar, falhou } = useAvisos();
  const [registro, setRegistro] = useState<number | null>(e?.registro ?? null);
  const [papel, setPapel] = useState(e?.papel ?? '');
  const [inicio, setInicio] = useState<string | null>(e?.inicio ?? pc.resultado.inicio ?? pc.inicioProjeto);
  const [fim, setFim] = useState<string | null>(e?.fim ?? pc.resultado.fim ?? null);
  const [fte, setFte] = useState(e ? num(Number(e.fte), 2) : '1');
  const [estado, setEstado] = useState<'proposto' | 'confirmado'>(e?.estado ?? 'proposto');
  const [obs, setObs] = useState(e?.observacao ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const horasFte = dados.config?.horas_fte ?? 40;
  const opcoes = useMemo(() => s.membros.filter(ativoNaEquipe).map(m => ({ valor: m.registro as number | null, rotulo: m.nome, sub: m.cargo ?? undefined })), [s.membros]);
  const f = lerNumero(fte);

  const salvar = async () => {
    setErro(null);
    if (!registro) { setErro('Escolha a pessoa.'); return; }
    if (!inicio || !fim || fim < inicio) { setErro('Confira o período: o fim vem depois do início.'); return; }
    if (f === null || f <= 0 || f > 2) { setErro('O FTE vai de 0,05 a 2.'); return; }
    setOcupado(true);
    try {
      await acao('pj_engajamento_salvar', { id: e?.id ?? null, plano_id: planoId, registro, inicio, fim, fte: f, papel, estado, observacao: obs });
      await recarregar();
      avisar(estado === 'confirmado' && e?.estado !== 'confirmado' ? 'Engajamento confirmado: a pessoa foi avisada.' : 'Engajamento salvo.');
      onFechar();
    } catch (err) { falhou(err); } finally { setOcupado(false); }
  };

  return (
    <Janela aberto onFechar={onFechar} titulo={e ? 'Editar o engajamento' : 'Engajar pessoa'}
      rodape={<><button className="btn ghost" onClick={onFechar}>Cancelar</button><button className="btn solid" disabled={ocupado} onClick={salvar}>{ocupado ? 'Salvando' : 'Salvar'}</button></>}>
      <div className="form-grid">
        <Campo rotulo="Pessoa" htmlFor="eg-pessoa" erro={erro}><Escolha id="eg-pessoa" valor={registro} opcoes={opcoes} onMudar={setRegistro} vazio="Escolha a pessoa" /></Campo>
        <Campo rotulo="Papel" htmlFor="eg-papel"><input id="eg-papel" value={papel} maxLength={80} onChange={x => setPapel(x.target.value)} placeholder="Ex.: desenvolvimento, pesquisa" /></Campo>
        <Campo rotulo="Início" htmlFor="eg-ini"><CampoData id="eg-ini" valor={inicio} onMudar={setInicio} /></Campo>
        <Campo rotulo="Fim" htmlFor="eg-fim"><CampoData id="eg-fim" valor={fim} onMudar={setFim} /></Campo>
        <Campo rotulo="FTE" htmlFor="eg-fte" ajuda={f !== null && f > 0 ? `${num(f * horasFte, 1)} h por semana` : '1 = tempo integral'}>
          <input id="eg-fte" inputMode="decimal" value={fte} onChange={x => setFte(x.target.value)} />
        </Campo>
        <Campo rotulo="Estado" ajuda={estado === 'confirmado' ? 'A pessoa é avisada ao confirmar.' : 'Uma reserva ainda em conversa.'}>
          <div className="n-recorte" role="radiogroup" aria-label="Estado do engajamento">
            <button type="button" role="radio" aria-checked={estado === 'proposto'} className={estado === 'proposto' ? 'on' : undefined} onClick={() => setEstado('proposto')}>Proposto</button>
            <button type="button" role="radio" aria-checked={estado === 'confirmado'} className={estado === 'confirmado' ? 'on' : undefined} onClick={() => setEstado('confirmado')}>Confirmado</button>
          </div>
        </Campo>
      </div>
      <Campo rotulo="Observação" htmlFor="eg-obs"><textarea id="eg-obs" rows={2} value={obs} onChange={x => setObs(x.target.value)} /></Campo>
    </Janela>
  );
}

/* ---------------- carga (todos os planos) ---------------- */

function CargaDoPlano() {
  const { dados, pc, id: planoId } = usePlanoAtual();
  const nome = useNome();
  const [desloc, setDesloc] = useState(0);
  const pessoas = useMemo(() => [...new Set([...dados.engajamentos.map(e => e.registro), ...dados.alocacoes.map(a => a.registro)])], [dados]);
  // a carga soma todos os planos: as sprints são as da equipe, e a medida, o FTE (as horas de tempo integral na sprint)
  const cad = useMemo(() => cadenciaDe(null, dados.config), [dados.config]);
  const base = (Number(dados.config?.horas_fte) || 40) * cad.semanas;
  const fte = (h: number) => `${num(h / base, 2)} FTE`;
  const n0 = useMemo(() => {
    const ini = pc.resultado.inicio && pc.resultado.inicio > iso(hoje()) ? dia(pc.resultado.inicio) : hoje();
    return sprintDe(cad, ini) + desloc * 6;
  }, [pc, desloc, cad]);
  const de = iso(inicioDaSprint(cad, n0)), ate = iso(fimDaSprint(cad, n0 + 5));
  const q = useCarga(de, ate, 'sprint', pessoas.length ? pessoas : [-1]);
  const colunas = useMemo(() => Array.from({ length: 6 }, (_, k) => ({ chave: iso(inicioDaSprint(cad, n0 + k)), p: iso(inicioDaSprint(cad, n0 + k)), n: n0 + k })), [cad, n0]);

  const mapa = useMemo(() => {
    const m = new Map<string, { cap: number; aus: number; total: number; aqui: number; eng: number; planos: Map<string, number> }>();
    for (const r of q.data ?? []) {
      const k = `${r.registro}|${r.periodo}`;
      const x = m.get(k) ?? { cap: 0, aus: 0, total: 0, aqui: 0, eng: 0, planos: new Map() };
      if (!r.plano_id) { x.cap += Number(r.capacidade_h); x.aus += Number(r.ausente_h); }
      else {
        x.total += Number(r.alocado_h);
        if (r.plano_id === planoId) { x.aqui += Number(r.alocado_h); x.eng += Number(r.engajado_h); }
        if (Number(r.alocado_h) > 0) x.planos.set(r.plano_codigo ?? '?', (x.planos.get(r.plano_codigo ?? '?') ?? 0) + Number(r.alocado_h));
      }
      m.set(k, x);
    }
    return m;
  }, [q.data, planoId]);

  if (!pessoas.length) return <Vazio titulo="Ninguém no plano ainda" texto="Engaje pessoas ou aloque-as nas tarefas para ver a carga." />;
  const linhas = [...pessoas].sort((a, b) => nome(a).localeCompare(nome(b), 'pt-BR')).map(r => ({ chave: String(r), registro: r }));
  return (
    <>
      <div className="n-barra rc-ferr">
        <button className="n-bic" aria-label="6 sprints antes" onClick={() => setDesloc(d => d - 1)}><Ic n="esquerda" /></button>
        <span className="rc-periodo">{dataMedia(de)} a {dataMedia(ate)}</span>
        <button className="n-bic" aria-label="6 sprints depois" onClick={() => setDesloc(d => d + 1)}><Ic n="direita" /></button>
        {desloc !== 0 && <button className="btn ghost mini" onClick={() => setDesloc(0)}>Voltar</button>}
        <span className="total">Soma de todos os planos; a capacidade já desconta férias e afastamentos.</span>
      </div>
      {q.isError ? <Erro erro={q.error} tentar={() => q.refetch()} /> : q.isLoading ? <Esqueleto linhas={pessoas.length} /> : (
        <MapaCalor titulo="Carga por sprint (FTE alocado em todos os planos)" linhas={linhas} colunas={colunas}
          rotuloLinha={l => <a href={`#/pessoas/${l.registro}`} className="rc-pessoa"><Retrato registro={l.registro} tam="p" decorativo />{nome(l.registro)}</a>}
          rotuloColuna={c => cabecalhoSprint(cad, c.n)}
          celula={(l, c) => {
            const x = mapa.get(`${l.registro}|${c.p}`);
            if (!x) return null;
            const cap = Math.max(0, x.cap - x.aus);
            if (x.total <= 0 && x.aus <= 0) return null;
            return {
              razao: cap > 0 ? x.total / cap : x.total > 0 ? 2 : 0,
              texto: x.total > 0 ? num(x.total / base, 2) : x.aus > 0 ? 'aus.' : '',
              dica: <>
                <b>{nome(l.registro)}, {rotuloSprint(c.n)} ({periodoDaSprint(cad, c.n)})</b>
                <span>Capacidade: {fte(cap)} ({horas(cap)}){x.aus > 0 ? `; ${fte(x.aus)} de ausência` : ''}</span>
                <span>Alocado: {fte(x.total)}, {fte(x.aqui)} neste plano</span>
                {[...x.planos].map(([k, h]) => <span key={k}>{k}: {fte(h)}</span>)}
                {x.eng > 0 && <span>Engajado neste plano: {fte(x.eng)}</span>}
              </>,
            };
          }} />
      )}
    </>
  );
}

/* ---------------- nivelamento ---------------- */

function Nivelamento() {
  const { dados, pc, editor, salvarEdicoes } = usePlanoAtual();
  const nome = useNome();
  const [dentroDaFolga, setDentroDaFolga] = useState(false);
  const [outros, setOutros] = useState(true);
  const [simulado, setSimulado] = useState<ReturnType<typeof nivelar> | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const pessoas = useMemo(() => [...new Set(dados.alocacoes.map(a => a.registro))], [dados.alocacoes]);
  const de = pc.resultado.inicio ?? pc.inicioProjeto;
  const ate = iso(Math.min(dia(de) + 399, dia(pc.resultado.fim ?? de) + 120));
  const q = useCarga(de, ate, 'dia', pessoas.length ? pessoas : [-1]);
  const capPadrao = (dados.config?.capacidade_padrao_h ?? 20) / 5;

  const capacidade = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of q.data ?? []) {
      const k = `${r.registro}|${r.periodo}`;
      if (!r.plano_id) m.set(k, (m.get(k) ?? 0) + Number(r.capacidade_h) - Number(r.ausente_h));
      else if (outros && r.plano_id !== dados.plano.id) m.set(k, (m.get(k) ?? 0) - Number(r.alocado_h));
    }
    return (reg: number, d: Dia) => Math.max(0, m.get(`${reg}|${iso(d)}`) ?? capPadrao);
  }, [q.data, outros, dados.plano.id, capPadrao]);

  const simular = () => {
    setOcupado(true);
    // dá tempo de a tela mostrar "Calculando" antes da conta
    window.setTimeout(() => {
      const r = nivelar({
        itens: pc.entrada, ligacoes: pc.ligacoes, externos: pc.externos, calendario: pc.calendario,
        opcoes: { inicioProjeto: pc.inicioProjeto, fimAlvo: dados.plano.fim_alvo },
        alocacoes: pc.alocacoes, horasDia: pc.horasDia, capacidade, dentroDaFolga,
        prioridade: id => PESO_PRIORIDADE[pc.porId.get(id)?.prioridade ?? 'media'] ?? 2,
      });
      setSimulado(r);
      setOcupado(false);
    }, 30);
  };

  const aplicar = async () => {
    if (!simulado) return;
    const ed = new Map<string, { restricao: 'snet'; restricaoData: string }>();
    for (const [id, d] of simulado.inicioMinimo) ed.set(id, { restricao: 'snet', restricaoData: d });
    setOcupado(true);
    const ok = await salvarEdicoes(ed, { mensagem: `${ed.size} ${ed.size === 1 ? 'tarefa nivelada' : 'tarefas niveladas'}.` });
    setOcupado(false);
    if (ok) setSimulado(null);
  };

  if (!pessoas.length) return <Vazio titulo="Sem alocações" texto="O nivelamento olha a carga das pessoas alocadas nas tarefas. Aloque no inspetor do cronograma (aba Pessoas)." />;
  const mudadas = simulado ? [...simulado.atraso].sort((a, b) => (simulado.depois.itens.get(a[0])!.ce - simulado.depois.itens.get(b[0])!.ce)) : [];
  const fimAntes = simulado?.antes.fim, fimDepois = simulado?.depois.fim;

  return (
    <>
      <div className="n-secao">
        <p className="rc-ajuda">O nivelamento atrasa tarefas até a carga de cada pessoa caber na capacidade dela, dia a dia. Quem anda primeiro é a tarefa de menor prioridade, depois a de mais folga. Tarefas manuais, começadas ou com data obrigatória ficam onde estão. Ao aplicar, as tarefas atrasadas ganham a restrição <b>Não iniciar antes de</b>.</p>
        <div className="rc-opcoes">
          <Campo rotulo="Até onde atrasar">
            <div className="n-recorte" role="radiogroup" aria-label="Até onde atrasar">
              <button type="button" role="radio" aria-checked={!dentroDaFolga} className={!dentroDaFolga ? 'on' : undefined} onClick={() => setDentroDaFolga(false)}>O necessário</button>
              <button type="button" role="radio" aria-checked={dentroDaFolga} className={dentroDaFolga ? 'on' : undefined} onClick={() => setDentroDaFolga(true)}>Só dentro da folga</button>
            </div>
          </Campo>
          <Campo rotulo="Outros planos">
            <div className="n-recorte" role="radiogroup" aria-label="Considerar a carga de outros planos">
              <button type="button" role="radio" aria-checked={outros} className={outros ? 'on' : undefined} onClick={() => setOutros(true)}>Contam</button>
              <button type="button" role="radio" aria-checked={!outros} className={!outros ? 'on' : undefined} onClick={() => setOutros(false)}>Não contam</button>
            </div>
          </Campo>
          <button className="btn solid" disabled={ocupado || q.isLoading} onClick={simular}><Ic n="calcular" />{ocupado && !simulado ? 'Calculando' : 'Simular'}</button>
        </div>
        {q.isError && <Erro erro={q.error} tentar={() => q.refetch()} />}
      </div>

      {simulado && (
        <section className="n-secao">
          <div className="n-secao-topo">
            <h2>Resultado</h2>
            {editor && mudadas.length > 0 && <button className="btn solid mini" disabled={ocupado} onClick={() => void aplicar()}>{ocupado ? 'Gravando' : 'Aplicar e gravar'}</button>}
          </div>
          {mudadas.length === 0 && !simulado.naoResolvidas.length ? (
            <p>Nada a nivelar: a carga já cabe na capacidade de todos.</p>
          ) : (
            <>
              <p>
                {mudadas.length} {mudadas.length === 1 ? 'tarefa anda' : 'tarefas andam'}.
                {fimAntes && fimDepois && fimDepois !== fimAntes ? ` O fim do plano passa de ${dataBr(fimAntes)} para ${dataBr(fimDepois)}.` : ' O fim do plano não muda.'}
              </p>
              {mudadas.length > 0 && (
                <div className="n-rola">
                  <table className="n-tabela">
                    <thead><tr><th>Tarefa</th><th>Pessoas</th><th className="num">Atraso</th><th>Início antes</th><th>Início depois</th></tr></thead>
                    <tbody>
                      {mudadas.map(([id, n]) => {
                        const it = pc.porId.get(id)!;
                        return (
                          <tr key={id}>
                            <td className="nome"><span className="n-cod">{it.codigo}</span> {it.titulo}</td>
                            <td>{dados.alocacoes.filter(a => a.atividade_id === id).map(a => nome(a.registro)).join(', ')}</td>
                            <td className="num">{dias(n)}</td>
                            <td>{dataBr(simulado.antes.itens.get(id)?.inicio)}</td>
                            <td>{dataBr(simulado.depois.itens.get(id)?.inicio)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {simulado.naoResolvidas.length > 0 && (
                <p className="n-ajuda rc-nao">Continuam acima da capacidade (não podem andar, ou sozinhas já passam do dia): {simulado.naoResolvidas.map(id => pc.porId.get(id)?.codigo).filter(Boolean).join(', ')}.</p>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
