import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useApi } from './contexto';
import type { ArquivoEnviado, FiltroAcervo, NovaPasta, NovoPedido, PedidoEmissao } from './DocsApi';
import type { Pessoa } from '../dominio/tipos';

/* As consultas que as telas usam. Uma chave por recurso; as mutações
   invalidam o que mudaram, e a tela se redesenha sozinha. */

export const chaves = {
  sessao: ['sessao'] as const,
  pessoas: ['pessoas'] as const,
  espacos: ['espacos'] as const,
  mesa: ['mesa'] as const,
  acervo: (f: FiltroAcervo) => ['acervo', f] as const,
  item: (c: string) => ['item', c] as const,
  pedidos: ['pedidos'] as const,
  ordens: ['ordens'] as const,
  ordem: (c: string) => ['ordem', c] as const,
  qualidade: ['qualidade'] as const,
  projeto: (id: string) => ['projeto', id] as const,
  avisos: ['avisos'] as const,
  pastas: ['pastas'] as const,
  pasta: (id: string) => ['pasta', id] as const,
  autorizacoes: ['autorizacoes'] as const,
  visualizar: (item: string, revisao: string) => ['visualizar', item, revisao] as const,
  previa: (p: PedidoEmissao) => ['previa', p] as const,
};

export function useSessao() {
  const api = useApi();
  return useQuery({ queryKey: chaves.sessao, queryFn: () => api.sessao(), staleTime: Infinity });
}

export function usePessoas() {
  const api = useApi();
  return useQuery({ queryKey: chaves.pessoas, queryFn: () => api.pessoas(), staleTime: Infinity });
}

/** Nome de uma pessoa pelo id, para as telas não repetirem a busca. */
export function useNomes() {
  const { data } = usePessoas();
  return useMemo(() => {
    const mapa = new Map<string, Pessoa>((data ?? []).map(p => [p.id, p]));
    const nome = (id?: string) => (id ? mapa.get(id)?.nome ?? id : '');
    const pessoa = (id: string) => mapa.get(id);
    return { nome, pessoa };
  }, [data]);
}

export function useEspacos() {
  const api = useApi();
  const q = useQuery({ queryKey: chaves.espacos, queryFn: () => api.espacos(), staleTime: Infinity });
  const nomeEspaco = useMemo(() => {
    const m = new Map((q.data ?? []).map(e => [e.id, e.nome]));
    return (id: string) => m.get(id) ?? id;
  }, [q.data]);
  return { ...q, nomeEspaco };
}

export function useMesa() {
  const api = useApi();
  return useQuery({ queryKey: chaves.mesa, queryFn: () => api.mesa() });
}

export function useAcervo(filtro: FiltroAcervo) {
  const api = useApi();
  return useQuery({ queryKey: chaves.acervo(filtro), queryFn: () => api.acervo(filtro), placeholderData: prev => prev });
}

export function useItem(codigo: string, ativo = true) {
  const api = useApi();
  return useQuery({ queryKey: chaves.item(codigo), queryFn: () => api.item(codigo), retry: false, enabled: ativo && !!codigo });
}

/** Os detalhes de vários itens, na mesma chave de useItem: os itens afetados de uma CO. */
export function useItens(codigos: string[]) {
  const api = useApi();
  return useQueries({ queries: codigos.map(c => ({ queryKey: chaves.item(c), queryFn: () => api.item(c), retry: false })) });
}

/** O acervo inteiro como consulta por código, para mostrar títulos ao lado dos códigos. */
export function useItensPorCodigo() {
  const { data } = useAcervo({});
  return useMemo(() => {
    const mapa = new Map((data?.itens ?? []).map(i => [i.codigo, i]));
    return (codigo: string) => mapa.get(codigo);
  }, [data]);
}

export function usePedidos() {
  const api = useApi();
  return useQuery({ queryKey: chaves.pedidos, queryFn: () => api.pedidos() });
}

export function useOrdens() {
  const api = useApi();
  return useQuery({ queryKey: chaves.ordens, queryFn: () => api.ordens() });
}

export function useOrdem(codigo: string) {
  const api = useApi();
  return useQuery({ queryKey: chaves.ordem(codigo), queryFn: () => api.ordem(codigo), retry: false });
}

export function useQualidade() {
  const api = useApi();
  return useQuery({ queryKey: chaves.qualidade, queryFn: () => api.qualidade() });
}

export function useProjeto(id: string) {
  const api = useApi();
  return useQuery({ queryKey: chaves.projeto(id), queryFn: () => api.projeto(id), retry: false });
}

export function useAvisos() {
  const api = useApi();
  return useQuery({ queryKey: chaves.avisos, queryFn: () => api.avisos() });
}

/** O arquivo da revisão, para o visualizador. */
export function useVisualizar(item: string, revisao: string, ativo = true) {
  const api = useApi();
  return useQuery({
    queryKey: chaves.visualizar(item, revisao),
    queryFn: () => api.visualizar(item, revisao || undefined),
    enabled: ativo && !!item,
    placeholderData: prev => prev,
    staleTime: 60_000,
  });
}

