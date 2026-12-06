import { describe, expect, it } from 'vitest';
import { montarCarimbo, substitutaDe, type PedidoCarimbo } from '../dominio/carimbo';
import { etapaDaOrdem, prontaParaLiberar, resumoDaOrdem, vezDe } from '../dominio/ordem';
import { estadoEdicao, rotuloIteracao, semCheckin, semCheckout, semSubmissao } from '../dominio/edicao';
import {
  caminhoOneDrive,
  chavePessoa,
  nomeDoArquivo,
  nomeSeguro,
  pessoasDaLista,
  precisaDeTermo,
  situacaoDireitos,
  situacaoDoTermo,
  tagsDa,
  tamanhoArquivo,
  termoDaPessoa,
  tipoDoArquivo,
  ultimaSequencia,
  validadeDoTermo,
} from '../dominio/midia';
import { nomeDoTermo } from '../exportacao/texto';
import { compararLetras } from '../dominio/codigos';
import { porExtenso } from '../dominio/datas';
import type { Aprovacao, ArquivoMidia, AutorizacaoImagem, MidiaInfo, OrdemMudanca, Pessoa, Retratado, Revisao, SituacaoTermo } from '../dominio/tipos';

/* As regras que a tela e a API simulada dividem: o carimbo de cada
   natureza, a leitura da Change Order, o check-out e o lock do branch,
   e o padrão de nomes da mídia. */

const pedido: Omit<PedidoCarimbo, 'item' | 'revisao'> = {
  finalidade: 'consulta',
  pessoa: { nome: 'Ana Ribeiro' },
  em: '2026-12-04T09:10',
  verificador: 'Q3MV-2HCT-6KZD',
  controle: 'C7A7F30D',
};

const midia = (consentimento: MidiaInfo['consentimento']): MidiaInfo => ({
  tipo: 'foto',
  autor: 'bruno',
  local: 'LABBIO',
  capturadaEm: '2026-11-20',
  pessoas: consentimento === 'sem-pessoas' ? 0 : 1,
  consentimento,
  familia: 'cortex',
  usos: [],
});

describe('carimbo por natureza', () => {
  it('mídia com pessoas sem autorização: emissão bloqueada, inclusive para consulta', () => {
    const item = { codigo: 'MID-2026-0230', titulo: 'Sessão 14', natureza: 'midia' as const, classe: 'controlado' as const, estado: 'ativa' as const };
    const sem = montarCarimbo({ ...pedido, item: { ...item, midia: midia('sem-termo') }, revisao: null });
    expect(sem.bloqueio).toBe('Mídia com pessoas identificáveis sem autorização de uso de imagem: emissão bloqueada.');
    const com = montarCarimbo({ ...pedido, item: { ...item, midia: midia('valido') }, revisao: null });
    expect(com.bloqueio).toBeNull();
  });

  it('documento controlado sem revisão Released: marca DRAFT; cópia controlada bloqueada', () => {
    const item = { codigo: 'NRO-PUB-004', titulo: 'Guia do Docs', natureza: 'controlado' as const, classe: 'controlado' as const, estado: 'rascunho' as const };
    const c = montarCarimbo({ ...pedido, item, revisao: null });
    expect(c.diagonal).toBe('DRAFT');
    expect(c.situacao).toBe('Rascunho sem release: sem validade para execução.');
    expect(montarCarimbo({ ...pedido, finalidade: 'controlada', item, revisao: null }).bloqueio).toBe('Cópia controlada somente da revisão em vigor (Released).');
  });

  it('registro: valor de prova somente aprovado', () => {
    const reg = (estado: 'em-preenchimento' | 'aprovado' | 'anulado') =>
      montarCarimbo({ ...pedido, item: { codigo: 'NRO-PRO-003-15', titulo: 'Teste de bancada', natureza: 'registro', classe: 'controlado', estado }, revisao: null });
    expect(reg('aprovado').diagonal).toBeNull();
    expect(reg('aprovado').situacao).toBe('Registro aprovado (Approved).');
    expect(reg('em-preenchimento').diagonal).toBe('NOT APPROVED');
    expect(reg('anulado').diagonal).toBe('VOID');
    expect(reg('anulado').situacao).toBe('Registro anulado (Void): sem valor de prova.');
  });

  it('documento externo Superseded ou Withdrawn leva a marca', () => {
    const ext = (estado: 'em-uso' | 'substituida' | 'retirada') =>
      montarCarimbo({ ...pedido, item: { codigo: 'REF-0011', titulo: 'ISO 14971', natureza: 'externo', classe: 'controlado', estado }, revisao: null });
    expect(ext('em-uso').diagonal).toBeNull();
    expect(ext('substituida').diagonal).toBe('SUPERSEDED');
    expect(ext('retirada').diagonal).toBe('WITHDRAWN');
  });
});

