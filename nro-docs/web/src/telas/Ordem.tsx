import { getRouteApi, Link } from '@tanstack/react-router';
import { Fragment, useEffect, useState } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { PERSONAS } from '../api/simulada/dados';
import {
  useAprovar,
  useDevolver,
  useItens,
  useItensPorCodigo,
  useLiberar,
  useLockOrdem,
  useNomes,
  useOrdem,
  useOrdens,
  usePedidos,
  useSessao,
  useSubmeter,
  useTrocarPessoa,
  useUnlockOrdem,
} from '../api/consultas';
import type { Aprovacao, ItemAfetado, ItemDetalhe, OrdemMudanca, Tom } from '../dominio/tipos';
import { DEFINE_ESTADO_ORDEM, ESTADOS_ORDEM } from '../dominio/estados';
import { DEFINE_CO, FUNCAO, prontaParaLiberar, resumoDaOrdem, vezDe } from '../dominio/ordem';
import { RITOS, SIGNIFICADOS } from '../dominio/rito';
import { EDICAO, MOTIVO_LOCK, propostaNaOrdem, semSubmissao } from '../dominio/edicao';
import { data, dataHora } from '../dominio/datas';
import { Alerta, Avatar, Botao, Cabecalho, Campo, Cartao, Codigo, ErroTela, Pill, PillDef, PillEstado, Spec, type Variante } from '../ui/base';
import { Dica } from '../ui/dica';
import { FluxoOrdem } from '../ui/grafos';
import { Dialogo, useToast } from '../ui/sobreposicoes';
import { AcoesEdicao, PillEdicao, TextoLock } from './edicao';
import { Carregando, ComCodigos, LinkCodigo } from './comum';

/* A Change Order: workflow, itens afetados com a cópia de trabalho de
   cada um no branch da CO, origem, análise de impacto e assinaturas.
   As ações da pessoa da sessão ficam no cabeçalho: submissão (Owner),
   parecer e aprovação (pela vez no workflow), devolução, lock, unlock
   e release (Qualidade). Cada assinatura pede a senha e grava o
   significado. */

const rota = getRouteApi('/mudancas/ordens/$codigo');
type Janela = 'aprovar' | 'devolver' | 'liberar' | 'submeter' | 'lock' | null;
const dois = (n: number) => String(n).padStart(2, '0');

const DEFINE_AFETADOS =
  'Itens afetados: revisão Released (De) e revisão proposta (Para) de cada item. Cópia de trabalho no branch da CO: check-out exclusivo, check-in por iteração (D.1, D.2...), lock na submissão.';
const DEFINE_ORIGEM = 'Origem: Change Request aprovado e registros relacionados (NCR, CAPA).';
const DEFINE_IMPACTO = 'Análise de impacto: efeito da mudança em segurança, produto, requisito regulatório, documentos relacionados, cópias controladas e treinamento.';
const DEFINE_POS = 'Ações do release: estado das revisões, recolhimento de cópias controladas e aviso de revisão.';
const DEFINE_ASSINATURA = 'Assinatura eletrônica: confirmação por senha; registro de nome, data, hora e significado.';

const aberta = (o: Pick<OrdemMudanca, 'estado'>) => o.estado !== 'liberada' && o.estado !== 'cancelada';

