/* Os blocos da biblioteca NRO UI em React. Cada um só escreve a marcação
   e as classes de public/ui (a folha é a dela); nenhum traz estilo. Se um
   bloco muda na biblioteca, é aqui, e só aqui, que ele muda no app.
   As classes da biblioteca também valem soltas no JSX das telas. */

import {
  type ComponentProps, type CSSProperties, type KeyboardEvent as KE, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState,
} from 'react';
import { createPortal } from 'react-dom';
import { iniciais } from '../lib/formato';
import { useSessao } from '../lib/sessao';
import { Ic, MarcaEstado, type NomeEstado, type NomeIcone } from './icones';
import { junta } from './junta';

/** o que um estado quer dizer, na cor de função da biblioteca */
export type Tom = 'ok' | 'atencao' | 'erro' | 'info' | 'neutro';
const daCor = (t?: Tom) => (t && t !== 'neutro' ? t : null);

/* ---------------- botões ---------------- */

/** solid: a ação da tela, uma só. confirma: o ato que conclui (Synapse) */
export function Botao({ tipo, mini, grande, cheio, ocupado, className, ...p }: ComponentProps<'button'> & {
  tipo?: 'solid' | 'ghost' | 'confirma' | 'perigo'; mini?: boolean; grande?: boolean; cheio?: boolean; ocupado?: boolean;
}) {
  return <button {...p} className={junta('btn', tipo, mini && 'mini', grande && 'grande', cheio && 'cheio', className)} aria-busy={ocupado || undefined} />;
}

/** o botão redondo de um ícone só; o nome aparece na dica */
export function BotaoIcone({ n, rotulo, p, className, children, ...props }: Omit<ComponentProps<'button'>, 'aria-label'> & {
  n: NomeIcone; rotulo: string; p?: boolean;
}) {
  return (
    <button type="button" data-dica={rotulo} {...props} aria-label={rotulo} className={junta('n-bic', p && 'p', className)}>
      <Ic n={n} />{children}
    </button>
  );
}

/* ---------------- a tela ---------------- */

export function Cabecalho({ voltar, titulo, aposTitulo, codigo, meta, acoes, lead }: {
  voltar?: { href: string; rotulo: string };
  titulo: ReactNode;
  /** um controle junto do título (editar o nome), fora do h1 para não entrar no nome dele */
  aposTitulo?: ReactNode;
  codigo?: string | null;
  meta?: ReactNode;
  acoes?: ReactNode;
  lead?: ReactNode;
}) {
  return (
    <header className="n-cab">
      {voltar && <a className="n-voltar" href={voltar.href}><Ic n="voltar" tam="p" />{voltar.rotulo}</a>}
      <div className="n-cab-linha">
        {aposTitulo ? <div className="pj-titulo"><h1>{titulo}</h1>{aposTitulo}</div> : <h1>{titulo}</h1>}
        {acoes && <div className="n-cab-acoes">{acoes}</div>}
      </div>
      {lead && <p className="n-guia">{lead}</p>}
      {(codigo || meta) && <div className="n-cab-meta">{codigo && <span className="n-cod">{codigo}</span>}{meta}</div>}
    </header>
  );
}

/** Um assunto numa superfície: o nome à esquerda, o que se faz com ele à direita. */
export function Secao({ titulo, acoes, className, children, id, ...p }: Omit<ComponentProps<'section'>, 'title'> & { titulo?: ReactNode; acoes?: ReactNode }) {
  const gerado = useId(), h = id ?? gerado;
  return (
    <section {...p} className={junta('n-secao', className)} aria-labelledby={titulo && !p['aria-label'] ? h : undefined}>
      {(titulo || acoes) && <div className="n-secao-topo">{titulo && <h2 id={h}>{titulo}</h2>}{acoes}</div>}
      {children}
    </section>
  );
}

