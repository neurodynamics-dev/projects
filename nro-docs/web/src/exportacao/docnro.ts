import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFImage, type PDFPage } from '@cantoo/pdf-lib';
import QRCode from 'qrcode';
import { limpa } from './texto';

/* O modelo NRO-PUB-002, como o gerador do SOMA o desenha (membro/doc-nro.js,
   o DocNRO). Este arquivo é o mesmo gerador, portado do jsPDF para o
   pdf-lib, porque o Docs também carimba arquivos que já existem: as
   medidas, as cores, os tamanhos e os textos fixos são os de lá, linha
   a linha. Mudou o doc-nro.js, muda aqui.

   Unidades: milímetros, com a origem no canto de cima, como no jsPDF.
   A conversão para os pontos do PDF fica toda na classe Pdf. */

/* As margens do NRO-PUB-002 (o .docx): esquerda 15 mm, direita 12,5 mm,
   topo 32,5 mm, base 25 mm; cabeçalho e rodapé a 12,5 mm da borda. */
export const PAG = { w: 210, h: 297, esq: 15, dir: 12.5, topo: 32.5, base: 25 } as const;
export const LARG = PAG.w - PAG.esq - PAG.dir; /* 182,5 mm */
export const MM = 72 / 25.4;

export type Cor = readonly [number, number, number];
export const TINTA: Cor = [29, 29, 31];
export const CINZA: Cor = [97, 108, 104];
export const CLARO: Cor = [97, 108, 104];
export const LINHA: Cor = [196, 204, 201];
export const FUNDO: Cor = [255, 255, 255];
export const FUNDO_CLARO: Cor = [242, 242, 242];
const CORPO_LEGENDA: Cor = [60, 60, 64];
const TITULO_3: Cor = [89, 89, 89];

export const URL_VALIDACAO = 'https://auth.neurodynamics.dev';
export const HOST_VALIDACAO = URL_VALIDACAO.replace(/^https?:\/\//, '');

/* Os documentos do Docs reservam 46 mm na base de cada folha: os 40 mm
   da legenda de autenticação do DocNRO e a nota da classe logo acima
   dela. No arquivo do cofre essa faixa leva a nota e o número da
   página (o rodapé do registro); na cópia emitida, a legenda toma o
   lugar deles. */
export const BASE_DOCS = 46;

export type Estilo = 'normal' | 'bold' | 'italic' | 'bolditalic';
const cor = (c: Cor) => rgb(c[0] / 255, c[1] / 255, c[2] / 255);

/* ---------------- texto ---------------- */
/* limpa e nomeArq moram em ./texto, sem o pdf-lib: as telas usam o nome do arquivo. */
export { limpa, nomeArq } from './texto';

/* ---------------- datas, como os documentos as escrevem ---------------- */
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const partes = (iso: string) => {
  const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return { a: a!, m: m!, d: d! };
};
const valida = (iso?: string) => /^\d{4}-\d{2}-\d{2}/.test(String(iso ?? ''));
export function dataExtenso(iso?: string): string {
  if (!valida(iso)) return '';
  const { a, m, d } = partes(iso!);
  return `${d === 1 ? '1º' : d} de ${MESES[m - 1]} de ${a}`;
}
export function dataCurta(iso?: string): string {
  if (!valida(iso)) return '';
  const { a, m, d } = partes(iso!);
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a}`;
}
/* "2026-12-04T09:10" (horário de Brasília) → "04/12/2026, às 09h10" */
export function momento(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso);
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1]}, às ${m[4] ?? '00'}h${m[5] ?? '00'}`;
}
/* "DECLARAÇÃO DE VÍNCULO" → "Declaração de vínculo" (o que está entre
   parênteses fica como está: é sigla) */
export function tituloFrase(t: string): string {
  const s = String(t ?? '').trim();
  if (!s || /[a-zà-ÿ]/.test(s)) return s;
  const low = s.toLowerCase().replace(/\(([^)]*)\)/g, (_x, y: string) => '(' + y.toUpperCase() + ')');
  return low.charAt(0).toUpperCase() + low.slice(1);
}

/* ---------------- a logo ---------------- */
/* Mora ao lado do app (public/marca), como no SOMA: o documento não
   depende de nada fora dele. Sem a logo (nos testes, no Node), o
   cabeçalho desenha o símbolo, como o DocNRO faz. */
let LOGO: Uint8Array | false | null = null;
export async function carregarLogo(): Promise<void> {
  if (LOGO !== null) return;
  try {
    const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
    const r = await fetch(`${base}marca/logo-imagotipo-black.png`);
    if (!r.ok) throw new Error(String(r.status));
    LOGO = new Uint8Array(await r.arrayBuffer());
  } catch {
    LOGO = false;
  }
}
/** Para os testes: a logo já em bytes, ou nenhuma. */
export function usarLogo(bytes: Uint8Array | false) {
  LOGO = bytes;
}

/* ============================================================
   A FOLHA — o pedaço do jsPDF que o DocNRO usa, sobre o pdf-lib:
   milímetros com a origem em cima, fonte e cor correntes, e o
   registro do que foi escrito em cada página (os testes leem).
   ============================================================ */
export class Pdf {
  readonly doc: PDFDocument;
  private readonly f: Record<Estilo, PDFFont>;
  readonly logo: { img: PDFImage; prop: number } | null;
  textos: string[][];
  private atual = 0;
  estilo: Estilo = 'normal';
  tam = 11;
  private corTexto: Cor = TINTA;
  private corTraco: Cor = TINTA;
  private corFundo: Cor = FUNDO;
  private esp = 0.2;

