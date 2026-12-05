import { describe, expect, it, beforeEach } from 'vitest';
import { PDFDocument } from '@cantoo/pdf-lib';
import { comoHttp, SimuladaApi } from '../api/simulada/SimuladaApi';
import { DECLARACAO_COM_PESSOAS, DECLARACAO_SEM_PESSOAS } from '../dominio/midia';
import { propostaNaOrdem } from '../dominio/edicao';

let api: SimuladaApi;
beforeEach(() => {
  api = new SimuladaApi(null, false);
});

describe('Change Order CO-0042, de ponta a ponta', () => {
  it('assinatura somente com pendência da sessão e com a senha do SOMA', async () => {
    await expect(api.aprovarOrdem('CO-0042', { comentario: '', senha: 'abcd' })).rejects.toThrow('Nenhuma aprovação pendente de Carla Mendes na CO-0042.');
    await api.trocarPessoa('ana');
    await expect(api.aprovarOrdem('CO-0042', { comentario: '', senha: '' })).rejects.toThrow(/Senha do SOMA inválida/);
  });

  it('Qualidade e CCB aprovam, a Qualidade faz o release: revisões novas Released, anteriores Superseded', async () => {
    await api.trocarPessoa('ana');
    await expect(api.liberarOrdem('CO-0042', 'abcd')).rejects.toThrow('Aprovações pendentes: release bloqueado.');
    await api.aprovarOrdem('CO-0042', { comentario: 'Conferido.', senha: 'abcd' });
    await api.trocarPessoa('elisa');
    const o = await api.aprovarOrdem('CO-0042', { comentario: '', senha: 'abcd' });
    expect(o.aprovacoes.every(a => a.estado !== 'pendente')).toBe(true);
    expect(o.aprovacoes.find(a => a.funcao === 'comite')?.significado).toMatch(/^CCB:/);

    await expect(api.liberarOrdem('CO-0042', 'abcd')).rejects.toThrow('Release somente pela Qualidade.');
    await api.trocarPessoa('ana');
    const liberada = await api.liberarOrdem('CO-0042', 'abcd');
    expect(liberada.estado).toBe('liberada');
    expect(liberada.lock).toBeUndefined();

    const usrs = await api.item('NRO-PRO-004-2');
    expect(usrs.item.revisao).toBe('D');
    expect(usrs.item.emOrdem).toBeUndefined();
    expect(usrs.revisoes.find(r => r.letra === 'D')?.estado).toBe('vigente');
    expect(usrs.revisoes.find(r => r.letra === 'C')?.estado).toBe('substituido');
    expect(usrs.copias.find(c => c.revisao === 'C' && c.numero === 1)?.recolherDesde).toBe('2026-12-04');

    // a outra CO sobre a matriz passa a partir da Rev. C
    const matriz = await api.item('NRO-PRO-006-2');
    expect(matriz.item.revisao).toBe('C');
    expect(matriz.item.emOrdem).toBe('CO-0045');
    const co45 = await api.ordem('CO-0045');
    expect(co45.itens[0]).toMatchObject({ de: 'C', para: 'D' });
    expect(co45.conflito?.texto).toMatch(/^CO-0042: release da Rev\. C em 04\/12\/2026\./);

    // um aviso de revisão por documento; ciência pendente da Carla
    await api.trocarPessoa('carla');
    const avisos = await api.avisos();
    const doUsrs = avisos.find(a => a.item === 'NRO-PRO-004-2' && a.revisao === 'D');
    expect(doUsrs?.ciencia.find(c => c.pessoa === 'carla')?.em).toBeUndefined();
    const depois = await api.tomarCiencia(doUsrs!.id);
    expect(depois.ciencia.find(c => c.pessoa === 'carla')?.em).toBeTruthy();
  });

  it('devolução: motivo obrigatório, assinaturas zeradas e unlock do branch', async () => {
    await api.trocarPessoa('ana');
    await expect(api.devolverOrdem('CO-0042', 'não')).rejects.toThrow('Motivo da devolução: mínimo de 10 caracteres.');
    const o = await api.devolverOrdem('CO-0042', 'Caso de teste do limiar mínimo ausente.');
    expect(o.estado).toBe('em-preparacao');
    expect(o.devolucao?.motivo).toBe('Caso de teste do limiar mínimo ausente.');
    expect(o.aprovacoes.every(a => a.estado === 'pendente' && !a.em)).toBe(true);
    expect(o.lock).toBeUndefined();
    const usrs = await api.item('NRO-PRO-004-2');
    expect(propostaNaOrdem(usrs.revisoes, 'CO-0042')?.estado).toBe('rascunho');
  });
});

