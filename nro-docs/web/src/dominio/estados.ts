import type { Capa, Consentimento, Estado, EstadoOrdem, NaoConformidade, Natureza, PedidoMudanca, Rito, Tom } from './tipos';

/* Cada estado tem um nome e um tom do conjunto funcional. O tom nunca
   aparece sozinho: a pill sempre traz o nome escrito. */
export const ESTADOS: Record<Estado, { rotulo: string; tom: Tom }> = {
  rascunho: { rotulo: 'Rascunho', tom: 'idle' },
  'em-revisao': { rotulo: 'Em revisão', tom: 'signal' },
  vigente: { rotulo: 'Vigente', tom: 'nominal' },
  substituido: { rotulo: 'Substituído', tom: 'caution' },
  obsoleto: { rotulo: 'Obsoleto', tom: 'critical' },
  'em-preenchimento': { rotulo: 'Em preenchimento', tom: 'idle' },
  'em-verificacao': { rotulo: 'Em verificação', tom: 'signal' },
  aprovado: { rotulo: 'Aprovado', tom: 'nominal' },
  anulado: { rotulo: 'Anulado', tom: 'critical' },
  ativo: { rotulo: 'Ativo', tom: 'nominal' },
  arquivado: { rotulo: 'Arquivado', tom: 'idle' },
  ativa: { rotulo: 'Ativa', tom: 'nominal' },
  arquivada: { rotulo: 'Arquivada', tom: 'idle' },
  'em-uso': { rotulo: 'Em uso', tom: 'nominal' },
  substituida: { rotulo: 'Substituída', tom: 'caution' },
  retirada: { rotulo: 'Retirada', tom: 'critical' },
};

export const NATUREZAS: Record<Natureza, { rotulo: string; plural: string; curto: string; explica: string }> = {
  controlado: {
    rotulo: 'Documento controlado',
    plural: 'Documentos controlados',
    curto: 'Controlado',
    explica: 'Diz como se faz. Muda só por ordem de mudança, e cada liberação gasta uma letra.',
  },
  registro: {
    rotulo: 'Registro',
    plural: 'Registros',
    curto: 'Registro',
    explica: 'Prova de que algo aconteceu. Aprovado, não muda mais: corrige-se com outro registro ligado.',
  },
  'nao-controlado': {
    rotulo: 'Documento não controlado',
    plural: 'Não controlados',
    curto: 'Não controlado',
    explica: 'Material de trabalho e de consulta. Muda livremente, com versões automáticas.',
  },
  midia: {
    rotulo: 'Mídia',
    plural: 'Mídia',
    curto: 'Mídia',
    explica: 'Foto, vídeo ou modelo 3D. Não se edita: substitui-se. Com pessoas, só com termo válido.',
  },
  externo: {
    rotulo: 'Documento externo',
    plural: 'Externos',
    curto: 'Externo',
    explica: 'Feito fora e usado aqui, como normas e manuais. O Docs acompanha qual edição vale.',
  },
};

export const ORDEM_NATUREZAS: Natureza[] = ['controlado', 'registro', 'nao-controlado', 'midia', 'externo'];

export const ESTADOS_ORDEM: Record<EstadoOrdem, { rotulo: string; tom: Tom }> = {
  'em-preparacao': { rotulo: 'Em preparação', tom: 'idle' },
  'em-revisao': { rotulo: 'Em revisão', tom: 'signal' },
  'em-aprovacao': { rotulo: 'Em aprovação', tom: 'signal' },
  liberada: { rotulo: 'Liberada', tom: 'nominal' },
  cancelada: { rotulo: 'Cancelada', tom: 'critical' },
};

export const RITOS_ROTULO: Record<Rito, string> = {
  editorial: 'Editorial',
  padrao: 'Padrão',
  critico: 'Crítico',
};

export const CONSENTIMENTO: Record<Consentimento, { rotulo: string; tom: Tom; pode: boolean }> = {
  'sem-pessoas': { rotulo: 'Sem pessoas', tom: 'idle', pode: true },
  valido: { rotulo: 'Termo válido', tom: 'nominal', pode: true },
  vence: { rotulo: 'Termo vence logo', tom: 'caution', pode: true },
  'sem-termo': { rotulo: 'Sem termo', tom: 'critical', pode: false },
};

export function estadoDe(e: Estado) {
  return ESTADOS[e];
}

/** Os estados possíveis de uma natureza, na ordem do ciclo de vida. */
export const ESTADOS_POR_NATUREZA: Record<Natureza, Estado[]> = {
  controlado: ['rascunho', 'em-revisao', 'vigente', 'substituido', 'obsoleto'],
  registro: ['em-preenchimento', 'em-verificacao', 'aprovado', 'anulado'],
  'nao-controlado': ['ativo', 'arquivado'],
  midia: ['ativa', 'arquivada'],
  externo: ['em-uso', 'substituida', 'retirada'],
};

/** O que cada estado quer dizer, em uma frase, para quem chega ao Docs. */
export const EXPLICA_ESTADO: Record<Estado, string> = {
  rascunho: 'Ainda não vale. Está sendo escrito e ninguém deve usar.',
  'em-revisao': 'A primeira revisão está em aprovação. Ainda não vale.',
  vigente: 'É a revisão que vale. Use esta.',
  substituido: 'Já valeu. Uma revisão mais nova tomou o lugar.',
  obsoleto: 'Fora de uso, sem substituto. Fica no acervo para consulta.',
  'em-preenchimento': 'O registro está sendo preenchido.',
  'em-verificacao': 'Preenchido. Alguém confere antes de aprovar.',
  aprovado: 'Prova guardada. Não muda mais.',
  anulado: 'Preenchido com erro e anulado. A correção é outro registro.',
  ativo: 'Em uso. Muda à vontade, com versões automáticas.',
  arquivado: 'Guardado, sem uso. Continua aparecendo na busca.',
  ativa: 'Pode ser usada, dentro do que o termo permite.',
  arquivada: 'Guardada, sem uso. Continua aparecendo na busca.',
  'em-uso': 'É a edição que vale para nós.',
  substituida: 'Uma edição mais nova está em uso.',
  retirada: 'Deixou de valer, sem edição nova.',
};

export const ESTADOS_PEDIDO: Record<PedidoMudanca['estado'], { rotulo: string; tom: Tom }> = {
  'em-triagem': { rotulo: 'Em triagem', tom: 'signal' },
  aceito: { rotulo: 'Aceito', tom: 'nominal' },
  recusado: { rotulo: 'Recusado', tom: 'critical' },
  juntado: { rotulo: 'Juntado', tom: 'idle' },
};

export const ESTADOS_RNC: Record<NaoConformidade['estado'], { rotulo: string; tom: Tom }> = {
  aberta: { rotulo: 'Aberta', tom: 'caution' },
  'em-analise': { rotulo: 'Em análise', tom: 'signal' },
  'em-acao': { rotulo: 'Em ação', tom: 'signal' },
  fechada: { rotulo: 'Fechada', tom: 'nominal' },
};

export const ESTADOS_CAPA: Record<Capa['estado'], { rotulo: string; tom: Tom }> = {
  'em-acao': { rotulo: 'Em ação', tom: 'signal' },
  verificar: { rotulo: 'Verificar eficácia', tom: 'caution' },
  eficaz: { rotulo: 'Eficaz', tom: 'nominal' },
};
