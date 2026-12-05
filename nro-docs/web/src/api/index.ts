import type { DocsApi } from './DocsApi';
import { comoHttp, SimuladaApi } from './simulada/SimuladaApi';
import { CascadiaApi } from './cascadia/CascadiaApi';

/* Qual motor a casca usa. Sem configuração, a demonstração com os
   dados da história. Com VITE_DOCS_API=cascadia, o Cascadia em
   VITE_CASCADIA_URL (ainda parcial: veja cascadia/CascadiaApi.ts). */
export function escolherApi(): DocsApi {
  const env = import.meta.env;
  if (env.VITE_DOCS_API === 'cascadia') {
    return new CascadiaApi({
      base: env.VITE_CASCADIA_URL ?? '',
      designId: env.VITE_CASCADIA_DESIGN ?? '',
    });
  }
  return comoHttp(new SimuladaApi());
}
