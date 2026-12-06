import type {
  Aviso,
  Capa,
  Ciencia,
  Conteudo,
  CopiaControlada,
  Emissao,
  Espaco,
  Evento,
  Item,
  Ligacao,
  NaoConformidade,
  OrdemMudanca,
  PedidoMudanca,
  AutorizacaoImagem,
  DireitosImagem,
  PastaMidia,
  Pessoa,
  Projeto,
  Revisao,
} from '../../dominio/tipos';
import { DECLARACAO_COM_PESSOAS, DECLARACAO_SEM_PESSOAS } from '../../dominio/midia';

/* A história que atravessa as telas. Dados fictícios: as pessoas são
   inventadas. Na bancada 2 do Nebula, um estímulo disparou sem
   intenção detectada (NCR-0012). A ação corretiva (CAPA-0005) pediu
   uma mudança (CR-0117), que corre na CO-0042, de rito crítico, sobre
   a USRS, a matriz de riscos e o plano de validação.
   A demonstração vive em 04/12/2026, o dia da história. */

export const ANCORA = '2026-12-04T09:10';

export const PESSOAS: Pessoa[] = [
  { id: 'carla', nome: 'Carla Mendes', papel: 'Supervisora do Nebula', funcoes: ['supervisao', 'escrita'] },
  { id: 'ana', nome: 'Ana Ribeiro', papel: 'Qualidade', funcoes: ['qualidade'] },
  { id: 'elisa', nome: 'Elisa Rocha', papel: 'Diretora técnica, CCB', funcoes: ['comite'] },
  { id: 'bruno', nome: 'Bruno Carvalho', papel: 'Engenharia do Nebula', funcoes: ['escrita'] },
  { id: 'diego', nome: 'Diego Santos', papel: 'Pesquisa, revisor técnico', funcoes: ['revisao', 'escrita'] },
  { id: 'felipe', nome: 'Felipe Araújo', papel: 'Clínica', funcoes: ['escrita'] },
  { id: 'gabriela', nome: 'Gabriela Lima', papel: 'Operação da bancada', funcoes: ['escrita'] },
  { id: 'henrique', nome: 'Henrique Souza', papel: 'Engenharia de hardware', funcoes: ['escrita'] },
  { id: 'isabela', nome: 'Isabela Nunes', papel: 'Clínica', funcoes: ['escrita'] },
  { id: 'joao', nome: 'João Pedro Alves', papel: 'Pesquisa', funcoes: ['escrita'] },
  { id: 'larissa', nome: 'Larissa Costa', papel: 'Comunicação', funcoes: ['escrita'] },
  { id: 'marcos', nome: 'Marcos Vieira', papel: 'Diretoria, CCB', funcoes: ['comite'] },
];

/** As pessoas que a demonstração deixa escolher, com o porquê. */
export const PERSONAS: Array<{ id: string; porque: string }> = [
  { id: 'carla', porque: 'Owner da CO-0042 e da USRS (NRO-PRO-004-2). Check-out na CO-0044.' },
  { id: 'ana', porque: 'Qualidade: aprovação, devolução, release, lock e cópias controladas.' },
  { id: 'elisa', porque: 'CCB: aprovação final do workflow Critical.' },
];

export const ESPACOS: Espaco[] = [
  { id: 'institucional', nome: 'Institucional', tipo: 'institucional' },
  { id: 'nebula', nome: 'Nebula', tipo: 'projeto' },
  { id: 'calima', nome: 'Calima', tipo: 'projeto' },
  { id: 'orion', nome: 'Órion', tipo: 'projeto' },
  { id: 'opalina', nome: 'Opalina', tipo: 'projeto' },
  { id: 'pesquisa', nome: 'Pesquisa', tipo: 'departamento' },
  { id: 'clinica', nome: 'Clínica', tipo: 'departamento' },
  { id: 'comunicacao', nome: 'Comunicação', tipo: 'departamento' },
];

const SHA = (s: string) => s.padEnd(64, '0').slice(0, 64);

/* Os itens afetados das CO que a lista acima não marca. */
const EDICAO: Record<string, Partial<Item>> = {
  'NRO-DIR-005': { emOrdem: 'CO-0041', revisaoProposta: 'C' },
  'NRO-PRO-016': { emOrdem: 'CO-0044', revisaoProposta: 'D' },
  'NRO-PRO-021-2': { emOrdem: 'CO-0044', revisaoProposta: 'C' },
};
const comEdicao = (itens: Item[]): Item[] => itens.map(i => ({ ...i, ...EDICAO[i.codigo] }));

