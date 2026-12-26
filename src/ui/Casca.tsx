/* A casca: a mesma do SOMA, com a assinatura do Projects. Barra no alto
   (menu, plataformas, busca, sino, aparência e conta) e o menu à esquerda,
   que recolhe para os ícones; no celular ele vira gaveta e os lugares do
   dia ficam na barra de baixo. O desenho é todo da biblioteca. */

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PORTAL_URL, VERSAO } from '../config';
import { useCarteira, useConfig, useNotificacoes, usePlano } from '../lib/consultas';
import { useCaminho } from '../lib/rota';
import { useContaSessao, useSessao } from '../lib/sessao';
import { useTema } from '../lib/tema';
import { BotaoIcone, Retrato } from './blocos';
import { type Espaco, espacos, type Filho } from './espacos';
import { Ic } from './icones';
import { junta } from './junta';
import type { ItemMenu } from './nro';
import { Notificacoes } from './Notificacoes';
import { lembrar, Paleta } from './Paleta';

const CHAVE_MENU = 'nd.menu';
const PAPEIS: Record<string, string> = {
  admin: 'Administração', pessoal: 'Depto. de Pessoal', lideranca: 'Liderança', selecao: 'Comitê de Seleção', leitura: 'Consulta',
};

/** Os outros sistemas do ecossistema: mesma conta, mesma linguagem. */
const PLATAFORMAS: ItemMenu[] = [
  { texto: 'SOMA', detalhe: 'Pessoas, acessos, pedidos e bens', href: PORTAL_URL },
  { texto: 'Projects', detalhe: 'Projetos, do escopo à entrega', marcado: true, fazer: () => { location.hash = '#/'; } },
  { texto: 'Studio', detalhe: 'Publicações e banco de imagens', href: `${PORTAL_URL}/#/studio` },
  { texto: 'LABBIO', detalhe: 'O laboratório e a sala', href: `${PORTAL_URL}/labbio` },
  { texto: 'Brand', detalhe: 'Manual e peças da marca', href: 'https://brand.neurodynamics.dev' },
  { texto: 'Auth', detalhe: 'Conferir documentos emitidos', href: 'https://auth.neurodynamics.dev' },
  { texto: 'Site', detalhe: 'neurodynamics.dev', href: 'https://neurodynamics.dev' },
];

const MOVEL = window.matchMedia('(max-width:900px)');

function comecaFino(): boolean {
  try { const v = localStorage.getItem(CHAVE_MENU); if (v) return v === 'recolhido'; } catch { /* sem armazenamento */ }
  return window.innerWidth < 1180;
}

const Numero = ({ n }: { n?: number }) => (n ? <span className="n-n">{n > 99 ? '99+' : n}</span> : null);

function Filhos({ filhos }: { filhos: Filho[] }) {
  return filhos.map(f => (
    <a key={f.href} href={f.href} aria-current={f.atual ? 'page' : undefined}>
      {f.rot}{!!f.n && <span className="n-n" title={f.dica}>{f.n}</span>}
    </a>
  ));
}

function LugarDoMenu({ e, fino }: { e: Espaco; fino: boolean }) {
  const filhoAtual = e.filhos?.some(f => f.atual);
  return (
    <div>
      <a className={junta('n-espaco', e.aberto && 'aberto')} href={e.href} aria-current={e.aberto && (!filhoAtual || fino) ? 'page' : undefined}
        aria-label={fino ? e.rot : undefined} data-dica={fino ? e.rot : undefined} data-dica-lado="direita">
        <Ic n={e.n} /><span className="rot">{e.rot}</span>
      </a>
      {e.aberto && !!e.filhos?.length && !fino && (
        <div className="n-filhos" role="navigation" aria-label={e.nomeDosFilhos}><Filhos filhos={e.filhos} /></div>
      )}
    </div>
  );
}