export function Ordem() {
  const { codigo } = rota.useParams();
  const q = useOrdem(codigo);
  const { data: sessao } = useSessao();
  const { nome } = useNomes();
  const itemDe = useItensPorCodigo();
  const { data: pedidos } = usePedidos();
  const { data: todas } = useOrdens();
  const detalhes = useItens(q.data?.itens.map(i => i.codigo) ?? []);
  const trocar = useTrocarPessoa();
  const unlock = useUnlockOrdem(codigo);
  const toast = useToast();
  const [janela, setJanela] = useState<Janela>(null);

  if (q.isPending) return <Carregando />;
  if (q.error)
    return (
      <>
        <Cabecalho voltar={<VoltarOrdens />} titulo={codigo} />
        <ErroTela
          erro={q.error}
          acao={
            <Link className="btn ghost" to="/mudancas/ordens">
              Change Orders
            </Link>
          }
        />
      </>
    );

  const o = q.data;
  const eu = sessao?.pessoa;
  const minha = vezDe(o, eu?.id);
  const qualidade = !!eu?.funcoes.includes('qualidade');
  const dona = !!eu && o.dona === eu.id;
  const pronta = prontaParaLiberar(o);
  const emCurso = o.estado === 'em-revisao' || o.estado === 'em-aprovacao';
  const podeLiberar = qualidade && pronta;
  const podeDevolver = emCurso && (!!minha || qualidade);
  const estado = ESTADOS_ORDEM[o.estado];
  const pedido = (pedidos ?? []).find(p => o.origem.includes(p.codigo));
  const outras = (todas ?? []).filter(x => x.codigo !== o.codigo && aberta(x) && x.itens.some(i => o.itens.some(j => j.codigo === i.codigo)));

  // a cópia de trabalho de cada item afetado, no branch desta CO
  const carregados = detalhes.length === o.itens.length && detalhes.every(d => !!d.data);
  const propostas = o.itens.map((x, i) => {
    const det = detalhes[i]?.data;
    return { codigo: x.codigo, proposta: det ? propostaNaOrdem(det.revisoes, o.codigo) : undefined };
  });
  const motivoSubmissao = !eu ? 'Sessão indefinida.' : carregados ? semSubmissao(o, propostas, eu, nome) : 'Carregando os itens afetados.';
  const emCheckout = propostas.find(p => p.proposta?.checkout);
  const motivoLock = emCheckout ? `${emCheckout.codigo} checked out (${nome(emCheckout.proposta!.checkout!.pessoa)}): check-in ou undo check-out antes do lock.` : null;

  const podeSubmeter = o.estado === 'em-preparacao' && dona;
  const podeLock = qualidade && aberta(o) && !o.lock;
  const podeUnlock = qualidade && aberta(o) && o.lock?.motivo === 'qualidade';
  const temAcoes = podeLiberar || !!minha || podeSubmeter || podeDevolver || podeLock || podeUnlock;

  // demonstração: a pessoa da próxima ação, se for uma das personas
  const proxima = pronta ? 'ana' : o.estado === 'em-preparacao' ? (o.lock ? undefined : o.dona) : o.aprovacoes.find(a => a.estado === 'pendente' && vezDe(o, a.pessoa) === a)?.pessoa;
  const verComo = sessao?.podeTrocar && proxima && proxima !== eu?.id && !minha && !podeLiberar && PERSONAS.some(p => p.id === proxima) ? proxima : null;

  const fazerUnlock = async () => {
    try {
      await unlock.mutateAsync();
      toast(`Unlock: branch da ${o.codigo}.`, 'ok');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha no unlock.', 'erro');
    }
  };

  return (
    <>
      <Cabecalho
        voltar={<VoltarOrdens />}
        eyebrow={`Change Order, workflow ${RITOS[o.rito].nome}`}
        titulo={o.titulo}
        dica={DEFINE_CO}
        meta={
          <>
            <Codigo>{o.codigo}</Codigo>
            <PillDef tom={estado.tom} define={DEFINE_ESTADO_ORDEM[o.estado]}>
              {estado.rotulo}
            </PillDef>
            {o.lock && aberta(o) && (
              <PillDef tom={EDICAO.lock.tom} define={EDICAO.lock.define}>
                {EDICAO.lock.rotulo}
              </PillDef>
            )}
            <span>Owner: {nome(o.dona)}</span>
            <span>Criada em {data(o.abertaEm)}</span>
            {o.liberadaEm && <span>Released em {data(o.liberadaEm)}</span>}
          </>
        }
        acoes={
          temAcoes ? (
            <>
              {podeLiberar && (
                <Botao variante="solid" onClick={() => setJanela('liberar')}>
                  Release
                </Botao>
              )}
              {!podeLiberar && minha && (
                <Botao variante="solid" onClick={() => setJanela('aprovar')}>
                  {minha.tipo === 'parecer' ? 'Parecer' : 'Aprovar'}
                </Botao>
              )}
              {podeSubmeter && (
                <span className="com-dica">
                  <Botao variante="solid" onClick={() => setJanela('submeter')} disabled={!!motivoSubmissao}>
                    Submeter
                  </Botao>
                  {motivoSubmissao && <Dica texto={motivoSubmissao} rotulo="Submissão indisponível: motivo" />}
                </span>
              )}
              {podeDevolver && <Botao onClick={() => setJanela('devolver')}>Devolver</Botao>}
              {podeLock && (
                <span className="com-dica">
                  <Botao onClick={() => setJanela('lock')} disabled={!!motivoLock}>
                    Lock
                  </Botao>
                  {motivoLock && <Dica texto={motivoLock} rotulo="Lock indisponível: motivo" />}
                </span>
              )}
              {podeUnlock && (
                <Botao onClick={() => void fazerUnlock()} disabled={unlock.isPending}>
                  {unlock.isPending ? 'Unlock...' : 'Unlock'}
                </Botao>
              )}
            </>
          ) : undefined
        }
      />

      <div className="avisos-topo">
        {o.conflito && aberta(o) && (
          <Alerta tom="caution" titulo={`Branch paralelo: ${o.conflito.item}`}>
            <ComCodigos texto={o.conflito.texto} />
          </Alerta>
        )}
        {o.estado === 'em-preparacao' && o.devolucao && (
          <Alerta tom="caution" titulo={`Devolvida: ${nome(o.devolucao.pessoa)}, ${dataHora(o.devolucao.em)}`}>
            {o.devolucao.motivo} Assinaturas anuladas; nova submissão reinicia o workflow.
          </Alerta>
        )}
        {o.lock?.motivo === 'qualidade' && aberta(o) && (
          <Alerta tom="caution" titulo={`${MOTIVO_LOCK.qualidade}: ${nome(o.lock.pessoa)}, ${dataHora(o.lock.em)}`}>
            {o.lock.nota && (
              <>
                <ComCodigos texto={o.lock.nota} />{' '}
              </>
            )}
            Check-out e submissão bloqueados até o unlock.
          </Alerta>
        )}
        {pronta && !qualidade && (
          <Alerta tom="signal" titulo="Aprovações concluídas">
            Release pendente: Qualidade. Revisões Released atuais em vigor até o release.
          </Alerta>
        )}
        {o.estado === 'liberada' && (
          <Alerta tom="nominal" titulo={`Released em ${dataHora(o.liberadaEm)}`}>
            Revisões novas em vigor{o.rito === 'editorial' ? '. Sem aviso de revisão: workflow Editorial.' : '; aviso de revisão enviado aos usuários dos itens afetados.'}
          </Alerta>
        )}
        {o.estado === 'cancelada' && (
          <Alerta tom="critical" titulo="Cancelled">
            Change Order encerrada sem release. Revisões Released sem alteração.
          </Alerta>
        )}
      </div>

      <div className="om-grade">
        <div className="coluna">
          <Cartao titulo="Workflow" dica={RITOS[o.rito].define} acao={<span className="peq quieto">{RITOS[o.rito].nome}</span>}>
            <FluxoOrdem ordem={o} />
            <Spec
              className="fluxo-spec"
              pares={[
                ['Situação', resumoDaOrdem(o)],
                aberta(o) && ['Lock', o.lock ? <TextoLock lock={o.lock} /> : 'Sem lock'],
                !!o.devolucao && ['Última devolução', `${nome(o.devolucao.pessoa)}, ${dataHora(o.devolucao.em)}`],
              ]}
            />
          </Cartao>

          <Cartao titulo="Itens afetados" dica={DEFINE_AFETADOS} acao={<span className="peq quieto">{o.itens.length > 1 ? `${o.itens.length} itens, release conjunto` : '1 item'}</span>}>
            <div className="afetados">
              {o.itens.map((x, i) => (
                <LinhaAfetado key={x.codigo} x={x} o={o} det={detalhes[i]} titulo={itemDe(x.codigo)?.titulo} estado={itemDe(x.codigo)?.estado} />
              ))}
            </div>
          </Cartao>

          <Cartao titulo="Origem" dica={DEFINE_ORIGEM}>
            <div className="origem" aria-label="Cadeia de origem">
              {o.origem.map((c, i) => (
                <Fragment key={c}>
                  {i > 0 && (
                    <span className="seta" aria-hidden="true">
                      →
                    </span>
                  )}
                  <LinkCodigo codigo={c} />
                </Fragment>
              ))}
              <span className="seta" aria-hidden="true">
                →
              </span>
              <span className="mono">{o.codigo}</span>
            </div>
            {pedido && (
              <blockquote className="citacao">
                {pedido.problema}
                <cite>
                  {nome(pedido.abertoPor)}, <LinkCodigo codigo={pedido.codigo} />
                </cite>
              </blockquote>
            )}
          </Cartao>

          {o.impacto.length > 0 && (
            <Cartao titulo="Análise de impacto" dica={DEFINE_IMPACTO}>
              <dl className="impacto">
                {o.impacto.map(x => (
                  <div key={x.pergunta}>
                    <dt>{x.pergunta}</dt>
                    <dd>
                      <ComCodigos texto={x.resposta} />
                    </dd>
                  </div>
                ))}
              </dl>
            </Cartao>
          )}

          {o.depois.length > 0 && (
            <Cartao titulo="Ações do release" dica={DEFINE_POS}>
              <ol className="depois">
                {o.depois.map((d, i) => (
                  <li key={i} data-n={dois(i + 1)}>
                    <span>
                      <ComCodigos texto={d} />
                    </span>
                  </li>
                ))}
              </ol>
            </Cartao>
          )}
        </div>

        <div className="coluna">
          <Cartao titulo="Assinaturas" dica={`${RITOS[o.rito].define} ${DEFINE_ASSINATURA}`}>
            <div className="aprovacoes">
              {o.aprovacoes.map(a => (
                <LinhaAprovacao key={`${a.funcao}-${a.pessoa}`} a={a} o={o} nome={nome(a.pessoa)} />
              ))}
            </div>
            {verComo && (
              <div className="ver-como">
                <span>Demonstração: próxima ação de {nome(verComo)}.</span>
                <Botao
                  mini
                  onClick={async () => {
                    try {
                      const s = await trocar.mutateAsync(verComo);
                      toast(`Sessão: ${s.pessoa.nome}.`, 'info');
                    } catch {
                      toast('Falha ao trocar a pessoa da sessão.', 'erro');
                    }
                  }}
                >
                  Trocar para {nome(verComo).split(' ')[0]}
                </Botao>
              </div>
            )}
          </Cartao>
          <Cartao titulo="Histórico">
            <ol className="trilha-atividade curta">
              {o.eventos.map((e, i) => (
                <li key={i}>
                  <span className="qd">{dataHora(e.em)}</span>
                  <span>
                    <b>{nome(e.pessoa)}</b> <ComCodigos texto={e.texto} />
                  </span>
                </li>
              ))}
            </ol>
          </Cartao>
        </div>
      </div>

      {minha && <DialogoAprovar o={o} a={minha} aberto={janela === 'aprovar'} aoFechar={() => setJanela(null)} />}
      {podeDevolver && <DialogoDevolver o={o} aberto={janela === 'devolver'} aoFechar={() => setJanela(null)} />}
      {podeLiberar && <DialogoLiberar o={o} outras={outras} aberto={janela === 'liberar'} aoFechar={() => setJanela(null)} />}
      {podeSubmeter && <DialogoSubmeter o={o} aberto={janela === 'submeter'} aoFechar={() => setJanela(null)} />}
      {podeLock && <DialogoLock o={o} aberto={janela === 'lock'} aoFechar={() => setJanela(null)} />}
    </>
  );
}

