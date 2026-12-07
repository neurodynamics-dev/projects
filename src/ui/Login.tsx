/* Entrar: a mesma conta do SOMA. Criar conta e trocar a senha continuam
   no portal (um lugar só para a conta). */

import { type FormEvent, useState } from 'react';
import { PORTAL_URL } from '../config';
import { useContaSessao } from '../lib/sessao';
import { useTema } from '../lib/tema';

export function Login({ aviso }: { aviso?: string }) {
  const { entrar } = useContaSessao();
  const [tema] = useTema();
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
    <div className="login-wrap">
      <form className="login" onSubmit={enviar} noValidate>
        <div className="lg">
          <img src={tema === 'claro' ? '/marca/imagotipo-preto.png' : '/marca/imagotipo-branco.webp'} alt="NeuroDynamics" />
        </div>
        <h1>Projects</h1>
        <p className="hint">Entre com a sua conta do SOMA.</p>
        {aviso && <p className="lg-aviso" role="status">{aviso}</p>}
        <div className="fld">
          <label htmlFor="l-email">E-mail</label>
          <input id="l-email" type="email" autoComplete="username" inputMode="email" placeholder="voce@neurodynamics.dev"
            value={email} onChange={e => setEmail(e.target.value)} autoFocus />
        </div>
        <div className="fld">
          <label htmlFor="l-senha">Senha</label>
          <input id="l-senha" type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} />
        </div>
        <button className="btn solid lg-go" type="submit" disabled={ocupado}>{ocupado ? 'Entrando' : 'Entrar'}</button>
        <p className="err-msg" role="alert">{erro ?? ''}</p>
        <p className="nota">
          <a href={`${PORTAL_URL}/`} target="_blank" rel="noopener noreferrer">Criar conta</a>
          <span aria-hidden="true">&nbsp;|&nbsp;</span>
          <a href={`${PORTAL_URL}/`} target="_blank" rel="noopener noreferrer">Esqueci minha senha</a>
        </p>
        <p className="nota">A conta, os grupos e as permissões são os do SOMA.</p>
      </form>
    </div>
  );
}

export function AcessoEncerrado() {
  const { sair } = useContaSessao();
  return (
    <div className="login-wrap">
      <div className="login">
        <h1>Acesso encerrado</h1>
        <p className="hint">A conta está ligada a um membro sem vínculo ativo com a NeuroDynamics. O Projects é da equipe em atividade.</p>
        <button className="btn ghost lg-go" onClick={() => void sair()}>Sair</button>
      </div>
    </div>
  );
}

export function ErroDeEntrada({ mensagem, tentar }: { mensagem: string; tentar: () => void }) {
  const { sair } = useContaSessao();
  return (
    <div className="login-wrap">
      <div className="login">
        <h1>Não foi possível abrir</h1>
        <p className="hint">{mensagem}</p>
        <button className="btn claro lg-go" onClick={tentar}>Tentar de novo</button>
        <p className="nota"><a href="#/" onClick={e => { e.preventDefault(); void sair(); }}>Sair e entrar com outra conta</a></p>
      </div>
    </div>
  );
}
