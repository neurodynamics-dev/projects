/* A sessão: a mesma conta do SOMA. Depois do login, o mesmo roteiro do
   portal: conta_ativa e papeis_atuais, o perfil, os membros e os grupos.
   O que cada pessoa pode fazer num plano vem do próprio plano
   (pj_plano_dados → plano.eu); aqui fica só o que é da conta. */

import type { Session } from '@supabase/supabase-js';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Pessoa } from '../md/markdown';
import { traduzirErro } from './api';
import { resolverCodigo } from './referencias';
import { sb, sso } from './supabase';
import type { Grupo, Membro, Perfil } from './tipos';

export interface DadosSessao {
  userId: string;
  email: string | null;
  perfil: Perfil;
  eu: Membro | null;
  membros: Membro[];
  porRegistro: Map<number, Membro>;
  /** quem pode ser mencionado ou alocado (sem quem já saiu) */
  pessoas: Pessoa[];
  grupos: Grupo[];
  grupoPorId: Map<number, Grupo>;
  prefixos: Set<string>;
  /** admin, pessoal ou liderança: vê a carga de todos */
  gestao: boolean;
}

export type EstadoSessao =
  | { fase: 'carregando' }
  | { fase: 'fora'; aviso?: string }
  | { fase: 'encerrada' }
  | { fase: 'erro'; mensagem: string }
  | { fase: 'dentro'; dados: DadosSessao };

interface Ctx {
  estado: EstadoSessao;
  entrar(email: string, senha: string): Promise<string | null>;
  sair(): Promise<void>;
  recarregar(): void;
}

const Contexto = createContext<Ctx | null>(null);

const FORA_DA_EQUIPE = new Set(['desligado', 'egresso']);
export const ativoNaEquipe = (m: Membro) => !FORA_DA_EQUIPE.has(String(m.status ?? '').trim().toLowerCase());

async function carregar(sessao: Session): Promise<EstadoSessao> {
  const user = sessao.user;
  const [ativa, papeis] = await Promise.all([sb.rpc('conta_ativa'), sb.rpc('papeis_atuais')]);
  if (ativa.error) return { fase: 'erro', mensagem: traduzirErro(ativa.error) };
  if (ativa.data === false) return { fase: 'encerrada' };
  const [p, m, g] = await Promise.all([
    sb.from('perfis').select('id,nome,email,papel,registro').eq('id', user.id).single(),
    sb.from('membros').select('registro,nome,cargo,departamento,status,grupos,gestor_registro,foto_url').order('nome'),
    sb.from('grupos').select('id,nome,prefixo,cor,ativo,ordem,chave,reservado').order('ordem').order('nome'),
  ]);
  if (p.error) return { fase: 'erro', mensagem: 'Não foi possível carregar seu perfil: ' + traduzirErro(p.error) };
  const perfil: Perfil = {
    ...(p.data as Omit<Perfil, 'papeis'>),
    papeis: !papeis.error && Array.isArray(papeis.data) && papeis.data.length
      ? (papeis.data as string[])
      : [...new Set([String(p.data.papel || 'leitura'), 'leitura'])],
  };
  const membros = ((m.data ?? []) as Membro[]);
  const grupos = ((g.data ?? []) as Grupo[]).filter(x => x.ativo !== false);
  const porRegistro = new Map(membros.map(x => [x.registro, x]));
  const gestao = perfil.papeis.some(x => x === 'admin' || x === 'pessoal' || x === 'lideranca');
  return {
    fase: 'dentro',
    dados: {
      userId: user.id,
      email: user.email ?? null,
      perfil,
      eu: perfil.registro ? porRegistro.get(perfil.registro) ?? null : null,
      membros,
      porRegistro,
      pessoas: membros.filter(ativoNaEquipe).map(x => ({ registro: x.registro, nome: x.nome })),
      grupos,
      grupoPorId: new Map(grupos.map(x => [x.id, x])),
      prefixos: new Set(grupos.map(x => String(x.prefixo ?? '').toUpperCase()).filter(Boolean)),
      gestao,
    },
  };
}

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoSessao>({ fase: 'carregando' });
  const usuario = useRef<string | null>(null);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    let vivo = true;
    const abrir = (s: Session | null) => {
      if (!vivo) return;
      /* na entrada única, quem não tem sessão entra lá e volta para esta tela.
         Quem tinha e perdeu já está sendo levado pela biblioteca, com o motivo. */
      if (!s && sso && !usuario.current) sso.irParaEntrada();
      if (!s) { usuario.current = null; setEstado(e => (e.fase === 'fora' ? e : { fase: 'fora' })); return; }
      if (usuario.current === s.user.id) return; // renovação do token: nada muda
      usuario.current = s.user.id;
      setEstado({ fase: 'carregando' });
      carregar(s).then(r => vivo && setEstado(r), e => vivo && setEstado({ fase: 'erro', mensagem: traduzirErro(e) }));
    };
    sb.auth.getSession().then(({ data }) => abrir(data.session));
    // a documentação do supabase-js pede para não chamar o cliente dentro do callback: adia
    const { data: sub } = sb.auth.onAuthStateChange((_ev, s) => { setTimeout(() => abrir(s), 0); });
    return () => { vivo = false; sub.subscription.unsubscribe(); };
  }, [versao]);

  const entrar = useCallback(async (email: string, senha: string) => {
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: senha });
    if (!error) return null;
    if (/invalid login credentials/i.test(error.message)) return 'E-mail ou senha não conferem.';
    if (/email not confirmed/i.test(error.message)) return 'Confirme o e-mail (o link chegou na sua caixa de entrada) antes de entrar.';
    if (/rate limit|too many/i.test(error.message)) return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.';
    return traduzirErro(error);
  }, []);

  const sair = useCallback(async () => {
    if (sso) { await sso.sair(); return; } // sai de todas as plataformas neste navegador e vai para a entrada
    await sb.auth.signOut({ scope: 'local' }); // só este aparelho; o padrão encerraria os outros e os agentes
    usuario.current = null;
    setEstado({ fase: 'fora' });
  }, []);

  const recarregar = useCallback(() => { usuario.current = null; setVersao(v => v + 1); }, []);

  const valor = useMemo(() => ({ estado, entrar, sair, recarregar }), [estado, entrar, sair, recarregar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useContaSessao(): Ctx {
  const c = useContext(Contexto);
  if (!c) throw new Error('useContaSessao fora do ProvedorSessao');
  return c;
}

/** Os dados da sessão (só dentro da casca, quando já se entrou). */
export function useSessao(): DadosSessao {
  const { estado } = useContaSessao();
  if (estado.fase !== 'dentro') throw new Error('useSessao sem sessão');
  return estado.dados;
}

/** O nome de alguém pelo registro (ou o próprio número, se a ficha não estiver visível). */
export function useNome() {
  const s = useSessao();
  return useCallback((r: number | null | undefined) => (r ? s.porRegistro.get(r)?.nome ?? `Registro ${r}` : ''), [s]);
}

/** As opções do markdown: as pessoas, eu e os códigos, no contexto do plano aberto. */
export function useOpcoesMd(plano?: string | null) {
  const s = useSessao();
  return useMemo(() => ({
    pessoas: s.pessoas,
    eu: s.perfil.registro,
    codigo: (cod: string) => resolverCodigo(cod, { prefixos: s.prefixos, plano }),
  }), [s, plano]);
}