function VoltarOrdens() {
  return (
    <Link className="cab-voltar" to="/mudancas/ordens">
      <span className="s" aria-hidden="true">
        ←
      </span>
      Change Orders
    </Link>
  );
}

/** Um item afetado: De e Para, a cópia de trabalho no branch e as ações de edição. */
function LinhaAfetado({ x, o, det, titulo, estado }: { x: ItemAfetado; o: OrdemMudanca; det: UseQueryResult<ItemDetalhe> | undefined; titulo?: string | undefined; estado?: ItemDetalhe['item']['estado'] | undefined }) {
  const { nome } = useNomes();
  const proposta = det?.data ? propostaNaOrdem(det.data.revisoes, o.codigo) : undefined;
  const ultima = proposta?.iteracoes?.at(-1);
  return (
    <div className="afetado">
      <div>
        <div className="linha-topo">
          <LinkCodigo codigo={x.codigo} className="cod link" />
          {estado && <PillEstado estado={estado} definir />}
        </div>
        <LinkCodigo codigo={x.codigo} className="linha-tit">
          {titulo ?? x.codigo}
        </LinkCodigo>
        <p className="linha-txt">{x.resumo}</p>
      </div>
      <span className="salto" aria-label={x.de ? `Rev. ${x.de} para Rev. ${x.para}` : `Rev. ${x.para}, primeira revisão`}>
        {x.de ? (
          <>
            Rev. {x.de} → <b>Rev. {x.para}</b>
          </>
        ) : (
          <>
            Nova: <b>Rev. {x.para}</b>
          </>
        )}
      </span>

      {aberta(o) && (
        <div className="afetado-edicao">
          {!det || det.isPending ? (
            <span className="peq quieto">Carregando a cópia de trabalho.</span>
          ) : det.error ? (
            <span className="peq">Falha ao carregar a cópia de trabalho.</span>
          ) : proposta ? (
            <>
              <div className="ae-linha">
                <span className="rotulo">Cópia de trabalho</span>
                <PillEdicao proposta={proposta} ordem={o} />
                {proposta.checkout && (
                  <span className="peq mudo">
                    Check-out: {nome(proposta.checkout.pessoa)}, {dataHora(proposta.checkout.em)}
                  </span>
                )}
                <AcoesEdicao item={x.codigo} ordem={o} proposta={proposta} />
              </div>
              {ultima && (
                <p className="peq quieto">
                  <span className="mono">
                    Iteração {proposta.letra}.{ultima.n}
                  </span>
                  : {nome(ultima.pessoa)}, {dataHora(ultima.em)}. {ultima.nota}
                </p>
              )}
            </>
          ) : (
            <span className="peq">Sem cópia de trabalho no branch.</span>
          )}
        </div>
      )}

      <div className="linha-acao">
        <Link className="btn ghost mini" to="/acervo/$codigo" params={{ codigo: x.codigo }} search={{ aba: 'revisoes' }}>
          Revisões e branches
        </Link>
        <Link className="btn ghost mini" to="/acervo/$codigo/copia" params={{ codigo: x.codigo }} search={{ rev: x.para, fin: 'consulta' }}>
          Emitir cópia, Rev. {x.para}
        </Link>
      </div>
    </div>
  );
}