/** A prévia da emissão: o arquivo carimbado, com os códigos em X. */
export function usePreviaEmissao(p: PedidoEmissao, ativo = true) {
  const api = useApi();
  return useQuery({ queryKey: chaves.previa(p), queryFn: () => api.previaEmissao(p), enabled: ativo && !!p.item, placeholderData: prev => prev, staleTime: 60_000, retry: false });
}

export function usePastas() {
  const api = useApi();
  return useQuery({ queryKey: chaves.pastas, queryFn: () => api.pastas() });
}

export function usePasta(id: string) {
  const api = useApi();
  return useQuery({ queryKey: chaves.pasta(id), queryFn: () => api.pasta(id), retry: false });
}

/** O cadastro de autorizações de uso de imagem, na data de hoje. */
export function useAutorizacoes() {
  const api = useApi();
  return useQuery({ queryKey: chaves.autorizacoes, queryFn: () => api.autorizacoes() });
}

/** Depois de qualquer mudança no acervo, tudo o que pode ter mudado. */
function useRecarregarTudo() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ predicate: q => !['pessoas', 'espacos'].includes(String(q.queryKey[0])) });
}

export function useAprovar(codigo: string) {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (a: { comentario: string; senha: string }) => api.aprovarOrdem(codigo, a), onSuccess: recarregar });
}

export function useDevolver(codigo: string) {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (motivo: string) => api.devolverOrdem(codigo, motivo), onSuccess: recarregar });
}

export function useLiberar(codigo: string) {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (senha: string) => api.liberarOrdem(codigo, senha), onSuccess: recarregar });
}

export function useCriarPedido() {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (p: NovoPedido) => api.criarPedido(p), onSuccess: recarregar });
}

export function useEmitir() {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (p: PedidoEmissao) => api.emitir(p), onSuccess: recarregar });
}

export function useTomarCiencia() {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (id: string) => api.tomarCiencia(id), onSuccess: recarregar });
}

export function useRecolher() {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({
    mutationFn: (c: { item: string; revisao: string; numero: number }) => api.recolherCopia(c.item, c.revisao, c.numero),
    onSuccess: recarregar,
  });
}

/* check-out, check-in e lock: o branch da Change Order */

export function useCheckout() {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (c: { item: string; ordem: string }) => api.checkout(c.item, c.ordem), onSuccess: recarregar });
}

export function useCheckin() {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (c: { item: string; ordem: string; nota: string; arquivo?: string }) => api.checkin(c.item, c.ordem, { nota: c.nota, ...(c.arquivo ? { arquivo: c.arquivo } : {}) }), onSuccess: recarregar });
}

export function useDesfazerCheckout() {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (c: { item: string; ordem: string }) => api.desfazerCheckout(c.item, c.ordem), onSuccess: recarregar });
}

export function useSubmeter(codigo: string) {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: () => api.submeterOrdem(codigo), onSuccess: recarregar });
}

export function useLockOrdem(codigo: string) {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (nota: string) => api.lockOrdem(codigo, nota), onSuccess: recarregar });
}

export function useUnlockOrdem(codigo: string) {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: () => api.unlockOrdem(codigo), onSuccess: recarregar });
}

/* pastas de mídia */

export function useCriarPasta() {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (p: NovaPasta) => api.criarPasta(p), onSuccess: recarregar });
}

export function useEnviarArquivos(pasta: string) {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (arquivos: ArquivoEnviado[]) => api.enviarArquivos(pasta, arquivos), onSuccess: recarregar });
}

export function useEtiquetar(pasta: string) {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({
    mutationFn: (e: { arquivos: string[]; incluir?: string[]; remover?: string[] }) => api.etiquetar(pasta, e.arquivos, { ...(e.incluir ? { incluir: e.incluir } : {}), ...(e.remover ? { remover: e.remover } : {}) }),
    onSuccess: recarregar,
  });
}

export function useDefinirRetratados(pasta: string) {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (nomes: string[]) => api.definirRetratados(pasta, nomes), onSuccess: recarregar });
}

export function useEmitirTermos() {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (t: { pessoas: string[]; vias: number }) => api.emitirTermos(t), onSuccess: recarregar });
}

export function usePdfDoTermo() {
  const api = useApi();
  return useMutation({ mutationFn: (codigo: string) => api.pdfDoTermo(codigo) });
}

export function useRegistrarAssinatura() {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (r: { codigo: string; data: string; pessoa?: string }) => api.registrarAssinatura(r.codigo, { data: r.data, ...(r.pessoa ? { pessoa: r.pessoa } : {}) }), onSuccess: recarregar });
}

export function useRevogarAutorizacao() {
  const api = useApi();
  const recarregar = useRecarregarTudo();
  return useMutation({ mutationFn: (r: { codigo: string; data: string; nota: string }) => api.revogarAutorizacao(r.codigo, { data: r.data, nota: r.nota }), onSuccess: recarregar });
}

export function useTrocarPessoa() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.trocarPessoa(id),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useRestaurar() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await api.restaurar?.();
    },
    onSuccess: () => qc.invalidateQueries(),
  });
}
