/* O detalhe da tarefa no cronograma, como o "Informações da tarefa" e o
   "Inspetor de tarefa" do MS Project: o agendamento (modo, restrição,
   datas, data-limite, realizado), por que ela começa quando começa, as
   dependências, as pessoas e a comparação com a linha de base. */

import { useEffect, useMemo, useState } from 'react';
import { acao } from '../../lib/api';
import { dataBr, dataCurta, lerNumero, num } from '../../lib/formato';
import { type Edicao, type ItemMotor, TEXTO_CONFLITO, textoDirecionador } from '../../lib/plano';
import { useNome, useSessao } from '../../lib/sessao';
import type { TipoRelacao } from '../../lib/tipos';
import { dia, iso } from '../../motor/datas';
import type { NoEap } from '../../motor/eap';
import { fimDaSprint, inicioDaSprint, lerDuracao, numeroSprints, rotuloSprints, sprintDe, textoDiasUteis, textoSprints } from '../../motor/sprints';
import type { Modo, Restricao, TipoItem } from '../../motor/cronograma';
import { Campo, Escolha, Retrato } from '../../ui/blocos';
import { PRIORIDADE, STATUS_CARTAO, useAvisos } from '../../ui/comum';
import { Ic } from '../../ui/icones';
import { usePlanoAtual } from './contexto';

const RESTRICOES: { valor: Restricao; rotulo: string }[] = [
  { valor: 'asap', rotulo: 'O mais breve possível' },
  { valor: 'alap', rotulo: 'O mais tarde possível' },
  { valor: 'snet', rotulo: 'Não iniciar antes de' },
  { valor: 'snlt', rotulo: 'Não iniciar depois de' },
  { valor: 'fnet', rotulo: 'Não terminar antes de' },
  { valor: 'fnlt', rotulo: 'Não terminar depois de' },
  { valor: 'mso', rotulo: 'Deve iniciar em' },
  { valor: 'mfo', rotulo: 'Deve terminar em' },
];
const LIGS: { valor: TipoRelacao; rotulo: string }[] = [
  { valor: 'fs', rotulo: 'Término-início (TI)' },
  { valor: 'ss', rotulo: 'Início-início (II)' },
  { valor: 'ff', rotulo: 'Término-término (TT)' },
  { valor: 'sf', rotulo: 'Início-término (IT)' },
];
const SIGLA: Record<string, string> = { fs: 'TI', ss: 'II', ff: 'TT', sf: 'IT' };