describe('revisão substituta', () => {
  const rev = (letra: string, estado: Revisao['estado'], proposta = false): Revisao => ({ letra, estado, resumo: '', proposta, data: '2026-11-12' });
  // da mais nova para a mais antiga, como a API entrega
  const E = rev('E', 'em-revisao', true);
  const D = rev('D', 'vigente');
  const C = rev('C', 'substituido');
  const B = rev('B', 'substituido');
  const revisoes = [E, D, C, B];

  it('a substituta é a mais próxima já Released, nunca a proposta', () => {
    expect(substitutaDe(revisoes, C)).toBe(D);
    expect(substitutaDe(revisoes, B)).toBe(C);
  });

  it('revisão Released, ou nenhuma, sem substituta', () => {
    expect(substitutaDe(revisoes, D)).toBeNull();
    expect(substitutaDe(revisoes, null)).toBeNull();
    const soProposta = [rev('D', 'em-revisao', true), rev('C', 'substituido')];
    expect(substitutaDe(soProposta, soProposta[1]!)).toBeNull();
  });

  it('ordem das letras: depois de Z, AA', () => {
    expect(['AA', 'C', 'Z', 'B'].sort(compararLetras)).toEqual(['B', 'C', 'Z', 'AA']);
  });
});

const ap = (funcao: Aprovacao['funcao'], pessoa: string, estado: Aprovacao['estado'], tipo: Aprovacao['tipo'] = 'aprovacao'): Aprovacao => ({ funcao, pessoa, tipo, estado });
const ordem = (estado: OrdemMudanca['estado'], aprovacoes: Aprovacao[], extra: Partial<OrdemMudanca> = {}): OrdemMudanca => ({
  codigo: 'CO-0042',
  titulo: 'Confirmação da intenção em duas janelas',
  rito: 'critico',
  estado,
  dona: 'carla',
  abertaEm: '2026-11-20',
  origem: [],
  itens: [],
  impacto: [],
  aprovacoes,
  depois: [],
  eventos: [],
  ...extra,
});

