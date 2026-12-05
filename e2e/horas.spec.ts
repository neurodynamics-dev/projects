/* As horas: a folha semanal de quem trabalhou (o Bruno, na semana de
   30/11) e a aprovação pela gestão do plano, em lote, com o motivo ao
   recusar. As horas aprovadas são o custo real do valor agregado. */

import type { Page } from '@playwright/test';
import { expect, test } from './base';
import { cartao, demo, planoId } from './mock';

const linhaDaFolha = (page: Page, texto: string) => page.locator('.mh-folha tbody tr').filter({ hasText: texto });
const firmware = cartao('Firmware de controle');

test.describe('Minhas horas', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/horas');
    await expect(page.getByRole('heading', { level: 1, name: 'Minhas horas' })).toBeVisible();
    await expect(linhaDaFolha(page, 'Firmware de controle')).toBeVisible();
  });

  test('a semana de hoje, uma linha por tarefa, com os totais', async ({ page }) => {
    await expect(page.getByText('30 nov 2026 a 6 dez 2026')).toBeVisible();
    await expect(page.getByText('13 h na semana')).toBeVisible();
    await expect(page.locator('.mh-folha tbody tr')).toHaveCount(3);
    // 2,5 + 3,5 + 2 no firmware; o driver da IMU é de outro plano
    await expect(linhaDaFolha(page, 'Firmware de controle').locator('.mh-tot')).toHaveText('8');
    await expect(linhaDaFolha(page, 'Driver da IMU')).toContainText('TRB-5');
    await expect(linhaDaFolha(page, 'Sem tarefa')).toContainText('EQUIO');
    // o sábado ainda não chegou
    await expect(linhaDaFolha(page, 'Firmware de controle').getByRole('textbox', { name: 'Horas em sáb 05/12/2026' })).toBeDisabled();
  });

  test('digitar as horas de um dia lança e soma na semana', async ({ page, sim }) => {
    const cel = linhaDaFolha(page, 'Firmware de controle').getByRole('textbox', { name: 'Horas em sex 04/12/2026' });
    await cel.fill('4');
    await cel.press('Enter');
    expect(await sim.escrita('pj_horas_salvar')).toEqual({
      plano_id: planoId('EQUIO'), atividade_id: firmware.id, data: '2026-12-04', horas: 4, categoria: 'desenvolvimento',
    });
    await expect(page.getByText('17 h na semana')).toBeVisible();
    await expect(linhaDaFolha(page, 'Firmware de controle').locator('.mh-tot')).toHaveText('12');
  });

  test('corrigir um dia já lançado manda só o lançamento e as horas novas', async ({ page, sim }) => {
    const lancado = demo.tabelas.pj_horas.find(h => h.registro === 11 && h.data === '2026-11-30' && h.atividade_id === firmware.id)!;
    const cel = linhaDaFolha(page, 'Firmware de controle').getByRole('textbox', { name: 'Horas em seg 30/11/2026' });
    await expect(cel).toHaveValue('2,5');
    await cel.fill('3');
    await cel.press('Tab');
    expect(await sim.escrita('pj_horas_salvar')).toEqual({ id: lancado.id, horas: 3 });
    await expect(page.getByText('13,5 h na semana')).toBeVisible();
  });

  test('a semana passada: o aprovado fica travado e o recusado mostra o motivo', async ({ page }) => {
    await page.getByRole('button', { name: 'Semana anterior' }).click();
    await expect(page.getByText('23 nov 2026 a 29 nov 2026')).toBeVisible();
    const alerta = page.getByRole('alert').or(page.getByRole('status')).filter({ hasText: '1 lançamento recusado' });
    await expect(alerta).toContainText('23/11/2026: Neste dia o trabalho foi no driver da IMU: lance no TRB-5.');
    await expect(linhaDaFolha(page, 'Firmware de controle').getByRole('textbox', { name: 'Horas em ter 24/11/2026' })).toBeDisabled();
    await expect(linhaDaFolha(page, 'Firmware de controle').getByRole('textbox', { name: 'Horas em seg 23/11/2026' })).toBeEnabled();
    await page.getByRole('button', { name: 'Esta semana' }).click();
    await expect(page.getByText('13 h na semana')).toBeVisible();
  });
});

test.describe('a aprovação no plano', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/p/EQUIO/horas');
    await expect(page.getByRole('button', { name: 'A aprovar' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('quem gere vê o que está esperando; as próprias horas não se aprovam', async ({ page }) => {
    // 15 lançamentos enviados, 4 deles do próprio Bruno
    await expect(page.getByText(/^15 lançamentos, /)).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /^Selecionar \d/ })).toHaveCount(11);
    // o contador da seção é o que ele pode aprovar
    await expect(page.getByRole('navigation', { name: 'Seções do plano' }).getByTitle('11 lançamentos de horas para você aprovar')).toBeVisible();
  });

  test('aprovar em lote', async ({ page, sim }) => {
    await page.getByRole('checkbox', { name: 'Selecionar 04/12/26 de Hugo Reis' }).check();
    await page.getByRole('checkbox', { name: 'Selecionar 03/12/26 de Hugo Reis' }).check();
    const lote = page.getByRole('toolbar', { name: 'Ações nos selecionados' });
    await expect(lote).toContainText('2 selecionados');
    await lote.getByRole('button', { name: 'Aprovar' }).click();

    const p = await sim.escrita('pj_horas_decidir');
    expect(p).toMatchObject({ estado: 'aprovado', motivo: null });
    expect(p.ids).toHaveLength(2);
    await expect(page.getByText('2 lançamentos aprovados.')).toBeVisible();
    await expect(page.getByText(/^13 lançamentos, /)).toBeVisible();
    await expect(lote).toHaveCount(0);
  });

  test('recusar pede o motivo, que vai para quem lançou', async ({ page, sim }) => {
    await page.getByRole('checkbox', { name: 'Selecionar 03/12/26 de Mateus Cruz' }).check();
    await page.getByRole('toolbar', { name: 'Ações nos selecionados' }).getByRole('button', { name: 'Recusar' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Recusar 1 lançamento' });
    await expect(dialogo.getByRole('button', { name: 'Recusar' })).toBeDisabled();
    await dialogo.getByLabel('Motivo').fill('Lance na tarefa do firmware.');
    await dialogo.getByRole('button', { name: 'Recusar' }).click();

    expect(await sim.escrita('pj_horas_decidir')).toMatchObject({ estado: 'recusado', motivo: 'Lance na tarefa do firmware.' });
    await expect(page.getByText('Recusado: quem lançou foi avisado.')).toBeVisible();
    await page.getByRole('button', { name: 'Recusados' }).click();
    await expect(page.locator('.hr-motivo')).toContainText(['Motivo: Lance na tarefa do firmware.']);
  });

  test('selecionar todos pega só os dos outros', async ({ page }) => {
    await page.getByRole('checkbox', { name: 'Selecionar todos' }).check();
    await expect(page.getByRole('toolbar', { name: 'Ações nos selecionados' })).toContainText('11 selecionados');
  });
});
