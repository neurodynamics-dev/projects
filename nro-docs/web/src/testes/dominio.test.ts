import { describe, expect, it } from 'vitest';
import { gerarVerificador, lerCodigo, proximaLetra, proximoNumero, validarVerificador } from '../dominio/codigos';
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

  it('gasta letras na ordem, e depois de Z vem AA', () => {
    expect(proximaLetra(undefined)).toBe('A');
    expect(proximaLetra('C')).toBe('D');
    expect(proximaLetra('Z')).toBe('AA');
    expect(proximaLetra('AZ')).toBe('BA');
    expect(proximaLetra('ZZ')).toBe('AAA');
    expect(() => proximaLetra('c')).toThrow();
  });

  it('numera pedidos e ordens em sequência', () => {
    expect(proximoNumero('PM', ['PM-0117', 'PM-0121', 'OM-0042'])).toBe('PM-0122');
    expect(proximoNumero('OM', [])).toBe('OM-0001');
  });

  it('gera verificadores sem caracteres que se confundem no papel', () => {
    for (let i = 0; i < 200; i++) {
      const v = gerarVerificador();
      expect(validarVerificador(v)).toBe(true);
      expect(v).not.toMatch(/[01ILO]/);
    }
  });
});

describe('sugestão de rito', () => {
  it('segurança, requisito ou outras equipes: crítico', () => {
    expect(sugerirRito(['sim', 'nao', 'nao', 'nao']).rito).toBe('critico');
    expect(sugerirRito(['nao', 'sim', 'nao', 'nao']).rito).toBe('critico');
    expect(sugerirRito(['nao', 'nao', 'sim', 'nao']).rito).toBe('critico');
    expect(sugerirRito(['sim', 'sim', 'nao', 'nao']).motivo).toBe('Crítico porque afeta a segurança e muda requisito, risco ou algo regulatório.');
  });

  it('"não sei" nunca deixa o rito cair para editorial', () => {
    const s = sugerirRito(['nao-sei', 'nao', 'nao', 'sim']);
    expect(s.rito).toBe('padrao');
    expect(s.confirmar).toBe(true);
  });

  it('só forma: editorial; conteúdo dentro de uma equipe: padrão', () => {
    expect(sugerirRito(['nao', 'nao', 'nao', 'sim']).rito).toBe('editorial');
    expect(sugerirRito(['nao', 'nao', 'nao', 'nao']).rito).toBe('padrao');
  });

  it('sem respostas, fica em padrão e pede confirmação', () => {
    expect(sugerirRito([])).toMatchObject({ rito: 'padrao', confirmar: true });
  });
});

describe('carimbo da cópia', () => {
  const base: PedidoCarimbo = {
    item: { codigo: 'NRO-PRO-004-2', titulo: 'USRS do Nebula', natureza: 'controlado', estado: 'vigente' },
    revisao: { letra: 'C', estado: 'vigente', ordem: 'OM-0031', data: '2026-11-12', resumo: '' },
    finalidade: 'consulta',
    pessoa: { nome: 'Carla Mendes' },
    em: '2026-12-04T09:14',
    verificador: '7KQ2-M9XD',
  };

  it('vigente para consulta: sem diagonal, com estado, finalidade e verificador', () => {
    const c = montarCarimbo(base);
    expect(c.diagonal).toBeNull();
    expect(c.bloqueio).toBeNull();
    expect(c.linhas).toEqual([
      'NRO-PRO-004-2 Rev. C, vigente desde 12/11/2026.',
      'Cópia não controlada quando impressa.',
      'Baixada por Carla Mendes em 04/12/2026, 09:14. Verificador 7KQ2-M9XD.',
    ]);
    expect(c.validacao).toBe('auth.neurodynamics.dev/v/7KQ2-M9XD');
  });

  it('proposta em ordem: diagonal PROPOSTA e aviso de não usar', () => {
    const c = montarCarimbo({ ...base, revisao: { letra: 'D', estado: 'em-revisao', ordem: 'OM-0042', proposta: true, resumo: '' } });
    expect(c.diagonal).toBe('PROPOSTA OM-0042');
    expect(c.linhas[0]).toBe('NRO-PRO-004-2 Rev. D proposta na OM-0042. Não vigente. Não usar para execução.');
  });

  it('cópia controlada só da vigente, e pede o local', () => {
    const proposta = montarCarimbo({ ...base, finalidade: 'controlada', revisao: { letra: 'D', estado: 'em-revisao', ordem: 'OM-0042', resumo: '' } });
    expect(proposta.bloqueio).toMatch(/só da revisão vigente/);
    const semLocal = montarCarimbo({ ...base, finalidade: 'controlada' });
    expect(semLocal.falta).toMatch(/onde a cópia vai ficar/);
    const ok = montarCarimbo({ ...base, finalidade: 'controlada', destino: 'Bancada 2 do LABBIO', numeroCopia: 2 });
    expect(ok.falta).toBeNull();
    expect(ok.linhas[1]).toBe('Cópia controlada nº 2, Bancada 2 do LABBIO. Recolher quando sair nova revisão.');
  });

  it('substituída diz por qual revisão e quando', () => {
    const c = montarCarimbo({
      ...base,
      revisao: { letra: 'B', estado: 'substituido', ordem: 'OM-0022', data: '2026-09-02', resumo: '' },
      substituta: { letra: 'C', estado: 'vigente', data: '2026-11-12', resumo: '' },
    });
    expect(c.diagonal).toBe('SUBSTITUÍDO');
    expect(c.linhas[0]).toBe('NRO-PRO-004-2 Rev. B, substituída pela Rev. C em 12/11/2026.');
  });

  it('norma licenciada não sai para fora; confidencial leva o nome em mosaico', () => {
    const norma = montarCarimbo({ ...base, item: { codigo: 'REF-0031', titulo: 'ABNT NBR IEC 60601-1', natureza: 'externo', estado: 'em-uso', licenciado: true }, revisao: null, finalidade: 'externa', destino: 'Hospital parceiro' });
    expect(norma.bloqueio).toMatch(/licenciada/);
    const conf = montarCarimbo({ ...base, item: { codigo: 'ARQ-2026-0866', titulo: 'Notas', natureza: 'nao-controlado', estado: 'ativo', confidencial: true }, revisao: null });
    expect(conf.mosaico).toBe('Carla Mendes');
    expect(conf.linhas[1]).toMatch(/^Confidencial, uso exclusivo de Carla Mendes\./);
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