describe('leitura da Change Order', () => {
  const parecer = ap('revisor', 'diego', 'favoravel', 'parecer');

  it('etapas: Draft, In Review, In Approval, Release', () => {
    expect(etapaDaOrdem(ordem('em-preparacao', []))).toBe(0);
    expect(etapaDaOrdem(ordem('em-revisao', [ap('revisor', 'diego', 'pendente', 'parecer')]))).toBe(1);
    expect(etapaDaOrdem(ordem('em-aprovacao', [parecer, ap('qualidade', 'ana', 'pendente')]))).toBe(2);
    expect(etapaDaOrdem(ordem('em-aprovacao', [parecer, ap('qualidade', 'ana', 'aprovou')]))).toBe(3);
    expect(etapaDaOrdem(ordem('liberada', [parecer]))).toBe(4);
  });

  it('release somente com todas as assinaturas', () => {
    expect(prontaParaLiberar(ordem('em-aprovacao', [parecer, ap('dona', 'carla', 'aprovou'), ap('comite', 'elisa', 'pendente')]))).toBe(false);
    expect(prontaParaLiberar(ordem('em-aprovacao', [parecer, ap('dona', 'carla', 'aprovou'), ap('comite', 'elisa', 'aprovou')]))).toBe(true);
    expect(prontaParaLiberar(ordem('em-revisao', [parecer]))).toBe(false);
  });

  it('assinatura pendente: parecer em In Review, aprovação em In Approval', () => {
    const naRevisao = ordem('em-revisao', [ap('revisor', 'diego', 'pendente', 'parecer'), ap('dona', 'carla', 'pendente')]);
    expect(vezDe(naRevisao, 'diego')?.funcao).toBe('revisor');
    expect(vezDe(naRevisao, 'carla')).toBeNull();
    const naAprovacao = ordem('em-aprovacao', [parecer, ap('dona', 'carla', 'pendente')]);
    expect(vezDe(naAprovacao, 'carla')?.funcao).toBe('dona');
    expect(vezDe(naAprovacao, 'diego')).toBeNull();
    expect(vezDe(naAprovacao, undefined)).toBeNull();
  });

  it('situação em uma frase, com as funções pendentes', () => {
    expect(resumoDaOrdem(ordem('em-aprovacao', [parecer, ap('dona', 'carla', 'aprovou'), ap('qualidade', 'ana', 'pendente'), ap('comite', 'elisa', 'pendente')]))).toBe(
      'In Approval. Aprovações pendentes: Qualidade e CCB.',
    );
    expect(resumoDaOrdem(ordem('em-aprovacao', [parecer, ap('comite', 'elisa', 'pendente')]))).toBe('In Approval. Aprovação pendente: CCB.');
    expect(resumoDaOrdem(ordem('em-aprovacao', [parecer, ap('comite', 'elisa', 'aprovou')]))).toBe('In Approval. Aprovações concluídas; release pendente.');
    expect(resumoDaOrdem(ordem('em-revisao', [ap('revisor', 'diego', 'pendente', 'parecer')]))).toBe('In Review. Parecer do Reviewer pendente.');
    expect(resumoDaOrdem(ordem('em-preparacao', []))).toBe('Draft. Cópias de trabalho em edição.');
    expect(resumoDaOrdem(ordem('em-preparacao', [], { lock: { motivo: 'qualidade', pessoa: 'ana', em: '2026-12-01T14:00' } }))).toBe('Draft. Branch em lock pela Qualidade.');
    expect(resumoDaOrdem(ordem('em-preparacao', [], { devolucao: { em: '2026-12-04T09:10', pessoa: 'ana', motivo: 'Caso de teste ausente.' } }))).toBe(
      'Draft. Devolvida em 04/12/2026, 09:10.',
    );
    expect(resumoDaOrdem(ordem('liberada', [], { liberadaEm: '2026-12-04T09:10' }))).toBe('Released em 04/12/2026, 09:10.');
  });
});

