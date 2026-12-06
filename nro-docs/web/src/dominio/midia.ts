import type { ArquivoMidia, AutorizacaoImagem, DireitosImagem, MidiaInfo, PastaMidia, Retratado, SituacaoTermo, TipoPasta, Tom } from './tipos';
import { diasEntre } from './datas';

/* Pastas de mídia (evento, sessão de fotos, gravação...): o nome dos
   arquivos, o caminho no OneDrive e a situação dos direitos de imagem.
   E o cadastro de autorizações: um termo por pessoa, para divulgação em
   geral, que vale em qualquer pasta enquanto estiver válido. */

/** O modelo do termo: documento controlado do Departamento de Marketing.
    Cada termo emitido é um registro da série (NRO-MKT-006-N), um por pessoa. */
export const TERMO_IMAGEM = {
  serie: 'NRO-MKT-006',
  revisao: 'A',
  titulo: 'Termo de autorização de uso de imagem',
  departamento: 'Departamento de Marketing',
} as const;

/** Validade do termo: cinco anos a contar da assinatura. */
export const VALIDADE_ANOS = 5;
/** A quantos dias do fim da validade o termo passa a "a vencer". */
export const AVISO_VENCIMENTO = 90;
/** Folhas por emissão. */
export const MAXIMO_FOLHAS = 200;

export const TIPOS_PASTA: Record<TipoPasta, { rotulo: string; exemplo: string }> = {
  evento: { rotulo: 'Evento', exemplo: 'Oficina de neurociência na escola' },
  sessao: { rotulo: 'Sessão de fotos', exemplo: 'Retratos da equipe Nebula' },
  gravacao: { rotulo: 'Gravação de vídeo', exemplo: 'Vídeo institucional do LABBIO' },
  outro: { rotulo: 'Outro', exemplo: 'Bancada 2 em operação' },
};
export const ORDEM_TIPOS: TipoPasta[] = ['evento', 'sessao', 'gravacao', 'outro'];

/** A declaração de direitos de imagem, confirmada por quem abre a pasta. */
export const DECLARACAO_COM_PESSOAS =
  'Declaro que as pessoas identificáveis nas imagens foram informadas da captação e que o uso das imagens depende de termo NRO-MKT-006 válido de cada uma delas (Código Civil, art. 20; Lei nº 13.709/2018, LGPD).';
export const DECLARACAO_SEM_PESSOAS = 'Declaro que as imagens não contêm pessoas identificáveis.';

/** Até quantos dias à frente uma pasta pode ser aberta: a pasta e os termos saem antes da captação. */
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
export function nomeDoArquivo(pasta: string, data: string, n: number, original: string): string {
  const ext = extensao(original);
  return `${nomeSeguro(pasta)} ${data} ${String(n).padStart(3, '0')}${ext ? `.${ext}` : ''}`;
}

/** A maior sequência já usada na pasta: "... 2026-09-24 014.jpg" dá 14. O upload continua dali. */
export function ultimaSequencia(arquivos: Array<Pick<ArquivoMidia, 'nome'>>): number {
  return arquivos.reduce((m, a) => Math.max(m, Number(/ (\d{3,})(?:\.[a-z0-9]{1,5})?$/i.exec(a.nome)?.[1] ?? 0)), 0);
}

const FAMILIAS: NonNullable<MidiaInfo['familia']>[] = ['cortex', 'ion', 'neuron', 'glia', 'retina', 'lumen', 'ritmo', 'iris'];

