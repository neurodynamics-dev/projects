/* As peças que toda tela usa, no desenho do DS: o cabeçalho único, os
   estados (carregando, vazio, erro), o aviso, o diálogo, o seletor
   próprio (nunca a lista nativa), o avatar e o toast. */

import {
  createContext, type KeyboardEvent as KE, type ReactNode, useCallback, useContext, useEffect, useId, useLayoutEffect,
  useMemo, useRef, useState,
} from 'react';
import { createPortal } from 'react-dom';
import { iniciais } from '../lib/formato';
import { useSessao } from '../lib/sessao';
import type { Saude } from '../lib/tipos';
import { Ic, type NomeIcone } from './icones';

/* ---------------- cabeçalho ---------------- */

export function Cab(props: {
  voltar?: { href: string; rotulo: string };
  eyebrow?: ReactNode;
  titulo: ReactNode;
  /** um controle junto do título (editar o nome), fora do h1 para não entrar no nome dele */
  aposTitulo?: ReactNode;
  codigo?: string | null;
  meta?: ReactNode;
  acoes?: ReactNode;
  lead?: ReactNode;
}) {
  return (
    <header className="cab">
      {props.voltar && (
        <a className="cab-voltar" href={props.voltar.href}><span className="s" aria-hidden="true">←</span>{props.voltar.rotulo}</a>
      )}
      {props.eyebrow && <span className="eyebrow">{props.eyebrow}</span>}
      <div className="cab-linha">
        {props.aposTitulo ? <div className="cab-titulo"><h1>{props.titulo}</h1>{props.aposTitulo}</div> : <h1>{props.titulo}</h1>}
        {props.acoes && <div className="cab-acoes">{props.acoes}</div>}
      </div>
      {(props.codigo || props.meta) && (
        <div className="cab-meta">
          {props.codigo && <span className="cab-cod">{props.codigo}</span>}
          {props.meta}
        </div>
      )}
      {props.lead && <p className="cab-lead">{props.lead}</p>}
    </header>
  );
}

/* ---------------- estados ---------------- */

export function Carregando({ texto = 'Carregando' }: { texto?: string }) {
  return <div className="carregando aparece" role="status"><span className="spin" aria-hidden="true" />{texto}</div>;
}

export function Esqueleto({ linhas = 6 }: { linhas?: number }) {
  return (
    <div className="aparece" aria-busy="true" aria-label="Carregando">
      <div className="skel-cab"><div className="skel" /><div className="skel" /></div>
      <div className="skel-linhas">{Array.from({ length: linhas }, (_, i) => <div key={i} className="skel skel-linha" />)}</div>
    </div>
  );
}

export function Vazio({ icone, titulo, texto, children }: { icone?: NomeIcone; titulo: string; texto?: ReactNode; children?: ReactNode }) {
  return (
    <div className="vazio">
      {icone && <div className="glyph"><Ic n={icone} /></div>}
      <h3>{titulo}</h3>
      {texto && <p>{texto}</p>}
      {children}
    </div>
  );
}

export type Tom = 'nominal' | 'caution' | 'critical' | 'signal' | 'idle';
const SIMBOLO: Record<Tom, string> = { nominal: '✓', caution: '!', critical: '×', signal: 'i', idle: 'i' };

export function Alerta({ tom = 'signal', titulo, children, acao }: { tom?: Tom; titulo?: ReactNode; children?: ReactNode; acao?: ReactNode }) {
  return (
    <div className={`alerta st-${tom}`} role={tom === 'critical' ? 'alert' : 'status'}>
      <span className="ic" aria-hidden="true">{SIMBOLO[tom]}</span>
      <div className="alerta-corpo">
        {titulo && <b>{titulo}</b>}
        {children && <p>{children}</p>}
      </div>
      {acao && <div className="alerta-acao">{acao}</div>}
    </div>
  );
}

export function Erro({ erro, tentar }: { erro: unknown; tentar?: () => void }) {
  const msg = erro instanceof Error ? erro.message : String(erro ?? 'Algo falhou.');
  return (
    <Alerta tom="critical" titulo="Não foi possível carregar" acao={tentar && <button className="btn ghost mini" onClick={tentar}>Tentar de novo</button>}>
      {msg}
    </Alerta>
  );
}