/** Seções trocadas na própria tela (role tab). As que têm endereço são links em .n-secoes. */
export function Abas<K extends string>({ rotulo, itens, atual, onMudar, className }: {
  rotulo: string; itens: { k: K; rotulo: string; n?: number }[]; atual: K; onMudar: (k: K) => void; className?: string;
}) {
  return (
    <div className={junta('n-secoes', className)} role="tablist" aria-label={rotulo}>
      {itens.map(i => (
        <button key={i.k} type="button" role="tab" aria-selected={i.k === atual} onClick={() => onMudar(i.k)}>
          {i.rotulo}{!!i.n && <span className="n">{i.n}</span>}
        </button>
      ))}
    </div>
  );
}

/** Dois a cinco modos da mesma lista. */
export function Recorte<K extends string>({ rotulo, itens, atual, onMudar, className }: {
  rotulo: string; itens: { k: K; rotulo: ReactNode; desligado?: boolean }[]; atual: K; onMudar: (k: K) => void; className?: string;
}) {
  return (
    <div className={junta('n-recorte', className)} role="group" aria-label={rotulo}>
      {itens.map(i => <button key={i.k} type="button" aria-pressed={i.k === atual} disabled={i.desligado} onClick={() => onMudar(i.k)}>{i.rotulo}</button>)}
    </div>
  );
}

/** Uma escolha que liga e desliga, sozinha ou entre várias. */
export function Marcavel({ ligada, onMudar, children, className, ...p }: Omit<ComponentProps<'button'>, 'onClick'> & { ligada: boolean; onMudar: (v: boolean) => void }) {
  return <button type="button" {...p} className={junta('n-escolha', className)} aria-pressed={ligada} onClick={() => onMudar(!ligada)}>{children}</button>;
}

/** O campo de busca da barra: a lupa dentro, o nome só para o leitor de tela. */
export function Busca({ rotulo, valor, onMudar, ...p }: Omit<ComponentProps<'input'>, 'onChange' | 'value'> & { rotulo: string; valor: string; onMudar: (v: string) => void }) {
  return (
    <div className="n-busca">
      <Ic n="busca" />
      <input type="search" aria-label={rotulo} placeholder={rotulo} {...p} value={valor} onChange={e => onMudar(e.target.value)} />
    </div>
  );
}

/* ---------------- estados da tela ---------------- */

export function Carregando({ texto = 'Carregando' }: { texto?: string }) {
  return <div className="carregando" role="status"><span className="spin" aria-hidden="true" />{texto}</div>;
}

const LARGURAS = [52, 38, 61, 45];
export function Esqueleto({ linhas = 6 }: { linhas?: number }) {
  return (
    <div className="n-superficie pj-esq" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: linhas }, (_, i) => <span key={i} className="n-esq" style={{ width: `${LARGURAS[i % 4]}%` }} />)}
    </div>
  );
}

/** Nada aqui ainda: uma frase e o próximo passo. solto: direto na mesa, ganha a própria superfície. */
export function Vazio({ titulo, texto, children, solto }: { titulo: string; texto?: ReactNode; children?: ReactNode; solto?: boolean }) {
  const v = (
    <div className="n-vazio">
      <b>{titulo}</b>
      {texto && <p>{texto}</p>}
      {children && <div className="n-acoes">{children}</div>}
    </div>
  );
  return solto ? <div className="n-superficie">{v}</div> : v;
}

/** O aviso dentro da página. */
export function Nota({ tom = 'info', titulo, children, acao, className }: { tom?: Tom; titulo?: ReactNode; children?: ReactNode; acao?: ReactNode; className?: string }) {
  return (
    <div className={junta('n-nota', tom === 'neutro' ? 'neutra' : tom === 'info' ? null : tom, className)} role={tom === 'erro' ? 'alert' : 'status'}>
      {titulo && <b>{titulo}</b>}
      {children && <p>{children}</p>}
      {acao && <div className="n-acoes">{acao}</div>}
    </div>
  );
}

