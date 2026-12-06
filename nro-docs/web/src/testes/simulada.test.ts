import { describe, expect, it, beforeEach } from 'vitest';
import { PDFDocument } from '@cantoo/pdf-lib';
import { comoHttp, SimuladaApi } from '../api/simulada/SimuladaApi';
import { DECLARACAO_COM_PESSOAS, DECLARACAO_SEM_PESSOAS, precisaDeTermo } from '../dominio/midia';
import type { NovaPasta } from '../api/DocsApi';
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

describe('mídia: pasta de mídia e termo de imagem por pessoa', () => {
  const nova: NovaPasta = {
    tipo: 'sessao',
    nome: 'Sessão de fotos: LABBIO aberto',
    data: '2026-12-10',
    local: 'LABBIO',
    espaco: 'comunicacao',
    pessoas: true,
    declaracao: true,
    retratados: [],
  };

  it('abertura: tipo, nome, data até 365 dias à frente, local e declaração de direitos de imagem', async () => {
    await expect(api.criarPasta({ ...nova, tipo: 'festa' as NovaPasta['tipo'] })).rejects.toThrow('Tipo da pasta obrigatório.');
    await expect(api.criarPasta({ ...nova, nome: 'Fei' })).rejects.toThrow('Nome: mínimo de quatro caracteres.');
    await expect(api.criarPasta({ ...nova, data: '2028-01-10' })).rejects.toThrow('Data: no máximo 365 dias após a data atual.');
    await expect(api.criarPasta({ ...nova, local: ' ' })).rejects.toThrow('Local obrigatório.');
    await expect(api.criarPasta({ ...nova, declaracao: false })).rejects.toThrow('Declaração de direitos de imagem obrigatória para abrir a pasta.');

    const p = await api.criarPasta(nova);
    expect(p.id).toBe('PAS-2026-0022');
    expect(p.tipo).toBe('sessao');
    expect(p.nome).toBe('Sessão de fotos LABBIO aberto');
    expect(p.onedrive).toBe('Mídia/2026/2026-12-10 Sessão de fotos LABBIO aberto');
    expect(p.direitos).toMatchObject({ pessoas: true, situacao: 'pendente', retratados: [], declaracao: { pessoa: 'carla', texto: DECLARACAO_COM_PESSOAS } });
    await expect(api.criarPasta(nova)).rejects.toThrow('Pasta já existente no OneDrive: Mídia/2026/2026-12-10 Sessão de fotos LABBIO aberto.');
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
      'Sessão de fotos LABBIO aberto 2026-12-10 001.jpg',
      'Sessão de fotos LABBIO aberto 2026-12-10 002.heic',
      'Sessão de fotos LABBIO aberto 2026-12-10 003.mov',
      'Sessão de fotos LABBIO aberto 2026-12-10 004.jpg',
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

  it('um termo por pessoa: quem já assinou não precisa de termo novo noutra pasta', async () => {
    const p = await api.criarPasta({
      ...nova,
      retratados: ['Carla Mendes', ' bruno  carvalho', 'Ana Souza', 'Marcos Vieira', 'Tiago Moreira', 'Lucas Fernandes', 'ana souza'],
    });
    expect(p.direitos.retratados.map(r => [r.nome, r.termo?.codigo ?? null, r.termo?.situacao ?? null])).toEqual([
      ['Carla Mendes', 'NRO-MKT-006-3', 'valida'],
      ['Bruno Carvalho', 'NRO-MKT-006-2', 'a-vencer'], // a grafia do cadastro
      ['Ana Souza', null, null],
      ['Marcos Vieira', 'NRO-MKT-006-1', 'vencida'],
      ['Tiago Moreira', 'NRO-MKT-006-11', 'aguardando'],
      ['Lucas Fernandes', 'NRO-MKT-006-13', 'revogada'],
    ]);
    expect(p.direitos.situacao).toBe('pendente');
    // pela pasta, termo novo só para quem não tem termo ou tem o termo vencido
    expect(p.direitos.retratados.filter(precisaDeTermo).map(r => r.nome)).toEqual(['Ana Souza', 'Marcos Vieira']);
  });

  it('termo NRO-MKT-006: um registro por folha, conferível na validação; a assinatura libera a pasta', async () => {
    await expect(api.emitirTermos({ pessoas: [], vias: 0 })).rejects.toThrow('Termos: pessoas ou vias em branco obrigatórias.');
    await expect(api.emitirTermos({ pessoas: [], vias: 201 })).rejects.toThrow('Termos: máximo de 200 folhas por emissão.');
    await expect(api.emitirTermos({ pessoas: ['Carla Mendes'], vias: 0 })).rejects.toThrow(
      'Carla Mendes: autorização válida até 15/05/2028, NRO-MKT-006-3. Termo novo a partir de 90 dias do vencimento.',
    );
    await expect(api.emitirTermos({ pessoas: ['tiago moreira'], vias: 0 })).rejects.toThrow('Tiago Moreira: termo NRO-MKT-006-11 aguardando assinatura.');

    const p = await api.criarPasta({ ...nova, retratados: ['Ana Souza', 'Carla Mendes'] });
    const { termos, pdf } = await api.emitirTermos({ pessoas: [' Ana  Souza ', 'Marcos Vieira', 'Bruno Carvalho'], vias: 2 });
    expect(termos.map(t => [t.codigo, t.pessoa ?? null, t.situacao])).toEqual([
      ['NRO-MKT-006-21', 'Ana Souza', 'aguardando'],
      ['NRO-MKT-006-22', 'Marcos Vieira', 'aguardando'],
      ['NRO-MKT-006-23', 'Bruno Carvalho', 'aguardando'],
      ['NRO-MKT-006-24', null, 'aguardando'],
      ['NRO-MKT-006-25', null, 'aguardando'],
    ]);
    expect(new Set(termos.map(t => t.verificador)).size).toBe(5);
    expect(termos.every(t => /^[0-9A-F]{8}$/.test(t.controle))).toBe(true);

    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBe(5);
    expect(doc.getTitle()).toBe('NRO-MKT-006-21 a NRO-MKT-006-25 Termos de autorização de uso de imagem');
    const um = await PDFDocument.load(await api.pdfDoTermo('NRO-MKT-006-21'));
    expect(um.getPageCount()).toBe(1);
    expect(um.getTitle()).toBe('NRO-MKT-006-21 Termo de autorização de uso de imagem, Ana Souza');
    expect(um.getSubject()).toBe(`Código verificador ${termos[0]!.verificador}, código de controle ${termos[0]!.controle}`);

    const v = await api.validar(termos[0]!.verificador, termos[0]!.controle);
    expect(v).toMatchObject({ controle: true, vale: false, situacao: 'Aguardando assinatura', termo: { codigo: 'NRO-MKT-006-21', pessoa: 'Ana Souza', situacao: 'aguardando' } });

    await expect(api.registrarAssinatura('NRO-MKT-006-21', { data: '2026-11-30' })).rejects.toThrow('Data da assinatura: a partir da emissão do termo, 04/12/2026.');
    await expect(api.registrarAssinatura('NRO-MKT-006-21', { data: '2026-12-05' })).rejects.toThrow('Data da assinatura: no máximo a data atual.');
    const a = await api.registrarAssinatura('NRO-MKT-006-21', { data: '2026-12-04' });
    expect(a).toMatchObject({ pessoa: 'Ana Souza', situacao: 'valida', validaAte: '2031-12-04', pastas: [p.id] });
    await expect(api.registrarAssinatura('NRO-MKT-006-21', { data: '2026-12-04' })).rejects.toThrow('NRO-MKT-006-21: assinatura já registrada, de 04/12/2026.');
    // Ana, com o termo novo, e Carla, com o termo de 2023: a pasta fica autorizada sem termo novo para Carla
    expect((await api.pasta(p.id)).direitos.situacao).toBe('autorizado');
    expect(await api.validar(a.verificador)).toMatchObject({ controle: null, vale: true, situacao: 'Autorização válida até 04/12/2031' });

    // via em branco: o nome chega com a assinatura; a folha continua a que foi emitida
    await expect(api.registrarAssinatura('NRO-MKT-006-24', { data: '2026-12-04' })).rejects.toThrow(
      'Via em branco: nome da pessoa retratada obrigatório, mínimo de três caracteres.',
    );
    const b = await api.registrarAssinatura('NRO-MKT-006-24', { data: '2026-12-04', pessoa: ' Joana  Dias ' });
    expect(b).toMatchObject({ pessoa: 'Joana Dias', emBranco: true, situacao: 'valida' });
    expect((await PDFDocument.load(await api.pdfDoTermo('NRO-MKT-006-24'))).getTitle()).toBe('NRO-MKT-006-24 Termo de autorização de uso de imagem');
  });

  it('revogação: o pedido da pessoa bloqueia o uso em todas as pastas', async () => {
    await expect(api.revogarAutorizacao('NRO-MKT-006-11', { data: '2026-12-04', nota: 'Pedido por e-mail à Comunicação.' })).rejects.toThrow(
      'NRO-MKT-006-11: revogação somente de termo assinado.',
    );
    await expect(api.revogarAutorizacao('NRO-MKT-006-3', { data: '2026-12-04', nota: 'Pedido.' })).rejects.toThrow('Registro do pedido: mínimo de dez caracteres.');
    expect((await api.pasta('PAS-2026-0017')).direitos.situacao).toBe('autorizado');
    const t = await api.revogarAutorizacao('NRO-MKT-006-3', { data: '2026-12-04', nota: 'Pedido por e-mail à Comunicação.' });
    expect(t).toMatchObject({ pessoa: 'Carla Mendes', situacao: 'revogada', pastas: ['PAS-2026-0017'] });
    expect((await api.pasta('PAS-2026-0017')).direitos.situacao).toBe('pendente');
    expect(await api.validar(t.verificador)).toMatchObject({ vale: false, situacao: 'Autorização revogada em 04/12/2026' });
    await expect(api.revogarAutorizacao('NRO-MKT-006-3', { data: '2026-12-04', nota: 'Pedido por e-mail à Comunicação.' })).rejects.toThrow(
      'NRO-MKT-006-3: revogação já registrada, em 04/12/2026.',
    );
  });

  it('pessoas da pasta: lista inteira, sem repetição; pasta sem pessoas não tem lista', async () => {
    const p = await api.criarPasta(nova);
    const r = await api.definirRetratados(p.id, ['Gabriela Lima', 'gabriela  lima', 'Henrique Souza']);
    expect(r.direitos.retratados.map(x => x.nome)).toEqual(['Gabriela Lima', 'Henrique Souza']);
    expect(r.direitos.situacao).toBe('autorizado');
    await expect(api.definirRetratados(p.id, ['Al'])).rejects.toThrow('Nome "Al": mínimo de três caracteres.');
    const sem = await api.criarPasta({ ...nova, nome: 'Protótipo C na bancada', pessoas: false, retratados: ['Ana Souza'] });
    expect(sem.direitos).toMatchObject({ situacao: 'sem-pessoas', retratados: [], declaracao: { texto: DECLARACAO_SEM_PESSOAS } });
    await expect(api.definirRetratados(sem.id, ['Ana Souza'])).rejects.toThrow('Pasta sem pessoas identificáveis: lista de pessoas não aplicável.');
  });

  it('a história em 04/12/2026: pastas e cadastro de autorizações', async () => {
    const pastas = await api.pastas();
    expect(pastas.map(p => [p.id, p.tipo, p.direitos.situacao])).toEqual([
      ['PAS-2026-0019', 'sessao', 'sem-pessoas'],
      ['PAS-2026-0017', 'sessao', 'autorizado'],
      ['PAS-2026-0014', 'evento', 'autorizado'],
      ['PAS-2026-0013', 'evento', 'pendente'],
      ['PAS-2026-0011', 'evento', 'pendente'],
    ]);
    const termos = await api.autorizacoes();
    expect(termos[0]?.codigo).toBe('NRO-MKT-006-20');
    const conta = (s: string) => termos.filter(t => t.situacao === s).length;
    expect([conta('valida'), conta('a-vencer'), conta('vencida'), conta('aguardando'), conta('revogada')]).toEqual([13, 1, 1, 4, 1]);
    // um termo, duas pastas
    expect(termos.find(t => t.pessoa === 'Larissa Costa')?.pastas).toEqual(['PAS-2026-0014', 'PAS-2026-0011']);
  });
});

describe('respostas da demonstração como API HTTP', () => {
  it('cada resposta é uma cópia: alterar uma não muda o mundo nem as outras', async () => {
    const http = comoHttp(new SimuladaApi(null, false));
    const a = await http.pasta('PAS-2026-0014');
    a.nome = 'alterado';
    const b = await http.pasta('PAS-2026-0014');
    expect(b.nome).toBe('Oficina de neurociência na escola');
    expect(b).not.toBe(a);
    const n = b.arquivos.length;
    await http.enviarArquivos('PAS-2026-0014', [{ original: 'x.jpg', tipo: 'foto', bytes: 1 }]);
    expect(b.arquivos).toHaveLength(n);
    expect((await http.pasta('PAS-2026-0014')).arquivos).toHaveLength(n + 1);
  });
});
