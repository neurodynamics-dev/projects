import { TERMO_IMAGEM } from '../dominio/midia';
import {
  BASE_DOCS,
  CINZA,
  HOST_VALIDACAO,
  LINHA,
  TINTA,
  Escritor,
  Pdf,
  dataExtenso,
  momento,
  notaDaClasse,
  rodapeAutenticado,
} from './docnro';

/* O termo de autorização de uso de imagem de um evento: um registro da
   série NRO-MKT-006 (modelo controlado do Departamento de Marketing),
   uma folha por pessoa, com os nomes já listados e as vias em branco.
   Emitido no modelo do gerador do SOMA, com a legenda de autenticação;
   diferente das declarações, o termo vale somente assinado. */

export interface DadosTermo {
  codigo: string;
  revisao: string;
  verificador: string;
  controle: string;
  emitidoEm: string;
  /** o nome de quem emitiu */
  emitidoPor: string;
  evento: string;
  data: string;
  local: string;
  pasta: string;
  participantes: string[];
  vias: number;
}

const FINALIDADES = [
  'Divulgação institucional da NeuroDynamics PD&I: site, redes sociais, apresentações e material impresso.',
  'Relatórios de atividades e prestação de contas a financiadores e parceiros.',
  'Registro interno das atividades de pesquisa, desenvolvimento e extensão.',
];

export function corpoDoTermo(d: Pick<DadosTermo, 'emitidoEm' | 'pasta' | 'verificador' | 'controle'>): string {
  return (
    `Termo emitido pelo NRO Docs, o sistema de documentos da NeuroDynamics PD&I, em ${momento(d.emitidoEm)} ` +
    `(horário oficial de Brasília), para a pasta de mídia ${d.pasta}. Válido somente com a assinatura da pessoa ` +
    `retratada ou do responsável legal. A autenticidade deste termo pode ser conferida em ${HOST_VALIDACAO}, informando ` +
    `o código verificador ${d.verificador} e o código de controle ${d.controle}, ou pela leitura do QR Code ao lado.`
  );
}

export async function gerarTermoImagem(d: DadosTermo): Promise<Uint8Array> {
  const p = await Pdf.novo();
  const w = new Escritor(p, { departamento: TERMO_IMAGEM.departamento, titulo: TERMO_IMAGEM.titulo, codigo: d.codigo, rev: d.revisao }, { rodape: BASE_DOCS });
  const folhas: Array<string | null> = [...d.participantes, ...Array.from({ length: d.vias }, () => null)];

  folhas.forEach((nome, i) => {
    if (i > 0) w.novaPagina();
    w.ficha([
      [
        { rotulo: 'Evento', valor: d.evento },
        { rotulo: 'Pasta', valor: d.pasta, estreito: true },
      ],
      [
        { rotulo: 'Data', valor: dataExtenso(d.data) },
        { rotulo: 'Local', valor: d.local },
      ],
    ]);
    w.rico(
      [
        { t: 'Pelo presente termo, ' },
        ...(nome ? [{ t: nome.toUpperCase(), b: true }] : [{ t: '______________________________________________' }]),
        { t: ' autoriza a NeuroDynamics PD&I a captar e utilizar sua imagem e sua voz, em fotografias e vídeos do evento ' },
        { t: d.evento, b: true },
        { t: `, realizado em ${d.local}, em ${dataExtenso(d.data)}, a título gratuito, pelo prazo de cinco anos contados da assinatura, nas finalidades abaixo.` },
      ],
      { depois: 2.4 },
    );
    w.lista(FINALIDADES, { marcador: 'a.' });
    w.paragrafo(
      'Uso vedado em contexto que atente contra a honra, a boa fama ou a respeitabilidade da pessoa retratada (Código Civil, art. 20) e em publicidade comercial de terceiros. ' +
        'Tratamento dos dados pessoais conforme a Lei nº 13.709/2018 (LGPD), com revogação da autorização a qualquer tempo, mediante solicitação à NeuroDynamics PD&I, sem efeito sobre os usos anteriores à revogação.',
      { cru: true, depois: 2.4 },
    );
    w.paragrafo('Pessoa menor de 18 anos: autorização pelo responsável legal (Lei nº 13.709/2018, art. 14; Lei nº 8.069/1990, art. 17).', {
      cru: true,
      tamanho: 9,
      cor: CINZA,
      alinhar: 'left',
      depois: 3,
    });
    w.chaveValor(
      [
        ['Nome completo', nome ?? ''],
        ['Documento (RG ou CPF)', ''],
        ['E-mail ou telefone', ''],
        ['Responsável legal (menor de 18 anos)', ''],
        ['Documento do responsável', ''],
      ],
      { rotulo: 1.35, valor: 2.6, alturaMin: 8.6 },
    );
    assinatura(w);
  });

  rodapeAutenticado(p, {
    titulo: 'Termo emitido eletronicamente, autenticidade verificável',
    corpo: corpoDoTermo(d),
    codigo: d.verificador,
    controle: d.controle,
    documento: d.codigo,
    revisao: d.revisao,
    nota: notaDaClasse('controlado', TERMO_IMAGEM.departamento, 'registro'),
  });

  p.doc.setTitle(`${d.codigo} ${TERMO_IMAGEM.titulo}, ${d.evento}`);
  p.doc.setSubject(`Código verificador ${d.verificador}, código de controle ${d.controle}`);
  p.doc.setAuthor('NeuroDynamics PD&I');
  p.doc.setCreator('NRO Docs, NeuroDynamics');
  p.doc.setProducer('NRO Docs');
  return p.salvar();
}

/* Local, data e as linhas de assinatura, desenhadas para a caneta. */
function assinatura(w: Escritor) {
  const p = w.p;
  w.garante(30);
  w.espaco(10);
  const meio = w.x0 + w.larg * 0.42;
  p.traco(TINTA);
  p.espessura(0.25);
  p.linha(w.x0, w.y, meio - 8, w.y);
  p.linha(meio + 8, w.y, w.x1, w.y);
  p.tinta(CINZA);
  p.fonte('normal', 8);
  p.texto('Local e data', w.x0, w.y + 3.6);
  p.texto('Assinatura da pessoa retratada ou do responsável legal', meio + 8, w.y + 3.6);
  p.traco(LINHA);
  w.espaco(8);
}

export { nomeDoTermo } from './texto';