describe('check-out, check-in e lock no branch da CO-0044', () => {
  it('check-out exclusivo, check-in com iteração nova, force undo e lock da Qualidade', async () => {
    // a cópia de trabalho da NRO-PRO-016 está com o Diego
    await expect(api.checkout('NRO-PRO-016', 'CO-0044')).rejects.toThrow('Checked out: Diego Santos.');
    await expect(api.checkout('NRO-PRO-004-2', 'CO-0044')).rejects.toThrow('NRO-PRO-004-2 não é item afetado da CO-0044.');

    await api.checkout('NRO-PRO-021-2', 'CO-0044');
    let checklist = await api.item('NRO-PRO-021-2');
    expect(propostaNaOrdem(checklist.revisoes, 'CO-0044')?.checkout?.pessoa).toBe('carla');

    await expect(api.checkin('NRO-PRO-021-2', 'CO-0044', { nota: 'ok' })).rejects.toThrow('Nota do check-in: mínimo de seis caracteres.');
    await api.checkin('NRO-PRO-021-2', 'CO-0044', { nota: 'Verificação de impedância na seção 4.' });
    checklist = await api.item('NRO-PRO-021-2');
    const copia = propostaNaOrdem(checklist.revisoes, 'CO-0044')!;
    expect(copia.checkout).toBeUndefined();
    expect(copia.iteracoes?.map(i => i.n)).toEqual([1, 2]);
    expect(copia.iteracoes?.at(-1)).toMatchObject({ pessoa: 'carla', nota: 'Verificação de impedância na seção 4.' });

    // lock manual: somente pela Qualidade e sem check-out aberto
    await expect(api.lockOrdem('CO-0044', 'Auditoria interna em andamento.')).rejects.toThrow('Lock manual somente pela Qualidade.');
    await api.trocarPessoa('ana');
    await expect(api.lockOrdem('CO-0044', 'Auditoria interna em andamento.')).rejects.toThrow(
      'NRO-PRO-016 checked out (Diego Santos): check-in ou undo check-out antes do lock.',
    );
    await api.desfazerCheckout('NRO-PRO-016', 'CO-0044');
    const travada = await api.lockOrdem('CO-0044', 'Auditoria interna em andamento.');
    expect(travada.lock).toMatchObject({ motivo: 'qualidade', pessoa: 'ana', nota: 'Auditoria interna em andamento.' });
    expect(travada.eventos.some(e => /force undo/.test(e.texto))).toBe(true);

    await api.trocarPessoa('carla');
    await expect(api.checkout('NRO-PRO-021-2', 'CO-0044')).rejects.toThrow('Branch em lock pela Qualidade: Auditoria interna em andamento.');
    await api.trocarPessoa('ana');
    const solta = await api.unlockOrdem('CO-0044');
    expect(solta.lock).toBeUndefined();
    await api.trocarPessoa('carla');
    await api.checkout('NRO-PRO-021-2', 'CO-0044');
  });
});

