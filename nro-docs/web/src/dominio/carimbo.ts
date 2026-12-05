import type { Finalidade, Item, Pessoa, Revisao } from './tipos';
import { data, dataHora } from './datas';
import { URL_VALIDACAO } from './codigos';
import { CONSENTIMENTO } from './estados';

/* O carimbo de toda cópia que sai do Docs (CONCEITO.md, seção 7).
   Baixar é exportar: toda cópia leva a faixa de rodapé com o estado
   da revisão, a finalidade e quem baixou, e um verificador que leva à
   validação em auth.neurodynamics.dev. A marca diagonal só aparece
   quando a revisão não vale. */

export const FINALIDADES: Record<Finalidade, { rotulo: string; explica: string }> = {
  consulta: { rotulo: 'Consulta', explica: 'Para ler ou imprimir agora. Não é controlada quando impressa.' },
  controlada: {
    rotulo: 'Cópia controlada',
    explica: 'Fica num lugar, numerada. O Docs lembra de recolher quando sair a próxima revisão.',
  },
  externa: { rotulo: 'Envio para fora', explica: 'Para alguém fora da NeuroDynamics. Fica registrado para quem foi.' },
};

export interface PedidoCarimbo {
  item: Pick<Item, 'codigo' | 'titulo' | 'natureza' | 'confidencial' | 'licenciado' | 'estado' | 'midia'>;
  revisao: Revisao | null;
  /** a revisão que substituiu esta, se ela estiver substituída */
  substituta?: Revisao | null;
  finalidade: Finalidade;
  destino?: string;
  numeroCopia?: number;
  pessoa: Pick<Pessoa, 'nome'>;
  em: string;
  verificador: string;
}

export interface Carimbo {
  /** marca diagonal, em cinza neutro; null quando a revisão vale */
  diagonal: string | null;
  /** nome de quem baixou em mosaico leve, para documentos confidenciais */
  mosaico: string | null;
  linhas: [string, string, string];
  validacao: string;
  /** por que esta cópia não pode sair, e o que fazer */
  bloqueio: string | null;
  /** o que falta preencher antes de emitir */
  falta: string | null;
}

