/* A ida e volta de um plano: o JSON exportado do Équio entra no TRB-5 por
   Importar. A prévia acha as pessoas pelo registro que o arquivo traz, e
   o que se escolhe nela vale para as alocações, para os responsáveis e
   para o resto do plano (o RAID, os quadros, os engajamentos e a linha de
   base). Os engajamentos e a linha de base são de quem gere o plano: o
   Bruno gere o Équio e só edita o TRB-5. */

import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from './base';
import { planoId } from './mock';

type Item = { titulo: string; status: string; responsavel: number | null; pessoas: number[] };
type Carga = {
  plano_id: string; itens: Item[]; relacoes: unknown[]; alocacoes: { registro: number }[];
  riscos?: { titulo: string; responsavel: number | null; atividades: string[] }[];
  quadros?: { nome: string; tipo: string; config: unknown; colunas: { nome: string }[]; cartoes: { item: string; coluna: number }[] }[];
  engajamentos?: { registro: number }[];
  linha_base?: { numero: number; nome: string; itens: unknown[] };
};

// os ids do Équio nos dados de demonstração (e2e/dados/demo.json)
const ELETRONICA = '00000000-0000-4000-a000-000000000014';
const FIRMWARE = '00000000-0000-4000-a000-000000000017';

async function exportarEquio(page: Page) {
  await page.goto('/#/p/EQUIO/ajustes');
  await page.getByRole('button', { name: 'Exportar' }).click();
  const baixando = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Plano inteiro \(JSON\)/ }).click();
  const arquivo = await baixando;
  expect(arquivo.suggestedFilename()).toBe('EQUIO-plano.json');
  return readFileSync(await arquivo.path(), 'utf8');
}

const responder = (c: Carga) => ({
  status: 'ok', itens: c.itens.length, relacoes: c.relacoes.length, alocacoes: c.alocacoes.length, riscos: c.riscos?.length ?? 0,
  quadros: c.quadros?.length ?? 0, engajamentos: c.engajamentos?.length ?? 0, linha_base: c.linha_base ? 1 : null,
});

test('o JSON de um plano entra em outro, com as pessoas escolhidas na prévia', async ({ page, sim }) => {
  const texto = await exportarEquio(page);
  const json = JSON.parse(texto);
  expect(json).toMatchObject({ formato: 'nro.projects', versao: 1, plano: { codigo: 'EQUIO' } });
  expect(json.cronograma.tarefas).toHaveLength(17);
  expect(json.extras.riscos.map((r: { codigo: string }) => r.codigo)).toContain('RSK-2');
  // o por sprint leva o limite e o horizonte; no manual, cada cartão sai com a posição da coluna
  expect(json.extras.quadros[1]).toMatchObject({ nome: 'Sprints', tipo: 'sprint', config: { wip: { sprint: 4 }, sprints: 3 }, cartoes: [] });
  expect(json.extras.quadros[2]).toMatchObject({ nome: 'Fluxo de entrega', tipo: 'manual' });
  expect(json.extras.quadros[2].cartoes).toHaveLength(6);
  expect(json.extras.quadros[2].cartoes).toContainEqual(expect.objectContaining({ atividade_id: ELETRONICA, coluna: 1 }));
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

  // o resto do plano: o RAID e os quadros entram; engajamentos e linha de base, só quem gere
  await expect(previa.getByRole('checkbox', { name: 'RAID: 6 registros' })).toBeChecked();
  await expect(previa).toContainText('3 riscos, 1 problema, 1 premissa e 1 decisão.');
  await expect(previa.getByRole('checkbox', { name: 'Quadros: Quadro, Sprints, Fluxo de entrega' })).toBeChecked();
  await expect(previa).toContainText('Sprints e Fluxo de entrega são novos; Quadro recebe a configuração do arquivo.');
  await expect(previa.getByRole('checkbox', { name: 'Engajamentos: 6' })).toBeDisabled();
  await expect(previa.getByRole('checkbox', { name: 'Linha de base: Plano aprovado' })).toBeDisabled();
  await expect(previa.getByText('Só quem gere o plano importa isto.')).toHaveCount(2);
  await expect(previa).toContainText(/Ficam no arquivo, como histórico do plano de origem: 2 relatórios de status e \d+ lançamentos de horas\./);

  sim.responder('pj_importar', a => responder(a.p as Carga));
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
  // o RAID aponta as tarefas pelas chaves do arquivo; o que era do Hugo entra sem responsável
  expect(carga.riscos).toHaveLength(6);
  expect(carga.riscos!.map(r => r.responsavel)).toEqual([null, 4, 4, null, 17, 11]);
  expect(carga.riscos![0].atividades).toEqual([ELETRONICA, FIRMWARE]);
  expect(carga.quadros!.map(q => q.nome)).toEqual(['Quadro', 'Sprints', 'Fluxo de entrega']);
  expect(carga.quadros![0].config).toEqual({ wip: { fazendo: 3 } });
  expect(carga.quadros![1]).toMatchObject({ tipo: 'sprint', config: { wip: { sprint: 4 }, sprints: 3 }, colunas: [] });
  expect(carga.quadros![2].colunas.map(c => c.nome)).toEqual(['A fazer', 'Em curso', 'Em revisão', 'Pronto']);
  expect(carga.quadros![2].cartoes).toContainEqual(expect.objectContaining({ item: ELETRONICA, coluna: 1 }));
  expect(carga).not.toHaveProperty('engajamentos');
  expect(carga).not.toHaveProperty('linha_base');
  await expect(page.getByText(/^Importação concluída: 17 tarefas, \d+ dependências, \d+ alocações, 6 registros do RAID e 3 quadros\.$/)).toBeVisible();
});

