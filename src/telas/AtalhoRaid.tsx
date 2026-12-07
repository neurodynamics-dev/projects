/* O atalho de um item do RAID (#/r/RSK-12): o número é único no banco (os
   quatro tipos dividem a sequência), então uma menção como RSK-12 num texto
   qualquer chega aqui, e daqui ao plano do item, já com ele aberto. Se o
   tipo mudou depois da menção (RSK-12 virou PRB-12), abre pelo código novo. */

import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { ErroApi } from '../lib/api';
import { useCarteira } from '../lib/consultas';
import { ir } from '../lib/rota';
import { sb } from '../lib/supabase';
import { Carregando, Erro, Vazio } from '../ui/comum';

export default function AtalhoRaid({ codigo }: { codigo: string }) {
  const m = /^(RSK|PRB|PRM|DEC)-(\d+)$/.exec(codigo);
  const q = useQuery({
    queryKey: ['raid', codigo],
    queryFn: async () => {
      const { data, error } = await sb.from('pj_riscos').select('id,plano_id,codigo').eq('numero', Number(m![2])).maybeSingle();
      if (error) throw new ErroApi(error.message, error.code);
      return data as { id: string; plano_id: string; codigo: string } | null;
    },
    enabled: !!m,
  });
  const carteira = useCarteira();
  const plano = q.data ? (carteira.data ?? []).find(e => e.plano_id === q.data!.plano_id) : null;

  const atual = q.data?.codigo ?? codigo;
  useEffect(() => {
    if (plano) ir(`/p/${plano.codigo}/riscos/${atual}`, { substituir: true });
  }, [plano, atual]);

  if (!m) return <Vazio icone="alerta" titulo="Código inválido" texto={`${codigo} não é um código de risco, problema, premissa ou decisão.`} />;
  if (q.isError) return <Erro erro={q.error} tentar={() => q.refetch()} />;
  if (carteira.isError) return <Erro erro={carteira.error} tentar={() => carteira.refetch()} />;
  if (q.isLoading || carteira.isLoading || plano) return <Carregando texto={`Abrindo ${codigo}`} />;
  return <Vazio icone="riscos" titulo={`${codigo} não encontrado`} texto="O item não existe ou está num plano que você não pode ver."><a className="btn ghost mini" href="#/">Carteira</a></Vazio>;
}