const ESTADO_ASSINATURA: Record<Aprovacao['estado'], { rotulo: string; tom: Tom }> = {
  pendente: { rotulo: 'Pendente', tom: 'idle' },
  aprovou: { rotulo: 'Aprovado', tom: 'nominal' },
  favoravel: { rotulo: 'Parecer favorável', tom: 'nominal' },
  devolveu: { rotulo: 'Devolvido', tom: 'critical' },
};

function LinhaAprovacao({ a, o, nome }: { a: Aprovacao; o: OrdemMudanca; nome: string }) {
  const e = ESTADO_ASSINATURA[a.estado];
  const vez = a.estado === 'pendente' && vezDe(o, a.pessoa) === a;
  let rotulo = e.rotulo;
  let tom: Tom = e.tom;
  if (a.estado === 'pendente') {
    if (vez) tom = 'signal';
    else if (o.estado === 'em-preparacao') rotulo = 'Aguarda submissão';
    else if (o.estado === 'em-revisao' && a.tipo === 'aprovacao') rotulo = 'Aguarda parecer';
  }
  const f = FUNCAO[a.funcao];
  return (
    <div className="aprovacao">
      <Avatar nome={nome} tamanho={30} />
      <span className="quem">
        <b>{nome}</b>
        <small>
          {f.rotulo}, {a.tipo === 'parecer' ? 'parecer' : 'aprovação'} <Dica texto={f.define} rotulo={`Definição: ${f.rotulo}`} />
        </small>
      </span>
      <Pill tom={tom}>{rotulo}</Pill>
      {a.em && (
        <span className="signif">
          {dataHora(a.em)}
          {a.significado ? `. Significado: “${a.significado}”` : ''}
        </span>
      )}
      {a.comentario && <span className="coment">Comentário: “{a.comentario}”</span>}
    </div>
  );
}

