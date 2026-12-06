import { Link, useRouterState } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Bell, ChevronRight, FolderOpen, GitPullRequestArrow, House, Images, LayoutGrid, Moon, PanelLeftClose, PanelLeftOpen, Repeat2, Search, Settings2, ShieldCheck, Sun, Users } from 'lucide-react';
import { useAvisos, useSessao } from '../api/consultas';
import { Avatar, cx } from '../ui/base';

/* O menu lateral dos apps (neuro.css, .nd-lateral): cada espaço com
   ícone e os subitens numa linha-guia. Recolhido, vira trilho de
   ícones com voo ao lado. Abaixo de 900px, gaveta. */

interface Filho {
  rotulo: string;
  to: string;
  search?: Record<string, string>;
  pf?: string;
  /** quando o caminho do filho não basta para dizer se ele está aberto */
  ativo?: (caminho: string) => boolean;
}

interface Secao {
  chave: string;
  rotulo: string;
  icone: ReactNode;
  to: string;
  filhos?: Filho[];
  divisor?: string;
  /** caminhos que pertencem à seção */
  prefixo: string;
}

const ic = { className: 'ic', strokeWidth: 1.7, 'aria-hidden': true } as const;

const SECOES: Secao[] = [
  { chave: 'inicio', rotulo: 'Início', icone: <House {...ic} />, to: '/', prefixo: '/' },
  {
    chave: 'acervo',
    rotulo: 'Acervo',
    icone: <FolderOpen {...ic} />,
    to: '/acervo',
    prefixo: '/acervo',
    filhos: [
      { rotulo: 'Documentos controlados', to: '/acervo', search: { natureza: 'controlado' } },
      { rotulo: 'Registros', to: '/acervo', search: { natureza: 'registro' } },
      { rotulo: 'Não controlados', to: '/acervo', search: { natureza: 'nao-controlado' } },
      { rotulo: 'Mídia catalogada', to: '/acervo', search: { natureza: 'midia' } },
      { rotulo: 'Externos', to: '/acervo', search: { natureza: 'externo' } },
    ],
  },
  {
    chave: 'mudancas',
    rotulo: 'Mudanças',
    icone: <GitPullRequestArrow {...ic} />,
    to: '/mudancas/ordens',
    prefixo: '/mudancas',
    filhos: [
      { rotulo: 'Change Requests', to: '/mudancas/pedidos', pf: 'CR' },
      { rotulo: 'Change Orders', to: '/mudancas/ordens', pf: 'CO' },
      { rotulo: 'Deviations', to: '/mudancas/desvios', pf: 'DEV' },
    ],
  },
  {
    chave: 'qualidade',
    rotulo: 'Qualidade',
    icone: <ShieldCheck {...ic} />,
    to: '/qualidade',
    prefixo: '/qualidade',
    filhos: [
      { rotulo: 'Painel', to: '/qualidade', search: { aba: 'painel' } },
      { rotulo: 'Nonconformances', to: '/qualidade', search: { aba: 'rnc' }, pf: 'NCR' },
      { rotulo: 'Corrective actions', to: '/qualidade', search: { aba: 'capa' }, pf: 'CAPA' },
      { rotulo: 'Cópias controladas', to: '/qualidade', search: { aba: 'copias' } },
      { rotulo: 'Revisões periódicas', to: '/qualidade', search: { aba: 'revisoes' } },
    ],
  },
  {
    chave: 'midia',
    rotulo: 'Mídia',
    icone: <Images {...ic} />,
    to: '/midia',
    prefixo: '/midia',
    filhos: [
      { rotulo: 'Pastas de mídia', to: '/midia', pf: 'PAS', ativo: c => c === '/midia' || /^\/midia\/PAS-/.test(c) },
      { rotulo: 'Nova pasta', to: '/midia/nova' },
      { rotulo: 'Autorizações de imagem', to: '/midia/autorizacoes' },
    ],
  },
  {
    chave: 'projetos',
    rotulo: 'Projetos',
    icone: <LayoutGrid {...ic} />,
    to: '/projetos/nebula',
    prefixo: '/projetos',
    filhos: [
      { rotulo: 'Nebula', to: '/projetos/nebula' },
      { rotulo: 'Calima', to: '/projetos/calima' },
      { rotulo: 'Órion', to: '/projetos/orion' },
      { rotulo: 'Opalina', to: '/projetos/opalina' },
    ],
  },
  { chave: 'series', rotulo: 'Séries e espaços', icone: <Settings2 {...ic} />, to: '/gestao/series', prefixo: '/gestao/series', divisor: 'Gestão' },
  { chave: 'pessoas', rotulo: 'Pessoas e funções', icone: <Users {...ic} />, to: '/gestao/pessoas', prefixo: '/gestao/pessoas' },
];

