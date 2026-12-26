/* O acompanhamento por sprint, na visão geral. O Équio está na S24 (de
   23/11 a 06/12, a data de status é 04/12): entregou duas tarefas na S21
   e duas na S23, e tem sete abertas. A previsão pelo ritmo sorteia as
   entregas das sprints fechadas (S20 a S23) e fica ao lado da do
   cronograma. O TRB-5 vai por sprint, sem horas, e ainda não entregou
   nada: o valor agregado dele fica no prazo, em porcentagem do trabalho, e
   as pessoas das tarefas vão só em FTE. E o plano que deixa de lançar
   horas guarda as que já tem. A linguagem da casa não usa ponto médio: a
   sprint e a data vão separadas por vírgula. */

import type { Locator, Page } from '@playwright/test';
import { expect, test } from './base';
import { planoId } from './mock';

/** o valor (dd) de um rótulo (dt) numa ficha */
const valorDe = (onde: Locator, rotulo: string) => onde.locator('dt', { hasText: rotulo }).locator('xpath=following-sibling::dd[1]');
const painel = (page: Page, nome: string | RegExp) => page.getByRole('region', { name: nome });

test.describe('com horas (o Équio)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/p/EQUIO');
    await expect(painel(page, 'Sprint atual: S24')).toBeVisible();
  });

  test('a sprint atual: o que entregou e o que falta entregar até o fim dela', async ({ page }) => {
    const sprint = painel(page, 'Sprint atual: S24');
    await expect(sprint).toContainText('23/11 a 06/12, dia útil 10 de 10');
    const numero = (rotulo: string) => sprint.locator('.indice').filter({ hasText: rotulo });
    await expect(numero('Entregues')).toContainText('0');
    await expect(numero('A entregar')).toContainText('1 atrasada');
    await expect(numero('Em andamento')).toContainText('2');
    // o firmware terminava em 03/12 e não terminou; a eletrônica vai até a S25
    const aEntregar = sprint.getByRole('list');
    await expect(aEntregar.getByRole('listitem')).toHaveCount(1);
    await expect(aEntregar).toContainText('Firmware de controle');
    // na lista da NRO UI, quem responde fica embaixo do título e o prazo, no fim da linha
    await expect(aEntregar).toContainText('Bruno Tavares');
    await expect(aEntregar).toContainText('Atrasada: o término era 3 dez');
    await expect(sprint).toContainText('A próxima, S25, vai de 07/12 a 20/12 e tem 2 tarefas para começar.');
  });

  test('as entregas por sprint, com a média das fechadas, e a previsão pelo ritmo ao lado da do cronograma', async ({ page }) => {
    const ritmo = painel(page, 'Ritmo e previsão');
    await expect(ritmo).toContainText('7 tarefas abertas no plano');
    const grafico = ritmo.getByRole('group', { name: 'Entregas por sprint' });
    await expect(grafico.getByRole('img')).toHaveCount(5);
    await expect(grafico).toContainText('média 1');
    // a dica de cada sprint, no mouse e no teclado
    await grafico.getByRole('img', { name: /^S21,/ }).hover();
    await expect(page.getByRole('tooltip')).toHaveText(/S21, 12\/10 a 25\/10\s*2 entregas/);
    await grafico.getByRole('img', { name: /^S24,/ }).focus();
    await expect(page.getByRole('tooltip')).toContainText('0 entregas até agora');
    await expect(grafico.getByRole('img', { name: /^S24,/ })).toHaveAccessibleName('S24, 23/11 a 06/12: 0 entregas até agora (em andamento)');
    // e a tabela, a alternativa ao gráfico
    await ritmo.getByRole('button', { name: 'Ver tabela' }).click();
    const tabela = ritmo.getByRole('table');
    await expect(tabela.getByRole('row')).toHaveCount(7);
    await expect(tabela.getByRole('row', { name: /S23/ })).toContainText('09/11 a 22/11');
    await expect(tabela.getByRole('row', { name: /Média das sprints fechadas/ })).toContainText('1');

    await expect(valorDe(ritmo, 'Pelo cronograma')).toHaveText('S32, 22 mar 2027');
    await expect(valorDe(ritmo, 'Pelo ritmo das entregas')).toHaveText('S31 em metade das simulações; S34 com 85% de confiança');
    await expect(valorDe(ritmo, 'Fim desejado')).toHaveText('S33, 31 mar 2027');
    await expect(valorDe(ritmo, 'Linha de base')).toHaveText('S32, 16 mar 2027');
    await expect(ritmo).toContainText('as entregas de uma das sprints fechadas do gráfico (S20 a S23), até cobrir as 7 tarefas abertas');
  });

  test('o término previsto é uma sprint, e o desvio da linha de base também', async ({ page }) => {
    // cada número da visão geral é um widget da NRO UI, uma região com nome
    const termino = painel(page, 'Término previsto');
    await expect(termino.locator('.val')).toHaveText('S32');
    await expect(termino).toContainText('22 mar 2027');
    // 4 dias úteis numa sprint de 10
    await expect(termino.locator('[title]')).toHaveText('+0,4 sprint da linha de base');
    await expect(termino.locator('[title]')).toHaveAttribute('title', '4 dias úteis depois da linha de base');
    // os marcos, com a sprint de cada um
    await expect(page.locator('.lista-marcos li').first()).toContainText('S25');
  });

  test('com horas, o valor agregado inteiro; o SV(t) também em sprints', async ({ page }) => {
    const va = painel(page, 'Valor agregado');
    await expect(va).toContainText('em horas, na data de status');
    await expect(va.locator('.indice .rot')).toHaveText(['SPI', 'CPI', 'SPI(t)', 'TCPI']);
    await expect(valorDe(va, 'Realizado (AC)')).toHaveText('243 h');
    await expect(valorDe(va, 'SV(t)')).toHaveText('−1,5 sprint (−20,6 dias corridos)');
    await expect(valorDe(va, 'Término projetado pelo SPI(t)')).toHaveText('S38, 8 jun 2027');
    await expect(va.getByText('Curva S (horas acumuladas)')).toBeVisible();
    await expect(painel(page, 'Riscos e horas')).toContainText('Horas lançadas');
  });
});