describe('submissão da CO-0045', () => {
  it('lock da Qualidade, check-in obrigatório e lock de submissão até a devolução', async () => {
    await expect(api.submeterOrdem('CO-0045')).rejects.toThrow('Branch em lock pela Qualidade: submissão após o unlock.');
    await api.trocarPessoa('ana');
    await api.unlockOrdem('CO-0045');
    await api.trocarPessoa('carla');
    await expect(api.submeterOrdem('CO-0045')).rejects.toThrow('NRO-PRO-006-2 sem check-in desde a criação da cópia de trabalho.');

    await api.checkout('NRO-PRO-006-2', 'CO-0045');
    await expect(api.submeterOrdem('CO-0045')).rejects.toThrow(/NRO-PRO-006-2 checked out \(Carla Mendes\)/);
    await api.checkin('NRO-PRO-006-2', 'CO-0045', { nota: 'Escala de severidade com cinco níveis.' });
    const o = await api.submeterOrdem('CO-0045');
    expect(o.estado).toBe('em-revisao');
    expect(o.lock?.motivo).toBe('submissao');

    await expect(api.checkout('NRO-PRO-006-2', 'CO-0045')).rejects.toThrow('Branch em lock: CO-0045 em In Review.');
    await api.trocarPessoa('ana');
    await expect(api.unlockOrdem('CO-0045')).rejects.toThrow('Lock de submissão: unlock pela devolução da CO-0045 para Draft.');
    const devolvida = await api.devolverOrdem('CO-0045', 'Escala sem critério para o nível 5.');
    expect(devolvida.lock).toBeUndefined();
    expect(devolvida.estado).toBe('em-preparacao');
  });
});

describe('Change Request', () => {
  it('próximo número, workflow sugerido e Triage', async () => {
    const novo = {
      titulo: 'Aviso sonoro mais alto na bancada',
      item: 'NRO-PRO-004-2',
      itensJunto: [],
      problema: 'O aviso de disparo não se ouve com o ar-condicionado ligado.',
      origem: 'Melhoria',
      respostas: ['sim', 'nao', 'nao', 'nao'] as const,
    };
    await expect(api.criarPedido({ ...novo, respostas: [...novo.respostas], titulo: 'Aviso' })).rejects.toThrow('Título: mínimo de seis caracteres.');
    const p = await api.criarPedido({ ...novo, respostas: [...novo.respostas] });
    expect(p.codigo).toBe('CR-0123');
    expect(p.rito).toBe('critico');
    expect(p.estado).toBe('em-triagem');
  });
});

describe('cópia carimbada e validação', () => {
  it('cópia controlada da revisão Released: numerada, com folha de controle e códigos conferíveis', async () => {
    const { emissao, pdf } = await api.emitir({ item: 'NRO-PRO-004-2', revisao: 'C', finalidade: 'controlada', destino: 'Bancada 1 do LABBIO', folhaDeControle: true });
    expect(emissao.numeroCopia).toBe(2);
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getSubject()).toContain(emissao.verificador);
    const v = await api.validar(emissao.verificador);
    expect(v).toMatchObject({ situacao: 'Released', vale: true, controle: null });
    expect((await api.validar(emissao.verificador, emissao.controle))?.controle).toBe(true);
    expect((await api.validar(emissao.verificador, '00000000'))?.controle).toBe(false);
  });

  it('cópia controlada da revisão proposta: recusada', async () => {
    await expect(api.emitir({ item: 'NRO-PRO-004-2', revisao: 'D', finalidade: 'controlada', destino: 'Bancada 2', folhaDeControle: false })).rejects.toThrow(
      'Cópia controlada somente da revisão em vigor (Released).',
    );
  });
});

describe('Início', () => {
  it('Carla: ciência, triagem e revisão periódica; acompanha a CO-0042', async () => {
    const m = await api.mesa();
    expect(m.suaVez.map(s => s.tipo)).toEqual(expect.arrayContaining(['aviso', 'triagem', 'revisao-periodica']));
    const co = m.acompanhando.find(a => a.tipo === 'ordem' && a.ordem.codigo === 'CO-0042');
    expect(co && co.tipo === 'ordem' && co.resumo).toBe('In Approval. Aprovações pendentes: Qualidade e CCB.');
  });

  it('Ana: aprovação da CO-0042 e cópias a recolher', async () => {
    await api.trocarPessoa('ana');
    const m = await api.mesa();
    expect(m.suaVez.some(s => s.tipo === 'aprovacao' && s.ordem.codigo === 'CO-0042')).toBe(true);
    expect(m.suaVez.some(s => s.tipo === 'recolher' && s.copias.length === 2)).toBe(true);
  });
});

