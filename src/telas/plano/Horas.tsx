/* As horas do plano: quem lançou o quê, em que tarefa; a aprovação pela
   gestão do plano (em lote, com motivo ao recusar); e o planejado contra
   o realizado de cada tarefa (estimativa, trabalho alocado e lançado).
   As horas aprovadas são o custo real (AC) do valor agregado. */

import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { acao } from '../../lib/api';
import { chaves, doPlano, useHoras } from '../../lib/consultas';
import { exportarHorasCsv } from '../../lib/exportar';
import { dataCurta, horas, lerNumero, num } from '../../lib/formato';
import { useNome, useSessao } from '../../lib/sessao';
import type { Hora } from '../../lib/tipos';
import { hoje, iso } from '../../motor/datas';
import { horasPorDia } from '../../motor/recursos';
import { Alerta, Campo, Dialogo, Erro, Escolha, Esqueleto, type Opcao, Pill, useAvisos, useConfirmar, Vazio } from '../../ui/comum';
import { Ic } from '../../ui/icones';
import { CampoData } from '../Tarefa';
import { usePlanoAtual } from './contexto';

export const CATEGORIAS: Record<Hora['categoria'], string> = {
  desenvolvimento: 'Desenvolvimento', pesquisa: 'Pesquisa', teste: 'Teste', documentacao: 'Documentação',
  reuniao: 'Reunião', gestao: 'Gestão', outro: 'Outro',
};
const OP_CATEGORIA: Opcao<Hora['categoria']>[] = (Object.keys(CATEGORIAS) as Hora['categoria'][]).map(k => ({ valor: k, rotulo: CATEGORIAS[k] }));

export function PillEstado({ h }: { h: Pick<Hora, 'estado' | 'motivo'> }) {
  if (h.estado === 'aprovado') return <Pill tom="nominal">Aprovado</Pill>;
  if (h.estado === 'recusado') return <span title={h.motivo ?? undefined}><Pill tom="critical">Recusado</Pill></span>;
  return <Pill tom="idle">Enviado</Pill>;
}

type Vista = 'lancamentos' | 'tarefas';

