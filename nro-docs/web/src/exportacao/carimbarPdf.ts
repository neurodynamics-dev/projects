import type { Carimbo } from '../dominio/carimbo';
import type { Classe, Natureza } from '../dominio/tipos';
import { departamentoDe } from '../dominio/codigos';
import { BASE_DOCS, FUNDO, MM, TINTA, Escritor, Pdf, notaDaClasse, rodapeAutenticado } from './docnro';

/* Carimba um PDF do cofre no modelo do gerador do SOMA (DocNRO): em
   toda folha, a legenda de autenticação no lugar do rodapé (o QR, a
   certidão da emissão, o código verificador e o código de controle),
   a nota da classe acima dela e a paginação; a marca diagonal quando a
   revisão não está em vigor; o mosaico com o nome de quem baixou nos
   confidenciais; e, se pedida, a folha de controle antes do documento,
   escrita no mesmo modelo. Roda igual no navegador (demonstração) e no
   Node (o módulo cascadia-nro, no servidor). */

export interface FolhaDeControle {
  codigo: string;
  titulo: string;
  revisao: string;
  estado: string;
  ordem?: string;
  data?: string;
  revisoes: Array<{ letra: string; estado: string; data?: string; ordem?: string; resumo: string }>;
  aprovacoes: Array<{ nome: string; funcao: string; em: string; significado: string }>;
}

export interface OpcoesCarimbo {
  carimbo: Carimbo;
  item: { codigo: string; titulo: string; natureza: Natureza; classe: Classe };
  revisao?: string;
  verificador: string;
  controle: string;
  folha?: FolhaDeControle | null;
}

export async function carimbarPdf(original: Uint8Array, op: OpcoesCarimbo): Promise<Uint8Array> {
  const { carimbo, item } = op;
  const p = await Pdf.abrir(original);
  const departamento = departamentoDe(item.codigo);

  if (op.folha) await p.inserir(await folhaDeControle(op.folha, departamento), 0);

  for (let i = 1; i <= p.paginas(); i++) {
    p.irPara(i);
    // a faixa da base fica livre para a legenda (no arquivo do cofre, ali estão a nota e a página)
    p.preenche(FUNDO);
    p.ret(0, p.altura - BASE_DOCS + 0.6, p.largura, BASE_DOCS - 0.6, 'F');
    if (carimbo.mosaico) mosaico(p, carimbo.mosaico);
    if (carimbo.diagonal) diagonal(p, carimbo.diagonal);
  }

  const natureza = item.natureza === 'registro' ? 'registro' : 'documento';
  const nota = notaDaClasse(item.classe, departamento, natureza);
  rodapeAutenticado(p, {
    titulo: carimbo.legenda.titulo,
    corpo: carimbo.legenda.corpo,
    codigo: op.verificador,
    controle: op.controle,
    documento: item.codigo,
    ...(op.revisao ? { revisao: op.revisao } : {}),
    ...(nota ? { nota } : {}),
  });

  const ref = op.revisao ? `${item.codigo} Rev. ${op.revisao}` : item.codigo;
  p.doc.setTitle(`${ref} ${item.titulo}`);
  p.doc.setSubject(`Código verificador ${op.verificador}, código de controle ${op.controle}`);
  p.doc.setKeywords([op.verificador, op.controle, 'auth.neurodynamics.dev']);
  p.doc.setAuthor('NeuroDynamics PD&I');
  p.doc.setProducer('NRO Docs');
  p.doc.setCreator('NRO Docs, NeuroDynamics');
  p.doc.setModificationDate(new Date());
  return p.salvar();
}

/* A marca diagonal: o estado da revisão, em cinza, a 35 graus, centrada
   e inteira dentro da folha. */
function diagonal(p: Pdf, texto: string) {
  const W = p.largura;
  const H = p.altura;
  const a = (35 * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const medidas = (tam: number) => ({ L: p.mede(texto, 'bold', tam), A: (tam * 0.72) / MM });
  let tam = 96;
  for (; tam > 20; tam -= 2) {
    const { L, A } = medidas(tam);
    if (L * cos + A * sin <= W * 0.84 && L * sin + A * cos <= H * 0.7) break;
  }
  const { L, A } = medidas(tam);
  const cx = cos * (L / 2) - sin * (A / 2);
  const cy = sin * (L / 2) + cos * (A / 2);
  p.fonte('bold', tam);
  p.tinta(TINTA);
  p.textoGirado(texto, W / 2 - cx, (H - BASE_DOCS) / 2 + 8 + cy, 35, 0.11);
}

/* O nome de quem baixou, em mosaico leve: cópia de documento confidencial. */
function mosaico(p: Pdf, nome: string) {
  const W = p.largura;
  const H = p.altura - BASE_DOCS;
  p.fonte('normal', 12);
  p.tinta(TINTA);
  for (let y = 40, k = 0; y < H + 20; y += 42, k++) {
    for (let x = -30 + (k % 2) * 36; x < W; x += 72) p.textoGirado(nome, x, y, 35, 0.06);
  }
}

/* A folha de controle, no modelo: o histórico de revisões e as
   assinaturas eletrônicas da Change Order que liberou a revisão. */
async function folhaDeControle(f: FolhaDeControle, departamento: string): Promise<Pdf> {
  const p = await Pdf.novo();
  const w = new Escritor(p, { departamento, titulo: f.titulo, codigo: f.codigo, rev: f.revisao }, { rodape: BASE_DOCS });
  w.titulo('Folha de controle', { antes: 0 });
  w.ficha([
    [
      { rotulo: 'Documento', valor: `${f.codigo} Rev. ${f.revisao}` },
      { rotulo: 'Estado', valor: f.estado },
    ],
    [
      { rotulo: 'Change Order', valor: f.ordem ?? 'Não aplicável' },
      { rotulo: 'Release', valor: f.data ?? 'Sem release' },
    ],
  ]);
  w.subtitulo('Histórico de revisões');
  w.tabela(
    [
      { rotulo: 'Rev.', largura: 0.6, alinhar: 'center' },
      { rotulo: 'Estado', largura: 1.5 },
      { rotulo: 'Data', largura: 1 },
      { rotulo: 'Change Order', largura: 1.15 },
      { rotulo: 'Descrição', largura: 3.6 },
    ],
    f.revisoes.map(r => [r.letra, r.estado, r.data ?? '', r.ordem ?? '', r.resumo]),
  );
  w.subtitulo(`Assinaturas${f.ordem ? `, ${f.ordem}` : ''}`);
  if (f.aprovacoes.length)
    w.tabela(
      [
        { rotulo: 'Nome', largura: 1.5 },
        { rotulo: 'Função', largura: 1 },
        { rotulo: 'Data e hora', largura: 1.2 },
        { rotulo: 'Significado', largura: 3.2 },
      ],
      f.aprovacoes.map(a => [a.nome, a.funcao, a.em, a.significado]),
    );
  else w.nota('Nenhuma assinatura registrada para esta revisão.');
  w.nota('Assinaturas eletrônicas no NRO Docs com a senha pessoal do SOMA: autoria, data e hora e significado gravados em cada assinatura.');
  return p;
}
