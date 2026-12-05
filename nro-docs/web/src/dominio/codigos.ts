import type { Item } from './tipos';

/* Código NRO-XXX-YYY ou NRO-XXX-YYY-Z: emissor, série (SN) e, quando a
   série tem filhos, o exemplar (PN). O padrão do NRO-PUB-001, o mesmo
   que o SOMA (Arquivos) usa. */
const PADRAO_NRO = /^NRO-([A-Z]{3})-(\d{3})(?:-(\d{1,3}))?$/;

/* Os emissores e o nome de cada um no cabeçalho, como o template
   NRO-PUB-002 os lista (doc_emissores, no SOMA). */
export const EMISSORES: Record<string, string> = {
  PUB: 'Geral',
  PES: 'Departamento de Pessoal',
  PRO: 'Departamento de Pesquisa e Desenvolvimento',
  CLI: 'Departamento Clínico',
  REL: 'Departamento de Relações Institucionais',
  DIR: 'Diretoria',
  MKT: 'Departamento de Marketing',
};

export function lerCodigo(codigo: string): { emissor: string; serie: string; exemplar: string | null } | null {
  const m = PADRAO_NRO.exec(codigo.trim().toUpperCase());
  if (!m) return null;
  const [, emissor, serie, exemplar] = m;
  if (!emissor || !serie || !(emissor in EMISSORES)) return null;
  return { emissor, serie, exemplar: exemplar ?? null };
}

/** O departamento que vai no cabeçalho do documento. "Geral" vira o nome da casa. */
export function departamentoDe(codigo: string): string {
  const c = lerCodigo(codigo);
  return c ? EMISSORES[c.emissor]! : 'NeuroDynamics PD&I';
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

/** Próximo número de uma sequência CR-0000, CO-0000. */
export function proximoNumero(prefixo: string, existentes: string[]): string {
  const max = existentes
    .map(c => (c.startsWith(prefixo + '-') ? Number(c.slice(prefixo.length + 1)) : 0))
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefixo}-${String(max + 1).padStart(4, '0')}`;
}

/* O código verificador do SOMA (auth.neurodynamics.dev): 12 caracteres
   em três grupos de quatro, no alfabeto de Crockford, sem I, L, O e U,
   que se confundem no papel. 256 é múltiplo de 32: o sorteio é justo. */
const ALFABETO = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function gerarVerificador(aleatorio: (n: number) => Uint8Array = n => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = aleatorio(12);
  let s = '';
  for (let i = 0; i < 12; i++) s += ALFABETO[bytes[i]! % 32];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

/** O que se digita, do jeito que o código é guardado: sem espaço nem
    traço, maiúsculas, O lido como 0, I e L como 1 (a regra do
    authenticator). Devolve null se não for um código. */
export function normalizarVerificador(t: string): string | null {
  const x = String(t || '')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  return /^[0-9A-HJKMNP-TV-Z]{12}$/.test(x) ? `${x.slice(0, 4)}-${x.slice(4, 8)}-${x.slice(8)}` : null;
}

export function validarVerificador(v: string): boolean {
  return /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/.test(v);
}

/** O código de controle: os 8 primeiros caracteres (hexadecimais) do
    SHA-256 do que foi emitido. Se o informado não confere, o papel não
    é o que saiu do Docs. */
export async function calcularControle(conteudo: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(conteudo));
  return [...new Uint8Array(hash)]
    .slice(0, 4)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

export const HOST_VALIDACAO = 'auth.neurodynamics.dev';
/** O endereço que o QR abre: a validação pública, com o código. */
export const linkValidacao = (verificador: string) => `https://${HOST_VALIDACAO}/?c=${verificador}`;

/** Ordena letras de revisão: B vem antes de C, e Z antes de AA. */
export function compararLetras(a: string, b: string): number {
  return a.length - b.length || a.localeCompare(b);
}
