import { describe, expect, it } from 'vitest';
import { montarCarimbo, substitutaDe, type PedidoCarimbo } from '../dominio/carimbo';
import { etapaDaOrdem, prontaParaLiberar, resumoDaOrdem, vezDe } from '../dominio/ordem';
import { compararLetras } from '../dominio/codigos';
import { porExtenso } from '../dominio/datas';
import type { Aprovacao, MidiaInfo, OrdemMudanca, Revisao } from '../dominio/tipos';

/* As regras que a tela e a API simulada dividem: o carimbo de cada
   natureza e a leitura da ordem de mudança (etapa, vez, resumo). */

const pedido: Omit<PedidoCarimbo, 'item' | 'revisao'> = {
  finalidade: 'consulta',
  pessoa: { nome: 'Ana Ribeiro' },
  em: '2026-12-04T09:10',
  verificador: '7KQ2-M9XD',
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
  it('mídia com gente e sem termo não sai, nem para consulta', () => {
    const item = { codigo: 'MID-2026-0230', titulo: 'Sessão 14', natureza: 'midia' as const, estado: 'ativa' as const };
    const sem = montarCarimbo({ ...pedido, item: { ...item, midia: midia('sem-termo') }, revisao: null });
    expect(sem.bloqueio).toMatch(/não tem termo de consentimento/);
    const com = montarCarimbo({ ...pedido, item: { ...item, midia: midia('valido') }, revisao: null });
    expect(com.bloqueio).toBeNull();
  });

  it('documento controlado sem revisão liberada sai como rascunho', () => {
    const c = montarCarimbo({ ...pedido, item: { codigo: 'NRO-PUB-001-1', titulo: 'Guia do Docs', natureza: 'controlado', estado: 'rascunho' }, revisao: null });
    expect(c.diagonal).toBe('RASCUNHO');
    expect(c.linhas[0]).toBe('NRO-PUB-001-1, rascunho sem revisão liberada. Não vigente. Não usar para execução.');
    expect(montarCarimbo({ ...pedido, finalidade: 'controlada', item: { codigo: 'NRO-PUB-001-1', titulo: 'Guia do Docs', natureza: 'controlado', estado: 'rascunho' }, revisao: null }).bloqueio).toMatch(
      /só da revisão vigente/,
    );
  });

  it('registro só vale como prova depois de aprovado', () => {
    const reg = (estado: 'em-preenchimento' | 'aprovado' | 'anulado') =>
      montarCarimbo({ ...pedido, item: { codigo: 'NRO-PRO-003-15', titulo: 'Teste de bancada', natureza: 'registro', estado }, revisao: null });
    expect(reg('aprovado').diagonal).toBeNull();
    expect(reg('aprovado').linhas[0]).toBe('NRO-PRO-003-15, registro aprovado. Não se altera.');
    expect(reg('em-preenchimento').diagonal).toBe('NÃO APROVADO');
    expect(reg('anulado').diagonal).toBe('ANULADO');
    expect(reg('anulado').linhas[0]).toMatch(/Não vale como prova\.$/);
  });

  it('norma externa substituída ou retirada leva a marca', () => {
    const ext = (estado: 'em-uso' | 'substituida' | 'retirada') =>
      montarCarimbo({ ...pedido, item: { codigo: 'REF-0011', titulo: 'ISO 14971', natureza: 'externo', estado }, revisao: null });
    expect(ext('em-uso').diagonal).toBeNull();
    expect(ext('substituida').diagonal).toBe('EDIÇÃO SUBSTITUÍDA');
    expect(ext('retirada').diagonal).toBe('RETIRADA');
  });
});

describe('qual revisão substituiu qual', () => {
  const rev = (letra: string, estado: Revisao['estado'], proposta = false): Revisao => ({ letra, estado, resumo: '', proposta, data: '2026-11-12' });
  // da mais nova para a mais antiga, como a API entrega
  const E = rev('E', 'em-revisao', true);
  const D = rev('D', 'vigente');
  const C = rev('C', 'substituido');
  const B = rev('B', 'substituido');
  const revisoes = [E, D, C, B];

  it('a substituta é a mais próxima já liberada, nunca a proposta', () => {
    expect(substitutaDe(revisoes, C)).toBe(D);
    expect(substitutaDe(revisoes, B)).toBe(C);
  });

  it('revisão que vale, ou nenhuma, não tem substituta', () => {
    expect(substitutaDe(revisoes, D)).toBeNull();
    expect(substitutaDe(revisoes, null)).toBeNull();
    const soProposta = [rev('D', 'em-revisao', true), rev('C', 'substituido')];
    expect(substitutaDe(soProposta, soProposta[1]!)).toBeNull();
  });

  it('letras: depois de Z vem AA', () => {
    expect(['AA', 'C', 'Z', 'B'].sort(compararLetras)).toEqual(['B', 'C', 'Z', 'AA']);
  });
});

