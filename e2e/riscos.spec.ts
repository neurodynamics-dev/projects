/* O RAID do Équio: riscos, problemas, premissas e decisões, a matriz de
   probabilidade e impacto e o atalho #/r/RSK-2 que as menções usam. */

import type { Page } from '@playwright/test';
import { expect, test } from './base';
import { planoId } from './mock';

const codigos = (page: Page) => page.locator('.rk .tabela tbody tr td.reg');

test.describe('o registro do plano', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/p/EQUIO/riscos');
    await expect(page.getByRole('figure', { name: 'Riscos abertos por probabilidade e impacto' })).toBeVisible();
  });

  test('os abertos, do mais exposto para o menos, e os contadores por tipo', async ({ page }) => {
    await expect(page.getByText('4 registros', { exact: true })).toBeVisible();
    // P × I: 3 × 5 = 15, 2 × 3 = 6; o problema e a premissa não têm probabilidade
    await expect(codigos(page)).toHaveText(['RSK-2', 'RSK-3', 'PRM-5', 'PRB-4']);
    await expect(page.locator('.rk .tabela tbody tr').first()).toContainText('Alto 15');
    await expect(page.getByRole('button', { name: /^Riscos abertos/ })).toContainText('2');
    await expect(page.getByRole('button', { name: /^Premissas abertas/ })).toContainText('1');
    await expect(page.getByRole('button', { name: /^Decisões registradas/ })).toContainText('1');

    // o risco que já ocorreu e a decisão aparecem com todos
    await page.getByRole('button', { name: 'Só abertos' }).click();
    await expect(page.getByText('6 registros', { exact: true })).toBeVisible();
    await expect(codigos(page)).toContainText(['RSK-1', 'DEC-6']);
  });

  test('a célula da matriz filtra a tabela', async ({ page }) => {
    await page.getByRole('button', { name: 'Possível, impacto muito alto: 1 risco (alto)' }).click();
    await expect(page.getByText('1 registro', { exact: true })).toBeVisible();
    await expect(codigos(page)).toHaveText(['RSK-2']);
    // a célula sem risco não se escolhe
    await expect(page.getByRole('button', { name: 'Quase certa, impacto muito alto: 0 riscos (alto)' })).toBeDisabled();
    await page.getByRole('button', { name: 'P3 × I5' }).click();
    await expect(page.getByText('4 registros', { exact: true })).toBeVisible();
  });

  test('um risco novo, com a exposição calculada', async ({ page, sim }) => {
    sim.responder('pj_risco_salvar', () => ({ status: 'ok', id: sim.novoId(), codigo: 'RSK-7' }));
    await page.getByRole('button', { name: 'Novo risco' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Novo risco' });
    await dialogo.getByLabel('Título').fill('A bateria sai de linha no fornecedor');
    await dialogo.getByLabel('Probabilidade').click();
    await page.getByRole('option', { name: '4 Provável' }).click();
    await dialogo.getByLabel('Impacto').click();
    await page.getByRole('option', { name: '3 Médio' }).click();
    await expect(dialogo.locator('.rk-exp')).toContainText('Médio 12');
    await dialogo.getByRole('button', { name: 'Salvar' }).click();

    expect(await sim.escrita('pj_risco_salvar')).toMatchObject({
      id: null, plano_id: planoId('EQUIO'), tipo: 'risco', titulo: 'A bateria sai de linha no fornecedor',
      probabilidade: 4, impacto: 3, status: 'aberto', atividades: [], mencionados: [],
    });
    await expect(page.getByText('RSK-7 criado.')).toBeVisible();
    await expect(dialogo).toHaveCount(0);
  });
});

test('o atalho de uma menção abre o item no plano dele', async ({ page }) => {
  await page.goto('/#/r/RSK-2');
  await expect(page).toHaveURL(/#\/p\/EQUIO\/riscos\/RSK-2$/);
  const dialogo = page.getByRole('dialog', { name: /RSK-2/ });
  await expect(dialogo).toContainText('Parecer do comitê de ética depois de janeiro');
  await expect(dialogo).toContainText('Alto: P3 × I5 = 15');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/p\/EQUIO\/riscos$/);
});

test('o atalho de um código que não existe', async ({ page }) => {
  await page.goto('/#/r/RSK-99');
  await expect(page.getByText('RSK-99 não encontrado')).toBeVisible();
});
