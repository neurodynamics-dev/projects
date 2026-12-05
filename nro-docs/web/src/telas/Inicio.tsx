import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useMesa, useNomes } from '../api/consultas';
import type { Mesa } from '../api/DocsApi';
import { DEFINE_ESTADO_CAPA, DEFINE_ESTADO_ORDEM, DEFINE_ESTADO_PEDIDO, ESTADOS_CAPA, ESTADOS_ORDEM, ESTADOS_PEDIDO } from '../dominio/estados';
import { rotuloRevisao } from '../dominio/codigos';
import { rotuloIteracao } from '../dominio/edicao';
import { data, dataHora, porExtenso, prazo, quando } from '../dominio/datas';
import { resumoDaOrdem } from '../dominio/ordem';
import { RITOS } from '../dominio/rito';
import { Cabecalho, Cartao, cx, ErroTela, PillDef, PillEstado, Vazio } from '../ui/base';
import { Carregando, ComCodigos, contar, LinkCodigo, useAgora } from './comum';

/* Início: as pendências da pessoa da sessão, o que ela acompanha e as
   alterações recentes do acervo. A primeira pendência leva o único
   botão sólido da tela. */

const DEFINE_INICIO =
  'Início: pendências da pessoa da sessão (assinatura, ciência, check-out, submissão, triagem, release, recolhimento de cópias e revisão periódica), itens em acompanhamento e alterações dos últimos 7 dias.';

