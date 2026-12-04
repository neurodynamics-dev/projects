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
  // o desvio é em dias úteis, o mesmo da visão geral do plano
  await expect(equio).toContainText('+4d');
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