export function Erro({ erro, tentar }: { erro: unknown; tentar?: () => void }) {
  const msg = erro instanceof Error ? erro.message : String(erro ?? 'Algo falhou.');
  return <Nota tom="erro" titulo="Não foi possível carregar" acao={tentar && <Botao tipo="ghost" mini onClick={tentar}>Tentar de novo</Botao>}>{msg}</Nota>;
}

/* ---------------- estado, número, pessoa ---------------- */

const MARCA: Record<Tom, NomeEstado> = { ok: 'aprovado', atencao: 'espera', erro: 'vencido', info: 'andamento2', neutro: 'rascunho' };

/** Um estado: a marca, a cor e a palavra, sempre as três. */
export function Estado({ tom = 'neutro', marca, fraco, children, ...p }: ComponentProps<'span'> & { tom?: Tom; marca?: NomeEstado; fraco?: boolean }) {
  return <span {...p} className={junta('n-estado', daCor(tom), fraco && 'fraco', p.className)}><MarcaEstado n={marca ?? MARCA[tom]} />{children}</span>;
}

/** O andamento de 0 a 100. */
export function Progresso({ valor, tom, rotulo }: { valor: number; tom?: Tom; rotulo?: string }) {
  const v = Math.max(0, Math.min(100, valor));
  return (
    <div className={junta('n-prog', daCor(tom) && `t-${tom}`)} role="progressbar" aria-label={rotulo} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ '--p': `${v}%` } as CSSProperties} />
    </div>
  );
}

/** Um número: o rótulo, o valor com a unidade e, no pé, o que ele quer dizer. */
export function Metrica({ rotulo, valor, un, children, pe, dica, className }: {
  rotulo: ReactNode; valor: ReactNode; un?: ReactNode; children?: ReactNode; pe?: ReactNode; dica?: string; className?: string;
}) {
  return (
    <div className={junta('n-metrica', className)}>
      <span className="rot">{rotulo}</span>
      <b className="val" title={dica}>{valor}{un && <i> {un}</i>}</b>
      {children}
      {pe && <div className="n-pe">{pe}</div>}
    </div>
  );
}

/** O rosto (ou as iniciais) de alguém. Ao lado do nome escrito, é
    decorativo: o leitor de tela não lê o nome duas vezes. */
export function Retrato({ registro, tam, dica = true, decorativo }: {
  registro: number | null | undefined; tam?: 'p' | 'g' | 'gg'; dica?: boolean; decorativo?: boolean;
}) {
  const s = useSessao();
  const m = registro ? s.porRegistro.get(registro) : undefined;
  const [falhou, setFalhou] = useState(false);
  const nome = m?.nome ?? (registro ? `Registro ${registro}` : 'Sem responsável');
  const rotulo = decorativo ? { 'aria-hidden': true } : { 'aria-label': nome, role: 'img', 'data-dica': dica ? nome : undefined };
  return (
    <span className={junta('n-retrato', tam, !registro && 'pj-ninguem')} {...rotulo}>
      {m?.foto_url && !falhou ? <img src={m.foto_url} alt="" loading="lazy" onError={() => setFalhou(true)} /> : registro ? iniciais(m?.nome) : '?'}
    </span>
  );
}

export function Retratos({ registros, max = 4 }: { registros: number[]; max?: number }) {
  return (
    <span className="n-pessoas">
      {registros.slice(0, max).map(r => <Retrato key={r} registro={r} tam="p" />)}
      {registros.length > max && <span className="mais">+{registros.length - max}</span>}
    </span>
  );
}

/** O rosto e o nome, na mesma linha. */
export function Pessoa({ registro, nome, sub, href }: { registro: number | null | undefined; nome: ReactNode; sub?: ReactNode; href?: string }) {
  const dentro = <><Retrato registro={registro} tam="p" decorativo /><span><b>{nome}</b>{sub && <small>{sub}</small>}</span></>;
  return href ? <a className="n-pessoa" href={href}>{dentro}</a> : <span className="n-pessoa">{dentro}</span>;
}

/* ---------------- campos ---------------- */

