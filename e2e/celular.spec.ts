/* No celular (Pixel 7): a barra lateral vira gaveta, puxada pela barra de
   topo, e nenhuma tela passa da largura (o que é largo, como o Gantt e as
   tabelas, rola dentro da própria caixa). */

import { expect, test } from './base';

const TELAS: [string, string][] = [
  ['carteira', '/#/'],
  ['minhas', '/#/minhas'],
  ['horas', '/#/horas'],
  ['carga', '/#/carga'],
  ['pessoa', '/#/pessoas/42'],
  ['configuracao', '/#/config'],
  ['plano', '/#/p/EQUIO'],
  ['cronograma', '/#/p/EQUIO/gantt'],
  ['quadro', '/#/p/EQUIO/quadro'],
  ['recursos', '/#/p/EQUIO/recursos'],
  ['horas-do-plano', '/#/p/EQUIO/horas'],
  ['riscos', '/#/p/EQUIO/riscos'],
  ['status', '/#/p/EQUIO/status'],
  ['ajustes', '/#/p/EQUIO/ajustes'],
  ['tarefa', '/#/t/EQU-7'],
];

test('a gaveta: abre pelo topo, navega e fecha sozinha', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Carteira' })).toBeVisible();
  // fechada, a lateral fica fora da tela e inerte: nem o teclado nem o leitor de tela chegam nela
  const lateral = page.locator('#lateral');
  await expect(lateral).toHaveJSProperty('inert', true);
  await expect(lateral).not.toBeInViewport();

  await page.getByRole('button', { name: 'Abrir o menu' }).click();
  await expect(page.getByRole('button', { name: 'Fechar o menu' })).toHaveAttribute('aria-expanded', 'true');
  await expect(lateral).toHaveJSProperty('inert', false);
  await expect(lateral).toBeInViewport();
  await lateral.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Minhas tarefas' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Minhas tarefas' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abrir o menu' })).toHaveAttribute('aria-expanded', 'false');
  await expect(lateral).toHaveJSProperty('inert', true);
});

test('o sino do topo mostra as novas e abre as notificações', async ({ page }) => {
  await page.goto('/#/');
  // a barra do alto é a mesma do SOMA, no celular e no computador
  const sino = page.getByRole('banner').getByRole('button', { name: 'Notificações, 6 novas' });
  await sino.click();
  await expect(page.getByRole('dialog', { name: 'Notificações' })).toBeVisible();
  await expect(sino).toHaveAttribute('aria-expanded', 'true');
});

test('marcar a lista de verificação com o dedo', async ({ page, sim }) => {
  await page.goto('/#/t/EQU-7');
  await page.locator('.tf-desc li', { hasText: 'Montar os quatro canais' }).getByRole('checkbox').tap();
  expect((await sim.escrita('atividade_editar')).descricao).toContain('- [x] Montar os quatro canais');
});

for (const [nome, url] of TELAS) {
  test(`${nome}: nada passa da largura da tela`, async ({ page }) => {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('[aria-busy="true"], .carregando')).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    // a largura do aparelho, não window.innerWidth: o Chrome do celular alarga a janela até caber o que transborda
    const tela = page.viewportSize()!.width;
    const largura = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(largura, `a página tem ${largura}px numa tela de ${tela}px`).toBeLessThanOrEqual(tela);
    // e o conteúdo começa na margem, sem o recuo do trilho da lateral (que no celular é gaveta)
    const esquerda = await page.getByRole('heading', { level: 1 }).evaluate(h => h.getBoundingClientRect().left);
    expect(esquerda).toBeLessThanOrEqual(20);
    if (process.env.E2E_TELAS) await page.screenshot({ path: `${process.env.E2E_TELAS}/celular-${nome}.png`, fullPage: true });
  });
}
