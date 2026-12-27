/* A configuração do Projects, que vale para todos os planos: a cadência
   das sprints da equipe (a unidade de tempo dos planos), a semana de 1
   FTE, o dia de trabalho, a capacidade padrão, a moeda e a taxa padrão, e
   o endereço que os avisos levam. Admin, liderança e PMO mudam; a equipe
   lê (a taxa padrão, só quem vê custos). Cada campo é conferido aqui e no
   banco, e o erro aparece no campo. Só vai o que mudou. */

import { useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useEffect, useState } from 'react';
import { acao, ErroApi } from '../lib/api';
import { useConfig } from '../lib/consultas';
import { type Chave, conferirConfig, dataValida, doBanco, type Erros } from '../lib/configuracao';
import { dataBr, dataHora, diaDaSemana, lerNumero, num } from '../lib/formato';
import { useNome } from '../lib/sessao';
import type { ConfigLida } from '../lib/tipos';
import { hoje, iso } from '../motor/datas';
import { cadenciaDe, fimDaSprint, inicioDaSprint, rotuloSprint, sprintDe } from '../motor/sprints';
import { Cabecalho, Campo, Erro, Esqueleto, Nota } from '../ui/blocos';
import { useAvisos } from '../ui/comum';

/** a ordem dos campos na tela: o foco vai para o primeiro com erro */
const ORDEM: Chave[] = ['sprint_semanas', 'sprint_inicio', 'horas_fte', 'horas_dia', 'capacidade_padrao_h', 'moeda', 'taxa_padrao', 'url_base'];

/** A sprint de hoje com a cadência do formulário: 'Hoje é a S24, de seg 23/11/2026 a dom 06/12/2026.' */
function sprintDeHoje(semanas: string, inicio: string): string {
  if (!/^[1-8]$/.test(semanas.trim()) || !dataValida(inicio.trim())) return 'As sprints são numeradas a partir dele.';
  const c = cadenciaDe({ sprint_semanas: Number(semanas), sprint_inicio: inicio.trim() });
  const n = sprintDe(c, hoje());
  const a = iso(inicioDaSprint(c, n)), b = iso(fimDaSprint(c, n));
  return `Hoje é a ${rotuloSprint(n)}, de ${diaDaSemana(a)} ${dataBr(a)} a ${diaDaSemana(b)} ${dataBr(b)}.`;
}

export default function Configuracao() {
  const q = useConfig();
  const nome = useNome();
  const c = q.data;
  return (
    <>
      <Cabecalho titulo="Configuração" meta={c && <span className="n-ajuda">Alterada em {dataHora(c.atualizado_em)}{c.atualizado_por ? `, por ${nome(c.atualizado_por)}` : ''}.</span>}
        lead="Os números que valem para todos os planos. O que um plano define nos seus ajustes vale mais que isto." />
      {q.isLoading ? <Esqueleto linhas={8} />
        : q.isError || !c ? <Erro erro={q.error ?? 'A configuração não veio.'} tentar={() => void q.refetch()} />
        : <Formulario key={JSON.stringify(c)} c={c} />}
    </>
  );
}