  private constructor(doc: PDFDocument, f: Record<Estilo, PDFFont>, logo: { img: PDFImage; prop: number } | null) {
    this.doc = doc;
    this.f = f;
    this.logo = logo;
    this.textos = doc.getPages().map(() => []);
  }

  private static async preparar(doc: PDFDocument): Promise<Pdf> {
    const f = {
      normal: await doc.embedFont(StandardFonts.Helvetica),
      bold: await doc.embedFont(StandardFonts.HelveticaBold),
      italic: await doc.embedFont(StandardFonts.HelveticaOblique),
      bolditalic: await doc.embedFont(StandardFonts.HelveticaBoldOblique),
    };
    await carregarLogo();
    let logo: Pdf['logo'] = null;
    if (LOGO) {
      try {
        const img = await doc.embedPng(LOGO);
        logo = { img, prop: img.width / img.height };
      } catch {
        logo = null;
      }
    }
    return new Pdf(doc, f, logo);
  }

  /** Um documento novo, com a primeira folha A4 (como o jsPDF). */
  static async novo(): Promise<Pdf> {
    const doc = await PDFDocument.create();
    const p = await Pdf.preparar(doc);
    p.adicionarPagina();
    return p;
  }

  /** Um arquivo que já existe, para carimbar. */
  static async abrir(bytes: Uint8Array): Promise<Pdf> {
    return Pdf.preparar(await PDFDocument.load(bytes));
  }

  fonte(estilo: Estilo = 'normal', tam?: number) {
    this.estilo = estilo;
    if (tam) this.tam = tam;
  }
  fonteDe(estilo: Estilo): PDFFont {
    return this.f[estilo];
  }
  tinta(c: Cor) {
    this.corTexto = c;
  }
  traco(c: Cor) {
    this.corTraco = c;
  }
  preenche(c: Cor) {
    this.corFundo = c;
  }
  espessura(mm: number) {
    this.esp = mm;
  }

  get pagina(): PDFPage {
    return this.doc.getPage(this.atual);
  }
  /** A altura da folha corrente, em mm (o cofre pode ter folhas fora do A4). */
  get altura(): number {
    return this.pagina.getHeight() / MM;
  }
  get largura(): number {
    return this.pagina.getWidth() / MM;
  }
  paginas(): number {
    return this.doc.getPageCount();
  }
  /** Vai para a página i (1, 2...), como o setPage do jsPDF. */
  irPara(i: number) {
    this.atual = i - 1;
  }
  adicionarPagina() {
    this.doc.addPage([PAG.w * MM, PAG.h * MM]);
    this.textos.push([]);
    this.atual = this.doc.getPageCount() - 1;
  }
  /** Põe as folhas de outro documento antes da folha `antes` (0 = no começo). */
  async inserir(outro: Pdf, antes = 0) {
    const copiadas = await this.doc.copyPages(outro.doc, outro.doc.getPageIndices());
    copiadas.forEach((p, k) => this.doc.insertPage(antes + k, p));
    this.textos.splice(antes, 0, ...outro.textos.map(t => [...t]));
  }

  /** A largura, em mm, na fonte corrente (ou na que se pedir). */
  mede(t: string, estilo?: Estilo, tam?: number): number {
    return this.f[estilo ?? this.estilo].widthOfTextAtSize(limpa(t).replace(/\n/g, ' '), tam ?? this.tam) / MM;
  }

  /* escreve e anota: a camada de texto do PDF é esta mesma */
  texto(txt: string, x: number, y: number, op?: { align?: 'left' | 'right' | 'center'; opacidade?: number }) {
    const t = limpa(txt).replace(/\n/g, ' ');
    if (!t) return;
    const w = this.mede(t);
    if (op?.align === 'right') x -= w;
    else if (op?.align === 'center') x -= w / 2;
    this.pagina.drawText(t, {
      x: x * MM,
      y: (this.altura - y) * MM,
      size: this.tam,
      font: this.f[this.estilo],
      color: cor(this.corTexto),
      ...(op?.opacidade !== undefined ? { opacity: op.opacidade } : {}),
    });
    (this.textos[this.atual] ??= []).push(t);
  }

  /** Texto girado, com o canto de baixo à esquerda em (x, y): a marca diagonal. */
  textoGirado(txt: string, x: number, y: number, angulo: number, opacidade: number) {
    const t = limpa(txt).replace(/\n/g, ' ');
    if (!t) return;
    this.pagina.drawText(t, {
      x: x * MM,
      y: (this.altura - y) * MM,
      size: this.tam,
      font: this.f[this.estilo],
      color: cor(this.corTexto),
      rotate: degrees(angulo),
      opacity: opacidade,
    });
    (this.textos[this.atual] ??= []).push(t);
  }

  linha(x1: number, y1: number, x2: number, y2: number) {
    const H = this.altura;
    this.pagina.drawLine({ start: { x: x1 * MM, y: (H - y1) * MM }, end: { x: x2 * MM, y: (H - y2) * MM }, thickness: this.esp * MM, color: cor(this.corTraco) });
  }