export function Inicio() {
  const q = useMesa();
  const agora = useAgora();
  if (q.isPending) return <Carregando />;
  if (q.error) return <ErroTela erro={q.error} />;
  const m = q.data;
  const n = m.suaVez.length;

  return (
    <>
      <Cabecalho
        eyebrow={porExtenso(agora)}
        titulo="Início"
        dica={DEFINE_INICIO}
        meta={
          <>
            <span>Sessão: {m.pessoa.nome}</span>
            <span>{n ? contar(n, 'pendência', 'pendências') : 'Sem pendências'}</span>
          </>
        }
        acoes={
          <Link className="btn ghost" to="/mudancas/pedidos/novo">
            Novo Change Request
          </Link>
        }
      />
      <div className="dois-col">
        <div className="coluna">
          <Cartao
            titulo={
              <>
                Pendências<span className="n">{n}</span>
              </>
            }
          >
            {n ? (
              <div className="lista-vez">
                {m.suaVez.map((v, i) => (
                  <LinhaVez key={i} v={v} primeira={i === 0} agora={agora} />
                ))}
              </div>
            ) : (
              <Vazio titulo="Nenhuma pendência." />
            )}
          </Cartao>
          <Cartao titulo="Em acompanhamento" dica="Em acompanhamento: Change Orders e Change Requests com a pessoa da sessão como Owner, solicitante ou aprovador, e CAPA sob sua responsabilidade.">
            {m.acompanhando.length ? <Acompanhando itens={m.acompanhando} agora={agora} /> : <p className="peq mudo">Nenhum item em acompanhamento.</p>}
          </Cartao>
        </div>
        <div className="coluna">
          <Cartao titulo="Alterações dos últimos 7 dias">
            {m.mudou.length ? (
              <div className="lista-linhas">
                {m.mudou.map(x => (
                  <div key={x.item.codigo}>
                    <div className="linha-topo">
                      <LinkCodigo codigo={x.item.codigo} className="cod link" />
                      <PillEstado estado={x.item.estado} />
                    </div>
                    <LinkCodigo codigo={x.item.codigo} className="linha-tit">
                      {x.item.titulo}
                    </LinkCodigo>
                    <span className="linha-txt">
                      <ComCodigos texto={x.texto} />, {quando(x.em, agora)}.
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="peq mudo">Nenhuma revisão nova nos últimos 7 dias.</p>
            )}
          </Cartao>
          <Cartao titulo="Acessos recentes">
            {m.recentes.length ? (
              <div className="lista-linhas compacta">
                {m.recentes.map(i => (
                  <div key={i.codigo}>
                    <LinkCodigo codigo={i.codigo} className="linha-tit">
                      {i.titulo}
                    </LinkCodigo>
                    <span className="linha-txt">
                      <span className="cod-dim">{i.codigo}</span>
                      {rotuloRevisao(i) ? `, ${rotuloRevisao(i)}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="peq mudo">Nenhum acesso recente.</p>
            )}
          </Cartao>
        </div>
      </div>
    </>
  );
}

function Vez({ tipo, titulo, detalhe, acao }: { tipo: string; titulo: ReactNode; detalhe: ReactNode; acao: ReactNode }) {
  return (
    <div className="vez">
      <div className="o-que">
        <span className="tipo">{tipo}</span>
        <span className="tt">{titulo}</span>
        <span className="dd">{detalhe}</span>
      </div>
      {acao}
    </div>
  );
}

function LinhaVez({ v, primeira, agora }: { v: Mesa['suaVez'][number]; primeira: boolean; agora: string }) {
  const { nome } = useNomes();
  const btn = cx('btn', primeira ? 'solid' : 'ghost', 'mini');
  const hoje = agora.slice(0, 10);
  switch (v.tipo) {
    case 'aviso':
      return (
        <Vez
          tipo="Ciência"
          titulo={`${v.titulo}: Rev. ${v.aviso.revisao}`}
          detalhe={
            <>
              <span className="mono">{v.aviso.item}</span>, aviso de revisão de {quando(v.aviso.publicadoEm, agora)}. {contar(v.aviso.mudancas.length, 'alteração', 'alterações')}.
            </>
          }
          acao={
            <Link className={btn} to="/avisos" search={{ id: v.aviso.id }}>
              Aviso de revisão
            </Link>
          }
        />
      );
    case 'aprovacao':
      return (
        <Vez
          tipo={v.funcao === 'revisor' ? 'Parecer' : 'Aprovação'}
          titulo={`${v.ordem.codigo}: ${v.ordem.titulo}`}
          detalhe={`Workflow ${RITOS[v.ordem.rito].nome}. ${resumoDaOrdem(v.ordem)}`}
          acao={
            <Link className={btn} to="/mudancas/ordens/$codigo" params={{ codigo: v.ordem.codigo }}>
              Abrir CO
            </Link>
          }
        />
      );
    case 'liberacao':
      return (
        <Vez
          tipo="Release"
          titulo={`${v.ordem.codigo}: ${v.ordem.titulo}`}
          detalhe="Aprovações concluídas. Release: revisões novas em Released e aviso de revisão aos usuários."
          acao={
            <Link className={btn} to="/mudancas/ordens/$codigo" params={{ codigo: v.ordem.codigo }}>
              Abrir CO
            </Link>
          }
        />
      );
    case 'checkout':
      return (
        <Vez
          tipo="Check-out"
          titulo={`${v.item.codigo}: ${v.item.titulo}`}
          detalhe={`Cópia de trabalho Rev. ${v.proposta.letra} (iteração ${rotuloIteracao(v.proposta)}), branch da ${v.ordem}. Check-out desde ${v.proposta.checkout ? dataHora(v.proposta.checkout.em) : ''}: check-in ou undo check-out pendente.`}
          acao={
            <Link className={btn} to="/mudancas/ordens/$codigo" params={{ codigo: v.ordem }}>
              Abrir CO
            </Link>
          }
        />
      );
    case 'submissao':
      return (
        <Vez
          tipo="Submissão"
          titulo={`${v.ordem.codigo}: ${v.ordem.titulo}`}
          detalhe="Cópias de trabalho com check-in. Submissão pendente: Owner."
          acao={
            <Link className={btn} to="/mudancas/ordens/$codigo" params={{ codigo: v.ordem.codigo }}>
              Abrir CO
            </Link>
          }
        />
      );
    case 'triagem':
      return (
        <Vez
          tipo="Triage"
          titulo={`${v.pedido.codigo}: ${v.pedido.titulo}`}
          detalhe={
            <>
              Change Request de {nome(v.pedido.abertoPor)}, item <span className="mono">{v.pedido.item}</span>, {quando(v.pedido.abertoEm, agora)}.
            </>
          }
          acao={
            <Link className={btn} to="/mudancas/pedidos" search={{ sel: v.pedido.codigo }}>
              Abrir CR
            </Link>
          }
        />
      );
    case 'revisao-periodica':
      return (
        <Vez
          tipo="Revisão periódica"
          titulo={`${v.item.titulo}, Rev. ${v.item.revisao}`}
          detalhe={`${capitular(prazo(v.item.revisaoPeriodica ?? hoje, hoje))}. Confirmação do conteúdo ou Change Request.`}
          acao={
            <Link className={btn} to="/acervo/$codigo" params={{ codigo: v.item.codigo }}>
              Abrir item
            </Link>
          }
        />
      );
    case 'recolher': {
      const revs = [...new Set(v.copias.map(c => c.revisao))].join(', ');
      return (
        <Vez
          tipo="Recolhimento"
          titulo={`${contar(v.copias.length, 'cópia controlada', 'cópias controladas')}, Rev. ${revs}`}
          detalhe={
            <>
              <span className="mono">{v.item.codigo}</span>, {v.item.titulo}. Recolhimento pendente desde {data(v.copias[0]?.recolherDesde)}: {v.copias.map(c => c.local).join('; ')}.
            </>
          }
          acao={
            <Link className={btn} to="/qualidade" search={{ aba: 'copias' }}>
              Cópias a recolher
            </Link>
          }
        />
      );
    }
  }
}

function Acompanhando({ itens, agora }: { itens: Mesa['acompanhando']; agora: string }) {
  const hoje = agora.slice(0, 10);
  return (
    <div className="lista-linhas">
      {itens.map(a => {
        if (a.tipo === 'ordem') {
          const e = ESTADOS_ORDEM[a.ordem.estado];
          return (
            <div key={a.ordem.codigo}>
              <div className="linha-topo">
                <LinkCodigo codigo={a.ordem.codigo} className="cod link" />
                <PillDef tom={e.tom} define={DEFINE_ESTADO_ORDEM[a.ordem.estado]}>
                  {e.rotulo}
                </PillDef>
                <span className="peq quieto">Workflow {RITOS[a.ordem.rito].nome}</span>
              </div>
              <LinkCodigo codigo={a.ordem.codigo} className="linha-tit">
                {a.ordem.titulo}
              </LinkCodigo>
              <span className="linha-txt">{a.resumo}</span>
            </div>
          );
        }
        if (a.tipo === 'pedido') {
          const e = ESTADOS_PEDIDO[a.pedido.estado];
          return (
            <div key={a.pedido.codigo}>
              <div className="linha-topo">
                <LinkCodigo codigo={a.pedido.codigo} className="cod link" />
                <PillDef tom={e.tom} define={DEFINE_ESTADO_PEDIDO[a.pedido.estado]}>
                  {e.rotulo}
                </PillDef>
              </div>
              <LinkCodigo codigo={a.pedido.codigo} className="linha-tit">
                {a.pedido.titulo}
              </LinkCodigo>
              <span className="linha-txt">
                Item: <span className="mono">{a.pedido.item}</span>.{a.pedido.estado === 'em-triagem' ? ' Decisão na triagem: Qualidade e Owner do item.' : ''}
              </span>
            </div>
          );
        }
        const e = ESTADOS_CAPA[a.capa.estado];
        return (
          <div key={a.capa.codigo}>
            <div className="linha-topo">
              <LinkCodigo codigo={a.capa.codigo} className="cod link" />
              <PillDef tom={e.tom} define={DEFINE_ESTADO_CAPA[a.capa.estado]}>
                {e.rotulo}
              </PillDef>
            </div>
            <span className="linha-tit">{a.capa.titulo}</span>
            <span className="linha-txt">
              Origem: <ComCodigos texto={a.capa.origem} />. Prazo: {data(a.capa.prazo)}, {prazo(a.capa.prazo, hoje)}.
            </span>
          </div>
        );
      })}
    </div>
  );
}

function capitular(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
