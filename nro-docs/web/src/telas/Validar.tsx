import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useApi } from '../api/contexto';
import { useNomes } from '../api/consultas';
import type { Validacao } from '../api/DocsApi';
import { ESTADOS } from '../dominio/estados';
import { FINALIDADES } from '../dominio/carimbo';
import { HOST_VALIDACAO, normalizarVerificador } from '../dominio/codigos';
import { data, dataHora } from '../dominio/datas';
import { SITUACAO_TERMO } from '../dominio/midia';
import { Alerta, Botao, Cabecalho, Campo, Cartao, Esqueleto, PillDef, Spec } from '../ui/base';

/* A validação pública, como o authenticator do SOMA (auth.neurodynamics.dev):
   o código verificador localiza a emissão; o código de controle, quando
   informado, confirma que o conteúdo é o registrado. Sem login. A
   situação é a de hoje, não a da emissão. */

const DICA_VERIFICADOR = 'O código verificador tem 12 caracteres, em três grupos de quatro. As letras I, L, O e U não são usadas.';
const DICA_CONTROLE =
  'Código de controle: os oito primeiros caracteres (hexadecimais) do SHA-256 do conteúdo emitido. Confirma que o conteúdo impresso é o registrado na emissão.';
const DEFINE_VALIDACAO =
  'Validação: confirmação da origem de uma cópia ou de um termo emitido pelo NRO Docs, pelo código verificador e pelo código de controle impressos na legenda de autenticação. A situação informada é a da data da consulta.';

const limparControle = (k: string) => k.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 8);

export function Validar() {
  const params = useParams({ strict: false }) as { verificador?: string };
  const busca = useSearch({ strict: false }) as { k?: string };
  const api = useApi();
  const navegar = useNavigate();
  const { nome } = useNomes();
  const codigo = params.verificador ? normalizarVerificador(params.verificador) : null;
  const controle = busca.k ? limparControle(busca.k) : '';
  const q = useQuery({
    queryKey: ['validar', codigo, controle],
    queryFn: () => api.validar(codigo!, controle || undefined),
    enabled: !!codigo,
  });

  const [ver, setVer] = useState(params.verificador ?? '');
  const [ctl, setCtl] = useState(controle);
  const [erro, setErro] = useState('');
  useEffect(() => {
    setVer(params.verificador ?? '');
    setCtl(controle);
  }, [params.verificador, controle]);

  const conferir = (e: React.FormEvent) => {
    e.preventDefault();
    const v = normalizarVerificador(ver);
    if (!v) return setErro('Código verificador inválido.');
    const k = limparControle(ctl);
    if (k && k.length !== 8) return setErro('Código de controle: oito caracteres, de 0 a 9 e de A a F.');
    setErro('');
    void navegar({ to: '/validar/$verificador', params: { verificador: v }, search: k ? { k } : {} });
  };

  return (
    <div className="validacao">
      <Cabecalho eyebrow={HOST_VALIDACAO} titulo="Validação de documento" dica={DEFINE_VALIDACAO} />

      <Cartao>
        <form onSubmit={conferir} className="form-validar" noValidate>
          <Campo rotulo="Código verificador" dica={DICA_VERIFICADOR} erro={erro && !erro.startsWith('Código de controle') ? erro : undefined}>
            {id => (
              <input id={id} className="mono" value={ver} onChange={e => setVer(e.target.value)} placeholder="XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} maxLength={18} />
            )}
          </Campo>
          <Campo rotulo="Código de controle (opcional)" dica={DICA_CONTROLE} erro={erro.startsWith('Código de controle') ? erro : undefined}>
            {id => <input id={id} className="mono" value={ctl} onChange={e => setCtl(e.target.value)} placeholder="XXXXXXXX" autoComplete="off" spellCheck={false} maxLength={10} />}
          </Campo>
          <Botao variante="solid" type="submit">
            Validar
          </Botao>
        </form>
      </Cartao>

      {params.verificador && !codigo ? (
        <Alerta tom="critical" titulo="Código verificador inválido">
          {params.verificador}: fora do formato XXXX-XXXX-XXXX.
        </Alerta>
      ) : !codigo ? null : q.isPending ? (
        <Esqueleto linhas={4} />
      ) : q.error ? (
        <Alerta tom="critical" titulo="Falha na validação">
          {q.error instanceof Error ? q.error.message : 'Falha de comunicação com o servidor.'}
        </Alerta>
      ) : !q.data ? (
        <Alerta tom="critical" titulo="Código não encontrado">
          Nenhuma emissão registrada com o código verificador {codigo}. Documento sem origem comprovada no NRO Docs.
        </Alerta>
      ) : (
        <Resultado r={q.data} nome={nome} />
      )}
    </div>
  );
}

