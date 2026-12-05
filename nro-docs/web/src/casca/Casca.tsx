import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { MenuLateral } from './MenuLateral';
import { BuscaRapida } from './BuscaRapida';
import { TrocarPessoa } from './TrocarPessoa';
import { useSessao } from '../api/consultas';
import { useApi } from '../api/contexto';
import { esconderDica } from '../ui/dica';

/* A casca do app: menu lateral, barra de topo do celular, a página e
   os diálogos globais (busca e troca de pessoa na demonstração). */

const CHAVE_MENU = 'nro-docs.menu';
const CHAVE_TEMA = 'nd.tema';

function menuInicial(): boolean {
  const salvo = localStorage.getItem(CHAVE_MENU);
  if (salvo) return salvo === 'recolhido';
  return window.innerWidth < 1280;
}

export function Casca() {
  const [recolhido, setRecolhido] = useState(menuInicial);
  const [gaveta, setGaveta] = useState(false);
  const [busca, setBusca] = useState(false);
  const [troca, setTroca] = useState(false);
  const [tema, setTema] = useState<'escuro' | 'claro'>(() => (document.documentElement.dataset.tema === 'claro' ? 'claro' : 'escuro'));
  const api = useApi();
  const { data: sessao } = useSessao();
  const navegar = useNavigate();
  const caminho = useRouterState({ select: s => s.location.pathname });

  // o balão de uma dica não sobrevive à troca de tela
  useEffect(() => esconderDica(), [caminho]);

  useEffect(() => {
    document.body.classList.toggle('lt-recolhida', recolhido);
  }, [recolhido]);

  useEffect(() => {
    document.body.classList.toggle('menu-open', gaveta);
  }, [gaveta]);

  useEffect(() => {
    if (tema === 'claro') document.documentElement.dataset.tema = 'claro';
    else delete document.documentElement.dataset.tema;
  }, [tema]);

  // "/" abre a busca, como no SOMA
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(alvo.tagName) && !alvo.isContentEditable) {
        e.preventDefault();
        setBusca(true);
      }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);

  const recolher = () => {
    document.body.classList.add('lt-animando');
    setTimeout(() => document.body.classList.remove('lt-animando'), 260);
    setRecolhido(r => {
      localStorage.setItem(CHAVE_MENU, r ? 'aberto' : 'recolhido');
      return !r;
    });
  };

  const fecharGaveta = useCallback(() => setGaveta(false), []);

  const trocarTema = () =>
    setTema(t => {
      const novo = t === 'claro' ? 'escuro' : 'claro';
      localStorage.setItem(CHAVE_TEMA, novo === 'claro' ? 'claro' : 'escuro');
      return novo;
    });

  return (
    <>
      <a className="pular" href="#conteudo">
        Pular para o conteúdo
      </a>
      <div className="lt-topo-m">
        <Link to="/" className="tm-simbolo" aria-label="Início do Docs">
          <img src="/marca/icone-quadrado-branco.svg" alt="" width={26} height={26} />
        </Link>
        <span className="tm-app">Docs</span>
        <button type="button" className="tm-bt" onClick={() => setGaveta(g => !g)} aria-expanded={gaveta} aria-controls="menu-lateral" aria-label={gaveta ? 'Fechar o menu' : 'Abrir o menu'}>
          {gaveta ? <X strokeWidth={1.8} aria-hidden /> : <Menu strokeWidth={1.8} aria-hidden />}
        </button>
      </div>
      <div className="lt-veu" onClick={fecharGaveta} aria-hidden="true" />
      <MenuLateral recolhido={recolhido} aoRecolher={recolher} aoAbrirBusca={() => setBusca(true)} aoTrocarPessoa={() => setTroca(true)} aoFecharGaveta={fecharGaveta} tema={tema} aoTrocarTema={trocarTema} />
      <main className="lt-conteudo" id="conteudo" tabIndex={-1}>
        <div className="pagina">
          {sessao && api.nome === 'Demonstração' && (
            <p className="faixa-demo">
              Demonstração, dados fictícios. Sessão: <b>{sessao.pessoa.nome}</b> ({sessao.pessoa.papel}).{' '}
              <button type="button" onClick={() => setTroca(true)}>
                Trocar pessoa
              </button>
            </p>
          )}
          <Outlet />
        </div>
      </main>
      <BuscaRapida aberta={busca} aoFechar={() => setBusca(false)} aoEscolher={codigo => {
        setBusca(false);
        void navegar({ to: '/acervo/$codigo', params: { codigo } });
      }} />
      <TrocarPessoa aberto={troca} aoFechar={() => setTroca(false)} />
    </>
  );
}
