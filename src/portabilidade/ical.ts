/* iCalendar (RFC 5545): os marcos (e, se quiser, as tarefas) como
   eventos de dia inteiro, para assinar no Google Agenda, no Outlook ou no
   calendário do celular. */

export interface EventoIcal {
  uid: string;
  titulo: string;
  /** 'AAAA-MM-DD' */
  inicio: string;
  /** último dia (inclusive); sem ele, um dia só */
  fim?: string | null;
  descricao?: string | null;
  url?: string | null;
  categorias?: string[];
}

/** Escapa texto de propriedade (\\ ; , e quebra de linha). */
export function escaparIcal(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Dobra linhas em 75 octetos (UTF-8), sem partir um caractere no meio. */
export function dobrar(linha: string): string {
  const enc = new TextEncoder();
  if (enc.encode(linha).length <= 75) return linha;
  const partes: string[] = [];
  let atual = '', tam = 0, limite = 75;
  for (const ch of linha) {
    const n = enc.encode(ch).length;
    if (tam + n > limite) {
      partes.push(atual);
      atual = ''; tam = 0; limite = 74; // a continuação começa com um espaço
    }
    atual += ch; tam += n;
  }
  partes.push(atual);
  return partes.join('\r\n ');
}

const semTraco = (d: string) => d.replace(/-/g, '');
function diaSeguinte(d: string): string {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, 10);
}

export function escreverIcal(nome: string, eventos: EventoIcal[], agora = new Date()): string {
  const carimbo = agora.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const linhas = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NeuroDynamics//Projects//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${escaparIcal(nome)}`, 'X-WR-TIMEZONE:America/Sao_Paulo',
  ];
  for (const e of eventos) {
    linhas.push('BEGIN:VEVENT',
      `UID:${e.uid}`,
      `DTSTAMP:${carimbo}`,
      `DTSTART;VALUE=DATE:${semTraco(e.inicio)}`,
      `DTEND;VALUE=DATE:${semTraco(diaSeguinte(e.fim && e.fim >= e.inicio ? e.fim : e.inicio))}`,
      `SUMMARY:${escaparIcal(e.titulo)}`,
      'TRANSP:TRANSPARENT');
    if (e.descricao) linhas.push(`DESCRIPTION:${escaparIcal(e.descricao)}`);
    if (e.url) linhas.push(`URL:${e.url}`);
    if (e.categorias?.length) linhas.push(`CATEGORIES:${e.categorias.map(escaparIcal).join(',')}`);
    linhas.push('END:VEVENT');
  }
  linhas.push('END:VCALENDAR');
  return linhas.map(dobrar).join('\r\n') + '\r\n';
}