export const ITENS: Item[] = comEdicao([
  // documentos controlados
  { codigo: 'NRO-DIR-005', natureza: 'controlado', titulo: 'Política da qualidade', espaco: 'institucional', subtipo: 'Política', classe: 'publico', dono: 'marcos', estado: 'vigente', revisao: 'B', vigenteDesde: '2026-03-10', atualizadoEm: '2026-03-10T11:00', revisaoPeriodica: '2027-03-10', formato: 'PDF', paginas: 3, tamanho: '210 KB', sha256: SHA('9c1e7a40d2b35f6e81a4c0d97e2b51f3a8c64d0e2f'), resumo: 'Compromissos e indicadores da qualidade da NeuroDynamics PD&I.' },
  { codigo: 'NRO-PUB-005', natureza: 'controlado', titulo: 'Procedimento de controle de mudanças', espaco: 'institucional', subtipo: 'Procedimento', classe: 'publico', dono: 'ana', estado: 'vigente', revisao: 'A', vigenteDesde: '2026-01-15', atualizadoEm: '2026-01-15T10:00', revisaoPeriodica: '2027-01-15', formato: 'PDF', paginas: 9, tamanho: '480 KB', sha256: SHA('51ad0c7e93b2f4e6d18a07c3b95e24f1d6c8a3b0'), resumo: 'Change Request, Change Order, workflow, release e aviso de revisão.' },
  { codigo: 'NRO-PUB-004', natureza: 'controlado', titulo: 'Guia do Docs para a equipe', espaco: 'institucional', subtipo: 'Manual ou guia', classe: 'publico', dono: 'ana', estado: 'rascunho', atualizadoEm: '2026-12-03T18:20', formato: 'DOCX', paginas: 6, resumo: 'Naturezas, estados do ciclo de vida, Change Request, check-out e emissão de cópias.' },
  { codigo: 'NRO-PUB-002', natureza: 'controlado', titulo: 'Template de documentos e registros', espaco: 'institucional', subtipo: 'Template ou modelo', classe: 'publico', dono: 'ana', estado: 'vigente', revisao: 'D', vigenteDesde: '2026-08-18', atualizadoEm: '2026-08-18T16:30', revisaoPeriodica: '2027-08-18', formato: 'PDF', paginas: 5, tamanho: '320 KB', sha256: SHA('e04b9d2a61c7f38e5b0d4a92c7e1f65b3a8d20c4'), resumo: 'Cabeçalho, estilos, margens e rodapé dos documentos e registros da NRO.' },
  { codigo: 'NRO-PRO-001-2', natureza: 'controlado', titulo: 'Termo de abertura do projeto Nebula', espaco: 'nebula', subtipo: 'Termo de abertura', classe: 'controlado', dono: 'carla', estado: 'vigente', revisao: 'A', vigenteDesde: '2025-12-13', atualizadoEm: '2025-12-13T15:00', revisaoPeriodica: '2026-12-13', formato: 'PDF', paginas: 12, tamanho: '1,1 MB', sha256: SHA('3f7a2c91e0b84d5f6a1c9e27b0d43f8a5c6e1b92'), resumo: 'Escopo, objetivos, fases, equipe e responsáveis do projeto Nebula.' },
  { codigo: 'NRO-PRO-019-2', natureza: 'controlado', titulo: 'Plano de gestão de risco do Nebula', espaco: 'nebula', subtipo: 'Plano', classe: 'controlado', dono: 'carla', estado: 'vigente', revisao: 'A', vigenteDesde: '2026-05-20', atualizadoEm: '2026-05-20T14:10', revisaoPeriodica: '2027-05-20', formato: 'PDF', paginas: 8, tamanho: '640 KB', sha256: SHA('a8e1d03c5b7f94e2c6a0b81d7f3e95c2b4a6d01e'), resumo: 'Identificação, avaliação e aceitação dos riscos do Nebula (ISO 14971).' },
  { codigo: 'NRO-PRO-004-2', natureza: 'controlado', titulo: 'USRS do Nebula', espaco: 'nebula', subtipo: 'Especificação', classe: 'controlado', dono: 'carla', estado: 'vigente', revisao: 'C', vigenteDesde: '2026-11-12', atualizadoEm: '2026-12-02T10:05', emOrdem: 'CO-0042', revisaoProposta: 'D', revisaoPeriodica: '2027-11-12', formato: 'PDF', paginas: 14, tamanho: '1,3 MB', sha256: SHA('7b3e9a1f04c8d62e5a90b7c31f4e8d26a0c5b9e3'), resumo: 'User Requirements Specification: requisitos do usuário do Nebula.' },
  { codigo: 'NRO-PRO-005-2', natureza: 'controlado', titulo: 'Plano de validação do Nebula', espaco: 'nebula', subtipo: 'Plano', classe: 'controlado', dono: 'bruno', estado: 'vigente', revisao: 'A', vigenteDesde: '2026-10-30', atualizadoEm: '2026-11-28T15:12', emOrdem: 'CO-0042', revisaoProposta: 'B', revisaoPeriodica: '2027-10-30', formato: 'PDF', paginas: 10, tamanho: '860 KB', sha256: SHA('c2d95e0a7b14f83e6d2a9c05b7e41f3a8d6c0b29'), resumo: 'Casos de teste, critérios de aceitação e registros da validação do Nebula.' },
  { codigo: 'NRO-PRO-006-2', natureza: 'controlado', titulo: 'Matriz de riscos do Nebula', espaco: 'nebula', subtipo: 'Planilha', classe: 'controlado', dono: 'carla', estado: 'vigente', revisao: 'B', vigenteDesde: '2026-10-30', atualizadoEm: '2026-11-28T15:12', emOrdem: 'CO-0042', revisaoProposta: 'C', revisaoPeriodica: '2027-10-30', formato: 'XLSX', paginas: 4, tamanho: '210 KB', sha256: SHA('f6a0c3e92d1b5847e0c9a26f3d8b15e7c4a92d06'), resumo: 'Perigos, causas, severidade, probabilidade e as mitigações de cada risco.' },
  { codigo: 'NRO-PRO-020-2', natureza: 'controlado', titulo: 'Arquitetura do sistema do Nebula', espaco: 'nebula', subtipo: 'Especificação', classe: 'controlado', dono: 'henrique', estado: 'vigente', revisao: 'B', vigenteDesde: '2026-09-02', atualizadoEm: '2026-09-02T11:40', revisaoPeriodica: '2027-09-02', formato: 'PDF', paginas: 22, tamanho: '3,4 MB', sha256: SHA('0d8e4b2a9c71f53e6a0d2c94b8e17f05a3c6d2e9'), resumo: 'Blocos, interfaces e o caminho do sinal, do eletrodo ao estímulo.' },
  { codigo: 'NRO-PRO-021-2', natureza: 'controlado', titulo: 'Checklist de preparação da sessão de bancada', espaco: 'nebula', subtipo: 'Lista ou checklist', classe: 'controlado', dono: 'carla', estado: 'vigente', revisao: 'B', vigenteDesde: '2026-10-07', atualizadoEm: '2026-10-07T09:30', revisaoPeriodica: '2027-10-07', formato: 'PDF', paginas: 2, tamanho: '120 KB', sha256: SHA('b17c0e94a2d8f36e1b5c0a97d3e2f48a6b1d9c05'), resumo: 'Verificações anteriores ao início da sessão de bancada.' },
  { codigo: 'NRO-PRO-004-3', natureza: 'controlado', titulo: 'USRS do Calima', espaco: 'calima', subtipo: 'Especificação', classe: 'controlado', dono: 'bruno', estado: 'vigente', revisao: 'A', vigenteDesde: '2026-07-22', atualizadoEm: '2026-07-22T10:00', revisaoPeriodica: '2027-07-22', formato: 'PDF', paginas: 9, tamanho: '780 KB', sha256: SHA('2e9c4a07d1b6f85e3c0a9d2b7e14f60c8a3d5b91'), resumo: 'Requisitos do usuário do Calima.' },
  { codigo: 'NRO-PRO-015', natureza: 'controlado', titulo: 'Procedimento de uso da bancada de estimulação', espaco: 'pesquisa', subtipo: 'Procedimento', classe: 'controlado', dono: 'diego', estado: 'vigente', revisao: 'F', vigenteDesde: '2026-12-03', atualizadoEm: '2026-12-03T17:05', revisaoPeriodica: '2027-12-03', formato: 'PDF', paginas: 7, tamanho: '540 KB', sha256: SHA('8a4d1c0e72b9f36e5d0a8c41b7e29f3d6c05a1b8'), resumo: 'Preparação, operação e encerramento de sessão na bancada de estimulação.' },
  { codigo: 'NRO-PRO-016', natureza: 'controlado', titulo: 'Procedimento de calibração do amplificador', espaco: 'pesquisa', subtipo: 'Procedimento', classe: 'controlado', dono: 'diego', estado: 'vigente', revisao: 'C', vigenteDesde: '2025-12-20', atualizadoEm: '2025-12-20T16:00', revisaoPeriodica: '2026-12-20', formato: 'PDF', paginas: 6, tamanho: '450 KB', sha256: SHA('d3b80e1a6c94f27e5b0d3a8c16e9f42b7a0c5d18'), resumo: 'Calibração do amplificador de biopotenciais, com tolerâncias e registro.' },
  { codigo: 'NRO-PRO-017-1', natureza: 'controlado', titulo: 'Protocolo de coleta de EEG, versão de 2024', espaco: 'pesquisa', subtipo: 'Protocolo', classe: 'controlado', dono: 'joao', estado: 'obsoleto', revisao: 'B', atualizadoEm: '2026-06-30T12:00', formato: 'PDF', paginas: 11, tamanho: '900 KB', sha256: SHA('4c0e9b2a7d16f83e5c0b9a24d7e1f36a8c5d0b72'), nota: 'Obsolete desde 30/06/2026. Protocolo atual: NRO-PRO-017-2.', resumo: 'O protocolo antigo de coleta de EEG.' },
  { codigo: 'NRO-CLI-003-1', natureza: 'controlado', titulo: 'Termo de consentimento para pesquisa clínica', espaco: 'clinica', subtipo: 'Formulário', classe: 'controlado', dono: 'felipe', estado: 'vigente', revisao: 'B', vigenteDesde: '2025-11-30', atualizadoEm: '2026-11-26T14:20', emOrdem: 'CO-0043', revisaoProposta: 'C', revisaoPeriodica: '2026-11-30', formato: 'PDF', paginas: 4, tamanho: '260 KB', sha256: SHA('6e1a3c90d2b7f45e8c0a1d93b6e27f4c5a0d8b13'), resumo: 'Termo de consentimento livre e esclarecido (TCLE) das sessões de pesquisa clínica.' },
  // registros
  { codigo: 'NRO-PRO-003-13', natureza: 'registro', titulo: 'Teste de bancada, sessão 13', espaco: 'nebula', subtipo: 'Registro de teste', classe: 'controlado', dono: 'bruno', estado: 'aprovado', atualizadoEm: '2026-11-21T17:30', modelo: 'NRO-PRO-003, Rev. B', guarda: 'Vida útil do produto mais 5 anos', formato: 'PDF', paginas: 6, tamanho: '1,8 MB', sha256: SHA('a0c7e3d91b5f24e8c6a0d39b7e15f2c4d8a6b03e'), resumo: 'Sessão 13 na bancada 2, com os limiares de detecção.' },
  { codigo: 'NRO-PRO-003-14', natureza: 'registro', titulo: 'Teste de bancada, sessão 14', espaco: 'nebula', subtipo: 'Registro de teste', classe: 'controlado', dono: 'bruno', estado: 'aprovado', atualizadoEm: '2026-11-28T11:05', modelo: 'NRO-PRO-003, Rev. B', guarda: 'Vida útil do produto mais 5 anos', formato: 'PDF', paginas: 7, tamanho: '2,1 MB', sha256: SHA('5d2b9e0a8c47f13e6b0d2a95c8e14f7b3a0c6d29'), resumo: 'Sessão 14 na bancada 2. Eletrodo com impedância alta: NCR-0013.' },
  { codigo: 'NRO-PRO-003-15', natureza: 'registro', titulo: 'Teste de bancada, sessão 15', espaco: 'nebula', subtipo: 'Registro de teste', classe: 'controlado', dono: 'gabriela', estado: 'em-preenchimento', atualizadoEm: '2026-12-04T08:50', modelo: 'NRO-PRO-003, Rev. B', guarda: 'Vida útil do produto mais 5 anos', formato: 'Formulário', resumo: 'Sessão de 04/12/2026, executada com a Rev. C da USRS.' },
  { codigo: 'NRO-PUB-003-4', natureza: 'registro', titulo: 'Ata da reunião de pesquisa de novembro', espaco: 'pesquisa', subtipo: 'Ata', classe: 'controlado', dono: 'joao', estado: 'aprovado', atualizadoEm: '2026-11-25T18:00', modelo: 'NRO-PUB-003, Rev. A', guarda: '5 anos', formato: 'PDF', paginas: 3, tamanho: '140 KB', sha256: SHA('c94e0a2d7b1f36e8a5c0d92b4e17f3a6c8d0b51e'), resumo: 'Decisões e pendências da reunião mensal de pesquisa.' },
  { codigo: 'NRO-PES-020-1', natureza: 'registro', titulo: 'Treinamento na bancada de estimulação, Rev. F', espaco: 'pesquisa', subtipo: 'Treinamento', classe: 'controlado', dono: 'diego', estado: 'em-verificacao', atualizadoEm: '2026-12-03T18:10', modelo: 'NRO-PES-020, Rev. A', guarda: '5 anos após o desligamento', formato: 'Formulário', resumo: 'Lista de presença e avaliação do treinamento da Rev. F.' },
  { codigo: 'NRO-CLI-002-7', natureza: 'registro', titulo: 'Calibração do amplificador, novembro', espaco: 'clinica', subtipo: 'Calibração', classe: 'controlado', dono: 'isabela', estado: 'anulado', atualizadoEm: '2026-11-18T10:00', modelo: 'NRO-CLI-002, Rev. A', guarda: '5 anos', formato: 'PDF', paginas: 2, tamanho: '90 KB', nota: 'Anulado: preenchido com o modelo errado. A correção é o NRO-CLI-002-8.', resumo: 'Registro anulado, mantido para a trilha.' },
  // não controlados
  { codigo: 'ARQ-2026-0841', natureza: 'nao-controlado', titulo: 'Estudo de arquitetura do amplificador', espaco: 'nebula', subtipo: 'Estudo', classe: 'controlado', dono: 'henrique', estado: 'ativo', revisao: 'v4', atualizadoEm: '2026-12-01T19:12', formato: 'PDF', paginas: 18, tamanho: '2,6 MB', resumo: 'Três alternativas de amplificador comparadas por ruído, consumo e custo.' },
  { codigo: 'ARQ-2026-0857', natureza: 'nao-controlado', titulo: 'Apresentação do Nebula para o comitê', espaco: 'nebula', subtipo: 'Apresentação', classe: 'controlado', dono: 'carla', estado: 'ativo', revisao: 'v2', atualizadoEm: '2026-11-29T21:40', formato: 'PDF', paginas: 16, tamanho: '5,2 MB', resumo: 'O estado do Nebula para a reunião do comitê de dezembro.' },
  { codigo: 'ARQ-2026-0866', natureza: 'nao-controlado', titulo: 'Notas da reunião com o hospital parceiro', espaco: 'clinica', subtipo: 'Notas', classe: 'confidencial', dono: 'felipe', estado: 'ativo', revisao: 'v1', atualizadoEm: '2026-12-02T13:15', formato: 'PDF', paginas: 2, tamanho: '80 KB', resumo: 'Reunião sobre o estudo clínico.' },
  { codigo: 'ARQ-2026-0612', natureza: 'nao-controlado', titulo: 'Planilha de custos do protótipo A', espaco: 'nebula', subtipo: 'Planilha', classe: 'controlado', dono: 'henrique', estado: 'arquivado', revisao: 'v7', atualizadoEm: '2026-07-02T09:00', formato: 'XLSX', tamanho: '95 KB', resumo: 'Custos do protótipo A. Archived após o protótipo B.' },
  // mídia
  ...midia(),
  // externos
  { codigo: 'REF-0031', natureza: 'externo', titulo: 'ABNT NBR IEC 60601-1', espaco: 'institucional', subtipo: 'Norma', classe: 'controlado', dono: 'ana', estado: 'em-uso', revisao: '3.1', atualizadoEm: '2026-11-30T10:20', publicador: 'ABNT', licenciado: true, formato: 'PDF', paginas: 412, tamanho: '18 MB', nota: 'Edição nova publicada pela ABNT. Adoção em avaliação pela Qualidade.', resumo: 'Equipamento eletromédico: requisitos gerais de segurança básica e desempenho essencial.' },
  { codigo: 'REF-0034', natureza: 'externo', titulo: 'RDC 665/2022 da ANVISA', espaco: 'institucional', subtipo: 'Regulamento', classe: 'publico', dono: 'ana', estado: 'em-uso', revisao: '2022', atualizadoEm: '2026-06-01T09:00', publicador: 'ANVISA', licenciado: false, formato: 'PDF', paginas: 48, tamanho: '1,2 MB', resumo: 'Boas práticas de fabricação de produtos médicos.' },
  { codigo: 'REF-0022', natureza: 'externo', titulo: 'ISO 14971, gestão de risco de produtos para a saúde', espaco: 'institucional', subtipo: 'Norma', classe: 'controlado', dono: 'ana', estado: 'em-uso', revisao: '2019', atualizadoEm: '2026-02-11T15:00', publicador: 'ISO', licenciado: true, formato: 'PDF', paginas: 60, tamanho: '2,4 MB', resumo: 'Aplicação da gestão de risco a produtos para a saúde.' },
  { codigo: 'REF-0029', natureza: 'externo', titulo: 'IEC 62304, ciclo de vida de software de produto para a saúde', espaco: 'institucional', subtipo: 'Norma', classe: 'controlado', dono: 'ana', estado: 'em-uso', revisao: '2015', atualizadoEm: '2026-02-11T15:10', publicador: 'IEC', licenciado: true, formato: 'PDF', paginas: 92, tamanho: '3,1 MB', resumo: 'Processos do ciclo de vida do software de produto para a saúde.' },
  { codigo: 'REF-0011', natureza: 'externo', titulo: 'Manual do amplificador de biopotenciais', espaco: 'pesquisa', subtipo: 'Manual de equipamento', classe: 'controlado', dono: 'diego', estado: 'substituida', revisao: '2.0', atualizadoEm: '2026-04-08T10:00', publicador: 'Fabricante do amplificador', licenciado: false, formato: 'PDF', paginas: 64, tamanho: '6 MB', nota: 'Substituída pela edição 3.0, que acompanha o firmware novo.', resumo: 'Manual do fabricante, edição anterior.' },
]);

