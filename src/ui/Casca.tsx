/* A casca do app: o menu lateral do DS (SideMenu), igual ao do SOMA. No
   desktop recolhe para o trilho de ícones (a escolha fica em nd.menu); no
   celular vira gaveta puxada pela barra de topo. No pé, o sino, o tema e
   a conta. */

import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PORTAL_URL, PROJECTS_URL, VERSAO } from '../config';
import { sb } from '../lib/supabase';
import { chaves, useCarteira, useConfig, useNotificacoes } from '../lib/consultas';
import { relativo } from '../lib/formato';
import { destino, ir, useCaminho } from '../lib/rota';
import { useContaSessao, useSessao } from '../lib/sessao';
import { useTema } from '../lib/tema';
import { Avatar } from './comum';
import { Ic, type NomeIcone } from './icones';

const CHAVE_MENU = 'nd.menu';
const PAPEIS: Record<string, string> = {
  admin: 'Administração', pessoal: 'Depto. de Pessoal', lideranca: 'Liderança', selecao: 'Comitê de Seleção', leitura: 'Consulta',
};

function comecaRecolhido(): boolean {
  try { const v = localStorage.getItem(CHAVE_MENU); if (v) return v === 'recolhido'; } catch { /* sem armazenamento */ }
  return window.innerWidth < 1280;
}

const movel = () => window.matchMedia('(max-width:900px)').matches;