/* ---------------- avisos (toast) ---------------- */

type TipoAviso = 'ok' | 'erro' | 'aviso' | 'info';
interface Aviso { id: number; texto: string; tipo: TipoAviso; acao?: { rotulo: string; fazer: () => void } }
interface CtxAvisos { avisar(texto: string, tipo?: TipoAviso, acao?: Aviso['acao']): void; falhou(e: unknown): void }
const Avisos = createContext<CtxAvisos | null>(null);

export function ProvedorAvisos({ children }: { children: ReactNode }) {
  const [lista, setLista] = useState<Aviso[]>([]);
  const seq = useRef(0);
  const avisar = useCallback((texto: string, tipo: TipoAviso = 'ok', acao?: Aviso['acao']) => {
    const id = ++seq.current;
    setLista(l => [...l.slice(-2), { id, texto, tipo, acao }]);
    window.setTimeout(() => setLista(l => l.filter(a => a.id !== id)), tipo === 'erro' ? 7000 : 4200);
  }, []);
  const falhou = useCallback((e: unknown) => avisar(e instanceof Error ? e.message : String(e), 'erro'), [avisar]);
  const valor = useMemo(() => ({ avisar, falhou }), [avisar, falhou]);
  return (
    <Avisos.Provider value={valor}>
      {children}
      <div className="nd-toast" aria-live="polite">
        {lista.map(a => (
          <div key={a.id} className={`toast ${a.tipo}`} role={a.tipo === 'erro' ? 'alert' : 'status'}>
            <span className="dt" aria-hidden="true" />{a.texto}
            {a.acao && <button className="acao" onClick={() => { a.acao!.fazer(); setLista(l => l.filter(x => x.id !== a.id)); }}>{a.acao.rotulo}</button>}
          </div>
        ))}
      </div>
    </Avisos.Provider>
  );
}

export function useAvisos(): CtxAvisos {
  const c = useContext(Avisos);
  if (!c) throw new Error('useAvisos fora do ProvedorAvisos');
  return c;
}

/* ---------------- diálogo ---------------- */

const FOCAVEIS = 'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function Dialogo({ aberto, onFechar, titulo, largo, children, rodape, rotulo }: {
  aberto: boolean;
  onFechar: () => void;
  titulo: ReactNode;
  largo?: boolean;
  children?: ReactNode;
  rodape?: ReactNode;
  rotulo?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const idTit = useId();
  useEffect(() => {
    if (!aberto) return;
    const antes = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => {
      const el = ref.current?.querySelector<HTMLElement>('[autofocus],input,textarea,' + FOCAVEIS);
      el?.focus();
    }, 30);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onFechar(); }
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>(FOCAVEIS)].filter(x => x.offsetParent !== null);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', tecla);
    return () => { window.clearTimeout(t); document.removeEventListener('keydown', tecla); antes?.focus?.(); };
  }, [aberto, onFechar]);
  if (!aberto) return null;
  return createPortal(
    <>
      <div className="veu open" onClick={onFechar} aria-hidden="true" />
      <div ref={ref} className={`dlg open${largo ? ' largo' : ''}`} role="dialog" aria-modal="true"
        aria-labelledby={rotulo ? undefined : idTit} aria-label={rotulo}>
        <div className="dlg-topo">
          <h3 id={idTit}>{titulo}</h3>
          <button className="icbtn sm" onClick={onFechar} aria-label="Fechar"><Ic n="fechar" /></button>
        </div>
        <div className="dlg-corpo">{children}</div>
        {rodape && <div className="acts">{rodape}</div>}
      </div>
    </>,
    document.body,
  );
}

