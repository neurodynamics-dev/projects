import type { Finalidade, Item, Pessoa, Revisao } from './tipos';
import { data } from './datas';
import { HOST_VALIDACAO } from './codigos';
import { CONSENTIMENTO } from './estados';

/* O carimbo de toda cópia que sai do Docs. Baixar é emitir: toda cópia
   leva, em todas as folhas, a legenda de autenticação do modelo do
   gerador do SOMA (o DocNRO): o QR, a certidão da emissão, o código
   verificador e o código de controle. A marca diagonal só aparece
   quando a revisão não está em vigor. */

export const FINALIDADES: Record<Finalidade, { rotulo: string; define: string }> = {
  consulta: { rotulo: 'Consulta', define: 'Consulta: cópia para leitura. Não controlada quando impressa.' },
  controlada: {
    rotulo: 'Cópia controlada',
    define: 'Cópia controlada: cópia numerada, com local registrado. Recolhimento obrigatório no release da revisão seguinte.',
  },
  externa: { rotulo: 'Envio externo', define: 'Envio externo: cópia para destinatário fora da NeuroDynamics, registrada na emissão. Não controlada.' },
};

export interface PedidoCarimbo {
  item: Pick<Item, 'codigo' | 'titulo' | 'natureza' | 'classe' | 'licenciado' | 'estado' | 'midia'>;
  revisao: Revisao | null;
  /** a revisão que substituiu esta, se ela estiver substituída */
  substituta?: Revisao | null;
  finalidade: Finalidade;
  destino?: string;
  numeroCopia?: number;
  pessoa: Pick<Pessoa, 'nome'>;
  em: string;
  verificador: string;
  controle: string;
}

export interface Carimbo {
  /** marca diagonal, em cinza neutro; null quando a revisão vale */
  diagonal: string | null;
  /** nome de quem baixou em mosaico leve, para documentos confidenciais */
  mosaico: string | null;
  /** a legenda de autenticação: a linha em negrito e a certidão */
  legenda: { titulo: string; corpo: string };
  /** a situação da revisão na emissão, em uma frase */
  situacao: string;
  /** o código com a revisão, para a linha de baixo e o cabeçalho */
  referencia: string;
  /** por que esta cópia não pode sair */
  bloqueio: string | null;
  /** o que falta preencher antes de emitir */
  falta: string | null;
}

