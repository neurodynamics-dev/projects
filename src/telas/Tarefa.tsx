/* A tarefa: o cartão do SOMA inteiro, como no quadro do portal (os
   mesmos campos, o mesmo histórico, os mesmos avisos), com a descrição
   em Markdown (listas de verificação que se marcam na leitura), os
   comentários com @menções e o que o cronograma sabe dela. Abre como
   página (#/t/COD) e dentro do quadro kanban. */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { PORTAL_URL } from '../config';
import { acao, rpc } from '../lib/api';
import { chaves, doPlano, useCarteira, useCartao, useComentarios, useItemDoCartao, useLog, useNomeDoGrupo } from '../lib/consultas';
import { dataBr, dataHora, horas, lerNumero, num, relativo } from '../lib/formato';
import { ativoNaEquipe, useNome, useSessao } from '../lib/sessao';
import type { Cartao, Comentario, EventoLog, Prioridade, StatusCartao } from '../lib/tipos';
import { contarTarefas } from '../md/markdown';
import {
  Avatar, Cab, Campo, Erro, Escolha, Esqueleto, type Opcao, PRIORIDADE, STATUS_CARTAO, useAvisos, useConfirmar, Vazio,
} from '../ui/comum';
import { Ic } from '../ui/icones';
import { MdEditor, MdVista, useMencoes } from '../ui/Markdown';

export default function Tarefa({ codigo }: { codigo: string }) {
  return <ConteudoTarefa codigo={codigo.toUpperCase()} />;
}

const OP_STATUS: Opcao<StatusCartao>[] = (Object.keys(STATUS_CARTAO) as StatusCartao[]).map(k => ({ valor: k, rotulo: STATUS_CARTAO[k] }));
const OP_PRIORIDADE: Opcao<Prioridade>[] = (['urgente', 'alta', 'media', 'baixa'] as Prioridade[]).map(k => ({ valor: k, rotulo: PRIORIDADE[k] }));
const MODO: Record<string, string> = { automatico: 'Automático', manual: 'Manual' };
const RESTRICAO: Record<string, string> = {
  asap: 'O mais breve possível', alap: 'O mais tarde possível', mso: 'Deve iniciar em', mfo: 'Deve terminar em',
  snet: 'Não iniciar antes de', snlt: 'Não iniciar depois de', fnet: 'Não terminar antes de', fnlt: 'Não terminar depois de',
};

export function ConteudoTarefa({ codigo, compacto, onAbrirPagina }: { codigo: string; compacto?: boolean; onAbrirPagina?: () => void }) {
  const q = useCartao(codigo);
  const c = q.data;
  if (q.isLoading) return <Esqueleto linhas={8} />;
  if (q.isError) return <Erro erro={q.error} tentar={() => q.refetch()} />;
  if (!c) {
    return (
      <Vazio icone="alerta" titulo={`${codigo} não encontrada`} texto="O código pode estar errado, a tarefa pode ter sido arquivada, ou o quadro da equipe não está visível para a sua conta.">
        <a className="btn ghost mini" href="#/minhas">Minhas tarefas</a>
      </Vazio>
    );
  }
  return <TarefaAberta c={c} compacto={compacto} onAbrirPagina={onAbrirPagina} />;
}

