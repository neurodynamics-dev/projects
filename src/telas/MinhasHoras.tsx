/* Minhas horas: a folha semanal, como a timesheet do Project Online.
   Uma linha por tarefa (ou por plano, para o que não é de uma tarefa),
   uma coluna por dia; digitar grava o lançamento. O que já foi aprovado
   fica travado; o recusado mostra o motivo. */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { acao, tabela } from '../lib/api';
import { chaves, useCarteira, useHorasDe, useMinhasTarefas } from '../lib/consultas';
import { dataBr, dataMedia, diaDaSemana, horas, lerNumero, num } from '../lib/formato';
import { useSessao } from '../lib/sessao';
import { sb } from '../lib/supabase';
import type { Hora } from '../lib/tipos';
import { dia, hoje, inicioSemana, iso } from '../motor/datas';
import { Alerta, Cab, Campo, Dialogo, Erro, Escolha, Esqueleto, type Opcao, useAvisos, Vazio } from '../ui/comum';
import { Ic } from '../ui/icones';
import { PillEstado } from './plano/Horas';

interface Linha { chave: string; plano_id: string; atividade_id: string | null }
const chaveDe = (plano: string, ativ: string | null) => `${plano}|${ativ ?? ''}`;

export default function MinhasHoras() {
  const s = useSessao();
  const eu = s.perfil.registro;
  const qc = useQueryClient();
  const { falhou } = useAvisos();
  const [semana, setSemana] = useState(() => inicioSemana(hoje()));
  const de = iso(semana), ate = iso(semana + 6);
  const q = useHorasDe(eu, de, ate);
  const anterior = useHorasDe(eu, iso(semana - 7), iso(semana - 1));
  const carteira = useCarteira();
  const minhas = useMinhasTarefas(eu, false);
  const [extras, setExtras] = useState<Linha[]>([]);
  const [adicionando, setAdicionando] = useState(false);
  const hj = iso(hoje());
  const dias = Array.from({ length: 7 }, (_, k) => iso(semana + k));

  const entradas = q.data ?? [];
  const linhas: Linha[] = useMemo(() => {
    const m = new Map<string, Linha>();
    for (const h of entradas) m.set(chaveDe(h.plano_id, h.atividade_id), { chave: chaveDe(h.plano_id, h.atividade_id), plano_id: h.plano_id, atividade_id: h.atividade_id });
    for (const l of extras) if (!m.has(l.chave)) m.set(l.chave, l);
    return [...m.values()];
  }, [entradas, extras]);

  // os títulos das tarefas que aparecem (podem não ser minhas)
  const ids = useMemo(() => [...new Set(linhas.map(l => l.atividade_id).filter((x): x is string => !!x))].sort(), [linhas]);
  const titulos = useQuery({
    queryKey: ['titulos', ids.join(',')],
    queryFn: async () => new Map((await tabela<{ id: string; codigo: string; titulo: string }[]>(sb.from('atividades_quadro').select('id,codigo,titulo').in('id', ids))).map(x => [x.id, x])),
    enabled: ids.length > 0,
    staleTime: 5 * 60_000,
  });
  const planoDe = useMemo(() => new Map((carteira.data ?? []).filter(e => e.plano_id).map(e => [e.plano_id!, e])), [carteira.data]);
  // os planos que vão por sprint não lançam horas: a linha deles só corrige o que já foi lançado
  const semHoras = (plano: string) => planoDe.get(plano)?.lanca_horas === false;
  const algumComHoras = (carteira.data ?? []).some(e => e.plano_id && e.ativo && e.lanca_horas);

  const celulas = (l: Linha, d: string) => entradas.filter(h => h.plano_id === l.plano_id && (h.atividade_id ?? null) === l.atividade_id && h.data === d);
  const totalDia = (d: string) => entradas.filter(h => h.data === d).reduce((t, h) => t + Number(h.horas), 0);
  const totalLinha = (l: Linha) => entradas.filter(h => chaveDe(h.plano_id, h.atividade_id) === l.chave).reduce((t, h) => t + Number(h.horas), 0);
  const total = entradas.reduce((t, h) => t + Number(h.horas), 0);
  const recusadas = entradas.filter(h => h.estado === 'recusado');

  const gravar = async (l: Linha, d: string, valor: number | null, existentes: Hora[]) => {
    try {
      if (existentes.length === 1) {
        const e = existentes[0];
        if (valor === null || valor === 0) await acao('pj_horas_excluir', { id: e.id });
        else if (valor !== Number(e.horas)) await acao('pj_horas_salvar', { id: e.id, horas: valor });
        else return;
      } else if (!existentes.length) {
        if (!valor) return;
        await acao('pj_horas_salvar', { plano_id: l.plano_id, atividade_id: l.atividade_id, data: d, horas: valor, categoria: 'desenvolvimento' });
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['horas-de', eu ?? 0, de, ate] }),
        qc.invalidateQueries({ queryKey: chaves.horas(l.plano_id) }),
        qc.invalidateQueries({ queryKey: chaves.indicadores(l.plano_id) }),
      ]);
    } catch (e) { falhou(e); await qc.invalidateQueries({ queryKey: ['horas-de', eu ?? 0, de, ate] }); }
  };

  const copiarAnterior = () => {
    const novas: Linha[] = [];
    for (const h of anterior.data ?? []) {
      const k = chaveDe(h.plano_id, h.atividade_id);
      if (!linhas.some(l => l.chave === k) && !novas.some(l => l.chave === k)) novas.push({ chave: k, plano_id: h.plano_id, atividade_id: h.atividade_id });
    }
    setExtras(x => [...x, ...novas]);
  };

  const rotuloLinha = (l: Linha) => {
    const p = planoDe.get(l.plano_id);
    const t = l.atividade_id ? titulos.data?.get(l.atividade_id) ?? minhas.data?.find(m => m.id === l.atividade_id) : null;
    return (
      <span className="mh-rot">
        {t ? <a href={`#/t/${t.codigo}`}><span className="cod">{t.codigo}</span> {t.titulo}</a> : <span>{l.atividade_id ? 'Tarefa' : 'Sem tarefa'}</span>}
        <span className="mini">{p ? `${p.codigo} ${p.nome}` : ''}</span>
      </span>
    );
  };

  if (!eu) return <Vazio icone="alerta" titulo="Conta sem registro" texto="Sua conta ainda não está ligada a um registro de membro." />;

  return (
    <>
      <Cab titulo="Minhas horas" lead="A folha da semana: digite as horas de cada tarefa no dia. As aprovadas pela gestão do plano ficam travadas." />
      <div className="ferramentas">
        <button className="icbtn" aria-label="Semana anterior" onClick={() => { setSemana(x => x - 7); setExtras([]); }}><Ic n="esquerda" /></button>
        <span className="rc-periodo">{dataMedia(de)} a {dataMedia(ate)}</span>
        <button className="icbtn" aria-label="Próxima semana" disabled={de >= iso(inicioSemana(hoje()))} onClick={() => { setSemana(x => x + 7); setExtras([]); }}><Ic n="direita" /></button>
        {semana !== inicioSemana(hoje()) && <button className="btn ghost mini" onClick={() => { setSemana(inicioSemana(hoje())); setExtras([]); }}><Ic n="hoje" />Esta semana</button>}
        <span className="total">{horas(total)} na semana</span>
        {(anterior.data?.length ?? 0) > 0 && <button className="btn ghost mini" onClick={copiarAnterior}><Ic n="copiar" />Linhas da semana passada</button>}
        {algumComHoras && <button className="btn claro mini" onClick={() => setAdicionando(true)}><Ic n="mais" />Linha</button>}
      </div>
      {recusadas.length > 0 && (
        <Alerta tom="critical" titulo={`${recusadas.length} ${recusadas.length === 1 ? 'lançamento recusado' : 'lançamentos recusados'}`}>
          {recusadas.map(h => `${dataBr(h.data)}: ${(h.motivo ?? 'sem motivo').trim().replace(/[.!]+$/, '')}`).join('. ')}. Corrija o valor para enviar de novo.
        </Alerta>
      )}
      {q.isLoading ? <Esqueleto /> : q.isError ? <Erro erro={q.error} tentar={() => q.refetch()} /> : !linhas.length ? (
        carteira.data && !algumComHoras ? (
          <Vazio icone="horas" titulo="Nenhum plano seu lança horas" texto="Os planos vão por sprint: o andamento se acompanha pelas tarefas entregues em cada sprint, sem horas. Quem gere um plano pode ligar as horas nos ajustes dele." />
        ) : (
          <Vazio icone="horas" titulo="Nenhuma linha nesta semana" texto="Inclua uma linha com a tarefa (ou o plano) em que trabalhou.">
            <button className="btn claro mini" onClick={() => setAdicionando(true)}><Ic n="mais" />Linha</button>
          </Vazio>
        )
      ) : (
        <div className="tabela-rola">
          <table className="tabela mh-folha">
            <thead>
              <tr>
                <th>Tarefa</th>
                {dias.map(d => <th key={d} className={`num${d === hj ? ' hoje' : ''}${dia(d) % 7 === 2 || dia(d) % 7 === 3 ? ' fds' : ''}`}><span className="mh-dia">{diaDaSemana(d)}</span> {d.slice(8, 10)}</th>)}
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map(l => (
                <tr key={l.chave}>
                  <th scope="row">{rotuloLinha(l)}</th>
                  {dias.map(d => <CelulaHora key={d} existentes={celulas(l, d)} futuro={d > hj} semHoras={semHoras(l.plano_id)} onGravar={(v, ex) => gravar(l, d, v, ex)} rotulo={`${diaDaSemana(d)} ${dataBr(d)}`} />)}
                  <td className="num mh-tot">{num(totalLinha(l), 2) || ''}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th>Total do dia</th>{dias.map(d => <td key={d} className={`num${totalDia(d) > 12 ? ' neg' : ''}`}>{num(totalDia(d), 2) || ''}</td>)}<td className="num mh-tot">{num(total, 2)}</td></tr>
            </tfoot>
          </table>
        </div>
      )}
      {adicionando && <NovaLinha onFechar={() => setAdicionando(false)} existentes={linhas} onIncluir={l => setExtras(x => [...x, l])} />}
    </>
  );
}

function CelulaHora({ existentes, futuro, semHoras, onGravar, rotulo }: {
  existentes: Hora[]; futuro: boolean; semHoras: boolean; onGravar: (v: number | null, ex: Hora[]) => Promise<void>; rotulo: string;
}) {
  const soma = existentes.reduce((t, h) => t + Number(h.horas), 0);
  const texto = soma ? num(soma, 2) : '';
  const [v, setV] = useState(texto);
  const [foco, setFoco] = useState(false);
  const travada = futuro || existentes.length > 1 || existentes.some(h => h.estado === 'aprovado') || (semHoras && !existentes.length);
  const estado = existentes.length === 1 ? existentes[0].estado : null;
  const valor = foco ? v : texto;
  const fim = () => {
    setFoco(false);
    if (v === texto) return;
    const n = v.trim() ? lerNumero(v) : null;
    if (v.trim() && (n === null || n < 0 || n > 24)) { setV(texto); return; }
    void onGravar(n, existentes);
  };
  const dica = existentes.length > 1 ? `${existentes.length} lançamentos neste dia: edite no plano` : estado === 'aprovado' ? 'Aprovado'
    : estado === 'recusado' ? `Recusado: ${existentes[0].motivo ?? ''}` : semHoras && !existentes.length ? 'O plano vai por sprint, sem horas' : undefined;
  return (
    <td className={`num mh-cel${estado ? ' ' + estado : ''}`} title={dica}>
      <input inputMode="decimal" aria-label={`Horas em ${rotulo}`} value={valor} disabled={travada} placeholder={futuro ? '' : '0'}
        onFocus={() => { setV(texto); setFoco(true); }} onChange={e => setV(e.target.value)} onBlur={fim}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setV(texto); (e.target as HTMLInputElement).blur(); } }} />
      {estado === 'aprovado' && <span className="sr">aprovado</span>}
    </td>
  );
}

