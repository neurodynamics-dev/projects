/* Todas as telas abrem, nos dois temas, sem erro no console. Com
   E2E_TELAS apontando uma pasta, cada uma vira uma captura nela, para a
   revisão visual:
     E2E_TELAS=/tmp/telas npx playwright test telas
   (fora de test-results, que o Playwright esvazia a cada rodada). */

import { expect, test } from './base';

const TELAS: [string, string, string][] = [
  ['carteira', '/#/', 'Carteira'],
  ['minhas-tarefas', '/#/minhas', 'Minhas tarefas'],
  ['minhas-horas', '/#/horas', 'Minhas horas'],
  ['carga', '/#/carga', 'Carga da equipe'],
  ['pessoa', '/#/pessoas/42', 'Hugo Reis'],
  ['configuracao', '/#/config', 'Configuração'],
  ['plano', '/#/p/EQUIO', 'Équio'],
  ['cronograma', '/#/p/EQUIO/gantt', 'Équio'],
  ['quadro', '/#/p/EQUIO/quadro', 'Équio'],
  ['recursos', '/#/p/EQUIO/recursos', 'Équio'],
  ['horas', '/#/p/EQUIO/horas', 'Équio'],
  ['riscos', '/#/p/EQUIO/riscos', 'Équio'],
  ['status', '/#/p/EQUIO/status', 'Équio'],
  ['ajustes', '/#/p/EQUIO/ajustes', 'Équio'],
  ['trabalho', '/#/p/TRB-5', 'Projeto Calima (firmware)'],
  ['tarefa', '/#/t/EQU-7', 'Eletrônica e sensores'],
];

for (const tema of ['escuro', 'claro'] as const) {
  test.describe(`tema ${tema}`, () => {
    test.use({ opcoes: { tema } });
    for (const [nome, url, titulo] of TELAS) {
      test(nome, async ({ page }) => {
        await page.goto(url);
        await expect(page.getByRole('heading', { level: 1, name: titulo, exact: true })).toBeVisible();
        await expect(page.locator('[aria-busy="true"], .carregando')).toHaveCount(0);
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        if (process.env.E2E_TELAS) await page.screenshot({ path: `${process.env.E2E_TELAS}/${tema}-${nome}.png`, fullPage: true });
      });
    }
  });
}
