/* Os códigos que viram link no markdown, na mesma convenção do SOMA
   (2.17.0): documentos, treinamentos, publicações, eventos, versões,
   trabalhos e cartões. Os do Projects abrem aqui; os do portal abrem no
   portal, em outra aba. */

import { PORTAL_URL } from '../config';
import type { Referencia } from '../md/markdown';

export interface ContextoReferencias {
  /** os prefixos dos quadros (grupos) que existem: NEB, LAB... */
  prefixos: Set<string>;
  /** o plano aberto, para os riscos (RSK-12) abrirem no registro dele */
  plano?: string | null;
}

const portal = (caminho: string) => `${PORTAL_URL}/#${caminho}`;

export function resolverCodigo(cod: string, ctx: ContextoReferencias): Referencia | null {
  if (/^NRO-TRE-\d{3}/.test(cod)) return { href: portal(`/treinamentos/${cod}`), titulo: 'Treinamento no SOMA' };
  if (/^NRO-[A-Z]{3}-\d{3}/.test(cod)) return { href: portal(`/arquivos/${cod}`), titulo: 'Documento no SOMA' };
  const m = /^([A-Z][A-Z0-9]{1,15})-(\d+)$/.exec(cod);
  if (!m) return null;
  const [, pf, n] = m;
  switch (pf) {
    case 'POST': return { href: portal(`/studio/${cod}`), titulo: 'Publicação no Studio' };
    case 'EXT': return { href: portal(`/servicos/eventos/${cod}`), titulo: 'Evento no SOMA' };
    case 'BUG': case 'SUG': return { href: portal(`/versoes/comentarios/${n}`), titulo: 'Comentário de versão no SOMA' };
    case 'TRB': return { href: `#/p/${cod}`, titulo: 'Plano do trabalho' };
    case 'RSK': case 'PRB': case 'PRM': case 'DEC':
      return { href: ctx.plano ? `#/p/${ctx.plano}/riscos/${cod}` : `#/r/${cod}`, titulo: 'Registro RAID' };
    default:
      return ctx.prefixos.has(pf) ? { href: `#/t/${cod}`, titulo: 'Tarefa' } : null;
  }
}
