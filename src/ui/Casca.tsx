/* A casca é a da biblioteca; aqui fica o que é do Projects: os lugares, a
   conta, as notificações e o nome da aba. */

import { type ReactNode, useEffect, useMemo } from 'react';
import { PORTAL_URL, VERSAO } from '../config';
import { useCarteira, useConfig, useNotificacoes, usePlano } from '../lib/consultas';
import { useCaminho } from '../lib/rota';
import { useContaSessao, useSessao } from '../lib/sessao';
import { Casca as CascaNro } from '../nro/casca';
import { espacos } from './espacos';
import { Notificacoes } from './Notificacoes';
import { lembrar, Paleta } from './Paleta';

const PAPEIS: Record<string, string> = {
  admin: 'Administração', pessoal: 'Depto. de Pessoal', lideranca: 'Liderança', selecao: 'Comitê de Seleção', leitura: 'Consulta',
};
const PE = ['minhas', 'carteira', 'horas', 'carga'];

export function Casca({ children }: { children: ReactNode }) {
  const s = useSessao();
  const { sair } = useContaSessao();
  const caminho = useCaminho();
  const carteira = useCarteira();
  const config = useConfig();
  const notif = useNotificacoes(s.perfil.registro);
  useEffect(() => { lembrar(caminho); }, [caminho]);

  const planos = useMemo(() => (carteira.data ?? [])
    .filter(p => p.plano_id && p.vejo && p.ativo)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt')), [carteira.data]);
  const codigo = /^\/p\/([^/]+)/.exec(caminho)?.[1]?.toUpperCase() ?? null;
  const atual = (codigo && carteira.data?.find(p => p.codigo.toUpperCase() === codigo && p.plano_id)) || null;
  // a mesma leitura que a tela do plano faz: os números do menu saem dela
  const dados = usePlano(atual?.plano_id).data;
  const blocos = useMemo(() => espacos({
    caminho, planos, atual, dados, comHoras: planos.some(p => p.lanca_horas), configura: !!config.data?.pode_editar,
  }), [caminho, planos, atual, dados, config.data?.pode_editar]);

  // o nome da aba diz a tela: "Quadro, Équio | Projects"
  const aberto = blocos.flatMap(b => b.itens).find(e => e.aberto);
  const solto = /^\/[tr]\/([^/]+)/.exec(caminho)?.[1]?.toUpperCase();
  const aba = solto ?? [aberto?.filhos?.find(f => f.atual)?.rot, aberto?.rot].filter(Boolean).join(', ');
  useEffect(() => { document.title = aba ? `${aba} | Projects` : 'Projects | NeuroDynamics'; }, [aba]);

  const papel = PAPEIS[s.perfil.papeis[0]] ?? s.eu?.cargo ?? 'Membro';
  return (
    <CascaNro sistema="projects" nome="Projects" versao={VERSAO} caminho={caminho} blocos={blocos} pe={PE}
      pessoa={{ nome: s.perfil.nome || s.eu?.nome || s.email || 'Conta', foto_url: s.eu?.foto_url }}
      papel={[papel, s.email].filter(Boolean).join(', ')}
      itensConta={[
        { texto: 'Minha conta no SOMA', icone: 'pessoa', href: `${PORTAL_URL}/#/conta`, fora: true },
        { texto: 'Avisos que recebo', icone: 'aviso', href: `${PORTAL_URL}/#/conta/avisos`, fora: true },
      ]}
      aoSair={() => void sair()}
      busca={{ rotulo: 'Buscar plano, tarefa ou pessoa', janela: fechar => <Paleta blocos={blocos} onFechar={fechar} /> }}
      sino={{ novas: (notif.data ?? []).filter(n => !n.lida).length, painel: fechar => <Notificacoes onFechar={fechar} /> }}
      rodape={<a href={PORTAL_URL} target="_blank" rel="noopener noreferrer">Abrir o SOMA</a>}>
      {children}
    </CascaNro>
  );
}
