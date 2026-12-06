/* Arrastar um cartão pelo teclado, como o leitor de tela faz: espaço pega,
   as setas andam e espaço solta. O dnd-kit só passa a ouvir as setas num
   setTimeout depois de pegar o cartão, e mede o cartão e as colunas a cada
   quadro de pintura. Com a máquina ocupada (a suíte inteira em paralelo),
   o navegador atende a tecla antes do timer, e uma seta apertada logo
   depois do anúncio "Pegou" se perde. Por isso cada passo espera o
   navegador assentar: os timers já marcados e dois quadros de pintura. */

import type { Page } from '@playwright/test';
import { expect } from './base';
import { cartao } from './mock';

/** espera os timers já marcados (eles disparam na ordem) e dois quadros de pintura */
export const assentar = (page: Page) =>
  page.evaluate(() => new Promise<void>(r => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => r())), 0)));

/** o que o dnd-kit diz ao leitor de tela */
export const anuncio = (page: Page) => page.locator('[id^="DndLiveRegion"]');

/** pega o cartão com espaço e espera o dnd-kit ficar pronto para as setas */
export async function pegar(page: Page, titulo: string) {
  const c = cartao(titulo);
  await page.getByRole('button', { name: `${c.codigo} ${titulo}`, exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(anuncio(page)).toContainText(`Pegou ${c.codigo}`);
  await assentar(page);
  return c;
}

/** uma seta, esperando o dnd-kit medir de novo antes da próxima */
export async function seta(page: Page, tecla: string) {
  await page.keyboard.press(tecla);
  await assentar(page);
}

/** pega o cartão, anda com as setas e solta, conferindo o anúncio do destino */
export async function moverPeloTeclado(page: Page, titulo: string, setas: string[], destino: RegExp) {
  const c = await pegar(page, titulo);
  for (const s of setas) await seta(page, s);
  await expect(anuncio(page)).toHaveText(destino);
  await page.keyboard.press('Space');
  await expect(anuncio(page)).toContainText(`${c.codigo} solto`);
  return c;
}
