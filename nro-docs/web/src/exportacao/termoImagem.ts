import { TERMO_IMAGEM, VALIDADE_ANOS } from '../dominio/midia';
import {
  BASE_DOCS,
  CINZA,
  HOST_VALIDACAO,
  LINHA,
  TINTA,
  Escritor,
  Pdf,
  momento,
  notaDaClasse,
  rodapeAutenticado,
} from './docnro';

/* O termo de autorização de uso de imagem: um registro da série
   NRO-MKT-006 (modelo controlado do Departamento de Marketing) por
   pessoa, para divulgação em geral, sem vínculo com pasta, evento ou
   situação. Cada folha é um registro, com código, código verificador e
   código de controle próprios; uma emissão com várias pessoas sai num
   PDF só, uma folha por registro. Diferente das declarações, o termo
   vale somente assinado. */

export interface DadosTermo {
  codigo: string;
  revisao: string;
  verificador: string;
  controle: string;
  emitidaEm: string;
  /** o nome de quem emitiu */
  emitidaPor: string;
  /** a pessoa retratada; ausente na via em branco */
  pessoa?: string;
}

const EXTENSO = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez'];

const FINALIDADES = [
  'Divulgação institucional e das atividades da NeuroDynamics PD&I: site, redes sociais, imprensa, apresentações, eventos e material impresso.',
  'Relatórios de atividades e prestação de contas a financiadores e parceiros.',
  'Registro interno das atividades de pesquisa, desenvolvimento e extensão.',
];

export function corpoDoTermo(d: Pick<DadosTermo, 'emitidaEm' | 'verificador' | 'controle'>): string {
  return (
    `Termo emitido pelo NRO Docs, o sistema de documentos da NeuroDynamics PD&I, em ${momento(d.emitidaEm)} ` +
    `(horário oficial de Brasília). Um termo por pessoa, válido em todas as atividades da NeuroDynamics PD&I, somente com a ` +
    `assinatura da pessoa retratada ou do responsável legal. A autenticidade deste termo pode ser conferida em ${HOST_VALIDACAO}, ` +
    `informando o código verificador ${d.verificador} e o código de controle ${d.controle}, ou pela leitura do QR Code ao lado.`
  );
}

/** Os termos de uma emissão, um registro por folha, num PDF só. */
export async function gerarTermos(termos: DadosTermo[]): Promise<Uint8Array> {
  if (!termos.length) throw new Error('Termos: nenhum registro para gerar.');
  const p = await Pdf.novo();
  /* as folhas de cada registro: uma, salvo um nome que não caiba */
  const faixas: number[][] = [];
  termos.forEach((d, i) => {
    if (i > 0) p.adicionarPagina();
    const ini = p.paginas();
    folha(new Escritor(p, { departamento: TERMO_IMAGEM.departamento, titulo: TERMO_IMAGEM.titulo, codigo: d.codigo, rev: d.revisao }, { rodape: BASE_DOCS }), d);
    faixas.push(Array.from({ length: p.paginas() - ini + 1 }, (_, k) => ini + k));
  });
  termos.forEach((d, i) =>
    rodapeAutenticado(
      p,
      {
        titulo: 'Termo emitido eletronicamente, autenticidade verificável',
        corpo: corpoDoTermo(d),
        codigo: d.verificador,
        controle: d.controle,
        documento: d.codigo,
        revisao: d.revisao,
        nota: notaDaClasse('controlado', TERMO_IMAGEM.departamento, 'registro'),
      },
      { paginas: faixas[i]! },
    ),
  );

  const [um] = termos;
  const n = (c: string) => Number(c.split('-').pop());
  const ord = [...termos].sort((a, b) => n(a.codigo) - n(b.codigo));
  if (termos.length === 1 && um) {
    p.doc.setTitle(`${um.codigo} ${TERMO_IMAGEM.titulo}${um.pessoa ? `, ${um.pessoa}` : ''}`);
    p.doc.setSubject(`Código verificador ${um.verificador}, código de controle ${um.controle}`);
  } else {
    p.doc.setTitle(`${ord[0]!.codigo} a ${ord.at(-1)!.codigo} Termos de autorização de uso de imagem`);
    p.doc.setSubject(`${termos.length} termos, um registro por folha, cada um com o seu código verificador e o seu código de controle`);
  }
  p.doc.setAuthor('NeuroDynamics PD&I');
  p.doc.setCreator('NRO Docs, NeuroDynamics');
  p.doc.setProducer('NRO Docs');
  return p.salvar();
}

/* A folha de uma pessoa: a autorização geral, as finalidades, os dados e a assinatura. */
function folha(w: Escritor, d: DadosTermo) {
  const anos = EXTENSO[VALIDADE_ANOS] ?? String(VALIDADE_ANOS);
  w.ficha([
    [
      { rotulo: 'Pessoa retratada', valor: d.pessoa ?? '' },
      { rotulo: 'Validade', valor: `${anos[0]!.toUpperCase()}${anos.slice(1)} anos da assinatura` },
    ],
    [{ rotulo: 'Abrangência', valor: 'Divulgação em geral, em qualquer atividade da NeuroDynamics PD&I, sem restrição de evento ou situação' }],
  ]);
  w.rico(
    [
      { t: 'Pelo presente termo, ' },
      ...(d.pessoa ? [{ t: d.pessoa.toUpperCase(), b: true }] : [{ t: '______________________________________________' }]),
      {
        t:
          ' autoriza a NeuroDynamics PD&I a captar e utilizar sua imagem e sua voz, em fotografias e vídeos de qualquer atividade de que participe com a NeuroDynamics PD&I, ' +
          'como eventos, sessões de fotos, gravações e visitas, inclusive as imagens já captadas, a título gratuito, ',
      },
      { t: `pelo prazo de ${anos} anos contados da assinatura`, b: true },
      { t: ', nas finalidades abaixo.' },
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
      ['Nome completo', d.pessoa ?? ''],
      ['Documento (RG ou CPF)', ''],
      ['E-mail ou telefone', ''],
      ['Responsável legal (menor de 18 anos)', ''],
      ['Documento do responsável', ''],
    ],
    { rotulo: 1.35, valor: 2.6, alturaMin: 8.6 },
  );
  assinatura(w);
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
