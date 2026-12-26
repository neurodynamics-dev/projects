/* Minhas tarefas: os cartões em que sou responsável ou estou junto, de
   todos os quadros e planos, na ordem do que vence primeiro. O que está
   no caminho crítico de um plano aparece marcado: atrasar ali atrasa o
   projeto. */

import { useMemo, useState } from 'react';
import { type MinhaTarefa, useCarteira, useMinhasTarefas } from '../lib/consultas';
import { dataMedia, diaDaSemana, relativo } from '../lib/formato';
import { useSessao } from '../lib/sessao';
import { dia, hoje, iso } from '../motor/datas';
import { Busca, Cabecalho, Erro, Esqueleto, Estado, Marca, Marcavel, Recorte, Secao, Vazio } from '../ui/blocos';
import { EstadoCartao, MARCA_STATUS, PRIORIDADE, STATUS_CARTAO, TOM_PRIORIDADE } from '../ui/comum';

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
    return <Vazio solto titulo="Conta sem registro" texto="Sua conta ainda não está ligada a um registro de membro. Peça ao Depto. de Pessoal para fazer o vínculo no SOMA." />;
  }

  return (
    <>
      <Cabecalho titulo="Minhas tarefas" lead={concluidas || !q.data ? 'Os cartões em que você é responsável ou está junto, de todos os quadros e planos.' : resumo(grupos)} />
      <div className="n-barra">
        <Busca rotulo="Buscar nas minhas tarefas" placeholder="Buscar" valor={busca} onMudar={setBusca} />
        <Recorte rotulo="Quais" atual={concluidas ? 'c' : 'a'} onMudar={k => setConcluidas(k === 'c')} itens={[{ k: 'a', rotulo: 'Abertas' }, { k: 'c', rotulo: 'Concluídas' }]} />
        <Marcavel ligada={soResponsavel} onMudar={setSoResponsavel}>Só onde sou responsável</Marcavel>
        <span className="total">{lista.length} {lista.length === 1 ? 'tarefa' : 'tarefas'}</span>
      </div>
      {q.isLoading ? <Esqueleto /> : q.isError ? <Erro erro={q.error} tentar={() => q.refetch()} /> : lista.length === 0 ? (
        <Vazio solto titulo={concluidas ? 'Nada concluído ainda' : 'Nada pendente'} texto={concluidas ? undefined : 'Nenhum cartão aberto com você. Bom momento para olhar o quadro da equipe.'} />
      ) : concluidas ? (
        <Secao titulo="Concluídas"><Tabela lista={lista} planoDe={planoDe} ano={ano} concluidas /></Secao>
      ) : (
        GRUPOS.filter(g => grupos[g.k].length).map(g => (
          <Secao key={g.k} titulo={<>{g.k === 'atrasadas' && <Marca tom="erro" />}{g.t} <span className="q">{grupos[g.k].length}</span></>}>
            <Tabela lista={grupos[g.k]} planoDe={planoDe} ano={ano} />
          </Secao>
        ))
      )}
    </>
  );
}

/** o que importa agora, em uma frase */
function resumo(g: Record<Grupo, MinhaTarefa[]>): string {
  const a = g.atrasadas.length, s = g.semana.length;
  if (!a && !s) return 'Nada vence até domingo.';
  const partes = [a && `${a} ${a === 1 ? 'atrasada' : 'atrasadas'}`, s && `${s} ${s === 1 ? 'vence' : 'vencem'} até domingo`].filter(Boolean);
  return `${partes.join(' e ')}.`.replace(/^./, c => c.toUpperCase());
}

function Tabela({ lista, planoDe, ano, concluidas }: { lista: MinhaTarefa[]; planoDe: Map<string, { codigo: string; nome: string }>; ano: number; concluidas?: boolean }) {
  const hj = iso(hoje());
  return (
    <div className="n-tab">
      <table className="n-tabela mn-tab">
        {/* as mesmas larguras em todos os grupos, para as colunas se alinharem */}
        <colgroup><col /><col className="c-plano" /><col className="c-status" /><col className="c-prio" /><col className="c-prazo" /></colgroup>
        <thead><tr><th>Tarefa</th><th>Plano ou quadro</th><th>Status</th><th>Prioridade</th><th>{concluidas ? 'Concluída' : 'Prazo'}</th></tr></thead>
        <tbody>
          {lista.map(c => {
            const p = c.item ? planoDe.get(c.item.plano_id) : null;
            const critica = c.item?.critica && c.status !== 'concluida';
            const tp = TOM_PRIORIDADE[c.prioridade];
            return (
              <tr key={c.id} className="clica">
                <td className="c-nome">
                  <a className="n-cobre" href={`#/t/${c.codigo}`}>{c.titulo}</a>
                  <small><span className="n-cod">{c.codigo}</span>
                    {critica && <Estado tom="erro" marca="vencido" fraco title="No caminho crítico do plano">Crítica</Estado>}
                    {c.sinalizada && <Estado tom="atencao" fraco>Sinalizada</Estado>}</small>
                </td>
                <td>{p ? <a href={`#/p/${p.codigo}/gantt`} className="ir">{p.nome}</a> : <span className="dim">{c.grupo}</span>}</td>
                <td>{c.item && c.item.progresso > 0 && c.status !== 'concluida'
                  ? <Estado tom={MARCA_STATUS[c.status].tom} marca={MARCA_STATUS[c.status].marca} fraco>{STATUS_CARTAO[c.status]}, {Math.round(c.item.progresso)}%</Estado>
                  : <EstadoCartao status={c.status} />}</td>
                <td className={tp === 'neutro' ? 'dim c-nao' : `t-${tp} tx`}>{PRIORIDADE[c.prioridade]}</td>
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
