import { PDFDocument, StandardFonts, rgb } from '@cantoo/pdf-lib';
import type { ItemDetalhe, Pessoa } from '../../dominio/tipos';
import { ESTADOS, NATUREZAS } from '../../dominio/estados';
import { data } from '../../dominio/datas';
import { compararLetras } from '../../dominio/codigos';
import { seguro } from '../../exportacao/carimbarPdf';

/* O cofre simulado: no Docs de verdade, o arquivo de cada revisão é o
   que a equipe enviou e o motor guardou. Aqui ele é desenhado na hora,
   com o conteúdo de exemplo da história, para a cópia ter o que
   carimbar. */

const TINTA = rgb(0.11, 0.11, 0.12);
const CINZA = rgb(0.38, 0.38, 0.4);
const LINHA = rgb(0.8, 0.8, 0.82);

export async function gerarPdfDoCofre(det: ItemDetalhe, letra: string, pessoas: Pessoa[]): Promise<Uint8Array> {
  const { item, conteudo } = det;
  const rev = det.revisoes.find(r => r.letra === letra);
  const doc = await PDFDocument.create();
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595.28, 841.89]);
  const { width: w, height: h } = page.getSize();
  const M = 56;
  let y = h - 58;
  const escrever = (t: string, x: number, size: number, fonte = normal, cor = TINTA, max = w - x - M) => {
    const linhas = quebrar(seguro(t), fonte, size, max);
    for (const l of linhas) {
      page.drawText(l, { x, y, size, font: fonte, color: cor });
      y -= size * 1.45;
    }
  };

  page.drawText('NEURODYNAMICS', { x: M, y, size: 8.5, font: negrito, color: CINZA });
  const cod = seguro(`${item.codigo}${letra ? `  Rev. ${letra}` : ''}`);
  page.drawText(cod, { x: w - M - negrito.widthOfTextAtSize(cod, 9), y, size: 9, font: negrito, color: TINTA });
  y -= 44;
  escrever(item.titulo, M, 21, negrito);
  y -= 2;
  escrever(`${NATUREZAS[item.natureza].rotulo}, ${item.classe.toLowerCase()}`, M, 10, normal, CINZA);
  y -= 8;
  page.drawLine({ start: { x: M, y }, end: { x: w - M, y }, thickness: 0.7, color: LINHA });
  y -= 22;

  const dono = pessoas.find(p => p.id === item.dono)?.nome ?? item.dono;
  const campos: Array<[string, string]> = [
    ['Dono', dono],
    ['Revisão', letra ? `Rev. ${letra}${rev?.proposta ? ' (proposta)' : ''}` : 'Sem revisão'],
    ['Estado desta revisão', rev ? ESTADOS[rev.estado].rotulo : ESTADOS[item.estado].rotulo],
    ['Ordem de mudança', rev?.ordem ?? 'Nenhuma'],
    ['Data', rev?.data ? data(rev.data) : 'Ainda não liberada'],
  ];
  for (const [k, v] of campos) {
    page.drawText(seguro(k.toUpperCase()), { x: M, y, size: 7.5, font: negrito, color: CINZA });
    page.drawText(seguro(v), { x: M + 150, y, size: 10, font: normal, color: TINTA });
    y -= 17;
  }
  y -= 14;

  if (conteudo) {
    for (const s of conteudo.secoes) {
      escrever(s.titulo, M, 12.5, negrito);
      y -= 4;
      for (const l of s.linhas) {
        if (l.desde && letra && compararLetras(letra, l.desde) < 0) continue;
        const texto = l.novo && letra && compararLetras(letra, l.novo.letra) >= 0 ? l.novo.texto : l.texto;
        if (l.id) {
          page.drawText(seguro(l.id), { x: M, y, size: 10, font: negrito, color: TINTA });
          escrever(texto, M + 58, 10.5);
        } else escrever(texto, M, 10.5);
        y -= 6;
      }
      y -= 10;
    }
  } else {
    escrever('Resumo', M, 12.5, negrito);
    y -= 2;
    escrever(item.resumo ?? item.titulo, M, 10.5);
    y -= 14;
  }

  y -= 6;
  escrever(
    'Arquivo de demonstração: no Docs de verdade, aqui está o arquivo que a equipe enviou ao cofre, com todas as folhas. O carimbo de rodapé e a marca diagonal são aplicados na hora de baixar.',
    M,
    9,
    normal,
    CINZA,
  );

  doc.setTitle(seguro(`${item.codigo} ${item.titulo}`));
  doc.setProducer('NRO Docs, cofre de demonstração');
  return doc.save();
}

function quebrar(texto: string, fonte: { widthOfTextAtSize(t: string, s: number): number }, size: number, max: number): string[] {
  const palavras = texto.split(/\s+/);
  const linhas: string[] = [];
  let atual = '';
  for (const p of palavras) {
    const tentativa = atual ? `${atual} ${p}` : p;
    if (fonte.widthOfTextAtSize(tentativa, size) > max && atual) {
      linhas.push(atual);
      atual = p;
    } else atual = tentativa;
  }
  if (atual) linhas.push(atual);
  return linhas;
}