describe('leitura da ordem de mudança', () => {
  const ap = (funcao: Aprovacao['funcao'], pessoa: string, estado: Aprovacao['estado'], tipo: Aprovacao['tipo'] = 'aprovacao'): Aprovacao => ({ funcao, pessoa, tipo, estado });
  const ordem = (estado: OrdemMudanca['estado'], aprovacoes: Aprovacao[], extra: Partial<OrdemMudanca> = {}): OrdemMudanca => ({
    codigo: 'OM-0042',
    titulo: 'Exigir confirmação em duas janelas',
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
  const parecer = ap('revisor', 'diego', 'favoravel', 'parecer');

  it('etapas: preparar, revisar, aprovar, liberar', () => {
    expect(etapaDaOrdem(ordem('em-preparacao', []))).toBe(0);
    expect(etapaDaOrdem(ordem('em-revisao', [ap('revisor', 'diego', 'pendente', 'parecer')]))).toBe(1);
    expect(etapaDaOrdem(ordem('em-aprovacao', [parecer, ap('qualidade', 'ana', 'pendente')]))).toBe(2);
    expect(etapaDaOrdem(ordem('em-aprovacao', [parecer, ap('qualidade', 'ana', 'aprovou')]))).toBe(3);
    expect(etapaDaOrdem(ordem('liberada', [parecer]))).toBe(4);
  });

  it('pronta para liberar só com todas as assinaturas', () => {
    expect(prontaParaLiberar(ordem('em-aprovacao', [parecer, ap('dona', 'carla', 'aprovou'), ap('comite', 'elisa', 'pendente')]))).toBe(false);
    expect(prontaParaLiberar(ordem('em-aprovacao', [parecer, ap('dona', 'carla', 'aprovou'), ap('comite', 'elisa', 'aprovou')]))).toBe(true);
    expect(prontaParaLiberar(ordem('em-revisao', [parecer]))).toBe(false);
  });

  it('a vez: parecer na revisão, aprovação depois', () => {
    const naRevisao = ordem('em-revisao', [ap('revisor', 'diego', 'pendente', 'parecer'), ap('dona', 'carla', 'pendente')]);
    expect(vezDe(naRevisao, 'diego')?.funcao).toBe('revisor');
    expect(vezDe(naRevisao, 'carla')).toBeNull();
    const naAprovacao = ordem('em-aprovacao', [parecer, ap('dona', 'carla', 'pendente')]);
    expect(vezDe(naAprovacao, 'carla')?.funcao).toBe('dona');
    expect(vezDe(naAprovacao, 'diego')).toBeNull();
    expect(vezDe(naAprovacao, undefined)).toBeNull();
  });

  it('resumo em uma frase, com quem falta', () => {
    expect(resumoDaOrdem(ordem('em-aprovacao', [parecer, ap('dona', 'carla', 'aprovou'), ap('qualidade', 'ana', 'pendente'), ap('comite', 'elisa', 'pendente')]))).toBe(
      'Etapa 3 de 4. Faltam duas aprovações: Qualidade e comitê.',
    );
    expect(resumoDaOrdem(ordem('em-aprovacao', [parecer, ap('comite', 'elisa', 'pendente')]))).toBe('Etapa 3 de 4. Falta uma aprovação: comitê.');
    expect(resumoDaOrdem(ordem('em-aprovacao', [parecer, ap('comite', 'elisa', 'aprovou')]))).toBe('Etapa 4 de 4. Aprovada: falta a Qualidade liberar.');
    expect(resumoDaOrdem(ordem('em-preparacao', []))).toBe('Etapa 1 de 4. A proposta está sendo preparada.');
    expect(resumoDaOrdem(ordem('liberada', [], { liberadaEm: '2026-12-04T09:10' }))).toBe('Liberada em 04/12/2026, 09:10.');
  });
});

describe('datas por extenso', () => {
  it('dia da semana e mês em português', () => {
    expect(porExtenso('2026-12-04T09:10')).toBe('Sexta-feira, 4 de dezembro de 2026');
    expect(porExtenso('2027-01-01')).toBe('Sexta-feira, 1 de janeiro de 2027');
  });
});
