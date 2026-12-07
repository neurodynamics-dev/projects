/* A configuração do Projects. O Bruno, da equipe, só lê: a tela não está
   no menu dele, a taxa padrão não vem e os campos ficam travados. Quem é
   do PMO muda: cada campo é conferido antes de ir, só vai o que mudou, e o
   que o banco recusa aparece no próprio campo. */

import { expect, test } from './base';

test('quem é da equipe lê a configuração, sem a taxa padrão', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Carteira' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Configuração' })).toHaveCount(0);

  await page.goto('/#/config');
  await expect(page.getByRole('heading', { level: 1, name: 'Configuração' })).toBeVisible();
  await expect(page.getByText(/^Alterada em 04\/12\/2026,? 12:00, por Ana Figueiredo\.$/)).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Somente leitura' })).toContainText('A configuração é de admin, da liderança e do PMO.');
  await expect(page.getByLabel('Semana de 1 FTE (horas)')).toHaveValue('40');
  await expect(page.getByLabel('Semana de 1 FTE (horas)')).toBeDisabled();
  await expect(page.getByLabel('Capacidade padrão (horas)')).toHaveValue('20');
  await expect(page.getByRole('heading', { name: 'Custos' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Salvar' })).toHaveCount(0);
});

test('quem é do PMO muda a configuração, e o erro aparece no campo', async ({ page, sim }) => {
  Object.assign(sim.rpc.pj_config_ler, { pode_editar: true, ve_custos: true, taxa_padrao: 25 });
  await page.goto('/#/');
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Configuração' }).click();
  await expect(page).toHaveURL(/#\/config$/);
  const fte = page.getByLabel('Semana de 1 FTE (horas)');
  const dia = page.getByLabel('Dia de trabalho (horas)');
  const endereco = page.getByLabel('Endereço', { exact: true });
  const salvar = page.getByRole('button', { name: 'Salvar' });
  await expect(page.getByLabel('Taxa padrão (BRL por hora)')).toHaveValue('25,00');
  await expect(salvar).toBeDisabled();

  // conferido antes de ir: o dia de 1 FTE não passa da semana
  await fte.fill('6');
  await salvar.click();
  await expect(page.getByText('O dia não passa da semana de 1 FTE.')).toBeVisible();
  await expect(dia).toBeFocused();
  expect(sim.escritas('pj_config_salvar')).toHaveLength(0);

  // só vai o que mudou: a semana com vírgula, a moeda em maiúsculas, a taxa tirada
  await fte.fill('37,5');
  await expect(page.getByText(/0,5 FTE é 18,75 h por semana\.$/)).toBeVisible();
  await page.getByLabel('Moeda').fill('usd');
  await page.getByLabel('Taxa padrão (USD por hora)').fill('');
  await salvar.click();
  expect(await sim.escrita('pj_config_salvar')).toEqual({ horas_fte: 37.5, moeda: 'USD', taxa_padrao: null });
  await expect(page.getByText('Configuração salva.')).toBeVisible();
  await expect(page.getByText(/^Alterada em .+, por Bruno Tavares\.$/)).toBeVisible();
  await expect(fte).toHaveValue('37,5');
  await expect(page.getByLabel('Taxa padrão (USD por hora)')).toHaveValue('');
  await expect(salvar).toBeDisabled();

  // o que o banco recusa volta no campo
  await endereco.fill('https://projects.exemplo.dev?x=1');
  await salvar.click();
  await expect(page.getByText(/^Um endereço http:\/\/ ou https:\/\/, sem \? nem #/)).toBeVisible();
  sim.responder('pj_config_salvar', () => ({ status: 'invalido', campo: 'url_base' }));
  await endereco.fill('https://projects.exemplo.dev/');
  await salvar.click();
  await expect(page.getByText('Confira o endereço do app.')).toBeVisible();
  await expect(endereco).toBeFocused();
  expect(await sim.escrita('pj_config_salvar', 2)).toEqual({ url_base: 'https://projects.exemplo.dev' });
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(endereco).toHaveValue('https://projects.neurodynamics.dev');
  await expect(page.getByText('Confira o endereço do app.')).toHaveCount(0);
});