export function Inspetor({ no, onFechar, onSelecionar }: { no: NoEap<ItemMotor>; onFechar: () => void; onSelecionar: (id: string) => void }) {
  const ctx = usePlanoAtual();
  const { dados, pc, editor } = ctx;
  const it = no.item.cartao;
  const c = pc.resultado.itens.get(it.id)!;
  const resumo = no.filhos.length > 0;
  const nome = useNome();
  const s = useSessao();
  const { falhou, avisar } = useAvisos();
  const [aba, setAba] = useState<'agenda' | 'deps' | 'pessoas' | 'base'>('agenda');

  // o rascunho do agendamento
  const inicial = () => ({
    tipo: it.tipo as TipoItem, modo: it.modo as Modo, restricao: it.restricao as Restricao, restricaoData: it.restricao_data ?? '',
    dataLimite: it.data_limite ?? '', inicio: c.inicio, prazo: c.prazo, duracao: numeroSprints(c.duracao, pc.diasSprint),
    progresso: String(it.progresso), inicioReal: it.inicio_real ?? '', fimReal: it.fim_real ?? '',
  });
  const [f, setF] = useState(inicial);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setF(inicial()), [it.id, it.atualizado_em, c.inicio, c.prazo, c.duracao]);

  const mudou = JSON.stringify(f) !== JSON.stringify(inicial());
  const porSemana = dados.plano.dias_uteis?.length || 5;
  const durLida = lerDuracao(f.duracao, pc.diasSprint, porSemana);
  /** a duração em sprints e em dias úteis: '1,5 sprint (15 dias úteis)' */
  const emSprints = (d: number) => `${textoSprints(d, pc.diasSprint)} (${textoDiasUteis(d)})`;
  const folga = (d: number) => (d === 0 ? 'nenhuma' : emSprints(d));

  const gravarAgenda = async () => {
    const e: Edicao = {};
    if (f.tipo !== it.tipo) e.tipo = f.tipo;
    if (f.modo !== it.modo) e.modo = f.modo;
    if (f.restricao !== it.restricao || (f.restricaoData || null) !== it.restricao_data) {
      if (f.restricao !== 'asap' && f.restricao !== 'alap' && !f.restricaoData) { avisar('Essa restrição precisa de uma data.', 'aviso'); return; }
      e.restricao = f.restricao;
      e.restricaoData = f.restricao === 'asap' || f.restricao === 'alap' ? null : f.restricaoData;
    }
    if ((f.dataLimite || null) !== it.data_limite) e.dataLimite = f.dataLimite || null;
    const prog = lerNumero(f.progresso);
    if (prog === null || prog < 0 || prog > 100) { avisar('O progresso vai de 0 a 100.', 'aviso'); return; }
    if (prog !== it.progresso) e.progresso = prog;
    if ((f.inicioReal || null) !== it.inicio_real) e.inicioReal = f.inicioReal || null;
    if ((f.fimReal || null) !== it.fim_real) e.fimReal = f.fimReal || null;
    if (!resumo) {
      if (f.tipo !== 'marco' && f.modo !== 'manual' && (durLida === null || durLida > 10000)) {
        avisar('A duração é em sprints, como 1,5, ou em dias úteis, como 3d.', 'aviso'); return;
      }
      const dur = f.tipo === 'marco' ? 0 : Math.max(1, durLida ?? c.duracao);
      if (f.modo === 'manual') {
        if (f.inicio !== c.inicio || f.prazo !== c.prazo || f.modo !== it.modo) {
          if (f.prazo < f.inicio) { avisar('O término não pode vir antes do início.', 'aviso'); return; }
          e.inicio = f.inicio;
          e.prazo = f.tipo === 'marco' ? f.inicio : f.prazo;
          e.duracao = f.tipo === 'marco' ? 0 : Math.max(1, pc.calendario.contar(dia(f.inicio), dia(f.prazo)));
        }
      } else if (dur !== c.duracao || f.tipo !== it.tipo) {
        e.duracao = dur;
      }
    }
    if (!Object.keys(e).length) return;
    await ctx.salvarEdicoes(new Map([[it.id, e]]), { mensagem: `${it.codigo} atualizada.` });
  };

  /* ---------- dependências ---------- */
  const preds = dados.relacoes.filter(r => r.para_id === it.id);
  const sucs = dados.relacoes.filter(r => r.de_id === it.id);
  const [nova, setNova] = useState<{ de: string | null; tipo: TipoRelacao; defasagem: string }>({ de: null, tipo: 'fs', defasagem: '0' });
  const opcoesPred = useMemo(() => pc.arvore.lista
    .filter(n => n.item.id !== it.id && !preds.some(p => p.de_id === n.item.id))
    .map(n => ({ valor: n.item.id as string | null, rotulo: `${n.eap} ${n.item.cartao.titulo}`, sub: n.item.cartao.codigo })), [pc.arvore, it.id, preds]);
  const rotuloDe = (id: string) => {
    const x = pc.porId.get(id);
    if (x) return { cod: x.codigo, tit: x.titulo, externo: false };
    const e = dados.externos.find(y => y.id === id);
    return { cod: e?.codigo ?? '?', tit: e ? `${e.titulo} (plano ${e.plano_codigo})` : 'tarefa de outro plano', externo: true };
  };
  const addPred = async () => {
    if (!nova.de) return;
    const lag = Math.round(lerNumero(nova.defasagem) ?? 0);
    try {
      await acao('pj_relacao_salvar', { de_id: nova.de, para_id: it.id, tipo: nova.tipo, defasagem: lag });
      setNova({ de: null, tipo: 'fs', defasagem: '0' });
      await ctx.recalcularEGravar('Dependência criada.');
    } catch (e) { falhou(e); }
  };
  const tirarRel = async (id: string) => {
    try { await acao('pj_relacao_excluir', { id }); await ctx.recalcularEGravar('Dependência apagada.'); } catch (e) { falhou(e); }
  };
  const mudarRel = async (id: string, tipo: TipoRelacao, defasagem: number) => {
    try { await acao('pj_relacao_salvar', { id, tipo, defasagem }); await ctx.recalcularEGravar('Dependência atualizada.'); } catch (e) { falhou(e); }
  };

  /* ---------- pessoas ---------- */
  const alocs = dados.alocacoes.filter(a => a.atividade_id === it.id);
  const [rasc, setRasc] = useState(() => alocs.map(a => ({ registro: a.registro, unidades: String(Math.round(Number(a.unidades) * 100)), trabalho: a.trabalho_h == null ? '' : String(a.trabalho_h) })));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setRasc(alocs.map(a => ({ registro: a.registro, unidades: String(Math.round(Number(a.unidades) * 100)), trabalho: a.trabalho_h == null ? '' : String(a.trabalho_h) }))), [it.id, dados]);
  const [novaPessoa, setNovaPessoa] = useState<number | null>(null);
  // o plano por sprint não pede horas; quem já tem trabalho em horas continua com o campo
  const comTrabalho = new Set(alocs.filter(a => a.trabalho_h != null).map(a => a.registro));
  const gravarPessoas = async () => {
    const lista = [];
    for (const x of rasc) {
      const u = lerNumero(x.unidades);
      if (u === null || u <= 0 || u > 300) { avisar('As unidades vão de 1% a 300%.', 'aviso'); return; }
      const t = x.trabalho.trim() ? lerNumero(x.trabalho) : null;
      lista.push({ registro: x.registro, unidades: u / 100, ...(t !== null ? { trabalho_h: t } : {}) });
    }
    try {
      await acao('pj_alocacoes_salvar', { id: it.id, alocacoes: lista });
      await ctx.recarregar();
      avisar('Pessoas da tarefa atualizadas.');
    } catch (e) { falhou(e); }
  };

  const b = pc.linhaBase.get(it.id);
  const varDias = (a?: string | null, d?: string | null) => {
    if (!a || !d) return null;
    if (a === d) return 0;
    return a > d ? pc.calendario.contar(dia(d) + 1, dia(a)) : -pc.calendario.contar(dia(a) + 1, dia(d));
  };

  return (
    <aside className="insp" aria-label={`Detalhe de ${it.codigo}`}>
      <div className="insp-topo">
        <div className="insp-tit">
          <a className="insp-cod" href={`#/t/${it.codigo}`} title="Abrir a tarefa (descrição, comentários, histórico)">{it.codigo}</a>
          <h2>{it.titulo}</h2>
          <div className="insp-meta">
            <span className="n-estado">{resumo ? 'Fase' : it.tipo === 'marco' ? 'Marco' : 'Tarefa'}</span>
            <span className="n-estado">{STATUS_CARTAO[it.status]}</span>
            <span className="n-estado">{PRIORIDADE[it.prioridade]}</span>
            {c.critica && <span className="n-estado t-erro"><span className="dt" />Crítica</span>}
          </div>
        </div>
        <button className="n-bic" onClick={onFechar} aria-label="Fechar o detalhe"><Ic n="fechar" /></button>
      </div>
      <div className="n-secoes insp-abas" role="tablist">
        {([['agenda', 'Agendamento'], ['deps', 'Dependências'], ['pessoas', 'Pessoas'], ['base', 'Linha de base']] as const).map(([k, t]) => (
          <button key={k} role="tab" aria-selected={aba === k} className={`aba${aba === k ? ' on' : ''}`} onClick={() => setAba(k)}>{t}</button>
        ))}
      </div>

      {aba === 'agenda' && (
        <div className="insp-corpo">
          <div className="insp-porque">
            <span className="rotulo">Por que começa em {dataBr(c.inicio)}</span>
            <p>{textoDirecionador(c, pc.porId, dados.externos)}</p>
            {c.conflitos.map(k => <p key={k} className="insp-conf"><Ic n="alerta" />{TEXTO_CONFLITO[k] ?? k}</p>)}
            <dl className="n-pares insp-spec">
              {(() => {
                const a = sprintDe(pc.cadencia, dia(c.inicio)), z = sprintDe(pc.cadencia, dia(c.prazo));
                return (
                  <div><dt>Sprint</dt><dd className="num">{rotuloSprints(a, z)}{' '}
                    <span className="n-ajuda">({dataCurta(iso(inicioDaSprint(pc.cadencia, a)))} a {dataCurta(iso(fimDaSprint(pc.cadencia, z)))})</span></dd></div>
                );
              })()}
              <div><dt>Duração</dt><dd className="num">{it.tipo === 'marco' && !resumo ? 'marco' : emSprints(c.duracao)}</dd></div>
              <div><dt>Folga total</dt><dd className="num">{folga(c.folgaTotal)}</dd></div>
              <div><dt>Folga livre</dt><dd className="num">{folga(c.folgaLivre)}</dd></div>
              <div><dt>Início mais tarde</dt><dd className="num">{dataBr(c.inicioTarde)}</dd></div>
              <div><dt>Término mais tarde</dt><dd className="num">{dataBr(c.fimTarde)}</dd></div>
            </dl>
          </div>
          {resumo ? (
            <p className="insp-nota">As datas da fase saem das subtarefas. Mude as subtarefas ou as dependências da fase.</p>
          ) : (
            <fieldset className="insp-form" disabled={!editor}>
              <div className="insp-linha">
                <Campo rotulo="Tipo">
                  <div className="n-recorte" role="radiogroup" aria-label="Tipo">
                    <button type="button" role="radio" aria-checked={f.tipo === 'tarefa'} className={f.tipo === 'tarefa' ? 'on' : ''} onClick={() => setF({ ...f, tipo: 'tarefa', duracao: f.duracao === '0' ? '1' : f.duracao })}>Tarefa</button>
                    <button type="button" role="radio" aria-checked={f.tipo === 'marco'} className={f.tipo === 'marco' ? 'on' : ''} onClick={() => setF({ ...f, tipo: 'marco', duracao: '0' })}>Marco</button>
                  </div>
                </Campo>
                <Campo rotulo="Agendamento">
                  <div className="n-recorte" role="radiogroup" aria-label="Modo de agendamento">
                    <button type="button" role="radio" aria-checked={f.modo === 'automatico'} className={f.modo === 'automatico' ? 'on' : ''} onClick={() => setF({ ...f, modo: 'automatico' })}>Automático</button>
                    <button type="button" role="radio" aria-checked={f.modo === 'manual'} className={f.modo === 'manual' ? 'on' : ''} onClick={() => setF({ ...f, modo: 'manual' })}>Manual</button>
                  </div>
                </Campo>
              </div>
              <div className="insp-linha">
                <Campo rotulo="Início" htmlFor="in-ini" ajuda={f.modo === 'automatico' ? 'No automático, o início sai do cálculo.' : undefined}>
                  <input id="in-ini" type="date" value={f.inicio} disabled={f.modo === 'automatico'} onChange={e => setF({ ...f, inicio: e.target.value })} />
                </Campo>
                <Campo rotulo="Término" htmlFor="in-fim">
                  <input id="in-fim" type="date" value={f.prazo} disabled={f.modo === 'automatico' || f.tipo === 'marco'} onChange={e => setF({ ...f, prazo: e.target.value })} />
                </Campo>
                <Campo rotulo="Duração (sprints)" htmlFor="in-dur"
                  ajuda={f.tipo === 'marco' ? undefined : durLida === null ? 'Em sprints, como 1,5, ou em dias úteis, como 3d.' : textoDiasUteis(Math.max(1, durLida))}>
                  <input id="in-dur" inputMode="decimal" value={f.duracao} disabled={f.tipo === 'marco' || f.modo === 'manual'} onChange={e => setF({ ...f, duracao: e.target.value })} />
                </Campo>
              </div>
              <div className="insp-linha">
                <Campo rotulo="Restrição">
                  <Escolha<Restricao> valor={f.restricao} rotulo="Restrição" opcoes={RESTRICOES} onMudar={v => setF({ ...f, restricao: v })} desativado={!editor} />
                </Campo>
                <Campo rotulo="Data da restrição" htmlFor="in-rd">
                  <input id="in-rd" type="date" value={f.restricaoData} disabled={f.restricao === 'asap' || f.restricao === 'alap'} onChange={e => setF({ ...f, restricaoData: e.target.value })} />
                </Campo>
              </div>
              <div className="insp-linha">
                <Campo rotulo="Data-limite" htmlFor="in-dl" ajuda="Não move a tarefa: avisa quando o término passa dela.">
                  <input id="in-dl" type="date" value={f.dataLimite} onChange={e => setF({ ...f, dataLimite: e.target.value })} />
                </Campo>
                <Campo rotulo="% concluída" htmlFor="in-pr">
                  <input id="in-pr" inputMode="decimal" value={f.progresso} onChange={e => setF({ ...f, progresso: e.target.value })} />
                </Campo>
              </div>
              <div className="insp-linha">
                <Campo rotulo="Início real" htmlFor="in-ir">
                  <input id="in-ir" type="date" value={f.inicioReal} onChange={e => setF({ ...f, inicioReal: e.target.value })} />
                </Campo>
                <Campo rotulo="Término real" htmlFor="in-fr" ajuda="Concluir o cartão no quadro preenche sozinho.">
                  <input id="in-fr" type="date" value={f.fimReal} onChange={e => setF({ ...f, fimReal: e.target.value })} />
                </Campo>
              </div>
              {editor && (
                <div className="insp-acoes">
                  <button type="button" className="btn ghost mini" disabled={!mudou} onClick={() => setF(inicial())}>Desfazer</button>
                  <button type="button" className="btn solid mini" disabled={!mudou} onClick={() => void gravarAgenda()}>Gravar e recalcular</button>
                </div>
              )}
            </fieldset>
          )}
        </div>
      )}

      {aba === 'deps' && (
        <div className="insp-corpo">
          <h3 className="insp-sub">Predecessoras</h3>
          {!preds.length && <p className="insp-nota">Nenhuma. A tarefa começa no início do plano (ou na restrição).</p>}
          <ul className="insp-lista">
            {preds.map(r => {
              const x = rotuloDe(r.de_id);
              const agenda = !!SIGLA[r.tipo];
              return (
                <li key={r.id}>
                  <button className="insp-link" onClick={() => !x.externo && onSelecionar(r.de_id)} disabled={x.externo}>
                    <span className="n-cod">{x.cod}</span> {x.tit}
                  </button>
                  {agenda && editor ? (
                    <span className="insp-rel">
                      <Escolha<TipoRelacao> valor={r.tipo} rotulo="Tipo de dependência" opcoes={LIGS} onMudar={v => void mudarRel(r.id, v, r.defasagem)} />
                      <input className="insp-lag" aria-label="Defasagem em dias úteis" defaultValue={String(r.defasagem)}
                        onBlur={e => { const v = Math.round(lerNumero(e.target.value) ?? 0); if (v !== r.defasagem) void mudarRel(r.id, r.tipo, v); }} />
                      <span className="insp-un">d</span>
                    </span>
                  ) : <span className="insp-rel">{SIGLA[r.tipo] ?? r.tipo}{r.defasagem ? ` ${r.defasagem > 0 ? '+' : ''}${r.defasagem}d` : ''}</span>}
                  {editor && <button className="n-bic p" onClick={() => void tirarRel(r.id)} aria-label={`Apagar a dependência de ${x.cod}`}><Ic n="fechar" /></button>}
                </li>
              );
            })}
          </ul>
          {editor && (
            <div className="insp-nova">
              <Escolha<string | null> valor={nova.de} rotulo="Nova predecessora" vazio="Escolha a predecessora" opcoes={opcoesPred} onMudar={v => setNova({ ...nova, de: v })} />
              <Escolha<TipoRelacao> valor={nova.tipo} rotulo="Tipo" opcoes={LIGS} onMudar={v => setNova({ ...nova, tipo: v })} />
              <input className="insp-lag" aria-label="Defasagem em dias úteis" value={nova.defasagem} onChange={e => setNova({ ...nova, defasagem: e.target.value })} />
              <button className="btn ghost mini" disabled={!nova.de} onClick={() => void addPred()}><Ic n="mais" />Ligar</button>
            </div>
          )}
          <h3 className="insp-sub">Sucessoras</h3>
          {!sucs.length && <p className="insp-nota">Nenhuma.</p>}
          <ul className="insp-lista">
            {sucs.map(r => {
              const x = rotuloDe(r.para_id);
              return (
                <li key={r.id}>
                  <button className="insp-link" onClick={() => !x.externo && onSelecionar(r.para_id)} disabled={x.externo}>
                    <span className="n-cod">{x.cod}</span> {x.tit}
                  </button>
                  <span className="insp-rel">{SIGLA[r.tipo] ?? r.tipo}{r.defasagem ? ` ${r.defasagem > 0 ? '+' : ''}${r.defasagem}d` : ''}</span>
                  {editor && <button className="n-bic p" onClick={() => void tirarRel(r.id)} aria-label={`Apagar a dependência com ${x.cod}`}><Ic n="fechar" /></button>}
                </li>
              );
            })}
          </ul>
          <p className="insp-nota">Para ligar a uma tarefa de outro plano, cite o código dela na tarefa e peça a quem edita os dois planos.</p>
        </div>
      )}

      {aba === 'pessoas' && (
        <div className="insp-corpo">
          <p className="insp-nota">Responsável: {it.responsavel ? nome(it.responsavel) : 'ninguém ainda'}. {dados.plano.lanca_horas
            ? `As unidades são a fração do dia (100% é o dia inteiro de ${num(pc.horasDia, 1)} h, 1 FTE); o trabalho em horas, se preenchido, vence as unidades.`
            : 'As unidades são a dedicação à tarefa: 100% é tempo integral (1 FTE), 50% é meio período.'}</p>
          <ul className="insp-lista pessoas">
            {rasc.map((x, k) => (
              <li key={x.registro}>
                <Retrato registro={x.registro} tam="p" decorativo />
                <span className="insp-pessoa">{nome(x.registro)}</span>
                <input className="insp-un-in" aria-label={`Unidades de ${nome(x.registro)} em %`} value={x.unidades} disabled={!editor}
                  onChange={e => setRasc(rasc.map((y, j) => (j === k ? { ...y, unidades: e.target.value } : y)))} /><span className="insp-un">%</span>
                {(dados.plano.lanca_horas || comTrabalho.has(x.registro)) && (
                  <>
                    <input className="insp-un-in" aria-label={`Trabalho de ${nome(x.registro)} em horas`} placeholder="h" value={x.trabalho} disabled={!editor}
                      onChange={e => setRasc(rasc.map((y, j) => (j === k ? { ...y, trabalho: e.target.value } : y)))} /><span className="insp-un">h</span>
                  </>
                )}
                {editor && <button className="n-bic p" onClick={() => setRasc(rasc.filter((_, j) => j !== k))} aria-label={`Tirar ${nome(x.registro)}`}><Ic n="fechar" /></button>}
              </li>
            ))}
          </ul>
          {editor && (
            <>
              <div className="insp-nova">
                <Escolha<number | null> valor={novaPessoa} rotulo="Pessoa" vazio="Pôr alguém" onMudar={setNovaPessoa}
                  opcoes={s.pessoas.filter(p => !rasc.some(x => x.registro === p.registro)).map(p => ({ valor: p.registro, rotulo: p.nome }))} />
                <button className="btn ghost mini" disabled={!novaPessoa} onClick={() => { if (novaPessoa) { setRasc([...rasc, { registro: novaPessoa, unidades: '100', trabalho: '' }]); setNovaPessoa(null); } }}><Ic n="mais" />Pôr</button>
              </div>
              <div className="insp-acoes"><button className="btn solid mini" onClick={() => void gravarPessoas()}>Gravar pessoas</button></div>
            </>
          )}
        </div>
      )}

      {aba === 'base' && (
        <div className="insp-corpo">
          {!b ? <p className="insp-nota">{dados.linha_base.length ? 'A tarefa não estava no plano quando a linha de base foi salva.' : 'Ainda não há linha de base. Salve uma em Ajustes para comparar o plano com o combinado.'}</p> : (
            <dl className="n-pares">
              <div><dt>Início da base</dt><dd className="num">{dataBr(b.inicio)}</dd></div>
              <div><dt>Término da base</dt><dd className="num">{dataBr(b.fim)}</dd></div>
              <div><dt>Duração da base</dt><dd className="num">{b.duracao == null ? '' : emSprints(b.duracao)}</dd></div>
              <div><dt>Variação do início</dt><dd className="num">{fmtVar(varDias(c.inicio, b.inicio), pc.diasSprint)}</dd></div>
              <div><dt>Variação do término</dt><dd className="num">{fmtVar(varDias(c.prazo, b.fim), pc.diasSprint)}</dd></div>
              {b.trabalho_h != null && <div><dt>Trabalho da base</dt><dd className="num">{num(b.trabalho_h, 1)} h</dd></div>}
            </dl>
          )}
        </div>
      )}
      <div className="insp-pe">
        <a className="btn ghost mini" href={`#/t/${it.codigo}`}>Abrir a tarefa</a>
        <span className="insp-atual">Atualizada {dataCurta(it.atualizado_em?.slice(0, 10))}</span>
      </div>
    </aside>
  );
}

/** a variação contra a linha de base: '0,3 sprint de atraso (3 dias úteis)' */
function fmtVar(v: number | null, porSprint: number): string {
  if (v === null) return '';
  if (v === 0) return 'no combinado';
  return `${textoSprints(Math.abs(v), porSprint)} ${v > 0 ? 'de atraso' : 'adiantada'} (${textoDiasUteis(Math.abs(v))})`;
}

