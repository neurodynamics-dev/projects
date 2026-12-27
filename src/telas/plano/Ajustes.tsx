/* Os ajustes do plano: as datas e o modo de agendar, as sprints (a
   cadência da equipe ou uma própria) e se o plano lança horas, o
   calendário (dias úteis, feriados da NeuroDynamics e exceções do plano),
   as linhas de base, a importação (MS Project XML, CSV, JSON) e a
   exportação. Quem gere o plano muda; quem só vê, lê. */

import { useMemo, useRef, useState } from 'react';
import { acao } from '../../lib/api';
import { dataBr, dataMedia, lerNumero, num, relativo } from '../../lib/formato';
import { useNome, useSessao } from '../../lib/sessao';
import type { LinhaBase, Plano, Saude } from '../../lib/tipos';
import { hoje, iso } from '../../motor/datas';
import { type Cadencia, cadenciaDe, diasPorSprint, fimDaSprint, inicioDaSprint, rotuloSprint, sprintDe } from '../../motor/sprints';
import { associarRecurso, configParaImportar, type CronogramaPortavel, type EscolhaExtras, extrasParaImportar, type ExtrasPortaveis, lerArquivo,
  paraImportar, pessoaDoArquivo, resumoImportacao, temExtras } from '../../portabilidade';
import { Campo, Escolha, Estado, Janela, Nota } from '../../ui/blocos';
import { confirmar, SAUDE, useAvisos } from '../../ui/comum';
import { Ic } from '../../ui/icones';
import { MdEditor, useMencoes } from '../../ui/Markdown';
import { CampoData } from '../Tarefa';
import { usePlanoAtual } from './contexto';
import { MenuExportar } from './Exportar';

const DIAS = [['1', 'Seg'], ['2', 'Ter'], ['3', 'Qua'], ['4', 'Qui'], ['5', 'Sex'], ['6', 'Sáb'], ['7', 'Dom']] as const;

export default function Ajustes() {
  const { gestor, editor } = usePlanoAtual();
  return (
    <div className="aj">
      {!gestor && <Nota tom="info" titulo="Somente leitura">Os ajustes do plano são de quem gere o projeto ou o trabalho e da gestão.</Nota>}
      <DadosDoPlano />
      <SprintsEHoras />
      <Calendario />
      <LinhasDeBase />
      {editor && <Importar />}
      <section className="n-secao">
        <div className="n-secao-topo"><h2>Exportar</h2><MenuExportar /></div>
        <p className="n-ajuda">O plano sai em MS Project XML (abre no MS Project, no ProjectLibre e no GanttProject), em planilha CSV, em JSON (o plano inteiro, sem perda, para guardar ou versionar) e em iCalendar (os marcos na agenda). Os formatos estão descritos em docs/FORMATOS.md.</p>
      </section>
      <section className="n-secao">
        <div className="n-secao-topo"><h2>Painéis de gestão</h2></div>
        <p className="n-ajuda">Os mesmos dados alimentam os painéis do Apache Superset pelo esquema <code>bi</code> do banco (planos, itens, dependências, alocações, engajamentos, horas, custos mensais, riscos, relatórios, progresso diário, sprints, carga semanal e por sprint, e valor agregado semanal), só para leitura. A configuração está em superset/LEIAME.md.</p>
      </section>
    </div>
  );
}

/* ---------------- datas, modo e saúde ---------------- */

