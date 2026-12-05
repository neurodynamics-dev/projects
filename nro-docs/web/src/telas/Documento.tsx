import { getRouteApi, Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Copy } from 'lucide-react';
import { useEspacos, useItem, useNomes, useSessao } from '../api/consultas';
import type { AbaItem } from '../rotas';
import type { Item, ItemDetalhe, Natureza } from '../dominio/tipos';
import { CONSENTIMENTO, ESTADOS, NATUREZAS } from '../dominio/estados';
import { compararLetras, rotuloProposta, rotuloRevisao } from '../dominio/codigos';
import { data, dataHora, diasEntre, prazo, quando } from '../dominio/datas';
import { Alerta, Avatar, Cabecalho, Cartao, Codigo, cx, ErroTela, Pill, PillEstado, SectionNav, Spec, Vazio, type OpcaoNav } from '../ui/base';
import { useToast } from '../ui/sobreposicoes';
import { Carregando, ComCodigos, iconeMidia, LinkCodigo, TIPO_MIDIA, useAgora } from './comum';

/* A página de um item do acervo. O cabeçalho responde às três
   perguntas de quem chega: o que é, se vale e o que fazer com ele. */

const rota = getRouteApi('/acervo/$codigo');

export function Documento() {
  const { codigo } = rota.useParams();
  const { aba } = rota.useSearch();
  const navegar = rota.useNavigate();
  const q = useItem(codigo);
  const agora = useAgora();
  const { nome } = useNomes();
  const { nomeEspaco } = useEspacos();
  const { data: sessao } = useSessao();
  const toast = useToast();

  if (q.isPending) return <Carregando />;
  if (q.error)
    return (
      <>
        <Cabecalho voltar={<VoltarAcervo />} titulo="Item não encontrado" />
        <ErroTela
          erro={q.error}
          acao={
            <Link className="btn ghost" to="/acervo">
              Ir para o acervo
            </Link>
          }
        />
      </>
    );

  const det = q.data;
  const { item } = det;
  const hoje = agora.slice(0, 10);
  const controlado = item.natureza === 'controlado';
  const eu = sessao?.pessoa.id;

  const abas: OpcaoNav<AbaItem>[] = [
    { chave: 'documento', rotulo: item.natureza === 'midia' ? TIPO_MIDIA[item.midia?.tipo ?? 'foto'] : item.natureza === 'registro' ? 'Registro' : 'Documento' },
    ...(controlado ? [{ chave: 'revisoes' as const, rotulo: 'Revisões', n: det.revisoes.length }] : []),
    { chave: 'ligacoes', rotulo: 'Ligações', n: det.ligacoes.length },
    ...(det.ciencia
      ? [
          {
            chave: 'ciencia' as const,
            rotulo: 'Ciência',
            n: det.ciencia.lista.filter(c => !c.em).length,
            sua: det.ciencia.lista.some(c => c.pessoa === eu && !c.em),
          },
        ]
      : []),
    { chave: 'atividade', rotulo: 'Atividade' },
  ];
  const atual: AbaItem = abas.some(a => a.chave === aba) && aba ? aba : 'documento';
  const proposta = rotuloProposta(item);
  const bloqueadaPorTermo = !!item.midia && !CONSENTIMENTO[item.midia.consentimento].pode;

  const copiarLink = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/acervo/${item.codigo}`);
      toast('Link copiado. Ele sempre leva à revisão que vale.', 'ok');
    } catch {
      toast('Não deu para copiar. Copie o endereço da barra do navegador.', 'erro');
    }
  };

  return (
    <>
      <Cabecalho
        voltar={<VoltarAcervo natureza={item.natureza} />}
        eyebrow={NATUREZAS[item.natureza].rotulo}
        titulo={item.titulo}
        meta={
          <>
            <Codigo>{item.codigo}</Codigo>
            <PillEstado estado={item.estado} />
            {rotuloRevisao(item) && <span className="mono">{rotuloRevisao(item)}</span>}
            {item.vigenteDesde && item.estado === 'vigente' && <span>vigente desde {data(item.vigenteDesde)}</span>}
            {proposta && item.emOrdem && <LinkCodigo codigo={item.emOrdem} className="link">{proposta}</LinkCodigo>}
            {item.confidencial && <span>Confidencial</span>}
          </>
        }
        acoes={
          <>
            {bloqueadaPorTermo ? (
              <button type="button" className="btn solid" disabled title="Sem termo de consentimento">
                Baixar cópia
              </button>
            ) : (
              <Link className="btn solid" to="/acervo/$codigo/copia" params={{ codigo: item.codigo }}>
                Baixar cópia
              </Link>
            )}
            {controlado && item.estado !== 'obsoleto' && (
              <Link className="btn ghost" to="/mudancas/pedidos/novo" search={{ item: item.codigo }}>
                Pedir mudança
              </Link>
            )}
            <button type="button" className="btn ghost" onClick={copiarLink}>
              <Copy strokeWidth={1.7} width={15} height={15} aria-hidden />
              Copiar link
            </button>
          </>
        }
      />

      <div className="avisos-topo">{alertas(item, det, hoje, eu)}</div>

      <SectionNav rotulo="Partes do item" itens={abas} atual={atual} aoEscolher={k => void navegar({ search: { aba: k === 'documento' ? undefined : k }, replace: true })} />

      <div className="objeto">
        <div className="objeto-corpo">
          {atual === 'documento' && <ParteDocumento det={det} />}
          {atual === 'revisoes' && <ParteRevisoes det={det} />}
          {atual === 'ligacoes' && <ParteLigacoes det={det} aoVoltar={() => void navegar({ search: {}, replace: true })} />}
          {atual === 'ciencia' && det.ciencia && <ParteCiencia ciencia={det.ciencia} agora={agora} eu={eu} />}
          {atual === 'atividade' && (
            <Cartao>
              <ol className="trilha-atividade">
                {det.eventos.map((e, i) => (
                  <li key={i}>
                    <span className="qd">{dataHora(e.em)}</span>
                    <span>
                      <b>{nome(e.pessoa)}</b> <ComCodigos texto={e.texto} />
                    </span>
                  </li>
                ))}
              </ol>
            </Cartao>
          )}
        </div>
        <aside className="objeto-lateral" aria-label="Propriedades">
          <Cartao titulo="Propriedades">
            <Spec pares={propriedades(item, nome, nomeEspaco, hoje)} />
          </Cartao>
          {det.copias.length > 0 && (
            <Cartao titulo="Cópias controladas">
              <div className="copias-lista">
                {det.copias.map(c => (
                  <div key={`${c.revisao}-${c.numero}`}>
                    <span>
                      nº {c.numero}, Rev. {c.revisao}, {c.local}
                    </span>
                    <span className={cx(c.recolherDesde && !c.recolhidaEm && 'aviso-tx')}>{c.recolhidaEm ? `recolhida em ${data(c.recolhidaEm)}` : c.recolherDesde ? 'a recolher' : 'em uso'}</span>
                  </div>
                ))}
              </div>
            </Cartao>
          )}
          {controlado && (
            <Cartao titulo="Como este documento muda">
              <p className="peq mudo">
                Ninguém edita a revisão que vale. Quem vê um problema pede a mudança; a ordem leva a proposta pelas aprovações, e a letra nova só vale depois da liberação.
              </p>
            </Cartao>
          )}
        </aside>
      </div>
    </>
  );
}

function VoltarAcervo({ natureza }: { natureza?: Natureza }) {
  return (
    <Link className="cab-voltar" to="/acervo" search={natureza ? { natureza } : {}}>
      <span className="s" aria-hidden="true">
        ←
      </span>
      {natureza ? NATUREZAS[natureza].plural : 'Acervo'}
    </Link>
  );
}

function alertas(item: Item, det: ItemDetalhe, hoje: string, eu?: string): ReactNode[] {
  const lista: ReactNode[] = [];
  if (item.emOrdem && item.revisaoProposta) {
    lista.push(
      <Alerta key="ordem" tom="signal" titulo={`Mudança em andamento na ${item.emOrdem}`} acao={<LinkCodigo codigo={item.emOrdem} className="link">Ver a ordem de mudança</LinkCodigo>}>
        A {item.emOrdem} propõe a Rev. {item.revisaoProposta}. Até ser liberada, {item.revisao ? `a Rev. ${item.revisao} continua valendo: é ela que se usa.` : 'o documento continua sem revisão que valha.'}
      </Alerta>,
    );
  }
  if (item.estado === 'rascunho') {
    lista.push(
      <Alerta key="rascunho" tom="idle" titulo="Rascunho: ainda não vale">
        Para valer, precisa de uma ordem de mudança que libere a Rev. A. Até lá, ninguém deve usar este documento.
      </Alerta>,
    );
  }
  if (item.estado === 'obsoleto' || item.estado === 'anulado' || item.estado === 'retirada') {
    lista.push(
      <Alerta key="fora" tom="critical" titulo={`${ESTADOS[item.estado].rotulo}: não use para trabalhar`}>
        <ComCodigos texto={item.nota ?? 'Fica no acervo só para consulta e rastreabilidade.'} />
      </Alerta>,
    );
  } else if (item.estado === 'substituida') {
    lista.push(
      <Alerta key="edicao" tom="caution" titulo="Há uma edição mais nova em uso">
        <ComCodigos texto={item.nota ?? 'Confira a edição que vale antes de usar esta.'} />
      </Alerta>,
    );
  } else if (item.nota) {
    lista.push(
      <Alerta key="nota" tom="caution" titulo="Para conferir">
        <ComCodigos texto={item.nota} />
      </Alerta>,
    );
  }
  if (item.licenciado) {
    lista.push(
      <Alerta key="licenca" tom="idle" titulo="Cópia licenciada para uso interno">
        Pode ser lida e baixada por quem é da NeuroDynamics, mas não pode ser enviada para fora. Para quem é de fora, indique onde comprar.
      </Alerta>,
    );
  }
  const m = item.midia;
  if (m && m.consentimento === 'sem-termo') {
    lista.push(
      <Alerta key="termo" tom="critical" titulo="Sem termo de consentimento">
        {m.pessoas === 1 ? 'Aparece uma pessoa' : `Aparecem ${m.pessoas} pessoas`} e o termo não está no Docs. Não use nem baixe até o termo ser anexado.
      </Alerta>,
    );
  } else if (m && m.consentimento === 'vence' && m.termoVence) {
    lista.push(
      <Alerta key="termo" tom="caution" titulo={`O termo de consentimento ${prazo(m.termoVence, hoje)}`}>
        Depois disso, a mídia só pode ser usada com um termo novo. Quem cuida é o dono do arquivo.
      </Alerta>,
    );
  }
  if (item.revisaoPeriodica && item.estado === 'vigente') {
    const d = diasEntre(hoje, item.revisaoPeriodica);
    if (d <= 30) {
      lista.push(
        <Alerta
          key="periodica"
          tom={d < 0 ? 'critical' : 'caution'}
          titulo={`Revisão periódica ${prazo(item.revisaoPeriodica, hoje)}`}
          acao={
            item.dono === eu ? (
              <Link className="link" to="/mudancas/pedidos/novo" search={{ item: item.codigo }}>
                Pedir uma mudança
              </Link>
            ) : undefined
          }
        >
          Uma vez por ano, a dona confirma que o documento continua certo, ou pede uma mudança. {d < 0 ? 'Enquanto não confirma, o documento continua valendo, mas aparece como pendência da Qualidade.' : ''}
        </Alerta>,
      );
    }
  }
  const minhaCiencia = det.ciencia?.lista.find(c => c.pessoa === eu && !c.em);
  if (minhaCiencia && det.ciencia) {
    lista.push(
      <Alerta
        key="ciencia"
        tom="caution"
        titulo={`Falta a sua ciência da Rev. ${det.ciencia.revisao}`}
        acao={
          <Link className="link" to="/avisos">
            Ler o que mudou e tomar ciência
          </Link>
        }
      >
        A revisão mudou o que se faz. Leia o resumo das mudanças e registre que leu.
      </Alerta>,
    );
  }
  return lista;
}

function propriedades(item: Item, nome: (id?: string) => string, nomeEspaco: (id: string) => string, hoje: string): Array<[ReactNode, ReactNode] | false> {
  const m = item.midia;
  return [
    ['Código', <span className="mono">{item.codigo}</span>],
    ['Natureza', NATUREZAS[item.natureza].rotulo],
    ['Espaço', nomeEspaco(item.espaco)],
    ['Classe', item.classe],
    ['Dono', nome(item.dono)],
    item.natureza === 'controlado' && ['Revisão', item.revisao ? `Rev. ${item.revisao}` : 'Nenhuma liberada'],
    item.natureza === 'nao-controlado' && ['Versão', item.revisao ?? 'v1'],
    item.natureza === 'externo' && ['Edição', item.revisao ?? ''],
    !!item.vigenteDesde && item.estado === 'vigente' && ['Vigente desde', data(item.vigenteDesde)],
    !!item.revisaoPeriodica && item.estado === 'vigente' && ['Revisão periódica', `${data(item.revisaoPeriodica)}, ${prazo(item.revisaoPeriodica, hoje)}`],
    !!item.modelo && ['Modelo', item.modelo],
    !!item.guarda && ['Guarda', item.guarda],
    !!item.publicador && ['Publicador', item.publicador],
    item.natureza === 'externo' && ['Cópia', item.licenciado ? 'Licenciada, uso interno' : 'Livre'],
    !!m && ['Autor', nome(m.autor)],
    !!m && ['Local', m.local],
    !!m && ['Capturada em', data(m.capturadaEm)],
    !!m && ['Pessoas', m.pessoas ? String(m.pessoas) : 'Nenhuma'],
    !!m && m.pessoas > 0 && ['Termo', <Pill tom={CONSENTIMENTO[m.consentimento].tom}>{CONSENTIMENTO[m.consentimento].rotulo}</Pill>],
    !!m?.termoVence && ['Termo vale até', data(m.termoVence)],
    !!item.formato && ['Formato', `${item.formato}${item.paginas ? `, ${item.paginas} ${item.paginas === 1 ? 'página' : 'páginas'}` : ''}`],
    !!item.tamanho && ['Tamanho', item.tamanho],
    !!item.sha256 && [
      'SHA-256',
      <span className="sha" title={item.sha256}>
        <code>{item.sha256}</code>
      </span>,
    ],
    ['Atualizado', dataHora(item.atualizadoEm)],
  ];
}

function ParteDocumento({ det }: { det: ItemDetalhe }) {
  const { item, conteudo } = det;
  const m = item.midia;
  if (m) {
    const Ic = iconeMidia(m.tipo);
    return (
      <div className="coluna">
        <div className={cx('quadro-midia', 'grande', `f-${m.familia}`, !CONSENTIMENTO[m.consentimento].pode && 'bloqueada')} role="img" aria-label={`${TIPO_MIDIA[m.tipo]} de demonstração: ${item.titulo}`}>
          <Ic strokeWidth={1.2} aria-hidden />
          <span className="cod-q">{item.codigo}</span>
        </div>
        <Cartao titulo="Onde é usada">
          {m.usos.length ? (
            <ul className="lista-simples">
              {m.usos.map(u => (
                <li key={u}>
                  <ComCodigos texto={u} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="peq mudo">Ainda não foi usada em nenhum documento, registro ou publicação.</p>
          )}
          {item.resumo && <p className="peq mudo">{item.resumo}</p>}
        </Cartao>
      </div>
    );
  }

  const letra = item.revisao;
  const proposta = item.revisaoProposta;
  return (
    <article className="papel" aria-label="Prévia do conteúdo">
      <div className="p-topo">
        <span>NeuroDynamics</span>
        <span className="mono">
          {item.codigo}
          {item.natureza === 'controlado' && letra ? ` Rev. ${letra}` : ''}
        </span>
      </div>
      <h2>{item.titulo}</h2>
      <div className="p-sub">
        {NATUREZAS[item.natureza].rotulo}, {item.classe.toLowerCase()}.{' '}
        {item.natureza === 'controlado' && letra && item.vigenteDesde ? `Rev. ${letra}, vigente desde ${data(item.vigenteDesde)}.` : ''}
      </div>
      {conteudo ? (
        conteudo.secoes.map(s => (
          <section key={s.titulo}>
            <h3>{s.titulo}</h3>
            <ul>
              {s.linhas
                .filter(l => !l.desde || (letra && compararLetras(letra, l.desde) >= 0))
                .map(l => {
                  const jaVale = l.novo && letra && compararLetras(letra, l.novo.letra) >= 0;
                  const muda = l.novo && proposta && l.novo.letra === proposta && !jaVale;
                  return (
                    <li key={l.id ?? l.texto} className={cx(!l.id && 'sem-id')}>
                      {l.id && <span className="rid">{l.id}</span>}
                      <div>
                        <p>{jaVale ? l.novo!.texto : l.texto}</p>
                        {muda && (
                          <div className="muda">
                            <b>
                              Na Rev. {proposta} proposta ({item.emOrdem}):
                            </b>{' '}
                            {l.novo!.texto}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
            </ul>
          </section>
        ))
      ) : (
        <>
          <h3>Resumo</h3>
          <p>{item.resumo ?? 'Sem resumo.'}</p>
        </>
      )}
      <div className="p-pe">
        {conteudo
          ? 'Trecho do documento. A cópia baixada traz o arquivo inteiro, com o carimbo de rodapé e o verificador.'
          : 'A prévia do arquivo inteiro chega com o visualizador do servidor. Para ler agora, baixe uma cópia: ela sai carimbada.'}
      </div>
    </article>
  );
}

function ParteRevisoes({ det }: { det: ItemDetalhe }) {
  const { item } = det;
  return (
    <Cartao>
      <div className="revisoes">
        {det.revisoes.map(r => (
          <div key={r.letra} className={cx('revisao', r.proposta && 'proposta')}>
            <span className="letra" aria-label={`Revisão ${r.letra}`}>
              {r.letra}
            </span>
            <div>
              <div className="meta">
                {r.proposta ? <Pill tom="signal">Proposta</Pill> : <PillEstado estado={r.estado} />}
                {r.ordem && <LinkCodigo codigo={r.ordem} />}
                {r.data ? <span>{r.estado === 'vigente' ? 'vigente desde' : 'liberada em'} {data(r.data)}</span> : <span>ainda sem data: a letra só vale na liberação</span>}
              </div>
              <p>{r.resumo}</p>
            </div>
            <div className="acoes">
              <Link className="btn ghost mini" to="/acervo/$codigo/copia" params={{ codigo: item.codigo }} search={{ rev: r.letra }}>
                Baixar
              </Link>
            </div>
          </div>
        ))}
      </div>
      {det.revisoes.length === 0 && <p className="peq mudo">Nenhuma revisão liberada ainda. A primeira será a Rev. A.</p>}
    </Cartao>
  );
}

function ParteLigacoes({ det, aoVoltar }: { det: ItemDetalhe; aoVoltar: () => void }) {
  if (!det.ligacoes.length)
    return (
      <Vazio
        titulo="Nenhuma ligação ainda"
        texto="Ligações mostram de onde o item vem e o que depende dele: requisitos, riscos, registros de teste, fotos de evidência."
        acao={
          <button type="button" className="btn ghost" onClick={aoVoltar}>
            Voltar ao documento
          </button>
        }
      />
    );
  const grupos = new Map<string, ItemDetalhe['ligacoes']>();
  for (const l of det.ligacoes) grupos.set(l.tipo, [...(grupos.get(l.tipo) ?? []), l]);
  return (
    <div className="ligacoes">
      {[...grupos].map(([tipo, ls]) => (
        <Cartao key={tipo} titulo={tipo}>
          {ls.map(l => (
            <div className="ligacao" key={l.codigo}>
              <LinkCodigo codigo={l.codigo} className="linha-tit">
                {l.titulo}
              </LinkCodigo>
              <PillEstado estado={l.estado} />
              <span className="tipo">
                <span className="cod-dim">{l.codigo}</span>, {NATUREZAS[l.natureza].curto.toLowerCase()}
              </span>
            </div>
          ))}
        </Cartao>
      ))}
    </div>
  );
}

function ParteCiencia({ ciencia, agora, eu }: { ciencia: NonNullable<ItemDetalhe['ciencia']>; agora: string; eu?: string }) {
  const { nome } = useNomes();
  const feitos = ciencia.lista.filter(c => c.em).length;
  const total = ciencia.lista.length;
  const ordenada = [...ciencia.lista].sort((a, b) => Number(!!a.em) - Number(!!b.em) || nome(a.pessoa).localeCompare(nome(b.pessoa), 'pt-BR'));
  return (
    <Cartao>
      <div className="ciencia-topo">
        <span className="grande">
          {feitos} de {total}
        </span>
        <span className="mudo">
          tomaram ciência da Rev. {ciencia.revisao}
          {ciencia.exige === 'treinamento' ? ' e fizeram o treinamento' : ''}
        </span>
      </div>
      <div className="progresso" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={feitos} aria-label="Ciência">
        <div className="fill" style={{ width: `${total ? (100 * feitos) / total : 0}%` }} />
      </div>
      <div className="pessoas-lista">
        {ordenada.map(c => (
          <div className="pessoa-linha" key={c.pessoa}>
            <Avatar nome={nome(c.pessoa)} tamanho={26} />
            <span className="nm">
              {nome(c.pessoa)}
              {c.pessoa === eu ? ' (você)' : ''}
            </span>
            {c.em ? <span className="qd">{quando(c.em, agora)}</span> : <Pill tom="caution">Pendente</Pill>}
          </div>
        ))}
      </div>
    </Cartao>
  );
}