function Resultado({ r, nome }: { r: Validacao; nome: (id?: string) => string }) {
  const controle =
    r.controle === null ? 'Não informado' : r.controle ? 'Confere com o registro da emissão' : 'Não confere com o registro da emissão';

  if (r.controle === false)
    return (
      <Alerta tom="critical" titulo="Código de controle divergente">
        O código verificador {r.verificador} existe, mas o código de controle informado não corresponde ao conteúdo registrado na emissão. Conteúdo sem autenticidade comprovada.
      </Alerta>
    );

  if (r.termo) {
    const t = r.termo;
    const s = SITUACAO_TERMO[t.situacao];
    return (
      <>
        <Alerta tom={s.uso ? 'nominal' : 'caution'} titulo={`Termo autêntico: ${t.codigo}`}>
          Termo de autorização de uso de imagem emitido pelo NRO Docs, para divulgação em geral. {r.situacao}.
        </Alerta>
        <Cartao titulo="Registro do termo">
          <Spec
            pares={[
              ['Termo', <span className="mono">{t.codigo}</span>],
              ['Pessoa retratada', t.pessoa ?? <span className="quieto">Via em branco, sem registro de assinatura</span>],
              ['Emitido por', nome(t.emitidaPor)],
              ['Emitido em', dataHora(t.emitidaEm)],
              ['Assinatura', t.assinadaEm ? data(t.assinadaEm) : 'Sem registro'],
              !!t.validaAte && ['Validade', `Até ${data(t.validaAte)}`],
              !!t.revogadaEm && ['Revogação', data(t.revogadaEm)],
              [
                'Situação',
                <PillDef tom={s.tom} define={s.define}>
                  {s.rotulo}
                </PillDef>,
              ],
              ['Código verificador', <span className="mono">{r.verificador}</span>],
              ['Código de controle', controle],
            ]}
          />
        </Cartao>
      </>
    );
  }

  const e = r.copia!.emissao;
  const controlado = /^[A-Z]+$/.test(e.revisao);
  return (
    <>
      {r.vale ? (
        <Alerta tom="nominal" titulo="Cópia autêntica, revisão em vigor">
          {e.item}
          {controlado ? ` Rev. ${e.revisao}` : ''}: {r.situacao}.
        </Alerta>
      ) : (
        <Alerta tom="caution" titulo="Cópia autêntica, sem validade para execução">
          {e.item}
          {controlado ? ` Rev. ${e.revisao}` : ''}: {r.situacao}. Revisão em vigor somente pelo NRO Docs.
        </Alerta>
      )}
      <Cartao titulo="Registro da emissão">
        <Spec
          pares={[
            ['Documento', <span className="mono">{e.item}</span>],
            ['Título', e.titulo],
            !!e.revisao && ['Revisão', controlado ? `Rev. ${e.revisao}` : e.revisao],
            controlado && ['Situação na emissão', ESTADOS[e.estadoRevisao].rotulo],
            ['Situação atual', r.situacao],
            [
              'Finalidade',
              <PillDef tom="idle" define={FINALIDADES[e.finalidade].define}>
                {FINALIDADES[e.finalidade].rotulo}
              </PillDef>,
            ],
            !!e.numeroCopia && ['Cópia controlada', `nº ${e.numeroCopia}`],
            !!e.destino && [e.finalidade === 'controlada' ? 'Local' : 'Destinatário', e.destino],
            !!r.copia?.recolhimento && ['Recolhimento', r.copia.recolhimento],
            ['Emitida para', nome(e.pessoa)],
            ['Emitida em', dataHora(e.em)],
            ['Folha de controle', e.folhaDeControle ? 'Incluída' : 'Não incluída'],
            ['Código verificador', <span className="mono">{r.verificador}</span>],
            ['Código de controle', controle],
            !!e.sha256 && [
              'SHA-256 do arquivo',
              <span className="sha" title={e.sha256}>
                <code>{e.sha256}</code>
              </span>,
            ],
          ]}
        />
      </Cartao>
      <p className="peq quieto">
        Acervo:{' '}
        <Link className="link mono" to="/acervo/$codigo" params={{ codigo: e.item }}>
          {e.item}
        </Link>{' '}
        (acesso com login).
      </p>
    </>
  );
}
