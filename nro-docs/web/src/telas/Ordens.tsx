import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useNomes, useOrdens, useSessao } from '../api/consultas';
import type { OrdemMudanca } from '../dominio/tipos';
import { DEFINE_ESTADO_ORDEM, ESTADOS_ORDEM } from '../dominio/estados';
import { EDICAO } from '../dominio/edicao';
import { DEFINE_CO, DEFINE_ETAPAS, ETAPAS_ORDEM, etapaDaOrdem, resumoDaOrdem, vezDe } from '../dominio/ordem';
import { RITOS } from '../dominio/rito';
import { Barras, Cabecalho, Cartao, cx, ErroTela, PillDef, SectionNav, Vazio } from '../ui/base';
import { Carregando } from './comum';

/* As Change Orders: abertas (Draft, In Review, In Approval), Released e
   todas. Até o release, a revisão Released atual segue em vigor. */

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
        titulo="Change Orders"
        dica={DEFINE_CO}
        acoes={
          <Link className="btn ghost" to="/mudancas/pedidos/novo">
            Novo Change Request
          </Link>
        }
      />
      <SectionNav<Grupo>
        rotulo="Change Orders"
        atual={grupo}
        aoEscolher={setGrupo}
        itens={[
          { chave: 'abertas', rotulo: 'Abertas', n: abertas.length, sua: minhas > 0 },
          { chave: 'liberadas', rotulo: 'Released', n: todas.filter(o => o.estado === 'liberada').length },
          { chave: 'todas', rotulo: 'Todas', n: todas.length },
        ]}
      />
      <div className="acervo-grade">
        <div>
          {lista.length === 0 ? (
            <Vazio titulo={grupo === 'abertas' ? 'Nenhuma Change Order aberta.' : 'Nenhuma Change Order.'} />
          ) : (
            <div className="wrap">
              <table className="tabela trabalho fixa ordens">
                <caption className="sr">Change Orders, {lista.length}.</caption>
                <thead>
                  <tr>
                    <th scope="col">Código</th>
                    <th scope="col">Change Order</th>
                    <th scope="col">Workflow</th>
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
        <aside className="resumo" aria-label="Change Orders abertas por etapa">
          <Cartao titulo="Abertas por etapa" dica={DEFINE_ETAPAS}>
            <Barras rotulo="Change Orders abertas por etapa" itens={porEtapa} />
          </Cartao>
        </aside>
      </div>
    </>
  );
}

function LinhaOrdem({ o, sua, dona, aoAbrir }: { o: OrdemMudanca; sua: boolean; dona: string; aoAbrir: () => void }) {
  const e = ESTADOS_ORDEM[o.estado];
  const aberta = o.estado !== 'liberada' && o.estado !== 'cancelada';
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
          {o.itens.map(i => `${i.codigo}: ${i.de ? `Rev. ${i.de} → ${i.para}` : `nova, Rev. ${i.para}`}`).join('; ')}. Owner: {dona}.
        </span>
        <span className={cx('t-situacao', sua && 'sua')}>
          {sua ? 'Assinatura pendente da sessão. ' : ''}
          {resumoDaOrdem(o)}
        </span>
      </td>
      <td>{RITOS[o.rito].nome}</td>
      <td>
        <span className="pills">
          <PillDef tom={e.tom} define={DEFINE_ESTADO_ORDEM[o.estado]}>
            {e.rotulo}
          </PillDef>
          {o.lock && aberta && (
            <PillDef tom={EDICAO.lock.tom} define={EDICAO.lock.define}>
              {EDICAO.lock.rotulo}
            </PillDef>
          )}
        </span>
      </td>
    </tr>
  );
}