function Formulario({ c }: { c: ConfigLida }) {
  const qc = useQueryClient();
  const { avisar, falhou } = useAvisos();
  const [inicial] = useState(() => doBanco(c));
  const [f, setF] = useState(inicial);
  const [erros, setErros] = useState<Erros>({});
  const [ocupado, setOcupado] = useState(false);
  // o campo que o banco recusou ganha o foco quando o formulário destrava
  const [recusado, setRecusado] = useState<string | null>(null);
  const pode = c.pode_editar;
  const mudou = (Object.keys(f) as Chave[]).some(k => f[k] !== inicial[k]);

  const mudar = (k: Chave) => (e: { target: { value: string } }) => {
    setF(x => ({ ...x, [k]: e.target.value }));
    if (erros[k]) setErros(x => ({ ...x, [k]: undefined }));
  };
  const focar = (k: string) => document.getElementById(`cf-${k}`)?.focus();
  useEffect(() => { if (recusado && !ocupado) { focar(recusado); setRecusado(null); } }, [recusado, ocupado]);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    const { erros: novos, valores } = conferirConfig(f, c.ve_custos);
    setErros(novos);
    const primeiro = ORDEM.find(k => novos[k]);
    if (primeiro) { focar(primeiro); return; }
    const p = Object.fromEntries(Object.entries(valores).filter(([k]) => f[k as Chave] !== inicial[k as Chave]));
    if (!Object.keys(p).length) return;
    setOcupado(true);
    try {
      await acao('pj_config_salvar', p);
      avisar('Configuração salva.');
      // a configuração entra em quase tudo: a carga, os planos, os custos
      await qc.invalidateQueries();
    } catch (err) {
      if (err instanceof ErroApi && err.campo && err.campo in f) { setErros({ [err.campo]: err.message }); setRecusado(err.campo); }
      else falhou(err);
    } finally { setOcupado(false); }
  };

  const fte = lerNumero(f.horas_fte);
  return (
    <form className="cf" onSubmit={e => void salvar(e)} noValidate>
      {!pode && <Nota tom="info" titulo="Somente leitura">A configuração é de admin, da liderança e do PMO.</Nota>}
      <fieldset disabled={!pode || ocupado} className="cf-campos">
        <section className="n-secao">
          <div className="n-secao-topo"><h2>Sprints</h2></div>
          <p className="n-ajuda cf-nota">A unidade de tempo dos planos: as durações, o Gantt, a carga e o acompanhamento são contados em sprints. Um plano pode ter a sua cadência, nos ajustes dele.</p>
          <div className="form-grid cf-grade">
            <Campo rotulo="Duração da sprint" htmlFor="cf-sprint_semanas" erro={erros.sprint_semanas}
              ajuda={`Em semanas corridas. ${/^[1-8]$/.test(f.sprint_semanas) ? `Com cinco dias úteis por semana, uma sprint tem ${Number(f.sprint_semanas) * 5} dias úteis.` : ''}`}>
              <select id="cf-sprint_semanas" value={f.sprint_semanas} onChange={mudar('sprint_semanas')} aria-invalid={!!erros.sprint_semanas}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n} value={String(n)}>{n === 1 ? '1 semana' : `${n} semanas`}</option>)}
              </select>
            </Campo>
            <Campo rotulo="Começo da sprint 1" htmlFor="cf-sprint_inicio" erro={erros.sprint_inicio}
              ajuda={sprintDeHoje(f.sprint_semanas, f.sprint_inicio)}>
              <input id="cf-sprint_inicio" type="date" min="2000-01-01" max="2100-12-31" value={f.sprint_inicio}
                onChange={mudar('sprint_inicio')} aria-invalid={!!erros.sprint_inicio} />
            </Campo>
          </div>
        </section>
        <section className="n-secao">
          <div className="n-secao-topo"><h2>Tempo de trabalho</h2></div>
          <div className="form-grid cf-grade">
            <Campo rotulo="Semana de 1 FTE (horas)" htmlFor="cf-horas_fte" erro={erros.horas_fte}
              ajuda={`Uma pessoa em tempo integral. Os engajamentos e as capacidades viram FTE por ela: 0,5 FTE é ${fte && fte > 0 ? num(fte / 2, 2) + ' h' : 'a metade'} por semana.`}>
              <input id="cf-horas_fte" inputMode="decimal" value={f.horas_fte} onChange={mudar('horas_fte')} aria-invalid={!!erros.horas_fte} />
            </Campo>
            <Campo rotulo="Dia de trabalho (horas)" htmlFor="cf-horas_dia" erro={erros.horas_dia}
              ajuda="O que 1 de unidade numa tarefa trabalha em cada dia útil. Um plano pode ter o seu, nos ajustes dele.">
              <input id="cf-horas_dia" inputMode="decimal" value={f.horas_dia} onChange={mudar('horas_dia')} aria-invalid={!!erros.horas_dia} />
            </Campo>
            <Campo rotulo="Capacidade padrão (horas)" htmlFor="cf-capacidade_padrao_h" erro={erros.capacidade_padrao_h}
              ajuda="Por semana, de quem ainda não informou a sua. Cada pessoa informa a sua em Carga da equipe.">
              <input id="cf-capacidade_padrao_h" inputMode="decimal" value={f.capacidade_padrao_h} onChange={mudar('capacidade_padrao_h')} aria-invalid={!!erros.capacidade_padrao_h} />
            </Campo>
          </div>
        </section>
        {c.ve_custos && (
          <section className="n-secao">
            <div className="n-secao-topo"><h2>Custos</h2></div>
            <div className="form-grid cf-grade">
              <Campo rotulo="Moeda" htmlFor="cf-moeda" erro={erros.moeda} ajuda="O código da ISO 4217. Vale para os orçamentos e o valor agregado.">
                <input id="cf-moeda" value={f.moeda} maxLength={3} autoCapitalize="characters" spellCheck={false} onChange={mudar('moeda')} aria-invalid={!!erros.moeda} />
              </Campo>
              <Campo rotulo={`Taxa padrão (${/^[A-Za-z]{3}$/.test(f.moeda.trim()) ? f.moeda.trim().toUpperCase() : c.moeda} por hora)`} htmlFor="cf-taxa_padrao" erro={erros.taxa_padrao}
                ajuda="De quem não tem taxa própria. Vazia, a hora dessas pessoas conta zero no valor agregado em dinheiro; em horas, conta igual.">
                <input id="cf-taxa_padrao" inputMode="decimal" value={f.taxa_padrao} onChange={mudar('taxa_padrao')} aria-invalid={!!erros.taxa_padrao} />
              </Campo>
            </div>
          </section>
        )}
        <section className="n-secao">
          <div className="n-secao-topo"><h2>Endereço do app</h2></div>
          <Campo rotulo="Endereço" htmlFor="cf-url_base" erro={erros.url_base}
            ajuda="Os avisos do portal levam a ele: as tarefas atribuídas, os riscos, as horas e os engajamentos.">
            <input id="cf-url_base" type="url" inputMode="url" spellCheck={false} value={f.url_base} onChange={mudar('url_base')} aria-invalid={!!erros.url_base} />
          </Campo>
        </section>
      </fieldset>
      {pode && (
        <div className="cf-acoes">
          <button className="btn solid" type="submit" disabled={!mudou || ocupado}>{ocupado ? 'Salvando' : 'Salvar'}</button>
          <button className="btn ghost" type="button" disabled={!mudou || ocupado} onClick={() => { setF(inicial); setErros({}); }}>Desfazer</button>
        </div>
      )}
    </form>
  );
}