function NovaLinha({ onFechar, existentes, onIncluir }: { onFechar: () => void; existentes: Linha[]; onIncluir: (l: Linha) => void }) {
  const s = useSessao();
  const minhas = useMinhasTarefas(s.perfil.registro, false);
  const carteira = useCarteira();
  const [escolha, setEscolha] = useState<string | null>(null);
  const opcoes: Opcao<string | null>[] = useMemo(() => {
    const planos = new Map((carteira.data ?? []).filter(e => e.plano_id && e.ativo && e.lanca_horas).map(e => [e.plano_id!, e]));
    const ja = new Set(existentes.map(l => l.chave));
    const t = (minhas.data ?? []).filter(m => m.item && planos.has(m.item.plano_id) && !ja.has(chaveDe(m.item.plano_id, m.id)))
      .map(m => ({ valor: chaveDe(m.item!.plano_id, m.id) as string | null, rotulo: `${m.codigo} ${m.titulo}`, sub: planos.get(m.item!.plano_id)?.codigo }));
    const p = [...planos.values()].filter(e => !ja.has(chaveDe(e.plano_id!, null)))
      .map(e => ({ valor: chaveDe(e.plano_id!, null) as string | null, rotulo: `${e.codigo}: sem tarefa`, sub: e.nome }));
    return [...t, ...p];
  }, [minhas.data, carteira.data, existentes]);

  const incluir = () => {
    if (!escolha) return;
    const [plano, ativ] = escolha.split('|');
    onIncluir({ chave: escolha, plano_id: plano, atividade_id: ativ || null });
    onFechar();
  };
  return (
    <Dialogo aberto onFechar={onFechar} titulo="Incluir linha"
      rodape={<><button className="btn ghost" onClick={onFechar}>Cancelar</button><button className="btn claro" disabled={!escolha} onClick={incluir}>Incluir</button></>}>
      <Campo rotulo="Tarefa ou plano" htmlFor="mh-linha" ajuda="Suas tarefas abertas nos planos que lançam horas e, para gestão e reuniões, o plano sem tarefa.">
        <Escolha id="mh-linha" valor={escolha} opcoes={opcoes} onMudar={setEscolha} vazio="Escolha" />
      </Campo>
      {minhas.isLoading && <p className="mini">Carregando suas tarefas.</p>}
    </Dialogo>
  );
}

export { PillEstado };
