/* A busca que também leva: escrever o nome do que se quer é o caminho mais
   curto para um plano, uma tarefa, uma pessoa ou uma tela. Procura só no
   que o app já carregou; um código (EQU-7) abre direto. */

import { useQueryClient } from '@tanstack/react-query';
import { useCarteira } from '../lib/consultas';
import { ir } from '../lib/rota';
import { ativoNaEquipe, useSessao } from '../lib/sessao';
import type { DadosPlano } from '../lib/tipos';
import { type Achado, type Bloco, type GrupoDeAchados, melhores, Paleta as PaletaNro } from '../nro/casca';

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

export function Paleta({ blocos, onFechar }: { blocos: Bloco[]; onFechar: () => void }) {
  const s = useSessao();
  const qc = useQueryClient();
  const carteira = useCarteira();

  const procurar = (q: string): GrupoDeAchados[] => {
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

    if (!q.trim()) {
      const ultimos = recentes().flatMap<Achado>(c => {
        const [, tipo, id] = c.split('/');
        if (tipo === 'p') { const p = planos.find(x => x.codigo === id); return p ? [{ ...daCarteira(p), n: 'historico' }] : []; }
        if (tipo === 't') { const t = tarefas.get(id); return [{ titulo: t?.titulo ?? id, sub: t ? `${t.codigo}, ${t.plano}` : 'Tarefa', n: 'historico', para: c }]; }
        const m = s.porRegistro.get(Number(id));
        return m ? [{ titulo: m.nome, sub: 'Carga', n: 'historico', para: c }] : [];
      }).slice(0, 5);
      return [{ rotulo: 'Abertos por último', itens: ultimos }, { rotulo: 'Ir para', itens: lugares.filter(l => !('sub' in l)) }];
    }
    const codigo = /^[a-z][a-z0-9]*-\d+$/i.test(q.trim()) ? q.trim().toUpperCase() : null;
    return [
      { rotulo: 'Projetos e trabalhos', itens: melhores(q, planos, p => [p.nome, p.codigo], daCarteira) },
      { rotulo: 'Tarefas', itens: [
        ...(codigo && !tarefas.has(codigo) ? [{ titulo: codigo, sub: 'Abrir pelo código', n: 'tarefa' as const, para: `/t/${codigo}` }] : []),
        ...melhores(q, [...tarefas.values()], t => [t.titulo, t.codigo], t => ({ titulo: t.titulo, sub: `${t.codigo}, ${t.plano}`, n: 'tarefa', para: `/t/${t.codigo}` })),
      ] },
      { rotulo: 'Pessoas', itens: melhores(q, s.membros.filter(ativoNaEquipe), m => [m.nome], m => ({ titulo: m.nome, sub: m.cargo ?? undefined, pessoa: m, para: `/pessoas/${m.registro}`, faz: 'Ver a carga' })) },
      { rotulo: 'Ir para', itens: melhores(q, lugares, l => [l.titulo], l => l) },
    ];
  };

  return (
    <PaletaNro exemplo="Plano, tarefa, pessoa ou tela" vazio={{ titulo: 'Nada com esse nome', texto: 'Tente o nome do plano, da pessoa ou o código da tarefa.' }}
      procurar={procurar} aoAbrir={ir} onFechar={onFechar} />
  );
}
