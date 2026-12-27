/* A carteira: todos os projetos e trabalhos da NeuroDynamics, com o
   resumo do plano de cada um. Tabela para comparar e linha do tempo para
   ver o ano (o "roadmap" dos planos). */

import { type CSSProperties, useMemo, useState } from 'react';
import { acao } from '../lib/api';
import { chaves, useCarteira } from '../lib/consultas';
import { dataCurta, dataMedia, pct } from '../lib/formato';
import { ir } from '../lib/rota';
import { useQueryClient } from '@tanstack/react-query';
import type { EntradaCarteira } from '../lib/tipos';
import { dia, hoje, iso } from '../motor/datas';
import { type Cadencia, cadenciaDe, desvioEmSprints, rotuloSprint, sprintDe, textoDiasUteis } from '../motor/sprints';
import { Botao, Busca, Cabecalho, Erro, Esqueleto, Marcavel, Recorte, Vazio, Widget } from '../ui/blocos';
import { EstadoSaude, SAUDE, useAvisos } from '../ui/comum';
import { Ic } from '../ui/icones';

type Vista = 'tabela' | 'linha';

export default function Carteira() {
  const q = useCarteira();
  const qc = useQueryClient();
  const { avisar, falhou } = useAvisos();
  const [vista, setVista] = useState<Vista>('tabela');
  const [busca, setBusca] = useState('');
  const [so, setSo] = useState<'ativos' | 'todos'>('ativos');
  const [tipos, setTipos] = useState<Set<'projeto' | 'trabalho'>>(new Set(['projeto', 'trabalho']));
  const [abrindo, setAbrindo] = useState<string | null>(null);

  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return (q.data ?? []).filter(e =>
      (so === 'todos' || e.ativo) && tipos.has(e.tipo)
      && (!t || e.codigo.toLowerCase().includes(t) || e.nome.toLowerCase().includes(t)));
  }, [q.data, busca, so, tipos]);

  const resumo = useMemo(() => {
    const ativos = (q.data ?? []).filter(e => e.ativo && e.plano_id);
    const conta = (...k: string[]) => ativos.filter(e => k.includes(e.saude ?? '')).length;
    return {
      planos: ativos.length,
      noPrazo: conta('no_prazo', 'concluido'), emRisco: conta('em_risco'), fora: conta('fora_do_prazo'),
      marcos: ativos.reduce((s, e) => s + e.marcos_atrasados, 0),
      criticas: ativos.reduce((s, e) => s + e.criticas, 0),
      atrasadas: ativos.reduce((s, e) => s + e.atrasadas, 0),
    };
  }, [q.data]);

  const abrir = async (e: EntradaCarteira) => {
    if (e.plano_id) { ir(`/p/${e.codigo}`); return; }
    setAbrindo(e.id);
    try {
      await acao('pj_plano_abrir', { codigo: e.codigo });
      await qc.invalidateQueries({ queryKey: chaves.carteira });
      avisar(`Plano de ${e.codigo} criado.`);
      ir(`/p/${e.codigo}/gantt`);
    } catch (err) { falhou(err); } finally { setAbrindo(null); }
  };

  const alternarTipo = (t: 'projeto' | 'trabalho') => setTipos(s => {
    const n = new Set(s);
    if (n.has(t) && n.size > 1) n.delete(t); else n.add(t);
    return n;
  });

  const semAvaliacao = resumo.planos - resumo.noPrazo - resumo.emRisco - resumo.fora;
  const pedem = resumo.emRisco + resumo.fora;
  return (
    <>
      <Cabecalho titulo="Carteira"
        lead={!q.data ? 'Os projetos e os trabalhos da NeuroDynamics, cada um com o plano dele.'
          : pedem ? `${pedem === 1 ? 'Um plano pede' : `${pedem} planos pedem`} atenção: em risco ou fora do prazo.` : 'Nenhum plano em risco nem fora do prazo.'} />
      {q.isLoading ? <Esqueleto /> : q.isError ? <Erro erro={q.error} tentar={() => q.refetch()} /> : (
        <>
          <div className="n-mosaico">
            <Widget titulo="Planos no prazo" n="projeto" tom="ion" cols={6} grande veu={resumo.planos ? resumo.noPrazo / resumo.planos : 0}
              valor={resumo.noPrazo} un={`de ${resumo.planos} ${resumo.planos === 1 ? 'plano ativo' : 'planos ativos'}`}
              pe={<ul className="n-tipos">
                {resumo.emRisco > 0 && <li className="t-atencao"><span><b>{resumo.emRisco}</b> em risco</span></li>}
                {resumo.fora > 0 && <li className="t-erro"><span><b>{resumo.fora}</b> fora do prazo</span></li>}
                {semAvaliacao > 0 && <li><span><b>{semAvaliacao}</b> sem avaliação</span></li>}
              </ul>} />
            <Widget titulo="Marcos atrasados" n="bandeira" tom="ritmo" cols={3} valor={resumo.marcos}
              pe={resumo.marcos ? 'A data passou e o marco segue aberto' : 'Nenhum marco passou da data'} />
            <Widget titulo="Tarefas críticas" n="alerta" tom="impulso" cols={3} valor={resumo.criticas} un={resumo.criticas === 1 ? 'aberta' : 'abertas'}
              pe={`Sem folga: atrasar uma atrasa o plano. ${resumo.atrasadas ? `${resumo.atrasadas} ${resumo.atrasadas === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'} no total.` : 'Nenhuma tarefa atrasada.'}`} />
          </div>
          <section className="n-superficie" aria-label="Projetos e trabalhos">
            <div className="n-barra">
              <Busca rotulo="Buscar na carteira" placeholder="Buscar por código ou nome" valor={busca} onMudar={setBusca} />
              <Recorte rotulo="Situação" atual={so} onMudar={setSo} itens={[{ k: 'ativos', rotulo: 'Ativos' }, { k: 'todos', rotulo: 'Todos' }]} />
              <div className="n-escolhas varias" role="group" aria-label="Tipo">
                <Marcavel ligada={tipos.has('projeto')} onMudar={() => alternarTipo('projeto')}>Projetos</Marcavel>
                <Marcavel ligada={tipos.has('trabalho')} onMudar={() => alternarTipo('trabalho')}>Trabalhos</Marcavel>
              </div>
              <span className="total">{lista.length} {lista.length === 1 ? 'item' : 'itens'}</span>
              <Recorte rotulo="Visualização" atual={vista} onMudar={setVista} itens={[{ k: 'tabela', rotulo: 'Tabela' }, { k: 'linha', rotulo: 'Linha do tempo' }]} />
            </div>
            {!lista.length ? (
              <Vazio titulo="Nada com esse filtro" texto="Mude a busca ou mostre também os encerrados.">
                <Botao tipo="ghost" mini onClick={() => { setBusca(''); setSo('todos'); }}>Mostrar tudo</Botao>
              </Vazio>
            ) : vista === 'tabela' ? (
              <TabelaCarteira lista={lista} abrir={abrir} abrindo={abrindo} />
            ) : (
              <LinhaDoTempo lista={lista.filter(e => e.inicio && (e.fim || e.fim_alvo))} />
            )}
          </section>
        </>
      )}
    </>
  );
}

/** a data e, embaixo, a sprint dela, na cadência do plano */
function DataESprint({ data, cad }: { data: string | null; cad: Cadencia }) {
  if (!data) return null;
  return <>{dataCurta(data)}<small>{rotuloSprint(sprintDe(cad, dia(data)))}</small></>;
}

/** '+0,4 sprint': o número na letra da tabela, a unidade na de texto */
function Desvio({ texto }: { texto: string }) {
  const i = texto.lastIndexOf(' ');
  return <>{texto.slice(0, i)} <span className="dim">{texto.slice(i + 1)}</span></>;
}

function TabelaCarteira({ lista, abrir, abrindo }: { lista: EntradaCarteira[]; abrir: (e: EntradaCarteira) => void; abrindo: string | null }) {
  const ano = new Date().getFullYear();
  return (
    <div className="n-tab n-rola">
      <table className="n-tabela pj-cart">
        <thead>
          <tr>
            <th>Código</th><th>Nome</th><th>Saúde</th><th className="num">Progresso</th>
            <th>Início</th><th>Fim previsto</th><th>Fim desejado</th><th className="num" title="Fim previsto menos o fim da linha de base, em sprints do plano">Desvio</th>
            <th>Próximo marco</th><th className="num">Atrasadas</th><th className="num">Críticas</th>
          </tr>
        </thead>
        <tbody>
          {lista.map(e => {
            const dv = e.desvio_fim;
            const cad = cadenciaDe(e);
            return (
              <tr key={e.id} className="clica" tabIndex={0} onClick={() => abrir(e)} onKeyDown={k => { if (k.key === 'Enter') abrir(e); }}>
                <td className="n-cod">{e.codigo}</td>
                <td className="nome-col c-nome">
                  <b>{e.nome}</b>
                  <small>{e.tipo === 'projeto' ? 'Projeto' : 'Trabalho'}{e.ativo ? '' : ', encerrado'}</small>
                </td>
                <td>{e.plano_id ? <EstadoSaude saude={e.saude} /> : (
                  <button className="btn ghost mini" disabled={abrindo === e.id} onClick={ev => { ev.stopPropagation(); abrir(e); }}>
                    <Ic n="mais" />{abrindo === e.id ? 'Criando' : 'Criar plano'}
                  </button>
                )}</td>
                <td className="num">{e.progresso !== null && <>{pct(e.progresso)}<span className="n-prog" aria-hidden="true"><i style={{ '--p': `${e.progresso}%` } as CSSProperties} /></span></>}</td>
                <td className="c-nao"><DataESprint data={e.inicio} cad={cad} /></td>
                <td className="c-rot" data-r="Fim"><DataESprint data={e.fim} cad={cad} /></td>
                <td className="c-nao"><DataESprint data={e.fim_alvo} cad={cad} /></td>
                <td className={`num c-rot${dv !== null && dv > 0 ? ' ruim' : ''}`} data-r="Desvio"
                  title={dv ? `${textoDiasUteis(Math.abs(dv))} ${dv > 0 ? 'depois' : 'antes'} da linha de base` : undefined}>
                  {dv === null ? '' : dv === 0 ? '0' : <Desvio texto={desvioEmSprints(dv, e.dias_sprint ?? 10)} />}
                </td>
                <td className="marco-td c-nao">{e.proximo_marco ? (
                  <>{e.proximo_marco.titulo ?? 'Marco'}<small>{dataMedia(e.proximo_marco.data, ano)}</small></>
                ) : ''}</td>
                <td className={`num c-rot${e.atrasadas ? ' ruim' : ''}`} data-r="Atrasadas">{e.plano_id ? e.atrasadas : ''}</td>
                <td className="num c-nao">{e.plano_id ? e.criticas : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** 'S20 a S32 (05/10/26 a 22/03/27)', na cadência do plano */
function periodo(e: EntradaCarteira): string {
  const cad = cadenciaDe(e);
  const s = (d: string) => rotuloSprint(sprintDe(cad, dia(d)));
  const fim = e.fim ?? e.fim_alvo!;
  return `${s(e.inicio!)} a ${s(fim)} (${dataCurta(e.inicio)} a ${dataCurta(fim)})`;
}

/** A linha do tempo da carteira: uma barra por plano, do início ao fim previsto, com o fim desejado marcado. */
function LinhaDoTempo({ lista }: { lista: EntradaCarteira[] }) {
  const hj = hoje();
  if (!lista.length) return <Vazio titulo="Sem datas para desenhar" texto="Os planos aparecem aqui quando têm início e fim." />;
  let ini = Infinity, fim = -Infinity;
  for (const e of lista) {
    ini = Math.min(ini, dia(e.inicio!));
    fim = Math.max(fim, dia(e.fim ?? e.fim_alvo!), e.fim_alvo ? dia(e.fim_alvo) : -Infinity);
  }
  ini = Math.min(ini, hj) - 7;
  fim = Math.max(fim, hj) + 14;
  const W = 1120, rot = 230, alt = 38, larg = W - rot - 10;
  const x = (d: number) => rot + ((d - ini) / (fim - ini)) * larg;
  // marcas de mês
  const meses: { d: number; t: string }[] = [];
  const di = new Date(`${iso(ini)}T00:00:00Z`);
  di.setUTCDate(1);
  for (let k = 0; k < 60; k++) {
    const d = dia(di.toISOString().slice(0, 10));
    if (d > fim) break;
    if (d >= ini) meses.push({ d, t: di.toLocaleString('pt-BR', { month: 'short', timeZone: 'UTC' }).replace('.', '') + (di.getUTCMonth() === 0 ? ` ${di.getUTCFullYear()}` : '') });
    di.setUTCMonth(di.getUTCMonth() + 1);
  }
  const H = 38 + lista.length * alt + 6;
  return (
    <div className="roadmap" role="img" aria-label="Linha do tempo dos planos">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" preserveAspectRatio="xMinYMin meet">
        {meses.map(m => (
          <g key={m.d}>
            <line x1={x(m.d)} x2={x(m.d)} y1={30} y2={H} className="rm-grade" />
            <text x={x(m.d)} y={18} className="rm-mes">{m.t}</text>
          </g>
        ))}
        {lista.map((e, k) => {
          const y = 38 + k * alt;
          const a = dia(e.inicio!), b = dia(e.fim ?? e.fim_alvo!) + 1;
          const tom = e.saude === 'fora_do_prazo' ? 'erro' : e.saude === 'em_risco' ? 'atencao' : e.saude === 'no_prazo' ? 'ok' : 'neutro';
          return (
            <g key={e.id} className="rm-linha" onClick={() => e.plano_id && ir(`/p/${e.codigo}`)} style={{ cursor: e.plano_id ? 'pointer' : 'default' }}>
              <rect x={0} y={y} width={W} height={alt} rx={8} className="rm-fundo" />
              <text x={10} y={y + 16} className="rm-nome">{e.nome.length > 30 ? e.nome.slice(0, 29) + '…' : e.nome}</text>
              <text x={10} y={y + 31} className="rm-cod">{e.codigo}</text>
              <rect x={x(a)} y={y + 11} width={Math.max(3, x(b) - x(a))} height={16} rx={4} className={`rm-barra t-${tom}`} />
              {e.progresso !== null && (
                <rect x={x(a)} y={y + 11} width={Math.max(0, (x(b) - x(a)) * (e.progresso / 100))} height={16} rx={4} className={`rm-feito t-${tom}`} />
              )}
              {e.fim_alvo && <path d={`M${x(dia(e.fim_alvo) + 1)} ${y + 12} l5 7 l-5 7 l-5 -7z`} className="rm-alvo"><title>Fim desejado</title></path>}
              <title>{`${e.codigo} ${e.nome}: ${periodo(e)}; ${e.saude ? SAUDE[e.saude].rotulo.toLowerCase() : 'sem saúde informada'}`}</title>
            </g>
          );
        })}
        <line x1={x(hj)} x2={x(hj)} y1={26} y2={H} className="rm-hoje" />
      </svg>
      <p className="rm-legenda">
        <span><i className="rm-amostra t-ok" />no prazo</span>
        <span><i className="rm-amostra t-atencao" />em risco</span>
        <span><i className="rm-amostra t-erro" />fora do prazo</span>
        <span><i className="rm-amostra t-neutro" />sem avaliação</span>
        <span><i className="lg-feito" />já feito</span>
        <span><i className="lg-hoje" />hoje</span>
        <span><i className="lg-alvo" />fim desejado</span>
      </p>
    </div>
  );
}