test('sem horas (o TRB-5): o valor agregado fica no prazo, em porcentagem do trabalho planejado', async ({ page }) => {
  await page.goto('/#/p/TRB-5');
  await expect(painel(page, 'Sprint atual: S24')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Seções do plano' }).getByRole('link', { name: /Horas/ })).toHaveCount(0);

  const va = painel(page, 'Valor agregado');
  await expect(va).toContainText('pelo trabalho planejado, na data de status');
  await expect(va.locator('.indice .rot')).toHaveText(['SPI', 'SPI(t)']);
  await expect(valorDe(va, 'Planejado até hoje (PV)')).toHaveText('43% do trabalho');
  await expect(valorDe(va, 'Agregado (EV)')).toHaveText('16% do trabalho');
  await expect(valorDe(va, 'Variação de prazo (SV)')).toHaveText('-27 pontos percentuais');
  await expect(valorDe(va, 'SV(t)')).toHaveText(/^−0,7 sprint$/);
  await expect(va.getByText('Realizado (AC)')).toHaveCount(0);
  await expect(va.getByText('Curva S (% do trabalho planejado)')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Riscos', exact: true })).not.toContainText('Horas');

  // sem entrega nenhuma, sem gráfico; e com uma sprint fechada só, sem previsão pelo ritmo
  const ritmo = painel(page, 'Ritmo e previsão');
  await expect(ritmo).toContainText('Nenhuma tarefa entregue de S23 a S24');
  await expect(ritmo.getByRole('group', { name: 'Entregas por sprint' })).toHaveCount(0);
  await expect(valorDe(ritmo, 'Pelo ritmo das entregas')).toHaveText('Prever pelo ritmo pede 3 sprints fechadas desde o começo do plano; há 1.');
  await expect(valorDe(ritmo, 'Pelo cronograma')).toHaveText('S25, 18 dez');
});

test('as pessoas de uma tarefa: em FTE no plano por sprint, com o trabalho em horas no que lança horas', async ({ page }) => {
  const pessoasDe = async (codigo: string, tarefa: string) => {
    await page.goto(`/#/p/${codigo}/gantt`);
    await page.getByRole('row').filter({ hasText: tarefa }).first().click();
    await page.getByLabel('Cronograma: use as setas para escolher a tarefa').press('Enter');
    const detalhe = page.getByRole('complementary', { name: /^Detalhe de / });
    await detalhe.getByRole('tab', { name: 'Pessoas' }).click();
    return detalhe;
  };
  const trb5 = await pessoasDe('TRB-5', 'Testes de integração');
  await expect(trb5).toContainText('100% é tempo integral (1 FTE), 50% é meio período');
  await expect(trb5.getByRole('textbox', { name: /^Unidades de / })).toHaveCount(2);
  await expect(trb5.getByRole('textbox', { name: /^Trabalho de .* em horas$/ })).toHaveCount(0);

  const equio = await pessoasDe('EQUIO', 'Montagem do protótipo');
  await expect(equio).toContainText('o trabalho em horas, se preenchido, vence as unidades');
  await expect(equio.getByRole('textbox', { name: /^Trabalho de .* em horas$/ })).toHaveCount(2);
});

test('o plano que deixa de lançar horas guarda as que já tem, para consultar e aprovar', async ({ page, sim }) => {
  const id = planoId('EQUIO');
  (sim.rpc.pj_plano_dados[id].plano as { lanca_horas: boolean }).lanca_horas = false;
  sim.rpc.pj_carteira.find(e => e.codigo === 'EQUIO')!.lanca_horas = false;

  await page.goto('/#/p/EQUIO');
  // nenhum plano lança horas: Minhas horas sai do menu
  await expect(page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Carteira' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Minhas horas' })).toHaveCount(0);
  // o valor agregado vai pelo trabalho; a aba das horas fica enquanto houver o que aprovar
  await expect(painel(page, 'Valor agregado')).toContainText('pelo trabalho planejado');
  await page.getByRole('navigation', { name: 'Seções do plano' }).getByRole('link', { name: /Horas/ }).click();
  await expect(page.getByText('Este plano vai por sprint, sem horas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lançar horas' })).toHaveCount(0);

  // a folha da semana: o que já foi lançado aparece; dia vazio não recebe lançamento novo
  await page.goto('/#/horas');
  const firmware = page.locator('.mh-folha tbody tr').filter({ hasText: 'Firmware de controle' });
  const sexta = firmware.getByRole('textbox', { name: 'Horas em sex 04/12/2026' });
  await expect(sexta).toBeDisabled();
  await expect(sexta.locator('xpath=..')).toHaveAttribute('title', 'O plano vai por sprint, sem horas');
  await expect(page.getByRole('button', { name: 'Linha', exact: true })).toHaveCount(0);
});
