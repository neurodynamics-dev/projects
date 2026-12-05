import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './base';

/* Diálogo (decisões), toast (confirmação passageira, 4,2 s) e o
   listbox próprio (nunca a lista nativa do navegador). */

export function Dialogo({ aberto, aoFechar, titulo, children, acoes, largo }: { aberto: boolean; aoFechar: () => void; titulo: string; children: ReactNode; acoes: ReactNode; largo?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const antes = useRef<Element | null>(null);

  useEffect(() => {
    if (!aberto) return;
    antes.current = document.activeElement;
    const foco = ref.current?.querySelector<HTMLElement>('textarea, input, select, button:not([disabled])');
    foco?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoFechar();
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), textarea, input, [tabindex="0"]')];
        if (!f.length) return;
        const [primeiro, ultimo] = [f[0]!, f[f.length - 1]!];
        if (e.shiftKey && document.activeElement === primeiro) {
          e.preventDefault();
          ultimo.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
          e.preventDefault();
          primeiro.focus();
        }
      }
    };
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('keydown', tecla);
      (antes.current as HTMLElement | null)?.focus?.();
    };
  }, [aberto, aoFechar]);

  return createPortal(
    <>
      <div className={cx('veu', aberto && 'open')} onClick={aoFechar} aria-hidden="true" />
      <div ref={ref} className={cx('dlg', aberto && 'open', largo && 'largo')} role="dialog" aria-modal="true" aria-label={titulo} aria-hidden={!aberto}>
        {aberto && (
          <>
            <h3>{titulo}</h3>
            <div className="dlg-corpo">{children}</div>
            <div className="acts">{acoes}</div>
          </>
        )}
      </div>
    </>,
    document.body,
  );
}

type TomToast = 'ok' | 'erro' | 'aviso' | 'info';
interface Toast {
  id: number;
  texto: string;
  tom: TomToast;
}

const ToastCtx = createContext<(texto: string, tom?: TomToast) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [lista, setLista] = useState<Toast[]>([]);
  const mostrar = useCallback((texto: string, tom: TomToast = 'ok') => {
    const id = Date.now() + Math.random();
    setLista(l => [...l, { id, texto, tom }]);
    setTimeout(() => setLista(l => l.filter(t => t.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={mostrar}>
      {children}
      <div className="nd-toast" role="status" aria-live="polite">
        {lista.map(t => (
          <div key={t.id} className={cx('toast', t.tom)}>
            <span className="dt" aria-hidden="true" />
            {t.texto}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}

/** Fecha um popover ao clicar fora ou apertar Esc. */
export function useFora(ref: React.RefObject<HTMLElement | null>, aberto: boolean, fechar: () => void) {
  useEffect(() => {
    if (!aberto) return;
    const clique = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) fechar();
    };
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && fechar();
    document.addEventListener('mousedown', clique);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', clique);
      document.removeEventListener('keydown', tecla);
    };
  }, [ref, aberto, fechar]);
}

/** Select próprio, com as classes do select.css do design system. */
export function Selecao<V extends string>({ id, valor, opcoes, aoMudar, rotulo }: { id: string; valor: V; opcoes: Array<{ valor: V; rotulo: string }>; aoMudar: (v: V) => void; rotulo?: string }) {
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({ top: 0, left: 0, width: 0 });
  const fechar = useCallback(() => setAberto(false), []);
  useFora(caixa, aberto, fechar);

  useLayoutEffect(() => {
    if (!aberto || !botao.current) return;
    const r = botao.current.getBoundingClientRect();
    setPos({ top: r.bottom + 6, left: r.left, width: r.width });
    setAtivo(Math.max(0, opcoes.findIndex(o => o.valor === valor)));
  }, [aberto, opcoes, valor]);

  const escolher = (v: V) => {
    aoMudar(v);
    setAberto(false);
    botao.current?.focus();
  };

  const atual = opcoes.find(o => o.valor === valor);
  return (
    <div className="nro-select" ref={caixa}>
      <button
        id={id}
        ref={botao}
        type="button"
        className="nro-select-button"
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-label={rotulo}
        onClick={() => setAberto(a => !a)}
        onKeyDown={e => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!aberto) return setAberto(true);
            setAtivo(i => (i + (e.key === 'ArrowDown' ? 1 : -1) + opcoes.length) % opcoes.length);
          } else if (e.key === 'Enter' && aberto) {
            e.preventDefault();
            escolher(opcoes[ativo]!.valor);
          }
        }}
      >
        {atual?.rotulo ?? 'Seleção'}
      </button>
      {aberto && (
        <div className="nro-select-list" role="listbox" style={{ top: pos.top, left: pos.left, minWidth: pos.width, maxHeight: 280 }}>
          {opcoes.map((o, i) => (
            <button key={o.valor} type="button" role="option" aria-selected={o.valor === valor} className={cx(i === ativo && 'hi')} onClick={() => escolher(o.valor)} onMouseEnter={() => setAtivo(i)}>
              {o.rotulo}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
