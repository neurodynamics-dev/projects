import { Link } from '@tanstack/react-router';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Box, Film, ImageIcon } from 'lucide-react';
import { useApi } from '../api/contexto';
import type { MidiaInfo } from '../dominio/tipos';
import { TERMO_IMAGEM } from '../dominio/midia';
import { Esqueleto } from '../ui/base';

/* Peças que várias telas usam: o relógio da história, os códigos que
   viram link, o carregamento e o download. */

/** Que horas são na história. A API simulada anda junto com o relógio de verdade. */
export function useAgora(): string {
  const api = useApi();
  const [agora, setAgora] = useState(() => api.agora());
  useEffect(() => {
    const t = setInterval(() => setAgora(api.agora()), 30_000);
    return () => clearInterval(t);
  }, [api]);
  return agora;
}

/** Se a tela casa com a consulta de mídia agora, e avisa quando muda. */
export function useMidia(consulta: string): boolean {
  return useSyncExternalStore(
    avisar => {
      const m = window.matchMedia(consulta);
      m.addEventListener('change', avisar);
      return () => m.removeEventListener('change', avisar);
    },
    () => window.matchMedia(consulta).matches,
  );
}

const CODIGOS = /\b(CO-\d{4}|CR-\d{4}|NCR-\d{4}|CAPA-\d{4}|AV-\d{4}|NRO-[A-Z]{3}-\d{3}(?:-\d{1,3})?|MID-\d{4}-\d{4}|ARQ-\d{4}-\d{4}|REF-\d{4}|PAS-\d{4}-\d{4})\b/;

/** Um código que leva ao que ele nomeia: Change Order, Change Request, NCR, CAPA, aviso, pasta de mídia, termo de imagem ou item do acervo. */
export function LinkCodigo({ codigo, children, className = 'link mono' }: { codigo: string; children?: ReactNode; className?: string }) {
  const c = codigo.trim();
  const dentro = children ?? c;
  if (c.startsWith('CO-'))
    return (
      <Link className={className} to="/mudancas/ordens/$codigo" params={{ codigo: c }}>
        {dentro}
      </Link>
    );
  if (c.startsWith('CR-'))
    return (
      <Link className={className} to="/mudancas/pedidos" search={{ sel: c }}>
        {dentro}
      </Link>
    );
  if (c.startsWith('NCR-') || c.startsWith('CAPA-'))
    return (
      <Link className={className} to="/qualidade" search={{ aba: c.startsWith('NCR-') ? 'rnc' : 'capa' }}>
        {dentro}
      </Link>
    );
  if (c.startsWith('AV-'))
    return (
      <Link className={className} to="/avisos" search={{ id: c }}>
        {dentro}
      </Link>
    );
  if (c.startsWith('PAS-'))
    return (
      <Link className={className} to="/midia/$id" params={{ id: c }}>
        {dentro}
      </Link>
    );
  /* um termo de imagem (NRO-MKT-006-N) é registro do cadastro de autorizações, não item do acervo */
  if (c.startsWith(`${TERMO_IMAGEM.serie}-`))
    return (
      <Link className={className} to="/midia/autorizacoes" search={{ q: c }}>
        {dentro}
      </Link>
    );
  return (
    <Link className={className} to="/acervo/$codigo" params={{ codigo: c }}>
      {dentro}
    </Link>
  );
}

/** Texto corrido em que os códigos (CO-0042, NRO-PRO-004-2...) viram links. */
export function ComCodigos({ texto }: { texto: string }) {
  const partes = texto.split(CODIGOS);
  return <>{partes.map((p, i) => (i % 2 === 1 ? <LinkCodigo key={i} codigo={p} /> : p))}</>;
}

export function Carregando({ linhas = 6 }: { linhas?: number }) {
  return (
    <div aria-busy="true" aria-label="Carregando">
      <div className="skel" style={{ height: 30, width: 'min(420px, 70%)', margin: 'var(--s6) 0 var(--s5)' }} />
      <Esqueleto linhas={linhas} />
    </div>
  );
}

/** Entrega um arquivo gerado no navegador como download. */
export function baixarArquivo(bytes: Uint8Array, nome: string, tipo = 'application/pdf') {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function iconeMidia(tipo: MidiaInfo['tipo']) {
  return tipo === 'video' ? Film : tipo === 'modelo' ? Box : ImageIcon;
}

export const TIPO_MIDIA: Record<MidiaInfo['tipo'], string> = { foto: 'Foto', video: 'Vídeo', modelo: 'Modelo 3D' };

/** "1 cópia", "3 cópias". */
export function contar(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}
