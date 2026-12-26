/* O registro RAID do plano: riscos, problemas (issues), premissas e
   decisões, como no PMBOK e no MS Project/Project Online. Os riscos têm
   probabilidade e impacto (a matriz 5 × 5), estratégia, gatilho e plano
   de resposta; todo registro tem responsável, data de revisão, tarefas
   ligadas e texto em Markdown com @menções. Cada um tem código próprio
   (RSK-12, PRB-3...) que se cita com # em qualquer texto. */

import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { acao } from '../../lib/api';
import { chaves, doPlano, useRiscos } from '../../lib/consultas';
import { dataCurta, relativo } from '../../lib/formato';
import { ir } from '../../lib/rota';
import { ativoNaEquipe, useNome, useSessao } from '../../lib/sessao';
import type { Risco, TipoRaid } from '../../lib/tipos';
import { hoje, iso } from '../../motor/datas';
import { Campo, Erro, Escolha, Esqueleto, Estado, Janela, type Opcao, Retrato, type Tom, Vazio } from '../../ui/blocos';
import { confirmar, useAvisos } from '../../ui/comum';
import { Ic } from '../../ui/icones';
import { MdEditor, MdVista, useMencoes } from '../../ui/Markdown';
import { CampoData } from '../Tarefa';
import { usePlanoAtual } from './contexto';

const TIPO: Record<TipoRaid, { rotulo: string; plural: string; resposta: string; novo: string }> = {
  risco: { rotulo: 'Risco', plural: 'Riscos', resposta: 'Plano de resposta', novo: 'Novo risco' },
  problema: { rotulo: 'Problema', plural: 'Problemas', resposta: 'Ação', novo: 'Novo problema' },
  premissa: { rotulo: 'Premissa', plural: 'Premissas', resposta: 'Como validar', novo: 'Nova premissa' },
  decisao: { rotulo: 'Decisão', plural: 'Decisões', resposta: 'Justificativa e alternativas', novo: 'Nova decisão' },
};
const PROB = ['', 'Rara', 'Improvável', 'Possível', 'Provável', 'Quase certa'];
const IMP = ['', 'Muito baixo', 'Baixo', 'Médio', 'Alto', 'Muito alto'];
const STATUS: Record<Risco['status'], string> = { aberto: 'Aberto', monitorando: 'Monitorando', ocorreu: 'Ocorreu', fechado: 'Fechado' };
const ESTRATEGIA: Record<NonNullable<Risco['estrategia']>, string> = {
  evitar: 'Evitar', mitigar: 'Mitigar', transferir: 'Transferir', aceitar: 'Aceitar',
  explorar: 'Explorar (oportunidade)', melhorar: 'Melhorar (oportunidade)', compartilhar: 'Compartilhar (oportunidade)',
};

/** A exposição (P × I) e o nível: alto a partir de 15, médio a partir de 8. */
export function nivel(p: number | null, i: number | null): { e: number | null; tom: Tom; rotulo: string } {
  if (!p || !i) return { e: null, tom: 'neutro', rotulo: 'Sem avaliação' };
  const e = p * i;
  return e >= 15 ? { e, tom: 'erro', rotulo: 'Alto' } : e >= 8 ? { e, tom: 'atencao', rotulo: 'Médio' } : { e, tom: 'ok', rotulo: 'Baixo' };
}

const aberto = (r: Risco) => r.status === 'aberto' || r.status === 'monitorando';

