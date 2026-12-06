/* A carga da equipe: o mapa de calor de todos os planos, pessoa a pessoa,
   por sprint (o padrão, em FTE), por semana ou por mês (em horas), e a
   página de uma pessoa (Hugo Reis). Um FTE na sprint são as 40 horas da
   semana de tempo integral, vezes as duas semanas da sprint. */

import type { Page } from '@playwright/test';
import { expect, test } from './base';

const linhaDe = (page: Page, nome: string) => page.getByRole('row').filter({ has: page.getByRole('link', { name: nome }) });
const POR_SPRINT = 'Carga por sprint (FTE alocado em todos os planos)';

test.beforeEach(async ({ page }) => {
  await page.goto('/#/carga');
  await expect(page.getByRole('table', { name: POR_SPRINT })).toBeVisible();
});

test('as seis sprints a partir da atual, em FTE', async ({ page }) => {
  await expect(page.getByText('23 nov 2026 a 14 fev 2027')).toBeVisible();
  const tabela = page.getByRole('table', { name: POR_SPRINT });
  await expect(tabela.getByRole('columnheader')).toHaveText(['Pessoa', 'S24 23/11', 'S25 07/12', 'S26 21/12', 'S27 04/01', 'S28 18/01', 'S29 01/02']);
  // a Carla entra nos testes de bancada na S25; meio período (0,75 FTE) e mais na S27
  await expect(linhaDe(page, 'Carla Mendonça').getByRole('cell')).toHaveText(['', '0,15', '0,3', '0,73', '0,5', '0,4']);
  await expect(page.locator('.metricas')).toContainText('0,9 FTE de 5,8 FTE por sprint');
  await expect(page.locator('.metricas')).toContainText('4,9 FTE');
  await expect(page.getByRole('row', { name: /^Equipe/ })).toContainText('25%');
  // a dica: a sprint, a capacidade em FTE e em horas, e os planos
  await linhaDe(page, 'Hugo Reis').getByRole('cell').first().hover();
  const dica = page.getByRole('tooltip');
  await expect(dica).toContainText('Hugo Reis, S24 (23/11 a 06/12)');
  await expect(dica).toContainText('Capacidade: 0,5 FTE (40 h)');
  await expect(dica).toContainText('EQUIO: 0,5 FTE');
  await page.getByRole('button', { name: '6 sprints depois' }).click();
  await expect(page.getByText('15 fev 2027 a 9 mai 2027')).toBeVisible();
});

test('por semana, em horas: doze semanas a partir de hoje', async ({ page }) => {
  await page.getByRole('button', { name: 'Semanas' }).click();
  await expect(page.getByRole('table', { name: 'Carga por semana (horas alocadas em todos os planos)' })).toBeVisible();
  await expect(page.getByText('30 nov 2026 a 21 fev 2027')).toBeVisible();
  await expect(page.getByText('12 pessoas')).toBeVisible();
  await expect(page.locator('.metricas')).toContainText('414 h de 2.792 h');
  // os testes de bancada da Carla começam em 14/12; a semana do recesso fica vazia
  const carla = linhaDe(page, 'Carla Mendonça');
  await expect(carla.getByRole('cell')).toHaveText(['', '', '12', '24', '', '30', '28', '20', '20', '20', '12', '20']);
  // a semana de férias do Bruno aparece como ausência
  await expect(linhaDe(page, 'Bruno Tavares')).toContainText('aus.');
  await expect(page.getByRole('row', { name: /^Equipe/ })).toContainText('26%');
});

test('a dica de uma célula abre os planos da semana', async ({ page }) => {
  await page.getByRole('button', { name: 'Semanas' }).click();
  await linhaDe(page, 'Hugo Reis').getByRole('cell').first().hover();
  const dica = page.getByRole('tooltip');
  await expect(dica).toContainText('Hugo Reis, semana de 30/11/2026');
  await expect(dica).toContainText('Capacidade: 20 h');
  await expect(dica).toContainText('EQUIO: 20 h');
});

test('os filtros: busca, só com carga e os mais carregados primeiro', async ({ page }) => {
  await page.getByRole('searchbox', { name: 'Buscar pessoa' }).fill('hugo');
  await expect(page.getByText('1 pessoa', { exact: true })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Buscar pessoa' }).fill('');

  await page.getByRole('button', { name: 'Só com carga' }).click();
  await expect(page.getByText('6 pessoas')).toBeVisible();
  // o mais carregado é o que mais passa da capacidade: o Bruno, na S24
  await page.getByRole('button', { name: 'Mais carregados' }).click();
  await expect(page.locator('table.calor tbody tr').first()).toContainText('Bruno Tavares');
  await expect(linhaDe(page, 'Bruno Tavares').getByRole('cell').first()).toHaveText('!0,6');
});

test('por mês: seis meses a partir deste', async ({ page }) => {
  await page.getByRole('button', { name: 'Meses' }).click();
  const tabela = page.getByRole('table', { name: 'Carga por mês (horas alocadas em todos os planos)' });
  await expect(tabela).toBeVisible();
  await expect(page.getByText('1 dez 2026 a 31 mai 2027')).toBeVisible();
  await expect(tabela.getByRole('columnheader')).toHaveText(['Pessoa', 'dez 26', 'jan 27', 'fev 27', 'mar 27', 'abr 27', 'mai 27'], { ignoreCase: true });
  await expect(linhaDe(page, 'Carla Mendonça').getByRole('cell')).toHaveText(['36', '98', '72', '64', '', '']);
  await page.getByRole('button', { name: '6 meses depois' }).click();
  await expect(page.getByText('1 jun 2027 a 30 nov 2027')).toBeVisible();
  await page.getByRole('button', { name: 'Hoje' }).click();
  await expect(page.getByText('1 dez 2026 a 31 mai 2027')).toBeVisible();
});

test('a página de uma pessoa: a carga por plano, os engajamentos e as tarefas', async ({ page }) => {
  await linhaDe(page, 'Hugo Reis').getByRole('link', { name: 'Hugo Reis' }).click();
  await expect(page).toHaveURL(/#\/pessoas\/42$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Hugo Reis' })).toBeVisible();
  // por sprint: meio período no Équio até a eletrônica acabar, em 18/12
  const porPlano = page.getByRole('table', { name: 'Carga por plano (FTE alocado)' });
  await expect(porPlano.getByRole('row').filter({ hasText: 'EQUIO' }).getByRole('cell')).toHaveText(['0,5', '0,25', '', '', '', '']);
  // a capacidade desconta o Natal e o Ano-Novo (S26) e o Carnaval (S29)
  await expect(porPlano.getByRole('row', { name: /^Capacidade/ }).getByRole('cell')).toHaveText(['0,5', '0,5', '0,4', '0,5', '0,5', '0,4']);
  await expect(page.getByText('20 h por semana, 0,5 FTE')).toBeVisible();
  // por semana, em horas
  await page.getByRole('button', { name: 'Semanas' }).click();
  const porSemana = page.getByRole('table', { name: 'Carga por plano (horas alocadas)' });
  await expect(porSemana.getByRole('row').filter({ hasText: 'EQUIO' }).getByRole('cell')).toHaveText(['20', '14', '6', '', '', '', '', '', '', '', '', '']);
  await expect(porSemana.getByRole('row', { name: /^Capacidade/ })).toContainText('16');
  await expect(page.getByRole('row').filter({ hasText: 'Eletrônica' }).filter({ hasText: '0,5' })).toContainText('26/10/2026 a 18/12/2026');
  await expect(page.getByRole('link', { name: 'Eletrônica e sensores' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Montagem do protótipo' })).toBeVisible();
});
