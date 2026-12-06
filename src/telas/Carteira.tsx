/* A carteira: todos os projetos e trabalhos da NeuroDynamics, com o
   resumo do plano de cada um. Tabela para comparar e linha do tempo para
   ver o ano (o "roadmap" dos planos). */

import { useMemo, useState } from 'react';
import { acao } from '../lib/api';
import { chaves, useCarteira } from '../lib/consultas';
import { dataCurta, dataMedia, pct } from '../lib/formato';
import { ir } from '../lib/rota';
import { useQueryClient } from '@tanstack/react-query';
import type { EntradaCarteira } from '../lib/tipos';
import { dia, hoje, iso } from '../motor/datas';
import { type Cadencia, cadenciaDe, desvioEmSprints, rotuloSprint, sprintDe, textoDiasUteis } from '../motor/sprints';
import { Cab, Erro, Esqueleto, PillSaude, SAUDE, useAvisos, Vazio } from '../ui/comum';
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
    return {
      planos: ativos.length,
      risco: ativos.filter(e => e.saude === 'em_risco' || e.saude === 'fora_do_prazo').length,
      marcos: ativos.reduce((s, e) => s + e.marcos_atrasados, 0),
      criticas: ativos.reduce((s, e) => s + e.criticas, 0),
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

  return (
    <>
      <Cab eyebrow="Projects" titulo="Carteira"
        lead="Os projetos e os trabalhos da NeuroDynamics, cada um com o plano dele: cronograma, marcos, equipe e saúde." />
      {q.isLoading ? <Esqueleto /> : q.isError ? <Erro erro={q.error} tentar={() => q.refetch()} /> : (
        <>
          <div className="metricas">
            <div className="metrica"><span className="rot">Planos ativos</span><span className="val">{resumo.planos}</span></div>
            <div className="metrica"><span className="rot">Em risco ou fora do prazo</span><span className="val">{resumo.risco}</span></div>
            <div className="metrica"><span className="rot">Marcos atrasados</span><span className="val">{resumo.marcos}</span></div>
            <div className="metrica"><span className="rot">Tarefas críticas abertas</span><span className="val">{resumo.criticas}</span></div>
          </div>
          <div className="ferramentas" style={{ marginTop: 24 }}>
            <div className="busca">
              <input type="search" placeholder="Buscar por código ou nome" aria-label="Buscar na carteira" value={busca} onChange={e => setBusca(e.target.value)} />
            </div>
            <div className="seg" role="group" aria-label="Situação">
              <button className={so === 'ativos' ? 'on' : ''} aria-pressed={so === 'ativos'} onClick={() => setSo('ativos')}>Ativos</button>
              <button className={so === 'todos' ? 'on' : ''} aria-pressed={so === 'todos'} onClick={() => setSo('todos')}>Todos</button>
            </div>
            <button className={`chip${tipos.has('projeto') ? ' on' : ''}`} aria-pressed={tipos.has('projeto')} onClick={() => alternarTipo('projeto')}>Projetos</button>
            <button className={`chip${tipos.has('trabalho') ? ' on' : ''}`} aria-pressed={tipos.has('trabalho')} onClick={() => alternarTipo('trabalho')}>Trabalhos</button>
            <div className="seg" role="group" aria-label="Visualização" style={{ marginLeft: 'auto' }}>
              <button className={vista === 'tabela' ? 'on' : ''} aria-pressed={vista === 'tabela'} onClick={() => setVista('tabela')}>Tabela</button>
              <button className={vista === 'linha' ? 'on' : ''} aria-pressed={vista === 'linha'} onClick={() => setVista('linha')}>Linha do tempo</button>
            </div>
            <span className="total"><b>{lista.length}</b> {lista.length === 1 ? 'item' : 'itens'}</span>
          </div>
          {!lista.length ? (
            <Vazio icone="carteira" titulo="Nada com esse filtro" texto="Mude a busca ou mostre também os encerrados.">
              <button className="btn ghost mini" onClick={() => { setBusca(''); setSo('todos'); }}>Mostrar tudo</button>
            </Vazio>
          ) : vista === 'tabela' ? (
            <TabelaCarteira lista={lista} abrir={abrir} abrindo={abrindo} />
          ) : (
            <LinhaDoTempo lista={lista.filter(e => e.inicio && (e.fim || e.fim_alvo))} />
          )}
        </>
      )}
    </>
  );
}

/** a data e, embaixo, a sprint dela, na cadência do plano */
function DataESprint({ data, cad }: { data: string | null; cad: Cadencia }) {
  if (!data) return null;
  return <>{dataCurta(data)}<span className="sub-linha">{rotuloSprint(sprintDe(cad, dia(data)))}</span></>;
}

/** '+0,4 sprint': o número na letra da tabela, a unidade na de texto */
function Desvio({ texto }: { texto: string }) {
  const i = texto.lastIndexOf(' ');
  return <>{texto.slice(0, i)} <span className="unid">{texto.slice(i + 1)}</span></>;
}

