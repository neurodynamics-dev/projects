/* Entrar: a mesma conta e a mesma porta do SOMA. Criar conta e trocar a
   senha continuam no portal (um lugar só para a conta). Com a entrada única
   ligada (src/config.ts), o formulário também fica lá. */

import { type FormEvent, type ReactNode, useState } from 'react';
import { PORTAL_URL } from '../config';
import { useContaSessao } from '../lib/sessao';
import { sso } from '../lib/supabase';
import { Botao, Campo, Nota } from './blocos';

/** a entrada é sempre no escuro, com a imagem da casa ao lado */
function Porta({ children }: { children: ReactNode }) {
  return (
    <div className="login-wrap noite">
      <div className="lg-fundo" aria-hidden="true" />
      <div className="lg-frase" aria-hidden="true"><p>Projetos, do escopo à entrega.</p></div>
      <main className="login">
        <div className="lg"><img src="/ui/marca/projects.svg" alt="NeuroDynamics Projects" height="26" /></div>
        {children}
      </main>
    </div>
  );
}

/** a caminho da entrada única; o botão serve a quem voltou com o navegador e ficou aqui */
function IndoParaEntrada() {
  return (
    <Porta>
      <h1>Abrindo entrada</h1>
      <Botao tipo="ghost" grande cheio onClick={() => sso?.irParaEntrada()}>Abrir entrada</Botao>
    </Porta>
  );
}

export function Login({ aviso }: { aviso?: string }) {
  return sso ? <IndoParaEntrada /> : <Formulario aviso={aviso} />;
}

function Formulario({ aviso }: { aviso?: string }) {
  const { entrar } = useContaSessao();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !senha) { setErro('Preencha o e-mail e a senha.'); return; }
    setOcupado(true);
    setErro(null);
    const r = await entrar(email, senha);
    setOcupado(false);
    if (r) setErro(r);
  };

  return (
    <Porta>
      <form onSubmit={enviar} noValidate>
        <h1>Entrar</h1>
        {aviso && <Nota>{aviso}</Nota>}
        <Campo rotulo="E-mail da conta SOMA" htmlFor="l-email">
          <input id="l-email" type="email" autoComplete="username" inputMode="email" placeholder="voce@neurodynamics.dev"
            value={email} onChange={e => setEmail(e.target.value)} autoFocus />
        </Campo>
        <Campo rotulo="Senha" htmlFor="l-senha">
          <input id="l-senha" type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} />
        </Campo>
        <Botao type="submit" tipo="confirma" grande cheio disabled={ocupado}>{ocupado ? 'Entrando' : 'Entrar'}</Botao>
        <p className="n-erro" role="alert">{erro ?? ''}</p>
        <p className="nota">
          <a href={`${PORTAL_URL}/`} target="_blank" rel="noopener noreferrer">Criar conta</a>
          <a href={`${PORTAL_URL}/`} target="_blank" rel="noopener noreferrer">Esqueci minha senha</a>
        </p>
      </form>
    </Porta>
  );
}

export function AcessoEncerrado() {
  const { sair } = useContaSessao();
  return (
    <Porta>
      <h1>Acesso encerrado</h1>
      <p className="hint">Conta de uma pessoa sem vínculo ativo com a NeuroDynamics.</p>
      <Botao tipo="ghost" grande cheio onClick={() => void sair()}>Sair</Botao>
    </Porta>
  );
}

export function ErroDeEntrada({ mensagem, tentar }: { mensagem: string; tentar: () => void }) {
  const { sair } = useContaSessao();
  return (
    <Porta>
      <h1>Projects indisponível</h1>
      <p className="hint">{mensagem}</p>
      <Botao tipo="solid" grande cheio onClick={tentar}>Tentar de novo</Botao>
      <p className="nota"><a href="#/" onClick={e => { e.preventDefault(); void sair(); }}>Usar outra conta</a></p>
    </Porta>
  );
}
