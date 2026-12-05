import { getRouteApi, Link } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { Copy } from 'lucide-react';
import { useEspacos, useItem, useNomes, useSessao, useVisualizar } from '../api/consultas';
import type { AbaItem } from '../rotas';
import type { Item, ItemDetalhe, Natureza, OrdemResumo, Revisao } from '../dominio/tipos';
import { CLASSES, CONSENTIMENTO, ESTADOS, ESTADOS_ORDEM, NATUREZAS } from '../dominio/estados';
import { compararLetras, rotuloRevisao } from '../dominio/codigos';
import { data, dataHora, diasEntre, prazo, quando } from '../dominio/datas';
import { propostaNaOrdem, rotuloIteracao } from '../dominio/edicao';
import { Alerta, Avatar, Cabecalho, Cartao, Codigo, cx, ErroTela, Pill, PillDef, PillEstado, SectionNav, Segmented, Spec, Vazio, type OpcaoNav } from '../ui/base';
import { CicloDeVida, GrafoRevisoes, LegendaGrafo } from '../ui/grafos';
import { useToast } from '../ui/sobreposicoes';
import { VisorPdf } from '../ui/VisorPdf';
import { AcoesEdicao, DEFINE_EDICAO, PillEdicao, TextoLock } from './edicao';
import { Carregando, ComCodigos, iconeMidia, LinkCodigo, TIPO_MIDIA, useAgora } from './comum';

/* A página de um item do acervo: o arquivo (no modelo do gerador, pelo
   próprio PDF), os branches de Change Order com o check-out e o lock, o
   grafo de revisões, o ciclo de vida, as ligações, a ciência e o
   histórico. */

const rota = getRouteApi('/acervo/$codigo');

const DEFINE_PROPOSED = 'Proposed: revisão proposta numa Change Order aberta, na cópia de trabalho do branch. Sem letra gasta até o release.';
const DEFINE_GRAFO =
  'Branch: linha de trabalho de uma Change Order sobre o item, a partir da revisão Released. Iteração: cada check-in da cópia de trabalho (D.1, D.2...). Release: fusão do branch na linha principal; a letra nova passa a Released e a anterior a Superseded.';
const DEFINE_CICLO = 'Ciclo de vida: estados do item e transições permitidas. Estado atual em destaque.';

const aberta = (o: Pick<OrdemResumo, 'estado'>) => o.estado !== 'liberada' && o.estado !== 'cancelada';

