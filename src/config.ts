/* O banco é o mesmo do SOMA e os endereços são os do ecossistema. A chave
   publicável é pública por desenho (é a mesma que o portal publica): quem
   protege os dados é a RLS do banco, não o segredo dela. Para apontar um
   ambiente de teste, defina VITE_SUPABASE_URL e VITE_SUPABASE_CHAVE no
   .env.local (fora do git). */

// no build do Vite, import.meta.env existe; quando o próprio vite.config
// importa este arquivo (no Node), não
const env = ((import.meta as { env?: Record<string, string | undefined> }).env ?? {});

export const VERSAO = '1.0.0';
export const SUPABASE_URL = env.VITE_SUPABASE_URL || 'https://rxzmkyjttzzpwtodqkve.supabase.co';
export const SUPABASE_CHAVE = env.VITE_SUPABASE_CHAVE || 'sb_publishable_MJFR-aaQqTS1BthxYJG2kg_5XGhs9wg';
/** o portal do membro: criar conta, trocar senha, o resto do SOMA */
export const PORTAL_URL = (env.VITE_PORTAL_URL || 'https://membro.neurodynamics.dev').replace(/\/$/, '');
/** o endereço público do Projects (os links das notificações apontam para cá) */
export const PROJECTS_URL = 'https://projects.neurodynamics.dev';
/** a chave do tema, a mesma do SOMA */
export const CHAVE_TEMA = 'nd.tema';
/** a sessão do Projects fica separada da do portal (outro domínio, outra chave) */
export const CHAVE_SESSAO = 'nd.projects.auth';