export default function Riscos({ codigoAberto }: { codigoAberto: string | null }) {
  const { id, codigo, editor } = usePlanoAtual();
  const q = useRiscos(id);
  const nome = useNome();
  const [tipo, setTipo] = useState<'todos' | TipoRaid>('todos');
  const [so, setSo] = useState<'abertos' | 'todos'>('abertos');
  const [celula, setCelula] = useState<{ p: number; i: number } | null>(null);
  const [novo, setNovo] = useState<TipoRaid | null>(null);
  const hj = iso(hoje());

  const lista = useMemo(() => (q.data ?? []).filter(r => (tipo === 'todos' || r.tipo === tipo) && (so === 'todos' || aberto(r))
    && (!celula || (r.probabilidade === celula.p && r.impacto === celula.i)))
    .sort((a, b) => (nivel(b.probabilidade, b.impacto).e ?? 0) - (nivel(a.probabilidade, a.impacto).e ?? 0) || b.numero - a.numero), [q.data, tipo, so, celula]);

  if (q.isLoading) return <Esqueleto />;
  if (q.isError) return <Erro erro={q.error} tentar={() => q.refetch()} />;
  const todos = q.data ?? [];
  const registro = codigoAberto ? todos.find(r => r.codigo === codigoAberto.toUpperCase()) ?? null : null;
  const contar = (t: TipoRaid) => todos.filter(r => r.tipo === t && aberto(r)).length;
  const fechar = () => ir(`/p/${codigo}/riscos`);

  return (
    <div className="rk">
      <div className="rk-topo">
        <Matriz riscos={todos.filter(r => r.tipo === 'risco' && aberto(r))} celula={celula} onCelula={setCelula} />
        <div className="rk-resumo">
          {(['risco', 'problema', 'premissa', 'decisao'] as TipoRaid[]).map(t => (
            <button key={t} className={`n-metrica rk-metrica${tipo === t ? ' on' : ''}`} aria-pressed={tipo === t} onClick={() => { setTipo(tipo === t ? 'todos' : t); setCelula(null); }}>
              <span className="rot">{TIPO[t].plural} {t === 'decisao' ? 'registradas' : t === 'premissa' ? 'abertas' : 'abertos'}</span>
              <b className="val">{t === 'decisao' ? todos.filter(r => r.tipo === 'decisao').length : contar(t)}</b>
            </button>
          ))}
          <p className="n-ajuda">Revisão vencida: {todos.filter(r => aberto(r) && r.revisar_em && r.revisar_em < hj).length}</p>
        </div>
      </div>

      <div className="n-barra">
        <div className="n-recorte" role="group" aria-label="Tipo">
          {(['todos', 'risco', 'problema', 'premissa', 'decisao'] as const).map(t => (
            <button key={t} className={tipo === t ? 'on' : ''} aria-pressed={tipo === t} onClick={() => { setTipo(t); setCelula(null); }}>{t === 'todos' ? 'Todos' : TIPO[t].plural}</button>
          ))}
        </div>
        <button className={`n-escolha${so === 'abertos' ? ' on' : ''}`} aria-pressed={so === 'abertos'} onClick={() => setSo(s => s === 'abertos' ? 'todos' : 'abertos')}>Só abertos</button>
        {celula && <button className="n-escolha on" onClick={() => setCelula(null)}>P{celula.p} × I{celula.i}<Ic n="fechar" /></button>}
        <span className="total">{lista.length} {lista.length === 1 ? 'registro' : 'registros'}</span>
        {editor && <button className="btn solid mini" onClick={() => setNovo(tipo === 'todos' ? 'risco' : tipo)}><Ic n="mais" />{TIPO[tipo === 'todos' ? 'risco' : tipo].novo}</button>}
      </div>

      {lista.length === 0 ? (
        <Vazio titulo="Nada registrado aqui"
          texto="Registre os riscos (o que pode acontecer), os problemas (o que já aconteceu), as premissas (o que se supõe verdadeiro) e as decisões do projeto." />
      ) : (
        <div className="n-rola">
          <table className="n-tabela tabela">
            <thead>
              <tr><th>Código</th><th>Título</th><th className="num">P</th><th className="num">I</th><th>Exposição</th><th>Estratégia</th><th>Responsável</th><th>Status</th><th>Revisar</th></tr>
            </thead>
            <tbody>
              {lista.map(r => {
                const n = nivel(r.probabilidade, r.impacto);
                const vencida = aberto(r) && !!r.revisar_em && r.revisar_em < hj;
                return (
                  <tr key={r.id} className="click" tabIndex={0} onClick={() => ir(`/p/${codigo}/riscos/${r.codigo}`)}
                    onKeyDown={e => { if (e.key === 'Enter') ir(`/p/${codigo}/riscos/${r.codigo}`); }}>
                    <td className="reg">{r.codigo}</td>
                    <td className="nome">{r.titulo}{r.atividades.length > 0 && <span className="n-ajuda"> {r.atividades.length} {r.atividades.length === 1 ? 'tarefa' : 'tarefas'}</span>}</td>
                    <td className="num">{r.probabilidade ?? ''}</td>
                    <td className="num">{r.impacto ?? ''}</td>
                    <td>{n.e !== null ? <Estado tom={n.tom}>{n.rotulo} {n.e}</Estado> : <span className="n-ajuda">{r.tipo === 'risco' || r.tipo === 'problema' ? 'Sem avaliação' : ''}</span>}</td>
                    <td>{r.estrategia ? ESTRATEGIA[r.estrategia] : ''}</td>
                    <td>{r.responsavel ? <span className="rc-pessoa"><Retrato registro={r.responsavel} tam="p" decorativo />{nome(r.responsavel)}</span> : ''}</td>
                    <td>{STATUS[r.status]}</td>
                    <td className={vencida ? 'atrasado' : undefined}>{r.revisar_em ? dataCurta(r.revisar_em) : ''}{vencida && <span className="sr"> (vencida)</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {(registro || novo) && <EditorRisco key={registro?.id ?? 'novo'} r={registro} tipoNovo={novo ?? 'risco'} onFechar={() => { setNovo(null); if (registro) fechar(); }} />}
      {codigoAberto && !registro && (
        <Janela aberto onFechar={fechar} titulo={codigoAberto}>
          <p>{codigoAberto} não está neste plano, ou foi excluído.</p>
        </Janela>
      )}
    </div>
  );
}

function Matriz({ riscos, celula, onCelula }: { riscos: Risco[]; celula: { p: number; i: number } | null; onCelula: (c: { p: number; i: number } | null) => void }) {
  const n = (p: number, i: number) => riscos.filter(r => r.probabilidade === p && r.impacto === i).length;
  return (
    <figure className="rk-matriz">
      <figcaption>Riscos abertos por probabilidade e impacto</figcaption>
      <table>
        <thead><tr><th scope="col"><span className="sr">Impacto</span></th>{[1, 2, 3, 4, 5].map(p => <th key={p} scope="col" title={PROB[p]}>P{p}</th>)}</tr></thead>
        <tbody>
          {[5, 4, 3, 2, 1].map(i => (
            <tr key={i}>
              <th scope="row" title={IMP[i]}>I{i}</th>
              {[1, 2, 3, 4, 5].map(p => {
                const k = n(p, i), nv = nivel(p, i);
                const on = celula?.p === p && celula?.i === i;
                return (
                  <td key={p} className={`t-${nv.tom}${k ? ' tem' : ''}${on ? ' on' : ''}`}>
                    <button aria-pressed={on} aria-label={`${PROB[p]}, impacto ${IMP[i].toLowerCase()}: ${k} ${k === 1 ? 'risco' : 'riscos'} (${nv.rotulo.toLowerCase()})`}
                      disabled={!k && !on} onClick={() => onCelula(on ? null : { p, i })}>{k || ''}</button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="rk-legenda">
        <span><Estado tom="erro">Alto</Estado> 15 a 25</span><span><Estado tom="atencao">Médio</Estado> 8 a 12</span><span><Estado tom="ok">Baixo</Estado> até 6</span>
      </div>
    </figure>
  );
}

function EditorRisco({ r, tipoNovo, onFechar }: { r: Risco | null; tipoNovo: TipoRaid; onFechar: () => void }) {
  const { id: planoId, codigo, editor, gestor, pc, referencias } = usePlanoAtual();
  const s = useSessao();
  const nome = useNome();
  const qc = useQueryClient();
  const mencoes = useMencoes();
  const { avisar, falhou } = useAvisos();
  const [tipo, setTipo] = useState<TipoRaid>(r?.tipo ?? tipoNovo);
  const [titulo, setTitulo] = useState(r?.titulo ?? '');
  const [descricao, setDescricao] = useState(r?.descricao ?? '');
  const [prob, setProb] = useState<number | null>(r?.probabilidade ?? null);
  const [imp, setImp] = useState<number | null>(r?.impacto ?? null);
  const [estrategia, setEstrategia] = useState<Risco['estrategia']>(r?.estrategia ?? null);
  const [resposta, setResposta] = useState(r?.resposta ?? '');
  const [gatilho, setGatilho] = useState(r?.gatilho ?? '');
  const [responsavel, setResponsavel] = useState<number | null>(r?.responsavel ?? null);
  const [status, setStatus] = useState<Risco['status']>(r?.status ?? 'aberto');
  const [revisar, setRevisar] = useState<string | null>(r?.revisar_em ?? null);
  const [ativs, setAtivs] = useState<string[]>(r?.atividades ?? []);
  const [editando, setEditando] = useState(!r);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pode = editor;
  const podeExcluir = !!r && (gestor || r.criado_por === s.perfil.registro);
  const n = nivel(prob, imp);

  const pessoas = useMemo(() => [{ valor: null as number | null, rotulo: 'Sem responsável' }, ...s.membros.filter(ativoNaEquipe).map(m => ({ valor: m.registro as number | null, rotulo: m.nome }))], [s.membros]);
  const tarefasOp: Opcao<string | null>[] = useMemo(() => pc.arvore.lista.filter(x => !ativs.includes(x.item.id))
    .map(x => ({ valor: x.item.id as string | null, rotulo: `${x.item.cartao.codigo} ${x.item.cartao.titulo}`, sub: x.eap })), [pc, ativs]);
  const refs = useMemo(() => [...referencias], [referencias]);

  const salvar = async () => {
    setErro(null);
    if (!titulo.trim()) { setErro('Dê um título.'); return; }
    setOcupado(true);
    try {
      const res = await acao<{ status: string; codigo?: string }>('pj_risco_salvar', {
        id: r?.id ?? null, plano_id: planoId, tipo, titulo: titulo.trim(), descricao, probabilidade: tipo === 'risco' ? prob : null,
        impacto: tipo === 'risco' || tipo === 'problema' ? imp : null, estrategia: tipo === 'risco' ? estrategia : null,
        resposta, gatilho: tipo === 'risco' ? gatilho : null, responsavel, status, revisar_em: revisar, atividades: ativs,
        mencionados: mencoes(`${descricao}\n${resposta}`),
      });
      await Promise.all([qc.invalidateQueries({ queryKey: chaves.riscos(planoId) }), ...doPlano(planoId).map(k => qc.invalidateQueries({ queryKey: k }))]);
      avisar(r ? `${r.codigo} salvo.` : `${res.codigo ?? 'Registro'} criado.`);
      if (r) setEditando(false); else onFechar();
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  const excluir = async () => {
    if (!r || !await confirmar(`Excluir ${r.codigo}?`, 'O registro sai do plano. Prefira fechar, para manter o histórico.', { sim: 'Excluir', perigo: true })) return;
    try {
      await acao('pj_risco_excluir', { id: r.id });
      await Promise.all([qc.invalidateQueries({ queryKey: chaves.riscos(planoId) }), ...doPlano(planoId).map(k => qc.invalidateQueries({ queryKey: k }))]);
      avisar(`${r.codigo} excluído.`);
      onFechar();
    } catch (e) { falhou(e); }
  };

  const ver = !editando && r ? r : null;
  return (
    <Janela aberto onFechar={onFechar} tamanho="larga" titulo={r ? <><span className="n-cod">{r.codigo}</span> {ver ? r.titulo : TIPO[tipo].rotulo}</> : TIPO[tipo].novo}
      rodape={ver ? <>
        {podeExcluir && <button className="btn perigo pj-ini" onClick={() => void excluir()}><Ic n="lixo" />Excluir</button>}
        <button className="btn ghost" onClick={onFechar}>Fechar</button>
        {pode && <button className="btn solid" onClick={() => setEditando(true)}><Ic n="editar" />Editar</button>}
      </> : <>
        <button className="btn ghost" onClick={() => (r ? setEditando(false) : onFechar())}>Cancelar</button>
        <button className="btn solid" disabled={ocupado} onClick={() => void salvar()}>{ocupado ? 'Salvando' : 'Salvar'}</button>
      </>}>
      {ver ? (
        <div className="rk-ver">
          <div className="rk-ver-meta">
            <Estado>{TIPO[ver.tipo].rotulo}</Estado>
            <span>{STATUS[ver.status]}</span>
            {n.e !== null && <Estado tom={n.tom}>{n.rotulo}: P{prob} × I{imp} = {n.e}</Estado>}
            {ver.estrategia && <span>Estratégia: {ESTRATEGIA[ver.estrategia]}</span>}
            {ver.responsavel && <span className="rc-pessoa"><Retrato registro={ver.responsavel} tam="p" decorativo />{nome(ver.responsavel)}</span>}
            {ver.revisar_em && <span>Revisar em {dataCurta(ver.revisar_em)}</span>}
          </div>
          <h3>Descrição</h3>
          <MdVista fonte={ver.descricao} plano={codigo} vazio="Sem descrição." />
          {ver.gatilho && <><h3>Gatilho</h3><p>{ver.gatilho}</p></>}
          <h3>{TIPO[ver.tipo].resposta}</h3>
          <MdVista fonte={ver.resposta} plano={codigo} vazio="Ainda não escrito." />
          {ver.atividades.length > 0 && <>
            <h3>Tarefas ligadas</h3>
            <ul className="rk-tarefas">{ver.atividades.map(a => { const it = pc.porId.get(a); return it ? <li key={a}><a href={`#/t/${it.codigo}`}><span className="n-cod">{it.codigo}</span> {it.titulo}</a></li> : null; })}</ul>
          </>}
          <p className="n-ajuda">Criado {relativo(ver.criado_em)}{ver.criado_por ? ` por ${nome(ver.criado_por)}` : ''}; atualizado {relativo(ver.atualizado_em)}.</p>
        </div>
      ) : (
        <div className="rk-form">
          <div className="n-recorte rk-tipo" role="radiogroup" aria-label="Tipo de registro">
            {(['risco', 'problema', 'premissa', 'decisao'] as TipoRaid[]).map(t => <button key={t} role="radio" aria-checked={tipo === t} className={tipo === t ? 'on' : undefined} onClick={() => setTipo(t)}>{TIPO[t].rotulo}</button>)}
          </div>
          <Campo rotulo="Título" htmlFor="rk-titulo" erro={erro}><input id="rk-titulo" value={titulo} maxLength={200} autoFocus onChange={e => setTitulo(e.target.value)} /></Campo>
          <MdEditor valor={descricao} onMudar={setDescricao} rotulo="Descrição" plano={codigo} referencias={refs} linhas={4}
            placeholder={tipo === 'risco' ? 'Se acontecer o quê, então o quê. Causa, evento e efeito.' : tipo === 'problema' ? 'O que aconteceu e o que afeta.' : tipo === 'premissa' ? 'O que se supõe verdadeiro.' : 'O que foi decidido.'} />
          {(tipo === 'risco' || tipo === 'problema') && (
            <div className="form-grid">
              {tipo === 'risco' && <Campo rotulo="Probabilidade" htmlFor="rk-p"><Escolha id="rk-p" valor={prob} vazio="Avaliar" opcoes={[1, 2, 3, 4, 5].map(k => ({ valor: k as number | null, rotulo: `${k} ${PROB[k]}` }))} onMudar={setProb} /></Campo>}
              <Campo rotulo="Impacto" htmlFor="rk-i"><Escolha id="rk-i" valor={imp} vazio="Avaliar" opcoes={[1, 2, 3, 4, 5].map(k => ({ valor: k as number | null, rotulo: `${k} ${IMP[k]}` }))} onMudar={setImp} /></Campo>
              {tipo === 'risco' && <Campo rotulo="Estratégia" htmlFor="rk-e"><Escolha id="rk-e" valor={estrategia} vazio="Escolher" opcoes={(Object.keys(ESTRATEGIA) as NonNullable<Risco['estrategia']>[]).map(k => ({ valor: k as Risco['estrategia'], rotulo: ESTRATEGIA[k] }))} onMudar={setEstrategia} /></Campo>}
              {tipo === 'risco' && n.e !== null && <div className="rk-exp"><span className="n-ajuda">Exposição</span><Estado tom={n.tom}>{n.rotulo} {n.e}</Estado></div>}
            </div>
          )}
          {tipo === 'risco' && <Campo rotulo="Gatilho" htmlFor="rk-g" ajuda="O sinal de que o risco está para acontecer."><input id="rk-g" value={gatilho} onChange={e => setGatilho(e.target.value)} /></Campo>}
          <MdEditor valor={resposta} onMudar={setResposta} rotulo={TIPO[tipo].resposta} plano={codigo} referencias={refs} linhas={4}
            placeholder="- [ ] Ações com dono e data. @ menciona, # cita uma tarefa." />
          <div className="form-grid">
            <Campo rotulo="Responsável" htmlFor="rk-r"><Escolha id="rk-r" valor={responsavel} opcoes={pessoas} onMudar={setResponsavel} vazio="Sem responsável" /></Campo>
            <Campo rotulo="Status" htmlFor="rk-s"><Escolha id="rk-s" valor={status} opcoes={(Object.keys(STATUS) as Risco['status'][]).map(k => ({ valor: k, rotulo: STATUS[k] }))} onMudar={setStatus} /></Campo>
            <Campo rotulo="Revisar em" htmlFor="rk-rev"><CampoData id="rk-rev" valor={revisar} onMudar={setRevisar} /></Campo>
          </div>
          <Campo rotulo="Tarefas ligadas">
            <div className="tf-pessoas">
              {ativs.map(a => { const it = pc.porId.get(a); return (
                <span key={a} className="pessoa-chip"><span className="n-cod">{it?.codigo ?? '?'}</span> {it?.titulo ?? ''}
                  <button className="n-bic p" aria-label={`Desligar ${it?.codigo ?? ''}`} onClick={() => setAtivs(x => x.filter(y => y !== a))}><Ic n="fechar" /></button>
                </span>
              ); })}
              <Escolha valor={null} vazio="Ligar tarefa" rotulo="Ligar tarefa" opcoes={tarefasOp} onMudar={v => { if (v) setAtivs(x => [...x, v]); }} />
            </div>
          </Campo>
        </div>
      )}
    </Janela>
  );
}
