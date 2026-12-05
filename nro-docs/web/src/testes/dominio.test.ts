import { describe, expect, it } from 'vitest';
import { gerarVerificador, lerCodigo, normalizarVerificador, proximaLetra, proximoNumero, validarVerificador } from '../dominio/codigos';
import { sugerirRito } from '../dominio/rito';
import { montarCarimbo, type PedidoCarimbo } from '../dominio/carimbo';
import { data, dataHora, diasEntre, numero, prazo, quando } from '../dominio/datas';

describe('códigos e revisões', () => {
  it('lê o código NRO-XXX-YYY-Z', () => {
    expect(lerCodigo('NRO-PRO-004-2')).toEqual({ emissor: 'PRO', serie: '004', exemplar: '2' });
    expect(lerCodigo('nro-pes-002-1')).toEqual({ emissor: 'PES', serie: '002', exemplar: '1' });
    expect(lerCodigo('NRO-XYZ-004-2')).toBeNull();
    expect(lerCodigo('ARQ-2026-0841')).toBeNull();
  });

  it('letras de revisão em ordem: depois de Z, AA', () => {
    expect(proximaLetra(undefined)).toBe('A');
    expect(proximaLetra('C')).toBe('D');
    expect(proximaLetra('Z')).toBe('AA');
    expect(proximaLetra('AZ')).toBe('BA');
    expect(proximaLetra('ZZ')).toBe('AAA');
    expect(() => proximaLetra('c')).toThrow();
  });

  it('numera Change Requests, Change Orders e pastas de evento em sequência', () => {
    expect(proximoNumero('CR', ['CR-0117', 'CR-0121', 'CO-0042'])).toBe('CR-0122');
    expect(proximoNumero('CO', [])).toBe('CO-0001');
    expect(proximoNumero('EVT-2026', ['EVT-2026-0019', 'EVT-2025-0040'])).toBe('EVT-2026-0020');
  });

  it('código verificador: três grupos de quatro, alfabeto de Crockford (sem I, L, O, U)', () => {
    for (let i = 0; i < 200; i++) {
      const v = gerarVerificador();
      expect(v).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
      expect(validarVerificador(v)).toBe(true);
    }
  });

  it('o verificador digitado é normalizado antes da consulta', () => {
    const v = gerarVerificador();
    expect(normalizarVerificador(v.toLowerCase().replace(/-/g, ' '))).toBe(v);
    expect(normalizarVerificador('curto')).toBeNull();
  });
});

describe('sugestão de workflow', () => {
  it('segurança, produto e regulatório ou alcance: Critical', () => {
    expect(sugerirRito(['sim', 'nao', 'nao', 'nao']).rito).toBe('critico');
    expect(sugerirRito(['nao', 'sim', 'nao', 'nao']).rito).toBe('critico');
    expect(sugerirRito(['nao', 'nao', 'sim', 'nao']).rito).toBe('critico');
    expect(sugerirRito(['sim', 'nao', 'nao', 'nao']).motivo).toBe('Critical: critério "Segurança" atendido.');
    expect(sugerirRito(['sim', 'sim', 'nao', 'nao']).motivo).toBe('Critical: critérios "Segurança" e "Produto e regulatório" atendidos.');
  });

  it('critério indefinido nunca leva a Editorial', () => {
    const s = sugerirRito(['nao-sei', 'nao', 'nao', 'sim']);
    expect(s.rito).toBe('padrao');
    expect(s.confirmar).toBe(true);
    expect(s.motivo).toBe('Standard até a triagem: critério indefinido, confirmação pela Qualidade.');
  });

  it('somente forma: Editorial; conteúdo dentro de uma equipe: Standard', () => {
    expect(sugerirRito(['nao', 'nao', 'nao', 'sim'])).toMatchObject({ rito: 'editorial', confirmar: false });
    expect(sugerirRito(['nao', 'nao', 'nao', 'nao'])).toMatchObject({ rito: 'padrao', confirmar: false });
  });

  it('sem respostas: Standard, com confirmação na triagem', () => {
    expect(sugerirRito([])).toMatchObject({ rito: 'padrao', confirmar: true });
  });
});