  /** O retângulo do jsPDF: (x, y) é o canto de cima; 'S' traça, 'F' pinta, 'FD' os dois. */
  ret(x: number, y: number, w: number, h: number, estilo: 'S' | 'F' | 'FD' = 'S', opacidade?: number) {
    const H = this.altura;
    this.pagina.drawRectangle({
      x: x * MM,
      y: (H - y - h) * MM,
      width: w * MM,
      height: h * MM,
      ...(estilo !== 'S' ? { color: cor(this.corFundo) } : {}),
      ...(estilo !== 'F' ? { borderColor: cor(this.corTraco), borderWidth: this.esp * MM } : {}),
      ...(opacidade !== undefined ? { opacity: opacidade } : {}),
    });
  }

  circulo(x: number, y: number, r: number) {
    this.pagina.drawCircle({ x: x * MM, y: (this.altura - y) * MM, size: r * MM, color: cor(this.corFundo) });
  }

  imagem(img: PDFImage, x: number, y: number, w: number, h: number) {
    this.pagina.drawImage(img, { x: x * MM, y: (this.altura - y - h) * MM, width: w * MM, height: h * MM });
  }

  /** Quebra um texto em linhas que cabem em larg (mm), na fonte corrente;
      palavra maior que a linha se parte. */
  quebra(texto: string, larg: number): string[] {
    const out: string[] = [];
    let linha = '';
    for (let p of String(texto).split(' ')) {
      while (this.mede(p) > larg) {
        if (linha) {
          out.push(linha);
          linha = '';
        }
        let n = p.length;
        while (n > 1 && this.mede(p.slice(0, n)) > larg) n--;
        out.push(p.slice(0, n));
        p = p.slice(n);
      }
      const tent = linha ? linha + ' ' + p : p;
      if (!linha || this.mede(tent) <= larg) linha = tent;
      else {
        out.push(linha);
        linha = p;
      }
    }
    out.push(linha);
    return out;
  }

  salvar(): Promise<Uint8Array> {
    return this.doc.save();
  }
}

/* o símbolo da marca, desenhado: a reserva quando a logo não veio */
function simbolo(p: Pdf, x: number, y: number, s: number) {
  p.preenche(TINTA);
  p.circulo(x + s * 0.33, y + s * 0.5, s * 0.24);
  p.circulo(x + s * 0.8, y + s * 0.26, s * 0.13);
  p.circulo(x + s * 0.8, y + s * 0.74, s * 0.13);
  p.traco(TINTA);
  p.espessura(s * 0.075);
  p.linha(x + s * 0.5, y + s * 0.42, x + s * 0.68, y + s * 0.31);
  p.linha(x + s * 0.5, y + s * 0.58, x + s * 0.68, y + s * 0.69);
}

export interface Cab {
  departamento: string;
  titulo: string;
  codigo?: string;
  rev?: string;
}

/* O cabeçalho do NRO-PUB-002, em toda folha: a logo à esquerda; à
   direita, o departamento em negrito, o título e o código com a
   revisão. */
export function cabecalho(p: Pdf, c: Cab) {
  const x1 = PAG.w - PAG.dir;
  const topo = 12.5;
  if (p.logo) {
    const h = 8;
    const w = Math.min(h * p.logo.prop, 60);
    p.imagem(p.logo.img, PAG.esq, topo, w, h);
  } else {
    simbolo(p, PAG.esq, topo, 8);
    p.tinta(TINTA);
    p.fonte('bold', 12);
    p.texto('NeuroDynamics', PAG.esq + 10, topo + 5.8);
  }
  p.tinta(TINTA);
  const cortar = (t: string, max: number) => {
    let s = limpa(t);
    while (s.length > 8 && p.mede(s) > max) s = s.slice(0, -2);
    return s === limpa(t) ? s : s.trim() + '…';
  };
  /* como no modelo: o departamento em negrito, o título, e o código com a revisão, 11 pt */
  p.fonte('bold', 11);
  p.texto(cortar(c.departamento || 'NeuroDynamics', 110), x1, topo + 3.4, { align: 'right' });
  p.fonte('normal', 11);
  p.texto(cortar(c.titulo || '', 110), x1, topo + 8.1, { align: 'right' });
  const cod = (c.codigo || '') + (c.rev ? ' Rev. ' + c.rev : '');
  if (cod.trim()) p.texto(cod, x1, topo + 12.8, { align: 'right' });
}

/* ---------------- trechos e marcadores ---------------- */
export interface Trecho {
  t: string;
  b?: boolean;
  i?: boolean;
}
/* **negrito** num texto simples */
export function trechosDe(txt: string, o: { cru?: boolean; negrito?: boolean; italico?: boolean } = {}): Trecho[] {
  const s = String(txt ?? '');
  if (o.cru) return [{ t: s, b: !!o.negrito, i: !!o.italico }];
  const out: Trecho[] = [];
  const re = /\*\*([^*]+)\*\*/g;
  let k = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > k) out.push({ t: s.slice(k, m.index), b: !!o.negrito, i: !!o.italico });
    out.push({ t: m[1]!, b: true, i: !!o.italico });
    k = m.index + m[0].length;
  }
  if (k < s.length) out.push({ t: s.slice(k), b: !!o.negrito, i: !!o.italico });
  return out.length ? out : [{ t: '', b: false }];
}

