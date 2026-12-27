/* A entrada única ligada (VITE_ENTRADA_UNICA=1): o Projects sem formulário
   próprio, com a sessão no cookie da casa. O build é feito aqui, à parte, e
   servido no endereço de verdade pelo próprio Playwright, sem rede: o cookie
   só existe em https e no domínio neurodynamics.dev. */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './base';

const P = 'https://projects.neurodynamics.dev', ENTRADA = 'https://membro.neurodynamics.dev/auth/entrar/';
const TIPO: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png' };
const pastas: Record<string, string> = {};
const fazer = (valor: string) => {
  const pasta = mkdtempSync(join(tmpdir(), 'projects-unica-'));
  execFileSync('npx', ['vite', 'build', '--logLevel', 'error', '--outDir', pasta, '--emptyOutDir'], { env: { ...process.env, VITE_ENTRADA_UNICA: valor }, stdio: 'inherit' });
  return pasta;
};

test.describe.configure({ mode: 'serial', timeout: 60_000 });
test.beforeAll(() => { for (const v of ['1', '0']) pastas[v] = fazer(v); });
test.afterAll(() => { for (const p of Object.values(pastas)) rmSync(p, { recursive: true, force: true }); });

async function servir(page: Page, valor: string) {
  await page.context().route(`${P}/**`, r => {
    const f = join(pastas[valor], new URL(r.request().url()).pathname.replace(/\/$/, '/index.html'));
    return existsSync(f) ? r.fulfill({ contentType: TIPO[extname(f)] ?? 'text/plain', body: readFileSync(f) }) : r.fulfill({ status: 404 });
  });
  await page.context().route(`${ENTRADA}**`, r => r.fulfill({ contentType: 'text/html', body: '<title>entrada</title>' }));
}
const cookies = async (page: Page) => (await page.context().cookies(P)).filter(c => /^__Secure-nro-sso\.\d$/.test(c.name));
const renovacao = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('nd.projects.auth') ?? '{}').refresh_token as string | undefined);
const naEntrada = async (page: Page) => { await page.waitForURL(`${ENTRADA}**`); return new URL(page.url()).searchParams; };

test.describe('sem sessão', () => {
  test.use({ opcoes: { sessao: false } });
  test('vai para a entrada, com o endereço da tarefa para voltar', async ({ page }) => {
    await servir(page, '1');
    await page.goto(`${P}/#/t/EQU-7`);
    expect((await naEntrada(page)).get('voltar')).toBe(`${P}/#/t/EQU-7`);
  });
  test('no localhost, onde o cookie não existe, o formulário daqui continua', async ({ page }) => {
    await page.goto('/#/');
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
  });
});

test('quem já estava dentro continua, com a sessão no cookie', async ({ page }) => {
  await servir(page, '1');
  await page.goto(`${P}/#/`);
  await expect(page.getByRole('heading', { level: 1, name: 'Carteira' })).toBeVisible();
  expect((await cookies(page)).length).toBeGreaterThan(0);
  // o que renova a sessão mora num lugar só: aqui fica o registro antigo, sem ele
  expect(await renovacao(page)).toBeFalsy();
});

test('sair vale para todas as plataformas deste navegador, e só dele', async ({ page }) => {
  await servir(page, '1');
  const saidas: string[] = [];
  page.on('request', r => { if (r.url().includes('/auth/v1/logout')) saidas.push(new URL(r.url()).searchParams.get('scope') ?? ''); });
  await page.goto(`${P}/#/`);
  await page.getByRole('button', { name: /^Sua conta/ }).click();
  await page.getByRole('menuitem', { name: 'Sair da conta' }).click();
  expect((await naEntrada(page)).get('motivo')).toBe('tchau');
  expect(await cookies(page)).toEqual([]);
  expect(saidas).toEqual(['local']);
});

test('saiu em outra plataforma: esta tela também vai para a entrada', async ({ page }) => {
  await servir(page, '1');
  await page.goto(`${P}/#/minhas`);
  await expect(page.getByRole('button', { name: /^Sua conta/ })).toBeVisible();
  await page.context().clearCookies();
  const q = await naEntrada(page);
  expect([q.get('motivo'), q.get('voltar')]).toEqual(['saiu', `${P}/#/minhas`]);
});

test('a volta: desligada de novo, ninguém é deslogado', async ({ page }) => {
  await servir(page, '1');
  await page.goto(`${P}/#/`);
  await expect(page.getByRole('heading', { level: 1, name: 'Carteira' })).toBeVisible();
  await page.context().unrouteAll();
  await servir(page, '0');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Carteira' })).toBeVisible();
  expect(await renovacao(page)).toBeTruthy();
});