function midia(): Item[] {
  const m = (codigo: string, titulo: string, espaco: string, dono: string, atualizadoEm: string, info: Partial<NonNullable<Item['midia']>> & Pick<NonNullable<Item['midia']>, 'tipo' | 'familia'>, extra: Partial<Item> = {}): Item => ({
    codigo,
    natureza: 'midia',
    titulo,
    espaco,
    subtipo: info.tipo === 'foto' ? 'Foto' : info.tipo === 'video' ? 'Vídeo' : 'Modelo 3D',
    classe: (info.pessoas ?? 0) > 0 ? 'controlado' : 'publico',
    dono,
    estado: 'ativa',
    atualizadoEm,
    formato: info.tipo === 'foto' ? 'JPG' : info.tipo === 'video' ? 'MP4' : 'STL',
    midia: {
      autor: dono,
      local: 'LABBIO',
      capturadaEm: atualizadoEm.slice(0, 10),
      pessoas: 0,
      consentimento: 'sem-pessoas',
      usos: [],
      ...info,
    },
    ...extra,
  });
  return [
    m('MID-2026-0230', 'Bancada 2 montada', 'nebula', 'gabriela', '2026-11-06T15:20', { tipo: 'foto', familia: 'cortex', local: 'Bancada 2 do LABBIO', usos: ['NCR-0012', 'CR-0117'] }, { tamanho: '4,2 MB', resumo: 'A bancada como estava no disparo da NCR-0012.' }),
    m('MID-2026-0236', 'Bancada 2, detalhe dos eletrodos', 'nebula', 'gabriela', '2026-11-28T10:40', { tipo: 'foto', familia: 'ion', local: 'Bancada 2 do LABBIO', usos: ['NRO-PRO-003-14'] }, { tamanho: '3,8 MB' }),
    m('MID-2026-0231', 'Protótipo B, vista lateral', 'nebula', 'henrique', '2026-10-29T17:05', { tipo: 'foto', familia: 'retina', local: 'LABBIO' }, { tamanho: '5,1 MB' }),
    m('MID-2026-0240', 'Modelo 3D da carcaça', 'nebula', 'henrique', '2026-11-19T11:30', { tipo: 'modelo', familia: 'glia', local: 'Arquivo de projeto' }, { tamanho: '12 MB' }),
    m('MID-2026-0226', 'Placa do amplificador, revisão 3', 'nebula', 'henrique', '2026-11-14T16:45', { tipo: 'foto', familia: 'neuron', local: 'LABBIO' }, { tamanho: '3,3 MB' }),
    m('MID-2026-0218', 'Sessão de teste com voluntária', 'nebula', 'gabriela', '2026-11-11T14:00', { tipo: 'foto', familia: 'cortex', pessoas: 1, consentimento: 'valido', termoVence: '2027-11-11', local: 'Bancada 2 do LABBIO' }, { tamanho: '4,0 MB' }),
    m('MID-2026-0204', 'Vídeo: montagem da bancada 2', 'nebula', 'gabriela', '2026-10-21T10:15', { tipo: 'video', familia: 'ion', pessoas: 1, consentimento: 'valido', termoVence: '2027-10-21', local: 'Bancada 2 do LABBIO' }, { tamanho: '220 MB' }),
    m('MID-2026-0211', 'Equipe no laboratório', 'comunicacao', 'larissa', '2026-10-30T12:00', { tipo: 'foto', familia: 'lumen', pessoas: 5, consentimento: 'vence', termoVence: '2027-02-14', local: 'LABBIO', usos: ['Site institucional'] }, { tamanho: '6,4 MB' }),
    m('MID-2026-0199', 'Oficina de neurociência na escola', 'comunicacao', 'larissa', '2026-09-24T09:30', { tipo: 'foto', familia: 'ritmo', pessoas: 5, consentimento: 'valido', termoVence: '2028-09-01', local: 'Escola parceira', usos: ['Relatório anual'] }, { tamanho: '5,7 MB' }),
    m('MID-2026-0177', 'Feira de inovação, estande', 'comunicacao', 'larissa', '2026-08-15T16:20', { tipo: 'foto', familia: 'iris', pessoas: 6, consentimento: 'sem-termo', local: 'Centro de convenções' }, { tamanho: '4,9 MB' }),
    m('MID-2026-0188', 'Visita técnica ao hospital parceiro', 'clinica', 'felipe', '2026-09-03T11:10', { tipo: 'foto', familia: 'retina', pessoas: 3, consentimento: 'sem-termo', local: 'Hospital parceiro' }, { tamanho: '3,6 MB' }),
    m('MID-2026-0195', 'Peça anatômica digitalizada', 'pesquisa', 'joao', '2026-09-18T15:00', { tipo: 'modelo', familia: 'glia', local: 'LABBIO' }, { estado: 'arquivada', tamanho: '48 MB' }),
  ];
}

/* Revisões contadas à mão para os documentos da história. Os outros
   ganham uma trilha simples, montada pela API simulada. */
