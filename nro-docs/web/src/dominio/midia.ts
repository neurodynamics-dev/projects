import type { ArquivoEvento, DireitosImagem, MidiaInfo, PastaEvento, Tom } from './tipos';

/* Pastas de mídia por evento: o nome dos arquivos, o caminho no
   OneDrive e a situação dos direitos de imagem. */

/** O modelo do termo: documento controlado do Departamento de Marketing.
    Cada termo emitido é um registro da série (NRO-MKT-006-N). */
export const TERMO_IMAGEM = {
  serie: 'NRO-MKT-006',
  revisao: 'A',
  titulo: 'Termo de autorização de uso de imagem',
  departamento: 'Departamento de Marketing',
} as const;

/** A declaração de direitos de imagem, confirmada por quem abre a pasta. */
export const DECLARACAO_COM_PESSOAS =
  'Declaro que as pessoas identificáveis nas imagens foram informadas da captação e que o uso das imagens depende de autorização assinada no termo NRO-MKT-006 (Código Civil, art. 20; Lei nº 13.709/2018, LGPD).';
export const DECLARACAO_SEM_PESSOAS = 'Declaro que as imagens não contêm pessoas identificáveis.';

/** Até quantos dias à frente uma pasta pode ser aberta: o termo sai antes do evento. */
export const ANTECEDENCIA_MAXIMA = 365;

/** A raiz das pastas no OneDrive da NeuroDynamics. */
export const RAIZ_ONEDRIVE = 'Mídia';

/* O que o OneDrive não aceita num nome: " * : < > ? / \ | e controles;
   nem espaço nas pontas, nem ponto no fim. */
export function nomeSeguro(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[\u0000-\u001f"*:<>?/\\|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.\s]+$/, '');
}

export function extensao(original: string): string {
  const m = /\.([a-z0-9]{1,5})$/i.exec(original.trim());
  const e = (m?.[1] ?? '').toLowerCase();
  return e === 'jpeg' ? 'jpg' : e;
}

/** "Oficina de neurociência na escola 2026-09-24 003.jpg" */
export function nomeDoArquivo(evento: string, data: string, n: number, original: string): string {
  const ext = extensao(original);
  return `${nomeSeguro(evento)} ${data} ${String(n).padStart(3, '0')}${ext ? `.${ext}` : ''}`;
}

/** A maior sequência já usada na pasta: "... 2026-09-24 014.jpg" dá 14. O upload continua dali. */
export function ultimaSequencia(arquivos: Array<Pick<ArquivoEvento, 'nome'>>): number {
  return arquivos.reduce((m, a) => Math.max(m, Number(/ (\d{3,})(?:\.[a-z0-9]{1,5})?$/i.exec(a.nome)?.[1] ?? 0)), 0);
}

const FAMILIAS: NonNullable<MidiaInfo['familia']>[] = ['cortex', 'ion', 'neuron', 'glia', 'retina', 'lumen', 'ritmo', 'iris'];

/** A cor de espera de um arquivo sem miniatura: a família dele, ou uma estável pelo id. */
export function familiaDe(a: Pick<ArquivoEvento, 'id' | 'familia'>): NonNullable<MidiaInfo['familia']> {
  if (a.familia) return a.familia;
  let h = 0;
  for (const c of a.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return FAMILIAS[h % FAMILIAS.length]!;
}

/** "Mídia/2026/2026-09-24 Oficina de neurociência na escola" */
export function caminhoOneDrive(evento: string, data: string): string {
  return `${RAIZ_ONEDRIVE}/${data.slice(0, 4)}/${data} ${nomeSeguro(evento)}`;
}

export function tipoDoArquivo(original: string, mime = ''): 'foto' | 'video' | null {
  if (mime.startsWith('image/')) return 'foto';
  if (mime.startsWith('video/')) return 'video';
  const e = extensao(original);
  if (['jpg', 'png', 'heic', 'heif', 'webp', 'tif', 'tiff', 'gif', 'dng', 'cr2', 'nef', 'arw'].includes(e)) return 'foto';
  if (['mp4', 'mov', 'm4v', 'avi', 'mkv', 'mts', 'webm'].includes(e)) return 'video';
  return null;
}

/** Quantas pessoas o termo cobre: os nomes listados e as vias em branco. */
export function pessoasDoTermo(t: DireitosImagem['termo']): number {
  return t ? t.participantes.length + t.vias : 0;
}

export function situacaoDireitos(d: Pick<DireitosImagem, 'pessoas' | 'termo' | 'assinados'>): DireitosImagem['situacao'] {
  if (!d.pessoas) return 'sem-pessoas';
  const total = pessoasDoTermo(d.termo);
  return total > 0 && d.assinados >= total ? 'autorizado' : 'pendente';
}

export const SITUACAO_DIREITOS: Record<DireitosImagem['situacao'], { rotulo: string; tom: Tom; define: string; uso: boolean }> = {
  'sem-pessoas': {
    rotulo: 'Sem pessoas',
    tom: 'idle',
    define: 'Sem pessoas: imagens sem pessoas identificáveis, por declaração de quem abriu a pasta. Uso liberado.',
    uso: true,
  },
  autorizado: {
    rotulo: 'Autorizado',
    tom: 'nominal',
    define: 'Autorizado: termo NRO-MKT-006 assinado por todas as pessoas identificáveis. Uso liberado dentro das finalidades do termo.',
    uso: true,
  },
  pendente: {
    rotulo: 'Autorização pendente',
    tom: 'critical',
    define: 'Autorização pendente: termo NRO-MKT-006 não emitido ou sem a assinatura de todas as pessoas identificáveis. Uso e envio externo bloqueados.',
    uso: false,
  },
};

/** O que entra no código de controle do termo: tudo o que a legenda e as folhas imprimem. */
export function conteudoDoTermo(t: {
  codigo: string;
  pasta: string;
  evento: string;
  data: string;
  participantes: string[];
  vias: number;
  emitidoPor: string;
  emitidoEm: string;
  verificador: string;
}): string {
  return [t.codigo, t.pasta, t.evento, t.data, t.participantes.join(';'), t.vias, t.emitidoPor, t.emitidoEm, t.verificador].join('|');
}

/** As etiquetas de uma pasta, da mais usada para a menos usada. */
export function tagsDa(p: Pick<PastaEvento, 'arquivos'>): Array<{ tag: string; n: number }> {
  const conta = new Map<string, number>();
  for (const a of p.arquivos) for (const t of a.tags) conta.set(t, (conta.get(t) ?? 0) + 1);
  return [...conta].map(([tag, n]) => ({ tag, n })).sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag, 'pt-BR'));
}

/** "5,2 MB" */
export function tamanhoArquivo(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  return `${(mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} GB`;
}
