import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { cx } from './base';

/* O visualizador de PDF da tela: desenha as folhas do próprio arquivo
   (o original do cofre ou a cópia carimbada), com o pdf.js. A prévia é
   o arquivo, não uma imitação dele: o que se vê é o que se emite. O
   pdf.js só carrega quando uma prévia aparece. */

type PdfJs = typeof import('pdfjs-dist');
let carregando: Promise<PdfJs> | null = null;

function pdfjs(): Promise<PdfJs> {
  carregando ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([lib, worker]) => {
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    return lib;
  });
  return carregando;
}

export function VisorPdf({
  pdf,
  rotulo,
  carregando: esperando,
  falha,
  pagina: paginaInicial = 1,
  className,
  rodape,
}: {
  /** os bytes do arquivo; null enquanto ele é gerado */
  pdf: Uint8Array | null;
  rotulo: string;
  carregando?: boolean;
  falha?: string | null;
  pagina?: number;
  className?: string;
  rodape?: React.ReactNode;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pagina, setPagina] = useState(paginaInicial);
  const [largura, setLargura] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [pronta, setPronta] = useState(false);

  // abre o arquivo
  useEffect(() => {
    if (!pdf) return;
    let vivo = true;
    let tarefa: { destroy(): Promise<void> } | null = null;
    setErro(null);
    pdfjs()
      .then(lib => {
        const t = lib.getDocument({ data: pdf.slice() });
        tarefa = t;
        return t.promise;
      })
      .then(d => {
        if (!vivo) return;
        setDoc(d);
        setPagina(p => Math.min(Math.max(1, p), d.numPages));
      })
      .catch(() => vivo && setErro('Falha ao abrir o arquivo para visualização.'));
    return () => {
      vivo = false;
      void tarefa?.destroy();
    };
  }, [pdf]);

  useEffect(() => setPagina(paginaInicial), [paginaInicial]);

  // acompanha a largura da caixa
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setLargura(Math.round(el.clientWidth)));
    ro.observe(el);
    setLargura(Math.round(el.clientWidth));
    return () => ro.disconnect();
  }, []);

  // desenha a folha
  useEffect(() => {
    const c = tela.current;
    if (!doc || !c || !largura) return;
    let vivo = true;
    let tarefa: RenderTask | null = null;
    setPronta(false);
    void doc.getPage(Math.min(pagina, doc.numPages)).then(pg => {
      if (!vivo) return;
      const base = pg.getViewport({ scale: 1 });
      const escala = largura / base.width;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const vp = pg.getViewport({ scale: escala * dpr });
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      c.style.width = `${largura}px`;
      c.style.height = `${Math.round(vp.height / dpr)}px`;
      tarefa = pg.render({ canvas: c, viewport: vp, background: '#FFFFFF' });
      tarefa.promise.then(
        () => vivo && setPronta(true),
        () => undefined,
      );
    }, () => undefined);
    return () => {
      vivo = false;
      tarefa?.cancel();
    };
  }, [doc, pagina, largura]);

  const total = doc?.numPages ?? 0;
  const msg = falha ?? erro;
  return (
    <figure className={cx('visor', className)}>
      <div className="visor-folha" ref={caixa} aria-busy={!pronta || esperando} role="img" aria-label={`${rotulo}${total ? `, página ${pagina} de ${total}` : ''}`}>
        {msg ? (
          <div className="visor-falha" role="alert">
            {msg}
          </div>
        ) : (
          <>
            <canvas ref={tela} className={cx((!pronta || esperando) && 'esmaecida')} />
            {(!doc || !pronta) && <div className="visor-espera skel" aria-hidden="true" />}
          </>
        )}
      </div>
      {(total > 1 || rodape) && (
        <figcaption className="visor-pe">
          {total > 1 && (
            <span className="visor-nav">
              <button type="button" className="icbtn" onClick={() => setPagina(p => Math.max(1, p - 1))} disabled={pagina <= 1} aria-label="Página anterior">
                <ChevronLeft className="ic" strokeWidth={1.8} aria-hidden />
              </button>
              <span className="mono peq">
                Página {pagina} de {total}
              </span>
              <button type="button" className="icbtn" onClick={() => setPagina(p => Math.min(total, p + 1))} disabled={pagina >= total} aria-label="Próxima página">
                <ChevronRight className="ic" strokeWidth={1.8} aria-hidden />
              </button>
            </span>
          )}
          {rodape}
        </figcaption>
      )}
    </figure>
  );
}