export const REVISOES: Record<string, Revisao[]> = {
  'NRO-PRO-004-2': [
    {
      letra: 'D', estado: 'em-revisao', ordem: 'CO-0042', proposta: true, resumo: 'UR-015: confirmação da intenção em duas janelas consecutivas antes do disparo.',
      iteracoes: [
        { n: 1, pessoa: 'bruno', em: '2026-11-21T10:00', nota: 'Cópia de trabalho criada a partir da Rev. C.' },
        { n: 2, pessoa: 'bruno', em: '2026-11-24T16:30', nota: 'UR-015: confirmação da intenção em duas janelas consecutivas.', arquivo: 'NRO-PRO-004-2 USRS DO NEBULA REV. D.docx' },
        { n: 3, pessoa: 'bruno', em: '2026-11-27T11:05', nota: 'UR-015: redação revista após leitura da supervisão.', arquivo: 'NRO-PRO-004-2 USRS DO NEBULA REV. D.docx' },
      ],
    },
    { letra: 'C', estado: 'vigente', ordem: 'CO-0031', data: '2026-11-12', resumo: 'UR-016: aviso sonoro e luminoso antes do disparo.' },
    { letra: 'B', estado: 'substituido', ordem: 'CO-0022', data: '2026-09-02', resumo: 'UR-014: interrupção com um único gesto.' },
    { letra: 'A', estado: 'substituido', ordem: 'CO-0011', data: '2026-06-15', resumo: 'Emissão inicial.' },
  ],
  'NRO-PRO-006-2': [
    {
      letra: 'C', estado: 'em-revisao', ordem: 'CO-0042', proposta: true, resumo: 'Risco R-031, disparo sem intenção, com mitigação por confirmação em duas janelas.',
      iteracoes: [
        { n: 1, pessoa: 'bruno', em: '2026-11-21T10:00', nota: 'Cópia de trabalho criada a partir da Rev. B.' },
        { n: 2, pessoa: 'carla', em: '2026-11-26T17:40', nota: 'Risco R-031, disparo sem intenção: severidade e probabilidade.', arquivo: 'NRO-PRO-006-2 MATRIZ DE RISCOS DO NEBULA REV. C.xlsx' },
        { n: 3, pessoa: 'carla', em: '2026-11-28T14:50', nota: 'Mitigação do R-031 rastreada ao UR-015.', arquivo: 'NRO-PRO-006-2 MATRIZ DE RISCOS DO NEBULA REV. C.xlsx' },
      ],
    },
    {
      letra: 'C', estado: 'rascunho', ordem: 'CO-0045', proposta: true, resumo: 'Escala de severidade com cinco níveis.',
      iteracoes: [{ n: 1, pessoa: 'carla', em: '2026-12-01T11:00', nota: 'Cópia de trabalho criada a partir da Rev. B.' }],
    },
    { letra: 'B', estado: 'vigente', ordem: 'CO-0034', data: '2026-10-30', resumo: 'Riscos do protótipo B.' },
    { letra: 'A', estado: 'substituido', ordem: 'CO-0011', data: '2026-06-15', resumo: 'Emissão inicial.' },
  ],
  'NRO-PRO-005-2': [
    {
      letra: 'B', estado: 'em-revisao', ordem: 'CO-0042', proposta: true, resumo: 'Caso de teste CT-022: confirmação em duas janelas.',
      iteracoes: [
        { n: 1, pessoa: 'bruno', em: '2026-11-21T10:00', nota: 'Cópia de trabalho criada a partir da Rev. A.' },
        { n: 2, pessoa: 'bruno', em: '2026-11-27T18:20', nota: 'Caso de teste CT-022: confirmação em duas janelas.', arquivo: 'NRO-PRO-005-2 PLANO DE VALIDAÇÃO DO NEBULA REV. B.docx' },
      ],
    },
    { letra: 'A', estado: 'vigente', ordem: 'CO-0034', data: '2026-10-30', resumo: 'Emissão inicial.' },
  ],
  'NRO-PRO-015': [
    { letra: 'F', estado: 'vigente', ordem: 'CO-0040', data: '2026-12-03', resumo: 'Calibração antes de cada sessão (5.2); disparo inesperado (7.1).' },
    { letra: 'E', estado: 'substituido', ordem: 'CO-0027', data: '2026-08-11', resumo: 'Bancada 2 incluída no procedimento.' },
    { letra: 'D', estado: 'substituido', ordem: 'CO-0019', data: '2026-05-04', resumo: 'Novo modelo de eletrodo.' },
    { letra: 'C', estado: 'substituido', ordem: 'CO-0012', data: '2026-02-20', resumo: 'Limpeza entre sessões.' },
    { letra: 'B', estado: 'substituido', ordem: 'CO-0007', data: '2025-11-03', resumo: 'Ajustes após o primeiro mês de uso.' },
    { letra: 'A', estado: 'substituido', ordem: 'CO-0003', data: '2025-09-15', resumo: 'Emissão inicial.' },
  ],
  'NRO-CLI-003-1': [
    {
      letra: 'C', estado: 'em-revisao', ordem: 'CO-0043', proposta: true, resumo: 'Linguagem simples e seção de dados pessoais (LGPD).',
      iteracoes: [
        { n: 1, pessoa: 'felipe', em: '2026-11-26T14:20', nota: 'Cópia de trabalho criada a partir da Rev. B.' },
        { n: 2, pessoa: 'felipe', em: '2026-11-27T15:40', nota: 'Seções 1 a 4 em linguagem simples; seção 6, dados pessoais (LGPD).', arquivo: 'NRO-CLI-003-1 TERMO DE CONSENTIMENTO REV. C.docx' },
      ],
    },
    { letra: 'B', estado: 'vigente', ordem: 'CO-0015', data: '2025-11-30', resumo: 'Contato do comitê de ética atualizado.' },
    { letra: 'A', estado: 'substituido', ordem: 'CO-0004', data: '2025-09-20', resumo: 'Emissão inicial.' },
  ],
  'NRO-DIR-005': [
    {
      letra: 'C', estado: 'em-revisao', ordem: 'CO-0041', proposta: true, resumo: 'Nome do departamento corrigido na seção 2.',
      iteracoes: [
        { n: 1, pessoa: 'marcos', em: '2026-11-25T16:00', nota: 'Cópia de trabalho criada a partir da Rev. B.' },
        { n: 2, pessoa: 'marcos', em: '2026-11-25T16:40', nota: 'Seção 2: nome do departamento.', arquivo: 'NRO-DIR-005 POLÍTICA DA QUALIDADE REV. C.docx' },
      ],
    },
    { letra: 'B', estado: 'vigente', ordem: 'CO-0013', data: '2026-03-10', resumo: 'Indicadores da qualidade revistos.' },
    { letra: 'A', estado: 'substituido', ordem: 'CO-0001', data: '2025-07-01', resumo: 'Emissão inicial.' },
  ],
  'NRO-PRO-016': [
    {
      letra: 'D', estado: 'rascunho', ordem: 'CO-0044', proposta: true, resumo: 'Tolerância de impedância dos eletrodos na calibração.',
      iteracoes: [{ n: 1, pessoa: 'diego', em: '2026-12-02T09:00', nota: 'Cópia de trabalho criada a partir da Rev. C.' }],
      checkout: { pessoa: 'diego', em: '2026-12-03T11:20' },
    },
    { letra: 'C', estado: 'vigente', ordem: 'CO-0014', data: '2025-12-20', resumo: 'Tolerância de ganho revista.' },
    { letra: 'B', estado: 'substituido', ordem: 'CO-0006', data: '2025-10-10', resumo: 'Registro da calibração no formulário NRO-CLI-002.' },
    { letra: 'A', estado: 'substituido', ordem: 'CO-0002', data: '2025-08-04', resumo: 'Emissão inicial.' },
  ],
  'NRO-PRO-021-2': [
    {
      letra: 'C', estado: 'rascunho', ordem: 'CO-0044', proposta: true, resumo: 'Verificação de impedância dos eletrodos antes da sessão.',
      iteracoes: [{ n: 1, pessoa: 'diego', em: '2026-12-02T09:00', nota: 'Cópia de trabalho criada a partir da Rev. B.' }],
    },
    { letra: 'B', estado: 'vigente', ordem: 'CO-0036', data: '2026-10-07', resumo: 'Verificação do aterramento da bancada.' },
    { letra: 'A', estado: 'substituido', ordem: 'CO-0026', data: '2026-07-28', resumo: 'Emissão inicial.' },
  ],
};

export const LIGACOES: Record<string, Ligacao[]> = {
  'NRO-PRO-004-2': [
    { codigo: 'NRO-PRO-001-2', tipo: 'Deriva do termo de abertura', sentido: 'vem-de' },
    { codigo: 'REF-0031', tipo: 'Atende à norma', sentido: 'vem-de' },
    { codigo: 'NRO-PRO-006-2', tipo: 'Riscos tratados na matriz', sentido: 'gera' },
    { codigo: 'NRO-PRO-005-2', tipo: 'Verificado pelo plano de validação', sentido: 'gera' },
    { codigo: 'NRO-PRO-020-2', tipo: 'Detalhado na arquitetura', sentido: 'gera' },
    { codigo: 'NRO-PRO-003-14', tipo: 'Usado no teste da sessão 14 (Rev. C)', sentido: 'usado-em' },
    { codigo: 'NRO-PRO-003-15', tipo: 'Em uso no teste de hoje (Rev. C)', sentido: 'usado-em' },
    { codigo: 'MID-2026-0230', tipo: 'Evidência da NCR-0012', sentido: 'usado-em' },
  ],
  'NRO-PRO-006-2': [
    { codigo: 'NRO-PRO-019-2', tipo: 'Segue o plano de gestão de risco', sentido: 'vem-de' },
    { codigo: 'REF-0022', tipo: 'Atende à norma', sentido: 'vem-de' },
    { codigo: 'NRO-PRO-004-2', tipo: 'Trata os riscos dos requisitos', sentido: 'vem-de' },
    { codigo: 'NRO-PRO-005-2', tipo: 'Mitigações verificadas no plano', sentido: 'gera' },
  ],
  'NRO-PRO-005-2': [
    { codigo: 'NRO-PRO-004-2', tipo: 'Verifica os requisitos', sentido: 'vem-de' },
    { codigo: 'NRO-PRO-003-13', tipo: 'Executado na sessão 13', sentido: 'usado-em' },
    { codigo: 'NRO-PRO-003-14', tipo: 'Executado na sessão 14', sentido: 'usado-em' },
  ],
  'NRO-PRO-015': [
    { codigo: 'NRO-PRO-016', tipo: 'Usa a calibração', sentido: 'vem-de' },
    { codigo: 'NRO-PRO-021-2', tipo: 'Checklist da sessão', sentido: 'gera' },
    { codigo: 'NRO-PES-020-1', tipo: 'Treinamento da Rev. F', sentido: 'usado-em' },
  ],
  'NRO-PRO-003-14': [
    { codigo: 'NRO-PRO-005-2', tipo: 'Executa o plano de validação', sentido: 'vem-de' },
    { codigo: 'NRO-PRO-004-2', tipo: 'Usou a USRS, Rev. C', sentido: 'vem-de' },
    { codigo: 'MID-2026-0236', tipo: 'Foto dos eletrodos', sentido: 'usado-em' },
  ],
  'MID-2026-0230': [
    { codigo: 'NRO-PRO-004-2', tipo: 'Evidência do pedido CR-0117', sentido: 'vem-de' },
  ],
};

const t = (pessoa: string, em?: string): Ciencia => (em ? { pessoa, em } : { pessoa });

export const CIENCIAS: Record<string, { revisao: string; exige: 'ciencia' | 'treinamento'; lista: Ciencia[] }> = {
  'NRO-PRO-004-2': {
    revisao: 'C',
    exige: 'ciencia',
    lista: [
      t('carla', '2026-11-12T17:40'), t('bruno', '2026-11-12T18:02'), t('diego', '2026-11-13T08:15'), t('ana', '2026-11-12T17:25'),
      t('gabriela', '2026-11-13T09:00'), t('henrique', '2026-11-13T10:12'), t('elisa', '2026-11-14T11:30'), t('joao', '2026-11-14T15:45'),
      t('isabela', '2026-11-16T09:20'), t('marcos', '2026-11-17T08:05'), t('larissa', '2026-11-18T14:10'), t('felipe'),
    ],
  },
};

