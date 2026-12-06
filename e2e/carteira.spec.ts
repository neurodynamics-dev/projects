/* A carteira: os planos da NeuroDynamics, cada um com a saúde e o resumo do
   cronograma, e o plano novo de um trabalho que ainda não tem. */

import type { Page } from '@playwright/test';
import { expect, test } from './base';

const linha = (page: Page, codigo: string) =>
  page.getByRole('row').filter({ has: page.getByRole('cell', { name: codigo, exact: true }) });

test('cada plano com a saúde, o progresso e o desvio da linha de base', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Carteira' })).toBeVisible();

  const equio = linha(page, 'EQUIO');
  await expect(equio).toContainText('Équio');
  await expect(equio).toContainText('Em risco');
  await expect(equio).toContainText('41%');
  // o desvio é em sprints, o mesmo da visão geral do plano: 4 dias úteis numa sprint de 10
  const desvio = equio.getByRole('cell').nth(7);
  await expect(desvio).toHaveText('+0,4 sprint');
  await expect(desvio).toHaveAttribute('title', '4 dias úteis depois da linha de base');
  // cada data com a sprint dela: o Équio vai da S20 à S32, e o fim desejado é na S33
  const datas = equio.getByRole('cell').filter({ hasText: /\d\d\/\d\d\/\d\d/ });
  await expect(datas).toHaveText([/^05\/10\/26\s*S20$/, /^22\/03\/27\s*S32$/, /^31\/03\/27\s*S33$/]);
  await expect(equio).toContainText('Protótipo funcional');

  await expect(linha(page, 'TRB-5')).toContainText('No prazo');
  await expect(linha(page, 'TRB-6').getByRole('button', { name: 'Criar plano' })).toBeVisible();
  await expect(page.getByText('3 itens')).toBeVisible();
});

test('a busca e a linha do tempo', async ({ page }) => {
  await page.goto('/#/');
  await page.getByPlaceholder('Buscar por código ou nome').fill('calima');
  await expect(page.getByText('1 item', { exact: true })).toBeVisible();
  await expect(linha(page, 'TRB-5')).toBeVisible();
  await expect(linha(page, 'EQUIO')).toHaveCount(0);

  await page.getByPlaceholder('Buscar por código ou nome').fill('');
  await page.getByRole('button', { name: 'Linha do tempo' }).click();
  await expect(page.getByRole('img', { name: 'Linha do tempo dos planos' })).toBeVisible();
  // a barra diz as sprints e as datas
  await expect(page.locator('.rm-linha').filter({ hasText: 'EQUIO' }).locator(':scope > title'))
    .toHaveText('EQUIO Équio: S20 a S32 (05/10/26 a 22/03/27); em risco');
});

test('abrir um plano pela linha da tabela', async ({ page }) => {
  await page.goto('/#/');
  await linha(page, 'EQUIO').click();
  await expect(page).toHaveURL(/#\/p\/EQUIO$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Équio' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Seções do plano' })).toBeVisible();
});

test('criar o plano de um trabalho que ainda não tem', async ({ page, sim }) => {
  await page.goto('/#/');
  await linha(page, 'TRB-6').getByRole('button', { name: 'Criar plano' }).click();
  expect(await sim.escrita('pj_plano_abrir')).toEqual({ codigo: 'TRB-6' });
  await expect(page).toHaveURL(/#\/p\/TRB-6\/gantt$/);
  await expect(page.getByText('O cronograma está vazio')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Primeira tarefa' })).toBeVisible();
});
