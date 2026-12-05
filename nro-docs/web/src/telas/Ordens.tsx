import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useNomes, useOrdens, useSessao } from '../api/consultas';
import type { OrdemMudanca } from '../dominio/tipos';
import { ESTADOS_ORDEM, RITOS_ROTULO } from '../dominio/estados';
import { ETAPAS_ORDEM, etapaDaOrdem, resumoDaOrdem, vezDe } from '../dominio/ordem';
import { Barras, Cabecalho, Cartao, cx, ErroTela, Pill, SectionNav, Vazio } from '../ui/base';
import { Carregando } from './comum';

/* As ordens de mudança. Uma ordem leva a proposta de revisão nova
   pelas etapas preparar, revisar, aprovar e liberar. Enquanto não é
   liberada, a revisão atual continua valendo. */

type Grupo = 'abertas' | 'liberadas' | 'todas';

export function Ordens() {
  const q = useOrdens();
  const navegar = useNavigate();
  const { nome } = useNomes();
  const { data: sessao } = useSessao();
  const [grupo, setGrupo] = useState<Grupo>('abertas');

  if (q.isPending) return <Carregando />;
  if (q.error) return <ErroTela erro={q.error} />;

  const todas = q.data;
  const abertas = todas.filter(o => o.estado !== 'liberada' && o.estado !== 'cancelada');
  const lista = grupo === 'abertas' ? abertas : grupo === 'liberadas' ? todas.filter(o => o.estado === 'liberada') : todas;
  const minhas = abertas.filter(o => vezDe(o, sessao?.pessoa.id)).length;
  const porEtapa = ETAPAS_ORDEM.map((k, i) => ({ k, n: abertas.filter(o => etapaDaOrdem(o) === i).length }));

  return (
    <>
      <Cabecalho
        eyebrow="Mudanças"
        titulo="Ordens de mudança"
        lead="A ordem leva a proposta de revisão nova pelas aprovações até a liberação. Enquanto ela não é liberada, a revisão atual continua valendo."
        acoes={
          <Link className="btn ghost" to="/mudancas/pedidos/novo">
            Pedir mudança
          </Link>
        }
      />
      <SectionNav<Grupo>
        rotulo="Ordens"
        atual={grupo}
        aoEscolher={setGrupo}
        itens={[
          { chave: 'abertas', rotulo: 'Abertas', n: abertas.length, sua: minhas > 0 },
          { chave: 'liberadas', rotulo: 'Liberadas', n: todas.filter(o => o.estado === 'liberada').length },
          { chave: 'todas', rotulo: 'Todas', n: todas.length },
        ]}
      />
      <div className="acervo-grade">
        <div>
          {lista.length === 0 ? (
            <Vazio
              titulo={grupo === 'abertas' ? 'Nenhuma ordem aberta' : 'Nenhuma ordem aqui'}
              texto="Ordens nascem de pedidos aceitos na triagem."
              acao={
                <Link className="btn ghost" to="/mudancas/pedidos">
                  Ver os pedidos
                </Link>
              }
            />
          ) : (
            <div className="wrap">
              <table className="tabela trabalho fixa ordens">
                <caption className="sr">Ordens de mudança, {lista.length}.</caption>
                <thead>
                  <tr>
                    <th scope="col">Código</th>
                    <th scope="col">Ordem</th>
                    <th scope="col">Rito</th>
                    <th scope="col">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map(o => (
                    <LinhaOrdem key={o.codigo} o={o} sua={!!vezDe(o, sessao?.pessoa.id)} dona={nome(o.dona)} aoAbrir={() => void navegar({ to: '/mudancas/ordens/$codigo', params: { codigo: o.codigo } })} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <aside className="resumo" aria-label="Ordens por etapa">
          <Cartao titulo="Abertas, por etapa">
            <Barras rotulo="Ordens abertas por etapa" itens={porEtapa} />
            <p className="faz">
              Preparar: quem escreve monta a proposta. Revisar: o revisor dá parecer. Aprovar: assinam a dona, a Qualidade e, no rito crítico, o comitê. Liberar: a Qualidade faz a revisão nova valer.
            </p>
          </Cartao>
        </aside>
      </div>
    </>
  );
}

function LinhaOrdem({ o, sua, dona, aoAbrir }: { o: OrdemMudanca; sua: boolean; dona: string; aoAbrir: () => void }) {
  const e = ESTADOS_ORDEM[o.estado];
  return (
    <tr className={cx('click', sua && 'sua')} onClick={aoAbrir}>
      <td>
        <Link className="cod link" to="/mudancas/ordens/$codigo" params={{ codigo: o.codigo }} onClick={ev => ev.stopPropagation()}>
          {o.codigo}
        </Link>
      </td>
      <td>
        <span className="t-tit">{o.titulo}</span>
        <span className="t-meta">
          {o.itens.map(i => `${i.codigo} ${i.de || 'nova'} para ${i.para}`).join('; ')}. Dona: {dona}.
        </span>
        <span className={cx('t-situacao', sua && 'sua')}>
          {sua ? 'Sua vez de assinar. ' : ''}
          {resumoDaOrdem(o)}
        </span>
      </td>
      <td>{RITOS_ROTULO[o.rito]}</td>
      <td>
        <Pill tom={e.tom}>{e.rotulo}</Pill>
      </td>
    </tr>
  );
}