export function Casca({ children }: { children: ReactNode }) {
  const s = useSessao();
  const { sair } = useContaSessao();
  const caminho = useCaminho();
  const [tema, alternarTema] = useTema();
  const [recolhido, setRecolhido] = useState(comecaRecolhido);
  const [gaveta, setGaveta] = useState(false);
  const [sino, setSino] = useState(false);
  const [abertas, setAbertas] = useState<Set<string>>(new Set(['planos']));
  const lateral = useRef<HTMLElement>(null);
  const carteira = useCarteira();
  // o link da configuração: só para quem a muda (admin, liderança e PMO)
  const config = useConfig();
  const notif = useNotificacoes(s.perfil.registro);
  const naoLidas = (notif.data ?? []).filter(n => !n.lida).length;

  useEffect(() => {
    document.body.classList.toggle('lt-recolhida', recolhido);
    return () => document.body.classList.remove('lt-recolhida');
  }, [recolhido]);
  useEffect(() => {
    document.body.classList.toggle('menu-open', gaveta);
    if (lateral.current) lateral.current.inert = movel() && !gaveta;
  }, [gaveta]);
  useEffect(() => {
    const mq = window.matchMedia('(max-width:900px)');
    const f = () => { if (lateral.current) lateral.current.inert = mq.matches && !document.body.classList.contains('menu-open'); };
    f();
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  // trocar de tela fecha a gaveta
  useEffect(() => { setGaveta(false); setSino(false); }, [caminho]);

  const alternarLateral = () => {
    const r = !recolhido;
    document.body.classList.add('lt-animando');
    setRecolhido(r);
    try { localStorage.setItem(CHAVE_MENU, r ? 'recolhido' : 'aberto'); } catch { /* ok */ }
    window.setTimeout(() => { document.body.classList.remove('lt-animando'); window.dispatchEvent(new Event('resize')); }, 260);
  };

  // o voo do trilho abre ao lado do ícone, alinhado com ele e dentro da janela
  const ajustarVoo = (sec: HTMLElement) => {
    if (!document.body.classList.contains('lt-recolhida') || movel()) return;
    const sub = sec.querySelector<HTMLElement>(':scope > .lt-sub');
    const voo = sub?.firstElementChild as HTMLElement | null;
    if (!sub || !voo) return;
    voo.style.maxHeight = '';
    const folga = 10, cabe = window.innerHeight - 2 * folga;
    if (voo.offsetHeight > cabe) voo.style.maxHeight = `${cabe}px`;
    const linha = sec.querySelector('.lt-linha')!.getBoundingClientRect();
    sub.style.top = `${Math.max(folga, Math.min(linha.top - 4, window.innerHeight - folga - voo.offsetHeight))}px`;
  };

  const planos = useMemo(() => (carteira.data ?? [])
    .filter(p => p.plano_id && p.vejo && p.ativo)
    .sort((a, b) => a.codigo.localeCompare(b.codigo)), [carteira.data]);
  const planoAtual = /^\/p\/([^/]+)/.exec(caminho)?.[1] ?? null;
  // os planos vão por sprint; Minhas horas só aparece quando algum plano lança horas
  const comHoras = planos.some(p => p.lanca_horas);

  const item = (href: string, n: NomeIcone, rotulo: string, ativo: boolean) => (
    <div className={`lt-sec${ativo ? ' ativa' : ''}`} onMouseOver={e => ajustarVoo(e.currentTarget)} onFocus={e => ajustarVoo(e.currentTarget)}>
      <div className="lt-linha">
        <a className="lt-item" href={href} aria-current={ativo ? 'page' : undefined}>
          <Ic n={n} /><span className="lt-rot">{rotulo}</span>
        </a>
      </div>
      <div className="lt-sub lt-dica"><div className="lt-voo"><span className="lt-voo-tit">{rotulo}</span></div></div>
    </div>
  );

  const papel = PAPEIS[s.perfil.papeis[0]] ?? s.eu?.cargo ?? 'Membro';
  const nome = s.perfil.nome || s.eu?.nome || s.email || 'Conta';

  return (
    <>
      <header className="nd-lateral" id="lateral" ref={lateral}>
        <div className="lt-topo">
          <a className="lt-marca" href="#/" aria-label="Início do Projects" aria-current={caminho === '/' ? 'page' : undefined}>
            <span className="nd-signature"><span className="nd-brand-name">NeuroDynamics </span>Projects</span>
          </a>
          <button className="lt-recolher" onClick={alternarLateral} aria-controls="lateral" aria-expanded={!recolhido}
            aria-label={recolhido ? 'Expandir o menu' : 'Recolher o menu'} title={recolhido ? 'Expandir o menu' : 'Recolher o menu'}>
            <img className="lt-simbolo" src={tema === 'claro' ? '/marca/icon-square-solid-black.svg' : '/marca/icon-square-solid-white.svg'} alt="" />
            <Ic n="recolher" className="ic recolhe" />
            <Ic n="expandir" className="ic expande" />
          </button>
        </div>
        <nav className="lt-nav" aria-label="Menu principal">
          {item('#/', 'carteira', 'Carteira', caminho === '/')}
          {item('#/minhas', 'tarefas', 'Minhas tarefas', caminho === '/minhas')}
          {(comHoras || caminho === '/horas') && item('#/horas', 'horas', 'Minhas horas', caminho === '/horas')}
          {item('#/carga', 'carga', 'Carga da equipe', caminho.startsWith('/carga') || caminho.startsWith('/pessoas'))}
          <div className={`lt-sec${planoAtual ? ' ativa' : ''}${abertas.has('planos') ? ' aberta' : ''}`}
            onMouseOver={e => ajustarVoo(e.currentTarget)} onFocus={e => ajustarVoo(e.currentTarget)}>
            <div className="lt-linha">
              <a className="lt-item tem-filhos" href={planos[0] ? `#/p/${planos[0].codigo}` : '#/'}
                onClick={e => { if (!recolhido || movel()) { e.preventDefault(); setAbertas(a => { const n = new Set(a); if (n.has('planos')) n.delete('planos'); else n.add('planos'); return n; }); } }}>
                <Ic n="plano" /><span className="lt-rot">Planos</span>
              </a>
              <button className="lt-seta" aria-label={abertas.has('planos') ? 'Fechar a lista de planos' : 'Abrir a lista de planos'}
                aria-expanded={abertas.has('planos')}
                onClick={() => setAbertas(a => { const n = new Set(a); if (n.has('planos')) n.delete('planos'); else n.add('planos'); return n; })}>
                <Ic n="direita" />
              </button>
            </div>
            <div className="lt-sub">
              <div className="lt-voo">
                <span className="lt-voo-tit">Planos</span>
                {planos.length === 0 && <span className="lt-filho"><span className="nm">{carteira.isLoading ? 'Carregando' : 'Nenhum plano aberto'}</span></span>}
                {planos.slice(0, 30).map(p => (
                  <a key={p.id} className="lt-filho" href={`#/p/${p.codigo}`} aria-current={planoAtual === p.codigo ? 'page' : undefined} title={p.nome}>
                    <span className="nm">{p.nome}</span><span className="pf">{p.codigo}</span>
                  </a>
                ))}
              </div>
            </div>
          </div>
          {config.data?.pode_editar && item('#/config', 'ajustes', 'Configuração', caminho === '/config')}
          <span className="lt-divisor">Ecossistema</span>
          <div className="lt-sec" onMouseOver={e => ajustarVoo(e.currentTarget)} onFocus={e => ajustarVoo(e.currentTarget)}>
            <div className="lt-linha">
              <a className="lt-item" href={PORTAL_URL} target="_blank" rel="noopener noreferrer">
                <Ic n="soma" /><span className="lt-rot">SOMA</span>
              </a>
            </div>
            <div className="lt-sub lt-dica"><div className="lt-voo"><span className="lt-voo-tit">SOMA, o portal do membro</span></div></div>
          </div>
        </nav>
        <div className="lt-pe">
          <div className="lt-sec" onMouseOver={e => ajustarVoo(e.currentTarget)} onFocus={e => ajustarVoo(e.currentTarget)}>
            <div className="lt-linha">
              <button className="lt-item sino-bt" onClick={() => setSino(v => !v)} aria-expanded={sino} aria-haspopup="dialog"
                aria-label={naoLidas ? `Notificações, ${naoLidas} novas` : 'Notificações'}>
                <Ic n="sino" /><span className="lt-rot">Notificações</span>
                {naoLidas > 0 && <span className="bolha">{naoLidas > 99 ? '99+' : naoLidas}</span>}
              </button>
            </div>
            <div className="lt-sub lt-dica"><div className="lt-voo"><span className="lt-voo-tit">Notificações</span></div></div>
          </div>
          <div className="lt-sec lt-conta">
            <div className="lt-linha">
              <div className="lt-item lt-eu">
                <Avatar registro={s.perfil.registro} tamanho={28} decorativo />
                <span className="lt-rot"><b>{nome}</b><small>{papel}</small></span>
              </div>
              <button className="lt-seta lt-tema" onClick={alternarTema} aria-label={`Usar o tema ${tema === 'claro' ? 'escuro' : 'claro'}`}
                title={`Tema ${tema === 'claro' ? 'escuro' : 'claro'}`}>
                <Ic n={tema === 'claro' ? 'lua' : 'sol'} />
              </button>
              <button className="lt-seta" onClick={() => void sair()} aria-label="Sair da conta" title="Sair da conta"><Ic n="sair" /></button>
            </div>
            <div className="lt-sub">
              <div className="lt-voo">
                <span className="lt-voo-tit">{nome}</span>
                <button className="lt-filho" onClick={alternarTema}><span className="nm">Tema {tema === 'claro' ? 'escuro' : 'claro'}</span></button>
                <button className="lt-filho" onClick={() => void sair()}><span className="nm">Sair da conta</span></button>
              </div>
            </div>
          </div>
          <div className="lt-versao"><span>Projects {VERSAO}</span></div>
        </div>
      </header>

      <div className="lt-topo-m">
        <button className="tm-bt" onClick={() => setGaveta(g => !g)} aria-controls="lateral" aria-expanded={gaveta}
          aria-label={gaveta ? 'Fechar o menu' : 'Abrir o menu'}><Ic n="menu" className="" /></button>
        <a className="tm-marca" href="#/" aria-label="Início do Projects">
          <span className="nd-signature"><span className="nd-brand-name">NeuroDynamics </span>Projects</span>
        </a>
        <button className="tm-bt" onClick={() => setSino(v => !v)} aria-expanded={sino} aria-haspopup="dialog"
          aria-label={naoLidas ? `Notificações, ${naoLidas} novas` : 'Notificações'}>
          <Ic n="sino" className="" />{naoLidas > 0 && <span className="bolha">{naoLidas}</span>}
        </button>
      </div>
      <div className="lt-veu" onClick={() => setGaveta(false)} aria-hidden="true" />

      <main className="lt-conteudo" id="conteudo">{children}</main>
      <footer className="nd-network" aria-label="NeuroDynamics">
        <a href="https://neurodynamics.dev">NeuroDynamics</a>
        <a href="https://selecao.neurodynamics.dev">Processo seletivo</a>
        <a href="https://brand.neurodynamics.dev">Manual da marca</a>
        <a href="https://membro.neurodynamics.dev">Portal do Membro</a>
        <a href="mailto:hello@neurodynamics.dev">hello@neurodynamics.dev</a>
      </footer>
      {sino && <PainelNotificacoes onFechar={() => setSino(false)} />}
    </>
  );
}

function PainelNotificacoes({ onFechar }: { onFechar: () => void }) {
  const s = useSessao();
  const qc = useQueryClient();
  const notif = useNotificacoes(s.perfil.registro);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fora = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!ref.current?.contains(t) && !t.closest('.sino-bt,.tm-bt')) onFechar();
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar(); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    ref.current?.focus();
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [onFechar]);

  const marcar = useCallback(async (ids: number[]) => {
    if (!ids.length) return;
    await sb.rpc('notificacoes_marcar_lidas', { p_ids: ids });
    qc.invalidateQueries({ queryKey: chaves.notificacoes(s.perfil.registro) });
  }, [qc, s.perfil.registro]);

  const abrir = (id: number, href: string | null) => {
    void marcar([id]);
    onFechar();
    if (!href) return;
    const d = destino(href, PROJECTS_URL);
    if ('interno' in d) ir(d.interno);
    // um caminho do portal (#/...) que não é do Projects abre no SOMA
    else window.open(d.externo.startsWith('#') ? `${PORTAL_URL}/${d.externo}` : d.externo, '_blank', 'noopener');
  };

  const lista = notif.data ?? [];
  const naoLidas = lista.filter(n => !n.lida).map(n => n.id);
  return createPortal(
    <div className="notif-pop" ref={ref} role="dialog" aria-label="Notificações" tabIndex={-1}>
      <div className="notif-topo">
        <b>Notificações</b>
        {naoLidas.length > 0 && <button className="btn ghost mini" onClick={() => void marcar(naoLidas)}>Marcar todas como lidas</button>}
      </div>
      {notif.isLoading && <p className="notif-vazio">Carregando</p>}
      {!notif.isLoading && !lista.length && <p className="notif-vazio">Nada por aqui. Menções, prazos e decisões dos seus planos aparecem neste painel.</p>}
      <ul className="notif-lista">
        {lista.map(n => (
          <li key={n.id}>
            <button className={`notif-item${n.lida ? '' : ' nova'}`} onClick={() => abrir(n.id, n.href)}>
              <span className="notif-tit">{n.titulo}</span>
              {n.corpo && <span className="notif-corpo">{n.corpo}</span>}
              <span className="notif-quando">{relativo(n.criado_em)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="notif-pe">As notificações são as mesmas do SOMA.</p>
    </div>,
    document.body,
  );
}