test('quem gere o plano traz os engajamentos e a linha de base, e escolhe o que entra', async ({ page, sim }) => {
  const texto = await exportarEquio(page);
  // de volta ao próprio Équio, que o Bruno gere: as tarefas entram de novo, no fim da lista
  await page.locator('input[type=file]').setInputFiles({ name: 'EQUIO-plano.json', mimeType: 'application/json', buffer: Buffer.from(texto) });
  const previa = page.getByRole('dialog', { name: 'Importar EQUIO-plano.json' });
  await expect(previa).toContainText('O plano já tem 17 tarefas');
  // os quadros são os mesmos que o plano já tem, configurados: nada a trazer
  await expect(previa.getByRole('checkbox', { name: 'Quadros: Quadro, Sprints, Fluxo de entrega' })).toBeDisabled();
  await expect(previa).toContainText('Quadro, Sprints e Fluxo de entrega ficam de fora: o plano já tem iguais.');
  await expect(previa.getByRole('checkbox', { name: 'Engajamentos: 6' })).toBeChecked();
  await expect(previa).toContainText('Quem tiver o engajamento confirmado é avisado.');
  // a 0 está ocupada: a do arquivo entra como 1, e a ativa continua a 0
  await expect(previa.getByRole('checkbox', { name: 'Linha de base: Plano aprovado' })).toBeChecked();
  await expect(previa).toContainText('17 itens. Entra como a linha de base 1.');
  await previa.getByRole('checkbox', { name: 'RAID: 6 registros' }).uncheck();

  sim.responder('pj_importar', a => responder(a.p as Carga));
  await previa.getByRole('button', { name: 'Importar 17 tarefas' }).click();
  const carga = (await sim.escrita('pj_importar')) as Carga;
  expect(carga.plano_id).toBe(planoId('EQUIO'));
  expect(carga).not.toHaveProperty('riscos');
  expect(carga).not.toHaveProperty('quadros');
  expect(carga.engajamentos!.map(e => e.registro)).toEqual([4, 11, 42, 47, 17, 17]);
  expect(carga.linha_base).toMatchObject({ numero: 0, nome: 'Plano aprovado' });
  expect(carga.linha_base!.itens).toHaveLength(17);
  await expect(page.getByText(/^Importação concluída: 17 tarefas, \d+ dependências, \d+ alocações, 6 engajamentos e a linha de base 1\.$/)).toBeVisible();
});
