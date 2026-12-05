/* Os quadros do plano: o de status (as colunas do SOMA) e o manual (o
   por sprint tem o arquivo dele). Arrastar pelo teclado é o caminho que o leitor de tela usa, e o
   mais estável para o teste. */

import type { Page } from '@playwright/test';
import { expect, test } from './base';
import { cartao } from './mock';

const coluna = (page: Page, nome: string) => page.getByRole('group', { name: nome, exact: true });
const cartaoNa = (page: Page, codigoETitulo: string) => page.getByRole('button', { name: codigoETitulo, exact: true });

/** pega o cartão com espaço, anda com as setas e solta com espaço, esperando o
    anúncio do leitor de tela a cada passo (o dnd-kit mede entre um e outro) */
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
/** o anúncio de estar sobre a coluna Fazendo (ou sobre um cartão dela) */
const sobreFazendo = () =>
  new RegExp(`sobre (Fazendo|${cartao('Eletrônica e sensores').codigo}|${cartao('Firmware de controle').codigo})\\.`);

test.beforeEach(async ({ page }) => {
  await page.goto('/#/p/EQUIO/quadro');
  await expect(coluna(page, 'Fazendo')).toBeVisible();
});

test('as colunas de status com os cartões do plano e o limite de WIP', async ({ page }) => {
  await expect(coluna(page, 'A fazer')).toContainText('Testes de bancada');
  await expect(coluna(page, 'Fazendo')).toContainText('Eletrônica e sensores');
  await expect(coluna(page, 'Fazendo')).toContainText('Firmware de controle');
  await expect(coluna(page, 'Concluída')).toContainText('Desenho mecânico');
  // o cabeçalho mostra o limite: 2 de 3
  await expect(page.locator('.qd-cabecas')).toContainText('2 de 3');
  await expect(page.getByText('14 cartões')).toBeVisible();
});

test('mover um cartão pelo teclado: espaço, seta, espaço', async ({ page, sim }) => {
  // a seta para a direita vai para a coluna vizinha, não para o cartão de cima
  const c = await moverPeloTeclado(page, 'Testes de bancada', ['ArrowRight'], sobreFazendo());
  const p = await sim.escrita('pj_quadro_mover');
  expect(p).toMatchObject({ atividade_id: c.id, para: 'fazendo' });
  expect(typeof p.ordem).toBe('number');
});

test('o aviso quando a coluna passa do limite', async ({ page, sim }) => {
  sim.responder('pj_quadro_mover', () => ({ status: 'ok', acima_do_limite: true, n: 4, wip: 3 }));
  await moverPeloTeclado(page, 'Montagem do protótipo', ['ArrowRight'], sobreFazendo());
  await expect(page.getByText('Fazendo passou do limite: 4 cartões para 3.')).toBeVisible();
});

test('a busca e o filtro do caminho crítico', async ({ page }) => {
  await page.getByRole('searchbox', { name: 'Buscar no quadro' }).fill('firmware');
  await expect(page.getByText('1 cartão', { exact: true })).toBeVisible();
  await expect(coluna(page, 'Fazendo')).toContainText('Firmware de controle');
  await expect(coluna(page, 'Fazendo')).not.toContainText('Eletrônica e sensores');

  await page.getByRole('searchbox', { name: 'Buscar no quadro' }).fill('');
  await page.getByRole('button', { name: 'Caminho crítico' }).click();
  await expect(coluna(page, 'Fazendo')).toContainText('Eletrônica e sensores');
  await expect(coluna(page, 'Fazendo')).not.toContainText('Firmware de controle');
});

test('abrir um cartão mostra a tarefa sem sair do quadro', async ({ page }) => {
  const c = cartao('Eletrônica e sensores');
  await cartaoNa(page, `${c.codigo} Eletrônica e sensores`).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo).toContainText('Eletrônica e sensores');
  await expect(dialogo).toContainText('Escolher o amplificador');
  await dialogo.getByRole('button', { name: 'Abrir a página' }).click();
  await expect(page).toHaveURL(new RegExp(`#/t/${c.codigo}$`));
});

test('o quadro manual, com as colunas próprias', async ({ page }) => {
  await page.getByRole('navigation', { name: 'Quadros do plano' }).getByRole('link', { name: 'Fluxo de entrega' }).click();
  for (const nome of ['A fazer', 'Em curso', 'Em revisão', 'Pronto']) await expect(coluna(page, nome)).toBeVisible();
});

test('Esc cancela o movimento e nada se grava', async ({ page, sim }) => {
  const c = cartao('Testes de bancada');
  const anuncio = page.locator('[id^="DndLiveRegion"]');
  await cartaoNa(page, `${c.codigo} Testes de bancada`).focus();
  await page.keyboard.press('Space');
  await expect(anuncio).toContainText(`Pegou ${c.codigo}`);
  await page.keyboard.press('ArrowRight');
  await expect(anuncio).toHaveText(sobreFazendo());
  await page.keyboard.press('Escape');
  await expect(anuncio).toContainText('Movimento cancelado');
  expect(sim.escritas('pj_quadro_mover')).toHaveLength(0);
  await expect(coluna(page, 'A fazer')).toContainText('Testes de bancada');
});
