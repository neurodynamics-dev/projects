/* O cronograma: a tabela e o Gantt do Équio, como o Bruno (supervisor, que
   edita o plano) o vê numa sexta, 4/12/2026. */

import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect, test } from './base';
import { cartao } from './mock';

const linha = (page: Page, titulo: string) => page.getByRole('row').filter({ hasText: titulo });

test.beforeEach(async ({ page }) => {
  await page.goto('/#/p/EQUIO/gantt');
  await expect(page.getByRole('treegrid', { name: 'Estrutura analítica do plano' })).toBeVisible();
});

test('a tabela com a EAP, as datas, as predecessoras e o caminho crítico', async ({ page }) => {
  await expect(page.getByRole('treegrid').getByRole('row')).toHaveCount(17);
  const eletronica = linha(page, 'Eletrônica e sensores');
  await expect(eletronica).toContainText('2.2');
  await expect(eletronica).toContainText('30 d');
  await expect(eletronica).toContainText('26/10/26');
  await expect(eletronica).toContainText('08/12/26');
  await expect(eletronica).toHaveClass(/critica/);
  // o firmware começa oito dias úteis depois do início da eletrônica (início-início)
  await expect(linha(page, 'Firmware de controle')).toContainText('7II+8d');
  // e está atrasado: o término previsto já passou
  await expect(linha(page, 'Firmware de controle').getByRole('gridcell').filter({ hasText: '03/12/26' })).toHaveClass(/atrasada/);
  // a montagem espera o driver da IMU, que é de outro plano
  await expect(linha(page, 'Montagem do protótipo')).toContainText('T5-1');
});

test('mudar a duração recalcula as sucessoras e grava tudo de uma vez', async ({ page, sim }) => {
  await linha(page, 'Eletrônica e sensores').getByRole('gridcell').filter({ hasText: '30 d' }).dblclick();
  const campo = page.getByRole('textbox', { name: 'Duração em dias úteis' });
  await campo.fill('32');
  await campo.press('Enter');

  const p = await sim.escrita('pj_itens_salvar');
  const porId = new Map((p.itens as Record<string, unknown>[]).map(i => [i.id, i]));
  expect(p.plano_id).toBeTruthy();
  // a tarefa: dois dias úteis a mais (8/12 era uma terça)
  expect(porId.get(cartao('Eletrônica e sensores').id)).toMatchObject({ duracao: 32, inicio: '2026-10-26', prazo: '2026-12-10' });
  // as que vêm depois andam junto, pelo caminho crítico
  expect(porId.get(cartao('Montagem do protótipo').id)).toMatchObject({ inicio: '2026-12-11' });
  expect(porId.get(cartao('Protótipo funcional').id)).toBeTruthy();
  // o firmware só depende do início da eletrônica: as datas ficam, a folga cresce (3 para 5 dias)
  expect(porId.get(cartao('Firmware de controle').id)).toEqual({ id: cartao('Firmware de controle').id, folga_total: 5 });
});

test('os filtros: só os marcos, só as atrasadas', async ({ page }) => {
  await page.getByRole('button', { name: 'Filtro' }).click();
  await page.getByRole('option', { name: 'Só os marcos' }).click();
  const tabela = page.getByRole('treegrid');
  await expect(tabela).toContainText('Requisitos aprovados');
  await expect(tabela).toContainText('Protótipo funcional');
  await expect(tabela).toContainText('Entrega ao comitê');
  await expect(tabela).not.toContainText('Eletrônica e sensores');

  await page.getByRole('button', { name: 'Filtro' }).click();
  await page.getByRole('option', { name: 'Só as atrasadas' }).click();
  await expect(tabela).toContainText('Firmware de controle');
  await expect(tabela).not.toContainText('Testes de bancada');
});

test('o divisor entre a tabela e o gráfico anda pelo teclado e fica gravado', async ({ page }) => {
  const divisor = page.getByRole('separator', { name: 'Divisão entre a tabela e o gráfico' });
  const antes = Number(await divisor.getAttribute('aria-valuenow'));
  await divisor.focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(divisor).toHaveAttribute('aria-valuenow', String(antes - 48));
  expect(await page.evaluate(() => localStorage.getItem('nd.projects.divisao'))).toBe(String(antes - 48));
  await page.keyboard.press('End');
  expect(Number(await divisor.getAttribute('aria-valuenow'))).toBeGreaterThan(antes);
  // dois cliques voltam ao padrão
  await divisor.dblclick();
  await expect(divisor).toHaveAttribute('aria-valuenow', String(antes));
});

test('exportar para o MS Project', async ({ page }) => {
  await page.getByRole('button', { name: 'Exportar' }).click();
  const baixando = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /MS Project \(XML\)/ }).click();
  const arquivo = await baixando;
  expect(arquivo.suggestedFilename()).toMatch(/^EQUIO.*\.xml$/);
  const xml = readFileSync(await arquivo.path(), 'utf8');
  expect(xml).toContain('<Project xmlns="http://schemas.microsoft.com/project">');
  expect(xml).toContain('<Name>Eletrônica e sensores</Name>');
  // as dependências viajam com o tipo e a defasagem (início-início, 8 dias = 38400 décimos de minuto)
  expect(xml).toMatch(/<PredecessorLink>[\s\S]*?<Type>3<\/Type>[\s\S]*?<LinkLag>38400<\/LinkLag>/);
});
