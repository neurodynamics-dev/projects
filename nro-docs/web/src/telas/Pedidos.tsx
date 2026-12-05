import { getRouteApi, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useItensPorCodigo, useNomes, usePedidos } from '../api/consultas';
import type { PedidoMudanca } from '../dominio/tipos';
import { ESTADOS_PEDIDO, RITOS_ROTULO } from '../dominio/estados';
import { PERGUNTAS_IMPACTO, RESPOSTAS, RITOS, sugerirRito } from '../dominio/rito';
import { dataHora, numero, quando } from '../dominio/datas';
import { Cabecalho, Cartao, cx, ErroTela, Pill, SectionNav, Spec, Vazio } from '../ui/base';
import { Carregando, ComCodigos, LinkCodigo, useAgora } from './comum';

/* Pedidos de mudança: a porta de entrada. Qualquer pessoa pede; a
   triagem decide se vira ordem, se junta a uma ordem aberta ou se é
   recusada, sempre com o motivo. */

const rota = getRouteApi('/mudancas/pedidos');
type Grupo = 'triagem' | 'decididos' | 'todos';
const ESTREITO = '(max-width: 1180px)';

export function Pedidos() {
  const { sel } = rota.useSearch();
  const navegar = rota.useNavigate();
  const q = usePedidos();
  const agora = useAgora();
  const { nome } = useNomes();
  const [grupo, setGrupo] = useState<Grupo>('todos');

  if (q.isPending) return <Carregando />;
  if (q.error) return <ErroTela erro={q.error} />;

  const todos = q.data;
  const triagem = todos.filter(p => p.estado === 'em-triagem');
  const lista = grupo === 'triagem' ? triagem : grupo === 'decididos' ? todos.filter(p => p.estado !== 'em-triagem') : todos;
  const escolhido = todos.find(p => p.codigo === sel);

  const escolher = (codigo: string) => {
    void navegar({ search: { sel: sel === codigo ? undefined : codigo }, replace: true });
    if (window.matchMedia(ESTREITO).matches) setTimeout(() => document.getElementById('pedido-detalhe')?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  return (
    <>
      <Cabecalho
        eyebrow="Mudanças"
        titulo="Pedidos de mudança"
        lead="Qualquer pessoa pode pedir. Na triagem, a Qualidade e a dona do documento confirmam o rito e decidem: aceito, o pedido vira ordem de mudança."
        acoes={
          <Link className="btn solid" to="/mudancas/pedidos/novo">
            Pedir mudança
          </Link>
        }
      />
      <SectionNav<Grupo>
        rotulo="Pedidos"
        atual={grupo}
        aoEscolher={setGrupo}
        itens={[
          { chave: 'todos', rotulo: 'Todos', n: todos.length },
          { chave: 'triagem', rotulo: 'Em triagem', n: triagem.length, sua: triagem.length > 0 },
          { chave: 'decididos', rotulo: 'Decididos', n: todos.length - triagem.length },
        ]}
      />
      <div className="acervo-grade">
        <div>
          {lista.length === 0 ? (
            <Vazio
              titulo="Nenhum pedido aqui"
              texto="Quando alguém pedir uma mudança, o pedido aparece nesta lista até a triagem decidir."
              acao={
                <Link className="btn ghost" to="/mudancas/pedidos/novo">
                  Fazer o primeiro pedido
                </Link>
              }
            />
          ) : (
            <div className="wrap">
              <table className="tabela trabalho fixa pedidos">
                <caption className="sr">Pedidos de mudança, {lista.length}. Clique num pedido para ver os detalhes.</caption>
                <thead>
                  <tr>
                    <th scope="col">Código</th>
                    <th scope="col">Pedido</th>
                    <th scope="col">Rito sugerido</th>
                    <th scope="col">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map(p => (
                    <tr key={p.codigo} className={cx('click', sel === p.codigo && 'sel')} onClick={() => escolher(p.codigo)}>
                      <td>
                        <button type="button" className="cod link botao-link" onClick={e => (e.stopPropagation(), escolher(p.codigo))} aria-pressed={sel === p.codigo}>
                          {p.codigo}
                        </button>
                      </td>
                      <td>
                        <span className="t-tit">{p.titulo}</span>
                        <span className="t-meta">
                          {nome(p.abertoPor)}, {quando(p.abertoEm, agora)}. Sobre a {p.item}
                          {p.itensJunto.length ? ` e mais ${numero(p.itensJunto.length)}` : ''}.
                        </span>
                      </td>
                      <td>{RITOS_ROTULO[p.rito]}</td>
                      <td>
                        <PillPedido p={p} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <aside className="resumo" id="pedido-detalhe" aria-label="Detalhe do pedido">
          {escolhido ? <Detalhe p={escolhido} /> : <ComoFunciona />}
        </aside>
      </div>
    </>
  );
}

function PillPedido({ p }: { p: PedidoMudanca }) {
  const e = ESTADOS_PEDIDO[p.estado];
  return <Pill tom={e.tom}>{e.rotulo}</Pill>;
}

function Detalhe({ p }: { p: PedidoMudanca }) {
  const { nome } = useNomes();
  const itemDe = useItensPorCodigo();
  const sugestao = sugerirRito(p.respostas);
  return (
    <Cartao>
      <div className="resumo-cab">
        <span className="cod">{p.codigo}</span>
        <h2>{p.titulo}</h2>
        <div className="linha-topo">
          <PillPedido p={p} />
          {p.ordem && (
            <span className="peq mudo">
              virou a <LinkCodigo codigo={p.ordem} />
            </span>
          )}
        </div>
      </div>
      <Spec
        pares={[
          [
            'Documento',
            <>
              <LinkCodigo codigo={p.item} />
              <span className="peq mudo"> {itemDe(p.item)?.titulo}</span>
            </>,
          ],
          p.itensJunto.length > 0 && [
            'Muda junto',
            <span className="lista-codigos">
              {p.itensJunto.map(c => (
                <LinkCodigo key={c} codigo={c} />
              ))}
            </span>,
          ],
          ['Origem', <ComCodigos texto={p.origem} />],
          !!p.evidencia && ['Evidência', <ComCodigos texto={p.evidencia} />],
          ['Pedido por', `${nome(p.abertoPor)}, ${dataHora(p.abertoEm)}`],
        ]}
      />
      <h3 className="sub-tit">O problema</h3>
      <p className="peq">{p.problema}</p>
      <h3 className="sub-tit">Impacto, nas respostas de quem pediu</h3>
      <dl className="respostas">
        {PERGUNTAS_IMPACTO.map((pergunta, i) => (
          <div key={pergunta}>
            <dt>{pergunta}</dt>
            <dd>{RESPOSTAS.find(r => r.valor === p.respostas[i])?.rotulo ?? 'Sem resposta'}</dd>
          </div>
        ))}
      </dl>
      <p className="faz">
        <b>Rito {RITOS[p.rito].nome.toLowerCase()}.</b> {sugestao.rito === p.rito ? sugestao.motivo : 'A triagem mudou o rito sugerido.'} {RITOS[p.rito].quem}
      </p>
      {p.estado === 'em-triagem' && <p className="faz">Na triagem, a Qualidade confirma o rito e decide com a dona do documento. Quem pediu recebe a decisão com o motivo.</p>}
      {p.ordem && (
        <div className="resumo-acoes">
          <LinkCodigo codigo={p.ordem} className="btn ghost">
            Abrir a {p.ordem}
          </LinkCodigo>
        </div>
      )}
    </Cartao>
  );
}

function ComoFunciona() {
  return (
    <Cartao titulo="Do pedido à revisão nova">
      <ol className="depois">
        <li data-n="01">Alguém vê um problema e pede a mudança, contando o porquê.</li>
        <li data-n="02">Na triagem, a Qualidade e a dona do documento confirmam o rito e decidem.</li>
        <li data-n="03">Aceito, o pedido vira ordem de mudança, ou se junta a uma ordem aberta sobre o mesmo documento.</li>
        <li data-n="04">A ordem leva a proposta pelas aprovações. Liberada, a letra nova vale e quem usa recebe aviso.</li>
      </ol>
      <p className="faz">Clique num pedido para ver o problema, as respostas de impacto e o que a triagem decidiu.</p>
    </Cartao>
  );
}
