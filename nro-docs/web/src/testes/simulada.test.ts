import { describe, expect, it, beforeEach } from 'vitest';
import { PDFDocument } from '@cantoo/pdf-lib';
import { SimuladaApi } from '../api/simulada/SimuladaApi';

let api: SimuladaApi;
beforeEach(() => {
  api = new SimuladaApi(null, false);
});

describe('a ordem de mudança OM-0042, de ponta a ponta', () => {
  it('a Carla não aprova duas vezes; a Ana precisa da senha', async () => {
    await expect(api.aprovarOrdem('OM-0042', { comentario: '', senha: 'abcd' })).rejects.toThrow(/Não há aprovação sua pendente/);
    await api.trocarPessoa('ana');
    await expect(api.aprovarOrdem('OM-0042', { comentario: '', senha: '' })).rejects.toThrow(/senha do SOMA/);
  });

  it('aprovada por Qualidade e comitê, a Qualidade libera: letras novas valem e as antigas ficam substituídas', async () => {
    await api.trocarPessoa('ana');
    await expect(api.liberarOrdem('OM-0042', 'abcd')).rejects.toThrow(/faltam aprovações/);
    await api.aprovarOrdem('OM-0042', { comentario: 'Conferido.', senha: 'abcd' });
    await api.trocarPessoa('elisa');
    const o = await api.aprovarOrdem('OM-0042', { comentario: '', senha: 'abcd' });
    expect(o.aprovacoes.every(a => a.estado !== 'pendente')).toBe(true);
    expect(o.aprovacoes.find(a => a.funcao === 'comite')?.significado).toMatch(/comitê/);

    await expect(api.liberarOrdem('OM-0042', 'abcd')).rejects.toThrow(/Quem libera é a Qualidade/);
    await api.trocarPessoa('ana');
    const liberada = await api.liberarOrdem('OM-0042', 'abcd');
    expect(liberada.estado).toBe('liberada');

    const usrs = await api.item('NRO-PRO-004-2');
    expect(usrs.item.revisao).toBe('D');
    expect(usrs.item.emOrdem).toBeUndefined();
    expect(usrs.revisoes.find(r => r.letra === 'D')?.estado).toBe('vigente');
    expect(usrs.revisoes.find(r => r.letra === 'C')?.estado).toBe('substituido');
    expect(usrs.copias.find(c => c.revisao === 'C' && c.numero === 1)?.recolherDesde).toBe('2026-12-04');

    // a matriz continua noutra ordem, agora partindo da Rev. C
    const matriz = await api.item('NRO-PRO-006-2');
    expect(matriz.item.revisao).toBe('C');
    expect(matriz.item.emOrdem).toBe('OM-0045');
    const om45 = await api.ordem('OM-0045');
    expect(om45.itens[0]).toMatchObject({ de: 'C', para: 'D' });
    expect(om45.conflito?.texto).toMatch(/OM-0042 liberou a Rev. C/);

    // sai um aviso por documento, e a Carla precisa tomar ciência
    await api.trocarPessoa('carla');
    const avisos = await api.avisos();
    const doUsrs = avisos.find(a => a.item === 'NRO-PRO-004-2' && a.revisao === 'D');
    expect(doUsrs?.ciencia.find(c => c.pessoa === 'carla')?.em).toBeUndefined();
    const depois = await api.tomarCiencia(doUsrs!.id);
    expect(depois.ciencia.find(c => c.pessoa === 'carla')?.em).toBeTruthy();
  });

  it('devolver exige motivo e zera as aprovações', async () => {
    await api.trocarPessoa('ana');
    await expect(api.devolverOrdem('OM-0042', 'não')).rejects.toThrow(/Escreva o motivo/);
    const o = await api.devolverOrdem('OM-0042', 'Falta o caso de teste do limiar mínimo.');
    expect(o.estado).toBe('em-preparacao');
    expect(o.devolucao?.motivo).toBe('Falta o caso de teste do limiar mínimo.');
    expect(o.aprovacoes.every(a => a.estado === 'pendente' && !a.em)).toBe(true);
  });
});

describe('pedido de mudança', () => {
  it('ganha o próximo número e o rito sugerido', async () => {
    const p = await api.criarPedido({
      titulo: 'Aviso sonoro mais alto na bancada',
      item: 'NRO-PRO-004-2',
      itensJunto: [],
      problema: 'O aviso de disparo não se ouve com o ar-condicionado ligado.',
      origem: 'Melhoria',
      respostas: ['sim', 'nao', 'nao', 'nao'],
    });
    expect(p.codigo).toBe('PM-0122');
    expect(p.rito).toBe('critico');
    expect(p.estado).toBe('em-triagem');
  });
});

describe('cópia carimbada', () => {
  it('cópia controlada da vigente sai numerada, com folha de controle', async () => {
    const { emissao, pdf } = await api.emitir({ item: 'NRO-PRO-004-2', revisao: 'C', finalidade: 'controlada', destino: 'Bancada 1 do LABBIO', folhaDeControle: true });
    expect(emissao.numeroCopia).toBe(2);
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getSubject()).toContain(emissao.verificador);
    const v = await api.validar(emissao.verificador);
    expect(v?.estadoHoje).toBe('Vigente');
  });

  it('cópia controlada da proposta é recusada', async () => {
    await expect(api.emitir({ item: 'NRO-PRO-004-2', revisao: 'D', finalidade: 'controlada', destino: 'Bancada 2', folhaDeControle: false })).rejects.toThrow(/só da revisão vigente/);
  });
});

describe('mesa', () => {
  it('a Carla vê o aviso, a triagem e a revisão periódica; acompanha a OM-0042', async () => {
    const m = await api.mesa();
    expect(m.suaVez.map(s => s.tipo)).toEqual(expect.arrayContaining(['aviso', 'triagem', 'revisao-periodica']));
    const om = m.acompanhando.find(a => a.tipo === 'ordem' && a.ordem.codigo === 'OM-0042');
    expect(om && om.tipo === 'ordem' && om.resumo).toBe('Etapa 3 de 4. Faltam duas aprovações: Qualidade e comitê.');
  });

  it('a Ana vê a aprovação da OM-0042 e as cópias a recolher', async () => {
    await api.trocarPessoa('ana');
    const m = await api.mesa();
    expect(m.suaVez.some(s => s.tipo === 'aprovacao' && s.ordem.codigo === 'OM-0042')).toBe(true);
    expect(m.suaVez.some(s => s.tipo === 'recolher' && s.copias.length === 2)).toBe(true);
  });
});