export function montarCarimbo(p: PedidoCarimbo): Carimbo {
  const { item, revisao, finalidade } = p;
  const destino = p.destino?.trim() ?? '';
  const controlado = item.natureza === 'controlado';
  const estadoRev = controlado ? revisao?.estado ?? 'rascunho' : null;

  let bloqueio: string | null = null;
  if (finalidade === 'controlada' && controlado && estadoRev !== 'vigente') {
    bloqueio = 'Cópia controlada só da revisão vigente. Para ler esta revisão, escolha consulta.';
  } else if (finalidade === 'controlada' && !controlado) {
    bloqueio = 'Cópia controlada é só para documento controlado. Escolha consulta.';
  } else if (finalidade === 'externa' && item.licenciado) {
    bloqueio = 'Esta norma é licenciada para uso interno: não pode ser enviada para fora. Indique onde comprá-la.';
  } else if (finalidade === 'externa' && controlado && estadoRev !== 'vigente') {
    bloqueio = 'Para fora vai só a revisão vigente. Uma proposta ou uma revisão antiga confundiria quem recebe.';
  } else if (item.midia && !CONSENTIMENTO[item.midia.consentimento].pode) {
    bloqueio = 'Esta mídia mostra pessoas e não tem termo de consentimento: não sai do Docs até o termo chegar.';
  }

  let falta: string | null = null;
  if (!bloqueio && finalidade === 'controlada' && !destino) falta = 'Diga onde a cópia vai ficar, por exemplo "Bancada 2 do LABBIO".';
  if (!bloqueio && finalidade === 'externa' && !destino) falta = 'Diga para quem vai a cópia: pessoa e instituição.';

  let diagonal: string | null = null;
  let linha1: string;
  const L = revisao?.letra;
  if (controlado && !revisao) {
    diagonal = 'RASCUNHO';
    linha1 = `${item.codigo}, rascunho sem revisão liberada. Não vigente. Não usar para execução.`;
  } else if (controlado && revisao) {
    switch (revisao.estado) {
      case 'vigente':
        linha1 = `${item.codigo} Rev. ${L}, vigente desde ${data(revisao.data)}.`;
        break;
      case 'em-revisao':
        diagonal = `PROPOSTA ${revisao.ordem ?? ''}`.trim();
        linha1 = `${item.codigo} Rev. ${L} proposta na ${revisao.ordem}. Não vigente. Não usar para execução.`;
        break;
      case 'rascunho':
        diagonal = 'RASCUNHO';
        linha1 = `${item.codigo}, rascunho. Não vigente. Não usar para execução.`;
        break;
      case 'substituido':
        diagonal = 'SUBSTITUÍDO';
        linha1 = p.substituta
          ? `${item.codigo} Rev. ${L}, substituída pela Rev. ${p.substituta.letra} em ${data(p.substituta.data)}.`
          : `${item.codigo} Rev. ${L}, substituída.`;
        break;
      case 'obsoleto':
        diagonal = 'OBSOLETO';
        linha1 = `${item.codigo} Rev. ${L}, fora de uso${revisao.data ? ` desde ${data(revisao.data)}` : ''}.`;
        break;
    }
  } else if (item.natureza === 'externo') {
    if (item.estado === 'substituida') {
      diagonal = 'EDIÇÃO SUBSTITUÍDA';
      linha1 = `${item.codigo}, ${item.titulo}. Edição substituída: confira a edição em uso.`;
    } else if (item.estado === 'retirada') {
      diagonal = 'RETIRADA';
      linha1 = `${item.codigo}, ${item.titulo}. Retirada de uso, sem edição nova.`;
    } else {
      linha1 = item.licenciado
        ? `${item.codigo}, ${item.titulo}. Cópia licenciada para uso interno da NeuroDynamics.`
        : `${item.codigo}, ${item.titulo}. Documento externo.`;
    }
  } else if (item.natureza === 'registro') {
    if (item.estado === 'anulado') {
      diagonal = 'ANULADO';
      linha1 = `${item.codigo}, registro anulado. Não vale como prova.`;
    } else if (item.estado === 'aprovado') {
      linha1 = `${item.codigo}, registro aprovado. Não se altera.`;
    } else {
      diagonal = 'NÃO APROVADO';
      linha1 = `${item.codigo}, registro ainda não aprovado. Não vale como prova.`;
    }
  } else {
    linha1 = `${item.codigo}, documento não controlado. Não substitui documento vigente.`;
  }

  let linha2: string;
  if (finalidade === 'controlada') {
    linha2 = `Cópia controlada nº ${p.numeroCopia ?? 1}, ${destino || 'local a definir'}. Recolher quando sair nova revisão.`;
  } else if (finalidade === 'externa') {
    linha2 = `Enviada a ${destino || 'destinatário a definir'}. Cópia não controlada.`;
  } else {
    linha2 = 'Cópia não controlada quando impressa.';
  }
  if (item.confidencial) linha2 = `Confidencial, uso exclusivo de ${p.pessoa.nome}. ${linha2}`;

  const linha3 = `Baixada por ${p.pessoa.nome} em ${dataHora(p.em)}. Verificador ${p.verificador}.`;

  return {
    diagonal,
    mosaico: item.confidencial ? p.pessoa.nome : null,
    linhas: [linha1!, linha2, linha3],
    validacao: URL_VALIDACAO + p.verificador,
    bloqueio,
    falta,
  };
}

/** A revisão que tomou o lugar desta: a mais próxima, mais nova e já liberada.
    As revisões vêm da mais nova para a mais antiga. */
export function substitutaDe(revisoes: Revisao[], revisao: Revisao | null): Revisao | null {
  if (!revisao || revisao.estado !== 'substituido') return null;
  const i = revisoes.indexOf(revisao);
  for (let j = i - 1; j >= 0; j--) if (!revisoes[j]!.proposta) return revisoes[j]!;
  return null;
}
