import { getRouteApi, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useNomes, useQualidade, useRecolher, useSessao } from '../api/consultas';
import type { PainelQualidade } from '../api/DocsApi';
import type { AbaQualidade } from '../rotas';
import { ESTADOS_CAPA, ESTADOS_PEDIDO, ESTADOS_RNC } from '../dominio/estados';
import { data, dataHora, diasEntre, prazo, quando } from '../dominio/datas';
import { resumoDaOrdem } from '../dominio/ordem';
import { Barras, Botao, Cabecalho, Cartao, cx, ErroTela, Metrica, Pill, SectionNav, Vazio } from '../ui/base';
import { Dialogo, useToast } from '../ui/sobreposicoes';
import { Carregando, ComCodigos, LinkCodigo, useAgora } from './comum';

/* O painel da Qualidade: o sistema de documentação em números e as
   listas que pedem ação (cópias a recolher, revisões vencendo, RNC e
   CAPA). Quem não é da Qualidade vê o mesmo, sem os botões. */

const rota = getRouteApi('/qualidade');
type Copia = PainelQualidade['copiasARecolher'][number];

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
      <Cabecalho eyebrow="Qualidade" titulo="Qualidade" lead="O sistema de documentação em números: o que está mudando, o que pede ação e o que está para vencer." />
      <SectionNav<AbaQualidade>
        rotulo="Qualidade"
        atual={aba}
        aoEscolher={k => void navegar({ search: { aba: k === 'painel' ? undefined : k }, replace: true })}
        itens={[
          { chave: 'painel', rotulo: 'Painel' },
          { chave: 'rnc', rotulo: 'Não conformidades', n: p.rncs.filter(r => r.estado !== 'fechada').length },
          { chave: 'capa', rotulo: 'Ações corretivas', n: p.capas.filter(c => c.estado !== 'eficaz').length },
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
        <Cartao titulo="Ordens abertas, por etapa">
          <Barras rotulo="Ordens abertas por etapa" itens={p.ordensPorEtapa.map(e => ({ k: e.etapa, n: e.n }))} />
          <div className="lista-linhas compacta topo-espaco">
            {p.ordens.map(o => (
              <div key={o.codigo}>
                <span className="linha-topo">
                  <LinkCodigo codigo={o.codigo} className="cod link" />
                  <span className="linha-txt">{o.titulo}</span>
                </span>
                <span className="peq quieto">{resumoDaOrdem(o)}</span>
              </div>
            ))}
          </div>
        </Cartao>
        <Cartao titulo="Pedidos em triagem">
          {p.pedidos.length ? (
            <div className="lista-linhas">
              {p.pedidos.map(x => (
                <div key={x.codigo}>
                  <div className="linha-topo">
                    <LinkCodigo codigo={x.codigo} className="cod link" />
                    <Pill tom={ESTADOS_PEDIDO[x.estado].tom}>{ESTADOS_PEDIDO[x.estado].rotulo}</Pill>
                  </div>
                  <LinkCodigo codigo={x.codigo} className="linha-tit">
                    {x.titulo}
                  </LinkCodigo>
                  <span className="linha-txt">
                    {nome(x.abertoPor)}, {quando(x.abertoEm, agora)}. Sobre a <span className="mono">{x.item}</span>.
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="peq mudo">Nenhum pedido esperando triagem.</p>
          )}
        </Cartao>
        <Cartao
          titulo="Cópias a recolher"
          acao={
            <Link className="link peq" to="/qualidade" search={{ aba: 'copias' }}>
              Ver todas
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
                    {c.local}. A recolher {c.recolherDesde ? `desde ${data(c.recolherDesde)}` : ''}.
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="peq mudo">Nenhuma cópia controlada fora da revisão vigente.</p>
          )}
        </Cartao>
        <Cartao
          titulo="Revisões periódicas"
          acao={
            <Link className="link peq" to="/qualidade" search={{ aba: 'revisoes' }}>
              Ver todas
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
                    {r.item.titulo}, dona {nome(r.item.dono)}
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
      <p className="explica">Não conformidade é o registro de algo que saiu diferente do previsto. Ela é analisada e, quando a causa pede, gera uma ação corretiva.</p>
      <div className="wrap borda">
        <table className="tabela trabalho fixa qualidade">
          <thead>
            <tr>
              <th scope="col">Código</th>
              <th scope="col">O que aconteceu</th>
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
                  <Pill tom={ESTADOS_RNC[r.estado].tom}>{ESTADOS_RNC[r.estado].rotulo}</Pill>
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
      <p className="explica">A ação corretiva ataca a causa de uma não conformidade. Ela só fecha depois de verificada a eficácia: o problema não voltou.</p>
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
                    Vem da <ComCodigos texto={c.origem} />
                  </span>
                </td>
                <td>{nome(c.responsavel)}</td>
                <td>
                  {data(c.prazo)}
                  {c.estado !== 'eficaz' && <span className="t-meta">{prazo(c.prazo, hoje)}</span>}
                </td>
                <td>
                  <Pill tom={ESTADOS_CAPA[c.estado].tom}>{ESTADOS_CAPA[c.estado].rotulo}</Pill>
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

  if (!copias.length && !confirmar)
    return (
      <Vazio
        titulo="Nenhuma cópia a recolher"
        texto="Quando uma revisão nova é liberada, as cópias controladas da anterior aparecem aqui até alguém recolher."
        acao={
          <Link className="btn ghost" to="/qualidade">
            Voltar ao painel
          </Link>
        }
      />
    );

  return (
    <>
      <p className="explica">Cópia controlada é a cópia em papel que fica num lugar, numerada. Quando sai revisão nova, a antiga precisa sair de lá: a Qualidade recolhe e registra aqui.</p>
      <div className="lista-cartoes">
        {copias.map(c => (
          <Cartao key={`${c.item}-${c.revisao}-${c.numero}`}>
            <div className="copia-linha">
              <div className="linha-topo">
                <LinkCodigo codigo={c.item} className="cod link" />
                <Pill tom="caution">A recolher</Pill>
              </div>
              <span className="linha-tit">
                Cópia nº {c.numero} da Rev. {c.revisao}, {c.local}
              </span>
              <span className="linha-txt">
                {c.titulo}. Emitida por {nome(c.emitidaPor)} em {dataHora(c.emitidaEm)}.{' '}
                {c.recolherDesde ? `A recolher desde ${data(c.recolherDesde)}, ${diasEntre(c.recolherDesde, hoje) === 0 ? 'hoje' : `há ${diasEntre(c.recolherDesde, hoje)} ${diasEntre(c.recolherDesde, hoje) === 1 ? 'dia' : 'dias'}`}.` : ''}
              </span>
              {podeRegistrar && (
                <div className="linha-acao">
                  <Botao mini onClick={() => setConfirmar(c)}>
                    Registrar o recolhimento
                  </Botao>
                </div>
              )}
            </div>
          </Cartao>
        ))}
      </div>
      {!podeRegistrar && <p className="peq quieto topo-espaco">Quem registra o recolhimento é a Qualidade.</p>}
      <Dialogo
        aberto={!!confirmar}
        aoFechar={() => setConfirmar(null)}
        titulo="Registrar o recolhimento"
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
                  toast(`Cópia nº ${confirmar.numero} da Rev. ${confirmar.revisao} recolhida.`, 'ok');
                  setConfirmar(null);
                } catch (e) {
                  toast(e instanceof Error ? e.message : 'Não deu para registrar. Tente de novo.', 'erro');
                }
              }}
            >
              Registrar
            </Botao>
          </>
        }
      >
        {confirmar && (
          <p>
            Confirme que a cópia nº {confirmar.numero} da Rev. {confirmar.revisao} da <span className="mono">{confirmar.item}</span> saiu de {confirmar.local} e foi destruída ou marcada como obsoleta.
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
      <p className="explica">Uma vez por ano, a dona de cada documento controlado confirma que ele continua certo, ou pede uma mudança. Aqui estão as que vencem nos próximos 45 dias e as vencidas.</p>
      {p.revisoesPeriodicas.length ? (
        <div className="wrap borda">
          <table className="tabela trabalho fixa qualidade">
            <thead>
              <tr>
                <th scope="col">Código</th>
                <th scope="col">Documento</th>
                <th scope="col">Dona</th>
                <th scope="col">Vence</th>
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
        <Vazio
          titulo="Nada vencendo"
          texto="Nenhuma revisão periódica nos próximos 45 dias."
          acao={
            <Link className="btn ghost" to="/qualidade">
              Voltar ao painel
            </Link>
          }
        />
      )}
    </>
  );
}