describe('carimbo da cópia, no modelo do gerador DocNRO', () => {
  const base: PedidoCarimbo = {
    item: { codigo: 'NRO-PRO-004-2', titulo: 'USRS do Nebula', natureza: 'controlado', classe: 'controlado', estado: 'vigente' },
    revisao: { letra: 'C', estado: 'vigente', ordem: 'CO-0031', data: '2026-11-12', resumo: '' },
    finalidade: 'consulta',
    pessoa: { nome: 'Carla Mendes' },
    em: '2026-12-04T09:14',
    verificador: 'Q3MV-2HCT-6KZD',
    controle: 'C7A7F30D',
  };

  it('Released para consulta: sem marca diagonal, legenda de autenticação completa', () => {
    const c = montarCarimbo(base);
    expect(c.diagonal).toBeNull();
    expect(c.bloqueio).toBeNull();
    expect(c.falta).toBeNull();
    expect(c.referencia).toBe('NRO-PRO-004-2 Rev. C');
    expect(c.situacao).toBe('Revisão em vigor (Released) desde 12/11/2026.');
    expect(c.legenda.titulo).toBe('Cópia não controlada, autenticidade verificável');
    expect(c.legenda.corpo).toContain('Cópia de NRO-PRO-004-2 Rev. C emitida pelo NRO Docs');
    expect(c.legenda.corpo).toContain('em 04/12/2026, às 09h14 (horário oficial de Brasília), para Carla Mendes.');
    expect(c.legenda.corpo).toContain('auth.neurodynamics.dev, informando o código verificador Q3MV-2HCT-6KZD e o código de controle C7A7F30D');
  });

  it('revisão proposta: marca PROPOSED com a CO', () => {
    const c = montarCarimbo({ ...base, revisao: { letra: 'D', estado: 'em-revisao', ordem: 'CO-0042', proposta: true, resumo: '' } });
    expect(c.diagonal).toBe('PROPOSED CO-0042');
    expect(c.situacao).toBe('Revisão proposta na CO-0042, sem release: sem validade para execução.');
  });

  it('cópia controlada: somente da revisão Released, com local', () => {
    const proposta = montarCarimbo({ ...base, finalidade: 'controlada', revisao: { letra: 'D', estado: 'em-revisao', ordem: 'CO-0042', resumo: '' } });
    expect(proposta.bloqueio).toBe('Cópia controlada somente da revisão em vigor (Released).');
    expect(montarCarimbo({ ...base, finalidade: 'controlada' }).falta).toBe('Local da cópia controlada obrigatório.');
    const ok = montarCarimbo({ ...base, finalidade: 'controlada', destino: 'Bancada 2 do LABBIO', numeroCopia: 2 });
    expect(ok.falta).toBeNull();
    expect(ok.legenda.titulo).toBe('Cópia controlada nº 2, autenticidade verificável');
    expect(ok.legenda.corpo).toContain('para Carla Mendes, local Bancada 2 do LABBIO.');
  });

  it('Superseded: a revisão substituta e a data', () => {
    const c = montarCarimbo({
      ...base,
      revisao: { letra: 'B', estado: 'substituido', ordem: 'CO-0022', data: '2026-09-02', resumo: '' },
      substituta: { letra: 'C', estado: 'vigente', data: '2026-11-12', resumo: '' },
    });
    expect(c.diagonal).toBe('SUPERSEDED');
    expect(c.situacao).toBe('Revisão substituída pela Rev. C em 12/11/2026: sem validade para execução.');
  });

  it('envio externo: destinatário obrigatório; norma licenciada bloqueada', () => {
    expect(montarCarimbo({ ...base, finalidade: 'externa' }).falta).toBe('Destinatário obrigatório: pessoa e instituição.');
    const norma = montarCarimbo({
      ...base,
      item: { codigo: 'REF-0031', titulo: 'ABNT NBR IEC 60601-1', natureza: 'externo', classe: 'controlado', estado: 'em-uso', licenciado: true },
      revisao: null,
      finalidade: 'externa',
      destino: 'Hospital parceiro',
    });
    expect(norma.bloqueio).toBe('Norma licenciada para uso interno: envio externo não permitido.');
  });

  it('confidencial: nome de quem baixou em mosaico e uso exclusivo na legenda', () => {
    const c = montarCarimbo({ ...base, item: { codigo: 'ARQ-2026-0866', titulo: 'Notas', natureza: 'nao-controlado', classe: 'confidencial', estado: 'ativo' }, revisao: null });
    expect(c.mosaico).toBe('Carla Mendes');
    expect(c.legenda.corpo).toContain('Uso exclusivo de Carla Mendes.');
    expect(c.situacao).toBe('Documento não controlado: não substitui documento controlado.');
  });
});

describe('datas no formato brasileiro', () => {
  it('formata e conta dias sem depender do fuso', () => {
    expect(data('2026-12-04')).toBe('04/12/2026');
    expect(dataHora('2026-12-04T09:32')).toBe('04/12/2026, 09:32');
    expect(diasEntre('2026-12-04', '2026-12-13')).toBe(9);
    expect(prazo('2026-12-13', '2026-12-04')).toBe('vence em 9 dias');
    expect(prazo('2026-11-30', '2026-12-04')).toBe('venceu há 4 dias');
    expect(quando('2026-12-03T17:05', '2026-12-04')).toBe('ontem, 17:05');
    expect(numero(1284)).toBe('1.284');
    expect(numero(0.94, 2)).toBe('0,94');
  });
});