function secaoAtual(caminho: string): string {
  if (caminho === '/') return 'inicio';
  return SECOES.find(s => s.prefixo !== '/' && caminho.startsWith(s.prefixo))?.chave ?? '';
}

function filhoAtual(f: Filho, caminho: string, busca: Record<string, unknown>): boolean {
  if (f.ativo) return f.ativo(caminho);
  if (f.search) {
    if (caminho !== f.to) return false;
    return Object.entries(f.search).every(([k, v]) => {
      const atual = busca[k];
      if (k === 'aba' && atual === undefined) return v === 'painel';
      return atual === v;
    });
  }
  return caminho === f.to || caminho.startsWith(f.to + '/');
}

export function MenuLateral({ recolhido, aoRecolher, aoAbrirBusca, aoTrocarPessoa, aoFecharGaveta, tema, aoTrocarTema }: { recolhido: boolean; aoRecolher: () => void; aoAbrirBusca: () => void; aoTrocarPessoa: () => void; aoFecharGaveta: () => void; tema: 'escuro' | 'claro'; aoTrocarTema: () => void }) {
  const { location } = useRouterState({ select: s => ({ location: s.location }) });
  const caminho = location.pathname;
  const busca = location.search as Record<string, unknown>;
  const atual = secaoAtual(caminho);
  const [abertas, setAbertas] = useState<Set<string>>(new Set([atual]));
  const { data: sessao } = useSessao();
  const { data: avisos } = useAvisos();
  const pendentes = (avisos ?? []).filter(a => a.ciencia.some(c => c.pessoa === sessao?.pessoa.id && !c.em)).length;

  useEffect(() => {
    setAbertas(a => (a.has(atual) ? a : new Set([...a, atual])));
  }, [atual]);

  // fecha a gaveta do celular quando a rota muda
  useEffect(() => {
    aoFecharGaveta();
  }, [caminho, aoFecharGaveta]);

  const navRef = useRef<HTMLElement>(null);
  // no trilho, o voo fica preso ao ícone e à janela
  const posicionarVoo = (e: React.MouseEvent<HTMLDivElement> | React.FocusEvent<HTMLDivElement>) => {
    if (!recolhido) return;
    const sec = e.currentTarget;
    const linha = sec.querySelector('.lt-linha');
    const sub = sec.querySelector<HTMLElement>('.lt-sub');
    if (!linha || !sub) return;
    const r = linha.getBoundingClientRect();
    const altura = sub.offsetHeight || 200;
    sub.style.top = `${Math.max(8, Math.min(r.top - 6, window.innerHeight - altura - 8))}px`;
  };

  return (
    <aside className="nd-lateral" aria-label="Menu do Docs" id="menu-lateral">
      <div className="lt-topo">
        <Link to="/" className="lt-marca" aria-label="Início do Docs">
          <span className="lt-nome">
            <img className="lt-imagotipo" src="/ds/marca/imagotipo-branco.webp" alt="NeuroDynamics" width={128} height={15} />
            <span className="hd-tag">Docs</span>
          </span>
        </Link>
        <button type="button" className="lt-recolher" onClick={aoRecolher} aria-controls="menu-lateral" aria-expanded={!recolhido} aria-label={recolhido ? 'Abrir o menu' : 'Recolher o menu'} title={recolhido ? 'Abrir o menu' : 'Recolher o menu'}>
          <img className="lt-simbolo" src="/marca/icone-quadrado-branco.svg" alt="" />
          <PanelLeftClose className="ic recolhe" strokeWidth={1.7} aria-hidden />
          <PanelLeftOpen className="ic expande" strokeWidth={1.7} aria-hidden />
        </button>
      </div>

      <button type="button" className="lt-busca" onClick={aoAbrirBusca} aria-label="Buscar no acervo" title="Buscar (/)">
        <Search strokeWidth={1.8} aria-hidden />
        <span>Buscar</span>
        <kbd>/</kbd>
      </button>

      <nav className="lt-nav" aria-label="Menu principal" ref={navRef}>
        {SECOES.map(s => {
          const temFilhos = !!s.filhos?.length;
          const ativa = s.chave === atual;
          const aberta = abertas.has(s.chave);
          return (
            <div key={s.chave}>
              {s.divisor && <div className="lt-divisor">{s.divisor}</div>}
              <div className={cx('lt-sec', ativa && 'ativa', aberta && temFilhos && 'aberta')} onMouseEnter={posicionarVoo} onFocus={posicionarVoo}>
                <div className="lt-linha">
                  <Link to={s.to} className={cx('lt-item', temFilhos && 'tem-filhos')} aria-current={ativa && !temFilhos ? 'page' : undefined}>
                    {s.icone}
                    <span className="lt-rot">{s.rotulo}</span>
                  </Link>
                  {temFilhos && (
                    <button
                      type="button"
                      className="lt-seta"
                      aria-expanded={aberta}
                      aria-controls={`lt-sub-${s.chave}`}
                      aria-label={`Opções de ${s.rotulo}`}
                      onClick={() =>
                        setAbertas(a => {
                          const n = new Set(a);
                          if (n.has(s.chave)) n.delete(s.chave);
                          else n.add(s.chave);
                          return n;
                        })
                      }
                    >
                      <ChevronRight className="ic" strokeWidth={1.8} aria-hidden />
                    </button>
                  )}
                </div>
                <div className={cx('lt-sub', !temFilhos && 'lt-dica')} id={`lt-sub-${s.chave}`}>
                  <div className="lt-voo">
                    <Link to={s.to} className="lt-voo-tit" tabIndex={-1}>
                      {s.rotulo}
                    </Link>
                    {s.filhos?.map(f => (
                      <Link key={f.rotulo} to={f.to} search={f.search as never} className="lt-filho" aria-current={filhoAtual(f, caminho, busca) ? 'page' : undefined}>
                        <span className="nm">{f.rotulo}</span>
                        {f.pf && <span className="pf">{f.pf}</span>}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </nav>

      <div className="lt-pe">
        <div className={cx('lt-sec', caminho.startsWith('/avisos') && 'ativa')} onMouseEnter={posicionarVoo}>
          <div className="lt-linha">
            <Link to="/avisos" className="lt-item" aria-label={pendentes ? `Avisos, ${pendentes} com ciência pendente` : 'Avisos'}>
              <Bell className="ic" strokeWidth={1.7} aria-hidden />
              <span className="lt-rot">Avisos</span>
              {pendentes > 0 && <span className="bolha">{pendentes}</span>}
            </Link>
          </div>
          <div className="lt-sub lt-dica">
            <div className="lt-voo">
              <span className="lt-voo-tit">Avisos</span>
            </div>
          </div>
        </div>
        <div className="lt-sec lt-conta" onMouseEnter={posicionarVoo}>
          <div className="lt-linha">
            <div className="lt-item lt-eu">
              <Avatar nome={sessao?.pessoa.nome ?? ''} tamanho={30} />
              <span className="lt-rot">
                <b>{sessao?.pessoa.nome ?? ' '}</b>
                <small>{sessao?.pessoa.papel}</small>
              </span>
            </div>
            <button type="button" className="lt-seta lt-tema" onClick={aoTrocarTema} aria-label={tema === 'claro' ? 'Usar o tema escuro' : 'Usar o tema claro'} title={tema === 'claro' ? 'Tema escuro' : 'Tema claro'}>
              {tema === 'claro' ? <Moon className="ic" strokeWidth={1.7} aria-hidden /> : <Sun className="ic" strokeWidth={1.7} aria-hidden />}
            </button>
            {sessao?.podeTrocar && (
              <button type="button" className="lt-seta lt-trocar" onClick={aoTrocarPessoa} aria-label="Trocar pessoa da sessão" title="Trocar pessoa">
                <Repeat2 className="ic" strokeWidth={1.7} aria-hidden />
              </button>
            )}
          </div>
          <div className="lt-sub">
            <div className="lt-voo">
              <span className="lt-voo-tit">{sessao?.pessoa.nome}</span>
              <button type="button" className="lt-filho" onClick={aoTrocarTema}>
                <span className="nm">{tema === 'claro' ? 'Tema escuro' : 'Tema claro'}</span>
              </button>
              {sessao?.podeTrocar && (
                <button type="button" className="lt-filho" onClick={aoTrocarPessoa}>
                  <span className="nm">Trocar pessoa</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