/** Os branches abertos do item: a CO e a cópia de trabalho dela. */
function ramosAbertos(det: ItemDetalhe): Array<{ ordem: OrdemResumo; proposta: Revisao }> {
  return det.ordens.filter(aberta).flatMap(o => {
    const p = propostaNaOrdem(det.revisoes, o.codigo);
    return p ? [{ ordem: o, proposta: p }] : [];
  });
}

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
        <Cabecalho voltar={<VoltarAcervo />} titulo={codigo} />
        <ErroTela
          erro={q.error}
          acao={
            <Link className="btn ghost" to="/acervo">
              Acervo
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
  const ramos = ramosAbertos(det);

  const abas: OpcaoNav<AbaItem>[] = [
    { chave: 'documento', rotulo: item.natureza === 'midia' ? TIPO_MIDIA[item.midia?.tipo ?? 'foto'] : item.natureza === 'registro' ? 'Registro' : 'Documento' },
    ...(controlado ? [{ chave: 'revisoes' as const, rotulo: 'Revisões e branches', n: det.revisoes.length }] : []),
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
    { chave: 'atividade', rotulo: 'Histórico' },
  ];
  const atual: AbaItem = abas.some(a => a.chave === aba) && aba ? aba : 'documento';
  const bloqueadaPorTermo = !!item.midia && !CONSENTIMENTO[item.midia.consentimento].pode;

  const copiarLink = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/acervo/${item.codigo}`);
      toast('Link copiado: aponta sempre para a revisão Released.', 'ok');
    } catch {
      toast('Falha ao copiar o link.', 'erro');
    }
  };

  return (
    <>
      <Cabecalho
        voltar={<VoltarAcervo natureza={item.natureza} />}
        eyebrow={NATUREZAS[item.natureza].rotulo}
        titulo={item.titulo}
        dica={NATUREZAS[item.natureza].define}
        meta={
          <>
            <Codigo>{item.codigo}</Codigo>
            <PillEstado estado={item.estado} definir />
            {rotuloRevisao(item) && <span className="mono">{rotuloRevisao(item)}</span>}
            {item.vigenteDesde && item.estado === 'vigente' && <span>Released em {data(item.vigenteDesde)}</span>}
            {ramos.map(r => (
              <LinkCodigo key={r.ordem.codigo} codigo={r.ordem.codigo} className="link">
                {`${r.ordem.codigo}: Rev. ${r.proposta.letra} proposta`}
              </LinkCodigo>
            ))}
            {item.classe !== 'publico' && (
              <PillDef tom={item.classe === 'confidencial' ? 'caution' : 'idle'} define={CLASSES[item.classe].define}>
                {CLASSES[item.classe].rotulo}
              </PillDef>
            )}
          </>
        }
        acoes={
          <>
            {bloqueadaPorTermo ? (
              <button type="button" className="btn solid" disabled title="Sem autorização de uso de imagem">
                Emitir cópia
              </button>
            ) : (
              <Link className="btn solid" to="/acervo/$codigo/copia" params={{ codigo: item.codigo }}>
                Emitir cópia
              </Link>
            )}
            {controlado && item.estado !== 'obsoleto' && (
              <Link className="btn ghost" to="/mudancas/pedidos/novo" search={{ item: item.codigo }}>
                Change Request
              </Link>
            )}
            <button type="button" className="btn ghost" onClick={copiarLink}>
              <Copy strokeWidth={1.7} width={15} height={15} aria-hidden />
              Copiar link
            </button>
          </>
        }
      />

      <div className="avisos-topo">{alertas(item, det, ramos, hoje, eu)}</div>

      <SectionNav rotulo="Partes do item" itens={abas} atual={atual} aoEscolher={k => void navegar({ search: { aba: k === 'documento' ? undefined : k }, replace: true })} />

      <div className="objeto">
        <div className="objeto-corpo">
          {atual === 'documento' && <ParteDocumento det={det} ramos={ramos} />}
          {atual === 'revisoes' && <ParteRevisoes det={det} />}
          {atual === 'ligacoes' && <ParteLigacoes det={det} />}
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
          {controlado && <PainelEdicao item={item} ramos={ramos} />}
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
                    <span className={cx(c.recolherDesde && !c.recolhidaEm && 'aviso-tx')}>{c.recolhidaEm ? `recolhida em ${data(c.recolhidaEm)}` : c.recolherDesde ? 'recolhimento pendente' : 'em uso'}</span>
                  </div>
                ))}
              </div>
            </Cartao>
          )}
          {!controlado && (
            <Cartao titulo="Ciclo de vida" dica={DEFINE_CICLO}>
              <CicloDeVida natureza={item.natureza} estado={item.estado} />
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

function alertas(item: Item, det: ItemDetalhe, ramos: Array<{ ordem: OrdemResumo; proposta: Revisao }>, hoje: string, eu?: string): ReactNode[] {
  const lista: ReactNode[] = [];
  if (ramos.length) {
    lista.push(
      <Alerta key="ordem" tom="signal" titulo={ramos.length === 1 ? `Branch aberto: ${ramos[0]!.ordem.codigo}` : `Branches abertos (${ramos.length})`}>
        {ramos.map((r, i) => (
          <span key={r.ordem.codigo}>
            {i > 0 ? '; ' : ''}
            <LinkCodigo codigo={r.ordem.codigo} className="link" />, Rev. {r.proposta.letra} proposta ({ESTADOS_ORDEM[r.ordem.estado].rotulo})
          </span>
        ))}
        . {item.revisao ? `Revisão em vigor até o release: Rev. ${item.revisao}.` : 'Sem revisão Released até o release.'}
      </Alerta>,
    );
  }
  if (item.estado === 'rascunho') {
    lista.push(
      <Alerta key="rascunho" tom="idle" titulo="Draft: sem revisão Released">
        Sem validade para execução até o release da Rev. A.
      </Alerta>,
    );
  }
  if (item.estado === 'obsoleto' || item.estado === 'anulado' || item.estado === 'retirada') {
    lista.push(
      <Alerta key="fora" tom="critical" titulo={`${ESTADOS[item.estado].rotulo}: sem validade para execução`}>
        <ComCodigos texto={item.nota ?? 'Mantido no acervo para consulta e rastreabilidade.'} />
      </Alerta>,
    );
  } else if (item.estado === 'substituida') {
    lista.push(
      <Alerta key="edicao" tom="caution" titulo="Superseded: edição mais nova em uso">
        <ComCodigos texto={item.nota ?? 'Confirmar a edição em uso antes da aplicação.'} />
      </Alerta>,
    );
  } else if (item.nota) {
    lista.push(
      <Alerta key="nota" tom="caution" titulo="Observação">
        <ComCodigos texto={item.nota} />
      </Alerta>,
    );
  }
  if (item.licenciado) {
    lista.push(
      <Alerta key="licenca" tom="idle" titulo="Norma licenciada: uso interno">
        Leitura e cópia de consulta somente na NeuroDynamics PD&I. Envio externo bloqueado.
      </Alerta>,
    );
  }
  const m = item.midia;
  if (m && m.consentimento === 'sem-termo') {
    lista.push(
      <Alerta key="termo" tom="critical" titulo="Sem autorização de uso de imagem">
        {m.pessoas === 1 ? 'Uma pessoa identificável' : `${m.pessoas} pessoas identificáveis`} sem termo NRO-MKT-006 assinado. Uso e emissão bloqueados.
      </Alerta>,
    );
  } else if (m && m.consentimento === 'vence' && m.termoVence) {
    lista.push(
      <Alerta key="termo" tom="caution" titulo={`Autorização de uso de imagem: ${prazo(m.termoVence, hoje)}`}>
        Após o vencimento, uso condicionado a termo novo.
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
          titulo={`Revisão periódica: ${prazo(item.revisaoPeriodica, hoje)}`}
          acao={
            item.dono === eu ? (
              <Link className="link" to="/mudancas/pedidos/novo" search={{ item: item.codigo }}>
                Change Request
              </Link>
            ) : undefined
          }
        >
          {d < 0 ? 'Revisão periódica vencida: pendência da Qualidade. A revisão Released mantém a validade.' : 'Confirmação do conteúdo pelo Owner a cada 24 meses, ou Change Request.'}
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
        titulo={`Ciência pendente: Rev. ${det.ciencia.revisao}`}
        acao={
          <Link className="link" to="/avisos">
            Avisos
          </Link>
        }
      >
        Registro de ciência do resumo das alterações{det.ciencia.exige === 'treinamento' ? ', com treinamento' : ''}.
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
    ['Subtipo', item.subtipo],
    ['Espaço', nomeEspaco(item.espaco)],
    [
      'Classe',
      <PillDef tom="idle" define={CLASSES[item.classe].define}>
        {CLASSES[item.classe].rotulo}
      </PillDef>,
    ],
    ['Owner', nome(item.dono)],
    item.natureza === 'controlado' && ['Revisão', item.revisao ? `Rev. ${item.revisao}` : 'Nenhuma Released'],
    item.natureza === 'nao-controlado' && ['Versão', item.revisao ?? 'v1'],
    item.natureza === 'externo' && ['Edição', item.revisao ?? ''],
    !!item.vigenteDesde && item.estado === 'vigente' && ['Released em', data(item.vigenteDesde)],
    !!item.revisaoPeriodica && item.estado === 'vigente' && ['Revisão periódica', `${data(item.revisaoPeriodica)} (${prazo(item.revisaoPeriodica, hoje)})`],
    !!item.modelo && ['Modelo', item.modelo],
    !!item.guarda && ['Guarda', item.guarda],
    !!item.publicador && ['Publicador', item.publicador],
    item.natureza === 'externo' && ['Cópia', item.licenciado ? 'Licenciada, uso interno' : 'Livre'],
    !!m && ['Autor', nome(m.autor)],
    !!m && ['Local', m.local],
    !!m && ['Captura', data(m.capturadaEm)],
    !!m && ['Pessoas identificáveis', m.pessoas ? String(m.pessoas) : 'Nenhuma'],
    !!m && m.pessoas > 0 && ['Autorização de imagem', <Pill tom={CONSENTIMENTO[m.consentimento].tom}>{CONSENTIMENTO[m.consentimento].rotulo}</Pill>],
    !!m?.termoVence && ['Validade da autorização', data(m.termoVence)],
    !!item.formato && ['Formato', `${item.formato}${item.paginas ? `, ${item.paginas} ${item.paginas === 1 ? 'página' : 'páginas'}` : ''}`],
    !!item.tamanho && ['Tamanho', item.tamanho],
    !!item.sha256 && [
      'SHA-256',
      <span className="sha" title={item.sha256}>
        <code>{item.sha256}</code>
      </span>,
    ],
    ['Última alteração', dataHora(item.atualizadoEm)],
  ];
}

/* O painel de edição: um bloco por branch aberto, com o estado de
   edição, a iteração, o check-out, o lock e as ações. */
function PainelEdicao({ item, ramos }: { item: Item; ramos: Array<{ ordem: OrdemResumo; proposta: Revisao }> }) {
  const { nome } = useNomes();
  return (
    <Cartao titulo="Edição" dica={DEFINE_EDICAO}>
      {ramos.length ? (
        <div className="ramos-edicao">
          {ramos.map(({ ordem, proposta }) => (
            <div className="ramo-edicao" key={ordem.codigo}>
              <div className="re-topo">
                <LinkCodigo codigo={ordem.codigo} className="link mono" />
                <span className="peq mudo">{ESTADOS_ORDEM[ordem.estado].rotulo}</span>
              </div>
              <Spec
                pares={[
                  ['Cópia de trabalho', `Rev. ${proposta.letra}, iteração ${rotuloIteracao(proposta)}`],
                  ['Edição', <PillEdicao proposta={proposta} ordem={ordem} />],
                  !!proposta.checkout && ['Check-out', `${nome(proposta.checkout!.pessoa)}, ${dataHora(proposta.checkout!.em)}`],
                  !!ordem.lock && ['Lock', <TextoLock lock={ordem.lock!} />],
                ]}
              />
              <AcoesEdicao item={item.codigo} ordem={ordem} proposta={proposta} />
            </div>
          ))}
        </div>
      ) : (
        <div className="ramo-edicao">
          <PillEdicao proposta={undefined} ordem={undefined} />
          <p className="peq mudo">Nenhum branch aberto.</p>
        </div>
      )}
    </Cartao>
  );
}

/* O arquivo: a revisão Released ou a cópia de trabalho de um branch,
   pelo próprio PDF; abaixo, o redline da proposta. */
function ParteDocumento({ det, ramos }: { det: ItemDetalhe; ramos: Array<{ ordem: OrdemResumo; proposta: Revisao }> }) {
  const { item, conteudo } = det;
  const m = item.midia;
  const [ramo, setRamo] = useState<string>('released');
  const escolhido = ramos.find(r => r.ordem.codigo === ramo);
  const letra = item.natureza === 'controlado' ? escolhido?.proposta.letra ?? item.revisao ?? det.revisoes[0]?.letra ?? '' : '';
  const arquivo = useVisualizar(item.codigo, letra, !m);

  if (m) {
    const Ic = iconeMidia(m.tipo);
    return (
      <div className="coluna">
        <div className={cx('quadro-midia', 'grande', `f-${m.familia}`, !CONSENTIMENTO[m.consentimento].pode && 'bloqueada')} role="img" aria-label={`${TIPO_MIDIA[m.tipo]} de demonstração: ${item.titulo}`}>
          <Ic strokeWidth={1.2} aria-hidden />
          <span className="cod-q">{item.codigo}</span>
        </div>
        <Cartao titulo="Uso registrado">
          {m.usos.length ? (
            <ul className="lista-simples">
              {m.usos.map(u => (
                <li key={u}>
                  <ComCodigos texto={u} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="peq mudo">Nenhum uso registrado.</p>
          )}
          {item.resumo && <p className="peq mudo">{item.resumo}</p>}
        </Cartao>
      </div>
    );
  }

  const redline = escolhido && conteudo ? linhasAlteradas(conteudo, escolhido.proposta.letra) : [];
  const anterior = item.revisao;

  return (
    <div className="coluna">
      {ramos.length > 0 && (
        <Segmented
          rotulo="Revisão exibida"
          valor={escolhido ? ramo : 'released'}
          opcoes={[
            { chave: 'released', rotulo: item.revisao ? `Rev. ${item.revisao} (Released)` : 'Draft' },
            ...ramos.map(r => ({ chave: r.ordem.codigo, rotulo: `${r.ordem.codigo}: ${rotuloIteracao(r.proposta)}` })),
          ]}
          aoMudar={setRamo}
        />
      )}
      <VisorPdf
        className="visor-doc"
        pdf={arquivo.data ?? null}
        rotulo={`${item.codigo}${letra ? ` Rev. ${letra}` : ''}`}
        carregando={arquivo.isFetching}
        falha={arquivo.error ? (arquivo.error instanceof Error ? arquivo.error.message : 'Falha ao abrir o arquivo.') : null}
        rodape={
          <span className="peq quieto">
            {escolhido ? `Cópia de trabalho do branch ${escolhido.ordem.codigo}, iteração ${rotuloIteracao(escolhido.proposta)}.` : 'Arquivo do cofre, sem carimbo. Cópia somente por emissão.'}
          </span>
        }
      />
      {escolhido && (
        <Cartao titulo={`Redline: Rev. ${anterior ?? '-'} para Rev. ${escolhido.proposta.letra}`} dica="Redline: requisitos alterados ou incluídos na revisão proposta, em relação à revisão Released.">
          {redline.length ? (
            <div className="tabela-rolagem">
              <table className="tabela redline">
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">Rev. {anterior ?? '-'}</th>
                    <th scope="col">Rev. {escolhido.proposta.letra}</th>
                  </tr>
                </thead>
                <tbody>
                  {redline.map(l => (
                    <tr key={l.id}>
                      <td className="mono">{l.id}</td>
                      <td className={cx(l.de ? 'rl-de' : 'quieto')}>{l.de ?? 'Inclusão'}</td>
                      <td className="rl-para">{l.para}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="peq mudo">Nenhum requisito alterado na cópia de trabalho.</p>
          )}
        </Cartao>
      )}
    </div>
  );
}

function linhasAlteradas(conteudo: NonNullable<ItemDetalhe['conteudo']>, letra: string): Array<{ id: string; de: string | null; para: string }> {
  const out: Array<{ id: string; de: string | null; para: string }> = [];
  for (const s of conteudo.secoes)
    for (const l of s.linhas) {
      if (!l.id) continue;
      if (l.novo && l.novo.letra === letra) out.push({ id: l.id, de: l.texto, para: l.novo.texto });
      else if (l.desde === letra) out.push({ id: l.id, de: null, para: l.texto });
    }
  return out;
}

function ParteRevisoes({ det }: { det: ItemDetalhe }) {
  const { item } = det;
  const { nome } = useNomes();
  const ordenadas = [...det.revisoes].sort((a, b) => Number(!!b.proposta) - Number(!!a.proposta) || compararLetras(b.letra, a.letra));
  return (
    <div className="coluna">
      <Cartao titulo="Branches e revisões" dica={DEFINE_GRAFO}>
        {det.revisoes.length ? (
          <>
            <GrafoRevisoes revisoes={det.revisoes} ordens={det.ordens} nome={nome} rotulo={`Branches e revisões de ${item.codigo}`} />
            <LegendaGrafo />
          </>
        ) : (
          <p className="peq mudo">Nenhuma revisão.</p>
        )}
      </Cartao>
      <Cartao titulo="Ciclo de vida" dica={DEFINE_CICLO}>
        <CicloDeVida natureza={item.natureza} estado={item.estado} />
      </Cartao>
      <Cartao titulo="Revisões">
        <div className="revisoes">
          {ordenadas.map(r => (
            <div key={`${r.letra}-${r.ordem ?? ''}`} className={cx('revisao', r.proposta && 'proposta')}>
              <span className="letra" aria-label={`Revisão ${r.letra}`}>
                {r.letra}
              </span>
              <div>
                <div className="meta">
                  {r.proposta ? (
                    <PillDef tom="signal" define={DEFINE_PROPOSED}>
                      Proposed
                    </PillDef>
                  ) : (
                    <PillEstado estado={r.estado} definir />
                  )}
                  {r.ordem && <LinkCodigo codigo={r.ordem} />}
                  {r.data ? <span>Release em {data(r.data)}</span> : <span>Iteração {rotuloIteracao(r)}</span>}
                </div>
                <p>{r.resumo}</p>
              </div>
              <div className="acoes">
                <Link className="btn ghost mini" to="/acervo/$codigo/copia" params={{ codigo: item.codigo }} search={{ rev: r.letra }}>
                  Emitir
                </Link>
              </div>
            </div>
          ))}
        </div>
        {det.revisoes.length === 0 && <p className="peq mudo">Nenhuma revisão Released.</p>}
      </Cartao>
    </div>
  );
}

function ParteLigacoes({ det }: { det: ItemDetalhe }) {
  if (!det.ligacoes.length) return <Vazio titulo="Nenhuma ligação." />;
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
    <Cartao titulo={`Ciência da Rev. ${ciencia.revisao}${ciencia.exige === 'treinamento' ? ', com treinamento' : ''}`} dica="Ciência: registro, por pessoa, da leitura do resumo das alterações da revisão Released. Com treinamento: registro após o treinamento.">
      <div className="ciencia-topo">
        <span className="grande">
          {feitos} de {total}
        </span>
        <span className="mudo">registros</span>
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
              {c.pessoa === eu ? ' (sessão)' : ''}
            </span>
            {c.em ? <span className="qd">{quando(c.em, agora)}</span> : <Pill tom="caution">Pendente</Pill>}
          </div>
        ))}
      </div>
    </Cartao>
  );
}
