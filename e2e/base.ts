/* O teste ponta a ponta do Projects: cada teste abre a página com o
   Supabase de mentira (e2e/mock.ts) já no lugar, mesmo quando não pede o
   `sim`, e termina conferindo que o console do navegador não teve erro. */

import { test as base, expect } from '@playwright/test';
import { preparar, type Opcoes, type Simulador } from './mock';

export const test = base.extend<{ sim: Simulador; opcoes: Opcoes }>({
  opcoes: [{}, { option: true }],
  sim: [async ({ page, opcoes }, use) => {
    const sim = await preparar(page, opcoes);
    await use(sim);
    expect(sim.erros, 'o console do navegador teve erros').toEqual([]);
  }, { auto: true }],
});

export { expect };