export type Marcador = '1.' | 'A.' | 'a.' | 'I.' | '–' | '•';
export function marcador(tipo: Marcador, i: number): string {
  const romano = (n: number) =>
    (
      [
        ['M', 1000], ['CM', 900], ['D', 500], ['CD', 400], ['C', 100], ['XC', 90], ['L', 50], ['XL', 40], ['X', 10], ['IX', 9], ['V', 5], ['IV', 4], ['I', 1],
      ] as Array<[string, number]>
    ).reduce((s, [r, v]) => {
      while (n >= v) {
        s += r;
        n -= v;
      }
      return s;
    }, '');
  const letra = (n: number) => {
    let s = '';
    n++;
    while (n) {
      n--;
      s = String.fromCharCode(65 + (n % 26)) + s;
      n = Math.floor(n / 26);
    }
    return s;
  };
  switch (tipo) {
    case '1.':
      return i + 1 + '.';
    case 'A.':
      return letra(i) + '.';
    case 'a.':
      return letra(i).toLowerCase() + '.';
    case 'I.':
      return romano(i + 1) + '.';
    case '–':
      return '–';
    default:
      return '•';
  }
}

/* o status de um roteiro, desenhado (a Helvetica do PDF não tem ✔ nem ✘) */
export type Simbolo = 'ok' | 'x' | '~' | '-';
function glifo(p: Pdf, s: Simbolo, cx: number, cy: number, t: number) {
  p.traco(TINTA);
  p.espessura(0.35);
  const h = t / 2;
  if (s === 'ok') {
    p.linha(cx - h, cy, cx - h * 0.25, cy + h * 0.7);
    p.linha(cx - h * 0.25, cy + h * 0.7, cx + h, cy - h * 0.75);
  } else if (s === 'x') {
    p.linha(cx - h * 0.8, cy - h * 0.8, cx + h * 0.8, cy + h * 0.8);
    p.linha(cx - h * 0.8, cy + h * 0.8, cx + h * 0.8, cy - h * 0.8);
  } else if (s === '~') {
    p.fonte('bold', 10);
    p.texto('~', cx, cy + h * 0.7, { align: 'center' });
  } else p.linha(cx - h * 0.7, cy, cx + h * 0.7, cy);
}

/* ============================================================
   O ESCRITOR — escreve de cima para baixo, quebra a página quando
   não cabe (com o cabeçalho na folha nova) e justifica o texto como
   o Word justifica: toda linha de um parágrafo, menos a última.
   ============================================================ */
export interface Coluna {
  rotulo: string;
  largura?: number;
  alinhar?: 'left' | 'center' | 'right';
  negrito?: boolean;
}
export type Celula = string | { simbolo: Simbolo; rotulo?: string };
export interface ParFicha {
  rotulo: string;
  valor: string;
  estreito?: boolean;
}
export interface OpRico {
  tamanho?: number;
  entrelinha?: number;
  largura?: number;
  recuo?: number;
  alinhar?: 'left' | 'justify' | 'center' | 'right';
  cor?: Cor;
  depois?: number;
  cru?: boolean;
  negrito?: boolean;
  italico?: boolean;
}

export class Escritor {
  y: number = PAG.topo;
  readonly x0 = PAG.esq;
  readonly x1 = PAG.w - PAG.dir;
  readonly larg = LARG;
  readonly base: number;
  readonly corpo: number;

  constructor(
    readonly p: Pdf,
    readonly cab: Cab,
    op: { rodape?: number; corpo?: number } = {},
  ) {
    this.base = PAG.h - (op.rodape ?? PAG.base);
    this.corpo = op.corpo ?? 11;
    cabecalho(p, cab);
  }

  novaPagina() {
    this.p.adicionarPagina();
    cabecalho(this.p, this.cab);
    this.y = PAG.topo;
  }
  garante(h: number) {
    if (this.y + h > this.base) this.novaPagina();
  }
  espaco(mm: number) {
    this.y += mm;
    return this;
  }

