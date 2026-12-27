/* Entrar com a conta do SOMA: o mesmo e-mail e a mesma senha do portal,
   com a sessão guardada só para o Projects. */

import { expect, test } from './base';
import { demo, SENHA } from './mock';

test.describe('sem sessão', () => {
  test.use({ opcoes: { sessao: false } });

  const entrar = async (page: import('@playwright/test').Page, senha: string) => {
    await page.getByLabel('E-mail').fill(demo.usuario.email);
    await page.getByLabel('Senha').fill(senha);
    await page.getByRole('button', { name: 'Entrar' }).click();
  };

  test('entrar com a conta do SOMA abre a carteira', async ({ page }) => {
    await page.goto('/#/');
    await expect(page.getByRole('heading', { level: 1, name: 'Entrar' })).toBeVisible();
    // qual conta vale está no rótulo do campo, não numa frase à parte
    await expect(page.getByLabel('E-mail da conta SOMA')).toBeVisible();
    await entrar(page, SENHA);
    await expect(page.getByRole('heading', { level: 1, name: 'Carteira' })).toBeVisible();
    // a sessão fica guardada com a chave do Projects, não a do portal
    expect(await page.evaluate(() => !!localStorage.getItem('nd.projects.auth'))).toBe(true);
  });

  test('a senha errada avisa e não entra', async ({ page, sim }) => {
    sim.ignorar(/status of 400/);
    await page.goto('/#/');
    await entrar(page, 'errada');
    await expect(page.getByRole('alert')).toHaveText('E-mail ou senha não conferem.');
    await expect(page.getByRole('heading', { level: 1, name: 'Entrar' })).toBeVisible();
    await expect(page.getByLabel('Senha')).toHaveValue('errada');
  });

  test('o formulário vazio pede o e-mail e a senha', async ({ page }) => {
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('alert')).toHaveText('Preencha o e-mail e a senha.');
  });

  test('o link de uma tarefa, aberto sem sessão, chega à tarefa depois de entrar', async ({ page }) => {
    await page.goto('/#/t/EQU-7');
    await entrar(page, SENHA);
    await expect(page.getByRole('heading', { level: 1, name: 'Eletrônica e sensores', exact: true })).toBeVisible();
    await expect(page).toHaveURL(/#\/t\/EQU-7$/);
  });

  test('criar conta e trocar a senha ficam no portal', async ({ page }) => {
    await page.goto('/#/');
    for (const nome of ['Criar conta', 'Esqueci minha senha']) {
      const link = page.getByRole('link', { name: nome });
      await expect(link).toHaveAttribute('href', /^https:\/\/[^/]+\/$/);
      await expect(link).toHaveAttribute('target', '_blank');
    }
  });
});

test('sair da conta volta para o login e esquece a sessão', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Carteira' })).toBeVisible();
  // como no SOMA, sair fica no menu da conta, no alto à direita
  await page.getByRole('button', { name: /^Sua conta/ }).click();
  await page.getByRole('menuitem', { name: 'Sair da conta' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Entrar' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('nd.projects.auth'))).toBeNull();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
});
