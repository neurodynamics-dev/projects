import { getRouteApi, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useNomes, useQualidade, useRecolher, useSessao } from '../api/consultas';
import type { PainelQualidade } from '../api/DocsApi';
import type { AbaQualidade } from '../rotas';
import { DEFINE_ESTADO_CAPA, DEFINE_ESTADO_PEDIDO, DEFINE_ESTADO_RNC, ESTADOS_CAPA, ESTADOS_PEDIDO, ESTADOS_RNC } from '../dominio/estados';
import { data, dataHora, diasEntre, prazo, quando } from '../dominio/datas';
import { resumoDaOrdem } from '../dominio/ordem';
import { Barras, Botao, Cabecalho, Cartao, cx, ErroTela, Metrica, Pill, PillDef, SectionNav, Vazio } from '../ui/base';
import { Dialogo, useToast } from '../ui/sobreposicoes';
import { Carregando, ComCodigos, LinkCodigo, useAgora } from './comum';

/* O painel da Qualidade: indicadores do sistema de documentação e as
   listas com ação pendente (cópias a recolher, revisões periódicas,
   NCR e CAPA). Fora da Qualidade, a mesma leitura, sem as ações. */

const rota = getRouteApi('/qualidade');
type Copia = PainelQualidade['copiasARecolher'][number];

const DEFINE_COPIA = 'Cópia controlada: cópia física numerada, num local definido. Recolhimento obrigatório no release da revisão seguinte.';
const DEFINE_PERIODICA = 'Revisão periódica: confirmação do conteúdo pelo Owner a cada 24 meses, ou Change Request. Lista: vencidas e a vencer em 45 dias.';

const SECOES: Record<AbaQualidade, { titulo: string; define: string }> = {
  painel: {
    titulo: 'Qualidade',
    define: 'Painel da Qualidade: indicadores do sistema de documentação, Change Orders abertas, Change Requests em triagem, cópias a recolher e revisões periódicas.',
  },
  rnc: {
    titulo: 'Nonconformances',
    define: 'Nonconformance (NCR): registro de resultado, produto ou processo fora do especificado. Análise de causa; CAPA quando a causa exige.',
  },
  capa: {
    titulo: 'Corrective actions',
    define: 'Corrective and Preventive Action (CAPA): ação sobre a causa de uma NCR. Encerramento após a verificação de eficácia.',
  },
  copias: { titulo: 'Cópias a recolher', define: DEFINE_COPIA },
  revisoes: { titulo: 'Revisões periódicas', define: DEFINE_PERIODICA },
};

export function Qualidade() {
  const { aba = 'painel' } = rota.useSearch();
  const navegar = rota.useNavigate();
  const q = useQualidade();
  const agora = useAgora();
  const { data: sessao } = useSessao();

  if (q.isPending) return <Carregando />;
  if (q.error) return <ErroTela erro={q.error} />;
  const p = q.data;
  const ehQualidade = !!sessao?.pessoa.funcoes.includes('qualidade');
  const hoje = agora.slice(0, 10);
  const vencidas = p.revisoesPeriodicas.filter(r => diasEntre(hoje, r.vence) < 0).length;

  return (
    <>
      <Cabecalho eyebrow="Qualidade" titulo={SECOES[aba].titulo} dica={SECOES[aba].define} />
      <SectionNav<AbaQualidade>
        rotulo="Qualidade"
        atual={aba}
        aoEscolher={k => void navegar({ search: { aba: k === 'painel' ? undefined : k }, replace: true })}
        itens={[
          { chave: 'painel', rotulo: 'Painel' },
          { chave: 'rnc', rotulo: 'Nonconformances', n: p.rncs.filter(r => r.estado !== 'fechada').length },
          { chave: 'capa', rotulo: 'Corrective actions', n: p.capas.filter(c => c.estado !== 'eficaz').length },
          { chave: 'copias', rotulo: 'Cópias a recolher', n: p.copiasARecolher.length, sua: ehQualidade && p.copiasARecolher.length > 0 },
          { chave: 'revisoes', rotulo: 'Revisões periódicas', n: p.revisoesPeriodicas.length, sua: ehQualidade && vencidas > 0 },
        ]}
      />
      {aba === 'painel' && <Painel p={p} agora={agora} />}
      {aba === 'rnc' && <Rncs p={p} />}
      {aba === 'capa' && <Capas p={p} hoje={hoje} />}
      {aba === 'copias' && <Copias copias={p.copiasARecolher} podeRegistrar={ehQualidade} hoje={hoje} />}
      {aba === 'revisoes' && <Periodicas p={p} hoje={hoje} />}
    </>
  );
}

