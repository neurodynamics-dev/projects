import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useMesa, useNomes } from '../api/consultas';
import type { Mesa } from '../api/DocsApi';
import { ESTADOS_CAPA, ESTADOS_ORDEM, ESTADOS_PEDIDO, RITOS_ROTULO } from '../dominio/estados';
import { rotuloRevisao } from '../dominio/codigos';
import { data, porExtenso, prazo, quando, saudacao } from '../dominio/datas';
import { resumoDaOrdem } from '../dominio/ordem';
import { Cabecalho, Cartao, cx, ErroTela, Pill, PillEstado, Vazio } from '../ui/base';
import { Carregando, ComCodigos, contar, LinkCodigo, useAgora } from './comum';

/* A mesa: o que é da pessoa fazer, o que ela acompanha e o que mudou.
   A primeira coisa da lista "Sua vez" leva o único botão Synapse. */

export function Inicio() {
  const q = useMesa();
  const agora = useAgora();
  if (q.isPending) return <Carregando />;
  if (q.error) return <ErroTela erro={q.error} />;
  const m = q.data;
  const primeiro = m.pessoa.nome.split(' ')[0];
  const n = m.suaVez.length;

  return (
    <>
      <Cabecalho
        eyebrow={porExtenso(agora)}
        titulo={`${saudacao(agora)}, ${primeiro}`}
        lead={n ? `${contar(n, 'coisa espera', 'coisas esperam')} por você.` : 'Nada esperando por você agora.'}
        acoes={
          <Link className="btn ghost" to="/mudancas/pedidos/novo">
            Pedir mudança
          </Link>
        }
      />
      <div className="dois-col">
        <div className="coluna">
          <Cartao
            titulo={
              <>
                Sua vez<span className="n">{n}</span>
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
              <Vazio
                titulo="Nada esperando por você"
                texto="Quando alguém pedir sua aprovação, ou sair uma revisão que você precisa conhecer, aparece aqui."
                acao={
                  <Link className="btn ghost" to="/acervo">
                    Ver o acervo
                  </Link>
                }
              />
            )}
          </Cartao>
          <Cartao titulo="Acompanhando">
            {m.acompanhando.length ? <Acompanhando itens={m.acompanhando} agora={agora} /> : <p className="peq mudo">Nada em andamento com o seu nome.</p>}
          </Cartao>
          <Cartao titulo="Para quem chega ao Docs">
            <div className="ideias">
              <div className="ideia">
                <span className="num">01</span>
                <b>Tudo tem uma natureza</b>
                <p>Documento controlado, registro, não controlado, mídia ou externo. A natureza diz o que pode mudar e quem aprova.</p>
              </div>
              <div className="ideia">
                <span className="num">02</span>
                <b>Documento muda por ordem</b>
                <p>Ninguém edita a revisão que vale. Pede-se a mudança, a ordem leva a proposta até a liberação, e só então a letra nova vale.</p>
              </div>
              <div className="ideia">
                <span className="num">03</span>
                <b>Toda cópia sai carimbada</b>
                <p>O rodapé diz qual revisão é, se vale e quem baixou. O verificador confere a cópia em segundos, até fora da empresa.</p>
              </div>
            </div>
            <p className="peq quieto rodape-card">
              O guia completo está sendo escrito:{' '}
              <Link className="link mono" to="/acervo/$codigo" params={{ codigo: 'NRO-PUB-001-1' }}>
                NRO-PUB-001-1
              </Link>
              , em rascunho.
            </p>
          </Cartao>
        </div>
        <div className="coluna">
          <Cartao titulo="Mudou nos últimos 7 dias">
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
              <p className="peq mudo">Nenhuma revisão nova na última semana.</p>
            )}
          </Cartao>
          <Cartao titulo="Vistos por último">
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
              <p className="peq mudo">O que você abrir aparece aqui, para voltar rápido.</p>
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
          tipo="Tomar ciência"
          titulo={`${v.titulo} mudou para a Rev. ${v.aviso.revisao}`}
          detalhe={
            <>
              <span className="mono">{v.aviso.item}</span>, publicado {quando(v.aviso.publicadoEm, agora)}. {contar(v.aviso.mudancas.length, 'mudança', 'mudanças')} no que se faz.
            </>
          }
          acao={
            <Link className={btn} to="/avisos" search={{ id: v.aviso.id }}>
              Ler o que mudou
            </Link>
          }
        />
      );
    case 'aprovacao':
      return (
        <Vez
          tipo={v.funcao === 'revisor' ? 'Dar parecer' : 'Aprovar'}
          titulo={`${v.ordem.codigo}: ${v.ordem.titulo}`}
          detalhe={`Rito ${RITOS_ROTULO[v.ordem.rito].toLowerCase()}. ${resumoDaOrdem(v.ordem)}`}
          acao={
            <Link className={btn} to="/mudancas/ordens/$codigo" params={{ codigo: v.ordem.codigo }}>
              Abrir a ordem
            </Link>
          }
        />
      );
    case 'liberacao':
      return (
        <Vez
          tipo="Liberar"
          titulo={`${v.ordem.codigo}: ${v.ordem.titulo}`}
          detalhe="Todas as aprovações estão feitas. Liberar faz as revisões novas valerem e avisa quem usa."
          acao={
            <Link className={btn} to="/mudancas/ordens/$codigo" params={{ codigo: v.ordem.codigo }}>
              Revisar e liberar
            </Link>
          }
        />
      );
    case 'triagem':
      return (
        <Vez
          tipo="Triagem"
          titulo={`${v.pedido.codigo}: ${v.pedido.titulo}`}
          detalhe={
            <>
              Pedido de {nome(v.pedido.abertoPor)} sobre a <span className="mono">{v.pedido.item}</span>, {quando(v.pedido.abertoEm, agora)}.
            </>
          }
          acao={
            <Link className={btn} to="/mudancas/pedidos" search={{ sel: v.pedido.codigo }}>
              Ver o pedido
            </Link>
          }
        />
      );
    case 'revisao-periodica':
      return (
        <Vez
          tipo="Revisão periódica"
          titulo={`${v.item.titulo}, Rev. ${v.item.revisao}`}
          detalhe={`${capitular(prazo(v.item.revisaoPeriodica ?? hoje, hoje))}. Confirme que o documento continua certo, ou peça uma mudança.`}
          acao={
            <Link className={btn} to="/acervo/$codigo" params={{ codigo: v.item.codigo }}>
              Abrir o documento
            </Link>
          }
        />
      );
    case 'recolher': {
      const revs = [...new Set(v.copias.map(c => c.revisao))].join(', ');
      return (
        <Vez
          tipo="Recolher cópias"
          titulo={`${contar(v.copias.length, 'cópia controlada', 'cópias controladas')} da Rev. ${revs}`}
          detalhe={
            <>
              <span className="mono">{v.item.codigo}</span>, {v.item.titulo}. A recolher desde {data(v.copias[0]?.recolherDesde)}: {v.copias.map(c => c.local).join('; ')}.
            </>
          }
          acao={
            <Link className={btn} to="/qualidade" search={{ aba: 'copias' }}>
              Ver as cópias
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
                <Pill tom={e.tom}>{e.rotulo}</Pill>
                <span className="peq quieto">Rito {RITOS_ROTULO[a.ordem.rito].toLowerCase()}</span>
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
                <Pill tom={e.tom}>{e.rotulo}</Pill>
              </div>
              <LinkCodigo codigo={a.pedido.codigo} className="linha-tit">
                {a.pedido.titulo}
              </LinkCodigo>
              <span className="linha-txt">
                Seu pedido sobre a <span className="mono">{a.pedido.item}</span>. A Qualidade e a dona do documento decidem na triagem.
              </span>
            </div>
          );
        }
        const e = ESTADOS_CAPA[a.capa.estado];
        return (
          <div key={a.capa.codigo}>
            <div className="linha-topo">
              <LinkCodigo codigo={a.capa.codigo} className="cod link" />
              <Pill tom={e.tom}>{e.rotulo}</Pill>
            </div>
            <span className="linha-tit">{a.capa.titulo}</span>
            <span className="linha-txt">
              Ação corretiva da <ComCodigos texto={a.capa.origem} />. Prazo em {data(a.capa.prazo)}, {prazo(a.capa.prazo, hoje)}.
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
