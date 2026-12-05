/* A página da tarefa: a descrição em Markdown, com a lista de verificação
   que se marca lendo, os comentários com menção e o histórico. A tarefa é
   a eletrônica do Équio, que o Bruno pode editar. */

import { expect, test } from './base';
import { cartao } from './mock';

const c = cartao('Eletrônica e sensores');

test.beforeEach(async ({ page }) => {
  await page.goto(`/#/t/${c.codigo}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Eletrônica e sensores', exact: true })).toBeVisible();
});

test('a descrição em Markdown, com as referências e a lista de verificação', async ({ page }) => {
  const desc = page.locator('.tf-desc');
  await expect(desc).toContainText('2 de 4');
  // os códigos viram links: a decisão e o risco do RAID
  await expect(desc.getByRole('link', { name: /DEC-6/ })).toBeVisible();
  await expect(desc.getByRole('link', { name: /RSK-1/ })).toBeVisible();
  // a menção é da pessoa, não só o texto
  await expect(desc.locator('.mencao', { hasText: 'Bruno Tavares' })).toBeVisible();
  await expect(desc.getByRole('checkbox', { name: 'Feita' })).toHaveCount(2);
  await expect(desc.getByRole('checkbox', { name: 'A fazer' })).toHaveCount(2);
});

test('marcar um item da lista grava a descrição inteira, com a caixa marcada', async ({ page, sim }) => {
  const item = page.locator('.tf-desc li', { hasText: 'Montar os quatro canais' });
  await item.getByRole('checkbox').check();
  const p = await sim.escrita('atividade_editar');
  expect(p.id).toBe(c.id);
  expect(p.descricao).toContain('- [x] Montar os quatro canais');
  // só aquela linha muda
  expect(p.descricao.replace('- [x] Montar os quatro canais', '- [ ] Montar os quatro canais')).toBe(c.descricao);
  await expect(page.locator('.tf-desc')).toContainText('3 de 4');
});

test('comentar mencionando alguém pela sugestão do @', async ({ page, sim }) => {
  const campo = page.getByRole('textbox', { name: 'Novo comentário' });
  await campo.click();
  await campo.pressSequentially('@Hug');
  await page.getByRole('listbox', { name: 'Pessoas' }).getByRole('option', { name: /Hugo Reis/ }).click();
  await expect(campo).toHaveValue('@Hugo Reis ');
  await campo.pressSequentially('o canal 3 já está soldado?');
  await expect(page.getByText('Avisa 1 pessoa')).toBeVisible();
  await page.getByRole('button', { name: 'Comentar', exact: true }).click();

  expect(await sim.escrita('atividade_comentar')).toEqual({
    atividade_id: c.id, corpo: '@Hugo Reis o canal 3 já está soldado?', mencionados: [42],
  });
  await expect(campo).toHaveValue('');
  const comentarios = page.locator('.tf-lista-coment > li');
  await expect(comentarios).toHaveCount(4);
  await expect(comentarios.last()).toContainText('o canal 3 já está soldado?');
  // o comentário é do Bruno: ele pode editar e excluir
  await expect(comentarios.last().getByRole('button', { name: 'Editar o comentário' })).toBeVisible();
});

test('o histórico, do mais novo para o mais antigo', async ({ page }) => {
  const hist = page.locator('.tf-hist');
  await expect(hist.getByRole('listitem').first()).toContainText('Hugo Reis comentou');
  await expect(hist).toContainText('mudou o prazo para 08/12/2026');
  await expect(hist).toContainText('moveu de A fazer para Fazendo');
  await hist.getByRole('button', { name: 'Ver tudo (10)' }).click();
  await expect(hist.getByRole('listitem').last()).toContainText('Bruno Tavares criou a tarefa');
});
