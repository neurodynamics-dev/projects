/* A busca que também leva: escrever o nome do que se quer é o caminho mais
   curto para um plano, uma tarefa, uma pessoa ou uma tela. Procura só no
   que o app já carregou; um código (EQU-7) abre direto. */

import { useQueryClient } from '@tanstack/react-query';
import { type KeyboardEvent as KE, useEffect, useMemo, useRef, useState } from 'react';
import { useCarteira } from '../lib/consultas';
import { ir } from '../lib/rota';
import { ativoNaEquipe, useSessao } from '../lib/sessao';
import type { DadosPlano } from '../lib/tipos';
import { Camada, Retrato, Vazio } from './blocos';
import type { Bloco } from './espacos';
import { Ic, type NomeIcone } from './icones';

const CHAVE = 'nd.projects.recentes';

/** os últimos lugares abertos: só o endereço, o nome vem dos dados na hora */
export function lembrar(caminho: string) {
  const c = /^\/(?:p\/[^/]+|t\/[^/]+|pessoas\/\d+)/.exec(caminho)?.[0];
  if (!c) return;
  try { localStorage.setItem(CHAVE, JSON.stringify([c, ...recentes().filter(x => x !== c)].slice(0, 6))); } catch { /* sem armazenamento */ }
}
function recentes(): string[] {
  try { const l = JSON.parse(localStorage.getItem(CHAVE) ?? '[]'); return Array.isArray(l) ? l.filter(x => typeof x === 'string' && x.startsWith('/')) : []; } catch { return []; }
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** 100 no começo, 60 no começo de uma palavra, 30 em qualquer lugar */
function nota(termo: string, ...textos: (string | null | undefined)[]): number {
  let m = 0;
  for (const t of textos) {
    if (!t) continue;
    const x = semAcento(t), i = x.indexOf(termo);
    if (i === 0) m = Math.max(m, 100);
    else if (i > 0) m = Math.max(m, /[^a-z0-9]/.test(x[i - 1]) ? 60 : 30);
  }
  return m;
}

interface Achado { titulo: string; sub?: string; n?: NomeIcone; registro?: number; para: string; faz?: string }
interface Grupo { rotulo: string; itens: Achado[] }

export function Paleta({ blocos, onFechar }: { blocos: Bloco[]; onFechar: () => void }) {
  const s = useSessao();
  const qc = useQueryClient();
  const carteira = useCarteira();
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const lista = useRef<HTMLDivElement>(null);

  const grupos = useMemo<Grupo[]>(() => {
    const planos = (carteira.data ?? []).filter(p => p.vejo);
    // as tarefas dos planos já abertos nesta sessão
    const tarefas = new Map<string, { codigo: string; titulo: string; plano: string }>();
    for (const [, d] of qc.getQueriesData<DadosPlano>({ queryKey: ['plano'] })) {
      for (const i of d?.itens ?? []) tarefas.set(i.codigo.toUpperCase(), { codigo: i.codigo, titulo: i.titulo, plano: d!.plano.nome });
    }
    const lugares = blocos.flatMap(b => b.itens).flatMap(e => [
      { titulo: e.rot, n: e.n, para: e.href.slice(1) },
      ...(e.k === 'plano' ? (e.filhos ?? []).map(f => ({ titulo: f.rot, sub: e.rot, n: e.n, para: f.href.slice(1) })) : []),
    ]);
    const daCarteira = (p: typeof planos[number]): Achado => ({ titulo: p.nome, sub: `${p.codigo}, ${p.tipo === 'projeto' ? 'projeto' : 'trabalho'}`, n: 'projeto', para: `/p/${p.codigo}` });

    const termo = semAcento(q.trim());
    if (!termo) {
      const ultimos = recentes().flatMap<Achado>(c => {
        const [, tipo, id] = c.split('/');
        if (tipo === 'p') { const p = planos.find(x => x.codigo === id); return p ? [{ ...daCarteira(p), n: 'historico' }] : []; }
        if (tipo === 't') { const t = tarefas.get(id); return [{ titulo: t?.titulo ?? id, sub: t ? `${t.codigo}, ${t.plano}` : 'Tarefa', n: 'historico', para: c }]; }
        const m = s.porRegistro.get(Number(id));
        return m ? [{ titulo: m.nome, sub: 'Carga', n: 'historico', para: c }] : [];
      }).slice(0, 5);
      return [{ rotulo: 'Abertos por último', itens: ultimos }, { rotulo: 'Ir para', itens: lugares.filter(l => !('sub' in l)) }].filter(g => g.itens.length);
    }
    const melhores = <T,>(l: T[], textos: (x: T) => (string | null | undefined)[], faz: (x: T) => Achado) => l
      .map(x => ({ x, v: nota(termo, ...textos(x)) })).filter(x => x.v).sort((a, b) => b.v - a.v).slice(0, 6).map(({ x }) => faz(x));
    const codigo = /^[a-z][a-z0-9]*-\d+$/i.test(q.trim()) ? q.trim().toUpperCase() : null;
    return [
      { rotulo: 'Projetos e trabalhos', itens: melhores(planos, p => [p.nome, p.codigo], daCarteira) },
      { rotulo: 'Tarefas', itens: [
        ...(codigo && !tarefas.has(codigo) ? [{ titulo: codigo, sub: 'Abrir pelo código', n: 'tarefa' as const, para: `/t/${codigo}` }] : []),
        ...melhores([...tarefas.values()], t => [t.titulo, t.codigo], t => ({ titulo: t.titulo, sub: `${t.codigo}, ${t.plano}`, n: 'tarefa', para: `/t/${t.codigo}` })),
      ] },
      { rotulo: 'Pessoas', itens: melhores(s.membros.filter(ativoNaEquipe), m => [m.nome], m => ({ titulo: m.nome, sub: m.cargo ?? undefined, registro: m.registro, para: `/pessoas/${m.registro}`, faz: 'Ver a carga' })) },
      { rotulo: 'Ir para', itens: melhores(lugares, l => [l.titulo], l => l) },
    ].filter(g => g.itens.length);
  }, [q, carteira.data, qc, blocos, s]);

  const todos = grupos.flatMap(g => g.itens);
  useEffect(() => { setHi(0); }, [q]);
  useEffect(() => { lista.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [hi, q]);

  const abrir = (a: Achado | undefined) => { if (!a) return; onFechar(); ir(a.para); };
  const tecla = (e: KE) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(i => Math.min(i + 1, todos.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); abrir(todos[hi]); }
  };

  return (
    <Camada classe="n-paleta" onFechar={onFechar} rotulo="Buscar" idTitulo="">
      <div className="n-paleta-topo">
        <Ic n="busca" />
        <input type="text" role="combobox" aria-label="Buscar" aria-expanded="true" aria-controls="pl-res" aria-activedescendant={todos.length ? `pl-${hi}` : undefined}
          autoComplete="off" spellCheck={false} placeholder="Plano, tarefa, pessoa ou tela" value={q} onChange={e => setQ(e.target.value)} onKeyDown={tecla} />
      </div>
      <div className="n-paleta-res" id="pl-res" role="listbox" aria-label="Resultados" ref={lista}>
        {!todos.length && <Vazio titulo="Nada com esse nome" texto="Tente o nome do plano, da pessoa ou o código da tarefa." />}
        {grupos.map(g => (
          <div key={g.rotulo} role="group" aria-label={g.rotulo}>
            <p className="grupo" aria-hidden="true">{g.rotulo}</p>
            {g.itens.map(a => {
              const i = todos.indexOf(a);
              return (
                <div key={a.para + a.titulo} id={`pl-${i}`} role="option" aria-selected={i === hi} onMouseMove={() => { if (i !== hi) setHi(i); }} onClick={() => abrir(a)}>
                  {a.registro ? <Retrato registro={a.registro} tam="p" decorativo /> : <Ic n={a.n ?? 'direita'} />}
                  <span><b>{a.titulo}</b>{a.sub && <small>{a.sub}</small>}</span>
                  <span className="faz">{a.faz ?? 'Abrir'}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="n-paleta-pe" aria-hidden="true">
        <span><kbd>↑</kbd><kbd>↓</kbd> escolher</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Esc</kbd> fechar</span>
      </div>
    </Camada>
  );
}