/** O rótulo à vista, a ajuda embaixo e o erro que diz o que fazer. */
export function Campo({ rotulo, htmlFor, opcional, ajuda, erro, children, className }: {
  rotulo: string; htmlFor?: string; opcional?: boolean; ajuda?: ReactNode; erro?: string | null; children: ReactNode; className?: string;
}) {
  return (
    <div className={junta('fld', erro && 'erro', className)}>
      <label htmlFor={htmlFor}>{rotulo}{opcional && <> <span className="n-opcional">opcional</span></>}</label>
      {children}
      {erro ? <p className="n-erro">{erro}</p> : ajuda ? <p className="n-ajuda">{ajuda}</p> : null}
    </div>
  );
}

export interface Opcao<T> { valor: T; rotulo: string; sub?: string; desativada?: boolean }

/** A escolha de uma opção numa lista: o botão tem a forma do campo e a lista,
    a do menu. Aberta de dentro de uma janela, nasce nela para ficar por cima. */
export function Escolha<T extends string | number | null>({ valor, opcoes, onMudar, rotulo, id, desativado, vazio = 'Escolha', className }: {
  valor: T;
  opcoes: Opcao<T>[];
  onMudar: (v: T) => void;
  /** nome acessível quando não há <label for> */
  rotulo?: string;
  id?: string;
  desativado?: boolean;
  vazio?: string;
  className?: string;
}) {
  const [aberta, setAberta] = useState(false);
  const [hi, setHi] = useState(0);
  const bt = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const idLista = useId();
  const busca = useRef({ texto: '', t: 0 });
  const atual = opcoes.find(o => o.valor === valor);

  const posicionar = useCallback(() => {
    const r = bt.current?.getBoundingClientRect(), l = lista.current;
    if (!r || !l) return;
    l.style.minWidth = `${Math.max(r.width, 180)}px`;
    l.style.maxHeight = '';
    const abaixo = innerHeight - r.bottom - 14, acima = r.top - 14, quer = Math.min(l.scrollHeight + 2, 340);
    const desce = abaixo >= quer || abaixo >= acima, alto = Math.min(quer, desce ? abaixo : acima);
    l.style.maxHeight = `${alto}px`;
    l.style.top = `${desce ? r.bottom + 4 : r.top - 4 - alto}px`;
    l.style.left = `${Math.max(8, Math.min(r.left, innerWidth - l.offsetWidth - 8))}px`;
  }, []);

  useLayoutEffect(() => {
    if (!aberta) return;
    lista.current?.showPopover?.();
    posicionar();
  }, [aberta, posicionar]);
  useEffect(() => {
    if (!aberta) return;
    const fora = (e: MouseEvent) => {
      if (!lista.current?.contains(e.target as Node) && !bt.current?.contains(e.target as Node)) setAberta(false);
    };
    document.addEventListener('mousedown', fora);
    window.addEventListener('resize', posicionar);
    window.addEventListener('scroll', posicionar, true);
    return () => { document.removeEventListener('mousedown', fora); window.removeEventListener('resize', posicionar); window.removeEventListener('scroll', posicionar, true); };
  }, [aberta, posicionar]);
  useEffect(() => {
    if (aberta) lista.current?.querySelectorAll<HTMLElement>('[role=option]')[hi]?.scrollIntoView({ block: 'nearest' });
  }, [aberta, hi]);

  const abrir = () => { setHi(Math.max(0, opcoes.findIndex(o => o.valor === valor))); setAberta(true); };
  const escolher = (o: Opcao<T>) => { if (o.desativada) return; onMudar(o.valor); setAberta(false); bt.current?.focus(); };
  const mover = (d: number) => {
    let i = hi;
    for (let k = 0; k < opcoes.length; k++) { i = (i + d + opcoes.length) % opcoes.length; if (!opcoes[i].desativada) break; }
    setHi(i);
  };
  const tecla = (e: KE) => {
    if (desativado) return;
    if (!aberta) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); abrir(); }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); mover(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); mover(-1); }
    else if (e.key === 'Home') { e.preventDefault(); setHi(0); }
    else if (e.key === 'End') { e.preventDefault(); setHi(opcoes.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (opcoes[hi]) escolher(opcoes[hi]); }
    // com a lista aberta, o Esc fecha só a lista, não a janela em volta
    else if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); } setAberta(false); }
    else if (e.key.length === 1) {
      const b = busca.current;
      b.texto = (Date.now() - b.t < 700 ? b.texto : '') + e.key.toLowerCase();
      b.t = Date.now();
      const i = opcoes.findIndex(o => o.rotulo.toLowerCase().startsWith(b.texto));
      if (i >= 0) setHi(i);
    }
  };

  return (
    <>
      <button ref={bt} id={id} type="button" className={junta('n-campo pj-escolha', className)} disabled={desativado}
        aria-haspopup="listbox" aria-expanded={aberta} aria-controls={aberta ? idLista : undefined} aria-label={rotulo}
        aria-activedescendant={aberta ? `${idLista}-${hi}` : undefined}
        onClick={() => (aberta ? setAberta(false) : abrir())} onKeyDown={tecla}>
        <span className={atual ? undefined : 'dim'}>{atual ? atual.rotulo : vazio}</span><Ic n="baixo" tam="p" />
      </button>
      {aberta && createPortal(
        <div ref={lista} id={idLista} className="n-menu" role="listbox" aria-label={rotulo} popover="manual">
          {opcoes.map((o, i) => (
            <button key={String(o.valor) + i} id={`${idLista}-${i}`} type="button" role="option" tabIndex={-1}
              aria-selected={o.valor === valor} disabled={o.desativada} data-hi={i === hi || undefined}
              onMouseEnter={() => setHi(i)} onMouseDown={e => e.preventDefault()} onClick={() => escolher(o)}>
              <span>{o.rotulo}{o.sub && <small>{o.sub}</small>}</span>
              {o.valor === valor && <span className="atalho"><Ic n="check" tam="p" /></span>}
            </button>
          ))}
        </div>,
        bt.current?.closest('dialog') ?? document.body,
      )}
    </>
  );
}

