import type { Aprovacao, RespostaImpacto, Rito } from './tipos';

/* O rito diz quanta gente aprova. Quanto mais risco, mais gente.
   A regra é a do CONCEITO.md, seção 6: crítico quando afeta segurança,
   requisito do produto, outras equipes ou algo regulatório; padrão
   quando muda conteúdo dentro de uma equipe; editorial quando é só
   forma. Quem aprova pode elevar o rito, nunca baixar sozinho. */

export const PERGUNTAS_IMPACTO = [
  'Afeta a segurança de quem usa o produto ou participa de pesquisa?',
  'Muda um requisito do produto, um risco ou algo regulatório?',
  'Muda algo usado por outras equipes ou já entregue a alguém de fora?',
  'É só forma: erro de digitação, formatação ou nome?',
] as const;

export const RESPOSTAS: Array<{ valor: RespostaImpacto; rotulo: string }> = [
  { valor: 'sim', rotulo: 'Sim' },
  { valor: 'nao', rotulo: 'Não' },
  { valor: 'nao-sei', rotulo: 'Não sei' },
];

export interface Sugestao {
  rito: Rito;
  /** por que este rito, em uma frase para quem pede */
  motivo: string;
  /** a Qualidade precisa confirmar na triagem (houve "não sei") */
  confirmar: boolean;
}

const MOTIVOS_CRITICO = ['afeta a segurança', 'muda requisito, risco ou algo regulatório', 'chega a outras equipes ou a alguém de fora'];

export function sugerirRito(r: Array<RespostaImpacto | undefined>): Sugestao {
  const substantivas = [r[0], r[1], r[2]];
  const sims = substantivas.map((v, i) => (v === 'sim' ? MOTIVOS_CRITICO[i] : null)).filter(Boolean) as string[];
  const duvida = substantivas.some(v => v === 'nao-sei' || v === undefined);
  if (sims.length) {
    return {
      rito: 'critico',
      motivo: `Crítico porque ${juntar(sims)}.`,
      confirmar: duvida,
    };
  }
  if (duvida) {
    return {
      rito: 'padrao',
      motivo: 'Padrão até a Qualidade confirmar: uma resposta "não sei" pede um segundo olhar na triagem.',
      confirmar: true,
    };
  }
  if (r[3] === 'sim') {
    return { rito: 'editorial', motivo: 'Editorial: é só forma, o que se faz não muda.', confirmar: false };
  }
  return {
    rito: 'padrao',
    motivo: 'Padrão: muda o conteúdo, mas fica dentro de uma equipe ou de um projeto.',
    confirmar: r[3] === 'nao-sei' || r[3] === undefined,
  };
}

export const RITOS: Record<Rito, { nome: string; quem: string; funcoes: Aprovacao['funcao'][] }> = {
  editorial: {
    nome: 'Editorial',
    quem: 'Aprova a dona do documento e a Qualidade libera. O conteúdo técnico não muda.',
    funcoes: ['dona'],
  },
  padrao: {
    nome: 'Padrão',
    quem: 'O revisor dá parecer; aprovam a dona e a Qualidade.',
    funcoes: ['revisor', 'dona', 'qualidade'],
  },
  critico: {
    nome: 'Crítico',
    quem: 'O revisor dá parecer; aprovam a dona, a Qualidade e o comitê de mudanças, com análise de impacto completa.',
    funcoes: ['revisor', 'dona', 'qualidade', 'comite'],
  },
};

/** O que cada assinatura significa, gravado junto dela. */
export const SIGNIFICADOS: Record<Aprovacao['funcao'], string> = {
  revisor: 'Revisei o conteúdo técnico e concordo com a proposta.',
  dona: 'Sou responsável pelo documento e aprovo a mudança.',
  qualidade: 'A mudança seguiu o procedimento e pode ser liberada.',
  comite: 'O comitê avaliou o impacto e aprova a mudança.',
};

function juntar(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`;
}
