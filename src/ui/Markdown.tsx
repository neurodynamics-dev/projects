/* O Markdown do Projects, como o do GitHub e o do SOMA: escrever e ver,
   a barra de formatação, @ para mencionar alguém, # para citar uma
   tarefa (o código vira link) e listas de verificação que se marcam com
   um clique na leitura. */

import { type ClipboardEvent, type KeyboardEvent, type MouseEvent, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { alternarTarefa, mencoesNoTexto, renderizar, rotuloMencao } from '../md/markdown';
import { useOpcoesMd, useSessao } from '../lib/sessao';
import { Avatar } from './comum';
import { Ic, type NomeIcone } from './icones';

export interface RefSugerida { codigo: string; titulo: string; sub?: string }

/* ---------------- leitura ---------------- */

export function MdVista({ fonte, plano, onAlternar, vazio, className }: {
  fonte: string | null | undefined;
  /** o código do plano aberto (para os riscos abrirem no registro dele) */
  plano?: string | null;
  /** com isso, as caixas da lista de verificação ficam clicáveis */
  onAlternar?: (novaFonte: string) => void;
  vazio?: string;
  className?: string;
}) {
  const op = useOpcoesMd(plano);
  const html = useMemo(() => renderizar(fonte ?? '', { ...op, tarefasEditaveis: !!onAlternar }), [fonte, op, onAlternar]);
  const clique = useCallback((e: MouseEvent<HTMLDivElement>) => {
    const alvo = e.target as HTMLElement;
    if (!(alvo instanceof HTMLInputElement) || !alvo.classList.contains('md-check') || !onAlternar) return;
    const linha = Number(alvo.dataset.linha);
    if (!Number.isFinite(linha) || linha < 0) return;
    onAlternar(alternarTarefa(fonte ?? '', linha));
  }, [fonte, onAlternar]);
  if (!fonte?.trim()) return vazio ? <p className="md-vazio">{vazio}</p> : null;
  // o HTML sai de renderizar(): markdown-it sem HTML cru e, por cima, o DOMPurify
  return <div className={`md${className ? ' ' + className : ''}`} onClick={clique} dangerouslySetInnerHTML={{ __html: html }} />;
}

/* ---------------- edição ---------------- */

interface Sugestao { chave: string; rotulo: string; sub?: string; inserir: string; registro?: number }

/** A posição do cursor de um textarea, em coordenadas da janela (o espelho). */
function posicaoDoCursor(ta: HTMLTextAreaElement, pos: number): { x: number; y: number; altura: number } {
  const st = window.getComputedStyle(ta);
  const div = document.createElement('div');
  const props = ['boxSizing', 'width', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'lineHeight',
    'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth',
    'borderLeftWidth', 'textTransform', 'wordSpacing', 'tabSize'] as const;
  for (const p of props) div.style[p] = st[p];
  div.style.position = 'absolute';
  div.style.visibility = 'hidden';
  div.style.whiteSpace = 'pre-wrap';
  div.style.overflowWrap = 'break-word';
  div.style.top = '0';
  div.style.left = '-9999px';
  div.textContent = ta.value.slice(0, pos);
  const marca = document.createElement('span');
  marca.textContent = ta.value.slice(pos) || '.';
  div.appendChild(marca);
  document.body.appendChild(div);
  const r = ta.getBoundingClientRect();
  const lh = parseFloat(st.lineHeight) || parseFloat(st.fontSize) * 1.5;
  const x = r.left + marca.offsetLeft - ta.scrollLeft;
  const y = r.top + marca.offsetTop - ta.scrollTop;
  document.body.removeChild(div);
  return { x, y, altura: lh };
}

const RX_GATILHO = /(^|[\s([{>])([@#])([\p{L}\p{N}_.\-]{0,40})$/u;

export function MdEditor({
  valor, onMudar, rotulo, ocultarRotulo, id, placeholder, linhas = 6, onEnviar, referencias = [], plano, autoFocus, desativado, dica = true,
}: {
  valor: string;
  onMudar: (v: string) => void;
  rotulo?: string;
  /** o rótulo fica só para o leitor de tela (quando o painel já diz o que é) */
  ocultarRotulo?: boolean;
  id?: string;
  placeholder?: string;
  linhas?: number;
  /** Ctrl+Enter (ou Cmd+Enter) */
  onEnviar?: () => void;
  /** o que o # sugere: as tarefas do plano, os registros RAID */
  referencias?: RefSugerida[];
  plano?: string | null;
  autoFocus?: boolean;
  desativado?: boolean;
  dica?: boolean;
}) {
  const s = useSessao();
  const ta = useRef<HTMLTextAreaElement>(null);
  const idBase = useId();
  const idCampo = id ?? `${idBase}-md`;
  const [aba, setAba] = useState<'escrever' | 'ver'>('escrever');
  const [pop, setPop] = useState<{ tipo: '@' | '#'; ini: number; fim: number; consulta: string; x: number; y: number } | null>(null);
  const [hi, setHi] = useState(0);
  const pendente = useRef<{ ini: number; fim: number } | null>(null);

  // devolve o cursor ao lugar certo depois de uma troca feita pela barra
  useLayoutEffect(() => {
    const p = pendente.current;
    if (p && ta.current) { ta.current.focus(); ta.current.setSelectionRange(p.ini, p.fim); pendente.current = null; }
  }, [valor]);

  const sugestoes: Sugestao[] = useMemo(() => {
    if (!pop) return [];
    const q = pop.consulta.toLowerCase();
    const sem = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (pop.tipo === '@') {
      return s.pessoas
        .filter(p => !q || sem(p.nome).split(/\s+/).some(w => w.startsWith(sem(q))) || sem(p.nome).startsWith(sem(q)))
        .slice(0, 8)
        .map(p => ({ chave: `p${p.registro}`, rotulo: p.nome, sub: String(p.registro), inserir: `@${rotuloMencao(p)} `, registro: p.registro }));
    }
    return referencias
      .filter(r => !q || r.codigo.toLowerCase().includes(q) || sem(r.titulo).includes(sem(q)))
      .slice(0, 8)
      .map(r => ({ chave: r.codigo, rotulo: r.titulo, sub: r.codigo, inserir: `${r.codigo} ` }));
  }, [pop, s.pessoas, referencias]);

  useEffect(() => { setHi(0); }, [pop?.consulta, pop?.tipo]);

  const olharGatilho = useCallback((el: HTMLTextAreaElement) => {
    const pos = el.selectionStart;
    if (pos !== el.selectionEnd) { setPop(null); return; }
    const antes = el.value.slice(Math.max(0, pos - 44), pos);
    const m = RX_GATILHO.exec(antes);
    if (!m) { setPop(null); return; }
    const tipo = m[2] as '@' | '#';
    const ini = pos - m[3].length - 1;
    const c = posicaoDoCursor(el, ini);
    setPop({ tipo, ini, fim: pos, consulta: m[3], x: c.x, y: c.y + c.altura + 4 });
  }, []);

  const trocar = useCallback((ini: number, fim: number, texto: string, sel?: [number, number]) => {
    const v = valor.slice(0, ini) + texto + valor.slice(fim);
    pendente.current = sel ? { ini: ini + sel[0], fim: ini + sel[1] } : { ini: ini + texto.length, fim: ini + texto.length };
    onMudar(v);
  }, [valor, onMudar]);

  const aplicarSugestao = useCallback((sg: Sugestao) => {
    if (!pop) return;
    trocar(pop.ini, pop.fim, sg.inserir);
    setPop(null);
  }, [pop, trocar]);

  /** envolve a seleção (negrito, itálico, código) */
  const envolver = useCallback((antes: string, depois = antes, exemplo = 'texto') => {
    const el = ta.current; if (!el) return;
    const a = el.selectionStart, b = el.selectionEnd;
    const sel = valor.slice(a, b) || exemplo;
    trocar(a, b, antes + sel + depois, [antes.length, antes.length + sel.length]);
  }, [valor, trocar]);

  /** prefixa as linhas da seleção (lista, verificação, citação, título) */
  const prefixar = useCallback((prefixo: string | ((k: number) => string)) => {
    const el = ta.current; if (!el) return;
    const a = valor.lastIndexOf('\n', el.selectionStart - 1) + 1;
    let b = valor.indexOf('\n', el.selectionEnd);
    if (b < 0) b = valor.length;
    const linhasSel = valor.slice(a, b).split('\n');
    const novo = linhasSel.map((l, k) => (typeof prefixo === 'function' ? prefixo(k) : prefixo) + l).join('\n');
    trocar(a, b, novo);
  }, [valor, trocar]);

  const link = useCallback(() => {
    const el = ta.current; if (!el) return;
    const a = el.selectionStart, b = el.selectionEnd;
    const sel = valor.slice(a, b) || 'texto do link';
    trocar(a, b, `[${sel}](https://)`, [sel.length + 3, sel.length + 11]);
  }, [valor, trocar]);

  const inserirGatilho = useCallback((g: '@' | '#') => {
    const el = ta.current; if (!el) return;
    const a = el.selectionStart;
    const precisaEspaco = a > 0 && !/\s/.test(valor[a - 1]);
    trocar(a, el.selectionEnd, (precisaEspaco ? ' ' : '') + g);
    window.setTimeout(() => ta.current && olharGatilho(ta.current), 0);
  }, [valor, trocar, olharGatilho]);

  const tecla = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (pop && sugestoes.length) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => (h + 1) % sugestoes.length); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => (h - 1 + sugestoes.length) % sugestoes.length); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); aplicarSugestao(sugestoes[hi]); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setPop(null); return; }
    }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key === 'Enter' && onEnviar) { e.preventDefault(); onEnviar(); return; }
    if (mod && (e.key === 'b' || e.key === 'B')) { e.preventDefault(); envolver('**'); return; }
    if (mod && (e.key === 'i' || e.key === 'I')) { e.preventDefault(); envolver('_'); return; }
    if (mod && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); link(); return; }
    // Enter numa linha de lista continua a lista (como no GitHub)
    if (e.key === 'Enter' && !e.shiftKey && !mod) {
      const el = e.currentTarget;
      if (el.selectionStart !== el.selectionEnd) return;
      const ini = valor.lastIndexOf('\n', el.selectionStart - 1) + 1;
      const linha = valor.slice(ini, el.selectionStart);
      const m = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(\[[ xX]\]\s+)?(.*)$/.exec(linha);
      if (!m) return;
      e.preventDefault();
      if (!m[5].trim()) { trocar(ini, el.selectionStart, ''); return; } // item vazio: sai da lista
      const marcador = /^\d/.test(m[2]) ? `${Number.parseInt(m[2], 10) + 1}${m[2].slice(-1)}` : m[2];
      trocar(el.selectionStart, el.selectionStart, `\n${m[1]}${marcador}${m[3]}${m[4] ? '[ ] ' : ''}`);
    }
  };

  const colar = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const txt = e.clipboardData.getData('text/plain').trim();
    if (el.selectionStart === el.selectionEnd || !/^https?:\/\/\S+$/i.test(txt)) return;
    e.preventDefault();
    const sel = valor.slice(el.selectionStart, el.selectionEnd);
    trocar(el.selectionStart, el.selectionEnd, `[${sel}](${txt})`);
  };

  const botoes: { n: NomeIcone; t: string; f: () => void }[] = [
    { n: 'negrito', t: 'Negrito (Ctrl+B)', f: () => envolver('**') },
    { n: 'italico', t: 'Itálico (Ctrl+I)', f: () => envolver('_') },
    { n: 'codigo', t: 'Código', f: () => envolver('`', '`', 'código') },
    { n: 'ligar', t: 'Link (Ctrl+K)', f: link },
    { n: 'lista', t: 'Lista', f: () => prefixar('- ') },
    { n: 'listaNum', t: 'Lista numerada', f: () => prefixar(k => `${k + 1}. `) },
    { n: 'caixa', t: 'Lista de verificação', f: () => prefixar('- [ ] ') },
    { n: 'citacao', t: 'Citação', f: () => prefixar('> ') },
    { n: 'arroba', t: 'Mencionar alguém (@)', f: () => inserirGatilho('@') },
    { n: 'cerquilha', t: 'Citar uma tarefa (#)', f: () => inserirGatilho('#') },
  ];

  const mencionados = useMemo(() => mencoesNoTexto(valor, s.pessoas, s.perfil.registro), [valor, s.pessoas, s.perfil.registro]);

  return (
    <div className="md-ed">
      <div className="md-topo">
        {rotulo && !ocultarRotulo && <label className="md-rotulo" htmlFor={idCampo}>{rotulo}</label>}
        <div className="seg" role="tablist" aria-label={rotulo ? `${rotulo}: escrever ou ver` : 'Escrever ou ver'}>
          <button type="button" role="tab" aria-selected={aba === 'escrever'} className={aba === 'escrever' ? 'on' : ''} onClick={() => setAba('escrever')}>Escrever</button>
          <button type="button" role="tab" aria-selected={aba === 'ver'} className={aba === 'ver' ? 'on' : ''} onClick={() => { setPop(null); setAba('ver'); }}>Visualizar</button>
        </div>
        {aba === 'escrever' && (
          <div className="md-barra" role="toolbar" aria-label="Formatação">
            {botoes.map(b => (
              <button key={b.n} type="button" className="md-bt" title={b.t} aria-label={b.t} disabled={desativado}
                onMouseDown={e => e.preventDefault()} onClick={b.f}><Ic n={b.n} /></button>
            ))}
          </div>
        )}
      </div>
      {aba === 'escrever' ? (
        <textarea ref={ta} id={idCampo} className="md-campo" value={valor} rows={linhas} placeholder={placeholder}
          aria-label={rotulo} autoFocus={autoFocus} disabled={desativado} spellCheck
          onChange={e => { onMudar(e.target.value); olharGatilho(e.target); }}
          onKeyDown={tecla} onPaste={colar}
          onClick={e => olharGatilho(e.currentTarget)} onBlur={() => window.setTimeout(() => setPop(null), 150)} />
      ) : (
        <div className="md-ver"><MdVista fonte={valor} plano={plano} vazio="Nada para visualizar." /></div>
      )}
      {dica && (
        <div className="md-pe">
          <span>Markdown: **negrito**, _itálico_, listas, - [ ] verificação, @ pessoa, # tarefa{onEnviar ? '; Ctrl+Enter envia' : ''}.</span>
          {mencionados.length > 0 && <span className="md-avisa">Avisa {mencionados.length === 1 ? '1 pessoa' : `${mencionados.length} pessoas`}</span>}
        </div>
      )}
      {pop && sugestoes.length > 0 && createPortal(
        <div className="menc-pop" role="listbox" aria-label={pop.tipo === '@' ? 'Pessoas' : 'Tarefas'}
          style={{ left: Math.min(pop.x, window.innerWidth - 310), top: Math.min(pop.y, window.innerHeight - 280) }}>
          {sugestoes.map((sg, i) => (
            <button key={sg.chave} type="button" role="option" aria-selected={i === hi} className={`menc-op${i === hi ? ' ativo' : ''}`}
              onMouseDown={e => { e.preventDefault(); aplicarSugestao(sg); }} onMouseEnter={() => setHi(i)}>
              {sg.registro ? <Avatar registro={sg.registro} tamanho={22} titulo={false} /> : <span className="menc-cod">{sg.sub}</span>}
              <span className="nm">{sg.rotulo}</span>
              {sg.registro && <span className="sub">{sg.sub}</span>}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

/** As menções de um texto, para mandar junto da gravação (quem recebe aviso). */
export function useMencoes() {
  const s = useSessao();
  return useCallback((texto: string | null | undefined) => mencoesNoTexto(texto ?? '', s.pessoas, s.perfil.registro), [s]);
}
