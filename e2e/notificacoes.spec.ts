/* As notificações são as do SOMA: o sino mostra as novas, abrir uma marca
   como lida e leva à tarefa (o cartão do portal abre na página daqui) ou à
   tela do Projects que a notificação aponta. */

import { expect, test } from './base';

test.beforeEach(async ({ page }) => {
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Carteira' })).toBeVisible();
});

test('o sino conta as novas e o painel lista todas', async ({ page }) => {
  await page.getByRole('button', { name: 'Notificações, 6 novas' }).click();
  const painel = page.getByRole('dialog', { name: 'Notificações' });
  await expect(painel.getByRole('listitem')).toHaveCount(9);
  await expect(painel.getByRole('listitem').first()).toContainText('EQU-8 — Firmware de controle');
  await expect(painel.getByRole('listitem').first()).toContainText('Você foi mencionado em um comentário.');
  await page.keyboard.press('Escape');
  await expect(painel).toHaveCount(0);
});

test('abrir a menção de um cartão do portal leva à tarefa e marca como lida', async ({ page, sim }) => {
  await page.getByRole('button', { name: /^Notificações/ }).click();
  await page.getByRole('dialog', { name: 'Notificações' }).getByRole('button', { name: /^EQU-8 — Firmware de controle/ }).click();
  await expect(page).toHaveURL(/#\/t\/EQU-8$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Firmware de controle', exact: true })).toBeVisible();
  await expect.poll(() => sim.chamadas.filter(c => c.nome === 'notificacoes_marcar_lidas').map(c => c.args)).toEqual([{ p_ids: [77] }]);
  await expect(page.getByRole('button', { name: 'Notificações, 5 novas' })).toBeVisible();
});

test('a de horas recusadas abre a seção de horas do plano', async ({ page }) => {
  await page.getByRole('button', { name: /^Notificações/ }).click();
  await page.getByRole('dialog', { name: 'Notificações' }).getByRole('button', { name: /^EQUIO: horas recusadas/ }).click();
  await expect(page).toHaveURL(/#\/p\/EQUIO\/horas$/);
  await expect(page.getByRole('button', { name: 'A aprovar' })).toBeVisible();
});

test('marcar todas como lidas', async ({ page, sim }) => {
  await page.getByRole('button', { name: /^Notificações/ }).click();
  await page.getByRole('button', { name: 'Marcar todas como lidas' }).click();
  await expect.poll(() => sim.chamadas.find(c => c.nome === 'notificacoes_marcar_lidas')?.args).toEqual({ p_ids: [77, 72, 75, 79, 49, 48] });
  await expect(page.getByRole('button', { name: 'Notificações', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Marcar todas como lidas' })).toHaveCount(0);
});
