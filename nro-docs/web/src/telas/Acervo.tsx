import { getRouteApi, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { SearchX } from 'lucide-react';
import { useAcervo, useEspacos, useNomes } from '../api/consultas';
import type { FiltroAcervo } from '../api/DocsApi';
import type { BuscaAcervo } from '../rotas';
import type { Item, Natureza } from '../dominio/tipos';
import { CONSENTIMENTO, ESTADOS, ESTADOS_POR_NATUREZA, EXPLICA_ESTADO, NATUREZAS, ORDEM_NATUREZAS } from '../dominio/estados';
import { rotuloProposta, rotuloRevisao } from '../dominio/codigos';
import { data, dataHora, numero, prazo, quando } from '../dominio/datas';
import { Cabecalho, Cartao, cx, ErroTela, Esqueleto, Pill, PillEstado, SectionNav, Spec, Vazio, type OpcaoNav } from '../ui/base';
import { FilterBar, type GrupoFiltro } from '../ui/FilterBar';
import { iconeMidia, TIPO_MIDIA, useAgora, useMidia } from './comum';

/* O acervo: tudo o que a NeuroDynamics guarda, por natureza. A
   natureza é o primeiro seletor; depois, busca e filtros. Clicar numa
   linha mostra o resumo ao lado; o código abre o item. */

const rota = getRouteApi('/acervo');
const ESTREITO = '(max-width: 1180px)';
const CELULAR = '(max-width: 640px)';

export function Acervo() {
  const busca = rota.useSearch();
  const navegar = rota.useNavigate();
  const agora = useAgora();
  const { nome } = useNomes();
  const { nomeEspaco } = useEspacos();
  const filtro: FiltroAcervo = { natureza: busca.natureza, busca: busca.q, espacos: busca.espaco, estados: busca.estado, donos: busca.dono, classes: busca.classe };
  const { data: res, isPending, error } = useAcervo(filtro);
  const [texto, setTexto] = useState(busca.q ?? '');
  const celular = useMidia(CELULAR);

  // a busca vai para a URL um instante depois de parar de digitar
  useEffect(() => setTexto(busca.q ?? ''), [busca.q]);
  useEffect(() => {
    const q = texto.trim() || undefined;
    if (q === busca.q) return;
    const t = setTimeout(() => void navegar({ search: s => ({ ...s, q, sel: undefined }), replace: true }), 260);
    return () => clearTimeout(t);
  }, [texto, busca.q, navegar]);

  const n = busca.natureza;
  const itens = res?.itens ?? [];
  const selecionado = itens.find(i => i.codigo === busca.sel);

  const abrir = (codigo: string) => void navegar({ to: '/acervo/$codigo', params: { codigo } });
  const escolher = (codigo: string) => {
    if (window.matchMedia(ESTREITO).matches) return abrir(codigo);
    void navegar({ search: s => ({ ...s, sel: s.sel === codigo ? undefined : codigo }), replace: true });
  };

  const naturezas: OpcaoNav<Natureza | 'tudo'>[] = [
    { chave: 'tudo', rotulo: 'Tudo', n: res?.porNatureza.tudo },
    ...ORDEM_NATUREZAS.map(k => ({ chave: k, rotulo: NATUREZAS[k].plural, n: res?.porNatureza[k] })),
  ];

  const op = res?.opcoes;
  const grupos: GrupoFiltro[] = [
    { chave: 'espaco', rotulo: 'Espaço', opcoes: (op?.espacos ?? []).map(v => ({ valor: v, rotulo: nomeEspaco(v) })), marcados: busca.espaco ?? [] },
    { chave: 'estado', rotulo: 'Estado', opcoes: (op?.estados ?? []).map(v => ({ valor: v, rotulo: ESTADOS[v].rotulo })), marcados: busca.estado ?? [] },
    {
      chave: 'dono',
      rotulo: 'Dono',
      opcoes: (op?.donos ?? []).map(v => ({ valor: v, rotulo: nome(v) })).sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR')),
      marcados: busca.dono ?? [],
    },
    { chave: 'classe', rotulo: 'Classe', opcoes: (op?.classes ?? []).map(v => ({ valor: v, rotulo: v })), marcados: busca.classe ?? [] },
  ];
  const temFiltro = !!(busca.q || busca.espaco || busca.estado || busca.dono || busca.classe);

  return (
    <>
      <Cabecalho
        eyebrow={n ? 'Acervo' : undefined}
        titulo={n ? NATUREZAS[n].plural : 'Acervo'}
        lead={n ? NATUREZAS[n].explica : 'Tudo o que a NeuroDynamics guarda, em cinco naturezas. A natureza diz o que pode mudar, quem aprova e como a cópia sai.'}
      />
      <SectionNav
        rotulo="Natureza"
        itens={naturezas}
        atual={n ?? 'tudo'}
        aoEscolher={k => void navegar({ search: s => ({ q: s.q, espaco: s.espaco, dono: s.dono, natureza: k === 'tudo' ? undefined : k }) })}
      />
      <div className="ferramentas">
        <div className="fld busca">
          <label htmlFor="acervo-busca">Buscar nesta lista</label>
          <input id="acervo-busca" type="search" autoComplete="off" placeholder="Código, título ou classe" value={texto} onChange={e => setTexto(e.target.value)} />
        </div>
      </div>
      <FilterBar
        grupos={grupos}
        aoMudar={(chave, marcados) => void navegar({ search: s => ({ ...s, [chave]: marcados.length ? marcados : undefined, sel: undefined }) as BuscaAcervo, replace: true })}
        total={
          <>
            <b>{numero(itens.length)}</b> {itens.length === 1 ? 'item' : 'itens'}
          </>
        }
      />

      <div className="acervo-grade">
        <div className="acervo-lista">
          {error ? (
            <ErroTela erro={error} />
          ) : isPending ? (
            <Esqueleto linhas={8} />
          ) : itens.length === 0 ? (
            <Vazio
              glyph={<SearchX className="ic" strokeWidth={1.4} />}
              titulo={temFiltro ? 'Nada com esses filtros' : 'Nada aqui ainda'}
              texto={temFiltro ? 'Tire um filtro ou busque por outra palavra. Parte do código também serve, como PRO-004.' : 'Quando a equipe enviar arquivos desta natureza, eles aparecem aqui.'}
              acao={
                <Link className="btn ghost" to="/acervo" search={{ natureza: n }}>
                  Limpar a busca e os filtros
                </Link>
              }
            />
          ) : n === 'midia' ? (
            <Galeria itens={itens} sel={busca.sel} aoEscolher={escolher} aoAbrir={abrir} />
          ) : celular ? (
            <ul className="lista-acervo" aria-label={`${n ? NATUREZAS[n].plural : 'Acervo'}, ${itens.length} itens`}>
              {itens.map(i => (
                <li key={i.codigo}>
                  <Link to="/acervo/$codigo" params={{ codigo: i.codigo }}>
                    <span className="la-topo">
                      <span className="cod">{i.codigo}</span>
                      <PillEstado estado={i.estado} />
                    </span>
                    <span className="la-tit">{i.titulo}</span>
                    <span className="la-meta">{[rotuloRevisao(i), nomeEspaco(i.espaco), quando(i.atualizadoEm, agora)].filter(Boolean).join(', ')}</span>
                    {rotuloProposta(i) && <span className="t-om">{rotuloProposta(i)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="wrap">
              <table className="tabela trabalho acervo fixa">
                <caption className="sr">{n ? NATUREZAS[n].plural : 'Acervo'}, {itens.length} itens. Clique numa linha para ver o resumo.</caption>
                <thead>
                  <tr>
                    <th scope="col">Código</th>
                    <th scope="col">Título</th>
                    <th scope="col">Revisão</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Atualizado</th>
                  </tr>
                </thead>
                <tbody>
                  {itens.map(i => (
                    <tr key={i.codigo} className={cx('click', busca.sel === i.codigo && 'sel')} onClick={() => escolher(i.codigo)} onDoubleClick={() => abrir(i.codigo)}>
                      <td>
                        <Link className="cod link" to="/acervo/$codigo" params={{ codigo: i.codigo }} onClick={e => e.stopPropagation()}>
                          {i.codigo}
                        </Link>
                      </td>
                      <td>
                        <span className="t-tit">{i.titulo}</span>
                        <span className="t-meta">
                          {nomeEspaco(i.espaco)}, {i.classe.toLowerCase()}
                          {i.confidencial ? ', confidencial' : ''}
                        </span>
                        {rotuloProposta(i) && <span className="t-om">{rotuloProposta(i)}</span>}
                      </td>
                      <td className="mono">{i.natureza === 'controlado' && !i.revisao ? 'Nenhuma' : rotuloRevisao(i)}</td>
                      <td>
                        <PillEstado estado={i.estado} />
                      </td>
                      <td className="quando" title={dataHora(i.atualizadoEm)}>
                        {quando(i.atualizadoEm, agora)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <aside className="resumo" aria-label="Resumo do item">
          {selecionado ? <Resumo item={selecionado} agora={agora} /> : <LeituraEstados natureza={n} />}
        </aside>
      </div>
    </>
  );
}

function Galeria({ itens, sel, aoEscolher, aoAbrir }: { itens: Item[]; sel?: string; aoEscolher: (c: string) => void; aoAbrir: (c: string) => void }) {
  return (
    <ul className="galeria" aria-label="Mídia">
      {itens.map(i => {
        const m = i.midia;
        if (!m) return null;
        const Ic = iconeMidia(m.tipo);
        const c = CONSENTIMENTO[m.consentimento];
        return (
          <li key={i.codigo}>
            <button
              type="button"
              className={cx('tile-midia', `f-${m.familia}`, sel === i.codigo && 'sel', !c.pode && 'bloqueada')}
              aria-pressed={sel === i.codigo}
              onClick={() => aoEscolher(i.codigo)}
              onDoubleClick={() => aoAbrir(i.codigo)}
            >
              <span className="quadro-midia">
                <Ic strokeWidth={1.4} aria-hidden />
                <span className="cod-q">{i.codigo}</span>
              </span>
              <span className="corpo">
                <span className="tt">{i.titulo}</span>
                <span className="linha-topo">
                  <Pill tom={c.tom}>{c.rotulo}</Pill>
                  {i.estado === 'arquivada' && <PillEstado estado={i.estado} />}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Resumo({ item, agora }: { item: Item; agora: string }) {
  const { nome } = useNomes();
  const { nomeEspaco } = useEspacos();
  const hoje = agora.slice(0, 10);
  const m = item.midia;
  const proposta = rotuloProposta(item);
  return (
    <Cartao>
      <div className="resumo-cab">
        <span className="cod">{item.codigo}</span>
        <h2>{item.titulo}</h2>
        <div className="linha-topo">
          <PillEstado estado={item.estado} />
          <span className="mono peq mudo">{rotuloRevisao(item)}</span>
        </div>
        {proposta && <span className="peq mudo">{proposta}. A revisão atual continua valendo.</span>}
      </div>
      <Spec
        pares={[
          ['Natureza', NATUREZAS[item.natureza].rotulo],
          ['Espaço', nomeEspaco(item.espaco)],
          ['Classe', item.classe],
          ['Dono', nome(item.dono)],
          !!item.vigenteDesde && ['Vigente desde', data(item.vigenteDesde)],
          !!item.revisaoPeriodica && item.estado === 'vigente' && ['Revisão periódica', prazo(item.revisaoPeriodica, hoje)],
          !!item.modelo && ['Modelo', item.modelo],
          !!item.guarda && ['Guarda', item.guarda],
          !!item.publicador && ['Publicador', item.publicador],
          item.natureza === 'externo' && ['Cópia', item.licenciado ? 'Licenciada, uso interno' : 'Livre'],
          !!m && ['Tipo', TIPO_MIDIA[m.tipo]],
          !!m && ['Pessoas', m.pessoas ? `${m.pessoas}, ${CONSENTIMENTO[m.consentimento].rotulo.toLowerCase()}` : 'Nenhuma'],
          !!item.formato && ['Formato', `${item.formato}${item.paginas ? `, ${item.paginas} ${item.paginas === 1 ? 'página' : 'páginas'}` : ''}${item.tamanho ? `, ${item.tamanho}` : ''}`],
          ['Atualizado', dataHora(item.atualizadoEm)],
        ]}
      />
      <div className="resumo-acoes">
        <Link className="btn solid" to="/acervo/$codigo" params={{ codigo: item.codigo }}>
          Abrir
        </Link>
        <Link className="btn ghost" to="/acervo/$codigo/copia" params={{ codigo: item.codigo }}>
          Baixar cópia
        </Link>
        {item.natureza === 'controlado' && (
          <Link className="btn ghost" to="/mudancas/pedidos/novo" search={{ item: item.codigo }}>
            Pedir mudança
          </Link>
        )}
      </div>
      <p className="faz">{NATUREZAS[item.natureza].explica}</p>
    </Cartao>
  );
}

function LeituraEstados({ natureza }: { natureza?: Natureza }) {
  const n = natureza ?? 'controlado';
  return (
    <Cartao titulo="Como ler os estados">
      <div className="leitura-estados">
        {ESTADOS_POR_NATUREZA[n].map(e => (
          <div key={e}>
            <span>
              <PillEstado estado={e} />
            </span>
            <span>{EXPLICA_ESTADO[e]}</span>
          </div>
        ))}
      </div>
      <p className="faz">
        {natureza ? '' : 'Estes são os estados de documento controlado; cada natureza tem os seus. '}
        Clique numa linha para ver o resumo aqui. O código abre o item.
      </p>
    </Cartao>
  );
}