  /* Um parágrafo de trechos com estilo. Trechos que se tocam sem
     espaço (uma palavra em negrito e a vírgula depois dela) formam uma
     unidade só: não se separam na quebra de linha, e o espaço da
     justificação só entra onde o texto tem espaço. */
  rico(trechos: Trecho[], o: OpRico = {}) {
    const p = this.p;
    const tam = o.tamanho ?? this.corpo;
    const lh = o.entrelinha ?? tam * 0.52;
    const larg = o.largura ?? this.larg - (o.recuo ?? 0);
    const x0 = this.x0 + (o.recuo ?? 0);
    const alinhar = o.alinhar ?? 'left';
    const est = (t: Trecho): Estilo => (t.b && t.i ? 'bolditalic' : t.b ? 'bold' : t.i ? 'italic' : 'normal');
    type Pedaco = { t: string; e: Estilo; w: number };
    type Unidade = { quebra?: boolean; pedacos: Pedaco[]; w: number };
    const unidades: Unidade[] = [];
    let cur: Unidade | null = null;
    let colado = false;
    for (const t of trechos) {
      for (const pd of limpa(t.t).split(/(\n| +)/)) {
        if (pd === '') continue;
        if (pd === '\n') {
          unidades.push({ quebra: true, pedacos: [], w: 0 });
          cur = null;
          colado = false;
          continue;
        }
        if (/^ +$/.test(pd)) {
          cur = null;
          colado = false;
          continue;
        }
        if (cur && colado) cur.pedacos.push({ t: pd, e: est(t), w: 0 });
        else {
          cur = { pedacos: [{ t: pd, e: est(t), w: 0 }], w: 0 };
          unidades.push(cur);
        }
        colado = true;
      }
    }
    const esp = p.mede(' ', 'normal', tam);
    const medir = (u: Unidade) => {
      u.w = 0;
      for (const pd of u.pedacos) {
        pd.w = p.mede(pd.t, pd.e, tam);
        u.w += pd.w;
      }
    };
    /* unidade maior que a linha se parte em pedaços que cabem */
    const us: Unidade[] = [];
    for (const u of unidades) {
      if (u.quebra) {
        us.push(u);
        continue;
      }
      medir(u);
      if (u.w <= larg) {
        us.push(u);
        continue;
      }
      for (const pd of u.pedacos) {
        let resto = pd.t;
        while (resto) {
          let n = resto.length;
          while (n > 1 && p.mede(resto.slice(0, n), pd.e, tam) > larg) n--;
          const parte = resto.slice(0, n);
          const w = p.mede(parte, pd.e, tam);
          us.push({ pedacos: [{ t: parte, e: pd.e, w }], w });
          resto = resto.slice(n);
        }
      }
    }
    /* as linhas */
    const linhas: Array<{ us: Unidade[]; ultima: boolean }> = [];
    let lin: Unidade[] = [];
    let w = 0;
    for (const u of us) {
      if (u.quebra) {
        linhas.push({ us: lin, ultima: true });
        lin = [];
        w = 0;
        continue;
      }
      const add = lin.length ? esp + u.w : u.w;
      if (lin.length && w + add > larg) {
        linhas.push({ us: lin, ultima: false });
        lin = [u];
        w = u.w;
      } else {
        lin.push(u);
        w += add;
      }
    }
    if (lin.length || !linhas.length) linhas.push({ us: lin, ultima: true });
    for (const l of linhas) {
      this.garante(lh);
      const y = this.y + lh * 0.78;
      p.tinta(o.cor ?? TINTA);
      const soma = l.us.reduce((s, u) => s + u.w, 0);
      const vaos = l.us.length - 1;
      let gap = esp;
      if (alinhar === 'justify' && !l.ultima && vaos > 0) gap = (larg - soma) / vaos;
      let x = x0;
      if (alinhar === 'center') x = x0 + (larg - soma - esp * vaos) / 2;
      if (alinhar === 'right') x = x0 + larg - soma - esp * vaos;
      /* o espaço vai escrito depois da palavra (e a justificação só
         acrescenta distância): quem copia o texto do PDF recebe as
         palavras separadas */
      l.us.forEach((u, iu) => {
        u.pedacos.forEach((pd, ip) => {
          p.fonte(pd.e, tam);
          p.texto(ip === u.pedacos.length - 1 && iu < l.us.length - 1 ? pd.t + ' ' : pd.t, x, y);
          x += pd.w;
        });
        x += gap;
      });
      this.y += lh;
    }
    this.y += o.depois ?? tam * 0.32;
    return this;
  }

  /* texto simples; **negrito** vira trecho */
  paragrafo(txt: string, o: OpRico = {}) {
    return this.rico(trechosDe(txt, o), o);
  }

  /* os estilos do modelo: Título 1 em 20 pt (6,4 mm antes), Título 2 em 16 pt (2,8 mm antes) */
  titulo(txt: string, o: { tamanho?: number; antes?: number; negrito?: boolean } = {}) {
    const t = o.tamanho ?? 20;
    this.garante(t * 0.55 + 10);
    this.y += o.antes ?? (this.y > PAG.topo + 1 ? 6.4 : 1);
    this.p.tinta(TINTA);
    this.p.fonte(o.negrito ? 'bold' : 'normal', t);
    this.p.texto(txt, this.x0, this.y + t * 0.36);
    this.y += t * 0.36 + 3.2;
    return this;
  }
  subtitulo(txt: string, o: { tamanho?: number } = {}) {
    const t = o.tamanho ?? 16;
    this.garante(t * 0.55 + 8);
    this.y += this.y > PAG.topo + 1 ? 2.8 : 0;
    this.p.tinta(TINTA);
    this.p.fonte('normal', t);
    this.p.texto(txt, this.x0, this.y + t * 0.36);
    this.y += t * 0.36 + 2.6;
    return this;
  }
  /* Título 3: 14 pt, cinza 595959, como no modelo */
  titulo3(txt: string) {
    this.garante(14);
    this.y += this.y > PAG.topo + 1 ? 2.8 : 0;
    this.p.tinta(TITULO_3);
    this.p.fonte('normal', 14);
    this.p.texto(txt, this.x0, this.y + 5);
    this.y += 7.6;
    this.p.tinta(TINTA);
    return this;
  }
  instrucao(txt: string) {
    return this.rico([{ t: txt, i: true }], { tamanho: 9, cor: CINZA, alinhar: 'left', depois: 2 });
  }
  nota(txt: string) {
    return this.rico([{ t: txt, i: true }], { tamanho: 9, cor: CLARO, alinhar: 'left', depois: 2 });
  }