function TarefaAberta({ c, compacto, onAbrirPagina }: { c: Cartao; compacto?: boolean; onAbrirPagina?: () => void }) {
  const s = useSessao();
  const nome = useNome();
  const qc = useQueryClient();
  const { avisar, falhou } = useAvisos();
  const item = useItemDoCartao(c.id);
  const carteira = useCarteira();
  const pode = useQuery({ queryKey: ['pode', c.id], queryFn: () => rpc<boolean>('posso_editar_atividade', { p_id: c.id }), staleTime: 5 * 60_000 });
  const plano = item.data ? carteira.data?.find(e => e.plano_id === item.data!.plano_id) ?? null : null;
  const nomeDoGrupo = useNomeDoGrupo();
  const grupoAmigavel = nomeDoGrupo(c.grupo_id ?? c.grupo);
  const editavel = !!pode.data || !!(plano && c.responsavel === s.perfil.registro);
  const [editandoTitulo, setEditandoTitulo] = useState(false);
  const [titulo, setTitulo] = useState(c.titulo);
  const [ocupado, setOcupado] = useState(false);

  const invalidar = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: chaves.cartao(c.codigo) }),
      qc.invalidateQueries({ queryKey: chaves.log(c.id) }),
      qc.invalidateQueries({ queryKey: ['item', c.id] }),
      ...(item.data ? doPlano(item.data.plano_id).map(k => qc.invalidateQueries({ queryKey: k })) : []),
    ]);
  };
  const editar = async (campos: Record<string, unknown>, msg?: string) => {
    setOcupado(true);
    try {
      await acao('atividade_editar', { id: c.id, ...campos });
      await invalidar();
      if (msg) avisar(msg);
      return true;
    } catch (e) { falhou(e); return false; } finally { setOcupado(false); }
  };

  const pessoasOp = useMemo(() => s.membros.filter(ativoNaEquipe).map(m => ({ valor: m.registro as number | null, rotulo: m.nome, sub: m.cargo ?? undefined })), [s.membros]);
  const hoje = new Date().toISOString().slice(0, 10);
  const atrasada = c.status !== 'concluida' && !!c.prazo && c.prazo < hoje;

  const salvarTitulo = async () => {
    const t = titulo.trim();
    if (!t || t === c.titulo) { setEditandoTitulo(false); return; }
    if (await editar({ titulo: t })) setEditandoTitulo(false);
  };
  // na página, o lápis fica fora do h1: o nome do título é só o título
  const botaoTitulo = editavel && !editandoTitulo
    ? <button className="icbtn sm" aria-label="Editar o título" onClick={() => { setTitulo(c.titulo); setEditandoTitulo(true); }}><Ic n="editar" /></button>
    : null;
  const tituloEl = editandoTitulo ? (
    <span className="tf-titulo-ed">
      <input autoFocus value={titulo} maxLength={300} aria-label="Título" onChange={e => setTitulo(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') void salvarTitulo(); if (e.key === 'Escape') { e.stopPropagation(); setEditandoTitulo(false); } }} />
      <button className="btn claro mini" disabled={ocupado} onClick={() => void salvarTitulo()}>Salvar</button>
      <button className="btn ghost mini" onClick={() => setEditandoTitulo(false)}>Cancelar</button>
    </span>
  ) : (
    <span className="tf-titulo">
      {c.titulo}
      {compacto && botaoTitulo}
    </span>
  );

  const cabecalho = compacto ? (
    <div className="tf-cab">
      <div className="tf-cab-linha">
        <span className="cod">{c.codigo}</span>
        <span className="tf-grupo">{grupoAmigavel}</span>
        {onAbrirPagina && <button className="btn ghost mini" onClick={onAbrirPagina}><Ic n="expandir" />Abrir a página</button>}
      </div>
      {tituloEl}
    </div>
  ) : (
    <Cab voltar={plano ? { href: `#/p/${plano.codigo}/gantt`, rotulo: `${plano.codigo} ${plano.nome}` } : { href: '#/minhas', rotulo: 'Minhas tarefas' }}
      eyebrow={item.data ? ROTULO_TIPO[item.data.tipo] ?? 'Tarefa' : grupoAmigavel} titulo={tituloEl} aposTitulo={botaoTitulo} codigo={c.codigo}
      meta={<>
        <span className={`pill${c.status === 'concluida' ? ' st-signal' : ''}`}>{c.status === 'concluida' && <span className="dt" aria-hidden="true" />}{STATUS_CARTAO[c.status]}</span>
        {atrasada && <span className="pill st-critical"><span className="dt" aria-hidden="true" />Atrasada</span>}
        {c.sinalizada && <span className="pill st-caution"><span className="dt" aria-hidden="true" />Sinalizada</span>}
        <a href={`${PORTAL_URL}/#/atividades/card/${c.codigo}`} target="_blank" rel="noopener noreferrer">Abrir no SOMA</a>
      </>} />
  );

  return (
    <div className={`tf${compacto ? ' compacto' : ''}`}>
      {cabecalho}
      <div className="tf-grade">
        <div className="tf-principal">
          <Descricao c={c} editavel={editavel} plano={plano?.codigo ?? null} salvar={d => editar({ descricao: d })} />
          <Comentarios c={c} plano={plano?.codigo ?? null} />
          <Historico atividadeId={c.id} />
        </div>

        <aside className="tf-lado">
          <section className="painel tf-campos">
            <Campo rotulo="Status" htmlFor={`st-${c.id}`}>
              <Escolha id={`st-${c.id}`} valor={c.status} opcoes={OP_STATUS} desativado={!editavel || ocupado}
                onMudar={v => void editar({ status: v }, v === 'concluida' ? `${c.codigo} concluída.` : undefined)} />
            </Campo>
            <Campo rotulo="Prioridade" htmlFor={`pr-${c.id}`}>
              <Escolha id={`pr-${c.id}`} valor={c.prioridade} opcoes={OP_PRIORIDADE} desativado={!editavel || ocupado} onMudar={v => void editar({ prioridade: v })} />
            </Campo>
            <Campo rotulo="Responsável" htmlFor={`rp-${c.id}`}>
              <Escolha id={`rp-${c.id}`} valor={c.responsavel} vazio="Sem responsável" desativado={!editavel || ocupado}
                opcoes={[{ valor: null, rotulo: 'Sem responsável' }, ...pessoasOp]} onMudar={v => void editar({ responsavel: v })} />
            </Campo>
            <Pessoas c={c} editavel={editavel && !ocupado} opcoes={pessoasOp} salvar={p => editar({ pessoas: p })} />
            <Campo rotulo={item.data ? 'Término (prazo)' : 'Prazo'} htmlFor={`pz-${c.id}`} ajuda={item.data ? 'No plano, o término vem do cronograma: mudar aqui muda a duração.' : undefined}>
              <CampoData key={c.prazo ?? ''} id={`pz-${c.id}`} valor={c.prazo} desativado={!editavel || ocupado} atrasado={atrasada}
                onMudar={v => void editar({ prazo: v })} />
            </Campo>
            <Estimativa c={c} editavel={editavel && !ocupado} salvar={v => editar({ estimativa_h: v })} />
            <Etiquetas c={c} editavel={editavel && !ocupado} salvar={v => editar({ etiquetas: v })} />
          </section>

          {item.data && (
            <section className="painel">
              <div className="painel-cab"><h2>No cronograma</h2>{plano && <a className="btn ghost mini" href={`#/p/${plano.codigo}/gantt`}>{plano.codigo}</a>}</div>
              <dl className="spec">
                <dt>Tipo</dt><dd>{item.data.tipo === 'marco' ? 'Marco' : item.data.tipo === 'fase' ? 'Fase' : 'Tarefa'}</dd>
                <dt>Início</dt><dd>{dataBr(item.data.inicio)}</dd>
                <dt>Término</dt><dd>{dataBr(c.prazo)}</dd>
                <dt>Duração</dt><dd>{item.data.duracao === null ? '' : `${num(item.data.duracao, 1)} ${item.data.duracao === 1 ? 'dia útil' : 'dias úteis'}`}</dd>
                <dt>Concluído</dt><dd>{num(item.data.progresso, 0)}%</dd>
                <dt>Agendamento</dt><dd>{MODO[item.data.modo] ?? item.data.modo}</dd>
                <dt>Restrição</dt><dd>{RESTRICAO[item.data.restricao] ?? item.data.restricao}{item.data.restricao_data ? ` ${dataBr(item.data.restricao_data)}` : ''}</dd>
                {item.data.data_limite && <><dt>Data-limite</dt><dd>{dataBr(item.data.data_limite)}</dd></>}
                {item.data.inicio_real && <><dt>Início real</dt><dd>{dataBr(item.data.inicio_real)}</dd></>}
                {item.data.fim_real && <><dt>Término real</dt><dd>{dataBr(item.data.fim_real)}</dd></>}
              </dl>
            </section>
          )}

          <section className="painel tf-meta">
            <dl className="spec">
              <dt>Criada</dt><dd>{dataHora(c.criado_em)}{c.criado_por ? `, por ${nome(c.criado_por)}` : ''}</dd>
              <dt>Atualizada</dt><dd>{relativo(c.atualizado_em)}</dd>
              {c.concluida_em && <><dt>Concluída</dt><dd>{dataHora(c.concluida_em)}</dd></>}
            </dl>
            {compacto && <a className="btn ghost mini" href={`${PORTAL_URL}/#/atividades/card/${c.codigo}`} target="_blank" rel="noopener noreferrer">Abrir no SOMA</a>}
          </section>
        </aside>
      </div>
    </div>
  );
}

/** Uma data que só grava ao sair do campo (digitar o ano não grava o ano 0002). */
export function CampoData({ id, valor, onMudar, desativado, atrasado }: {
  id?: string; valor: string | null; onMudar: (v: string | null) => void; desativado?: boolean; atrasado?: boolean;
}) {
  const [v, setV] = useState(valor ?? '');
  const fim = () => {
    if ((v || null) === (valor || null)) return;
    if (v && !/^(19|20)\d{2}-\d{2}-\d{2}$/.test(v)) { setV(valor ?? ''); return; }
    onMudar(v || null);
  };
  return (
    <input id={id} type="date" value={v} disabled={desativado} className={atrasado ? 'atrasado' : undefined}
      onChange={e => setV(e.target.value)} onBlur={fim} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
  );
}

function Descricao({ c, editavel, plano, salvar }: { c: Cartao; editavel: boolean; plano: string | null; salvar: (d: string | null) => Promise<boolean> }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(c.descricao ?? '');
  const t = contarTarefas(c.descricao ?? '');
  const gravar = async () => { if (await salvar(texto.trim() || null)) setEditando(false); };
  return (
    <section className="painel tf-desc">
      <div className="painel-cab">
        <h2>Descrição</h2>
        {t.total > 0 && !editando && <span className="mini tf-check"><Ic n="caixa" />{t.feitas} de {t.total}</span>}
        {editavel && !editando && <button className="btn ghost mini" onClick={() => { setTexto(c.descricao ?? ''); setEditando(true); }}><Ic n="editar" />Editar</button>}
      </div>
      {editando ? (
        <>
          <MdEditor valor={texto} onMudar={setTexto} rotulo="Descrição" ocultarRotulo plano={plano} linhas={10} autoFocus onEnviar={() => void gravar()}
            placeholder="Contexto, critérios de aceite, links. - [ ] cria uma lista de verificação." />
          <div className="tf-acoes">
            <button className="btn claro mini" onClick={() => void gravar()}>Salvar</button>
            <button className="btn ghost mini" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
        </>
      ) : (
        <MdVista fonte={c.descricao} plano={plano} vazio="Sem descrição." onAlternar={editavel ? d => void salvar(d) : undefined} />
      )}
    </section>
  );
}

function Pessoas({ c, editavel, opcoes, salvar }: { c: Cartao; editavel: boolean; opcoes: Opcao<number | null>[]; salvar: (p: number[]) => Promise<boolean> }) {
  const nome = useNome();
  const outras = c.pessoas.filter(p => p !== c.responsavel);
  return (
    <Campo rotulo="Pessoas">
      <div className="tf-pessoas">
        {outras.map(r => (
          <span key={r} className="pessoa-chip">
            <Avatar registro={r} tamanho={20} decorativo /> {nome(r)}
            {editavel && <button className="icbtn sm" aria-label={`Tirar ${nome(r)}`} onClick={() => void salvar(outras.filter(x => x !== r))}><Ic n="fechar" /></button>}
          </span>
        ))}
        {!outras.length && <span className="mini">Ninguém além do responsável.</span>}
        {editavel && (
          <Escolha valor={null} vazio="Incluir pessoa" rotulo="Incluir pessoa" className="tf-incluir"
            opcoes={opcoes.filter(o => o.valor !== c.responsavel && !outras.includes(o.valor as number))}
            onMudar={v => { if (v) void salvar([...outras, v]); }} />
        )}
      </div>
    </Campo>
  );
}

function Estimativa({ c, editavel, salvar }: { c: Cartao; editavel: boolean; salvar: (v: number | null) => Promise<boolean> }) {
  const [v, setV] = useState(c.estimativa_h === null ? '' : num(c.estimativa_h, 2));
  const fim = () => {
    const n = v.trim() ? lerNumero(v) : null;
    if (v.trim() && (n === null || n < 0)) { setV(c.estimativa_h === null ? '' : num(c.estimativa_h, 2)); return; }
    if (n !== c.estimativa_h) void salvar(n);
  };
  return (
    <Campo rotulo="Estimativa (horas)" htmlFor={`es-${c.id}`} ajuda={c.estimativa_h ? horas(c.estimativa_h) : undefined}>
      <input id={`es-${c.id}`} inputMode="decimal" value={v} disabled={!editavel} placeholder="Sem estimativa"
        onChange={e => setV(e.target.value)} onBlur={fim} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
    </Campo>
  );
}

function Etiquetas({ c, editavel, salvar }: { c: Cartao; editavel: boolean; salvar: (v: string[]) => Promise<boolean> }) {
  const [v, setV] = useState(c.etiquetas.join(', '));
  const fim = () => {
    const lista = [...new Set(v.split(',').map(x => x.trim()).filter(Boolean))];
    if (lista.join(',') !== c.etiquetas.join(',')) void salvar(lista);
  };
  return (
    <Campo rotulo="Etiquetas" htmlFor={`et-${c.id}`} ajuda="Separadas por vírgula.">
      <input id={`et-${c.id}`} value={v} disabled={!editavel} placeholder="Nenhuma" onChange={e => setV(e.target.value)} onBlur={fim}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
    </Campo>
  );
}

/* ---------------- comentários ---------------- */

function Comentarios({ c, plano }: { c: Cartao; plano: string | null }) {
  const s = useSessao();
  const q = useComentarios(c.id);
  const qc = useQueryClient();
  const mencoes = useMencoes();
  const { falhou } = useAvisos();
  const { confirmar, elemento } = useConfirmar();
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [editando, setEditando] = useState<{ id: string; texto: string } | null>(null);
  const recarregar = () => Promise.all([
    qc.invalidateQueries({ queryKey: chaves.comentarios(c.id) }),
    qc.invalidateQueries({ queryKey: chaves.cartao(c.codigo) }),
  ]);

  const enviar = async () => {
    const corpo = texto.trim();
    if (!corpo) return;
    setOcupado(true);
    try {
      await acao('atividade_comentar', { atividade_id: c.id, corpo, mencionados: mencoes(corpo) });
      setTexto('');
      await recarregar();
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };
  const salvarEdicao = async () => {
    if (!editando) return;
    const corpo = editando.texto.trim();
    if (!corpo) return;
    try {
      await acao('atividade_comentario_editar', { id: editando.id, corpo, mencionados: mencoes(corpo) });
      setEditando(null);
      await recarregar();
    } catch (e) { falhou(e); }
  };
  const excluir = async (k: Comentario) => {
    if (!await confirmar('Excluir o comentário?', 'O comentário sai da tarefa para todos.', { sim: 'Excluir', perigo: true })) return;
    try { await acao('atividade_comentario_excluir', { id: k.id }); await recarregar(); } catch (e) { falhou(e); }
  };
  // marcar uma caixa num comentário próprio edita o comentário
  const alternar = async (k: Comentario, corpo: string) => {
    try { await acao('atividade_comentario_editar', { id: k.id, corpo, mencionados: k.mencionados ?? [] }); await recarregar(); } catch (e) { falhou(e); }
  };

  const lista = q.data ?? [];
  return (
    <section className="painel tf-coment">
      <div className="painel-cab"><h2>Comentários</h2>{lista.length > 0 && <span className="mini">{lista.length}</span>}</div>
      {q.isError && <Erro erro={q.error} tentar={() => q.refetch()} />}
      <ol className="tf-lista-coment">
        {lista.map(k => {
          const meu = k.registro === s.perfil.registro;
          return (
            <li key={k.id} className="tf-comentario">
              <Avatar registro={k.registro} tamanho={28} decorativo />
              <div className="tf-coment-corpo">
                <div className="tf-coment-cab">
                  <b>{k.registro ? s.porRegistro.get(k.registro)?.nome ?? `Registro ${k.registro}` : 'Sistema'}</b>
                  <span className="mini" title={dataHora(k.criado_em)}>{relativo(k.criado_em)}{k.editado_em ? ', editado' : ''}</span>
                  {meu && editando?.id !== k.id && (
                    <span className="tf-coment-acoes">
                      <button className="icbtn sm" aria-label="Editar o comentário" onClick={() => setEditando({ id: k.id, texto: k.corpo })}><Ic n="editar" /></button>
                      <button className="icbtn sm" aria-label="Excluir o comentário" onClick={() => void excluir(k)}><Ic n="lixo" /></button>
                    </span>
                  )}
                </div>
                {editando?.id === k.id ? (
                  <>
                    <MdEditor valor={editando.texto} onMudar={t => setEditando({ id: k.id, texto: t })} rotulo="Editar comentário" ocultarRotulo plano={plano} linhas={4} autoFocus onEnviar={() => void salvarEdicao()} />
                    <div className="tf-acoes">
                      <button className="btn claro mini" onClick={() => void salvarEdicao()}>Salvar</button>
                      <button className="btn ghost mini" onClick={() => setEditando(null)}>Cancelar</button>
                    </div>
                  </>
                ) : (
                  <MdVista fonte={k.corpo} plano={plano} onAlternar={meu ? corpo => void alternar(k, corpo) : undefined} />
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="tf-novo-coment">
        <MdEditor valor={texto} onMudar={setTexto} rotulo="Novo comentário" ocultarRotulo plano={plano} linhas={3} onEnviar={() => void enviar()} desativado={ocupado}
          placeholder="Comente. @ menciona alguém, # cita uma tarefa." />
        <div className="tf-acoes"><button className="btn claro mini" disabled={ocupado || !texto.trim()} onClick={() => void enviar()}>{ocupado ? 'Enviando' : 'Comentar'}</button></div>
      </div>
      {elemento}
    </section>
  );
}

/* ---------------- histórico ---------------- */

function Historico({ atividadeId }: { atividadeId: string }) {
  const q = useLog(atividadeId);
  const nome = useNome();
  const [todos, setTodos] = useState(false);
  const lista = q.data ?? [];
  if (!lista.length) return null;
  const v = todos ? lista : lista.slice(0, 8);
  return (
    <section className="painel tf-hist">
      <div className="painel-cab"><h2>Histórico</h2></div>
      <ol className="tf-log">
        {v.map(e => (
          <li key={e.id}><b>{e.registro ? nome(e.registro) : 'Sistema'}</b> {frase(e, nome)} <span className="mini" title={dataHora(e.criado_em)}>{relativo(e.criado_em)}</span></li>
        ))}
      </ol>
      {lista.length > 8 && <button className="btn ghost mini" onClick={() => setTodos(t => !t)}>{todos ? 'Menos' : `Ver tudo (${lista.length})`}</button>}
    </section>
  );
}

// os campos que o portal e o Projects registram em "editou"
const ROTULO_CAMPO: Record<string, string> = {
  conteudo: 'o título ou a descrição', titulo: 'o título', descricao: 'a descrição', prioridade: 'a prioridade',
  estimativa_h: 'a estimativa', ordem: 'a ordem', grupo: 'o quadro', etiquetas: 'as etiquetas',
};

const ROTULO_TIPO: Record<string, string> = { tarefa: 'Tarefa', marco: 'Marco', fase: 'Fase' };

function frase(e: EventoLog, nome: (r: number) => string): string {
  const pessoa = (v: string | null) => (v && /^\d+$/.test(v) ? nome(Number(v)) : v ?? '');
  const st = (v: string | null) => STATUS_CARTAO[v as StatusCartao] ?? v ?? '';
  switch (e.tipo) {
    case 'criou': return 'criou a tarefa';
    case 'moveu': return `moveu de ${st(e.de)} para ${st(e.para)}`;
    case 'atribuiu': return e.para ? `passou a tarefa para ${pessoa(e.para)}` : 'tirou o responsável';
    case 'incluiu': return `incluiu ${e.para ?? ''}`;
    case 'retirou': return `retirou ${e.para ?? ''}`;
    case 'etiquetas': return e.para ? `trocou as etiquetas para ${e.para}` : 'tirou as etiquetas';
    case 'prazo': return e.para ? `mudou o prazo para ${dataBr(e.para)}` : 'tirou o prazo';
    case 'editou': return `editou ${ROTULO_CAMPO[e.campo ?? ''] ?? e.campo ?? 'a tarefa'}`;
    case 'espelhou': return `espelhou no quadro ${e.para ?? ''}`;
    case 'arquivou': return 'arquivou a tarefa';
    case 'restaurou': return 'restaurou a tarefa';
    default: return [e.tipo, e.campo, e.para].filter(Boolean).join(' ');
  }
}