/** Confirmação simples: resolve com true ou false. */
export function useConfirmar() {
  const [pedido, setPedido] = useState<{ titulo: string; texto: ReactNode; sim: string; perigo?: boolean; resolver: (v: boolean) => void } | null>(null);
  const confirmar = useCallback((titulo: string, texto: ReactNode, op: { sim?: string; perigo?: boolean } = {}) =>
    new Promise<boolean>(resolver => setPedido({ titulo, texto, sim: op.sim ?? 'Confirmar', perigo: op.perigo, resolver })), []);
  const fechar = useCallback((v: boolean) => { setPedido(p => { p?.resolver(v); return null; }); }, []);
  const elemento = (
    <Dialogo aberto={!!pedido} onFechar={() => fechar(false)} titulo={pedido?.titulo ?? ''}
      rodape={<>
        <button className="btn ghost" onClick={() => fechar(false)}>Cancelar</button>
        <button className={`btn ${pedido?.perigo ? 'danger' : 'claro'}`} onClick={() => fechar(true)}>{pedido?.sim}</button>
      </>}>
      <p>{pedido?.texto}</p>
    </Dialogo>
  );
  return { confirmar, elemento };
}

/* ---------------- seletor próprio ---------------- */

export interface Opcao<T> { valor: T; rotulo: string; sub?: string; desativada?: boolean }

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
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const bt = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const idLista = useId();
  const busca = useRef({ texto: '', t: 0 });
  const atual = opcoes.find(o => o.valor === valor);

  const posicionar = useCallback(() => {
    const r = bt.current?.getBoundingClientRect();
    if (!r) return;
    const abaixo = window.innerHeight - r.bottom - 12, acima = r.top - 12;
    const alto = Math.min(320, Math.max(abaixo, acima));
    const top = abaixo >= Math.min(220, opcoes.length * 36 + 10) || abaixo >= acima ? r.bottom + 4 : Math.max(8, r.top - 4 - Math.min(alto, opcoes.length * 36 + 10));
    setPos({ top, left: Math.min(r.left, window.innerWidth - Math.max(r.width, 180) - 8), width: Math.max(r.width, 180), maxHeight: alto });
  }, [opcoes.length]);

  useLayoutEffect(() => { if (aberta) posicionar(); }, [aberta, posicionar]);
  useEffect(() => {
    if (!aberta) return;
    const fora = (e: MouseEvent) => {
      if (!lista.current?.contains(e.target as Node) && !bt.current?.contains(e.target as Node)) setAberta(false);
    };
    const mexeu = () => posicionar();
    document.addEventListener('mousedown', fora);
    window.addEventListener('resize', mexeu);
    window.addEventListener('scroll', mexeu, true);
    return () => { document.removeEventListener('mousedown', fora); window.removeEventListener('resize', mexeu); window.removeEventListener('scroll', mexeu, true); };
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
    else if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); setAberta(false); }
    else if (e.key.length === 1) {
      const b = busca.current;
      b.texto = (Date.now() - b.t < 700 ? b.texto : '') + e.key.toLowerCase();
      b.t = Date.now();
      const i = opcoes.findIndex(o => o.rotulo.toLowerCase().startsWith(b.texto));
      if (i >= 0) setHi(i);
    }
  };

  return (
    <div className={`nro-select${className ? ' ' + className : ''}`}>
      <button ref={bt} id={id} type="button" className="nro-select-button" disabled={desativado}
        aria-haspopup="listbox" aria-expanded={aberta} aria-controls={aberta ? idLista : undefined} aria-label={rotulo}
        aria-activedescendant={aberta ? `${idLista}-${hi}` : undefined}
        onClick={() => (aberta ? setAberta(false) : abrir())} onKeyDown={tecla}>
        {atual ? atual.rotulo : <span className="nro-select-vazio">{vazio}</span>}
      </button>
      {aberta && pos && createPortal(
        <div ref={lista} id={idLista} className="nro-select-list" role="listbox" aria-label={rotulo}
          style={{ top: pos.top, left: pos.left, minWidth: pos.width, maxHeight: pos.maxHeight }}>
          {opcoes.map((o, i) => (
            <button key={String(o.valor) + i} id={`${idLista}-${i}`} type="button" role="option" tabIndex={-1}
              aria-selected={o.valor === valor} disabled={o.desativada}
              className={i === hi ? 'hi' : undefined} onMouseEnter={() => setHi(i)}
              onMouseDown={e => e.preventDefault()} onClick={() => escolher(o)}>
              {o.rotulo}{o.sub && <small className="op-sub">{o.sub}</small>}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

/* ---------------- pessoas ---------------- */

/** O rosto (ou as iniciais) de alguém. Ao lado do nome escrito, é
    decorativo: o leitor de tela não lê o nome duas vezes. */
export function Avatar({ registro, tamanho = 24, titulo, decorativo }: {
  registro: number | null | undefined; tamanho?: number; titulo?: boolean; decorativo?: boolean;
}) {
  const s = useSessao();
  const m = registro ? s.porRegistro.get(registro) : undefined;
  const [falhou, setFalhou] = useState(false);
  const nome = m?.nome ?? (registro ? `Registro ${registro}` : 'Sem responsável');
  const rotulo = decorativo ? { 'aria-hidden': true } : { 'aria-label': nome, role: 'img', title: titulo === false ? undefined : nome };
  return (
    <span className="avx" style={{ width: tamanho, height: tamanho, fontSize: Math.max(9, Math.round(tamanho * 0.4)) }} {...rotulo}>
      {registro ? iniciais(m?.nome) : '–'}
      {m?.foto_url && !falhou && <img src={m.foto_url} alt="" loading="lazy" onError={() => setFalhou(true)} />}
    </span>
  );
}

export function Rostos({ registros, max = 4, tamanho = 22 }: { registros: number[]; max?: number; tamanho?: number }) {
  const v = registros.slice(0, max);
  return (
    <span className="kb-rostos">
      {v.map(r => <Avatar key={r} registro={r} tamanho={tamanho} />)}
      {registros.length > max && <span className="mais">+{registros.length - max}</span>}
    </span>
  );
}

/* ---------------- saúde, status, prioridade ---------------- */

export const SAUDE: Record<Saude, { rotulo: string; tom: Tom }> = {
  nao_iniciado: { rotulo: 'Não iniciado', tom: 'idle' },
  no_prazo: { rotulo: 'No prazo', tom: 'nominal' },
  em_risco: { rotulo: 'Em risco', tom: 'caution' },
  fora_do_prazo: { rotulo: 'Fora do prazo', tom: 'critical' },
  concluido: { rotulo: 'Concluído', tom: 'signal' },
  descontinuado: { rotulo: 'Descontinuado', tom: 'idle' },
};

export function PillSaude({ saude }: { saude: Saude | null | undefined }) {
  if (!saude) return <span className="pill">Sem plano</span>;
  const s = SAUDE[saude];
  return <span className={`pill st-${s.tom}`}><span className="dt" aria-hidden="true" />{s.rotulo}</span>;
}

export const STATUS_CARTAO = {
  backlog: 'Backlog', a_fazer: 'A fazer', fazendo: 'Fazendo', revisao: 'Revisão', concluida: 'Concluída',
} as const;

export const PRIORIDADE = { urgente: 'Urgente', alta: 'Alta', media: 'Média', baixa: 'Baixa' } as const;

/** a cor do brilho de prioridade do cartão (como no quadro do SOMA) */
export const COR_PRIORIDADE: Record<string, string> = {
  urgente: 'var(--fn-critical-primary)', alta: 'var(--fn-caution-primary)', media: 'var(--fn-signal-primary)', baixa: 'transparent',
};

export function Pill({ tom, children }: { tom?: Tom; children: ReactNode }) {
  return <span className={`pill${tom ? ` st-${tom}` : ''}`}>{tom && <span className="dt" aria-hidden="true" />}{children}</span>;
}

export function Barra({ valor, tom }: { valor: number; tom?: Tom }) {
  const v = Math.max(0, Math.min(100, valor));
  return (
    <div className={`progresso${tom ? ` st-${tom}` : ''}`} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className="fill" style={{ width: `${v}%` }} />
    </div>
  );
}

/** Um rótulo de campo do DS (.fld) em volta de qualquer controle. */
export function Campo({ rotulo, htmlFor, ajuda, erro, children, className }: {
  rotulo: string; htmlFor?: string; ajuda?: ReactNode; erro?: string | null; children: ReactNode; className?: string;
}) {
  return (
    <div className={`fld${erro ? ' erro' : ''}${className ? ' ' + className : ''}`}>
      <label htmlFor={htmlFor}>{rotulo}</label>
      {children}
      {erro ? <div className="mini erro-tx">{erro}</div> : ajuda ? <div className="mini">{ajuda}</div> : null}
    </div>
  );
}