  /* uma lista: "1.", "A.", "a.", "I." ou "•" */
  lista(itens: string[], o: { marcador?: Marcador; tamanho?: number; alinhar?: OpRico['alinhar']; cru?: boolean } = {}) {
    const tam = o.tamanho ?? this.corpo;
    const recuo = 8.5;
    itens.forEach((it, i) => {
      const mk = marcador(o.marcador ?? '•', i);
      this.garante(tam * 0.52);
      this.p.tinta(TINTA);
      this.p.fonte('normal', tam);
      this.p.texto(mk, this.x0 + recuo - 2, this.y + tam * 0.52 * 0.78, { align: 'right' });
      this.rico(trechosDe(String(it ?? '').trim(), o), { tamanho: tam, recuo, depois: i === itens.length - 1 ? tam * 0.32 : 0.6, alinhar: o.alinhar ?? 'left' });
    });
    return this;
  }

  /* uma caixa com texto dentro */
  moldura(txt: string, o: { tamanho?: number; minimo?: number } = {}) {
    const p = this.p;
    const tam = o.tamanho ?? 10;
    const pad = 2.6;
    const lh = tam * 0.5;
    p.fonte('normal', tam);
    const ls = limpa(txt || '')
      .split('\n')
      .flatMap(l => (l ? p.quebra(l, this.larg - pad * 2) : ['']));
    let i = 0;
    while (i < ls.length || i === 0) {
      this.garante(Math.min(lh * 3, (ls.length - i) * lh) + pad * 2);
      const cabe = Math.max(1, Math.floor((this.base - this.y - pad * 2) / lh));
      const parte = ls.slice(i, i + cabe);
      const h = Math.max(parte.length, o.minimo ?? 2) * lh + pad * 2;
      p.traco(LINHA);
      p.espessura(0.25);
      p.ret(this.x0, this.y, this.larg, h);
      p.tinta(TINTA);
      p.fonte('normal', tam);
      parte.forEach((l, k) => p.texto(l, this.x0 + pad, this.y + pad + lh * (k + 0.78)));
      this.y += h + 3;
      i += parte.length;
      if (!ls.length) break;
    }
    return this;
  }

  /* A tabela do template: borda fina, cabeçalho cinza, texto quebrado
     dentro da célula, e o cabeçalho de novo na folha seguinte. */
  tabela(colunas: Coluna[], linhas: Celula[][], o: { tamanho?: number; cabecalho?: boolean; alturaMin?: number; depois?: number } = {}) {
    const p = this.p;
    const tam = o.tamanho ?? 9;
    const pad = 1.8;
    const lh = tam * 0.46;
    const tc = 9;
    const total = colunas.reduce((s, c) => s + (c.largura ?? 1), 0);
    const ws = colunas.map(c => (this.larg * (c.largura ?? 1)) / total);
    const xs: number[] = [];
    ws.forEach((_, i) => xs.push(i ? xs[i - 1]! + ws[i - 1]! : this.x0));
    const linhasDe = (txt: string, w: number, estilo: Estilo, t: number) => {
      p.fonte(estilo, t);
      return limpa(txt ?? '')
        .split('\n')
        .flatMap(l => (l ? p.quebra(l, w - pad * 2) : ['']));
    };
    const cabec = () => {
      const cels = colunas.map((c, i) => linhasDe(String(c.rotulo || ''), ws[i]!, 'bold', tc));
      const h = Math.max(...cels.map(l => l.length)) * tc * 0.45 + pad * 2;
      colunas.forEach((_c, i) => {
        p.preenche(FUNDO_CLARO);
        p.ret(xs[i]!, this.y, ws[i]!, h, 'F');
        p.traco(LINHA);
        p.espessura(0.25);
        p.linha(xs[i]!, this.y + h, xs[i]! + ws[i]!, this.y + h);
        p.tinta(TINTA);
        p.fonte('bold', tc);
        cels[i]!.forEach((l, k) => p.texto(l, xs[i]! + pad, this.y + pad + tc * 0.45 * (k + 0.8)));
      });
      this.y += h;
    };
    this.garante(22);
    if (o.cabecalho !== false) cabec();
    for (const ln of linhas) {
      const cels = ln.map((v, i) =>
        typeof v === 'object' ? { sim: v.simbolo, ls: null as string[] | null } : { sim: null, ls: linhasDe(v, ws[i]!, colunas[i]?.negrito ? 'bold' : 'normal', tam) },
      );
      const h = Math.max(o.alturaMin ?? 0, ...cels.map(c => (c.ls ? c.ls.length * lh : lh))) + pad * 2;
      if (this.y + h > this.base) {
        this.novaPagina();
        if (o.cabecalho !== false) cabec();
      }
      cels.forEach((c, i) => {
        const col = colunas[i]!;
        p.traco(LINHA);
        p.espessura(0.25);
        p.linha(xs[i]!, this.y + h, xs[i]! + ws[i]!, this.y + h);
        p.tinta(TINTA);
        p.fonte(col.negrito ? 'bold' : 'normal', tam);
        if (c.sim) glifo(p, c.sim, xs[i]! + ws[i]! / 2, this.y + pad + lh * 0.45, lh * 0.95);
        else
          c.ls!.forEach((l, k) =>
            p.texto(
              l,
              col.alinhar === 'center' ? xs[i]! + ws[i]! / 2 : col.alinhar === 'right' ? xs[i]! + ws[i]! - pad : xs[i]! + pad,
              this.y + pad + lh * (k + 0.8),
              col.alinhar && col.alinhar !== 'left' ? { align: col.alinhar } : undefined,
            ),
          );
      });
      this.y += h;
    }
    this.y += o.depois ?? 4;
    return this;
  }

