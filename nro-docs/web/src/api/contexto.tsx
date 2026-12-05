import { createContext, useContext, type ReactNode } from 'react';
import type { DocsApi } from './DocsApi';

const Contexto = createContext<DocsApi | null>(null);

export function ApiProvider({ api, children }: { api: DocsApi; children: ReactNode }) {
  return <Contexto.Provider value={api}>{children}</Contexto.Provider>;
}

export function useApi(): DocsApi {
  const api = useContext(Contexto);
  if (!api) throw new Error('useApi fora do ApiProvider');
  return api;
}
