import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from '@cantoo/pdf-lib';
import QRCode from 'qrcode';
import type { Carimbo } from '../dominio/carimbo';

/* Carimba um PDF: marca diagonal quando a revisão não vale, mosaico
   com o nome de quem baixou nos confidenciais, faixa de rodapé em
   todas as folhas com o estado, a finalidade, quem baixou e o QR da
   validação. Roda igual no navegador (demonstração) e no Node (o
   módulo cascadia-nro, no servidor, onde deve rodar de verdade).

   O carimbo segue o registro formal da marca: cinza neutro (Sulco),
   nada das cores funcionais da interface. */

export interface FolhaDeControle {
  codigo: string;
  titulo: string;
  revisoes: Array<{ letra: string; estado: string; data?: string; ordem?: string; resumo: string }>;
  aprovacoes: Array<{ nome: string; funcao: string; em: string; significado: string }>;
  ordem?: string;
}

export interface OpcoesCarimbo {
  /** o código com a revisão, à direita da faixa: "NRO-PRO-004-2 Rev. C" */
  rotulo: string;
  titulo: string;
  verificador: string;
  folha?: FolhaDeControle | null;
}

const SULCO = rgb(29 / 255, 29 / 255, 31 / 255);
const TINTA = rgb(0.28, 0.28, 0.3);
const LINHA = rgb(0.78, 0.78, 0.8);
const MARGEM = 28;
const QR = 40;

/* As fontes padrão do PDF só escrevem WinAnsi: o que não couber vira espaço. */
const EXTRAS = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
export function seguro(texto: string): string {
  return [...texto]
    .map(c => {
      const n = c.codePointAt(0)!;
      return (n >= 0x20 && n <= 0x7e) || (n >= 0xa0 && n <= 0xff) || EXTRAS.has(c) ? c : ' ';
    })
    .join('');
}

export async function carimbarPdf(original: Uint8Array, carimbo: Carimbo, op: OpcoesCarimbo): Promise<Uint8Array> {
  const doc = await PDFDocument.load(original);
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);

  // a folha de controle vem antes do documento, como a tela promete
  if (op.folha) desenharFolhaDeControle(doc.insertPage(0, [595.28, 841.89]), op.folha, normal, negrito);

  const qrUrl = await QRCode.toDataURL(`https://${carimbo.validacao}`, {
    margin: 0,
    width: 240,
    errorCorrectionLevel: 'M',
    color: { dark: '#1D1D1F', light: '#FFFFFF' },
  });
  const qr = await doc.embedPng(qrUrl);

  const paginas = doc.getPages();
  paginas.forEach((pagina, i) => {
    if (carimbo.mosaico) desenharMosaico(pagina, carimbo.mosaico, normal);
    if (carimbo.diagonal) desenharDiagonal(pagina, carimbo.diagonal, negrito);
    desenharFaixa(pagina, carimbo, op, normal, negrito, qr, `Folha ${i + 1} de ${paginas.length}`);
  });

  doc.setTitle(seguro(`${op.rotulo}, ${op.titulo}`));
  doc.setSubject(seguro(`Cópia emitida pelo NRO Docs. Verificador ${op.verificador}.`));
  doc.setKeywords([op.verificador, carimbo.validacao]);
  doc.setProducer('NRO Docs');
  doc.setCreator('NRO Docs');
  doc.setModificationDate(new Date());
  return doc.save();
}

function desenharDiagonal(pagina: PDFPage, texto: string, fonte: PDFFont) {
  const { width: w, height: h } = pagina.getSize();
  const t = seguro(texto);
  const ang = (35 * Math.PI) / 180;
  // o texto girado tem que caber inteiro na folha, com folga nas bordas
  const cabe = (s: number) => {
    const l = fonte.widthOfTextAtSize(t, s);
    const a = fonte.heightAtSize(s, { descender: false });
    return l * Math.cos(ang) + a * Math.sin(ang) <= w * 0.84 && l * Math.sin(ang) + a * Math.cos(ang) <= h * 0.84;
  };
  let tamanho = Math.min(w, h) / 7.5;
  while (!cabe(tamanho) && tamanho > 18) tamanho -= 2;
  const largura = fonte.widthOfTextAtSize(t, tamanho);
  const altura = fonte.heightAtSize(tamanho, { descender: false });
  // o centro do texto girado fica no centro da folha
  const cx = Math.cos(ang) * (largura / 2) - Math.sin(ang) * (altura / 2);
  const cy = Math.sin(ang) * (largura / 2) + Math.cos(ang) * (altura / 2);
  pagina.drawText(t, { x: w / 2 - cx, y: h / 2 - cy, size: tamanho, font: fonte, color: SULCO, opacity: 0.14, rotate: degrees(35) });
}

function desenharMosaico(pagina: PDFPage, nome: string, fonte: PDFFont) {
  const { width: w, height: h } = pagina.getSize();
  const t = seguro(nome);
  for (let y = 40; y < h + 200; y += 120) {
    for (let x = -120; x < w; x += 200) {
      pagina.drawText(t, { x: x + ((y / 120) % 2) * 100, y, size: 13, font: fonte, color: SULCO, opacity: 0.05, rotate: degrees(35) });
    }
  }
}

