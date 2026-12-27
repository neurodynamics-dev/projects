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
/** onde fica a sessão do Projects enquanto a entrada única está desligada */
export const CHAVE_SESSAO = 'nd.projects.auth';
/** A entrada única da equipe (membro/_3.0/SSO.md). Decide-se no build:
    sem valor, o Projects tem o próprio formulário e a própria sessão;
    '1', a sessão é a de todas as plataformas e quem não entrou vai para
    membro.neurodynamics.dev/auth/entrar/. '0' é a volta: o formulário daqui
    outra vez, trazendo a sessão que estava em uso, sem deslogar ninguém. */
export const ENTRADA_UNICA = env.VITE_ENTRADA_UNICA;