  /* A ficha do alto do relatório: pares RÓTULO | valor, dois por linha. */
  ficha(linhas: ParFicha[][], o: { rotulo?: number } = {}) {
    const p = this.p;
    const tam = 8.8;
    const pad = 1.8;
    const lh = tam * 0.46;
    const wr = o.rotulo ?? 27;
    for (const ln of linhas) {
      const pares = ln.length;
      const wEstreito = 26;
      const temEstreito = ln.some(c => c.estreito);
      const wVal = pares === 1 ? this.larg - wr : (this.larg - wr * pares) / pares;
      const larguras = ln.map(c => (pares === 1 ? wVal : temEstreito ? (c.estreito ? wEstreito : this.larg - wr * pares - wEstreito) : wVal));
      const cels = ln.map((c, i) => {
        p.fonte('normal', tam);
        return limpa(c.valor || '')
          .split('\n')
          .flatMap(l => (l ? p.quebra(l, larguras[i]! - pad * 2) : ['']));
      });
      const rots = ln.map(c => {
        p.fonte('bold', 6.8);
        return p.quebra(limpa(String(c.rotulo || '').toUpperCase()), wr - pad * 2);
      });
      const lhR = 6.8 * 0.45;
      const h = Math.max(7.4, ...cels.map(l => l.length * lh + pad * 2), ...rots.map(l => l.length * lhR + pad * 2));
      this.garante(h);
      let x = this.x0;
      ln.forEach((_c, i) => {
        p.traco(LINHA);
        p.espessura(0.25);
        p.preenche(FUNDO);
        p.ret(x, this.y, wr, h, 'FD');
        p.tinta(TINTA);
        p.fonte('bold', 6.8);
        /* rótulo centrado na altura da linha, uma linha abaixo da outra quando quebra */
        const r = rots[i]!;
        r.forEach((l, k) => p.texto(l, x + pad, this.y + h / 2 - ((r.length - 1) * lhR) / 2 + 1 + k * lhR));
        x += wr;
        p.ret(x, this.y, larguras[i]!, h);
        p.fonte('normal', tam);
        /* valor centrado na altura da linha, quando o rótulo ao lado é mais alto */
        const v = cels[i]!;
        const folga = (h - (v.length * lh + pad * 2)) / 2;
        v.forEach((l, k) => p.texto(l, x + pad, this.y + folga + pad + lh * (k + 0.8)));
        x += larguras[i]!;
      });
      this.y += h;
    }
    this.y += 5;
    return this;
  }

  /* RÓTULO | valor, um por linha */
  chaveValor(pares: Array<[string, string]>, o: { rotulo?: number; valor?: number; alturaMin?: number } = {}) {
    return this.tabela(
      [
        { rotulo: '', largura: o.rotulo ?? 1, negrito: true },
        { rotulo: '', largura: o.valor ?? 2.6 },
      ],
      pares.map(([r, v]) => [String(r).toUpperCase(), v || '']),
      { cabecalho: false, alturaMin: o.alturaMin ?? 7, tamanho: 8.6 },
    );
  }
}

/* ---------------- o QR Code ---------------- */
/* Vetorial: um retângulo por trecho de módulos escuros na mesma linha. */
export function qr(p: Pdf, texto: string, x: number, y: number, lado: number): number {
  const q = QRCode.create(texto, { errorCorrectionLevel: 'M' });
  const n = q.modules.size;
  const m = lado / n;
  p.preenche([0, 0, 0]);
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!q.modules.get(r, c)) {
        c++;
        continue;
      }
      let f = c;
      while (f < n && q.modules.get(r, f)) f++;
      p.ret(x + c * m, y + r * m, (f - c) * m + 0.01, m + 0.01, 'F');
      c = f;
    }
  }
  return n;
}

/* ---------------- os rodapés ---------------- */
export type ClasseAcesso = 'publico' | 'controlado' | 'confidencial';
const artigo = (nome: string) => (/^departamento/i.test(nome || '') ? 'do' : 'da');
/* A nota da classe do documento, como o relatório de teste traz. */
export function notaDaClasse(classe: ClasseAcesso, emissor: string, natureza: 'documento' | 'registro'): string {
  if (classe !== 'controlado' && classe !== 'confidencial') return '';
  const quem = emissor && !/^geral$/i.test(emissor) ? `${artigo(emissor)} ${emissor} da NRO` : 'da NeuroDynamics PD&I';
  return (
    `Este ${natureza === 'documento' ? 'documento' : 'registro'} é propriedade confidencial da NeuroDynamics PD&I, ` +
    `e não deve ser compartilhado, distribuído, copiado ou divulgado sem autorização expressa ${quem}.`
  );
}

/* O rodapé de um registro: a nota da classe, centralizada e em itálico,
   e o número da página, à direita, 11 pt. */
export function rodape(p: Pdf, o: { nota?: string }) {
  const total = p.paginas();
  for (let i = 1; i <= total; i++) {
    p.irPara(i);
    let y = PAG.h - 18.5;
    if (o.nota) {
      p.tinta(CINZA);
      p.fonte('italic', 8);
      const ls = p.quebra(limpa(o.nota), LARG - 10);
      y -= (ls.length - 1) * 3.3;
      ls.forEach((l, k) => p.texto(l, PAG.w / 2, y + k * 3.3, { align: 'center' }));
    }
    p.tinta(TINTA);
    p.fonte('normal', 11);
    p.texto(String(i), PAG.w - PAG.dir, PAG.h - 12.5, { align: 'right' });
  }
}