export const EVENTOS_ITEM: Record<string, Evento[]> = {
  'NRO-PRO-004-2': [
    { em: '2026-12-02T10:05', pessoa: 'carla', texto: 'aprovou a CO-0042 (Owner)', ref: 'CO-0042' },
    { em: '2026-12-01T16:40', pessoa: 'diego', texto: 'emitiu parecer favorável à Rev. D proposta (Reviewer)', ref: 'CO-0042' },
    { em: '2026-11-28T15:12', pessoa: 'bruno', texto: 'submeteu a CO-0042: In Review, item em lock', ref: 'CO-0042' },
    { em: '2026-11-27T11:05', pessoa: 'bruno', texto: 'fez check-in da iteração D.3', ref: 'CO-0042' },
    { em: '2026-11-24T16:30', pessoa: 'bruno', texto: 'fez check-in da iteração D.2', ref: 'CO-0042' },
    { em: '2026-11-21T10:00', pessoa: 'bruno', texto: 'criou a cópia de trabalho da Rev. D (D.1)', ref: 'CO-0042' },
    { em: '2026-11-20T09:30', pessoa: 'carla', texto: 'abriu a CO-0042 a partir do CR-0117', ref: 'CO-0042' },
    { em: '2026-11-19T14:02', pessoa: 'bruno', texto: 'emitiu cópia de consulta da Rev. C' },
    { em: '2026-11-13T09:10', pessoa: 'ana', texto: 'emitiu a cópia controlada nº 1 da Rev. C (Bancada 2 do LABBIO)' },
    { em: '2026-11-12T17:20', pessoa: 'ana', texto: 'fez o release da Rev. C pela CO-0031', ref: 'CO-0031' },
  ],
  'NRO-PRO-015': [
    { em: '2026-12-03T17:30', pessoa: 'ana', texto: 'emitiu a cópia controlada nº 3 da Rev. F (Bancada 1 do LABBIO)' },
    { em: '2026-12-03T17:05', pessoa: 'ana', texto: 'fez o release da Rev. F pela CO-0040', ref: 'CO-0040' },
    { em: '2026-12-03T17:05', pessoa: 'ana', texto: 'abriu o recolhimento das cópias controladas nº 1 e nº 2 da Rev. E' },
    { em: '2026-12-01T10:20', pessoa: 'ana', texto: 'aprovou a CO-0040 (Qualidade)', ref: 'CO-0040' },
  ],
};

EVENTOS_ITEM['NRO-PRO-016'] = [
  { em: '2026-12-03T11:20', pessoa: 'diego', texto: 'fez check-out da Rev. D proposta', ref: 'CO-0044' },
  { em: '2026-12-02T09:00', pessoa: 'diego', texto: 'criou a cópia de trabalho da Rev. D (D.1)', ref: 'CO-0044' },
  { em: '2026-12-02T09:00', pessoa: 'diego', texto: 'abriu a CO-0044 a partir do CR-0122', ref: 'CO-0044' },
];

const CONTEUDOS: Record<string, Conteudo> = {
  'NRO-PRO-004-2': {
    secoes: [
      {
        titulo: '1. Objetivo',
        linhas: [{ texto: 'Este documento especifica os requisitos do usuário do Nebula, em linguagem de uso, como entrada para os requisitos de sistema e para a validação.' }],
      },
      {
        titulo: '4. Segurança do usuário',
        linhas: [
          { id: 'UR-014', desde: 'B', texto: 'O usuário deve conseguir interromper a estimulação a qualquer momento, com um único gesto.' },
          {
            id: 'UR-015',
            texto: 'O sistema deve disparar estímulo somente depois de detectar a intenção do usuário.',
            novo: { letra: 'D', texto: 'O sistema deve disparar estímulo somente depois de confirmar a intenção do usuário em duas janelas consecutivas.' },
          },
          { id: 'UR-016', desde: 'C', texto: 'O usuário deve ser avisado, por som e luz, antes de cada disparo.' },
        ],
      },
    ],
  },
};

export function conteudoDe(codigo: string): Conteudo | null {
  return CONTEUDOS[codigo] ?? null;
}

export const COPIAS: CopiaControlada[] = [
  { item: 'NRO-PRO-004-2', revisao: 'C', numero: 1, local: 'Bancada 2 do LABBIO', emitidaEm: '2026-11-13T09:10', emitidaPor: 'ana' },
  { item: 'NRO-PRO-015', revisao: 'E', numero: 1, local: 'Bancada 1 do LABBIO', emitidaEm: '2026-08-12T10:00', emitidaPor: 'ana', recolherDesde: '2026-12-03' },
  { item: 'NRO-PRO-015', revisao: 'E', numero: 2, local: 'Bancada 2 do LABBIO', emitidaEm: '2026-08-12T10:05', emitidaPor: 'ana', recolherDesde: '2026-12-03' },
  { item: 'NRO-PRO-015', revisao: 'F', numero: 3, local: 'Bancada 1 do LABBIO', emitidaEm: '2026-12-03T17:30', emitidaPor: 'ana' },
];

/* As cópias emitidas antes do dia da história. O código de controle é o
   SHA-256 do que a legenda imprime (conteudoDoControle), calculado na
   emissão; aqui, já calculado. */
export const EMISSOES: Emissao[] = [
  { verificador: 'H8RT-4KWN-2D7Q', controle: '1FD7A7F7', item: 'NRO-PRO-004-2', titulo: 'USRS do Nebula', revisao: 'C', estadoRevisao: 'vigente', finalidade: 'consulta', pessoa: 'bruno', em: '2026-11-19T14:02', folhaDeControle: false, sha256: SHA('7b3e9a1f04c8d62e5a90b7c31f4e8d26a0c5b9e3') },
  { verificador: '7MZC-Q3PA-K91F', controle: 'C84FE81A', item: 'NRO-PRO-004-2', titulo: 'USRS do Nebula', revisao: 'C', estadoRevisao: 'vigente', finalidade: 'controlada', destino: 'Bancada 2 do LABBIO', numeroCopia: 1, pessoa: 'ana', em: '2026-11-13T09:10', folhaDeControle: true, sha256: SHA('7b3e9a1f04c8d62e5a90b7c31f4e8d26a0c5b9e3') },
  { verificador: 'B4XE-6NVR-03GS', controle: 'DD7F3A70', item: 'NRO-PRO-015', titulo: 'Procedimento de uso da bancada de estimulação', revisao: 'E', estadoRevisao: 'vigente', finalidade: 'controlada', destino: 'Bancada 1 do LABBIO', numeroCopia: 1, pessoa: 'ana', em: '2026-08-12T10:00', folhaDeControle: true, sha256: SHA('5e0a9c3d81b7f24e6c0a5d93b8e12f7a4c6d0b38') },
  { verificador: 'P2KD-9WQH-T5MB', controle: '713F1B74', item: 'NRO-PRO-015', titulo: 'Procedimento de uso da bancada de estimulação', revisao: 'E', estadoRevisao: 'vigente', finalidade: 'controlada', destino: 'Bancada 2 do LABBIO', numeroCopia: 2, pessoa: 'ana', em: '2026-08-12T10:05', folhaDeControle: true, sha256: SHA('5e0a9c3d81b7f24e6c0a5d93b8e12f7a4c6d0b38') },
  { verificador: 'Z7FA-1CRN-8YJE', controle: 'B5A0625E', item: 'NRO-PRO-015', titulo: 'Procedimento de uso da bancada de estimulação', revisao: 'F', estadoRevisao: 'vigente', finalidade: 'controlada', destino: 'Bancada 1 do LABBIO', numeroCopia: 3, pessoa: 'ana', em: '2026-12-03T17:30', folhaDeControle: true, sha256: SHA('8a4d1c0e72b9f36e5d0a8c41b7e29f3d6c05a1b8') },
];

const ap = (funcao: OrdemMudanca['aprovacoes'][number]['funcao'], pessoa: string, tipo: 'parecer' | 'aprovacao', estado: OrdemMudanca['aprovacoes'][number]['estado'], em?: string, comentario?: string) => ({ funcao, pessoa, tipo, estado, ...(em ? { em } : {}), ...(comentario ? { comentario } : {}) });

