/* Os recursos do Équio por sprint: a distribuição de FTE nas sprints do
   plano (S20 a S33) e a carga das pessoas, somando todos os planos, nas
   seis sprints a partir da atual. */

import type { Page } from '@playwright/test';
import { expect, test } from './base';

const linhaDe = (page: Page, nome: string) => page.getByRole('row').filter({ hasText: nome });

test.beforeEach(async ({ page }) => {
  await page.goto('/#/p/EQUIO/recursos');
});

test('a distribuição de FTE, sprint a sprint', async ({ page }) => {
  const tabela = page.getByRole('table', { name: 'FTE engajado por sprint' });
  await expect(tabela.getByRole('columnheader').nth(1)).toHaveText('S20 28/09');
  await expect(tabela.getByRole('columnheader').last()).toHaveText('S33 29/03');
  // o Hugo, meio período na eletrônica: de 26/10 a 18/12
  await expect(linhaDe(page, 'Hugo Reis').first().getByRole('cell')).toHaveText(['', '', '0,5', '0,5', '0,5', '0,5', '', '', '', '', '', '', '', '']);
  await expect(page.getByRole('row', { name: /^Total/ }).getByRole('cell').nth(3)).toHaveText('2');
  await linhaDe(page, 'Hugo Reis').first().getByRole('cell').nth(2).hover();
  await expect(page.getByRole('tooltip')).toContainText('Hugo Reis, S22 (26/10 a 08/11)');
  await expect(page.getByRole('tooltip')).toContainText('Engajado: 0,5 FTE');
});

test('a carga das pessoas, em FTE, somando todos os planos', async ({ page }) => {
  await page.getByRole('tab', { name: 'Carga das pessoas' }).click();
  const tabela = page.getByRole('table', { name: 'Carga por sprint (FTE alocado em todos os planos)' });
  await expect(tabela.getByRole('columnheader')).toHaveText(['Pessoa', 'S24 23/11', 'S25 07/12', 'S26 21/12', 'S27 04/01', 'S28 18/01', 'S29 01/02']);
  // o Bruno passa da capacidade na S24 e está de férias na S26
  const bruno = linhaDe(page, 'Bruno Tavares');
  await expect(bruno.getByRole('cell').first()).toHaveText('!0,6');
  await expect(bruno.getByRole('cell').nth(2)).toHaveText('aus.');
  await bruno.getByRole('cell').first().hover();
  const dica = page.getByRole('tooltip');
  await expect(dica).toContainText('Bruno Tavares, S24 (23/11 a 06/12)');
  await expect(dica).toContainText('neste plano');
  await page.getByRole('button', { name: '6 sprints depois' }).click();
  await expect(page.getByText('15 fev 2027 a 9 mai 2027')).toBeVisible();
});