export interface Autenticacao {
  /** a primeira linha, em negrito e maiúsculas */
  titulo: string;
  /** a certidão, em corpo 7,1 */
  corpo: string;
  codigo: string;
  controle: string;
  /** o código do documento, para a linha de baixo */
  documento: string;
  revisao?: string;
  /** a nota da classe, acima da caixa (só no Docs: a cópia de um documento controlado ou confidencial) */
  nota?: string;
}

/** O endereço que o QR abre. */
export const linkValidacao = (codigo: string) => `${URL_VALIDACAO}/?c=${codigo}`;

/* A frase padrão do DocNRO, para o que o Docs emite sem ser cópia (o termo). */
export function certidao(emitidoEm: string, codigo: string, controle: string): string {
  return (
    `Documento emitido pelo SOMA, o sistema de gestão da NeuroDynamics PD&I, em ${momento(emitidoEm)} ` +
    `(horário oficial de Brasília), com a informação registrada no sistema nessa data. Dispensa assinatura. ` +
    `A autenticidade deste documento pode ser conferida em ${HOST_VALIDACAO}, informando o código verificador ` +
    `${codigo} e o código de controle ${controle}, ou pela leitura do QR Code ao lado.`
  );
}

/* A LEGENDA DE AUTENTICAÇÃO, em toda folha de um documento emitido:
   o QR Code à esquerda e, ao lado, a certidão: quando e por quem foi
   emitido e como conferir. Embaixo, o código do documento e a página.
   `limpar`: cobre antes a faixa da base (a cópia de um arquivo do cofre).
   `paginas`: só estas folhas, numeradas entre elas (um PDF com vários
   registros de uma folha, como os termos de uma emissão). */
export function rodapeAutenticado(p: Pdf, a: Autenticacao, op: { limpar?: boolean; paginas?: number[] } = {}) {
  const paginas = op.paginas ?? Array.from({ length: p.paginas() }, (_, k) => k + 1);
  const total = paginas.length;
  const link = linkValidacao(a.codigo);
  for (const [k, pagina] of paginas.entries()) {
    const i = k + 1;
    p.irPara(pagina);
    // folha fora do A4 (um arquivo enviado ao cofre): a legenda acompanha a base dela
    const H = p.altura;
    const W = p.largura;
    const top = H - 37;
    const h = 25.5;
    const lado = 21;
    const larg = W - PAG.esq - PAG.dir;
    if (op.limpar) {
      p.preenche(FUNDO);
      p.ret(0, H - BASE_DOCS + 0.6, W, BASE_DOCS - 0.6, 'F');
    }
    if (a.nota) {
      p.tinta(CINZA);
      p.fonte('italic', 8);
      const ls = p.quebra(limpa(a.nota), larg - 10);
      const y0 = top - 2.2 - (ls.length - 1) * 3.3;
      ls.forEach((l, k) => p.texto(l, W / 2, y0 + k * 3.3, { align: 'center' }));
    }
    p.traco(TINTA);
    p.espessura(0.3);
    p.ret(PAG.esq, top, larg, h);
    p.espessura(0.15);
    p.ret(PAG.esq + 0.8, top + 0.8, larg - 1.6, h - 1.6);
    qr(p, link, PAG.esq + 2.6, top + (h - lado) / 2, lado);
    const tx = PAG.esq + lado + 6.2;
    const tw = larg - lado - 9.5;
    p.tinta(TINTA);
    p.fonte('bold', 7.2);
    p.texto(a.titulo.toUpperCase(), tx, top + 5.1);
    /* a certidão cabe em quatro linhas a 7,1 pt; a do Docs (que diz a
       situação da revisão) pode passar disso: o corpo diminui até caber */
    let tam = 7.1;
    p.fonte('normal', tam);
    let ls = p.quebra(limpa(a.corpo), tw);
    while (ls.length > 4 && tam > 5.6) {
      tam = Math.round((tam - 0.2) * 10) / 10;
      p.fonte('normal', tam);
      ls = p.quebra(limpa(a.corpo), tw);
    }
    const passo = Math.min(3.05, 9.15 / Math.max(1, ls.length - 1));
    p.tinta(CORPO_LEGENDA);
    ls.forEach((l, k) => p.texto(l, tx, top + 9.2 + k * passo));
    /* o código em destaque, como se lê em voz alta */
    p.tinta(TINTA);
    p.fonte('normal', 8.4);
    p.texto(`CÓDIGO VERIFICADOR ${a.codigo}  ,   CONTROLE ${a.controle}`, tx, top + h - 2.6);
    p.tinta(CLARO);
    p.fonte('normal', 7.2);
    p.texto(`${a.documento}${a.revisao ? ' Rev. ' + a.revisao : ''}, ${HOST_VALIDACAO}`, PAG.esq, H - 7);
    p.texto(`Página ${i} de ${total}`, W - PAG.dir, H - 7, { align: 'right' });
  }
}

/** Quantas linhas a certidão ocupa na caixa (cabem quatro). */
export function linhasDaCertidao(p: Pdf, corpo: string, largura = PAG.w): number {
  p.fonte('normal', 7.1);
  return p.quebra(limpa(corpo), largura - PAG.esq - PAG.dir - 21 - 9.5).length;
}

