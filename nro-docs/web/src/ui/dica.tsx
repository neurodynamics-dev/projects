import { Info } from 'lucide-react';
import type { ReactNode } from 'react';

/* A instrução que precisa existir mora num ícone de informação, não no
   corpo da tela (PADROES §9 do SOMA). O texto abre num balão só
   (#dica-pop), posicionado para nunca sair da janela: abre no hover e
   no foco, fica fixo no clique, fecha no Escape, no clique fora e na
   rolagem. O conteúdo é uma definição; instrução só quando não há
   definição que resolva. */

export function Dica({ texto, rotulo }: { texto: string; rotulo?: string }) {
  return (
    <button type="button" className="dica" aria-label={rotulo ?? 'Informação'} data-dica={texto}>
      <Info className="ic" strokeWidth={1.8} aria-hidden="true" />
    </button>
  );
}

/** Um termo com a definição no ícone ao lado. */
export function Termo({ children, define, rotulo }: { children: ReactNode; define: string; rotulo?: string }) {
  return (
    <span className="termo">
      {children}
      <Dica texto={define} rotulo={rotulo ?? `Definição: ${typeof children === 'string' ? children : 'termo'}`} />
    </span>
  );
}

const estado: { alvo: HTMLElement | null; fixo: boolean } = { alvo: null, fixo: false };

function balao(): HTMLElement {
  let pop = document.getElementById('dica-pop');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'dica-pop';
    pop.setAttribute('role', 'tooltip');
    pop.hidden = true;
    document.body.appendChild(pop);
  }
  return pop;
}

function mostrar(bt: HTMLElement, fixo = false) {
  const pop = balao();
  if (estado.alvo && estado.alvo !== bt) estado.alvo.removeAttribute('aria-describedby');
  pop.textContent = bt.dataset.dica ?? '';
  pop.hidden = false;
  estado.alvo = bt;
  estado.fixo = fixo;
  bt.setAttribute('aria-describedby', 'dica-pop');
  const r = bt.getBoundingClientRect();
  pop.style.maxWidth = `${Math.min(300, window.innerWidth - 32)}px`;
  const pw = pop.offsetWidth;
  const ph = pop.offsetHeight;
  const x = Math.max(16, Math.min(r.left + r.width / 2 - pw / 2, window.innerWidth - pw - 16));
  let y = r.bottom + 8;
  if (y + ph > window.innerHeight - 12) y = Math.max(12, r.top - ph - 8);
  pop.style.left = `${x}px`;
  pop.style.top = `${y}px`;
}

export function esconderDica() {
  const pop = document.getElementById('dica-pop');
  if (pop) pop.hidden = true;
  estado.alvo?.removeAttribute('aria-describedby');
  estado.alvo = null;
  estado.fixo = false;
}

const dicaDe = (t: EventTarget | null) => (t instanceof Element ? (t.closest('.dica') as HTMLElement | null) : null);

let instalado = false;
/** Liga os ouvintes uma vez, na casca. */
export function instalarDicas() {
  if (instalado || typeof document === 'undefined') return;
  instalado = true;
  document.addEventListener('mouseover', e => {
    const b = dicaDe(e.target);
    if (b && !estado.fixo) mostrar(b);
  });
  document.addEventListener('mouseout', e => {
    const b = dicaDe(e.target);
    if (b && !estado.fixo && !(e.relatedTarget instanceof Node && b.contains(e.relatedTarget))) esconderDica();
  });
  document.addEventListener('focusin', e => {
    const b = dicaDe(e.target);
    if (b) mostrar(b);
  });
  document.addEventListener('focusout', e => {
    if (dicaDe(e.target)) esconderDica();
  });
  document.addEventListener(
    'click',
    e => {
      const b = dicaDe(e.target);
      if (b) {
        e.preventDefault();
        e.stopPropagation();
        if (estado.alvo === b && estado.fixo) esconderDica();
        else mostrar(b, true);
        return;
      }
      if (estado.fixo) esconderDica();
    },
    true,
  );
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && estado.alvo) esconderDica();
  });
  window.addEventListener(
    'scroll',
    () => {
      if (estado.alvo) esconderDica();
    },
    true,
  );
  window.addEventListener('resize', () => {
    if (estado.alvo) esconderDica();
  });
}