function TabelaCarteira({ lista, abrir, abrindo }: { lista: EntradaCarteira[]; abrir: (e: EntradaCarteira) => void; abrindo: string | null }) {
  const ano = new Date().getFullYear();
  return (
    <div className="tabela-rola">
      <table className="tabela trabalho carteira">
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
              <tr key={e.id} className="click" tabIndex={0} onClick={() => abrir(e)} onKeyDown={k => { if (k.key === 'Enter') abrir(e); }}>
                <td className="reg">{e.codigo}</td>
                <td className="nome-col">
                  <span className="nome">{e.nome}</span>
                  <span className="sub-linha">{e.tipo === 'projeto' ? 'Projeto' : 'Trabalho'}{e.ativo ? '' : ', encerrado'}</span>
                </td>
                <td>{e.plano_id ? <PillSaude saude={e.saude} /> : (
                  <button className="btn ghost mini" disabled={abrindo === e.id} onClick={ev => { ev.stopPropagation(); abrir(e); }}>
                    <Ic n="mais" />{abrindo === e.id ? 'Criando' : 'Criar plano'}
                  </button>
                )}</td>
                <td className="num">{e.progresso !== null ? pct(e.progresso) : ''}</td>
                <td><DataESprint data={e.inicio} cad={cad} /></td>
                <td><DataESprint data={e.fim} cad={cad} /></td>
                <td><DataESprint data={e.fim_alvo} cad={cad} /></td>
                <td className={`num${dv !== null && dv > 0 ? ' ruim' : ''}`}
                  title={dv ? `${textoDiasUteis(Math.abs(dv))} ${dv > 0 ? 'depois' : 'antes'} da linha de base` : undefined}>
                  {dv === null ? '' : dv === 0 ? '0' : <Desvio texto={desvioEmSprints(dv, e.dias_sprint ?? 10)} />}
                </td>
                <td className="marco-td">{e.proximo_marco ? (
                  <span className="marco-cel"><span className="mono">{dataMedia(e.proximo_marco.data, ano)}</span>{e.proximo_marco.titulo ? ` ${e.proximo_marco.titulo}` : ''}</span>
                ) : ''}</td>
                <td className={`num${e.atrasadas ? ' ruim' : ''}`}>{e.plano_id ? e.atrasadas : ''}</td>
                <td className="num">{e.plano_id ? e.criticas : ''}</td>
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
  if (!lista.length) return <Vazio icone="visao" titulo="Sem datas para desenhar" texto="Os planos aparecem aqui quando têm início e fim." />;
  let ini = Infinity, fim = -Infinity;
  for (const e of lista) {
    ini = Math.min(ini, dia(e.inicio!));
    fim = Math.max(fim, dia(e.fim ?? e.fim_alvo!), e.fim_alvo ? dia(e.fim_alvo) : -Infinity);
  }
  ini = Math.min(ini, hj) - 7;
  fim = Math.max(fim, hj) + 14;
  const W = 1000, rot = 220, alt = 30, larg = W - rot - 10;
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
  const H = 34 + lista.length * alt + 10;
  return (
    <div className="roadmap" role="img" aria-label="Linha do tempo dos planos">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" preserveAspectRatio="xMinYMin meet">
        {meses.map(m => (
          <g key={m.d}>
            <line x1={x(m.d)} x2={x(m.d)} y1={22} y2={H} className="rm-grade" />
            <text x={x(m.d) + 4} y={14} className="rm-mes">{m.t}</text>
          </g>
        ))}
        <line x1={x(hj)} x2={x(hj)} y1={18} y2={H} className="rm-hoje" />
        {lista.map((e, k) => {
          const y = 34 + k * alt;
          const a = dia(e.inicio!), b = dia(e.fim ?? e.fim_alvo!) + 1;
          const tom = e.saude === 'fora_do_prazo' ? 'critical' : e.saude === 'em_risco' ? 'caution' : e.saude === 'no_prazo' ? 'nominal' : 'idle';
          return (
            <g key={e.id} className="rm-linha" onClick={() => e.plano_id && ir(`/p/${e.codigo}`)} style={{ cursor: e.plano_id ? 'pointer' : 'default' }}>
              <text x={8} y={y + 15} className="rm-cod">{e.codigo}</text>
              <text x={8 + e.codigo.length * 7.4 + 8} y={y + 15} className="rm-nome">{e.nome.length > 22 ? e.nome.slice(0, 21) + '…' : e.nome}</text>
              <rect x={x(a)} y={y + 4} width={Math.max(3, x(b) - x(a))} height={alt - 12} rx={4} className={`rm-barra st-${tom}`} />
              {e.progresso !== null && (
                <rect x={x(a)} y={y + 4} width={Math.max(0, (x(b) - x(a)) * (e.progresso / 100))} height={alt - 12} rx={4} className="rm-feito" />
              )}
              {e.fim_alvo && <path d={`M${x(dia(e.fim_alvo) + 1)} ${y + 2} l5 7 l-5 7 l-5 -7z`} className="rm-alvo"><title>Fim desejado</title></path>}
              <title>{`${e.codigo} ${e.nome}: ${periodo(e)}; ${e.saude ? SAUDE[e.saude].rotulo.toLowerCase() : 'sem saúde informada'}`}</title>
            </g>
          );
        })}
      </svg>
      <p className="rm-legenda">
        <span><i className="rm-amostra st-nominal" />no prazo</span>
        <span><i className="rm-amostra st-caution" />em risco</span>
        <span><i className="rm-amostra st-critical" />fora do prazo</span>
        <span><i className="rm-amostra st-idle" />sem avaliação</span>
        <span><i className="lg-hoje" />hoje</span>
        <span><i className="lg-alvo" />fim desejado</span>
      </p>
    </div>
  );
}
