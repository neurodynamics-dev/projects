/* Minhas tarefas: os cartões em que sou responsável ou estou junto, de
   todos os quadros e planos, na ordem do que vence primeiro. O que está
   no caminho crítico de um plano aparece marcado: atrasar ali atrasa o
   projeto. */

import { useMemo, useState } from 'react';
import { type MinhaTarefa, useCarteira, useMinhasTarefas } from '../lib/consultas';
import { dataMedia, diaDaSemana, relativo } from '../lib/formato';
import { useSessao } from '../lib/sessao';
import { dia, hoje, iso } from '../motor/datas';
import { Cab, COR_PRIORIDADE, Erro, Esqueleto, PRIORIDADE, STATUS_CARTAO, Vazio } from '../ui/comum';
import { Ic } from '../ui/icones';

type Grupo = 'atrasadas' | 'semana' | 'proximas' | 'sem';
const GRUPOS: { k: Grupo; t: string }[] = [
  { k: 'atrasadas', t: 'Atrasadas' }, { k: 'semana', t: 'Até domingo' }, { k: 'proximas', t: 'Depois' }, { k: 'sem', t: 'Sem prazo' },
];

export default function Minhas() {
  const s = useSessao();
  const eu = s.perfil.registro;
  const [concluidas, setConcluidas] = useState(false);
  const [soResponsavel, setSoResponsavel] = useState(false);
  const [busca, setBusca] = useState('');
  const q = useMinhasTarefas(eu, concluidas);
  const carteira = useCarteira();
  const planoDe = useMemo(() => new Map((carteira.data ?? []).filter(e => e.plano_id).map(e => [e.plano_id!, e])), [carteira.data]);
  const ano = new Date().getFullYear();

  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return (q.data ?? []).filter(c => (!soResponsavel || c.responsavel === eu)
      && (!t || c.codigo.toLowerCase().includes(t) || c.titulo.toLowerCase().includes(t)));
  }, [q.data, soResponsavel, eu, busca]);

  const grupos = useMemo(() => {
    const hj = hoje();
    const domingo = hj + (7 - ((new Date(hj * 86400000).getUTCDay() + 6) % 7)) - 1;
    const g: Record<Grupo, MinhaTarefa[]> = { atrasadas: [], semana: [], proximas: [], sem: [] };
    for (const c of lista) {
      if (!c.prazo) g.sem.push(c);
      else if (dia(c.prazo) < hj) g.atrasadas.push(c);
      else if (dia(c.prazo) <= domingo) g.semana.push(c);
      else g.proximas.push(c);
    }
    return g;
  }, [lista]);

  if (!eu) {
    return <Vazio icone="alerta" titulo="Conta sem registro" texto="Sua conta ainda não está ligada a um registro de membro. Peça ao Depto. de Pessoal para fazer o vínculo no SOMA." />;
  }

  return (
    <>
      <Cab titulo="Minhas tarefas" lead="Os cartões em que você é responsável ou está junto, de todos os quadros e planos." />
      <div className="ferramentas">
        <div className="busca"><Ic n="busca" /><input type="search" placeholder="Buscar" aria-label="Buscar nas minhas tarefas" value={busca} onChange={e => setBusca(e.target.value)} /></div>
        <div className="seg" role="group" aria-label="Quais">
          <button className={!concluidas ? 'on' : ''} aria-pressed={!concluidas} onClick={() => setConcluidas(false)}>Abertas</button>
          <button className={concluidas ? 'on' : ''} aria-pressed={concluidas} onClick={() => setConcluidas(true)}>Concluídas</button>
        </div>
        <button className={`chip${soResponsavel ? ' on' : ''}`} aria-pressed={soResponsavel} onClick={() => setSoResponsavel(v => !v)}>Só onde sou responsável</button>
        <span className="total">{lista.length} {lista.length === 1 ? 'tarefa' : 'tarefas'}</span>
      </div>
      {q.isLoading ? <Esqueleto /> : q.isError ? <Erro erro={q.error} tentar={() => q.refetch()} /> : lista.length === 0 ? (
        <Vazio icone="tarefas" titulo={concluidas ? 'Nada concluído ainda' : 'Nada pendente'} texto={concluidas ? undefined : 'Nenhum cartão aberto com você. Bom momento para olhar o quadro da equipe.'} />
      ) : concluidas ? (
        <Tabela lista={lista} planoDe={planoDe} ano={ano} concluidas />
      ) : (
        GRUPOS.filter(g => grupos[g.k].length).map(g => (
          <section key={g.k} className={`mn-grupo${g.k === 'atrasadas' ? ' st-critical' : ''}`}>
            <h2>{g.t} <span className="n">{grupos[g.k].length}</span></h2>
            <Tabela lista={grupos[g.k]} planoDe={planoDe} ano={ano} />
          </section>
        ))
      )}
    </>
  );
}

function Tabela({ lista, planoDe, ano, concluidas }: { lista: MinhaTarefa[]; planoDe: Map<string, { codigo: string; nome: string }>; ano: number; concluidas?: boolean }) {
  const hj = iso(hoje());
  return (
    <div className="tabela-rola">
      <table className="tabela trabalho mn-tab">
        {/* as mesmas larguras em todos os grupos, para as colunas se alinharem */}
        <colgroup><col className="c-cod" /><col /><col className="c-plano" /><col className="c-status" /><col className="c-prazo" /></colgroup>
        <thead><tr><th>Código</th><th>Tarefa</th><th>Plano ou quadro</th><th>Status</th><th>{concluidas ? 'Concluída' : 'Prazo'}</th></tr></thead>
        <tbody>
          {lista.map(c => {
            const p = c.item ? planoDe.get(c.item.plano_id) : null;
            const critica = c.item?.critica && c.status !== 'concluida';
            return (
              <tr key={c.id}>
                <td className="reg"><span className="mn-pri" style={{ background: COR_PRIORIDADE[c.prioridade] }} title={`Prioridade ${PRIORIDADE[c.prioridade].toLowerCase()}`} />{c.codigo}</td>
                <td className="nome">
                  <a href={`#/t/${c.codigo}`}>{c.titulo}</a>
                  {critica && <span className="qd-critica" title="No caminho crítico do plano">Crítica</span>}
                  {c.sinalizada && <span className="pill st-caution"><span className="dt" aria-hidden="true" />Sinalizada</span>}
                </td>
                <td>{p ? <a href={`#/p/${p.codigo}/gantt`}><span className="cod">{p.codigo}</span> {p.nome}</a> : <span className="mini">{c.grupo}</span>}</td>
                <td>{STATUS_CARTAO[c.status]}{c.item && c.item.progresso > 0 && c.status !== 'concluida' ? ` ${Math.round(c.item.progresso)}%` : ''}</td>
                <td className={!concluidas && c.prazo && c.prazo < hj ? 'atrasado' : undefined}>
                  {concluidas ? relativo(c.concluida_em) : c.prazo ? `${diaDaSemana(c.prazo)}, ${dataMedia(c.prazo, ano)}` : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
