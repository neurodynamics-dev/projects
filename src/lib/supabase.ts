import { createClient } from '@supabase/supabase-js';
import { CHAVE_SESSAO, SUPABASE_CHAVE, SUPABASE_URL } from '../config';

/* Um cliente só para o app inteiro. detectSessionInUrl aceita a sessão que
   o portal pode entregar no endereço (#access_token=...&refresh_token=...),
   para quem já entrou no SOMA não digitar a senha de novo. */
export const sb = createClient(SUPABASE_URL, SUPABASE_CHAVE, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: CHAVE_SESSAO,
  },
});