export const ORDENS: OrdemMudanca[] = [
  {
    codigo: 'CO-0042',
    titulo: 'Confirmação da intenção em duas janelas antes do disparo',
    rito: 'critico',
    estado: 'em-aprovacao',
    dona: 'carla',
    abertaEm: '2026-11-20T09:30',
    origem: ['NCR-0012', 'CAPA-0005', 'CR-0117'],
    itens: [
      { codigo: 'NRO-PRO-004-2', de: 'C', para: 'D', resumo: 'UR-015: confirmação da intenção em duas janelas consecutivas.' },
      { codigo: 'NRO-PRO-006-2', de: 'B', para: 'C', resumo: 'Risco R-031, disparo sem intenção, com mitigação.' },
      { codigo: 'NRO-PRO-005-2', de: 'A', para: 'B', resumo: 'Caso de teste CT-022: confirmação em duas janelas.' },
    ],
    impacto: [
      { pergunta: 'Documentos relacionados', resposta: 'NRO-PRO-020-2 (arquitetura) e NRO-PRO-015 (uso da bancada): verificados, sem alteração.' },
      { pergunta: 'Segurança do usuário', resposta: 'Afetada. Matriz de riscos incluída nos itens afetados.' },
      { pergunta: 'Testes em andamento', resposta: 'Sessão 15 (NRO-PRO-003-15) executada com a Rev. C até o release.' },
      { pergunta: 'Ciência ou treinamento', resposta: 'Treinamento para a operação da bancada; ciência para a equipe do Nebula.' },
      { pergunta: 'Cópias controladas', resposta: 'Recolhimento da cópia nº 1 da Rev. C (Bancada 2 do LABBIO).' },
      { pergunta: 'Regulatório', resposta: 'Sem alteração da classe de risco do produto.' },
    ],
    aprovacoes: [
      ap('revisor', 'diego', 'parecer', 'favoravel', '2026-12-01T16:40', 'Limiares das duas janelas conferidos com os dados das sessões 12 a 14.'),
      ap('dona', 'carla', 'aprovacao', 'aprovou', '2026-12-02T10:05', 'De acordo. A confirmação em duas janelas trata a causa da NCR-0012.'),
      ap('qualidade', 'ana', 'aprovacao', 'pendente'),
      ap('comite', 'elisa', 'aprovacao', 'pendente'),
    ],
    conflito: { ordem: 'CO-0045', item: 'NRO-PRO-006-2', texto: 'A CO-0045 também altera a NRO-PRO-006-2. Release desta CO primeiro; a proposta da CO-0045 passa a partir da Rev. C.' },
    lock: { motivo: 'submissao', pessoa: 'bruno', em: '2026-11-28T15:12' },
    depois: [
      'Rev. D da USRS, Rev. C da matriz de riscos e Rev. B do plano de validação em Released.',
      'Revisões anteriores em Superseded: consulta mantida, cópias com a marca SUPERSEDED.',
      'Aviso de revisão para o Nebula: treinamento para a operação da bancada; ciência para os demais.',
      'Cópia controlada nº 1 da Rev. C (Bancada 2 do LABBIO) em recolhimento.',
    ],
    eventos: [
      { em: '2026-12-02T10:05', pessoa: 'carla', texto: 'aprovou (Owner)' },
      { em: '2026-12-01T16:40', pessoa: 'diego', texto: 'emitiu parecer favorável (Reviewer)' },
      { em: '2026-11-28T15:12', pessoa: 'bruno', texto: 'submeteu a CO: In Review; itens afetados em lock' },
      { em: '2026-11-21T10:00', pessoa: 'bruno', texto: 'criou as cópias de trabalho dos itens afetados' },
      { em: '2026-11-20T09:30', pessoa: 'carla', texto: 'abriu a CO a partir do CR-0117' },
    ],
  },
  {
    codigo: 'CO-0040',
    titulo: 'Verificação da calibração antes de cada sessão',
    rito: 'padrao',
    estado: 'liberada',
    dona: 'diego',
    abertaEm: '2026-11-10T14:00',
    liberadaEm: '2026-12-03T17:05',
    origem: ['NCR-0012'],
    itens: [{ codigo: 'NRO-PRO-015', de: 'E', para: 'F', resumo: 'Calibração antes de cada sessão (5.2); disparo inesperado (7.1).' }],
    impacto: [
      { pergunta: 'Segurança do usuário', resposta: 'Redução de risco; matriz de riscos sem alteração.' },
      { pergunta: 'Ciência ou treinamento', resposta: 'Ciência para a operação da bancada.' },
      { pergunta: 'Cópias controladas', resposta: 'Recolhimento das cópias nº 1 e nº 2 da Rev. E.' },
    ],
    aprovacoes: [
      ap('revisor', 'gabriela', 'parecer', 'favoravel', '2026-11-27T11:00'),
      ap('dona', 'diego', 'aprovacao', 'aprovou', '2026-11-28T09:40'),
      ap('qualidade', 'ana', 'aprovacao', 'aprovou', '2026-12-01T10:20'),
    ],
    depois: ['Rev. F em Released desde 03/12/2026.'],
    eventos: [
      { em: '2026-12-03T17:05', pessoa: 'ana', texto: 'fez o release: Rev. F em Released' },
      { em: '2026-12-01T10:20', pessoa: 'ana', texto: 'aprovou (Qualidade)' },
      { em: '2026-11-28T09:40', pessoa: 'diego', texto: 'aprovou (Owner)' },
      { em: '2026-11-27T11:00', pessoa: 'gabriela', texto: 'emitiu parecer favorável (Reviewer)' },
    ],
  },
  {
    codigo: 'CO-0041',
    titulo: 'Nome do departamento na seção 2',
    rito: 'editorial',
    estado: 'em-aprovacao',
    dona: 'marcos',
    abertaEm: '2026-11-25T16:00',
    origem: ['CR-0116'],
    itens: [{ codigo: 'NRO-DIR-005', de: 'B', para: 'C', resumo: 'Nome do departamento corrigido na seção 2.' }],
    impacto: [{ pergunta: 'Segurança do usuário', resposta: 'Não afetada. Alteração editorial.' }],
    aprovacoes: [ap('dona', 'marcos', 'aprovacao', 'pendente')],
    lock: { motivo: 'submissao', pessoa: 'marcos', em: '2026-11-25T17:00' },
    depois: ['Rev. C em Released. Sem aviso de revisão: workflow Editorial.'],
    eventos: [
      { em: '2026-11-25T17:00', pessoa: 'marcos', texto: 'submeteu a CO: In Approval; item afetado em lock' },
      { em: '2026-11-25T16:40', pessoa: 'marcos', texto: 'fez check-in da iteração C.2' },
      { em: '2026-11-25T16:00', pessoa: 'marcos', texto: 'abriu a CO a partir do CR-0116' },
    ],
  },
  {
    codigo: 'CO-0043',
    titulo: 'TCLE em linguagem simples',
    rito: 'critico',
    estado: 'em-revisao',
    dona: 'felipe',
    abertaEm: '2026-11-26T14:20',
    origem: ['CR-0118'],
    itens: [{ codigo: 'NRO-CLI-003-1', de: 'B', para: 'C', resumo: 'Linguagem simples e seção de dados pessoais (LGPD).' }],
    impacto: [{ pergunta: 'Regulatório', resposta: 'Afetado. Aprovação do TCLE novo pelo comitê de ética em pesquisa (CEP).' }],
    aprovacoes: [
      ap('revisor', 'isabela', 'parecer', 'pendente'),
      ap('dona', 'felipe', 'aprovacao', 'pendente'),
      ap('qualidade', 'ana', 'aprovacao', 'pendente'),
      ap('comite', 'elisa', 'aprovacao', 'pendente'),
    ],
    lock: { motivo: 'submissao', pessoa: 'felipe', em: '2026-11-27T16:00' },
    depois: ['Rev. C em Released; sessões novas com o TCLE da Rev. C.'],
    eventos: [
      { em: '2026-11-27T16:00', pessoa: 'felipe', texto: 'submeteu a CO: In Review; item afetado em lock' },
      { em: '2026-11-27T15:40', pessoa: 'felipe', texto: 'fez check-in da iteração C.2' },
      { em: '2026-11-26T14:20', pessoa: 'felipe', texto: 'abriu a CO a partir do CR-0118' },
    ],
  },
  {
    codigo: 'CO-0044',
    titulo: 'Tolerância de impedância dos eletrodos',
    rito: 'padrao',
    estado: 'em-preparacao',
    dona: 'diego',
    abertaEm: '2026-12-02T09:00',
    origem: ['NCR-0013', 'CR-0122'],
    itens: [
      { codigo: 'NRO-PRO-016', de: 'C', para: 'D', resumo: 'Tolerância de impedância dos eletrodos na calibração.' },
      { codigo: 'NRO-PRO-021-2', de: 'B', para: 'C', resumo: 'Verificação de impedância dos eletrodos antes da sessão.' },
    ],
    impacto: [
      { pergunta: 'Segurança do usuário', resposta: 'Redução de risco; matriz de riscos sem alteração.' },
      { pergunta: 'Ciência ou treinamento', resposta: 'Ciência para a operação da bancada.' },
      { pergunta: 'Cópias controladas', resposta: 'Sem cópias controladas emitidas dos itens afetados.' },
    ],
    aprovacoes: [
      ap('revisor', 'gabriela', 'parecer', 'pendente'),
      ap('dona', 'diego', 'aprovacao', 'pendente'),
      ap('qualidade', 'ana', 'aprovacao', 'pendente'),
    ],
    depois: ['Rev. D do procedimento de calibração e Rev. C do checklist em Released.', 'Aviso de revisão para a operação da bancada: ciência.'],
    eventos: [
      { em: '2026-12-03T11:20', pessoa: 'diego', texto: 'fez check-out da NRO-PRO-016 (Rev. D proposta)' },
      { em: '2026-12-02T09:00', pessoa: 'diego', texto: 'criou as cópias de trabalho dos itens afetados' },
      { em: '2026-12-02T09:00', pessoa: 'diego', texto: 'abriu a CO a partir do CR-0122' },
    ],
  },
  {
    codigo: 'CO-0045',
    titulo: 'Escala de severidade da matriz de riscos',
    rito: 'padrao',
    estado: 'em-preparacao',
    dona: 'carla',
    abertaEm: '2026-12-01T11:00',
    origem: ['CR-0120'],
    itens: [{ codigo: 'NRO-PRO-006-2', de: 'B', para: 'C', resumo: 'Escala de severidade com cinco níveis.' }],
    impacto: [{ pergunta: 'Segurança do usuário', resposta: 'Indefinido. Confirmação pela Qualidade.' }],
    aprovacoes: [
      ap('revisor', 'diego', 'parecer', 'pendente'),
      ap('dona', 'carla', 'aprovacao', 'pendente'),
      ap('qualidade', 'ana', 'aprovacao', 'pendente'),
    ],
    conflito: { ordem: 'CO-0042', item: 'NRO-PRO-006-2', texto: 'A NRO-PRO-006-2 também é item afetado da CO-0042 (In Approval). Branch em lock até o release da CO-0042; depois, a proposta passa a partir da Rev. C.' },
    lock: { motivo: 'qualidade', pessoa: 'ana', em: '2026-12-01T14:00', nota: 'Release da CO-0042 pendente: mesmo item afetado (NRO-PRO-006-2).' },
    depois: ['Matriz de riscos com a escala de severidade de cinco níveis em Released.'],
    eventos: [
      { em: '2026-12-01T14:00', pessoa: 'ana', texto: 'aplicou lock no branch: release da CO-0042 pendente' },
      { em: '2026-12-01T11:00', pessoa: 'carla', texto: 'criou a cópia de trabalho da NRO-PRO-006-2 (C.1)' },
      { em: '2026-12-01T11:00', pessoa: 'carla', texto: 'abriu a CO a partir do CR-0120' },
    ],
  },
];