/** "04/12/2026, às 09h10", como a certidão do DocNRO escreve. */
function momento(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}, às ${m[4] ?? '00'}h${m[5] ?? '00'}` : '';
}

export function montarCarimbo(p: PedidoCarimbo): Carimbo {
  const { item, revisao, finalidade } = p;
  const destino = p.destino?.trim() ?? '';
  const controlado = item.natureza === 'controlado';
  const estadoRev = controlado ? revisao?.estado ?? 'rascunho' : null;
  const confidencial = item.classe === 'confidencial';

  let bloqueio: string | null = null;
  if (finalidade === 'controlada' && controlado && estadoRev !== 'vigente') {
    bloqueio = 'Cópia controlada somente da revisão em vigor (Released).';
  } else if (finalidade === 'controlada' && !controlado) {
    bloqueio = 'Cópia controlada somente de documento controlado.';
  } else if (finalidade === 'externa' && item.licenciado) {
    bloqueio = 'Norma licenciada para uso interno: envio externo não permitido.';
  } else if (finalidade === 'externa' && controlado && estadoRev !== 'vigente') {
    bloqueio = 'Envio externo somente da revisão em vigor (Released).';
  } else if (item.midia && !CONSENTIMENTO[item.midia.consentimento].pode) {
    bloqueio = 'Mídia com pessoas identificáveis sem autorização de uso de imagem: emissão bloqueada.';
  }

  let falta: string | null = null;
  if (!bloqueio && finalidade === 'controlada' && !destino) falta = 'Local da cópia controlada obrigatório.';
  if (!bloqueio && finalidade === 'externa' && !destino) falta = 'Destinatário obrigatório: pessoa e instituição.';

  let diagonal: string | null = null;
  let situacao: string;
  const L = revisao?.letra;
  if (controlado && !revisao) {
    diagonal = 'DRAFT';
    situacao = 'Rascunho sem revisão liberada: sem validade para execução.';
  } else if (controlado && revisao) {
    switch (revisao.estado) {
      case 'vigente':
        situacao = `Revisão em vigor (Released) desde ${data(revisao.data)}.`;
        break;
      case 'em-revisao':
        diagonal = `PROPOSED ${revisao.ordem ?? ''}`.trim();
        situacao = `Revisão proposta na ${revisao.ordem}, sem release: sem validade para execução.`;
        break;
      case 'rascunho':
        diagonal = 'DRAFT';
        situacao = 'Rascunho: sem validade para execução.';
        break;
      case 'substituido':
        diagonal = 'SUPERSEDED';
        situacao = p.substituta
          ? `Revisão substituída pela Rev. ${p.substituta.letra} em ${data(p.substituta.data)}: sem validade para execução.`
          : 'Revisão substituída: sem validade para execução.';
        break;
      case 'obsoleto':
        diagonal = 'OBSOLETE';
        situacao = `Documento obsoleto${revisao.data ? ` desde ${data(revisao.data)}` : ''}: sem validade para execução.`;
        break;
    }
  } else if (item.natureza === 'externo') {
    if (item.estado === 'substituida') {
      diagonal = 'SUPERSEDED';
      situacao = 'Edição substituída (Superseded): confirmar a edição em uso.';
    } else if (item.estado === 'retirada') {
      diagonal = 'WITHDRAWN';
      situacao = 'Documento externo retirado de uso (Withdrawn), sem edição substituta.';
    } else {
      situacao = item.licenciado ? 'Edição em uso (In Use), licenciada para uso interno da NeuroDynamics PD&I.' : 'Edição em uso (In Use).';
    }
  } else if (item.natureza === 'registro') {
    if (item.estado === 'anulado') {
      diagonal = 'VOID';
      situacao = 'Registro anulado (Void): sem valor de prova.';
    } else if (item.estado === 'aprovado') {
      situacao = 'Registro aprovado (Approved).';
    } else {
      diagonal = 'NOT APPROVED';
      situacao = 'Registro não aprovado: sem valor de prova.';
    }
  } else if (item.natureza === 'midia') {
    situacao = item.midia?.pessoas ? 'Mídia com autorização de uso de imagem válida na data de emissão.' : 'Mídia sem pessoas identificáveis.';
  } else {
    situacao = 'Documento não controlado: não substitui documento controlado.';
  }

  const referencia = controlado && L ? `${item.codigo} Rev. ${L}` : item.codigo;
  const titulo =
    finalidade === 'controlada'
      ? `Cópia controlada nº ${p.numeroCopia ?? 1}, autenticidade verificável`
      : finalidade === 'externa'
        ? 'Cópia não controlada para envio externo, autenticidade verificável'
        : 'Cópia não controlada, autenticidade verificável';
  const para =
    finalidade === 'controlada'
      ? `, local ${destino || 'a definir'}`
      : finalidade === 'externa'
        ? `, destinatário ${destino || 'a definir'}`
        : '';
  const corpo =
    `Cópia de ${referencia} emitida pelo NRO Docs, o sistema de documentos da NeuroDynamics PD&I, em ${momento(p.em)} ` +
    `(horário oficial de Brasília), para ${p.pessoa.nome}${para}. ${confidencial ? `Uso exclusivo de ${p.pessoa.nome}. ` : ''}${situacao} ` +
    `A autenticidade e a situação atual desta cópia podem ser conferidas em ${HOST_VALIDACAO}, informando o código verificador ` +
    `${p.verificador} e o código de controle ${p.controle}, ou pela leitura do QR Code ao lado.`;

  return {
    diagonal,
    mosaico: confidencial ? p.pessoa.nome : null,
    legenda: { titulo, corpo },
    situacao,
    referencia,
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

/** O que entra no código de controle: tudo o que a legenda imprime. */
export function conteudoDoControle(p: Omit<PedidoCarimbo, 'controle'> & { sha256: string }): string {
  return [p.item.codigo, p.revisao?.letra ?? '', p.finalidade, p.destino?.trim() ?? '', p.numeroCopia ?? '', p.pessoa.nome, p.em, p.verificador, p.sha256].join('|');
}
