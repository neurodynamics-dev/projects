import type { Item } from './tipos';

/* Código NRO-XXX-YYY-Z: emissor, série (SN) e exemplar (PN), o padrão
   da NRO-PUB-002 que o SOMA já usa. */
const PADRAO_NRO = /^NRO-([A-Z]{3})-(\d{3})-(\d{1,3})$/;

export const EMISSORES: Record<string, string> = {
  PUB: 'Publicações',
  PES: 'Pesquisa',
  PRO: 'Produto',
  CLI: 'Clínica',
  REL: 'Relações',
  DIR: 'Diretoria',
  MKT: 'Marketing',
};

export function lerCodigo(codigo: string): { emissor: string; serie: string; exemplar: string } | null {
  const m = PADRAO_NRO.exec(codigo.trim().toUpperCase());
  if (!m) return null;
  const [, emissor, serie, exemplar] = m;
  if (!emissor || !serie || !exemplar || !(emissor in EMISSORES)) return null;
  return { emissor, serie, exemplar };
}

/** A próxima letra de revisão: A, B ... Z, AA, AB ... A letra só é gasta na liberação. */
export function proximaLetra(atual?: string | null): string {
  if (!atual) return 'A';
  if (!/^[A-Z]+$/.test(atual)) throw new Error(`Letra de revisão inválida: ${atual}`);
  const letras = atual.split('');
  let i = letras.length - 1;
  while (i >= 0) {
    if (letras[i] !== 'Z') {
      letras[i] = String.fromCharCode(letras[i]!.charCodeAt(0) + 1);
      return letras.join('');
    }
    letras[i] = 'A';
    i--;
  }
  return 'A' + letras.join('');
}

/** Como a revisão aparece ao lado do código. A proposta nunca aparece como letra vigente. */
export function rotuloRevisao(item: Pick<Item, 'natureza' | 'revisao' | 'revisaoProposta' | 'emOrdem'>): string {
  if (item.natureza === 'controlado') return item.revisao ? `Rev. ${item.revisao}` : 'Sem revisão liberada';
  if (item.natureza === 'nao-controlado') return item.revisao ?? 'v1';
  if (item.natureza === 'externo') return item.revisao ? `Ed. ${item.revisao}` : '';
  return '';
}

export function rotuloProposta(item: Pick<Item, 'revisaoProposta' | 'emOrdem'>): string | null {
  if (!item.revisaoProposta || !item.emOrdem) return null;
  return `Rev. ${item.revisaoProposta} proposta, ${item.emOrdem}`;
}

/** Próximo número de uma sequência PM-0000, OM-0000. */
export function proximoNumero(prefixo: string, existentes: string[]): string {
  const max = existentes
    .map(c => (c.startsWith(prefixo + '-') ? Number(c.slice(prefixo.length + 1)) : 0))
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefixo}-${String(max + 1).padStart(4, '0')}`;
}

/* Verificador da cópia emitida: 8 caracteres sem os que se confundem
   no papel (0 e O, 1, I e L). Vai no rodapé e no QR. */
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function gerarVerificador(aleatorio: (n: number) => Uint8Array = n => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = aleatorio(8);
  let s = '';
  for (let i = 0; i < 8; i++) s += ALFABETO[bytes[i]! % ALFABETO.length];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

export function validarVerificador(v: string): boolean {
  return new RegExp(`^[${ALFABETO}]{4}-[${ALFABETO}]{4}$`).test(v);
}

export const URL_VALIDACAO = 'auth.neurodynamics.dev/v/';

/** Ordena letras de revisão: B vem antes de C, e Z antes de AA. */
export function compararLetras(a: string, b: string): number {
  return a.length - b.length || a.localeCompare(b);
}