function Rodape({
  cancelar,
  confirmar,
  rotulo,
  variante = 'solid',
  ocupado,
  ocupadoRotulo = 'Assinando...',
}: {
  cancelar: () => void;
  confirmar: () => unknown;
  rotulo: string;
  variante?: Variante;
  ocupado: boolean;
  ocupadoRotulo?: string;
}) {
  return (
    <>
      <Botao onClick={cancelar}>Cancelar</Botao>
      <Botao variante={variante} onClick={() => void confirmar()} disabled={ocupado}>
        {ocupado ? ocupadoRotulo : rotulo}
      </Botao>
    </>
  );
}

function CampoSenha({ valor, aoMudar, aoConfirmar, erro }: { valor: string; aoMudar: (v: string) => void; aoConfirmar: () => void; erro?: string | undefined }) {
  return (
    <Campo rotulo="Senha do SOMA" dica={DEFINE_ASSINATURA} erro={erro}>
      {id => <input id={id} type="password" autoComplete="current-password" value={valor} onChange={e => aoMudar(e.target.value)} onKeyDown={e => e.key === 'Enter' && aoConfirmar()} />}
    </Campo>
  );
}

function DialogoAprovar({ o, a, aberto, aoFechar }: { o: OrdemMudanca; a: Aprovacao; aberto: boolean; aoFechar: () => void }) {
  const aprovar = useAprovar(o.codigo);
  const toast = useToast();
  const [comentario, setComentario] = useState('');
  const [senha, setSenha] = useState('');
  const { reset } = aprovar;
  useEffect(() => {
    if (!aberto) return;
    setComentario('');
    setSenha('');
    reset();
  }, [aberto, reset]);
  const parecer = a.tipo === 'parecer';
  const f = FUNCAO[a.funcao];
  // mutateAsync: a CO muda de etapa e este diálogo pode sair da tela antes do retorno
  const assinar = async () => {
    try {
      await aprovar.mutateAsync({ comentario, senha });
      toast(parecer ? `Parecer favorável: ${o.codigo}.` : `Aprovação registrada: ${o.codigo} (${f.rotulo}).`, 'ok');
      aoFechar();
    } catch {
      /* o motivo aparece embaixo do campo da senha */
    }
  };
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={parecer ? `Parecer: ${o.codigo}` : `Aprovação: ${o.codigo}`}
      acoes={<Rodape cancelar={aoFechar} confirmar={assinar} rotulo={parecer ? 'Assinar parecer favorável' : 'Assinar aprovação'} ocupado={aprovar.isPending} />}
    >
      <Spec
        pares={[
          [
            'Função',
            <>
              {f.rotulo} <Dica texto={f.define} rotulo={`Definição: ${f.rotulo}`} />
            </>,
          ],
          ['Etapa', ESTADOS_ORDEM[o.estado].rotulo],
        ]}
      />
      <blockquote className="significado">{SIGNIFICADOS[a.funcao]}</blockquote>
      <Campo rotulo="Comentário (opcional)" dica="Comentário: registrado com a assinatura, no histórico da CO.">
        {id => <textarea id={id} rows={3} value={comentario} onChange={e => setComentario(e.target.value)} />}
      </Campo>
      <CampoSenha valor={senha} aoMudar={setSenha} aoConfirmar={() => void assinar()} erro={aprovar.error?.message} />
    </Dialogo>
  );
}