function Painel({ p, agora }: { p: PainelQualidade; agora: string }) {
  const { nome } = useNomes();
  const hoje = agora.slice(0, 10);
  return (
    <>
      <div className="metricas cinco">
        {p.metricas.map(m => (
          <Metrica key={m.rotulo} {...m} />
        ))}
      </div>
      <div className="qual-grade">
        <Cartao titulo="Change Orders abertas por etapa">
          <Barras rotulo="Change Orders abertas por etapa" itens={p.ordensPorEtapa.map(e => ({ k: e.etapa, n: e.n }))} />
          <div className="lista-linhas compacta topo-espaco">
            {p.ordens.map(o => (
              <div key={o.codigo}>
                <span className="cod">{o.codigo}</span>
                <LinkCodigo codigo={o.codigo} className="linha-txt link-quieto">
                  {o.titulo}
                </LinkCodigo>
                <span className="peq quieto">{resumoDaOrdem(o)}</span>
              </div>
            ))}
          </div>
        </Cartao>
        <Cartao titulo="Change Requests em Triage">
          {p.pedidos.length ? (
            <div className="lista-linhas">
              {p.pedidos.map(x => (
                <div key={x.codigo}>
                  <div className="linha-topo">
                    <LinkCodigo codigo={x.codigo} className="cod link" />
                    <PillDef tom={ESTADOS_PEDIDO[x.estado].tom} define={DEFINE_ESTADO_PEDIDO[x.estado]}>
                      {ESTADOS_PEDIDO[x.estado].rotulo}
                    </PillDef>
                  </div>
                  <LinkCodigo codigo={x.codigo} className="linha-tit">
                    {x.titulo}
                  </LinkCodigo>
                  <span className="linha-txt">
                    {nome(x.abertoPor)}, {quando(x.abertoEm, agora)}. Item: <span className="mono">{x.item}</span>.
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="peq mudo">Nenhum Change Request em Triage.</p>
          )}
        </Cartao>
        <Cartao
          titulo="Cópias a recolher"
          dica={DEFINE_COPIA}
          acao={
            <Link className="link peq" to="/qualidade" search={{ aba: 'copias' }}>
              Lista completa
            </Link>
          }
        >
          {p.copiasARecolher.length ? (
            <div className="lista-linhas compacta">
              {p.copiasARecolher.map(c => (
                <div key={`${c.item}-${c.revisao}-${c.numero}`}>
                  <span className="linha-topo">
                    <LinkCodigo codigo={c.item} className="cod link" />
                    <span className="linha-txt">
                      Rev. {c.revisao}, nº {c.numero}
                    </span>
                  </span>
                  <span className="peq quieto">
                    {c.local}. Recolhimento pendente{c.recolherDesde ? ` desde ${data(c.recolherDesde)}` : ''}.
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="peq mudo">Nenhuma cópia controlada de revisão Superseded.</p>
          )}
        </Cartao>
        <Cartao
          titulo="Revisões periódicas"
          dica={DEFINE_PERIODICA}
          acao={
            <Link className="link peq" to="/qualidade" search={{ aba: 'revisoes' }}>
              Lista completa
            </Link>
          }
        >
          {p.revisoesPeriodicas.length ? (
            <div className="lista-linhas compacta">
              {p.revisoesPeriodicas.map(r => (
                <div key={r.item.codigo}>
                  <span className="linha-topo">
                    <LinkCodigo codigo={r.item.codigo} className="cod link" />
                    <span className={cx('linha-txt', diasEntre(hoje, r.vence) < 0 && 'ruim-tx')}>{prazo(r.vence, hoje)}</span>
                  </span>
                  <span className="peq quieto">
                    {r.item.titulo}. Owner: {nome(r.item.dono)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="peq mudo">Nenhuma revisão periódica nos próximos 45 dias.</p>
          )}
        </Cartao>
      </div>
    </>
  );
}

function Rncs({ p }: { p: PainelQualidade }) {
  const { nome } = useNomes();
  return (
    <>
      <div className="wrap borda">
        <table className="tabela trabalho fixa qualidade">
          <thead>
            <tr>
              <th scope="col">Código</th>
              <th scope="col">Descrição</th>
              <th scope="col">Responsável</th>
              <th scope="col">Aberta em</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            {p.rncs.map(r => (
              <tr key={r.codigo}>
                <td className="cod">{r.codigo}</td>
                <td>
                  <span className="t-tit">{r.titulo}</span>
                </td>
                <td>{nome(r.responsavel)}</td>
                <td>{data(r.abertaEm)}</td>
                <td>
                  <PillDef tom={ESTADOS_RNC[r.estado].tom} define={DEFINE_ESTADO_RNC[r.estado]}>
                    {ESTADOS_RNC[r.estado].rotulo}
                  </PillDef>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Capas({ p, hoje }: { p: PainelQualidade; hoje: string }) {
  const { nome } = useNomes();
  return (
    <>
      <div className="wrap borda">
        <table className="tabela trabalho fixa qualidade">
          <thead>
            <tr>
              <th scope="col">Código</th>
              <th scope="col">Ação</th>
              <th scope="col">Responsável</th>
              <th scope="col">Prazo</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            {p.capas.map(c => (
              <tr key={c.codigo}>
                <td className="cod">{c.codigo}</td>
                <td>
                  <span className="t-tit">{c.titulo}</span>
                  <span className="t-meta">
                    Origem: <ComCodigos texto={c.origem} />
                  </span>
                </td>
                <td>{nome(c.responsavel)}</td>
                <td>
                  {data(c.prazo)}
                  {c.estado !== 'eficaz' && <span className="t-meta">{prazo(c.prazo, hoje)}</span>}
                </td>
                <td>
                  <PillDef tom={ESTADOS_CAPA[c.estado].tom} define={DEFINE_ESTADO_CAPA[c.estado]}>
                    {ESTADOS_CAPA[c.estado].rotulo}
                  </PillDef>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Copias({ copias, podeRegistrar, hoje }: { copias: Copia[]; podeRegistrar: boolean; hoje: string }) {
  const { nome } = useNomes();
  const recolher = useRecolher();
  const toast = useToast();
  const [confirmar, setConfirmar] = useState<Copia | null>(null);

  if (!copias.length && !confirmar) return <Vazio titulo="Nenhuma cópia a recolher." />;

  return (
    <>
      <div className="lista-cartoes">
        {copias.map(c => (
          <Cartao key={`${c.item}-${c.revisao}-${c.numero}`}>
            <div className="copia-linha">
              <div className="linha-topo">
                <LinkCodigo codigo={c.item} className="cod link" />
                <Pill tom="caution">Recolhimento pendente</Pill>
              </div>
              <span className="linha-tit">
                Cópia nº {c.numero} da Rev. {c.revisao}, {c.local}
              </span>
              <span className="linha-txt">
                {c.titulo}. Emitida por {nome(c.emitidaPor)} em {dataHora(c.emitidaEm)}.{' '}
                {c.recolherDesde ? `Recolhimento pendente desde ${data(c.recolherDesde)} (${diasEntre(c.recolherDesde, hoje)} ${diasEntre(c.recolherDesde, hoje) === 1 ? 'dia' : 'dias'}).` : ''}
              </span>
              {podeRegistrar && (
                <div className="linha-acao">
                  <Botao mini onClick={() => setConfirmar(c)}>
                    Registrar recolhimento
                  </Botao>
                </div>
              )}
            </div>
          </Cartao>
        ))}
      </div>
      {!podeRegistrar && <p className="peq quieto topo-espaco">Registro do recolhimento: Qualidade.</p>}
      <Dialogo
        aberto={!!confirmar}
        aoFechar={() => setConfirmar(null)}
        titulo={confirmar ? `Recolhimento: cópia nº ${confirmar.numero}, Rev. ${confirmar.revisao}` : 'Recolhimento'}
        acoes={
          <>
            <Botao onClick={() => setConfirmar(null)}>
              Cancelar
            </Botao>
            <Botao
              variante="solid"
              disabled={recolher.isPending}
              onClick={async () => {
                if (!confirmar) return;
                try {
                  await recolher.mutateAsync({ item: confirmar.item, revisao: confirmar.revisao, numero: confirmar.numero });
                  toast(`Recolhimento registrado: cópia nº ${confirmar.numero}, Rev. ${confirmar.revisao}.`, 'ok');
                  setConfirmar(null);
                } catch (e) {
                  toast(e instanceof Error ? e.message : 'Falha no registro do recolhimento.', 'erro');
                }
              }}
            >
              Registrar
            </Botao>
          </>
        }
      >
        {confirmar && (
          <p className="dlg-txt">
            Declaração: cópia nº {confirmar.numero} da Rev. {confirmar.revisao} da <span className="mono">{confirmar.item}</span> retirada de {confirmar.local}, destruída ou marcada como OBSOLETE.
          </p>
        )}
      </Dialogo>
    </>
  );
}

function Periodicas({ p, hoje }: { p: PainelQualidade; hoje: string }) {
  const { nome } = useNomes();
  return (
    <>
      {p.revisoesPeriodicas.length ? (
        <div className="wrap borda">
          <table className="tabela trabalho fixa qualidade">
            <thead>
              <tr>
                <th scope="col">Código</th>
                <th scope="col">Documento</th>
                <th scope="col">Owner</th>
                <th scope="col">Vencimento</th>
                <th scope="col">Situação</th>
              </tr>
            </thead>
            <tbody>
              {p.revisoesPeriodicas.map(r => {
                const d = diasEntre(hoje, r.vence);
                return (
                  <tr key={r.item.codigo}>
                    <td>
                      <LinkCodigo codigo={r.item.codigo} className="cod link" />
                    </td>
                    <td>
                      <span className="t-tit">{r.item.titulo}</span>
                      <span className="t-meta">Rev. {r.item.revisao}</span>
                    </td>
                    <td>{nome(r.item.dono)}</td>
                    <td>{data(r.vence)}</td>
                    <td>
                      <Pill tom={d < 0 ? 'critical' : d <= 14 ? 'caution' : 'idle'}>{prazo(r.vence, hoje).replace(/^./, c => c.toUpperCase())}</Pill>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Vazio titulo="Nenhuma revisão periódica nos próximos 45 dias." />
      )}
    </>
  );
}
