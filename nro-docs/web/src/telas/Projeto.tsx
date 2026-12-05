import { getRouteApi, Link } from '@tanstack/react-router';
import { FolderOpen } from 'lucide-react';
import { useAcervo, useEspacos, useItensPorCodigo, useNomes, useProjeto } from '../api/consultas';
import { ErroDocs } from '../api/DocsApi';
import { rotuloRevisao } from '../dominio/codigos';
import { data } from '../dominio/datas';
import { Avatar, Cabecalho, Cartao, cx, ErroTela, PillEstado, Vazio } from '../ui/base';
import { Carregando, LinkCodigo } from './comum';

/* O arquivo de projeto: as fases do desenvolvimento com as entregas
   de cada uma, as linhas de base (a foto do projeto num momento) e a
   equipe. As entregas são itens do acervo, com o estado de hoje. */

const rota = getRouteApi('/projetos/$id');
const ESTADO_FASE = { feita: 'Feita', atual: 'Em andamento', futura: 'Próxima' } as const;

export function Projeto() {
  const { id } = rota.useParams();
  const q = useProjeto(id);
  const { nomeEspaco } = useEspacos();
  const { nome } = useNomes();
  const itemDe = useItensPorCodigo();
  const docs = useAcervo({ espacos: [id] });

  if (q.isPending) return <Carregando />;
  if (q.error) {
    if (q.error instanceof ErroDocs && q.error.tipo === 'nao-encontrado')
      return (
        <>
          <Cabecalho eyebrow="Projeto" titulo={nomeEspaco(id)} />
          <Vazio
            glyph={<FolderOpen className="ic" strokeWidth={1.4} />}
            titulo="Ainda sem arquivo de projeto"
            texto={`As fases e as linhas de base de ${nomeEspaco(id)} ainda não foram montadas no Docs. Os documentos do projeto já estão no acervo.`}
            acao={
              <Link className="btn ghost" to="/acervo" search={{ espaco: [id] }}>
                Ver os documentos de {nomeEspaco(id)}
              </Link>
            }
          />
        </>
      );
    return <ErroTela erro={q.error} />;
  }

  const p = q.data;
  const itens = docs.data?.itens ?? [];
  return (
    <>
      <Cabecalho
        eyebrow="Projeto"
        titulo={p.nome}
        lead={p.descricao}
        acoes={
          <Link className="btn ghost" to="/acervo" search={{ espaco: [p.espaco] }}>
            Documentos do projeto
          </Link>
        }
      />

      <section className="bloco" aria-label="Fases">
        <h2 className="secao-tit">Fases e entregas</h2>
        <p className="explica">Cada fase termina com entregas no acervo. Uma entrega só conta quando está vigente ou aprovada.</p>
        <ol className="fases">
          {p.fases.map(f => (
            <li key={f.id} className={cx('fase', f.estado)}>
              <span className="eyebrow">{ESTADO_FASE[f.estado]}</span>
              <span className="fn">{f.nome}</span>
              <div className="fe">
                {f.entregas.map(e => {
                  const it = e.codigo ? itemDe(e.codigo) : undefined;
                  return e.codigo ? (
                    <span key={e.titulo} className="entrega">
                      <LinkCodigo codigo={e.codigo} className="link">
                        {e.titulo}
                      </LinkCodigo>
                      {it && <PillEstado estado={it.estado} />}
                    </span>
                  ) : (
                    <span key={e.titulo} className="falta">
                      {e.titulo}
                    </span>
                  );
                })}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="dois-col topo-espaco">
        <div className="coluna">
          <Cartao titulo="Documentos do projeto" acao={<span className="peq quieto">{itens.length} itens</span>}>
            <div className="lista-linhas compacta">
              {itens.slice(0, 8).map(i => (
                <div key={i.codigo} className="doc-linha">
                  <span className="linha-topo">
                    <LinkCodigo codigo={i.codigo} className="cod link" />
                    <PillEstado estado={i.estado} />
                  </span>
                  <span className="linha-txt">
                    {i.titulo}
                    {rotuloRevisao(i) ? `, ${rotuloRevisao(i)}` : ''}
                  </span>
                </div>
              ))}
            </div>
            {itens.length > 8 && (
              <p className="rodape-card">
                <Link className="link peq" to="/acervo" search={{ espaco: [p.espaco] }}>
                  Ver os {itens.length} itens no acervo
                </Link>
              </p>
            )}
          </Cartao>
        </div>
        <div className="coluna">
          <Cartao titulo="Linhas de base">
            <p className="peq mudo">A foto do projeto num momento: quais revisões valiam. Serve para comparar e para investigar.</p>
            <div className="lista-linhas topo-espaco">
              {p.linhasDeBase.map(l => (
                <div key={l.nome}>
                  <span className="linha-topo">
                    <b className="linha-tit">{l.nome}</b>
                    <span className="peq quieto">
                      {data(l.data)}, {l.itens} itens
                    </span>
                  </span>
                  <span className="linha-txt">{l.nota}</span>
                </div>
              ))}
            </div>
          </Cartao>
          <Cartao titulo="Equipe">
            <div className="equipe">
              {p.equipe.map(e => (
                <div className="pessoa-linha" key={e.pessoa}>
                  <Avatar nome={nome(e.pessoa)} tamanho={28} />
                  <span className="nm">
                    <b>{nome(e.pessoa)}</b>
                    <small>{e.papel}</small>
                  </span>
                </div>
              ))}
            </div>
          </Cartao>
        </div>
      </div>
    </>
  );
}