export const PEDIDOS: PedidoMudanca[] = [
  { codigo: 'CR-0117', titulo: 'Confirmação da intenção em duas janelas antes do disparo', item: 'NRO-PRO-004-2', itensJunto: ['NRO-PRO-006-2', 'NRO-PRO-005-2'], problema: 'Na bancada 2, um estímulo foi disparado sem intenção detectada. A análise da NCR-0012 mostrou que uma janela só não basta.', origem: 'CAPA-0005, ação corretiva', evidencia: 'MID-2026-0230', respostas: ['sim', 'sim', 'nao', 'nao'], rito: 'critico', estado: 'aceito', abertoPor: 'bruno', abertoEm: '2026-11-18T11:20', ordem: 'CO-0042' },
  { codigo: 'CR-0119', titulo: 'Padronizar o nome dos arquivos de sessão', item: 'NRO-PRO-015', itensJunto: [], problema: 'Cada bancada nomeia os arquivos de um jeito, e a busca pelos dados de uma sessão demora.', origem: 'Melhoria', respostas: ['nao', 'nao', 'nao-sei', 'nao'], rito: 'padrao', estado: 'em-triagem', abertoPor: 'carla', abertoEm: '2026-11-30T10:15' },
  { codigo: 'CR-0120', titulo: 'Revisar a escala de severidade da matriz', item: 'NRO-PRO-006-2', itensJunto: [], problema: 'Quatro níveis de severidade não separam bem os riscos leves dos moderados.', origem: 'Melhoria', respostas: ['nao-sei', 'nao', 'nao', 'nao'], rito: 'padrao', estado: 'aceito', abertoPor: 'diego', abertoEm: '2026-11-29T09:00', ordem: 'CO-0045' },
  { codigo: 'CR-0121', titulo: 'Incluir a calibração do amplificador no checklist', item: 'NRO-PRO-021-2', itensJunto: ['NRO-PRO-016'], problema: 'A Rev. F do uso da bancada pede calibração antes de cada sessão, mas o checklist ainda não tem esse passo.', origem: 'Mudança de outro documento', respostas: ['nao', 'nao', 'nao', 'nao'], rito: 'padrao', estado: 'em-triagem', abertoPor: 'gabriela', abertoEm: '2026-12-03T18:30' },
  { codigo: 'CR-0122', titulo: 'Tolerância de impedância dos eletrodos', item: 'NRO-PRO-016', itensJunto: ['NRO-PRO-021-2'], problema: 'Na sessão 14, eletrodo com impedância alta sem critério de rejeição no procedimento de calibração (NCR-0013).', origem: 'NCR-0013', respostas: ['nao', 'nao', 'nao', 'nao'], rito: 'padrao', estado: 'aceito', abertoPor: 'bruno', abertoEm: '2026-12-01T15:30', ordem: 'CO-0044' },
];

export const RNCS: NaoConformidade[] = [
  { codigo: 'NCR-0013', titulo: 'Eletrodo com impedância alta na sessão 14', estado: 'em-analise', abertaEm: '2026-11-28', responsavel: 'bruno' },
  { codigo: 'NCR-0012', titulo: 'Estímulo disparado sem intenção detectada na bancada 2', estado: 'em-acao', abertaEm: '2026-11-06', responsavel: 'carla' },
  { codigo: 'NCR-0011', titulo: 'Cópia vencida do procedimento em uso na bancada 1', estado: 'fechada', abertaEm: '2026-09-15', responsavel: 'ana' },
];

export const CAPAS: Capa[] = [
  { codigo: 'CAPA-0005', titulo: 'Confirmação em duas janelas antes do disparo', estado: 'em-acao', origem: 'NCR-0012', prazo: '2026-12-18', responsavel: 'carla' },
  { codigo: 'CAPA-0004', titulo: 'Recolher cópias controladas no release', estado: 'eficaz', origem: 'NCR-0011', prazo: '2026-10-30', responsavel: 'ana' },
  { codigo: 'CAPA-0003', titulo: 'Treinamento de calibração para quem chega', estado: 'verificar', origem: 'NCR-0009', prazo: '2026-12-10', responsavel: 'diego' },
];

export const AVISOS: Aviso[] = [
  {
    id: 'AV-0040',
    ordem: 'CO-0040',
    item: 'NRO-PRO-015',
    revisao: 'F',
    anterior: 'E',
    publicadoEm: '2026-12-03T17:05',
    exige: 'ciencia',
    origem: 'NCR-0012',
    mudancas: [
      { secao: '5.2', texto: 'Verificação da calibração do amplificador antes de cada sessão.' },
      { secao: '7.1', texto: 'Disparo inesperado: interrupção da sessão e abertura de NCR.' },
      { secao: 'Anexo B', texto: 'Contato da Qualidade atualizado.' },
    ],
    ciencia: [
      t('carla'), t('felipe'), t('isabela'), t('bruno', '2026-12-03T17:40'), t('gabriela', '2026-12-03T17:22'),
      t('henrique', '2026-12-03T18:05'), t('joao', '2026-12-04T08:31'), t('ana', '2026-12-03T17:10'),
    ],
  },
  {
    id: 'AV-0038',
    ordem: 'CO-0038',
    item: 'NRO-PUB-002',
    revisao: 'D',
    anterior: 'C',
    publicadoEm: '2026-08-18T16:30',
    exige: 'ciencia',
    mudancas: [{ secao: '3', texto: 'Emissores CLI e REL incluídos.' }],
    ciencia: [t('carla', '2026-08-19T09:12'), t('ana', '2026-08-18T16:40'), t('bruno', '2026-08-19T10:00')],
  },
];

export const PROJETOS: Projeto[] = [
  {
    id: 'nebula',
    nome: 'Nebula',
    espaco: 'nebula',
    descricao: 'Interface cérebro-máquina para reabilitação: detecção da intenção de movimento e resposta por estimulação.',
    fases: [
      { id: 'planejamento', nome: 'Planejamento', estado: 'feita', entregas: [{ codigo: 'NRO-PRO-001-2', titulo: 'Termo de abertura do projeto' }, { codigo: 'NRO-PRO-019-2', titulo: 'Plano de gestão de risco' }] },
      { id: 'entradas', nome: 'Entradas', estado: 'feita', entregas: [{ codigo: 'NRO-PRO-004-2', titulo: 'Requisitos do usuário (USRS)' }, { codigo: 'NRO-PRO-006-2', titulo: 'Matriz de riscos' }] },
      { id: 'saidas', nome: 'Saídas', estado: 'feita', entregas: [{ codigo: 'NRO-PRO-020-2', titulo: 'Arquitetura do sistema' }, { codigo: 'MID-2026-0240', titulo: 'Modelo 3D da carcaça' }] },
      { id: 'verificacao', nome: 'Verificação', estado: 'atual', entregas: [{ codigo: 'NRO-PRO-005-2', titulo: 'Plano de validação' }, { codigo: 'NRO-PRO-003-14', titulo: 'Teste de bancada, sessão 14' }, { codigo: 'NRO-PRO-021-2', titulo: 'Checklist da sessão de bancada' }] },
      { id: 'validacao', nome: 'Validação', estado: 'futura', entregas: [{ titulo: 'Relatório de validação com usuários' }] },
      { id: 'transferencia', nome: 'Transferência', estado: 'futura', entregas: [{ titulo: 'Instruções de fabricação' }] },
    ],
    linhasDeBase: [
      { nome: 'Protótipo B', data: '2026-10-30', itens: 9, nota: 'Baseline anterior à bancada 2. Referência da NCR-0012.' },
      { nome: 'Protótipo A', data: '2026-06-12', itens: 6, nota: 'Primeira montagem completa.' },
    ],
    equipe: [
      { pessoa: 'carla', papel: 'Supervisão; owner da USRS e da matriz de riscos' },
      { pessoa: 'bruno', papel: 'Autor da USRS e do plano de validação' },
      { pessoa: 'henrique', papel: 'Hardware e arquitetura' },
      { pessoa: 'gabriela', papel: 'Operação da bancada e registros de sessão' },
      { pessoa: 'diego', papel: 'Reviewer' },
      { pessoa: 'ana', papel: 'Qualidade' },
      { pessoa: 'elisa', papel: 'CCB' },
    ],
  },
];

/** O que cada pessoa abriu há pouco, para a mesa. */
export const VISTOS: Record<string, string[]> = {
  carla: ['NRO-PRO-004-2', 'NRO-PRO-006-2', 'MID-2026-0230', 'REF-0031'],
  ana: ['NRO-PRO-015', 'NRO-CLI-003-1', 'NRO-PUB-005'],
  elisa: ['ARQ-2026-0857', 'NRO-DIR-005'],
};

/* ---------- mídia: autorizações de imagem ---------- */

/** O termo como o servidor guarda: a situação, a validade e as pastas saem da leitura. */
export type TermoGuardado = Omit<AutorizacaoImagem, 'situacao' | 'validaAte' | 'pastas'>;

/* O cadastro da história: um termo por pessoa, assinado uma vez e válido
   em qualquer pasta por cinco anos. Equipe com termo desde a admissão;
   visitantes e convidados com termo emitido para a captação. */
function termo(
  n: number,
  pessoa: string | null,
  emitidaEm: string,
  verificador: string,
  controle: string,
  assinadaEm?: string,
  extra: Partial<TermoGuardado> = {},
): TermoGuardado {
  return {
    codigo: `NRO-MKT-006-${n}`,
    ...(pessoa ? { pessoa } : { emBranco: true }),
    verificador,
    controle,
    emitidaEm,
    emitidaPor: 'larissa',
    ...(assinadaEm ? { assinatura: { data: assinadaEm, registradaPor: 'larissa', registradaEm: `${assinadaEm}T18:00` } } : {}),
    ...extra,
  };
}

export const AUTORIZACOES: TermoGuardado[] = [
  termo(1, 'Marcos Vieira', '2021-08-27T10:00', 'APNP-6QQM-Z5Z9', 'CDE0960E', '2021-08-30'),
  termo(2, 'Bruno Carvalho', '2022-02-10T14:00', 'ZBKJ-K1D3-V1P0', '6C61504B', '2022-02-14'),
  termo(3, 'Carla Mendes', '2023-05-12T11:00', 'ACDA-TYR6-842R', '5A845841', '2023-05-15'),
  termo(4, 'Diego Santos', '2023-08-30T09:30', '343Q-Y2CD-GT0Y', '8AD89CD0', '2023-09-01'),
  termo(5, 'Gabriela Lima', '2024-08-01T10:00', 'K3ZC-88WF-4W0N', '493C49F8', '2024-08-05'),
  termo(6, 'Larissa Costa', '2025-03-07T15:00', 'JZJG-SMYP-S6E7', 'DB0F7FFD', '2025-03-10'),
  termo(7, 'Felipe Araújo', '2025-06-02T09:00', 'Y5C1-PX1D-V7WK', '638F5094', '2025-06-03'),
  termo(8, 'Isabela Nunes', '2025-06-02T09:00', 'BYXX-GT0N-CV1N', 'C6CAEC06', '2025-06-03'),
  // feira de inovação: seis termos nominais e duas vias em branco, na véspera
  termo(9, 'Rafael Teixeira', '2026-08-14T15:20', 'JHV3-06Y1-VT2B', '71083586', '2026-08-15'),
  termo(10, 'Juliana Prado', '2026-08-14T15:20', 'MF0J-DAWJ-4R6N', '26B556AE', '2026-08-15'),
  termo(11, 'Tiago Moreira', '2026-08-14T15:20', 'C1MN-XADT-ENQ9', '150ED7B4'),
  termo(12, 'Camila Duarte', '2026-08-14T15:20', 'GBJZ-R38F-Z9C4', '39F34862'),
  termo(13, 'Lucas Fernandes', '2026-08-14T15:20', 'WKRY-B0NP-MMQB', '4EAA1298', '2026-08-15', {
    revogacao: { data: '2026-11-10', nota: 'Pedido por e-mail à Comunicação em 10/11/2026.', registradaPor: 'larissa', registradaEm: '2026-11-10T16:05' },
  }),
  termo(14, 'Beatriz Gomes', '2026-08-14T15:20', 'PXK0-A9NG-8QCN', '7D291D25'),
  termo(15, null, '2026-08-14T15:20', 'M4WJ-HH48-AD2A', '9B2D9497', '2026-08-15', { pessoa: 'Sofia Ramos' }),
  termo(16, null, '2026-08-14T15:20', '4RWA-97B9-5KDB', 'A61E96CC'),
  // oficina na escola: a professora e duas vias em branco, assinadas pelos responsáveis
  termo(17, 'Patrícia Mendonça', '2026-09-21T10:00', 'ZK9T-EZXC-D7NY', 'C6D006E7', '2026-09-24'),
  termo(18, null, '2026-09-21T10:00', '5R04-BVM6-D8PR', '87ACAE08', '2026-09-24', { pessoa: 'Laura Martins' }),
  termo(19, null, '2026-09-21T10:00', 'Z6D0-G9HQ-XYP8', '3299445C', '2026-09-24', { pessoa: 'Gabriel Oliveira' }),
  termo(20, 'Henrique Souza', '2026-10-06T11:00', 'ZS1H-PW58-BJV0', 'FD66FA71', '2026-10-08'),
];