function DialogoDevolver({ o, aberto, aoFechar }: { o: OrdemMudanca; aberto: boolean; aoFechar: () => void }) {
  const devolver = useDevolver(o.codigo);
  const toast = useToast();
  const [motivo, setMotivo] = useState('');
  const { reset } = devolver;
  useEffect(() => {
    if (!aberto) return;
    setMotivo('');
    reset();
  }, [aberto, reset]);
  const confirmar = async () => {
    try {
      await devolver.mutateAsync(motivo);
      toast(`${o.codigo}: Draft.`, 'aviso');
      aoFechar();
    } catch {
      /* o motivo aparece embaixo do campo */
    }
  };
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={`Devolução: ${o.codigo}`}
      acoes={<Rodape cancelar={aoFechar} confirmar={confirmar} rotulo="Devolver" variante="danger" ocupado={devolver.isPending} ocupadoRotulo="Devolvendo..." />}
    >
      <p className="dlg-txt">
        {o.codigo} de volta a Draft. Assinaturas anuladas{o.lock?.motivo === 'submissao' ? '; unlock do branch' : ''}. Revisões Released sem alteração.
      </p>
      <Campo rotulo="Motivo da devolução" dica="Motivo: registrado no histórico da CO e exibido ao Owner. Mínimo de 10 caracteres." erro={devolver.error?.message}>
        {id => <textarea id={id} rows={4} value={motivo} onChange={e => setMotivo(e.target.value)} />}
      </Campo>
    </Dialogo>
  );
}

