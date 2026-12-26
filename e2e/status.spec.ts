/* Os relatórios de status do Équio, um por sprint: o de 06/11 (S22) e o
   de 27/11 (S24), cada um com o retrato da sprint dele. O rascunho do novo
   já vem com o que tem trabalho até o fim da próxima sprint (a S25), com a
   sprint de cada tarefa. */

import { readFileSync } from 'node:fs';
import type { Locator } from '@playwright/test';
import { expect, test } from './base';
import { cartao, planoId } from './mock';

const valorDe = (onde: Locator, rotulo: string) => onde.locator('dt', { hasText: rotulo }).locator('xpath=following-sibling::dd[1]');

test.beforeEach(async ({ page }) => {
  await page.goto('/#/p/EQUIO/status');
  await expect(page.getByRole('button', { name: 'Novo relatório' })).toBeVisible();
});

test('um relatório por sprint, com o retrato da sprint dele', async ({ page }) => {
  // a trilha da saúde, sprint a sprint
  await expect(page.getByRole('list', { name: 'Saúde nos últimos relatórios' }).getByRole('listitem')).toHaveText(['S22', 'S24']);
  // a sprint e a data com vírgula: a linguagem da casa não usa ponto médio
  const s24 = page.getByRole('article', { name: 'S24, 27 nov' });
  await expect(valorDe(s24, 'Entregues na S24')).toHaveText('0');
  await expect(valorDe(s24, 'A entregar na S24')).toHaveText('1');
  await expect(valorDe(s24, 'Término')).toHaveText('+0,4 sprint da linha de base');
  // o Équio lança horas: o CPI fica
  await expect(valorDe(s24, 'CPI')).toHaveText('0,92');
  const s22 = page.getByRole('article', { name: 'S22, 6 nov' });
  await expect(valorDe(s22, 'Entregues na S22')).toHaveText('0');
  await expect(valorDe(s22, 'Término')).toHaveText('Na linha de base');

  // o Markdown leva a sprint
  const baixando = page.waitForEvent('download');
  await s24.getByRole('button', { name: 'Baixar em Markdown' }).click();
  const arquivo = await baixando;
  expect(arquivo.suggestedFilename()).toBe('EQUIO-status-2026-11-27.md');
  const md = readFileSync(await arquivo.path(), 'utf8');
  expect(md).toContain('# EQUIO Équio: status da S24 (27/11/2026)');
  expect(md).toContain('| Entregues na S24 | 0 |');
  expect(md).toContain('| A entregar na S24 | 1 |');
  expect(md).toContain('| Término | +0,4 sprint da linha de base |');
});

test('o rascunho do novo relatório traz o que tem trabalho até o fim da próxima sprint', async ({ page, sim }) => {
  await page.getByRole('button', { name: 'Novo relatório' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Novo relatório de status' });
  await expect(dialogo).toContainText('Na S24, de 23/11 a 06/12.');
  const proximos = dialogo.getByRole('textbox', { name: 'Próximos passos' });
  const [eletronica, firmware, montagem, prototipo, bancada, ensaio] = ['Eletrônica e sensores', 'Firmware de controle', 'Montagem do protótipo',
    'Protótipo funcional', 'Testes de bancada', 'Ensaio com usuários'].map(t => cartao(t).codigo);
  await expect(proximos).toHaveValue([
    `- [ ] ${eletronica} Eletrônica e sensores (S25, até 08/12/2026)`,
    `- [ ] ${firmware} Firmware de controle (S24, até 03/12/2026)`,
    `- [ ] ${montagem} Montagem do protótipo (S25, até 16/12/2026)`,
    `- [ ] ${prototipo} Protótipo funcional (marco, S25, 16/12/2026)`,
    `- [ ] ${bancada} Testes de bancada (S27, até 14/01/2027)`,
  ].join('\n'));
  // o ensaio só começa na S27: fica para o relatório da próxima sprint
  await expect(proximos).not.toHaveValue(new RegExp(ensaio));

  await dialogo.getByRole('textbox', { name: 'Resumo' }).fill('A S24 fecha sem entregas: o firmware atrasou.');
  await dialogo.getByRole('button', { name: 'Publicar' }).click();
  expect(await sim.escrita('pj_status_salvar')).toMatchObject({
    plano_id: planoId('EQUIO'), data: '2026-12-04', resumo: 'A S24 fecha sem entregas: o firmware atrasou.',
    proximos: expect.stringContaining(`${prototipo} Protótipo funcional (marco, S25, 16/12/2026)`),
  });
});