describe('mídia: pasta de evento', () => {
  const nova = { nome: 'Semana de ciência: LABBIO aberto', data: '2026-12-10', local: 'LABBIO', espaco: 'comunicacao', pessoas: true, declaracao: true };

  it('abertura: evento, data até 365 dias à frente, local e declaração de direitos de imagem', async () => {
    await expect(api.criarPasta({ ...nova, nome: 'Fei' })).rejects.toThrow('Evento: mínimo de quatro caracteres.');
    await expect(api.criarPasta({ ...nova, data: '2028-01-10' })).rejects.toThrow('Data do evento: no máximo 365 dias após a data atual.');
    await expect(api.criarPasta({ ...nova, local: ' ' })).rejects.toThrow('Local do evento obrigatório.');
    await expect(api.criarPasta({ ...nova, declaracao: false })).rejects.toThrow('Declaração de direitos de imagem obrigatória para abrir a pasta.');

    const p = await api.criarPasta(nova);
    expect(p.id).toBe('EVT-2026-0022');
    expect(p.nome).toBe('Semana de ciência LABBIO aberto');
    expect(p.onedrive).toBe('Mídia/2026/2026-12-10 Semana de ciência LABBIO aberto');
    expect(p.direitos).toMatchObject({ pessoas: true, situacao: 'pendente', assinados: 0, declaracao: { pessoa: 'carla', texto: DECLARACAO_COM_PESSOAS } });
    await expect(api.criarPasta(nova)).rejects.toThrow('Pasta já existente no OneDrive: Mídia/2026/2026-12-10 Semana de ciência LABBIO aberto.');
  });

  it('upload: renomeação no padrão da pasta, sequência contínua entre envios', async () => {
    const p = await api.criarPasta(nova);
    await expect(api.enviarArquivos(p.id, [])).rejects.toThrow('Nenhum arquivo de foto ou vídeo selecionado.');
    await api.enviarArquivos(p.id, [
      { original: 'IMG_0001.JPEG', tipo: 'foto', bytes: 4_800_000 },
      { original: 'IMG_0002.HEIC', tipo: 'foto', bytes: 3_100_000 },
      { original: 'VID_0003.MOV', tipo: 'video', bytes: 98_000_000 },
    ]);
    const depois = await api.enviarArquivos(p.id, [{ original: 'IMG_0099.jpg', tipo: 'foto', bytes: 5_000_000 }]);
    expect(depois.arquivos.map(a => a.nome)).toEqual([
      'Semana de ciência LABBIO aberto 2026-12-10 001.jpg',
      'Semana de ciência LABBIO aberto 2026-12-10 002.heic',
      'Semana de ciência LABBIO aberto 2026-12-10 003.mov',
      'Semana de ciência LABBIO aberto 2026-12-10 004.jpg',
    ]);
    expect(depois.arquivos[0]).toMatchObject({ original: 'IMG_0001.JPEG', enviadoPor: 'carla', tags: [] });
  });

  it('tags em grupo e por arquivo, sem duplicar', async () => {
    const p = await api.criarPasta(nova);
    const com = await api.enviarArquivos(p.id, [
      { original: 'a.jpg', tipo: 'foto', bytes: 1 },
      { original: 'b.jpg', tipo: 'foto', bytes: 1 },
      { original: 'c.mp4', tipo: 'video', bytes: 1 },
    ]);
    const ids = com.arquivos.map(a => a.id);
    await api.etiquetar(p.id, ids, { incluir: ['Abertura'] });
    await api.etiquetar(p.id, [ids[0]!], { incluir: ['abertura', '  Equipe   técnica '] });
    const r = await api.etiquetar(p.id, [ids[2]!], { remover: ['Abertura'] });
    expect(r.arquivos.map(a => a.tags)).toEqual([['Abertura', 'Equipe técnica'], ['Abertura'], []]);
    await expect(api.etiquetar(p.id, [], { incluir: ['X'] })).rejects.toThrow('Nenhum arquivo selecionado.');
    await expect(api.etiquetar(p.id, ids, { incluir: ['x'.repeat(41)] })).rejects.toThrow('Tag: máximo de 40 caracteres.');
  });

  it('termo NRO-MKT-006: registro controlado, uma folha por pessoa, conferível na validação', async () => {
    const p = await api.criarPasta(nova);
    await expect(api.emitirTermo(p.id, { participantes: [], vias: 0 })).rejects.toThrow('Termo: participantes ou vias em branco obrigatórios.');
    await expect(api.emitirTermo(p.id, { participantes: [], vias: 201 })).rejects.toThrow('Termo: máximo de 200 folhas por emissão.');
    const { pasta, pdf } = await api.emitirTermo(p.id, { participantes: [' Ana Souza ', 'Bruno  Lima', ''], vias: 3 });
    const t = pasta.direitos.termo!;
    expect(t.codigo).toBe('NRO-MKT-006-5');
    expect(t.participantes).toEqual(['Ana Souza', 'Bruno Lima']);
    expect(t.controle).toMatch(/^[0-9A-F]{8}$/);
    expect(pasta.direitos.situacao).toBe('pendente');

    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBe(5);
    expect(doc.getTitle()).toBe('NRO-MKT-006-5 Termo de autorização de uso de imagem, Semana de ciência LABBIO aberto');
    expect(doc.getSubject()).toBe(`Código verificador ${t.verificador}, código de controle ${t.controle}`);

    const v = await api.validar(t.verificador, t.controle);
    expect(v).toMatchObject({ controle: true, situacao: 'Autorização pendente', termo: { codigo: 'NRO-MKT-006-5', pasta: p.id, pessoas: 5, assinados: 0 } });

    await expect(api.registrarAssinados(p.id, 6)).rejects.toThrow('Termos assinados: de 0 a 5.');
    expect((await api.registrarAssinados(p.id, 4)).direitos.situacao).toBe('pendente');
    expect((await api.registrarAssinados(p.id, 5)).direitos.situacao).toBe('autorizado');
  });

  it('pasta sem pessoas identificáveis: uso liberado, termo não aplicável', async () => {
    const p = await api.criarPasta({ ...nova, nome: 'Protótipo C na bancada', pessoas: false });
    expect(p.direitos).toMatchObject({ situacao: 'sem-pessoas', declaracao: { texto: DECLARACAO_SEM_PESSOAS } });
    await expect(api.emitirTermo(p.id, { participantes: ['Ana Souza'], vias: 0 })).rejects.toThrow('Pasta sem pessoas identificáveis: termo não aplicável.');
  });
});

describe('respostas da demonstração como API HTTP', () => {
  it('cada resposta é uma cópia: alterar uma não muda o mundo nem as outras', async () => {
    const http = comoHttp(new SimuladaApi(null, false));
    const a = await http.pasta('EVT-2026-0014');
    a.nome = 'alterado';
    const b = await http.pasta('EVT-2026-0014');
    expect(b.nome).toBe('Oficina de neurociência na escola');
    expect(b).not.toBe(a);
    const n = b.arquivos.length;
    await http.enviarArquivos('EVT-2026-0014', [{ original: 'x.jpg', tipo: 'foto', bytes: 1 }]);
    expect(b.arquivos).toHaveLength(n);
    expect((await http.pasta('EVT-2026-0014')).arquivos).toHaveLength(n + 1);
  });
});