export function Casca({ children }: { children: ReactNode }) {
  const s = useSessao();
  const { sair } = useContaSessao();
  const caminho = useCaminho();
  const [tema, alternarTema] = useTema();
  const [fino, setFino] = useState(comecaFino);
  const [movel, setMovel] = useState(MOVEL.matches);
  const [gaveta, setGaveta] = useState(false);
  const [sino, setSino] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const trilho = useRef<HTMLElement>(null);
  const lugar = useRef<HTMLElement>(null);
  const carteira = useCarteira();
  const config = useConfig();
  const notif = useNotificacoes(s.perfil.registro);
  const naoLidas = (notif.data ?? []).filter(n => !n.lida).length;

  useEffect(() => { const f = () => setMovel(MOVEL.matches); MOVEL.addEventListener('change', f); return () => MOVEL.removeEventListener('change', f); }, []);
  // trocar de tela guarda a gaveta e volta ao alto
  useEffect(() => { setGaveta(false); setSino(false); lembrar(caminho); }, [caminho]);
  // a gaveta fechada fica fora do alcance do teclado e do leitor de tela
  useEffect(() => { if (trilho.current) trilho.current.inert = movel && !gaveta; }, [movel, gaveta]);
  useEffect(() => {
    if (!gaveta) return;
    trilho.current?.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setGaveta(false); document.getElementById('burger')?.focus(); } };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [gaveta]);
  // a barra abre a busca de qualquer lugar, menos de onde se escreve
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
      if ((e.target as HTMLElement).closest?.('input,textarea,select,[contenteditable]')) return;
      e.preventDefault();
      setBuscando(true);
    };
    document.addEventListener('keydown', f);
    return () => document.removeEventListener('keydown', f);
  }, []);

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
  const aberto = blocos.flatMap(b => b.itens).find(e => e.aberto);
  const faixa = aberto?.filhos && aberto.filhos.length > 1 && aberto.filhos.some(f => f.atual) ? aberto : null;
  const estreito = fino || movel;

  // o nome da aba diz a tela: "Quadro, Équio | Projects"
  const solto = /^\/[tr]\/([^/]+)/.exec(caminho)?.[1]?.toUpperCase();
  const aba = solto ?? [aberto?.filhos?.find(f => f.atual)?.rot, aberto?.rot].filter(Boolean).join(', ');
  useEffect(() => { document.title = aba ? `${aba} | Projects` : 'Projects | NeuroDynamics'; }, [aba]);

  // numa faixa que não cabe na largura, o item atual fica à vista
  useEffect(() => {
    const nav = lugar.current, at = nav?.querySelector<HTMLElement>('[aria-current]');
    if (nav && at && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = at.offsetLeft - nav.offsetLeft - nav.clientWidth / 2 + at.offsetWidth / 2;
  }, [caminho, estreito, faixa]);

  const recolher = () => {
    const f = !fino;
    setFino(f);
    try { localStorage.setItem(CHAVE_MENU, f ? 'recolhido' : 'aberto'); } catch { /* ok */ }
    window.setTimeout(() => window.dispatchEvent(new Event('resize')), 220);
  };

  const nome = s.perfil.nome || s.eu?.nome || s.email || 'Conta';
  const papel = PAPEIS[s.perfil.papeis[0]] ?? s.eu?.cargo ?? 'Membro';
  const abrirConta = (bt: HTMLElement) => NRO.menu(bt, [
    { eu: { nome, foto_url: s.eu?.foto_url }, detalhe: `${papel}, ${s.email ?? ''}`.replace(/, $/, '') }, '-',
    { texto: 'Minha conta no SOMA', icone: 'pessoa', href: `${PORTAL_URL}/#/conta`, fora: true },
    { texto: 'Avisos que recebo', icone: 'aviso', href: `${PORTAL_URL}/#/conta/avisos`, fora: true }, '-',
    { linha: 'Aparência', opcoes: [['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'Auto']], valor: NRO.temaEscolhido(), aoMudar: v => NRO.tema(v as 'claro') }, '-',
    { texto: 'Sair da conta', icone: 'sair', fazer: () => void sair() },
  ], { rotulo: 'Sua conta' });

  const fecharSino = useCallback(() => setSino(false), []);
  const rotuloSino = naoLidas ? `Notificações, ${naoLidas} novas` : 'Notificações';
  const pe = blocos.flatMap(b => b.itens).filter(e => e.k !== 'plano' && e.k !== 'config').sort((a, b) => ORDEM_PE.indexOf(a.k) - ORDEM_PE.indexOf(b.k));

  return (
    <>
      <a className="salto" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Pular para o conteúdo</a>
      <div className={junta('n-app', fino && 'fino', gaveta && 'gaveta')} id="app">
        <header className="n-topo">
          <button type="button" id="burger" className="n-bic" onClick={() => setGaveta(g => !g)} aria-controls="lateral" aria-expanded={gaveta}
            aria-label={gaveta ? 'Fechar o menu' : 'Abrir o menu'}><Ic n="menu" /></button>
          <button type="button" id="lt-recolher" className="n-bic" onClick={recolher} aria-controls="lateral" aria-expanded={!fino}
            aria-label={fino ? 'Expandir o menu' : 'Recolher o menu'} data-dica={fino ? 'Expandir o menu' : 'Recolher o menu'}><Ic n={fino ? 'expandir' : 'recolher'} /></button>
          <button type="button" className="n-marca" aria-haspopup="menu" aria-label="NeuroDynamics Projects, trocar de plataforma"
            onClick={e => NRO.menu(e.currentTarget, [{ titulo: 'Plataformas' }, ...PLATAFORMAS], { rotulo: 'Plataformas da NeuroDynamics' })}>
            <img src="/ui/marca/projects.svg" alt="" height="22" /><Ic n="baixo" />
          </button>
          <button type="button" className="n-pedir" aria-haspopup="dialog" aria-label="Buscar plano, tarefa ou pessoa" aria-keyshortcuts="/" onClick={() => setBuscando(true)}>
            <Ic n="busca" /><span>Buscar plano, tarefa ou pessoa</span><kbd aria-hidden="true">/</kbd>
          </button>
          <button type="button" id="sino" className="n-bic" onClick={() => setSino(v => !v)} aria-expanded={sino} aria-haspopup="dialog" aria-label={rotuloSino} data-dica={sino ? undefined : 'Notificações'}>
            <Ic n="sino" /><Numero n={naoLidas} />
          </button>
          <BotaoIcone className="so-largo" n={tema === 'claro' ? 'lua' : 'sol'} rotulo={tema === 'claro' ? 'Usar o tema escuro' : 'Usar o tema claro'} onClick={alternarTema} />
          <button type="button" className="n-conta" aria-haspopup="menu" onClick={e => abrirConta(e.currentTarget)}>
            <Retrato registro={s.perfil.registro} decorativo /><span className="sr">Sua conta, {nome}</span>
          </button>
        </header>

        <aside className="n-trilho" id="lateral" ref={trilho}>
          <nav aria-label="Menu principal">
            {blocos.map(b => (
              <div key={b.nome} className="n-bloco" role="group" aria-label={b.nome}>
                <span className="n-bloco-nome" aria-hidden="true">{b.nome}</span>
                {b.itens.map(e => <LugarDoMenu key={e.k} e={e} fino={fino && !movel} />)}
              </div>
            ))}
          </nav>
        </aside>
        <div className="n-gaveta-veu" onClick={() => setGaveta(false)} aria-hidden="true" />

        <div className="n-principal">
          {/* as seções do lugar aberto, quando o menu está recolhido ou na gaveta */}
          {faixa && estreito && <nav className="n-secoes n-lugar" aria-label={faixa.nomeDosFilhos} ref={lugar}><Filhos filhos={faixa.filhos!} /></nav>}
          <main id="main" tabIndex={-1}>{children}</main>
          <footer className="n-rodape">
            <span>Projects {VERSAO}</span>
            <a href={PORTAL_URL} target="_blank" rel="noopener noreferrer">Abrir o SOMA</a>
          </footer>
        </div>

        <nav className="n-pe-m" aria-label="Atalhos">
          {pe.map(e => <a key={e.k} href={e.href} aria-current={e.aberto ? 'page' : undefined}><Ic n={e.n} />{CURTO[e.k] ?? e.rot}</a>)}
        </nav>
      </div>
      {sino && <Notificacoes onFechar={fecharSino} />}
      {buscando && <Paleta blocos={blocos} onFechar={() => setBuscando(false)} />}
    </>
  );
}

const ORDEM_PE = ['minhas', 'carteira', 'horas', 'carga'];
const CURTO: Record<string, string> = { minhas: 'Tarefas', horas: 'Horas', carga: 'Carga' };