/* ---------- mídia: pastas ---------- */

/** A pasta como o servidor guarda: os nomes das pessoas; o termo de cada uma vem do cadastro, na leitura. */
export type PastaGuardada = Omit<PastaMidia, 'direitos'> & {
  direitos: { pessoas: boolean; declaracao: DireitosImagem['declaracao']; retratados: string[] };
};

/* Os arquivos de uma pasta da história: o nome com que chegaram e o nome
   do padrão, {nome da pasta} {AAAA-MM-DD} {NNN}. Sem a foto de verdade: a
   cor da família faz as vezes da miniatura. */
function arquivos(
  pasta: string,
  nome: string,
  dataPasta: string,
  pessoa: string,
  em: string,
  lista: Array<[original: string, tipo: 'foto' | 'video', kb: number, familia: NonNullable<PastaMidia['arquivos'][number]['familia']>, tags: string[]]>,
): PastaMidia['arquivos'] {
  return lista.map(([original, tipo, kb, familia, tags], i) => ({
    id: `${pasta}-${String(i + 1).padStart(3, '0')}`,
    original,
    nome: `${nome} ${dataPasta} ${String(i + 1).padStart(3, '0')}.${tipo === 'foto' ? 'jpg' : 'mp4'}`,
    tipo,
    bytes: kb * 1024,
    tags,
    enviadoPor: pessoa,
    enviadoEm: em,
    familia,
  }));
}

const comPessoas = (pessoa: string, em: string, retratados: string[]) => ({ pessoas: true, declaracao: { pessoa, em, texto: DECLARACAO_COM_PESSOAS }, retratados });

export const PASTAS: PastaGuardada[] = [
  {
    id: 'PAS-2026-0019',
    tipo: 'sessao',
    nome: 'Registro fotográfico do protótipo B',
    data: '2026-10-29',
    local: 'LABBIO',
    espaco: 'nebula',
    criadaPor: 'henrique',
    criadaEm: '2026-10-29T17:05',
    onedrive: 'Mídia/2026/2026-10-29 Registro fotográfico do protótipo B',
    direitos: { pessoas: false, declaracao: { pessoa: 'henrique', em: '2026-10-29T17:05', texto: DECLARACAO_SEM_PESSOAS }, retratados: [] },
    arquivos: arquivos('PAS-2026-0019', 'Registro fotográfico do protótipo B', '2026-10-29', 'henrique', '2026-10-29T17:12', [
      ['DSC04512.JPG', 'foto', 5220, 'retina', ['Vista lateral', 'Protótipo B']],
      ['DSC04513.JPG', 'foto', 5010, 'retina', ['Vista frontal', 'Protótipo B']],
      ['DSC04517.JPG', 'foto', 4870, 'neuron', ['Placa do amplificador', 'Protótipo B']],
      ['DSC04520.JPG', 'foto', 4630, 'glia', ['Carcaça', 'Protótipo B']],
      ['DSC04524.JPG', 'foto', 4980, 'neuron', ['Conectores', 'Protótipo B']],
    ]),
  },
  {
    id: 'PAS-2026-0017',
    tipo: 'sessao',
    nome: 'Retratos da equipe Nebula',
    data: '2026-10-08',
    local: 'LABBIO',
    espaco: 'comunicacao',
    criadaPor: 'larissa',
    criadaEm: '2026-10-06T10:40',
    onedrive: 'Mídia/2026/2026-10-08 Retratos da equipe Nebula',
    direitos: comPessoas('larissa', '2026-10-06T10:40', ['Carla Mendes', 'Bruno Carvalho', 'Gabriela Lima', 'Henrique Souza']),
    arquivos: arquivos('PAS-2026-0017', 'Retratos da equipe Nebula', '2026-10-08', 'larissa', '2026-10-08T16:20', [
      ['DSC05101.JPG', 'foto', 6120, 'lumen', ['Carla Mendes', 'Retrato']],
      ['DSC05114.JPG', 'foto', 5980, 'lumen', ['Bruno Carvalho', 'Retrato']],
      ['DSC05122.JPG', 'foto', 6040, 'cortex', ['Gabriela Lima', 'Retrato']],
      ['DSC05130.JPG', 'foto', 5870, 'neuron', ['Henrique Souza', 'Retrato']],
      ['DSC05141.JPG', 'foto', 7210, 'ritmo', ['Equipe', 'Bancada 2']],
    ]),
  },
  {
    id: 'PAS-2026-0014',
    tipo: 'evento',
    nome: 'Oficina de neurociência na escola',
    data: '2026-09-24',
    local: 'Escola parceira, Belo Horizonte',
    espaco: 'comunicacao',
    criadaPor: 'larissa',
    criadaEm: '2026-09-21T09:50',
    onedrive: 'Mídia/2026/2026-09-24 Oficina de neurociência na escola',
    direitos: comPessoas('larissa', '2026-09-21T09:50', ['Diego Santos', 'Larissa Costa', 'Patrícia Mendonça', 'Laura Martins', 'Gabriel Oliveira']),
    arquivos: arquivos('PAS-2026-0014', 'Oficina de neurociência na escola', '2026-09-24', 'larissa', '2026-09-24T18:16', [
      ['IMG_7701.JPG', 'foto', 5830, 'ritmo', ['Abertura']],
      ['IMG_7708.JPG', 'foto', 5610, 'ritmo', ['Abertura', 'Equipe']],
      ['IMG_7715.JPG', 'foto', 6020, 'cortex', ['Experimento de EEG', 'Estudantes']],
      ['IMG_7716.JPG', 'foto', 5940, 'cortex', ['Experimento de EEG', 'Estudantes']],
      ['IMG_7722.JPG', 'foto', 5480, 'lumen', ['Estudantes']],
      ['IMG_7730.JPG', 'foto', 5770, 'iris', ['Encerramento', 'Equipe']],
      ['VID_20260924_101233.mp4', 'video', 184320, 'ion', ['Experimento de EEG']],
      ['VID_20260924_103910.mp4', 'video', 97280, 'ion', ['Estudantes']],
    ]),
  },
  {
    id: 'PAS-2026-0013',
    tipo: 'evento',
    nome: 'Visita técnica ao hospital parceiro',
    data: '2026-09-03',
    local: 'Hospital parceiro',
    espaco: 'clinica',
    criadaPor: 'felipe',
    criadaEm: '2026-09-03T16:40',
    onedrive: 'Mídia/2026/2026-09-03 Visita técnica ao hospital parceiro',
    direitos: comPessoas('felipe', '2026-09-03T16:40', ['Felipe Araújo', 'Isabela Nunes', 'Marcos Vieira', 'Renata Lopes']),
    arquivos: arquivos('PAS-2026-0013', 'Visita técnica ao hospital parceiro', '2026-09-03', 'felipe', '2026-09-03T16:44', [
      ['20260903_111024.jpg', 'foto', 3640, 'retina', ['Equipe clínica']],
      ['20260903_111530.jpg', 'foto', 3510, 'retina', ['Sala de reabilitação']],
      ['20260903_113002.jpg', 'foto', 3790, 'cortex', ['Equipe clínica']],
      ['20260903_114418.jpg', 'foto', 3420, 'iris', ['Sala de reabilitação']],
    ]),
  },
  {
    id: 'PAS-2026-0011',
    tipo: 'evento',
    nome: 'Feira de inovação, estande NeuroDynamics',
    data: '2026-08-15',
    local: 'Centro de convenções, Belo Horizonte',
    espaco: 'comunicacao',
    criadaPor: 'larissa',
    criadaEm: '2026-08-14T15:10',
    onedrive: 'Mídia/2026/2026-08-15 Feira de inovação, estande NeuroDynamics',
    direitos: comPessoas('larissa', '2026-08-14T15:10', [
      'Larissa Costa',
      'Rafael Teixeira',
      'Juliana Prado',
      'Tiago Moreira',
      'Camila Duarte',
      'Lucas Fernandes',
      'Beatriz Gomes',
      'Sofia Ramos',
    ]),
    arquivos: arquivos('PAS-2026-0011', 'Feira de inovação, estande NeuroDynamics', '2026-08-15', 'larissa', '2026-08-15T19:41', [
      ['IMG_6120.JPG', 'foto', 4980, 'iris', ['Estande']],
      ['IMG_6124.JPG', 'foto', 5120, 'iris', ['Estande', 'Visitantes']],
      ['IMG_6131.JPG', 'foto', 4760, 'lumen', ['Demonstração']],
      ['IMG_6133.JPG', 'foto', 4850, 'lumen', ['Demonstração', 'Visitantes']],
      ['IMG_6140.JPG', 'foto', 5310, 'ritmo', ['Equipe']],
      ['VID_20260815_160502.mp4', 'video', 143360, 'ion', ['Demonstração']],
    ]),
  },
];
