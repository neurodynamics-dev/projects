import { createClient } from '@supabase/supabase-js';
import { CHAVE_SESSAO, ENTRADA_UNICA, PORTAL_URL, SUPABASE_CHAVE, SUPABASE_URL } from '../config';
import NROSSO, { type OpcoesSso } from '../sso/nro-sso.mjs';

const casa: OpcoesSso = {
  url: SUPABASE_URL,
  chave: SUPABASE_CHAVE,
  chaveLocal: CHAVE_SESSAO,
  entrada: `${PORTAL_URL}/auth/entrar/`,
  lerEndereco: false,
  criarCliente: createClient,
};

const compartilhada = ENTRADA_UNICA === '1' ? NROSSO.iniciar({ ...casa, modo: 'cookie' }) : null;

/** A sessão única da equipe, ou null quando o Projects cuida da própria
    entrada: com ela desligada, no localhost ou com os cookies bloqueados. */
export const sso = compartilhada?.loja.modo === 'cookie' ? compartilhada : null;

/* Um cliente só para o app inteiro. Fora da entrada única,
   detectSessionInUrl aceita a sessão que o portal pode entregar no endereço
   (#access_token=...&refresh_token=...), para quem já entrou no SOMA não
   digitar a senha de novo. */
export const sb = compartilhada?.sb
  ?? (ENTRADA_UNICA === '0' ? NROSSO.cliente({ ...casa, modo: 'local' }) : createClient(SUPABASE_URL, SUPABASE_CHAVE, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: CHAVE_SESSAO,
    },
  }));
