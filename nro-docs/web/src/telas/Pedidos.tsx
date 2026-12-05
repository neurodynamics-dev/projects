import { getRouteApi, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useItensPorCodigo, useNomes, usePedidos } from '../api/consultas';
import type { PedidoMudanca } from '../dominio/tipos';
import { DEFINE_ESTADO_PEDIDO, ESTADOS_PEDIDO } from '../dominio/estados';
import { CRITERIOS_IMPACTO, DEFINE_CR, RESPOSTAS, RITOS, sugerirRito } from '../dominio/rito';
import { dataHora, numero, quando } from '../dominio/datas';
import { Cabecalho, Cartao, cx, ErroTela, PillDef, SectionNav, Spec, Vazio } from '../ui/base';
import { Dica } from '../ui/dica';
import { FluxoPedido } from '../ui/grafos';
import { Carregando, ComCodigos, LinkCodigo, useAgora } from './comum';

/* Change Requests: a entrada das mudanças. Qualquer pessoa abre um CR;
   a triagem (Qualidade e Owner do item) aceita, junta a uma CO aberta
   ou recusa, sempre com o motivo registrado. */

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
        titulo="Change Requests"
        dica={DEFINE_CR}
        acoes={
          <Link className="btn solid" to="/mudancas/pedidos/novo">
            Novo Change Request
          </Link>
        }
      />
      <SectionNav<Grupo>
        rotulo="Change Requests"
        atual={grupo}
        aoEscolher={setGrupo}
        itens={[
          { chave: 'todos', rotulo: 'Todos', n: todos.length },
          { chave: 'triagem', rotulo: 'Triage', n: triagem.length, sua: triagem.length > 0 },
          { chave: 'decididos', rotulo: 'Decididos', n: todos.length - triagem.length },
        ]}
      />
      <div className="acervo-grade">
        <div>
          {lista.length === 0 ? (
            <Vazio titulo="Nenhum Change Request." />
          ) : (
            <div className="wrap">
              <table className="tabela trabalho fixa pedidos">
                <caption className="sr">Change Requests, {lista.length}. Seleção de linha: detalhe do CR.</caption>
                <thead>
                  <tr>
                    <th scope="col">Código</th>
                    <th scope="col">Change Request</th>
                    <th scope="col">Workflow</th>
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
                          {nome(p.abertoPor)}, {quando(p.abertoEm, agora)}. {p.item}
                          {p.itensJunto.length ? ` e mais ${numero(p.itensJunto.length)}` : ''}
                        </span>
                      </td>
                      <td>{RITOS[p.rito].nome}</td>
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
        <aside className="resumo" id="pedido-detalhe" aria-label="Detalhe do Change Request">
          {escolhido ? <Detalhe p={escolhido} /> : <Estados />}
        </aside>
      </div>
    </>
  );
}

function PillPedido({ p }: { p: PedidoMudanca }) {
  const e = ESTADOS_PEDIDO[p.estado];
  return (
    <PillDef tom={e.tom} define={DEFINE_ESTADO_PEDIDO[p.estado]}>
      {e.rotulo}
    </PillDef>
  );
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
              Change Order: <LinkCodigo codigo={p.ordem} />
            </span>
          )}
        </div>
      </div>
      <FluxoPedido estado={p.estado} />
      <Spec
        pares={[
          [
            'Item',
            <>
              <LinkCodigo codigo={p.item} />
              <span className="peq mudo"> {itemDe(p.item)?.titulo}</span>
            </>,
          ],
          p.itensJunto.length > 0 && [
            'Itens relacionados',
            <span className="lista-codigos">
              {p.itensJunto.map(c => (
                <LinkCodigo key={c} codigo={c} />
              ))}
            </span>,
          ],
          ['Origem', <ComCodigos texto={p.origem} />],
          !!p.evidencia && ['Evidência', <ComCodigos texto={p.evidencia} />],
          ['Solicitante', `${nome(p.abertoPor)}, ${dataHora(p.abertoEm)}`],
          [
            'Workflow',
            <>
              {RITOS[p.rito].nome} <Dica texto={RITOS[p.rito].define} rotulo={`Definição: workflow ${RITOS[p.rito].nome}`} />
            </>,
          ],
          ['Critério', sugestao.rito === p.rito ? sugestao.motivo : 'Workflow alterado na triagem.'],
        ]}
      />
      <h3 className="sub-tit">Problema</h3>
      <p className="peq">{p.problema}</p>
      <h3 className="sub-tit">
        Análise de impacto <Dica texto="Análise de impacto: respostas do solicitante, por critério. Confirmação na triagem." rotulo="Definição: análise de impacto" />
      </h3>
      <dl className="respostas">
        {CRITERIOS_IMPACTO.map((c, i) => (
          <div key={c.rotulo}>
            <dt>
              {c.rotulo} <Dica texto={c.define} rotulo={`Definição: ${c.rotulo}`} />
            </dt>
            <dd>{RESPOSTAS.find(r => r.valor === p.respostas[i])?.rotulo ?? 'Sem resposta'}</dd>
          </div>
        ))}
      </dl>
      {p.ordem && (
        <div className="resumo-acoes">
          <LinkCodigo codigo={p.ordem} className="btn ghost">
            Abrir {p.ordem}
          </LinkCodigo>
        </div>
      )}
    </Cartao>
  );
}

function Estados() {
  return (
    <Cartao titulo="Workflow do Change Request" dica="Seleção de uma linha: detalhe do CR neste painel, com o estado no workflow.">
      <FluxoPedido />
      <div className="leitura-estados">
        {(Object.keys(ESTADOS_PEDIDO) as PedidoMudanca['estado'][]).map(e => (
          <div key={e}>
            <span>
              <PillDef tom={ESTADOS_PEDIDO[e].tom}>{ESTADOS_PEDIDO[e].rotulo}</PillDef>
            </span>
            <span>{DEFINE_ESTADO_PEDIDO[e].replace(/^[^:]+:\s*/, '').replace(/^./, c => c.toUpperCase())}</span>
          </div>
        ))}
      </div>
    </Cartao>
  );
}