/** A cor de espera de um arquivo sem miniatura: a família dele, ou uma estável pelo id. */
export function familiaDe(a: Pick<ArquivoMidia, 'id' | 'familia'>): NonNullable<MidiaInfo['familia']> {
  if (a.familia) return a.familia;
  let h = 0;
  for (const c of a.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return FAMILIAS[h % FAMILIAS.length]!;
}

/** "Mídia/2026/2026-09-24 Oficina de neurociência na escola" */
export function caminhoOneDrive(pasta: string, data: string): string {
  return `${RAIZ_ONEDRIVE}/${data.slice(0, 4)}/${data} ${nomeSeguro(pasta)}`;
}

export function tipoDoArquivo(original: string, mime = ''): 'foto' | 'video' | null {
  if (mime.startsWith('image/')) return 'foto';
  if (mime.startsWith('video/')) return 'video';
  const e = extensao(original);
  if (['jpg', 'png', 'heic', 'heif', 'webp', 'tif', 'tiff', 'gif', 'dng', 'cr2', 'nef', 'arw'].includes(e)) return 'foto';
  if (['mp4', 'mov', 'm4v', 'avi', 'mkv', 'mts', 'webm'].includes(e)) return 'video';
  return null;
}

/* ---------- pessoas e termos ---------- */

/** O nome como se grava: sem espaço sobrando. */
export function nomePessoa(s: string): string {
  return s.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** A chave de uma pessoa no cadastro: o nome sem acento, sem caixa e sem espaço repetido. */
export function chavePessoa(nome: string): string {
  return nomePessoa(nome)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/** Os nomes de uma lista, um por linha, sem repetição (pela chave). */
export function pessoasDaLista(nomes: string[]): string[] {
  const vistos = new Set<string>();
  const r: string[] = [];
  for (const n of nomes.map(nomePessoa)) {
    const k = chavePessoa(n);
    if (!n || vistos.has(k)) continue;
    vistos.add(k);
    r.push(n);
  }
  return r;
}

/** O último dia de validade: a mesma data, cinco anos depois (29/02 vira 28/02). */
export function validadeDoTermo(assinadaEm: string): string {
  const [a, m, d] = assinadaEm.slice(0, 10).split('-').map(Number);
  const ano = a! + VALIDADE_ANOS;
  const ultimoDia = new Date(Date.UTC(ano, m!, 0)).getUTCDate();
  return `${ano}-${String(m).padStart(2, '0')}-${String(Math.min(d!, ultimoDia)).padStart(2, '0')}`;
}

/** A situação do termo na data de hoje. */
export function situacaoDoTermo(t: Pick<AutorizacaoImagem, 'assinatura' | 'revogacao'>, hoje: string): { situacao: SituacaoTermo; validaAte?: string } {
  const validaAte = t.assinatura ? validadeDoTermo(t.assinatura.data) : undefined;
  if (t.revogacao) return { situacao: 'revogada', ...(validaAte ? { validaAte } : {}) };
  if (!validaAte) return { situacao: 'aguardando' };
  const d = diasEntre(hoje, validaAte);
  return { situacao: d < 0 ? 'vencida' : d <= AVISO_VENCIMENTO ? 'a-vencer' : 'valida', validaAte };
}

export const SITUACAO_TERMO: Record<SituacaoTermo, { rotulo: string; tom: Tom; define: string; uso: boolean }> = {
  aguardando: {
    rotulo: 'Aguardando assinatura',
    tom: 'caution',
    define: 'Aguardando assinatura: termo emitido, sem registro da folha assinada. Uso da imagem da pessoa bloqueado.',
    uso: false,
  },
  valida: {
    rotulo: 'Autorização válida',
    tom: 'nominal',
    define: `Autorização válida: termo assinado há menos de ${VALIDADE_ANOS} anos. Uso nas finalidades do termo, em qualquer pasta.`,
    uso: true,
  },
  'a-vencer': {
    rotulo: 'Autorização a vencer',
    tom: 'caution',
    define: `Autorização a vencer: ${AVISO_VENCIMENTO} dias ou menos até o fim da validade. Uso liberado até o vencimento; depois, termo novo.`,
    uso: true,
  },
  vencida: {
    rotulo: 'Autorização vencida',
    tom: 'critical',
    define: `Autorização vencida: mais de ${VALIDADE_ANOS} anos desde a assinatura. Uso bloqueado até a assinatura de termo novo.`,
    uso: false,
  },
  revogada: {
    rotulo: 'Autorização revogada',
    tom: 'critical',
    define: 'Autorização revogada: pedido da pessoa retratada (Lei nº 13.709/2018, art. 8º, § 5º). Uso bloqueado a partir do registro; usos anteriores preservados. Termo novo somente a pedido da pessoa.',
    uso: false,
  },
};

export const SEM_TERMO = {
  rotulo: 'Sem termo',
  tom: 'critical' as Tom,
  define: 'Sem termo: nenhum termo NRO-MKT-006 emitido para a pessoa. Uso da imagem bloqueado.',
};

/** O termo que cobre a pessoa hoje: o válido de validade mais longa; sem
    ele, o mais recente (aguardando, vencido ou revogado). */
export function termoDaPessoa<T extends Pick<AutorizacaoImagem, 'codigo' | 'pessoa' | 'situacao' | 'validaAte' | 'emitidaEm'>>(nome: string, termos: T[]): T | undefined {
  const k = chavePessoa(nome);
  const dela = termos.filter(t => t.pessoa && chavePessoa(t.pessoa) === k);
  const numero = (t: T) => Number(t.codigo.split('-').pop());
  const validos = dela.filter(t => SITUACAO_TERMO[t.situacao].uso).sort((a, b) => (b.validaAte ?? '').localeCompare(a.validaAte ?? ''));
  if (validos[0]) return validos[0];
  return [...dela].sort((a, b) => b.emitidaEm.localeCompare(a.emitidaEm) || numero(b) - numero(a))[0];
}

/** A pessoa pode ter termo novo pela pasta: sem termo ou com o termo vencido.
    Aguardando assinatura: o mesmo registro, baixado de novo. Revogado: termo
    novo somente a pedido da pessoa, pelo cadastro. */
/** O nome como escrito no cadastro, se a pessoa já tem termo; senão, como digitado. */
export function grafiaDoCadastro(nome: string, termos: Array<Pick<AutorizacaoImagem, 'codigo' | 'pessoa' | 'situacao' | 'validaAte' | 'emitidaEm'>>): string {
  return termoDaPessoa(nome, termos)?.pessoa ?? nomePessoa(nome);
}

export function precisaDeTermo(r: Pick<Retratado, 'termo'>): boolean {
  return !r.termo || r.termo.situacao === 'vencida';
}

export function situacaoDireitos(d: { pessoas: boolean; retratados: Array<Pick<Retratado, 'termo'>> }): DireitosImagem['situacao'] {
  if (!d.pessoas) return 'sem-pessoas';
  return d.retratados.length > 0 && d.retratados.every(r => r.termo && SITUACAO_TERMO[r.termo.situacao].uso) ? 'autorizado' : 'pendente';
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
    define: 'Autorizado: termo NRO-MKT-006 válido de todas as pessoas identificáveis da pasta. Uso liberado nas finalidades do termo.',
    uso: true,
  },
  pendente: {
    rotulo: 'Autorização pendente',
    tom: 'critical',
    define: 'Autorização pendente: pessoa identificável sem termo NRO-MKT-006 válido, ou pessoas não listadas. Uso e envio externo bloqueados.',
    uso: false,
  },
};

/** O que entra no código de controle do termo: tudo o que a folha e a legenda imprimem. */
export function conteudoDoTermo(t: { codigo: string; pessoa?: string; emitidaPor: string; emitidaEm: string; verificador: string }): string {
  return [t.codigo, TERMO_IMAGEM.revisao, t.pessoa ?? '', t.emitidaPor, t.emitidaEm, t.verificador].join('|');
}

/** As etiquetas de uma pasta, da mais usada para a menos usada. */
export function tagsDa(p: Pick<PastaMidia, 'arquivos'>): Array<{ tag: string; n: number }> {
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
