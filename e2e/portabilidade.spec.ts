/* A ida e volta de um plano: o JSON exportado do Équio entra no TRB-5 por
   Importar. A prévia acha as pessoas pelo registro que o arquivo traz, e
   o que se escolhe nela vale para as alocações e para os responsáveis. */

import { readFileSync } from 'node:fs';
import { expect, test } from './base';
import { planoId } from './mock';

type Item = { titulo: string; status: string; responsavel: number | null; pessoas: number[] };
type Carga = { plano_id: string; itens: Item[]; relacoes: unknown[]; alocacoes: { registro: number }[] };

test('o JSON de um plano entra em outro, com as pessoas escolhidas na prévia', async ({ page, sim }) => {
  await page.goto('/#/p/EQUIO/ajustes');
  await page.getByRole('button', { name: 'Exportar' }).click();
  const baixando = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Plano inteiro \(JSON\)/ }).click();
  const arquivo = await baixando;
  expect(arquivo.suggestedFilename()).toBe('EQUIO-plano.json');
  const texto = readFileSync(await arquivo.path(), 'utf8');
  const json = JSON.parse(texto);
  expect(json).toMatchObject({ formato: 'nro.projects', versao: 1, plano: { codigo: 'EQUIO' } });
  expect(json.cronograma.tarefas).toHaveLength(17);
  expect(json.extras.riscos.map((r: { codigo: string }) => r.codigo)).toContain('RSK-2');
  // as pessoas saem com o nome e o registro, e o e-mail fica no SOMA
  expect(json.cronograma.recursos.map((r: { nome: string }) => r.nome))
    .toEqual(['Ana Figueiredo', 'Bruno Tavares', 'Carla Mendonça', 'Hugo Reis', 'Mateus Cruz']);
  expect(json.cronograma.recursos.some((r: object) => 'email' in r)).toBe(false);

  await page.goto('/#/p/TRB-5/ajustes');
  await page.locator('input[type=file]').setInputFiles({ name: 'EQUIO-plano.json', mimeType: 'application/json', buffer: Buffer.from(texto) });
  const previa = page.getByRole('dialog', { name: 'Importar EQUIO-plano.json' });
  await expect(previa).toContainText('Projects (JSON)');
  await expect(previa).toContainText('11 tarefas, 3 fases, 3 marcos');
  // cada pessoa achada pelo registro; o Hugo fica de fora
  await expect(previa.getByLabel('Pessoa para Carla Mendonça')).toHaveText('Carla Mendonça');
  await expect(previa.getByLabel('Pessoa para Hugo Reis')).toHaveText('Hugo Reis');
  await previa.getByLabel('Pessoa para Hugo Reis').click();
  await page.getByRole('option', { name: 'Não associar' }).click();
  await expect(previa.getByLabel('Pessoa para Hugo Reis')).toHaveText('Não associar');

  sim.responder('pj_importar', a => {
    const c = a.p as Carga;
    return { status: 'ok', itens: c.itens.length, relacoes: c.relacoes.length, alocacoes: c.alocacoes.length };
  });
  await previa.getByRole('button', { name: 'Importar 17 tarefas' }).click();
  const carga = (await sim.escrita('pj_importar')) as Carga;
  expect(carga.plano_id).toBe(planoId('TRB-5'));
  expect(carga.itens).toHaveLength(17);
  const item = (titulo: string) => carga.itens.find(i => i.titulo === titulo)!;
  // os responsáveis voltam como estavam, menos o Hugo
  expect(item('Firmware de controle').responsavel).toBe(11);
  expect(item('Testes de bancada').responsavel).toBe(17);
  expect(item('Eletrônica e sensores').responsavel).not.toBe(42);
  expect(carga.itens.some(i => i.responsavel === 42 || i.pessoas.includes(42))).toBe(false);
  expect(carga.alocacoes.some(a => a.registro === 42)).toBe(false);
  // o status do quadro viaja junto
  expect(item('Ensaio com usuários').status).toBe('backlog');
  await expect(page.getByText(/^17 tarefas, \d+ dependências e \d+ alocações importadas\.$/)).toBeVisible();
});