describe('check-out, check-in e lock do branch', () => {
  const nome = (id: string) => ({ carla: 'Carla Mendes', diego: 'Diego Santos', ana: 'Ana Ribeiro' })[id] ?? id;
  const autora: Pick<Pessoa, 'id' | 'funcoes'> = { id: 'carla', funcoes: ['escrita'] };
  const qualidade: Pick<Pessoa, 'id' | 'funcoes'> = { id: 'ana', funcoes: ['qualidade'] };
  const leitora: Pick<Pessoa, 'id' | 'funcoes'> = { id: 'elisa', funcoes: ['comite'] };
  const copia = (extra: Partial<Revisao> = {}): Revisao => ({
    letra: 'D',
    estado: 'rascunho',
    ordem: 'CO-0044',
    proposta: true,
    resumo: '',
    iteracoes: [{ n: 1, pessoa: 'diego', em: '2026-12-02T09:00', nota: 'Cópia de trabalho criada a partir da Rev. C.' }],
    ...extra,
  });
  const draft = ordem('em-preparacao', [], { codigo: 'CO-0044', dona: 'diego' });

  it('estado de edição da cópia de trabalho', () => {
    expect(estadoEdicao(undefined, draft)).toBe('somente-leitura');
    expect(estadoEdicao(copia(), draft)).toBe('disponivel');
    expect(estadoEdicao(copia({ checkout: { pessoa: 'diego', em: '2026-12-03T11:20' } }), draft)).toBe('checkout');
    expect(estadoEdicao(copia(), { ...draft, lock: { motivo: 'qualidade', pessoa: 'ana', em: '2026-12-03T12:00' } })).toBe('lock');
    expect(estadoEdicao(copia(), { ...draft, estado: 'em-revisao' })).toBe('lock');
    expect(estadoEdicao(copia(), { ...draft, estado: 'liberada' })).toBe('somente-leitura');
  });

  it('check-out: exclusivo, somente em Draft sem lock, por autor ou Owner', () => {
    expect(semCheckout(copia(), draft, autora, nome)).toBeNull();
    expect(semCheckout(copia(), draft, { id: 'diego', funcoes: ['revisao'] }, nome)).toBeNull();
    expect(semCheckout(copia(), draft, leitora, nome)).toBe('Check-out somente por autores (função de escrita) e pelo owner da CO.');
    expect(semCheckout(copia({ checkout: { pessoa: 'diego', em: '2026-12-03T11:20' } }), draft, autora, nome)).toBe('Checked out: Diego Santos.');
    expect(semCheckout(copia(), { ...draft, lock: { motivo: 'qualidade', pessoa: 'ana', em: '2026-12-03T12:00', nota: 'Auditoria interna.' } }, autora, nome)).toBe(
      'Branch em lock pela Qualidade: Auditoria interna.',
    );
    expect(semCheckout(copia(), { ...draft, estado: 'em-revisao', lock: { motivo: 'submissao', pessoa: 'diego', em: '2026-12-03T12:00' } }, autora, nome)).toBe(
      'Branch em lock: CO-0044 em In Review.',
    );
    expect(semCheckout(copia(), { ...draft, estado: 'liberada' }, autora, nome)).toBe('CO-0044 em Released: revisão somente leitura.');
    expect(semCheckout(undefined, draft, autora, nome)).toBe('Check-out somente de item afetado de Change Order.');
  });

  it('check-in pela pessoa do check-out; undo check-out também pela Qualidade (force undo)', () => {
    const aberta = copia({ checkout: { pessoa: 'carla', em: '2026-12-04T09:00' } });
    expect(semCheckin(aberta, autora)).toBeNull();
    expect(semCheckin(aberta, qualidade)).toBe('Check-in somente pela pessoa do check-out.');
    expect(semCheckin(aberta, qualidade, true)).toBeNull();
    expect(semCheckin(aberta, leitora, true)).toBe('Undo check-out pela pessoa do check-out ou pela Qualidade.');
    expect(semCheckin(copia(), autora)).toBe('Cópia de trabalho sem check-out.');
  });

  it('submissão: Owner, Draft sem lock, cópias com check-in e nenhuma em check-out', () => {
    const dona: Pick<Pessoa, 'id' | 'funcoes'> = { id: 'diego', funcoes: ['revisao', 'escrita'] };
    const comCheckin = copia({ iteracoes: [...copia().iteracoes!, { n: 2, pessoa: 'diego', em: '2026-12-03T10:00', nota: 'Seção 4 revista.' }] });
    const itens = (p: Revisao | undefined) => [{ codigo: 'NRO-PRO-016', proposta: p }];
    expect(semSubmissao(draft, itens(comCheckin), dona, nome)).toBeNull();
    expect(semSubmissao(draft, itens(comCheckin), autora, nome)).toBe('Submissão pelo owner da CO.');
    expect(semSubmissao({ ...draft, estado: 'em-revisao' }, itens(comCheckin), dona, nome)).toBe('Submissão somente de Change Order em Draft.');
    expect(semSubmissao({ ...draft, lock: { motivo: 'qualidade', pessoa: 'ana', em: '2026-12-03T12:00' } }, itens(comCheckin), dona, nome)).toBe(
      'Branch em lock pela Qualidade: submissão após o unlock.',
    );
    expect(semSubmissao(draft, itens(undefined), dona, nome)).toBe('NRO-PRO-016 sem cópia de trabalho no branch.');
    expect(semSubmissao(draft, itens({ ...comCheckin, checkout: { pessoa: 'carla', em: '2026-12-04T09:00' } }), dona, nome)).toBe(
      'NRO-PRO-016 checked out (Carla Mendes): check-in ou undo check-out antes da submissão.',
    );
    expect(semSubmissao(draft, itens(copia()), dona, nome)).toBe('NRO-PRO-016 sem check-in desde a criação da cópia de trabalho.');
  });

  it('iteração: letra proposta e número do último check-in', () => {
    expect(rotuloIteracao({ letra: 'D', iteracoes: [{ n: 1, pessoa: 'a', em: '', nota: '' }, { n: 2, pessoa: 'a', em: '', nota: '' }, { n: 3, pessoa: 'a', em: '', nota: '' }] })).toBe('D.3');
    expect(rotuloIteracao({ letra: 'C' })).toBe('C.1');
  });
});

