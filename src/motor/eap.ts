/* A estrutura analítica (EAP/WBS): a árvore do plano, a numeração
   1, 1.1, 1.2, 2… e os agregados dos resumos. */

export interface ItemArvore {
  id: string;
  paiId?: string | null;
  ordem?: number | null;
}

export interface NoEap<T extends ItemArvore> {
  item: T;
  nivel: number;
  /** a numeração da EAP: '1.2.3' */
  eap: string;
  filhos: NoEap<T>[];
  pai: NoEap<T> | null;
}

export interface Arvore<T extends ItemArvore> {
  raiz: NoEap<T>[];
  /** em ordem de leitura (pré-ordem) */
  lista: NoEap<T>[];
  porId: Map<string, NoEap<T>>;
}

export function arvoreEap<T extends ItemArvore>(itens: T[]): Arvore<T> {
  const ids = new Set(itens.map(i => i.id));
  const porPai = new Map<string | null, T[]>();
  for (const i of itens) {
    const p = i.paiId && ids.has(i.paiId) && i.paiId !== i.id ? i.paiId : null;
    if (!porPai.has(p)) porPai.set(p, []);
    porPai.get(p)!.push(i);
  }
  for (const v of porPai.values()) v.sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0) || (a.id < b.id ? -1 : 1));

  const porId = new Map<string, NoEap<T>>();
  const lista: NoEap<T>[] = [];
  const montar = (item: T, pai: NoEap<T> | null, eap: string, nivel: number): NoEap<T> => {
    const no: NoEap<T> = { item, nivel, eap, filhos: [], pai };
    porId.set(item.id, no);
    lista.push(no);
    if (nivel < 64) {
      (porPai.get(item.id) ?? []).forEach((f, k) => {
        if (!porId.has(f.id)) no.filhos.push(montar(f, no, `${eap}.${k + 1}`, nivel + 1));
      });
    }
    return no;
  };
  const raiz = (porPai.get(null) ?? []).map((i, k) => montar(i, null, String(k + 1), 0));
  // o que sobrou (hierarquia em ciclo) vai para a raiz, para não sumir
  for (const i of itens) if (!porId.has(i.id)) raiz.push(montar(i, null, String(raiz.length + 1), 0));
  return { raiz, lista, porId };
}

/** Os ids de um nó e de todos os descendentes. */
export function descendentes<T extends ItemArvore>(no: NoEap<T>): string[] {
  const r: string[] = [];
  const ir = (n: NoEap<T>) => { r.push(n.item.id); n.filhos.forEach(ir); };
  ir(no);
  return r;
}

/** A lista visível, escondendo os filhos dos resumos recolhidos. */
export function visiveis<T extends ItemArvore>(arv: Arvore<T>, recolhidos: Set<string>): NoEap<T>[] {
  const r: NoEap<T>[] = [];
  const ir = (n: NoEap<T>) => {
    r.push(n);
    if (!recolhidos.has(n.item.id)) n.filhos.forEach(ir);
  };
  arv.raiz.forEach(ir);
  return r;
}

/**
 * O progresso de um resumo: a média dos filhos pesada pela duração (como
 * pj_indicadores no banco), sem marcos.
 */
export function progressoAgregado<T extends ItemArvore & { tipo: string; progresso?: number | null }>(
  no: NoEap<T>,
  duracao: (id: string) => number,
): number {
  let soma = 0, peso = 0;
  const ir = (n: NoEap<T>) => {
    if (n.filhos.length) { n.filhos.forEach(ir); return; }
    if (n.item.tipo === 'marco') return;
    const p = Math.max(1, duracao(n.item.id));
    soma += p * (n.item.progresso ?? 0);
    peso += p;
  };
  ir(no);
  return peso ? Math.round((soma / peso) * 10) / 10 : 0;
}

/** Mover um item na árvore: devolve os novos pai e ordem de quem mudou. */
export function reordenar<T extends ItemArvore>(
  arv: Arvore<T>,
  id: string,
  destino: { paiId: string | null; antesDe?: string | null },
): { id: string; paiId: string | null; ordem: number }[] {
  const no = arv.porId.get(id);
  if (!no) return [];
  // não pode ir para dentro de si mesmo
  let p = destino.paiId ? arv.porId.get(destino.paiId) ?? null : null;
  while (p) { if (p.item.id === id) return []; p = p.pai; }
  const irmaos = (destino.paiId ? arv.porId.get(destino.paiId)?.filhos ?? [] : arv.raiz)
    .map(n => n.item.id).filter(x => x !== id);
  const pos = destino.antesDe ? irmaos.indexOf(destino.antesDe) : -1;
  irmaos.splice(pos < 0 ? irmaos.length : pos, 0, id);
  return irmaos.map((x, k) => ({ id: x, paiId: destino.paiId, ordem: (k + 1) * 10 }))
    .filter(x => {
      const n = arv.porId.get(x.id)!;
      return x.id === id || (n.item.ordem ?? 0) !== x.ordem || (n.item.paiId ?? null) !== x.paiId;
    });
}

/** Recuar (virar filho do irmão de cima) e avançar (subir um nível), como no MS Project. */
export function recuar<T extends ItemArvore>(arv: Arvore<T>, id: string) {
  const no = arv.porId.get(id);
  if (!no) return [];
  const irmaos = no.pai ? no.pai.filhos : arv.raiz;
  const k = irmaos.indexOf(no);
  if (k <= 0) return [];
  return reordenar(arv, id, { paiId: irmaos[k - 1].item.id });
}

export function avancar<T extends ItemArvore>(arv: Arvore<T>, id: string) {
  const no = arv.porId.get(id);
  if (!no || !no.pai) return [];
  const avo = no.pai.pai;
  const tios = avo ? avo.filhos : arv.raiz;
  const depois = tios[tios.indexOf(no.pai) + 1];
  return reordenar(arv, id, { paiId: avo ? avo.item.id : null, antesDe: depois ? depois.item.id : null });
}