/* ---------------- camadas ---------------- */

/** <dialog> nativo: o foco preso, o Esc e o fundo inerte vêm do navegador. */
export function Camada({ classe, onFechar, rotulo, idTitulo, children }: { classe?: string; onFechar: () => void; rotulo?: string; idTitulo: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  const baixou = useRef(false);
  useEffect(() => {
    const d = ref.current!, antes = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    // o foco começa no primeiro campo, não no botão de fechar
    (d.querySelector<HTMLElement>('[autofocus],input:not([type=hidden]):not(:disabled),textarea:not(:disabled),.pj-escolha:not(:disabled)')
      ?? d.querySelector<HTMLElement>('.n-janela-corpo button:not(:disabled),.n-janela-corpo a[href],.n-acoes button:not(:disabled)'))?.focus();
    return () => { if (d.open) d.close(); antes?.focus?.(); };
  }, []);
  return createPortal(
    <dialog ref={ref} className={classe} aria-label={rotulo} aria-labelledby={rotulo ? undefined : idTitulo}
      onCancel={e => { e.preventDefault(); if (e.target === ref.current) fechar.current(); }}
      onClose={() => { if (!ref.current?.open) fechar.current(); }}
      onPointerDown={e => { baixou.current = e.target === ref.current; }}
      onClick={e => {
        if (e.target !== ref.current || !baixou.current) return;
        const r = ref.current!.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) fechar.current();
      }}>
      {children}
    </dialog>,
    document.body,
  );
}