function DialogoSubmeter({ o, aberto, aoFechar }: { o: OrdemMudanca; aberto: boolean; aoFechar: () => void }) {
  const submeter = useSubmeter(o.codigo);
  const toast = useToast();
  const { nome } = useNomes();
  const { reset } = submeter;
  useEffect(() => {
    if (aberto) reset();
  }, [aberto, reset]);
  const revisor = o.aprovacoes.find(a => a.tipo === 'parecer');
  const seguinte = revisor ? 'em-revisao' : 'em-aprovacao';
  const confirmar = async () => {
    try {
      const r = await submeter.mutateAsync();
      toast(`${o.codigo}: ${ESTADOS_ORDEM[r.estado].rotulo}. Branch em lock.`, 'ok');
      aoFechar();
    } catch {
      /* o motivo aparece no diálogo */
    }
  };
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={`Submissão: ${o.codigo}`}
      acoes={<Rodape cancelar={aoFechar} confirmar={confirmar} rotulo="Submeter" ocupado={submeter.isPending} ocupadoRotulo="Submetendo..." />}
    >
      <Spec
        pares={[
          ['Etapa seguinte', ESTADOS_ORDEM[seguinte].rotulo],
          revisor
            ? ['Parecer', `${nome(revisor.pessoa)} (Reviewer)`]
            : [
                'Aprovação',
                o.aprovacoes
                  .filter(a => a.tipo === 'aprovacao')
                  .map(a => `${nome(a.pessoa)} (${FUNCAO[a.funcao].rotulo})`)
                  .join(', '),
              ],
          ['Lock', `${MOTIVO_LOCK.submissao} nos ${o.itens.length > 1 ? `${o.itens.length} itens afetados` : 'item afetado'}: check-out bloqueado até a devolução ou o release.`],
        ]}
      />
      {submeter.error && (
        <Alerta tom="critical" titulo="Falha na submissão">
          {submeter.error.message}
        </Alerta>
      )}
    </Dialogo>
  );
}

