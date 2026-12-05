/* O quadro por sprint do Équio: a sprint atual (S24, de 23/11 a 06/12) e
   as três seguintes, com até quatro cartões em cada. O cartão fica na
   sprint em que a tarefa começa; soltar em outra planeja a tarefa nela
   (como arrastar no Gantt: "não iniciar antes de" o começo da sprint),
   e o quadro recusa, dizendo por quê, o que as dependências não deixam. */

import type { Page } from '@playwright/test';
import { expect, test } from './base';
import { cartao } from './mock';

const coluna = (page: Page, nome: RegExp) => page.getByRole('group', { name: nome });
const cartaoNa = (page: Page, codigoETitulo: string) => page.getByRole('button', { name: codigoETitulo, exact: true });
const S24 = /^S24, Atual: 23\/11 a 06\/12$/;
const S25 = /^S25, 07\/12 a 20\/12$/;
const S26 = /^S26, 21\/12 a 03\/01$/;
const S27 = /^S27, 04\/01 a 17\/01$/;
const ADIANTE = /^Mais adiante, S28 em diante$/;

/** pega o cartão, anda com as setas e solta, esperando o leitor de tela a cada passo */
async function moverPeloTeclado(page: Page, titulo: string, setas: string[], destino: RegExp) {
  const c = cartao(titulo);
  const anuncio = page.locator('[id^="DndLiveRegion"]');
  await cartaoNa(page, `${c.codigo} ${titulo}`).focus();
  await page.keyboard.press('Space');
  await expect(anuncio).toContainText(`Pegou ${c.codigo}`);
  for (const s of setas) await page.keyboard.press(s);
  await expect(anuncio).toHaveText(destino);
  await page.keyboard.press('Space');
  await expect(anuncio).toContainText(`${c.codigo} solto`);
  return c;
}

test.beforeEach(async ({ page }) => {
  await page.goto('/#/p/EQUIO/quadro');
  await page.getByRole('navigation', { name: 'Quadros do plano' }).getByRole('link', { name: 'Sprints' }).click();
  await expect(coluna(page, S24)).toBeVisible();
});

test('a sprint atual e as próximas, cada cartão na sprint em que a tarefa começa', async ({ page }) => {
  // as que já começaram (e a atrasada) ficam na atual
  await expect(coluna(page, S24)).toContainText('Eletrônica e sensores');
  await expect(coluna(page, S24)).toContainText('Firmware de controle');
  await expect(coluna(page, S25)).toContainText('Montagem do protótipo');
  await expect(coluna(page, S25)).toContainText('Testes de bancada');
  await expect(coluna(page, S26)).toContainText('Solte aqui');
  await expect(coluna(page, S27)).toContainText('Ensaio com usuários');
  await expect(coluna(page, ADIANTE)).toContainText('Relatório de validação');
  // o que terminou antes da sprint atual sai do quadro
  await expect(page.getByText('Desenho mecânico')).toHaveCount(0);
  await expect(page.getByText('9 cartões')).toBeVisible();
  // o limite de cada sprint no cabeçalho, e o cartão com as sprints da tarefa
  await expect(page.locator('.qd-cabeca.atual')).toContainText('2 de 4');
  await expect(cartaoNa(page, `${cartao('Testes de bancada').codigo} Testes de bancada`)).toContainText('S25–S27');
});

test('soltar em outra sprint planeja a tarefa nela', async ({ page, sim }) => {
  const c = await moverPeloTeclado(page, 'Testes de bancada', ['ArrowRight'], /sobre S26\.$/);
  expect(await sim.escrita('pj_quadro_mover')).toMatchObject({ atividade_id: c.id, para: '26' });
  const linhas = (await sim.escrita('pj_itens_salvar')).itens as { id: string }[];
  expect(linhas).toContainEqual(expect.objectContaining({ id: c.id, restricao: 'snet', restricao_data: '2026-12-21', inicio: '2026-12-21' }));
  await expect(page.getByText(`${c.codigo} planejada na S26: não inicia antes de 21/12/26.`)).toBeVisible();
});

test('as dependências não deixam: o quadro diz por quê e nada se grava', async ({ page, sim }) => {
  const montagem = await moverPeloTeclado(page, 'Montagem do protótipo', ['ArrowLeft'], /sobre (S24, Atual|EQU-\d+)/);
  const eletronica = cartao('Eletrônica e sensores');
  await expect(page.getByText(`${montagem.codigo} não cabe na S24: só pode começar na S25. A dependência término-início de ${eletronica.codigo} Eletrônica e sensores.`))
    .toBeVisible();
  expect(sim.escritas('pj_quadro_mover')).toHaveLength(0);
  expect(sim.escritas('pj_itens_salvar')).toHaveLength(0);
  await expect(coluna(page, S25)).toContainText('Montagem do protótipo');
});

test('a tarefa que já começou fica na sprint atual', async ({ page, sim }) => {
  // duas setas: a S25 (ao passar por ela, o cartão já está na lista dela) e a S26, vazia
  const c = await moverPeloTeclado(page, 'Firmware de controle', ['ArrowRight', 'ArrowRight'], /sobre S26\.$/);
  await expect(page.getByText(`${c.codigo} já começou e fica na sprint atual.`, { exact: false })).toBeVisible();
  expect(sim.escritas('pj_quadro_mover')).toHaveLength(0);
});

test('a tarefa criada numa sprint é dela: começa nela e vai até o fim dela', async ({ page, sim }) => {
  await coluna(page, S26).getByRole('button', { name: 'Adicionar' }).click();
  await page.getByRole('textbox', { name: 'Título da nova tarefa' }).fill('Revisão do firmware');
  await page.keyboard.press('Enter');
  // a S26 tem o recesso de fim de ano: sobram 21 a 24/12
  expect(await sim.escrita('pj_item_criar')).toMatchObject({
    titulo: 'Revisão do firmware', inicio: '2026-12-21', prazo: '2026-12-24', duracao: 4, restricao: 'snet', restricao_data: '2026-12-21',
  });
});

test('configurar: quantas sprints à frente e o limite de cada uma', async ({ page, sim }) => {
  await page.getByRole('button', { name: 'Configurar' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Configurar o quadro' });
  await expect(dialogo.getByLabel('Sprints à frente')).toHaveText(/As próximas 3/);
  await dialogo.getByLabel('Sprints à frente').click();
  await page.getByRole('option', { name: 'As próximas 5' }).click();
  await dialogo.getByRole('spinbutton', { name: 'Limite de Cada sprint' }).fill('6');
  await dialogo.getByRole('button', { name: 'Salvar' }).click();
  expect(await sim.escrita('pj_quadro_salvar')).toMatchObject({ tipo: 'sprint', config: { sprints: 5, wip: { sprint: 6 } } });
});

test('nos outros quadros, o filtro pela sprint', async ({ page }) => {
  await page.getByRole('navigation', { name: 'Quadros do plano' }).getByRole('link', { name: 'Quadro', exact: true }).click();
  await page.getByLabel('Sprint', { exact: true }).click();
  await page.getByRole('option', { name: /Sprint atual/ }).click();
  // na S24: a eletrônica (até a S25) e o firmware, atrasado
  await expect(page.getByText('2 cartões')).toBeVisible();
  await page.getByLabel('Sprint', { exact: true }).click();
  await page.getByRole('option', { name: /Próxima sprint/ }).click();
  await expect(page.getByText('4 cartões')).toBeVisible();
  await expect(page.getByText('Firmware de controle')).toHaveCount(0);
});
