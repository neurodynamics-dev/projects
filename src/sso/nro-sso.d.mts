/* Os tipos do que o Projects usa de nro-sso. Os dois arquivos ao lado são
   cópias de membro/sso/ e não se editam aqui: lá, testes/sso.mjs confere
   que as cópias são iguais. */
import type { createClient, Session, SupabaseClient } from '@supabase/supabase-js';

export interface OpcoesSso {
  url?: string;
  chave?: string;
  modo?: 'cookie' | 'local';
  chaveLocal?: string;
  entrada?: string;
  /** aceitar no endereço a volta de um login (?code=): só a entrada precisa */
  lerEndereco?: boolean;
  /** 'pkce' (o padrão) ou 'implicit' */
  fluxo?: 'pkce' | 'implicit';
  criarCliente?: typeof createClient;
}

export interface Sso {
  sb: SupabaseClient;
  /** cai para 'local' onde o cookie da casa não funciona (localhost, cookies bloqueados) */
  loja: { modo: 'cookie' | 'local' };
  /** leva para a entrada, que devolve a pessoa a esta mesma tela */
  /** a sessão; sem ela, leva à entrada e volta para esta tela */
  exigirSessao(voltarPara?: string | null): Promise<Session | null>;
  irParaEntrada(voltarPara?: string | null, extra?: { motivo?: string; nivel?: 'aal2' }): void;
  sair(op?: { onde?: 'aqui' | 'todos' | 'outros'; ir?: boolean }): Promise<{ ok: boolean; erro: unknown }>;
}

declare const NROSSO: {
  iniciar(op?: OpcoesSso): Sso;
  cliente(op?: OpcoesSso): SupabaseClient;
  enderecoDaEntrada(voltarPara?: string | null): string;
};
export default NROSSO;
