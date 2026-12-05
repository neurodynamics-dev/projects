/* O texto dos documentos, sem o pdf-lib: o que a Helvetica do PDF
   escreve e o nome dos arquivos. As telas importam daqui; os geradores
   (docnro, carimbarPdf, termoImagem) também. */

/* O que a Helvetica do PDF escreve: Latin-1 mais os extras do
   Windows-1252 (aspas curvas, travessões, reticências, marcador). */
const EXTRAS = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const TROCA: Record<string, string> = {
  '→': '->', '←': '<-', '⇒': '=>', '≥': '>=', '≤': '<=', '≠': '!=', '✓': 'v', '✔': 'v', '✗': 'x', '✘': 'x',
  ' ': ' ', ' ': ' ', ' ': ' ', '‐': '-', '‑': '-', '−': '-', '\t': ' ',
};
export function limpa(s: unknown): string {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\s\S]/gu, c => {
      if (TROCA[c] !== undefined) return TROCA[c]!;
      const n = c.codePointAt(0)!;
      if (c === '\n') return c;
      // controles: o PDF não tem como escrever
      if (n < 0x20 || (n >= 0x7f && n < 0xa0)) return '';
      if (n <= 0xff || EXTRAS.includes(c)) return c;
      return c.length > 1 ? '' : '?';
    });
}

/* O nome do arquivo segue o NRO-PUB-002: "NRO-XXX-000 TÍTULO REV. B.pdf" */
export const nomeArq = (s: string) =>
  limpa(s)
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

/** "NRO-MKT-006-5 TERMO DE AUTORIZAÇÃO DE USO DE IMAGEM - Evento.pdf" */
export const nomeDoTermo = (d: { codigo: string; evento: string }) => `${nomeArq(`${d.codigo} TERMO DE AUTORIZAÇÃO DE USO DE IMAGEM - ${d.evento}`)}.pdf`;