export default function Horas() {
  const { id, dados, pc, gestor, codigo } = usePlanoAtual();
  const s = useSessao();
  const nome = useNome();
  const qc = useQueryClient();
  const eu = s.perfil.registro;
  const q = useHoras(id);
  const { avisar, falhou } = useAvisos();
  const { confirmar, elemento } = useConfirmar();
  const [vista, setVista] = useState<Vista>('lancamentos');
  const [quem, setQuem] = useState<'minhas' | 'todas'>(gestor ? 'todas' : 'minhas');
  const [estado, setEstado] = useState<'todos' | Hora['estado']>(gestor ? 'enviado' : 'todos');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [editando, setEditando] = useState<Hora | 'nova' | null>(null);
  const [recusar, setRecusar] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const todas = q.data ?? [];
  const lista = useMemo(() => todas.filter(h => (quem === 'todas' || h.registro === eu) && (estado === 'todos' || h.estado === estado)), [todas, quem, estado, eu]);
  const total = lista.reduce((t, h) => t + Number(h.horas), 0);
  const selecionaveis = lista.filter(h => gestor && h.registro !== eu);
  const tarefasOp = useMemo(() => opcoesDeTarefa(pc), [pc]);

  const recarregar = () => Promise.all([qc.invalidateQueries({ queryKey: chaves.horas(id) }), ...doPlano(id).map(k => qc.invalidateQueries({ queryKey: k }))]);

  const decidir = async (est: Hora['estado'], mot?: string) => {
    setOcupado(true);
    try {
      await acao('pj_horas_decidir', { ids: [...sel], estado: est, motivo: mot ?? null });
      await recarregar();
      avisar(est === 'aprovado' ? `${sel.size} ${sel.size === 1 ? 'lançamento aprovado' : 'lançamentos aprovados'}.` : est === 'recusado' ? 'Recusado: quem lançou foi avisado.' : 'Voltou a enviado.');
      setSel(new Set());
      setRecusar(false);
      setMotivo('');
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  const excluir = async (h: Hora) => {
    if (!await confirmar('Excluir o lançamento?', `${horas(Number(h.horas))} em ${dataCurta(h.data)}.`, { sim: 'Excluir', perigo: true })) return;
    try { await acao('pj_horas_excluir', { id: h.id }); await recarregar(); avisar('Lançamento excluído.'); } catch (e) { falhou(e); }
  };

  if (q.isLoading) return <Esqueleto />;
  if (q.isError) return <Erro erro={q.error} tentar={() => q.refetch()} />;

  return (
    <div className="hr">
      <div className="ferramentas">
        <div className="seg" role="tablist" aria-label="Vista">
          <button role="tab" aria-selected={vista === 'lancamentos'} className={vista === 'lancamentos' ? 'on' : ''} onClick={() => setVista('lancamentos')}>Lançamentos</button>
          <button role="tab" aria-selected={vista === 'tarefas'} className={vista === 'tarefas' ? 'on' : ''} onClick={() => setVista('tarefas')}>Planejado e realizado</button>
        </div>
        {vista === 'lancamentos' && <>
          <div className="seg" role="group" aria-label="De quem">
            <button className={quem === 'minhas' ? 'on' : ''} aria-pressed={quem === 'minhas'} onClick={() => setQuem('minhas')}>Minhas</button>
            <button className={quem === 'todas' ? 'on' : ''} aria-pressed={quem === 'todas'} onClick={() => setQuem('todas')}>Todas</button>
          </div>
          {(['todos', 'enviado', 'aprovado', 'recusado'] as const).map(k => (
            <button key={k} className={`chip${estado === k ? ' on' : ''}`} aria-pressed={estado === k} onClick={() => { setEstado(k); setSel(new Set()); }}>
              {k === 'todos' ? 'Todos' : k === 'enviado' ? 'A aprovar' : k === 'aprovado' ? 'Aprovados' : 'Recusados'}
            </button>
          ))}
        </>}
        <span className="total">{vista === 'lancamentos' ? `${lista.length} lançamentos, ${horas(total)}` : ''}</span>
        <button className="btn ghost mini" onClick={() => exportarHorasCsv(codigo, todas, nome, id => pc.porId.get(id ?? '')?.codigo ?? '')}><Ic n="baixar" />CSV</button>
        {dados.plano.lanca_horas && <button className="btn claro mini" onClick={() => setEditando('nova')}><Ic n="mais" />Lançar horas</button>}
      </div>
      {!dados.plano.lanca_horas && (
        <Alerta tom="idle" titulo="Este plano vai por sprint, sem horas">
          As horas já lançadas ficam aqui para consulta, correção e aprovação; lançamento novo, não.{gestor ? <> Para voltar a lançar, ligue as horas em <a href={`#/p/${codigo}/ajustes`}>Ajustes</a>.</> : ''}
        </Alerta>
      )}

      {vista === 'tarefas' ? <PlanejadoRealizado horasLancadas={todas} /> : (
        <>
          {gestor && sel.size > 0 && (
            <div className="barra-lote" role="toolbar" aria-label="Ações nos selecionados">
              <b>{sel.size} {sel.size === 1 ? 'selecionado' : 'selecionados'}</b>
              <button className="btn claro mini" disabled={ocupado} onClick={() => void decidir('aprovado')}><Ic n="check" />Aprovar</button>
              <button className="btn ghost mini" disabled={ocupado} onClick={() => setRecusar(true)}>Recusar</button>
              <button className="btn ghost mini" disabled={ocupado} onClick={() => void decidir('enviado')}>Voltar a enviado</button>
              <button className="btn ghost mini" onClick={() => setSel(new Set())}>Limpar</button>
            </div>
          )}
          {lista.length === 0 ? (
            <Vazio icone="horas" titulo="Nenhum lançamento aqui" texto={estado === 'enviado' ? 'Nada esperando aprovação.' : 'Lance as horas trabalhadas no plano: elas viram o custo real do valor agregado.'} />
          ) : (
            <div className="tabela-rola">
              <table className="tabela trabalho">
                <thead>
                  <tr>
                    {gestor && (
                      <th className="sel">
                        <input type="checkbox" aria-label="Selecionar todos" checked={selecionaveis.length > 0 && selecionaveis.every(h => sel.has(h.id))}
                          onChange={e => setSel(e.target.checked ? new Set(selecionaveis.map(h => h.id)) : new Set())} />
                      </th>
                    )}
                    <th>Data</th><th>Pessoa</th><th>Tarefa</th><th>Categoria</th><th className="num">Horas</th><th>Descrição</th><th>Estado</th><th><span className="sr">Ações</span></th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map(h => {
                    const it = h.atividade_id ? pc.porId.get(h.atividade_id) : null;
                    const meu = h.registro === eu;
                    const podeEditar = gestor || (meu && h.estado !== 'aprovado');
                    return (
                      <tr key={h.id} className={sel.has(h.id) ? 'sel' : undefined}>
                        {gestor && (
                          <td className="sel">
                            {!meu && <input type="checkbox" aria-label={`Selecionar ${dataCurta(h.data)} de ${nome(h.registro)}`} checked={sel.has(h.id)}
                              onChange={e => setSel(st => { const n = new Set(st); if (e.target.checked) n.add(h.id); else n.delete(h.id); return n; })} />}
                          </td>
                        )}
                        <td>{dataCurta(h.data)}</td>
                        <td>{nome(h.registro)}</td>
                        <td className="nome">{it ? <a href={`#/t/${it.codigo}`}><span className="cod">{it.codigo}</span> {it.titulo}</a> : <span className="mini">O plano</span>}</td>
                        <td>{CATEGORIAS[h.categoria]}</td>
                        <td className="num">{num(Number(h.horas), 2)}</td>
                        <td className="hr-desc" title={h.descricao ?? undefined}>{h.descricao ?? ''}{h.estado === 'recusado' && h.motivo && <span className="hr-motivo">Motivo: {h.motivo}</span>}</td>
                        <td><PillEstado h={h} /></td>
                        <td className="acoes">
                          {podeEditar && <button className="icbtn sm" aria-label="Editar o lançamento" onClick={() => setEditando(h)}><Ic n="editar" /></button>}
                          {podeEditar && <button className="icbtn sm" aria-label="Excluir o lançamento" onClick={() => void excluir(h)}><Ic n="lixo" /></button>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {editando && (
        <EditorHora planoId={id} hora={editando === 'nova' ? null : editando} tarefas={tarefasOp} escolherPessoa={gestor}
          pessoas={[...new Set([...dados.engajamentos.map(e => e.registro), ...dados.alocacoes.map(a => a.registro), ...(eu ? [eu] : [])])]}
          onFechar={() => setEditando(null)} onSalvo={recarregar} />
      )}
      <Dialogo aberto={recusar} onFechar={() => setRecusar(false)} titulo={`Recusar ${sel.size} ${sel.size === 1 ? 'lançamento' : 'lançamentos'}`}
        rodape={<><button className="btn ghost" onClick={() => setRecusar(false)}>Cancelar</button><button className="btn danger" disabled={!motivo.trim() || ocupado} onClick={() => void decidir('recusado', motivo.trim())}>Recusar</button></>}>
        <Campo rotulo="Motivo" htmlFor="hr-motivo" ajuda="Quem lançou recebe o motivo no aviso.">
          <textarea id="hr-motivo" rows={3} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ex.: lançar na tarefa certa, horas acima do combinado" />
        </Campo>
      </Dialogo>
      {elemento}
    </div>
  );
}

/** As tarefas (folhas) do plano para escolher num lançamento. */
export function opcoesDeTarefa(pc: ReturnType<typeof usePlanoAtual>['pc']): Opcao<string | null>[] {
  return [
    { valor: null, rotulo: 'Sem tarefa (o plano)', sub: 'Gestão, reuniões gerais' },
    ...pc.arvore.lista.filter(n => !n.filhos.length && n.item.cartao.tipo !== 'marco')
      .map(n => ({ valor: n.item.id as string | null, rotulo: `${n.item.cartao.codigo} ${n.item.cartao.titulo}`, sub: n.eap })),
  ];
}

export function EditorHora({ planoId, hora, tarefas, escolherPessoa, pessoas, onFechar, onSalvo, tarefaInicial }: {
  planoId: string;
  hora: Hora | null;
  tarefas: Opcao<string | null>[];
  escolherPessoa?: boolean;
  pessoas?: number[];
  onFechar: () => void;
  onSalvo: () => Promise<unknown>;
  tarefaInicial?: string | null;
}) {
  const s = useSessao();
  const nome = useNome();
  const { avisar, falhou } = useAvisos();
  const [data, setData] = useState<string | null>(hora?.data ?? iso(hoje()));
  const [h, setH] = useState(hora ? num(Number(hora.horas), 2) : '');
  const [tarefa, setTarefa] = useState<string | null>(hora?.atividade_id ?? tarefaInicial ?? null);
  const [categoria, setCategoria] = useState<Hora['categoria']>(hora?.categoria ?? 'desenvolvimento');
  const [desc, setDesc] = useState(hora?.descricao ?? '');
  const [registro, setRegistro] = useState<number | null>(hora?.registro ?? s.perfil.registro);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const salvar = async () => {
    setErro(null);
    const n = lerNumero(h);
    if (!data || data > iso(hoje())) { setErro('A data não pode ser no futuro.'); return; }
    if (n === null || n <= 0 || n > 24) { setErro('As horas vão de 0,25 a 24 por lançamento.'); return; }
    setOcupado(true);
    try {
      await acao('pj_horas_salvar', { id: hora?.id ?? null, plano_id: planoId, registro, atividade_id: tarefa, data, horas: n, categoria, descricao: desc });
      await onSalvo();
      avisar(hora ? 'Lançamento salvo.' : 'Horas lançadas.');
      onFechar();
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  return (
    <Dialogo aberto onFechar={onFechar} titulo={hora ? 'Editar o lançamento' : 'Lançar horas'}
      rodape={<><button className="btn ghost" onClick={onFechar}>Cancelar</button><button className="btn claro" disabled={ocupado} onClick={salvar}>{ocupado ? 'Salvando' : 'Salvar'}</button></>}>
      <div className="form-grade">
        {escolherPessoa && pessoas && (
          <Campo rotulo="Pessoa" htmlFor="hr-pessoa">
            <Escolha id="hr-pessoa" valor={registro} opcoes={pessoas.map(r => ({ valor: r as number | null, rotulo: nome(r) }))} onMudar={setRegistro} />
          </Campo>
        )}
        <Campo rotulo="Data" htmlFor="hr-data"><CampoData id="hr-data" valor={data} onMudar={setData} /></Campo>
        <Campo rotulo="Horas" htmlFor="hr-h" erro={erro}><input id="hr-h" inputMode="decimal" value={h} autoFocus onChange={e => setH(e.target.value)} placeholder="Ex.: 2,5" /></Campo>
        <Campo rotulo="Categoria" htmlFor="hr-cat"><Escolha id="hr-cat" valor={categoria} opcoes={OP_CATEGORIA} onMudar={setCategoria} /></Campo>
      </div>
      <Campo rotulo="Tarefa" htmlFor="hr-tarefa"><Escolha id="hr-tarefa" valor={tarefa} opcoes={tarefas} onMudar={setTarefa} /></Campo>
      <Campo rotulo="O que foi feito" htmlFor="hr-desc"><textarea id="hr-desc" rows={3} value={desc} onChange={e => setDesc(e.target.value)} /></Campo>
      {hora?.estado === 'recusado' && hora.motivo && <p className="mini">Recusado: {hora.motivo}. Ao salvar, volta para aprovação.</p>}
    </Dialogo>
  );
}

/** Estimativa, trabalho alocado e horas lançadas por tarefa (o "uso da tarefa"). */
function PlanejadoRealizado({ horasLancadas }: { horasLancadas: Hora[] }) {
  const { pc } = usePlanoAtual();
  const linhas = useMemo(() => {
    const lanc = new Map<string, { aprov: number; env: number }>();
    for (const h of horasLancadas) {
      if (!h.atividade_id || h.estado === 'recusado') continue;
      const x = lanc.get(h.atividade_id) ?? { aprov: 0, env: 0 };
      if (h.estado === 'aprovado') x.aprov += Number(h.horas); else x.env += Number(h.horas);
      lanc.set(h.atividade_id, x);
    }
    return pc.arvore.lista.filter(n => !n.filhos.length && n.item.cartao.tipo !== 'marco').map(n => {
      const it = n.item.cartao;
      const c = pc.resultado.itens.get(it.id);
      const dur = c ? c.cf - c.ce : 0;
      const alocado = pc.alocacoes.filter(a => a.atividadeId === it.id).reduce((t, a) => t + horasPorDia(a, dur, pc.horasDia) * dur, 0);
      const l = lanc.get(it.id) ?? { aprov: 0, env: 0 };
      const plan = it.estimativa_h ?? (alocado || null);
      return { it, eap: n.eap, estimativa: it.estimativa_h, alocado, aprov: l.aprov, env: l.env, plan, saldo: plan === null ? null : plan - l.aprov - l.env };
    });
  }, [pc, horasLancadas]);
  const tot = linhas.reduce((t, l) => ({ est: t.est + (l.estimativa ?? 0), alo: t.alo + l.alocado, ap: t.ap + l.aprov, en: t.en + l.env }), { est: 0, alo: 0, ap: 0, en: 0 });
  if (!linhas.length) return <Vazio icone="horas" titulo="Sem tarefas" />;
  return (
    <div className="tabela-rola">
      <table className="tabela trabalho">
        <thead>
          <tr><th>EAP</th><th>Tarefa</th><th className="num">Estimativa</th><th className="num">Alocado</th><th className="num">Aprovado</th><th className="num">A aprovar</th><th className="num">Saldo</th><th className="num">% gasto</th></tr>
        </thead>
        <tbody>
          {linhas.map(l => {
            const gasto = l.plan ? (l.aprov + l.env) / l.plan * 100 : null;
            return (
              <tr key={l.it.id}>
                <td className="reg">{l.eap}</td>
                <td className="nome"><a href={`#/t/${l.it.codigo}`}><span className="cod">{l.it.codigo}</span> {l.it.titulo}</a></td>
                <td className="num">{l.estimativa === null ? '' : num(l.estimativa, 1)}</td>
                <td className="num">{l.alocado ? num(l.alocado, 1) : ''}</td>
                <td className="num">{l.aprov ? num(l.aprov, 1) : ''}</td>
                <td className="num">{l.env ? num(l.env, 1) : ''}</td>
                <td className={`num${l.saldo !== null && l.saldo < 0 ? ' neg' : ''}`}>{l.saldo === null ? '' : num(l.saldo, 1)}</td>
                <td className={`num${gasto !== null && gasto > 100 ? ' neg' : ''}`}>{gasto === null ? '' : `${num(gasto, 0)}%`}{gasto !== null && l.it.progresso < gasto - 15 && l.it.status !== 'concluida' && <span className="hr-alerta" title="O gasto está bem à frente do progresso"> !</span>}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr><th colSpan={2}>Total</th><td className="num">{num(tot.est, 1)}</td><td className="num">{num(tot.alo, 1)}</td><td className="num">{num(tot.ap, 1)}</td><td className="num">{num(tot.en, 1)}</td><td /><td /></tr>
        </tfoot>
      </table>
    </div>
  );
}
