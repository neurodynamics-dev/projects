/* Os lugares do Projects: o que o menu, a faixa de seções do celular e a
   busca mostram. O endereço diz onde a pessoa está. */

import type { DadosPlano, EntradaCarteira } from '../lib/tipos';
import type { NomeIcone } from './icones';

export interface Filho { rot: string; href: string; atual: boolean; n?: number; dica?: string }
export interface Espaco { k: string; rot: string; n: NomeIcone; href: string; aberto: boolean; filhos?: Filho[]; nomeDosFilhos?: string }
export interface Bloco { nome: string; itens: Espaco[] }

export const SECOES: { k: string; rotulo: string }[] = [
  { k: '', rotulo: 'Visão geral' },
  { k: 'gantt', rotulo: 'Cronograma' },
  { k: 'quadro', rotulo: 'Quadro' },
  { k: 'recursos', rotulo: 'Recursos' },
  { k: 'horas', rotulo: 'Horas' },
  { k: 'riscos', rotulo: 'Riscos' },
  { k: 'status', rotulo: 'Status' },
  { k: 'ajustes', rotulo: 'Ajustes' },
];

/** As partes do plano aberto, com o que espera em cada uma. */
export function secoesDoPlano(codigo: string, secao: string, dados: DadosPlano | undefined): Filho[] {
  const riscos = dados?.riscos_abertos ?? 0, horas = dados?.horas_pendentes ?? 0;
  return SECOES
    // o plano que vai por sprint, sem horas, não tem a parte (a não ser com lançamento antigo esperando aprovação)
    .filter(s => s.k !== 'horas' || !dados || dados.plano.lanca_horas || horas > 0 || secao === 'horas')
    .map(s => ({
      rot: s.rotulo, href: `#/p/${codigo}${s.k ? '/' + s.k : ''}`, atual: secao === s.k,
      n: s.k === 'riscos' ? riscos : s.k === 'horas' ? horas : 0,
      dica: s.k === 'riscos' ? `${riscos} ${riscos === 1 ? 'registro aberto' : 'registros abertos'} no RAID (riscos, problemas, premissas e decisões)`
        : s.k === 'horas' ? `${horas} ${horas === 1 ? 'lançamento' : 'lançamentos'} de horas ${dados?.plano.eu.gestor ? 'para você aprovar' : 'esperando aprovação'}` : undefined,
    }));
}

export function espacos({ caminho, planos, atual, dados, comHoras, configura }: {
  caminho: string;
  /** os planos abertos que a pessoa vê, pelo nome */
  planos: EntradaCarteira[];
  atual: EntradaCarteira | null;
  dados: DadosPlano | undefined;
  comHoras: boolean;
  configura: boolean;
}): Bloco[] {
  const secao = /^\/p\/[^/]+\/([^/]+)/.exec(caminho)?.[1] ?? '';
  return [
    { nome: 'Meu dia', itens: [
      { k: 'minhas', rot: 'Minhas tarefas', n: 'tarefas' as const, href: '#/minhas', aberto: caminho === '/minhas' || caminho.startsWith('/t/') },
      // só aparece quando algum plano lança horas
      ...(comHoras || caminho === '/horas' ? [{ k: 'horas', rot: 'Minhas horas', n: 'horas' as const, href: '#/horas', aberto: caminho === '/horas' }] : []),
    ] },
    { nome: 'Projetos', itens: [
      { k: 'carteira', rot: 'Carteira', n: 'carteira' as const, href: '#/', aberto: caminho === '/',
        filhos: planos.slice(0, 12).map(p => ({ rot: p.nome, href: `#/p/${p.codigo}`, atual: false })), nomeDosFilhos: 'Planos abertos' },
      ...(atual ? [{ k: 'plano', rot: atual.nome, n: 'plano' as const, href: `#/p/${atual.codigo}`, aberto: true,
        filhos: secoesDoPlano(atual.codigo, secao, dados), nomeDosFilhos: 'Seções do plano' }] : []),
      { k: 'carga', rot: 'Carga da equipe', n: 'carga' as const, href: '#/carga', aberto: caminho.startsWith('/carga') || caminho.startsWith('/pessoas') },
    ] },
    // só para quem a muda: admin, liderança e PMO
    ...(configura ? [{ nome: 'Gestão', itens: [{ k: 'config', rot: 'Configuração', n: 'ajustes' as const, href: '#/config', aberto: caminho === '/config' }] }] : []),
  ];
}