function DadosDoPlano() {
  const { id, dados, gestor, codigo, referencias, recalcularEGravar } = usePlanoAtual();
  const p = dados.plano;
  const mencoes = useMencoes();
  const { falhou } = useAvisos();
  const [inicio, setInicio] = useState<string | null>(p.inicio);
  const [fimAlvo, setFimAlvo] = useState<string | null>(p.fim_alvo);
  const [dataStatus, setDataStatus] = useState<string | null>(p.data_status);
  const [modo, setModo] = useState<Plano['modo_padrao']>(p.modo_padrao);
  const [horasDia, setHorasDia] = useState(p.horas_dia === null ? '' : num(Number(p.horas_dia), 2));
  const [orcamento, setOrcamento] = useState(p.orcamento === null ? '' : num(Number(p.orcamento), 2));
  const [saude, setSaude] = useState<Saude>(p.saude);
  const [saudeTexto, setSaudeTexto] = useState(p.saude_texto ?? '');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = async () => {
    setErro(null);
    const hd = horasDia.trim() ? lerNumero(horasDia) : null;
    if (horasDia.trim() && (hd === null || hd <= 0 || hd > 24)) { setErro('As horas por dia vão de 1 a 24.'); return; }
    const orc = orcamento.trim() ? lerNumero(orcamento) : null;
    if (orcamento.trim() && (orc === null || orc < 0)) { setErro('Confira o orçamento.'); return; }
    if (inicio && fimAlvo && fimAlvo < inicio) { setErro('O fim desejado vem depois do início.'); return; }
    setOcupado(true);
    try {
      await acao('pj_plano_salvar', {
        id, inicio, fim_alvo: fimAlvo, data_status: dataStatus, modo_padrao: modo, horas_dia: hd,
        ...(p.eu.ve_custos ? { orcamento: orc } : {}), saude, saude_texto: saudeTexto, mencionados: mencoes(saudeTexto),
      });
      await recalcularEGravar('Plano salvo.');
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  return (
    <section className="n-secao">
      <div className="n-secao-topo"><h2>Plano</h2>{gestor && <button className="btn solid mini" disabled={ocupado} onClick={() => void salvar()}>{ocupado ? 'Salvando' : 'Salvar'}</button>}</div>
      <fieldset disabled={!gestor} className="aj-campos">
        <div className="form-grid">
          <Campo rotulo="Início do plano" htmlFor="aj-ini" ajuda="Nada automático começa antes."><CampoData id="aj-ini" valor={inicio} onMudar={setInicio} /></Campo>
          <Campo rotulo="Fim desejado" htmlFor="aj-fim" ajuda="As folgas também se medem contra ele."><CampoData id="aj-fim" valor={fimAlvo} onMudar={setFimAlvo} /></Campo>
          <Campo rotulo="Data de status" htmlFor="aj-ds" ajuda={dataStatus ? undefined : 'Sem data: vale hoje.'}>
            <span className="aj-linha"><CampoData key={dataStatus ?? ''} id="aj-ds" valor={dataStatus} onMudar={setDataStatus} /><button className="btn ghost mini" type="button" onClick={() => setDataStatus(iso(hoje()))}>Hoje</button></span>
          </Campo>
          <Campo rotulo="Tarefas novas" ajuda={modo === 'automatico' ? 'As datas vêm das dependências.' : 'As datas digitadas valem.'}>
            <div className="n-recorte" role="radiogroup" aria-label="Modo de agendar das tarefas novas">
              <button type="button" role="radio" aria-checked={modo === 'automatico'} className={modo === 'automatico' ? 'on' : undefined} onClick={() => setModo('automatico')}>Automáticas</button>
              <button type="button" role="radio" aria-checked={modo === 'manual'} className={modo === 'manual' ? 'on' : undefined} onClick={() => setModo('manual')}>Manuais</button>
            </div>
          </Campo>
          <Campo rotulo="Horas por dia útil" htmlFor="aj-hd" ajuda={`Sem valor: ${num(dados.config?.horas_dia ?? 8, 1)} h (a da NeuroDynamics).`}>
            <input id="aj-hd" inputMode="decimal" value={horasDia} onChange={e => setHorasDia(e.target.value)} placeholder={num(dados.config?.horas_dia ?? 8, 1)} />
          </Campo>
          {p.eu.ve_custos && (
            <Campo rotulo={`Orçamento (${dados.config?.moeda ?? 'BRL'})`} htmlFor="aj-orc" ajuda="Para o valor agregado em dinheiro.">
              <input id="aj-orc" inputMode="decimal" value={orcamento} onChange={e => setOrcamento(e.target.value)} />
            </Campo>
          )}
          <Campo rotulo="Saúde" htmlFor="aj-saude" ajuda="O relatório de status também muda a saúde.">
            <Escolha id="aj-saude" valor={saude} desativado={!gestor} opcoes={(Object.keys(SAUDE) as Saude[]).map(k => ({ valor: k, rotulo: SAUDE[k].rotulo }))} onMudar={setSaude} />
          </Campo>
        </div>
        {erro && <p className="n-erro">{erro}</p>}
        <MdEditor valor={saudeTexto} onMudar={setSaudeTexto} rotulo="Comentário de saúde" plano={codigo} referencias={referencias} linhas={3} desativado={!gestor}
          placeholder="O que explica a saúde do plano agora. Aparece na visão geral e na carteira." />
      </fieldset>
    </section>
  );
}

/* ---------------- sprints e horas ---------------- */

const textoCadencia = (c: Cadencia) =>
  `sprints de ${c.semanas === 1 ? '1 semana' : `${c.semanas} semanas`}, a S1 começou em ${dataBr(iso(c.inicio))}`;

function SprintsEHoras() {
  const { id, dados, gestor, recarregar } = usePlanoAtual();
  const p = dados.plano;
  const { avisar, falhou } = useAvisos();
  const equipe = cadenciaDe(null, dados.config);
  const tinhaPropria = p.sprint_semanas !== null || p.sprint_inicio !== null;
  const [propria, setPropria] = useState(tinhaPropria);
  const [semanas, setSemanas] = useState(String(p.sprint_semanas ?? equipe.semanas));
  const [inicio, setInicio] = useState<string | null>(p.sprint_inicio ?? iso(equipe.inicio));
  const [horas, setHoras] = useState(p.lanca_horas);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const mudou = propria !== tinhaPropria || horas !== p.lanca_horas
    || (propria && (semanas !== String(p.sprint_semanas ?? equipe.semanas) || inicio !== (p.sprint_inicio ?? iso(equipe.inicio))));
  const cad = propria && inicio ? cadenciaDe({ sprint_semanas: Number(semanas), sprint_inicio: inicio }) : equipe;
  const atual = sprintDe(cad, hoje());
  const porSprint = diasPorSprint(cad, p.dias_uteis.length || 5);

  const salvar = async () => {
    setErro(null);
    if (propria && !inicio) { setErro('Informe o começo da sprint 1.'); return; }
    setOcupado(true);
    try {
      await acao('pj_plano_salvar', {
        id, sprint_semanas: propria ? Number(semanas) : null, sprint_inicio: propria ? inicio : null, lanca_horas: horas,
      });
      await recarregar();
      avisar(horas === p.lanca_horas ? 'Sprints salvas.' : horas ? 'O plano agora lança horas.' : 'O plano agora vai por sprint, sem horas.');
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  return (
    <section className="n-secao" aria-labelledby="aj-spr-tit">
      <div className="n-secao-topo"><h2 id="aj-spr-tit">Sprints e horas</h2>{gestor && <button className="btn solid mini" disabled={!mudou || ocupado} onClick={() => void salvar()}>{ocupado ? 'Salvando' : 'Salvar'}</button>}</div>
      <fieldset disabled={!gestor} className="aj-campos">
        <div className="form-grid">
          <Campo rotulo="Cadência" ajuda={propria ? 'Só deste plano.' : `A da equipe: ${textoCadencia(equipe)}.`}>
            <div className="n-recorte" role="radiogroup" aria-label="Cadência das sprints do plano">
              <button type="button" role="radio" aria-checked={!propria} className={!propria ? 'on' : undefined} onClick={() => setPropria(false)}>A da equipe</button>
              <button type="button" role="radio" aria-checked={propria} className={propria ? 'on' : undefined} onClick={() => setPropria(true)}>Própria</button>
            </div>
          </Campo>
          {propria && (
            <Campo rotulo="Duração da sprint" htmlFor="aj-spr-sem">
              <select id="aj-spr-sem" value={semanas} onChange={e => setSemanas(e.target.value)}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n} value={String(n)}>{n === 1 ? '1 semana' : `${n} semanas`}</option>)}
              </select>
            </Campo>
          )}
          {propria && (
            <Campo rotulo="Começo da sprint 1" htmlFor="aj-spr-ini" ajuda="As sprints do plano são numeradas a partir dele.">
              <CampoData id="aj-spr-ini" valor={inicio} onMudar={setInicio} />
            </Campo>
          )}
          <Campo rotulo="Acompanhamento" ajuda={horas
            ? 'A equipe lança as horas que trabalhou, a gestão aprova, e o valor agregado ganha o custo real.'
            : 'Pelo que se entrega em cada sprint, sem lançar horas.'}>
            <div className="n-recorte" role="radiogroup" aria-label="Acompanhamento do plano">
              <button type="button" role="radio" aria-checked={!horas} className={!horas ? 'on' : undefined} onClick={() => setHoras(false)}>Por sprint</button>
              <button type="button" role="radio" aria-checked={horas} className={horas ? 'on' : undefined} onClick={() => setHoras(true)}>Com horas</button>
            </div>
          </Campo>
        </div>
        <p className="n-ajuda">
          Hoje é a {rotuloSprint(atual)}, de {dataBr(iso(inicioDaSprint(cad, atual)))} a {dataBr(iso(fimDaSprint(cad, atual)))}.
          {' '}Neste plano, uma sprint tem {porSprint} dias úteis: uma tarefa de 1,5 sprint dura {Math.round(porSprint * 1.5)} dias úteis.
        </p>
        {!horas && p.lanca_horas && <p className="n-ajuda">As horas já lançadas ficam guardadas e ainda podem ser corrigidas; lançamento novo, não.</p>}
        {erro && <p className="n-erro">{erro}</p>}
      </fieldset>
    </section>
  );
}

/* ---------------- calendário ---------------- */

function Calendario() {
  const { id, dados, gestor, recalcularEGravar } = usePlanoAtual();
  const p = dados.plano;
  const { falhou } = useAvisos();
  const [dias, setDias] = useState<Set<number>>(new Set(p.dias_uteis.map(Number)));
  const [feriados, setFeriados] = useState(p.usar_feriados);
  const [excecoes, setExcecoes] = useState(() => [...dados.excecoes].sort((a, b) => (a.data < b.data ? -1 : 1)));
  const [nova, setNova] = useState<{ data: string | null; util: boolean; nome: string }>({ data: null, util: false, nome: '' });
  const [verFeriados, setVerFeriados] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const ano = new Date().getFullYear();
  const mudou = useMemo(() => {
    const a = [...dias].sort().join(','), b = p.dias_uteis.map(Number).sort().join(',');
    return a !== b || feriados !== p.usar_feriados || JSON.stringify(excecoes) !== JSON.stringify([...dados.excecoes].sort((x, y) => (x.data < y.data ? -1 : 1)));
  }, [dias, feriados, excecoes, p, dados.excecoes]);

  const salvar = async () => {
    if (!dias.size) return;
    setOcupado(true);
    try {
      await acao('pj_plano_salvar', { id, dias_uteis: [...dias].sort(), usar_feriados: feriados, excecoes });
      await recalcularEGravar('Calendário salvo e cronograma recalculado.');
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };
  const incluir = () => {
    if (!nova.data) return;
    setExcecoes(x => [...x.filter(e => e.data !== nova.data), { data: nova.data!, util: nova.util, nome: nova.nome.trim() || null }].sort((a, b) => (a.data < b.data ? -1 : 1)));
    setNova({ data: null, util: false, nome: '' });
  };

  return (
    <section className="n-secao">
      <div className="n-secao-topo"><h2>Calendário</h2>{gestor && <button className="btn solid mini" disabled={!mudou || ocupado || !dias.size} onClick={() => void salvar()}>{ocupado ? 'Salvando' : 'Salvar e recalcular'}</button>}</div>
      <fieldset disabled={!gestor} className="aj-campos">
        <div className="form-grid">
          <Campo rotulo="Dias úteis">
            <div className="aj-dias" role="group" aria-label="Dias úteis da semana">
              {DIAS.map(([k, r]) => {
                const n = Number(k), on = dias.has(n);
                return <button key={k} type="button" className={`n-escolha${on ? ' on' : ''}`} aria-pressed={on} onClick={() => setDias(d => { const x = new Set(d); if (x.has(n)) x.delete(n); else x.add(n); return x; })}>{r}</button>;
              })}
            </div>
          </Campo>
          <Campo rotulo="Feriados da NeuroDynamics" ajuda={`${dados.feriados.length} no calendário da equipe.`}>
            <div className="n-recorte" role="radiogroup" aria-label="Usar os feriados da NeuroDynamics">
              <button type="button" role="radio" aria-checked={feriados} className={feriados ? 'on' : undefined} onClick={() => setFeriados(true)}>Valem</button>
              <button type="button" role="radio" aria-checked={!feriados} className={!feriados ? 'on' : undefined} onClick={() => setFeriados(false)}>Não valem</button>
            </div>
          </Campo>
        </div>
        {dados.feriados.length > 0 && (
          <button type="button" className="btn ghost mini" onClick={() => setVerFeriados(v => !v)} aria-expanded={verFeriados}>{verFeriados ? 'Esconder os feriados' : 'Ver os feriados'}</button>
        )}
        {verFeriados && (
          <ul className="aj-feriados">{dados.feriados.map(f => <li key={f.inicio + (f.nome ?? '')}><span className="n-ajuda">{dataMedia(f.inicio, ano)}{f.fim && f.fim !== f.inicio ? ` a ${dataMedia(f.fim, ano)}` : ''}</span> {f.nome ?? 'Feriado'}</li>)}</ul>
        )}
        <h3>Exceções deste plano</h3>
        <p className="n-ajuda">Um dia de folga só do projeto (uma viagem, uma parada) ou um dia útil extra (um sábado de entrega). Vencem os feriados e os dias da semana.</p>
        {excecoes.length > 0 && (
          <div className="n-rola"><table className="n-tabela aj-exc">
            <thead><tr><th>Data</th><th>Tipo</th><th>Nome</th><th><span className="sr">Ações</span></th></tr></thead>
            <tbody>
              {excecoes.map(e => (
                <tr key={e.data}>
                  <td>{dataBr(e.data)}</td>
                  <td>{e.util ? <Estado tom="info">Dia útil</Estado> : <Estado>Folga</Estado>}</td>
                  <td>{e.nome ?? ''}</td>
                  <td className="acoes">{gestor && <button type="button" className="n-bic p" aria-label={`Tirar ${dataBr(e.data)}`} onClick={() => setExcecoes(x => x.filter(y => y.data !== e.data))}><Ic n="lixo" /></button>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
        {gestor && (
          <div className="aj-nova">
            <Campo rotulo="Data" htmlFor="aj-exc-data"><CampoData key={nova.data ?? 'vazia'} id="aj-exc-data" valor={nova.data} onMudar={v => setNova(n => ({ ...n, data: v }))} /></Campo>
            <Campo rotulo="Tipo">
              <div className="n-recorte" role="radiogroup" aria-label="Tipo de exceção">
                <button type="button" role="radio" aria-checked={!nova.util} className={!nova.util ? 'on' : undefined} onClick={() => setNova(n => ({ ...n, util: false }))}>Folga</button>
                <button type="button" role="radio" aria-checked={nova.util} className={nova.util ? 'on' : undefined} onClick={() => setNova(n => ({ ...n, util: true }))}>Dia útil</button>
              </div>
            </Campo>
            <Campo rotulo="Nome" htmlFor="aj-exc-nome"><input id="aj-exc-nome" value={nova.nome} onChange={e => setNova(n => ({ ...n, nome: e.target.value }))} placeholder="Opcional" /></Campo>
            <button type="button" className="btn ghost mini" disabled={!nova.data} onClick={incluir}><Ic n="mais" />Incluir</button>
          </div>
        )}
      </fieldset>
    </section>
  );
}

/* ---------------- linhas de base ---------------- */

function LinhasDeBase() {
  const { id, dados, gestor, recarregar, pc } = usePlanoAtual();
  const nome = useNome();
  const { avisar, falhou } = useAvisos();
  const [gravando, setGravando] = useState<{ numero: number; nome: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const ativa = dados.plano.linha_base_ativa;
  const lbs = [...dados.linhas_base].sort((a, b) => a.numero - b.numero);
  const livre = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find(n => !lbs.some(l => l.numero === n)) ?? 0;

  const gravar = async () => {
    if (!gravando) return;
    const existe = lbs.find(l => l.numero === gravando.numero);
    if (existe && !await confirmar(`Regravar a linha de base ${gravando.numero}?`, `A fotografia de ${relativo(existe.criado_em)} é trocada pelas datas de agora.`, { sim: 'Regravar', perigo: true })) return;
    setOcupado(true);
    try {
      const r = await acao<{ status: string; n?: number }>('pj_linha_base_salvar', { plano_id: id, numero: gravando.numero, nome: gravando.nome.trim() || null });
      // sem nenhuma ativa ainda, a que acabou de ser gravada passa a ser a da comparação
      if (!lbs.some(l => l.numero === ativa) && gravando.numero !== ativa) await acao('pj_plano_salvar', { id, linha_base_ativa: gravando.numero });
      await recarregar();
      avisar(`Linha de base ${gravando.numero} gravada com ${r.n ?? 0} tarefas.`);
      setGravando(null);
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };
  const ativar = async (l: LinhaBase) => {
    try { await acao('pj_plano_salvar', { id, linha_base_ativa: l.numero }); await recarregar(); avisar(`A comparação agora é com a linha de base ${l.numero}.`); } catch (e) { falhou(e); }
  };
  const excluir = async (l: LinhaBase) => {
    if (!await confirmar(`Excluir a linha de base ${l.numero}?`, 'A fotografia some: as variações deixam de ser medidas contra ela.', { sim: 'Excluir', perigo: true })) return;
    try { await acao('pj_linha_base_excluir', { id: l.id }); await recarregar(); avisar('Linha de base excluída.'); } catch (e) { falhou(e); }
  };
  const pendentes = pc.resultado.itens.size > 0 && dados.itens.some(i => { const c = pc.resultado.itens.get(i.id); return c && (c.inicio !== i.inicio || c.prazo !== i.prazo); });

  return (
    <section className="n-secao">
      <div className="n-secao-topo"><h2>Linhas de base</h2>{gestor && <button className="btn solid mini" onClick={() => setGravando({ numero: livre, nome: '' })}><Ic n="bandeira" />Gravar linha de base</button>}</div>
      <p className="n-ajuda">A linha de base é a fotografia do plano aprovado: datas, durações, trabalho e custo. O Gantt mostra a barra dela embaixo da atual, e a variação e o valor agregado medem contra a ativa. Até 11 (0 a 10), como no MS Project.</p>
      {lbs.length === 0 ? <p>Nenhuma linha de base ainda.</p> : (
        <div className="n-rola"><table className="n-tabela">
          <thead><tr><th className="num">Nº</th><th>Nome</th><th>Gravada</th><th>Estado</th><th><span className="sr">Ações</span></th></tr></thead>
          <tbody>
            {lbs.map(l => (
              <tr key={l.id}>
                <td className="num">{l.numero}</td>
                <td>{l.nome}</td>
                <td>{relativo(l.criado_em)}{l.criado_por ? `, ${nome(l.criado_por)}` : ''}</td>
                <td>{l.numero === ativa ? <Estado tom="info">Ativa</Estado> : gestor ? <button className="btn ghost mini" onClick={() => void ativar(l)}>Comparar com esta</button> : null}</td>
                <td className="acoes">
                  {gestor && <button className="n-bic p" aria-label={`Regravar a linha de base ${l.numero}`} onClick={() => setGravando({ numero: l.numero, nome: l.nome })}><Ic n="calcular" /></button>}
                  {gestor && <button className="n-bic p" aria-label={`Excluir a linha de base ${l.numero}`} onClick={() => void excluir(l)}><Ic n="lixo" /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      <Janela aberto={!!gravando} onFechar={() => setGravando(null)} titulo="Gravar linha de base"
        rodape={<><button className="btn ghost" onClick={() => setGravando(null)}>Cancelar</button><button className="btn solid" disabled={ocupado} onClick={() => void gravar()}>{ocupado ? 'Gravando' : 'Gravar'}</button></>}>
        {pendentes && <Nota tom="atencao" titulo="O cronograma tem recálculo pendente">A linha de base fotografa as datas gravadas. Grave o recálculo antes (a faixa no topo do plano).</Nota>}
        <div className="form-grid">
          <Campo rotulo="Número" htmlFor="lb-n"><Escolha id="lb-n" valor={gravando?.numero ?? 0} opcoes={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => ({ valor: n, rotulo: `Linha de base ${n}`, sub: lbs.some(l => l.numero === n) ? 'já gravada: será trocada' : undefined }))} onMudar={n => setGravando(g => g && { ...g, numero: n })} /></Campo>
          <Campo rotulo="Nome" htmlFor="lb-nome"><input id="lb-nome" value={gravando?.nome ?? ''} onChange={e => setGravando(g => g && { ...g, nome: e.target.value })} placeholder={`Linha de base ${gravando?.numero ?? 0}`} /></Campo>
        </div>
      </Janela>
    </section>
  );
}

/* ---------------- importar ---------------- */

/** Lê o arquivo como UTF-8; se não for, como Windows-1252 (o CSV do Excel no Brasil). */
async function lerTexto(f: File): Promise<string> {
  const buf = await f.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1252').decode(buf); }
}

function Importar() {
  const { id, dados, pc, recalcularEGravar } = usePlanoAtual();
  const s = useSessao();
  const { falhou } = useAvisos();
  const arquivo = useRef<HTMLInputElement>(null);
  const [lido, setLido] = useState<{ nome: string; formato: string; c: CronogramaPortavel; extras: ExtrasPortaveis | null } | null>(null);
  const [mapa, setMapa] = useState<Map<string, number | null>>(new Map());
  const [quer, setQuer] = useState<EscolhaExtras>({ riscos: true, quadros: true, engajamentos: true, linhaBase: true });
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const gestor = dados.plano.eu.gestor;

  const escolher = async (f: File | undefined) => {
    setErro(null);
    if (!f) return;
    if (f.size > 15 * 1024 * 1024) { setErro('O arquivo passa de 15 MB.'); return; }
    try {
      const texto = await lerTexto(f);
      const r = lerArquivo(f.name, texto, { horasDia: pc.horasDia });
      if (!r.cronograma.tarefas.length) { setErro('Não achei tarefas no arquivo.'); return; }
      const pessoas = s.membros.map(m => ({ registro: m.registro, nome: m.nome }));
      const existe = new Set(pessoas.map(m => m.registro));
      // o registro que o arquivo traz (JSON do Projects) vale se a pessoa está no SOMA; senão, procura pelo nome
      setMapa(new Map(r.cronograma.recursos.map(x => [x.chave, x.registro && existe.has(x.registro) ? x.registro : associarRecurso(x, pessoas)])));
      setQuer({ riscos: true, quadros: true, engajamentos: gestor, linhaBase: gestor });
      setLido({ nome: f.name, formato: r.formato, c: r.cronograma, extras: r.extras });
    } catch (e) { setErro(e instanceof Error ? e.message : String(e)); } finally { if (arquivo.current) arquivo.current.value = ''; }
  };

  const c = lido?.c;
  const x = lido?.extras ?? null;
  const pessoaDe = useMemo(() => (c ? pessoaDoArquivo(c, r => mapa.get(r.chave) ?? null) : () => null), [c, mapa]);

  /* o que cada extra vai fazer, para a prévia dizer antes */
  const destino = useMemo(() => {
    if (!x) return null;
    const quadros = x.quadros.map(q => {
      const igual = dados.quadros.find(d => d.tipo === q.tipo && d.nome.trim().toLowerCase() === q.nome.trim().toLowerCase());
      const configura = !!igual && q.tipo !== 'manual' && !Object.keys(igual.config ?? {}).length && Object.keys(configParaImportar(q, pessoaDe)).length > 0;
      return { q, efeito: !igual ? 'novo' as const : configura ? 'configura' as const : 'fica' as const };
    });
    const usados = new Set(dados.linhas_base.map(l => l.numero));
    const livre = x.linhaBase ? (!usados.has(x.linhaBase.numero) ? x.linhaBase.numero : [...Array(11).keys()].find(n => !usados.has(n)) ?? null) : null;
    return {
      quadros,
      semPessoa: x.engajamentos.filter(e => pessoaDe(e.registro) === null).length,
      numero: livre,
      ativa: !dados.linhas_base.some(l => l.numero === dados.plano.linha_base_ativa),
      tarefasFora: x.linhaBase ? x.linhaBase.itens.filter(i => !c?.tarefas.some(t => t.chave === i.item)).length : 0,
    };
  }, [x, c, dados, pessoaDe]);

  const importar = async () => {
    if (!lido || !c) return;
    setOcupado(true);
    try {
      const escolha: EscolhaExtras = {
        riscos: quer.riscos,
        quadros: quer.quadros && !!destino?.quadros.some(d => d.efeito !== 'fica'),
        engajamentos: quer.engajamentos && gestor,
        linhaBase: quer.linhaBase && gestor && destino?.numero !== null,
      };
      const carga = { ...paraImportar(c, id, r => mapa.get(r.chave) ?? null), ...(x ? extrasParaImportar(x, escolha, pessoaDe) : {}) };
      const r = await acao<{ status: string; itens?: number; relacoes?: number; alocacoes?: number; riscos?: number; quadros?: number;
        engajamentos?: number; linha_base?: number | null }>('pj_importar', carga);
      setLido(null);
      await recalcularEGravar(resumoImportacao(r));
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  const FORMATO: Record<string, string> = { mspdi: 'MS Project XML', csv: 'Planilha (CSV)', json: 'Projects (JSON)' };
  const opcoesPessoas = useMemo(() => [{ valor: null as number | null, rotulo: 'Não associar' }, ...s.membros.map(m => ({ valor: m.registro as number | null, rotulo: m.nome }))], [s.membros]);
  const marcos = c?.tarefas.filter(t => t.tipo === 'marco').length ?? 0;
  const fases = c?.tarefas.filter(t => t.tipo === 'fase').length ?? 0;
  const marcar = (k: keyof EscolhaExtras) => (e: { target: { checked: boolean } }) => setQuer(q => ({ ...q, [k]: e.target.checked }));
  const soQuemGere = 'Só quem gere o plano importa isto.';

  return (
    <section className="n-secao">
      <div className="n-secao-topo"><h2>Importar</h2></div>
      <p className="n-ajuda">Traga um cronograma do MS Project (Salvar como, XML), do ProjectLibre, do GanttProject, de uma planilha (CSV com Nome, Início, Término ou Duração, Predecessoras, Recursos) ou de um JSON do Projects. As tarefas viram cartões no quadro da equipe, com a hierarquia, as dependências e as alocações. Do JSON do Projects vem também o resto do plano: o RAID, os quadros, os engajamentos e a linha de base.</p>
      <div className="aj-linha">
        {/* o campo nativo fica escondido (o texto dele vem na língua do navegador); o rótulo é o botão */}
        <label className="btn ghost mini arquivo">
          <input ref={arquivo} type="file" accept=".xml,.csv,.txt,.json,.mpp" className="so-leitor"
            onChange={e => void escolher(e.target.files?.[0])} />
          <Ic n="subir" />Escolher o arquivo
        </label>
        <span className="n-ajuda">MS Project XML, CSV ou JSON, até 15 MB</span>
      </div>
      {erro && <Nota tom="erro" titulo="Não deu para ler">{erro}</Nota>}
      <Janela aberto={!!lido} onFechar={() => setLido(null)} tamanho="larga" titulo={`Importar ${lido?.nome ?? ''}`}
        rodape={<><button className="btn ghost" onClick={() => setLido(null)}>Cancelar</button><button className="btn solid" disabled={ocupado} onClick={() => void importar()}>{ocupado ? 'Importando' : `Importar ${c?.tarefas.length ?? 0} tarefas`}</button></>}>
        {c && (
          <>
            <dl className="n-pares">
              <div><dt>Formato</dt><dd>{FORMATO[lido!.formato]}</dd></div>
              {c.nome && <><div><dt>Projeto no arquivo</dt><dd>{c.nome}</dd></div></>}
              <div><dt>Tarefas</dt><dd>{c.tarefas.length - marcos - fases} tarefas, {fases} fases, {marcos} marcos</dd></div>
              <div><dt>Dependências</dt><dd>{c.relacoes.length}</dd></div>
              <div><dt>Recursos</dt><dd>{c.recursos.length}, com {c.alocacoes.length} alocações</dd></div>
              {c.inicio && <><div><dt>Início</dt><dd>{dataBr(c.inicio)}</dd></div></>}
            </dl>
            {dados.itens.length > 0 && <Nota tom="atencao" titulo={`O plano já tem ${dados.itens.length} tarefas`}>As do arquivo entram junto, no fim da lista. Nada do que já existe muda.</Nota>}
            {c.avisos.length > 0 && (
              <Nota tom="info" titulo="Ajustes na leitura">
                {c.avisos.slice(0, 8).join(' ')}{c.avisos.length > 8 ? ` E mais ${c.avisos.length - 8}.` : ''}
              </Nota>
            )}
            {c.recursos.length > 0 && (
              <>
                <h3>Pessoas</h3>
                <p className="n-ajuda">Cada pessoa do arquivo vira a pessoa do SOMA escolhida aqui (achada pelo registro, pelo e-mail ou pelo nome). Quem ficar sem associação fica de fora das alocações e dos engajamentos, e o que era dela no RAID entra sem responsável.</p>
                <div className="n-rola"><table className="n-tabela">
                  <thead><tr><th>No arquivo</th><th>No SOMA</th></tr></thead>
                  <tbody>
                    {c.recursos.map(r => (
                      <tr key={r.chave}>
                        <td>{r.nome}</td>
                        <td><Escolha valor={mapa.get(r.chave) ?? null} opcoes={opcoesPessoas} rotulo={`Pessoa para ${r.nome}`} onMudar={v => setMapa(m => new Map(m).set(r.chave, v))} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              </>
            )}
            {x && destino && temExtras(x) && (
              <>
                <h3>O resto do plano</h3>
                <p className="n-ajuda">O JSON do Projects traz também o que mais o plano tinha. Escolha o que entra junto com as tarefas.</p>
                <ul className="imp-extras">
                  {x.riscos.length > 0 && (
                    <li>
                      <label><input type="checkbox" checked={quer.riscos} onChange={marcar('riscos')} />RAID: {x.riscos.length} {x.riscos.length === 1 ? 'registro' : 'registros'}</label>
                      <span>{contarRaid(x)}. Entram com códigos novos, ligados às tarefas importadas.</span>
                    </li>
                  )}
                  {x.quadros.length > 0 && (
                    <li>
                      <label><input type="checkbox" checked={quer.quadros && destino.quadros.some(d => d.efeito !== 'fica')} disabled={!destino.quadros.some(d => d.efeito !== 'fica')}
                        onChange={marcar('quadros')} />Quadros: {destino.quadros.map(d => d.q.nome).join(', ')}</label>
                      <span>{efeitoQuadros(destino.quadros)}</span>
                    </li>
                  )}
                  {x.engajamentos.length > 0 && (
                    <li>
                      <label><input type="checkbox" checked={quer.engajamentos && gestor} disabled={!gestor} onChange={marcar('engajamentos')} />Engajamentos: {x.engajamentos.length}</label>
                      <span>{!gestor ? soQuemGere : destino.semPessoa ? `${destino.semPessoa} sem pessoa associada ${destino.semPessoa === 1 ? 'fica' : 'ficam'} de fora. Quem tiver o engajamento confirmado é avisado.` : 'Quem tiver o engajamento confirmado é avisado.'}</span>
                    </li>
                  )}
                  {x.linhaBase && (
                    <li>
                      <label><input type="checkbox" checked={quer.linhaBase && gestor && destino.numero !== null} disabled={!gestor || destino.numero === null} onChange={marcar('linhaBase')} />Linha de base: {x.linhaBase.nome}</label>
                      <span>{!gestor ? soQuemGere : destino.numero === null ? 'O plano já tem as onze linhas de base (0 a 10).'
                        : `${x.linhaBase.itens.length} itens. Entra como a linha de base ${destino.numero}${destino.ativa ? ' e passa a ser a ativa' : ''}.`
                          + (destino.tarefasFora === 1 ? ' Traz uma tarefa que já tinha saído do plano de origem.'
                            : destino.tarefasFora > 1 ? ` Traz ${destino.tarefasFora} tarefas que já tinham saído do plano de origem.` : '')}</span>
                    </li>
                  )}
                </ul>
                {(x.historico.status > 0 || x.historico.horas > 0) && (
                  <p className="n-ajuda">Ficam no arquivo, como histórico do plano de origem: {[
                    x.historico.status ? `${x.historico.status} ${x.historico.status === 1 ? 'relatório' : 'relatórios'} de status` : '',
                    x.historico.horas ? `${x.historico.horas} ${x.historico.horas === 1 ? 'lançamento' : 'lançamentos'} de horas` : '',
                  ].filter(Boolean).join(' e ')}.</p>
                )}
              </>
            )}
          </>
        )}
      </Janela>
    </section>
  );
}

/** 'A', 'A e B', 'A, B e C' */
const juntar = (ns: string[]) => (ns.length < 2 ? ns.join('') : `${ns.slice(0, -1).join(', ')} e ${ns[ns.length - 1]}`);

/** o que acontece com cada quadro do arquivo, agrupado */
function efeitoQuadros(qs: { q: { nome: string }; efeito: 'novo' | 'configura' | 'fica' }[]): string {
  const de = (e: string) => qs.filter(d => d.efeito === e).map(d => d.q.nome);
  const [novos, configura, fica] = [de('novo'), de('configura'), de('fica')];
  return [
    novos.length ? `${juntar(novos)} ${novos.length === 1 ? 'é novo' : 'são novos'}` : '',
    configura.length ? `${juntar(configura)} ${configura.length === 1 ? 'recebe' : 'recebem'} a configuração do arquivo` : '',
    fica.length ? `${juntar(fica)} ${fica.length === 1 ? 'fica de fora: o plano já tem um igual' : 'ficam de fora: o plano já tem iguais'}` : '',
  ].filter(Boolean).join('; ') + '.';
}

/** riscos, problemas, premissas e decisões, contados */
function contarRaid(x: ExtrasPortaveis): string {
  const n = (t: string) => x.riscos.filter(r => r.tipo === t).length;
  return [[n('risco'), 'risco', 'riscos'], [n('problema'), 'problema', 'problemas'], [n('premissa'), 'premissa', 'premissas'], [n('decisao'), 'decisão', 'decisões']]
    .filter(([k]) => (k as number) > 0).map(([k, um, muitos]) => `${k as number} ${(k as number) === 1 ? um : muitos}`)
    .join(', ').replace(/, ([^,]*)$/, ' e $1');
}