function DialogoLock({ o, aberto, aoFechar }: { o: OrdemMudanca; aberto: boolean; aoFechar: () => void }) {
  const lock = useLockOrdem(o.codigo);
  const toast = useToast();
  const [nota, setNota] = useState('');
  const { reset } = lock;
  useEffect(() => {
    if (!aberto) return;
    setNota('');
    reset();
  }, [aberto, reset]);
  const confirmar = async () => {
    try {
      await lock.mutateAsync(nota);
      toast(`Lock: branch da ${o.codigo}.`, 'ok');
      aoFechar();
    } catch {
      /* o motivo aparece embaixo do campo */
    }
  };
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={`Lock: branch da ${o.codigo}`}
      acoes={<Rodape cancelar={aoFechar} confirmar={confirmar} rotulo="Lock" ocupado={lock.isPending} ocupadoRotulo="Lock..." />}
    >
      <p className="dlg-txt">Lock em {o.itens.length > 1 ? `todos os ${o.itens.length} itens afetados` : 'o item afetado'}. Check-out e submissão bloqueados até o unlock pela Qualidade.</p>
      <Campo rotulo="Motivo do lock" dica="Motivo: registrado no histórico da CO e dos itens afetados. Mínimo de seis caracteres." erro={lock.error?.message}>
        {id => <textarea id={id} rows={3} value={nota} onChange={e => setNota(e.target.value)} placeholder="Release da CO-0042 pendente: mesmo item afetado." />}
      </Campo>
    </Dialogo>
  );
}

function DialogoLiberar({ o, outras, aberto, aoFechar }: { o: OrdemMudanca; outras: OrdemMudanca[]; aberto: boolean; aoFechar: () => void }) {
  const liberar = useLiberar(o.codigo);
  const toast = useToast();
  const [senha, setSenha] = useState('');
  const { reset } = liberar;
  useEffect(() => {
    if (!aberto) return;
    setSenha('');
    reset();
  }, [aberto, reset]);
  const confirmar = async () => {
    try {
      await liberar.mutateAsync(senha);
      toast(`${o.codigo}: Released. Revisões novas em vigor.`, 'ok');
      aoFechar();
    } catch {
      /* o motivo aparece embaixo do campo da senha */
    }
  };
  let n = 0;
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={`Release: ${o.codigo}`}
      largo
      acoes={<Rodape cancelar={aoFechar} confirmar={confirmar} rotulo="Assinar release" ocupado={liberar.isPending} />}
    >
      <span className="rotulo">Efeitos do release</span>
      <ol className="depois">
        {o.itens.map(x => (
          <li key={x.codigo} data-n={dois(++n)}>
            <span>
              <span className="mono">{x.codigo}</span>: Rev. {x.para} Released{x.de ? `; Rev. ${x.de} Superseded` : ''}.
            </span>
          </li>
        ))}
        <li data-n={dois(++n)}>
          <span>Cópias controladas das revisões anteriores: recolhimento pendente.</span>
        </li>
        {o.rito !== 'editorial' && (
          <li data-n={dois(++n)}>
            <span>Aviso de revisão aos usuários dos itens afetados: ciência pendente.</span>
          </li>
        )}
        {outras.map(x => (
          <li key={x.codigo} data-n={dois(++n)}>
            <span>
              <span className="mono">{x.codigo}</span>: proposta a partir da revisão nova; verificação do merge pelo Owner antes da submissão.
            </span>
          </li>
        ))}
      </ol>
      <blockquote className="significado">{SIGNIFICADOS.qualidade}</blockquote>
      <CampoSenha valor={senha} aoMudar={setSenha} aoConfirmar={() => void confirmar()} erro={liberar.error?.message} />
    </Dialogo>
  );
}