describe('mídia: nomes, pasta no OneDrive e direitos de imagem', () => {
  it('nome da pasta sem os caracteres que o OneDrive recusa', () => {
    expect(nomeSeguro('Semana de ciência: LABBIO aberto')).toBe('Semana de ciência LABBIO aberto');
    expect(nomeSeguro('  Feira  "2026" / estande.  ')).toBe('Feira 2026 estande');
  });

  it('arquivo renomeado: nome da pasta, data e sequência de três dígitos', () => {
    expect(nomeDoArquivo('Oficina de neurociência na escola', '2026-09-24', 3, 'IMG_7716.JPEG')).toBe('Oficina de neurociência na escola 2026-09-24 003.jpg');
    expect(nomeDoArquivo('Retratos da equipe Nebula', '2026-10-08', 12, 'VID_20261008.MOV')).toBe('Retratos da equipe Nebula 2026-10-08 012.mov');
    expect(caminhoOneDrive('Retratos da equipe Nebula', '2026-10-08')).toBe('Mídia/2026/2026-10-08 Retratos da equipe Nebula');
  });

  it('upload novo continua a sequência da pasta', () => {
    const arq = (nome: string) => ({ nome }) as Pick<ArquivoMidia, 'nome'>;
    expect(ultimaSequencia([])).toBe(0);
    expect(ultimaSequencia([arq('Feira 2026-08-15 001.jpg'), arq('Feira 2026-08-15 014.mp4'), arq('Feira 2026-08-15 003.jpg')])).toBe(14);
    expect(ultimaSequencia([arq('IMG_0001.jpg')])).toBe(0);
  });

  it('somente foto e vídeo entram na pasta', () => {
    expect(tipoDoArquivo('IMG_0001.HEIC')).toBe('foto');
    expect(tipoDoArquivo('DSC_0001.NEF')).toBe('foto');
    expect(tipoDoArquivo('00012.MTS')).toBe('video');
    expect(tipoDoArquivo('qualquer', 'image/png')).toBe('foto');
    expect(tipoDoArquivo('notas.txt', 'text/plain')).toBeNull();
  });

  it('termo por pessoa: cinco anos a contar da assinatura, a vencer nos últimos 90 dias', () => {
    const assinado = (d: string) => ({ assinatura: { data: d, registradaPor: 'larissa', registradaEm: `${d}T18:00` } });
    expect(validadeDoTermo('2026-12-04')).toBe('2031-12-04');
    expect(validadeDoTermo('2028-02-29')).toBe('2033-02-28');
    expect(situacaoDoTermo({}, '2026-12-04')).toEqual({ situacao: 'aguardando' });
    expect(situacaoDoTermo(assinado('2023-05-15'), '2026-12-04')).toEqual({ situacao: 'valida', validaAte: '2028-05-15' });
    expect(situacaoDoTermo(assinado('2022-02-14'), '2026-12-04')).toEqual({ situacao: 'a-vencer', validaAte: '2027-02-14' });
    expect(situacaoDoTermo(assinado('2021-12-04'), '2026-12-04').situacao).toBe('a-vencer');
    expect(situacaoDoTermo(assinado('2021-08-30'), '2026-12-04')).toEqual({ situacao: 'vencida', validaAte: '2026-08-30' });
    const revogado = { ...assinado('2026-08-15'), revogacao: { data: '2026-11-10', nota: 'Pedido por e-mail.', registradaPor: 'larissa', registradaEm: '2026-11-10T16:05' } };
    expect(situacaoDoTermo(revogado, '2026-12-04')).toEqual({ situacao: 'revogada', validaAte: '2031-08-15' });
  });

  it('a pessoa pelo nome, sem acento nem caixa: o termo válido de validade mais longa; sem ele, o mais recente', () => {
    expect(chavePessoa('  Felipe   ARAÚJO ')).toBe('felipe araujo');
    expect(pessoasDaLista(['Ana Souza', ' ana  souza', '', 'Bruno  Lima'])).toEqual(['Ana Souza', 'Bruno Lima']);
    const t = (n: number, pessoa: string, situacao: SituacaoTermo, emitidaEm: string, validaAte?: string): Pick<AutorizacaoImagem, 'codigo' | 'pessoa' | 'situacao' | 'validaAte' | 'emitidaEm'> => ({
      codigo: `NRO-MKT-006-${n}`,
      pessoa,
      situacao,
      emitidaEm,
      ...(validaAte ? { validaAte } : {}),
    });
    const termos = [
      t(1, 'Ana Souza', 'vencida', '2021-01-10T10:00', '2026-01-12'),
      t(7, 'Ana Souza', 'aguardando', '2026-11-30T10:00'),
      t(3, 'Bruno Lima', 'valida', '2024-01-10T10:00', '2029-01-12'),
      t(5, 'Bruno Lima', 'a-vencer', '2022-01-10T10:00', '2027-01-12'),
    ];
    expect(termoDaPessoa('ana souza', termos)?.codigo).toBe('NRO-MKT-006-7');
    expect(termoDaPessoa('Bruno Lima', termos)?.codigo).toBe('NRO-MKT-006-3');
    expect(termoDaPessoa('Carla Mendes', termos)).toBeUndefined();
  });

  it('direitos da pasta: autorizado somente com termo válido de todas as pessoas listadas', () => {
    const r = (situacao?: SituacaoTermo): Pick<Retratado, 'termo'> => (situacao ? { termo: { codigo: 'NRO-MKT-006-1', situacao, verificador: '', controle: '' } } : {});
    expect(situacaoDireitos({ pessoas: false, retratados: [] })).toBe('sem-pessoas');
    expect(situacaoDireitos({ pessoas: true, retratados: [] })).toBe('pendente');
    expect(situacaoDireitos({ pessoas: true, retratados: [r('valida'), r('a-vencer')] })).toBe('autorizado');
    expect(situacaoDireitos({ pessoas: true, retratados: [r('valida'), r('aguardando')] })).toBe('pendente');
    expect(situacaoDireitos({ pessoas: true, retratados: [r('valida'), r()] })).toBe('pendente');
    expect(situacaoDireitos({ pessoas: true, retratados: [r('revogada')] })).toBe('pendente');
    // termo novo pela pasta: sem termo ou com o termo vencido
    expect([r(), r('vencida'), r('aguardando'), r('revogada'), r('valida'), r('a-vencer')].map(precisaDeTermo)).toEqual([true, true, false, false, false, false]);
  });

  it('tags da pasta, da mais usada para a menos usada', () => {
    const a = (tags: string[]) => ({ tags }) as ArquivoMidia;
    expect(tagsDa({ arquivos: [a(['Equipe', 'Abertura']), a(['Abertura']), a([])] })).toEqual([
      { tag: 'Abertura', n: 2 },
      { tag: 'Equipe', n: 1 },
    ]);
  });

  it('arquivo do termo no padrão do gerador; tamanho em unidades brasileiras', () => {
    expect(nomeDoTermo([{ codigo: 'NRO-MKT-006-21', pessoa: 'Ana Souza' }])).toBe('NRO-MKT-006-21 TERMO DE AUTORIZAÇÃO DE USO DE IMAGEM - Ana Souza.pdf');
    expect(nomeDoTermo([{ codigo: 'NRO-MKT-006-22' }])).toBe('NRO-MKT-006-22 TERMO DE AUTORIZAÇÃO DE USO DE IMAGEM.pdf');
    expect(nomeDoTermo([{ codigo: 'NRO-MKT-006-23' }, { codigo: 'NRO-MKT-006-21', pessoa: 'Ana Souza' }, { codigo: 'NRO-MKT-006-22' }])).toBe(
      'NRO-MKT-006-21 a NRO-MKT-006-23 TERMOS DE AUTORIZAÇÃO DE USO DE IMAGEM.pdf',
    );
    expect(tamanhoArquivo(900)).toBe('900 B');
    expect(tamanhoArquivo(15_000)).toBe('15 KB');
    expect(tamanhoArquivo(5_452_595)).toBe('5,2 MB');
  });
});

describe('datas por extenso', () => {
  it('dia da semana e mês em português', () => {
    expect(porExtenso('2026-12-04T09:10')).toBe('Sexta-feira, 4 de dezembro de 2026');
    expect(porExtenso('2027-01-01')).toBe('Sexta-feira, 1 de janeiro de 2027');
  });
});