/** A janela sobre a tela: o título com o fechar, o corpo e as ações embaixo. */
export function Janela({ aberto, onFechar, titulo, tamanho, children, rodape, rotulo }: {
  aberto: boolean; onFechar: () => void; titulo: ReactNode; tamanho?: 'pequena' | 'larga' | 'imensa'; children?: ReactNode; rodape?: ReactNode; rotulo?: string;
}) {
  const id = useId();
  if (!aberto) return null;
  return (
    <Camada classe={junta('n-janela', tamanho)} onFechar={onFechar} rotulo={rotulo} idTitulo={id}>
      <div className="n-janela-topo">
        <h2 id={id}>{titulo}</h2>
        <BotaoIcone n="fechar" rotulo="Fechar" p onClick={onFechar} data-dica={undefined} />
      </div>
      <div className="n-janela-corpo">{children}</div>
      {rodape && <div className="n-acoes">{rodape}</div>}
    </Camada>
  );
}

/** A folha que entra pela direita: o objeto inteiro sem sair da tela. */
export function Folha({ aberto, onFechar, titulo, larga, children, rodape }: {
  aberto: boolean; onFechar: () => void; titulo: ReactNode; larga?: boolean; children?: ReactNode; rodape?: ReactNode;
}) {
  const id = useId();
  if (!aberto) return null;
  return (
    <Camada classe={junta('n-folha', larga && 'larga')} onFechar={onFechar} idTitulo={id}>
      <div className="n-folha-topo">
        <h2 id={id}>{titulo}</h2>
        <BotaoIcone n="fechar" rotulo="Fechar" onClick={onFechar} data-dica={undefined} />
      </div>
      <div className="n-folha-corpo n-janela-corpo">{children}</div>
      {rodape && <div className="n-folha-pe">{rodape}</div>}
    </Camada>
  );
}

/* ---------------- listas e widgets ---------------- */

/** Uma linha de lista, dentro de <ul className="n-lista">. Com href, a linha inteira abre. */
export function Item({ href, antes, titulo, sub, fim, className }: { href?: string; antes?: ReactNode; titulo: ReactNode; sub?: ReactNode; fim?: ReactNode; className?: string }) {
  return (
    <li className={junta('n-item', href && 'clica', className)}>
      {antes}
      <span className="n-item-tx"><b>{href ? <a className="n-cobre" href={href}>{titulo}</a> : titulo}</b>{sub && <small>{sub}</small>}</span>
      {fim && <span className="n-item-fim">{fim}</span>}
    </li>
  );
}

/** a marca de estado no começo da linha */
export const Marca = ({ tom, n }: { tom: Tom; n?: NomeEstado }) => <MarcaEstado n={n ?? MARCA[tom]} className={`pj-marca t-${tom}`} />;

type Familia = 'cortex' | 'ion' | 'neuron' | 'glia' | 'retina' | 'nexo' | 'lumen' | 'ritmo' | 'impulso' | 'plexo';

/** Um assunto na grade de doze (.n-mosaico): o ícone na cor da família, o
    número com o que ele conta e a leitura no pé. veu enche até a proporção,
    e só uma por tela: o número continua escrito. */
export function Widget({ titulo, n, tom, cols = 4, grande, href, valor, un, children, pe, veu }: {
  titulo: string; n?: NomeIcone; tom?: Familia; cols?: number; grande?: boolean; href?: string;
  valor?: ReactNode; un?: ReactNode; children?: ReactNode; pe?: ReactNode; veu?: number;
}) {
  const id = useId();
  return (
    <section className={junta('n-widget n-mz', grande ? 'g' : cols <= 3 ? 'p' : 'm', veu !== undefined && `pj-veu tom-${tom}`)} style={{ gridColumn: `span ${cols}` }} aria-labelledby={id}>
      {veu !== undefined && <n-pintura cena="veu" v={String(Math.max(0, Math.min(1, veu)))} vivo="" />}
      <header>{n && <span className={junta('n-quadro p', tom && `tom-${tom}`)}><Ic n={n} /></span>}<h2 id={id}>{href ? <a href={href}>{titulo}</a> : titulo}</h2></header>
      {valor !== undefined && <p className="n-mz-n"><span className="val">{valor}</span>{un && <small>{un}</small>}</p>}
      {children}
      {pe && <div className="n-mz-pe">{pe}</div>}
    </section>
  );
}
