import type { Aprovacao, RespostaImpacto, Rito } from './tipos';

/* O workflow define as assinaturas da Change Order: quanto mais risco,
   mais aprovações. A regra do CONCEITO.md, seção 6: Critical quando
   afeta segurança, requisito do produto, outras equipes ou requisito
   regulatório; Standard quando altera conteúdo dentro de uma equipe;
   Editorial quando altera somente a forma. A triagem pode elevar o
   workflow, nunca rebaixar. */

export const DEFINE_CR =
  'Change Request (CR): solicitação de mudança em item do acervo, com problema, origem e análise de impacto. Triagem pela Qualidade e pelo Owner do item: aceito, origina uma Change Order ou entra numa CO aberta; recusado, com motivo registrado.';

/** Os critérios da análise de impacto do Change Request, como definições. */
export const CRITERIOS_IMPACTO = [
  { rotulo: 'Segurança', define: 'Afeta a segurança do usuário do produto ou do participante de pesquisa.' },
  { rotulo: 'Produto e regulatório', define: 'Altera requisito do produto, risco ou requisito regulatório.' },
  { rotulo: 'Alcance', define: 'Altera documento usado por outras equipes ou já entregue a terceiros.' },
  { rotulo: 'Editorial', define: 'Altera somente a forma: digitação, formatação ou nomes.' },
] as const;

export const RESPOSTAS: Array<{ valor: RespostaImpacto; rotulo: string }> = [
  { valor: 'sim', rotulo: 'Sim' },
  { valor: 'nao', rotulo: 'Não' },
  { valor: 'nao-sei', rotulo: 'Indefinido' },
];

export interface Sugestao {
  rito: Rito;
  /** o critério que definiu o workflow, em uma frase */
  motivo: string;
  /** confirmação na triagem (algum critério indefinido) */
  confirmar: boolean;
}

/** Os critérios que levam ao Critical, pelo rótulo da análise de impacto. */
const MOTIVOS_CRITICO = CRITERIOS_IMPACTO.slice(0, 3).map(c => `"${c.rotulo}"`);

export function sugerirRito(r: Array<RespostaImpacto | undefined>): Sugestao {
  const substantivas = [r[0], r[1], r[2]];
  const sims = substantivas.map((v, i) => (v === 'sim' ? MOTIVOS_CRITICO[i] : null)).filter(Boolean) as string[];
  const duvida = substantivas.some(v => v === 'nao-sei' || v === undefined);
  if (sims.length) {
    const motivo = sims.length === 1 ? `Critical: critério ${sims[0]} atendido.` : `Critical: critérios ${juntar(sims)} atendidos.`;
    return { rito: 'critico', motivo, confirmar: duvida };
  }
  if (duvida) {
    return { rito: 'padrao', motivo: 'Standard até a triagem: critério indefinido, confirmação pela Qualidade.', confirmar: true };
  }
  if (r[3] === 'sim') return { rito: 'editorial', motivo: 'Editorial: alteração somente de forma.', confirmar: false };
  return {
    rito: 'padrao',
    motivo: 'Standard: alteração de conteúdo restrita a uma equipe ou projeto.',
    confirmar: r[3] === 'nao-sei' || r[3] === undefined,
  };
}

export const RITOS: Record<Rito, { nome: string; define: string; funcoes: Aprovacao['funcao'][] }> = {
  editorial: {
    nome: 'Editorial',
    define: 'Editorial: alteração somente de forma. Aprovação do Owner; release pela Qualidade, sem aviso de revisão.',
    funcoes: ['dona'],
  },
  padrao: {
    nome: 'Standard',
    define: 'Standard: alteração de conteúdo dentro de uma equipe. Parecer do Reviewer; aprovação do Owner e da Qualidade.',
    funcoes: ['revisor', 'dona', 'qualidade'],
  },
  critico: {
    nome: 'Critical',
    define: 'Critical: alteração com efeito em segurança, produto, requisito regulatório ou outras equipes. Parecer do Reviewer; aprovação do Owner, da Qualidade e do CCB; análise de impacto completa.',
    funcoes: ['revisor', 'dona', 'qualidade', 'comite'],
  },
};

/** O significado de cada assinatura, gravado junto dela (assinatura eletrônica). */
export const SIGNIFICADOS: Record<Aprovacao['funcao'], string> = {
  revisor: 'Revisão técnica do conteúdo: proposta tecnicamente adequada.',
  dona: 'Responsável pelo documento: alteração aprovada.',
  qualidade: 'Conformidade com o procedimento de controle de mudanças: release autorizado.',
  comite: 'CCB: impacto avaliado e alteração aprovada.',
};

function juntar(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`;
}
