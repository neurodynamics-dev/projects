/* Claro ou escuro, com a mesma chave do SOMA (nd.tema). O escuro é o da
   marca e vale até a pessoa escolher. */

import { useCallback, useSyncExternalStore } from 'react';
import { CHAVE_TEMA } from '../config';

export type Tema = 'claro' | 'escuro';

const ler = (): Tema => (document.documentElement.dataset.tema === 'claro' ? 'claro' : 'escuro');
const ouvintes = new Set<() => void>();

export function aplicarTema(t: Tema) {
  if (t === 'claro') document.documentElement.dataset.tema = 'claro';
  else delete document.documentElement.dataset.tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'claro' ? '#E8EDEB' : '#050807');
  try { localStorage.setItem(CHAVE_TEMA, t); } catch { /* navegação privada: vale até fechar */ }
  ouvintes.forEach(f => f());
}

export function useTema(): [Tema, () => void] {
  const tema = useSyncExternalStore(cb => { ouvintes.add(cb); return () => ouvintes.delete(cb); }, ler, () => 'escuro' as Tema);
  const alternar = useCallback(() => aplicarTema(ler() === 'claro' ? 'escuro' : 'claro'), []);
  return [tema, alternar];
}
