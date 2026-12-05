import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useApi } from '../api/contexto';
import { useNomes } from '../api/consultas';
import { ESTADOS } from '../dominio/estados';
import { FINALIDADES } from '../dominio/carimbo';
import { URL_VALIDACAO, validarVerificador } from '../dominio/codigos';
import { dataHora } from '../dominio/datas';
import { Alerta, Botao, Cabecalho, Campo, Cartao, Esqueleto, Spec } from '../ui/base';

/* A página que o QR do rodapé abre. No Docs de verdade ela mora em
   auth.neurodynamics.dev e não pede login: quem recebeu a cópia, de
   dentro ou de fora, confere se ela saiu do Docs e se ainda vale. */

const rota = getRouteApi('/validar/$verificador');
const VALE = ['Vigente', 'Aprovado', 'Ativo', 'Ativa', 'Em uso'];

function normalizar(v: string): string {
  const s = v.toUpperCase().replace(/[^0-9A-Z]/g, '');
  return s.length > 4 ? `${s.slice(0, 4)}-${s.slice(4, 8)}` : s;
}

export function Validar() {
  const { verificador } = rota.useParams();
  const api = useApi();
  const navegar = useNavigate();
  const { nome } = useNomes();
  const codigo = normalizar(verificador);
  const q = useQuery({ queryKey: ['validar', codigo], queryFn: () => api.validar(codigo), enabled: validarVerificador(codigo) });
  const [outro, setOutro] = useState('');
  const [erro, setErro] = useState('');

  const conferir = (e: React.FormEvent) => {
    e.preventDefault();
    const v = normalizar(outro);
    if (!validarVerificador(v)) return setErro('São oito letras e números, como 7KQ2-M9XD. Sem 0, 1, I, L ou O.');
    setErro('');
    setOutro('');
    void navegar({ to: '/validar/$verificador', params: { verificador: v } });
  };

  const r = q.data;
  const vale = r ? VALE.includes(r.estadoHoje) : false;
  const controlado = !!r && /^[A-Z]+$/.test(r.emissao.revisao);

  return (
    <div className="validacao">
      <Cabecalho eyebrow={URL_VALIDACAO.replace(/\/v\/$/, '')} titulo="Validação de cópia" lead="Confere uma cópia que saiu do Docs: qual revisão é, se ainda vale e quem baixou." />

      {!validarVerificador(codigo) ? (
        <Alerta tom="critical" titulo={`"${verificador}" não é um verificador`}>
          O verificador tem oito letras e números, como 7KQ2-M9XD. Ele está no rodapé de toda folha da cópia.
        </Alerta>
      ) : q.isPending ? (
        <Esqueleto linhas={4} />
      ) : !r ? (
        <Alerta tom="critical" titulo={`O verificador ${codigo} não existe`}>
          Esta cópia não saiu do Docs, ou o código foi copiado errado. Confira as oito letras no rodapé. Na dúvida, não use a cópia e fale com a Qualidade.
        </Alerta>
      ) : (
        <>
          {vale ? (
            <Alerta tom="nominal" titulo="Cópia autêntica, e a revisão continua valendo">
              Esta cópia saiu do Docs e o conteúdo dela é o que vale hoje.
            </Alerta>
          ) : (
            <Alerta tom="caution" titulo="Cópia autêntica, mas a revisão não vale mais">
              {r.estadoHoje}. Para trabalhar, use a revisão vigente: peça a quem enviou ou baixe no Docs.
            </Alerta>
          )}
          <Cartao>
            <Spec
              pares={[
                ['Documento', <span className="mono">{r.emissao.item}</span>],
                ['Título', r.emissao.titulo],
                !!r.emissao.revisao && ['Revisão', controlado ? `Rev. ${r.emissao.revisao}` : r.emissao.revisao],
                controlado && ['Na emissão', ESTADOS[r.emissao.estadoRevisao].rotulo],
                ['Hoje', r.estadoHoje],
                ['Finalidade', FINALIDADES[r.emissao.finalidade].rotulo],
                !!r.emissao.destino && [r.emissao.finalidade === 'controlada' ? 'Local' : 'Destino', r.emissao.destino],
                !!r.emissao.numeroCopia && ['Cópia', `nº ${r.emissao.numeroCopia}`],
                ['Baixada por', nome(r.emissao.pessoa)],
                ['Em', dataHora(r.emissao.em)],
                ['Folha de controle', r.emissao.folhaDeControle ? 'Sim' : 'Não'],
                !!r.emissao.sha256 && [
                  'SHA-256 do arquivo',
                  <span className="sha" title={r.emissao.sha256}>
                    <code>{r.emissao.sha256}</code>
                  </span>,
                ],
              ]}
            />
          </Cartao>
          <p className="peq quieto">
            Quem é da NeuroDynamics abre o documento no acervo:{' '}
            <Link className="link mono" to="/acervo/$codigo" params={{ codigo: r.emissao.item }}>
              {r.emissao.item}
            </Link>
            .
          </p>
        </>
      )}

      <Cartao titulo="Conferir outra cópia">
        <form onSubmit={conferir} className="form-linha">
          <Campo rotulo="Verificador" dica="Está no rodapé, ao lado do QR." erro={erro || undefined}>
            {id => <input id={id} className="mono" value={outro} onChange={e => setOutro(e.target.value)} placeholder="7KQ2-M9XD" autoComplete="off" spellCheck={false} />}
          </Campo>
          <Botao variante="solid" type="submit">
            Conferir
          </Botao>
        </form>
      </Cartao>
    </div>
  );
}