function desenharFaixa(pagina: PDFPage, c: Carimbo, op: OpcoesCarimbo, normal: PDFFont, negrito: PDFFont, qr: Awaited<ReturnType<PDFDocument['embedPng']>>, folha: string) {
  const { width: w } = pagina.getSize();
  const base = 16;
  pagina.drawRectangle({ x: 0, y: 0, width: w, height: base + QR + 10, color: rgb(1, 1, 1), opacity: 0.92 });
  pagina.drawLine({ start: { x: MARGEM, y: base + QR + 6 }, end: { x: w - MARGEM, y: base + QR + 6 }, thickness: 0.6, color: LINHA });

  pagina.drawImage(qr, { x: w - MARGEM - QR, y: base, width: QR, height: QR });

  const rotulo = seguro(op.rotulo);
  const larguraRotulo = negrito.widthOfTextAtSize(rotulo, 8.5);
  const xRotulo = w - MARGEM - QR - 10 - larguraRotulo;
  pagina.drawText(rotulo, { x: xRotulo, y: base + QR - 10, size: 8.5, font: negrito, color: SULCO });
  const f = seguro(folha);
  pagina.drawText(f, { x: w - MARGEM - QR - 10 - normal.widthOfTextAtSize(f, 7), y: base + QR - 21, size: 7, font: normal, color: TINTA });
  const v = seguro(c.validacao);
  pagina.drawText(v, { x: w - MARGEM - QR - 10 - normal.widthOfTextAtSize(v, 6.5), y: base + 1, size: 6.5, font: normal, color: TINTA });

  const largura = xRotulo - MARGEM - 18;
  c.linhas.forEach((linha, i) => {
    pagina.drawText(seguro(linha), {
      x: MARGEM,
      y: base + QR - 10 - i * 12,
      size: i === 0 ? 7.5 : 7,
      font: i === 0 ? negrito : normal,
      color: i === 0 ? SULCO : TINTA,
      maxWidth: largura,
    });
  });
}

function desenharFolhaDeControle(p: PDFPage, f: FolhaDeControle, normal: PDFFont, negrito: PDFFont) {
  const { width: w, height: h } = p.getSize();
  let y = h - 64;
  const texto = (t: string, x: number, size: number, fonte = normal, cor = SULCO, max?: number) =>
    p.drawText(seguro(t), { x, y, size, font: fonte, color: cor, ...(max ? { maxWidth: max, lineHeight: size * 1.35 } : {}) });

  texto('FOLHA DE CONTROLE', MARGEM + 20, 9, negrito, TINTA);
  y -= 22;
  texto(`${f.codigo}, ${f.titulo}`, MARGEM + 20, 16, negrito);
  y -= 30;
  texto('Histórico de revisões', MARGEM + 20, 10.5, negrito);
  y -= 8;
  p.drawLine({ start: { x: MARGEM + 20, y }, end: { x: w - MARGEM - 20, y }, thickness: 0.6, color: LINHA });
  y -= 16;
  for (const r of f.revisoes) {
    texto(`Rev. ${r.letra}`, MARGEM + 20, 9, negrito);
    texto(r.estado, MARGEM + 76, 9, normal, TINTA);
    texto([r.data, r.ordem].filter(Boolean).join(', '), MARGEM + 170, 9, normal, TINTA);
    texto(r.resumo, MARGEM + 290, 8.5, normal, TINTA, w - MARGEM - 20 - (MARGEM + 290));
    y -= r.resumo.length > 60 ? 30 : 18;
  }
  y -= 18;
  texto(`Aprovações${f.ordem ? `, ${f.ordem}` : ''}`, MARGEM + 20, 10.5, negrito);
  y -= 8;
  p.drawLine({ start: { x: MARGEM + 20, y }, end: { x: w - MARGEM - 20, y }, thickness: 0.6, color: LINHA });
  y -= 16;
  if (!f.aprovacoes.length) {
    texto('Nenhuma aprovação registrada para esta revisão.', MARGEM + 20, 9, normal, TINTA);
    y -= 18;
  }
  for (const a of f.aprovacoes) {
    texto(a.nome, MARGEM + 20, 9, negrito);
    texto(a.funcao, MARGEM + 160, 9, normal, TINTA);
    texto(a.em, MARGEM + 300, 9, normal, TINTA);
    y -= 13;
    texto(`Significado: ${a.significado}`, MARGEM + 20, 8, normal, TINTA, w - 2 * (MARGEM + 20));
    y -= 22;
  }
  y -= 10;
  texto('Assinaturas eletrônicas feitas no Docs com a senha pessoal do SOMA. Cada uma guarda quem, quando e o que significou.', MARGEM + 20, 8, normal, TINTA, w - 2 * (MARGEM + 20));
}
