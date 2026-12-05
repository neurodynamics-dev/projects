import { getRouteApi, Link } from '@tanstack/react-router';
import { Fragment, useEffect, useState } from 'react';
import { PERSONAS } from '../api/simulada/dados';
import { useAprovar, useDevolver, useItensPorCodigo, useLiberar, useNomes, useOrdem, useOrdens, usePedidos, useSessao, useTrocarPessoa } from '../api/consultas';
import type { Aprovacao, OrdemMudanca } from '../dominio/tipos';
import { ESTADOS_ORDEM, RITOS_ROTULO } from '../dominio/estados';
import { ETAPAS_ORDEM, etapaDaOrdem, FUNCAO, prontaParaLiberar, vezDe } from '../dominio/ordem';
import { RITOS, SIGNIFICADOS } from '../dominio/rito';
import { data, dataHora } from '../dominio/datas';
import { Alerta, Avatar, Botao, Cabecalho, Campo, Cartao, Codigo, ErroTela, Etapas, Pill, PillEstado, type Variante } from '../ui/base';
import { Dialogo, useToast } from '../ui/sobreposicoes';
import { Carregando, ComCodigos, LinkCodigo } from './comum';

/* A ordem de mudança: o que muda, por quê, o impacto e quem assina.
   A ação da pessoa (aprovar, dar parecer, devolver, liberar) fica no
   cabeçalho, e cada assinatura pede a senha e grava o que significa. */

const rota = getRouteApi('/mudancas/ordens/$codigo');
type Janela = 'aprovar' | 'devolver' | 'liberar' | null;
const dois = (n: number) => String(n).padStart(2, '0');

export function Ordem() {
  const { codigo } = rota.useParams();
  const q = useOrdem(codigo);
  const { data: sessao } = useSessao();
  const { nome } = useNomes();
  const itemDe = useItensPorCodigo();
  const { data: pedidos } = usePedidos();
  const { data: todas } = useOrdens();
  const trocar = useTrocarPessoa();
  const toast = useToast();
  const [janela, setJanela] = useState<Janela>(null);

  if (q.isPending) return <Carregando />;
  if (q.error)
    return (
      <>
        <Cabecalho voltar={<VoltarOrdens />} titulo="Ordem não encontrada" />
        <ErroTela
          erro={q.error}
          acao={
            <Link className="btn ghost" to="/mudancas/ordens">
              Ver as ordens
            </Link>
          }
        />
      </>
    );

  const o = q.data;
  const eu = sessao?.pessoa;
  const minha = vezDe(o, eu?.id);
  const qualidade = !!eu?.funcoes.includes('qualidade');
  const pronta = prontaParaLiberar(o);
  const emCurso = o.estado === 'em-revisao' || o.estado === 'em-aprovacao';
  const podeLiberar = qualidade && pronta;
  const podeDevolver = emCurso && (!!minha || qualidade);
  const estado = ESTADOS_ORDEM[o.estado];
  const pedido = (pedidos ?? []).find(p => o.origem.includes(p.codigo));
  const outras = (todas ?? []).filter(x => x.codigo !== o.codigo && x.estado !== 'liberada' && x.estado !== 'cancelada' && x.itens.some(i => o.itens.some(j => j.codigo === i.codigo)));

  // na demonstração: de quem é a próxima assinatura, se for uma das personas
  const proxima = pronta ? 'ana' : o.aprovacoes.find(a => a.estado === 'pendente' && vezDe(o, a.pessoa) === a)?.pessoa;
  const verComo = sessao?.podeTrocar && proxima && proxima !== eu?.id && !minha && !podeLiberar && PERSONAS.some(p => p.id === proxima) ? proxima : null;

  return (
    <>
      <Cabecalho
        voltar={<VoltarOrdens />}
        eyebrow={`Ordem de mudança, rito ${RITOS_ROTULO[o.rito].toLowerCase()}`}
        titulo={o.titulo}
        meta={
          <>
            <Codigo>{o.codigo}</Codigo>
            <Pill tom={estado.tom}>{estado.rotulo}</Pill>
            <span>Dona: {nome(o.dona)}</span>
            <span>aberta em {data(o.abertaEm)}</span>
          </>
        }
        acoes={
          (podeLiberar || minha || podeDevolver) && (
            <>
              {podeLiberar && (
                <Botao variante="solid" onClick={() => setJanela('liberar')}>
                  Liberar a ordem
                </Botao>
              )}
              {!podeLiberar && minha && (
                <Botao variante="solid" onClick={() => setJanela('aprovar')}>
                  {minha.tipo === 'parecer' ? 'Dar parecer' : 'Aprovar'}
                </Botao>
              )}
              {podeDevolver && <Botao onClick={() => setJanela('devolver')}>Devolver para ajustes</Botao>}
            </>
          )
        }
      />
      <Etapas etapas={[...ETAPAS_ORDEM]} atual={etapaDaOrdem(o)} rotulo="Etapas da ordem" />

      <div className="avisos-topo">
        {o.conflito && (
          <Alerta tom="caution" titulo="Outra ordem mudou o mesmo documento" acao={<LinkCodigo codigo={o.conflito.ordem} className="link">{`Ver a ${o.conflito.ordem}`}</LinkCodigo>}>
            <ComCodigos texto={o.conflito.texto} />
          </Alerta>
        )}
        {o.estado === 'em-preparacao' && o.devolucao && (
          <Alerta tom="caution" titulo={`Devolvida para ajustes por ${nome(o.devolucao.pessoa)}, ${dataHora(o.devolucao.em)}`}>
            {o.devolucao.motivo} Depois do ajuste, a ordem volta para revisão e todos assinam de novo.
          </Alerta>
        )}
        {o.estado === 'em-preparacao' && !o.devolucao && (
          <Alerta tom="idle" titulo="Em preparação">
            Quem escreve está montando a proposta. As assinaturas começam quando ela for enviada para revisão.
          </Alerta>
        )}
        {pronta && !qualidade && (
          <Alerta tom="signal" titulo="Aprovada por todos">
            Falta a Qualidade liberar. Até lá, as revisões atuais continuam valendo.
          </Alerta>
        )}
        {o.estado === 'liberada' && (
          <Alerta tom="nominal" titulo={`Liberada em ${dataHora(o.liberadaEm)}`}>
            As revisões novas valem desde então, e quem usa os documentos recebeu aviso para tomar ciência.
          </Alerta>
        )}
      </div>

      <div className="om-grade">
        <div className="coluna">
          <Cartao titulo="O que muda" acao={<span className="peq quieto">{o.itens.length > 1 ? `${o.itens.length} documentos, liberados juntos` : 'Um documento'}</span>}>
            <div className="afetados">
              {o.itens.map(x => {
                const it = itemDe(x.codigo);
                return (
                  <div className="afetado" key={x.codigo}>
                    <div>
                      <div className="linha-topo">
                        <LinkCodigo codigo={x.codigo} className="cod link" />
                        {it && <PillEstado estado={it.estado} />}
                      </div>
                      <LinkCodigo codigo={x.codigo} className="linha-tit">
                        {it?.titulo ?? x.codigo}
                      </LinkCodigo>
                      <p className="linha-txt">{x.resumo}</p>
                      {(o.estado === 'em-revisao' || o.estado === 'em-aprovacao') && (
                        <div className="linha-acao">
                          <Link className="btn ghost mini" to="/acervo/$codigo" params={{ codigo: x.codigo }} search={{ aba: 'revisoes' }}>
                            Ver as revisões
                          </Link>
                          <Link className="btn ghost mini" to="/acervo/$codigo/copia" params={{ codigo: x.codigo }} search={{ rev: x.para, fin: 'consulta' }}>
                            Baixar a proposta
                          </Link>
                        </div>
                      )}
                    </div>
                    <span className="salto">
                      {x.de ? (
                        <>
                          Rev. {x.de} para <b>Rev. {x.para}</b>
                        </>
                      ) : (
                        <>
                          Primeira: <b>Rev. {x.para}</b>
                        </>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </Cartao>

          <Cartao titulo="Por que esta mudança">
            <div className="origem" aria-label="De onde veio">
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
            </div>
            {pedido && (
              <blockquote className="citacao">
                {pedido.problema}
                <cite>
                  {nome(pedido.abertoPor)}, no <LinkCodigo codigo={pedido.codigo} />
                </cite>
              </blockquote>
            )}
          </Cartao>

          {o.impacto.length > 0 && (
            <Cartao titulo="Análise de impacto">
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
            <Cartao titulo={o.estado === 'liberada' ? 'O que a liberação pediu' : 'Depois da liberação'}>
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
          <Cartao titulo="Assinaturas">
            <p className="peq mudo explica-rito">{RITOS[o.rito].quem}</p>
            <div className="aprovacoes">
              {o.aprovacoes.map(a => (
                <LinhaAprovacao key={`${a.funcao}-${a.pessoa}`} a={a} o={o} sua={minha === a} nome={nome(a.pessoa)} />
              ))}
            </div>
            {verComo && (
              <div className="ver-como">
                <span>Na demonstração, a próxima assinatura é de {nome(verComo)}.</span>
                <Botao
                  mini
                  onClick={async () => {
                    try {
                      const s = await trocar.mutateAsync(verComo);
                      toast(`Agora você está como ${s.pessoa.nome}.`, 'info');
                    } catch {
                      toast('Não deu para trocar de pessoa.', 'erro');
                    }
                  }}
                >
                  Ver como {nome(verComo).split(' ')[0]}
                </Botao>
              </div>
            )}
          </Cartao>
          <Cartao titulo="Atividade">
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
      <DialogoDevolver o={o} aberto={janela === 'devolver'} aoFechar={() => setJanela(null)} />
      {podeLiberar && <DialogoLiberar o={o} outras={outras} aberto={janela === 'liberar'} aoFechar={() => setJanela(null)} />}
    </>
  );
}

function VoltarOrdens() {
  return (
    <Link className="cab-voltar" to="/mudancas/ordens">
      <span className="s" aria-hidden="true">
        ←
      </span>
      Ordens de mudança
    </Link>
  );
}

const ESTADO_ASSINATURA: Record<Aprovacao['estado'], { rotulo: string; tom: 'idle' | 'nominal' | 'critical' }> = {
  pendente: { rotulo: 'Pendente', tom: 'idle' },
  aprovou: { rotulo: 'Aprovou', tom: 'nominal' },
  favoravel: { rotulo: 'Parecer favorável', tom: 'nominal' },
  devolveu: { rotulo: 'Devolveu', tom: 'critical' },
};

function LinhaAprovacao({ a, o, sua, nome }: { a: Aprovacao; o: OrdemMudanca; sua: boolean; nome: string }) {
  const e = ESTADO_ASSINATURA[a.estado];
  const espera = a.estado === 'pendente' && a.tipo === 'aprovacao' && (o.estado === 'em-revisao' || o.estado === 'em-preparacao');
  return (
    <div className="aprovacao">
      <Avatar nome={nome} tamanho={30} />
      <span className="quem">
        <b>
          {nome}
          {sua && <span className="eu">Sua vez</span>}
        </b>
        <small>
          {FUNCAO[a.funcao].rotulo}
          {a.tipo === 'parecer' ? ', parecer' : ''}
        </small>
      </span>
      <Pill tom={e.tom}>{espera ? 'Depois do parecer' : e.rotulo}</Pill>
      {a.em && (
        <span className="signif">
          {dataHora(a.em)}
          {a.significado ? `. Assinou: “${a.significado}”` : ''}
        </span>
      )}
      {a.comentario && <span className="coment">“{a.comentario}”</span>}
    </div>
  );
}

function Rodape({ cancelar, confirmar, rotulo, variante = 'solid', ocupado }: { cancelar: () => void; confirmar: () => unknown; rotulo: string; variante?: Variante; ocupado: boolean }) {
  return (
    <>
      <Botao onClick={cancelar}>
        Cancelar
      </Botao>
      <Botao variante={variante} onClick={() => void confirmar()} disabled={ocupado}>
        {ocupado ? 'Assinando...' : rotulo}
      </Botao>
    </>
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
  // mutateAsync: a ordem muda de etapa e este diálogo pode sair da tela antes do retorno
  const assinar = async () => {
    try {
      await aprovar.mutateAsync({ comentario, senha });
      toast(parecer ? `Parecer favorável registrado na ${o.codigo}.` : `Você aprovou a ${o.codigo}.`, 'ok');
      aoFechar();
    } catch {
      /* o motivo aparece embaixo do campo da senha */
    }
  };
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={parecer ? `Parecer na ${o.codigo}` : `Aprovar a ${o.codigo}`}
      acoes={<Rodape cancelar={aoFechar} confirmar={assinar} rotulo={parecer ? 'Assinar parecer favorável' : 'Assinar e aprovar'} ocupado={aprovar.isPending} />}
    >
      <p>
        Você assina {FUNCAO[a.funcao].como}. A assinatura grava o seu nome, a hora e o que ela significa:
      </p>
      <blockquote className="significado">{SIGNIFICADOS[a.funcao]}</blockquote>
      <Campo rotulo="Comentário (opcional)" dica="Fica junto da assinatura, para quem ler a ordem depois.">
        {id => <textarea id={id} rows={3} value={comentario} onChange={e => setComentario(e.target.value)} />}
      </Campo>
      <Campo rotulo="Sua senha do SOMA" dica="A senha confirma que é você quem assina, como a rubrica no papel." erro={aprovar.error?.message}>
        {id => <input id={id} type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} onKeyDown={e => e.key === 'Enter' && void assinar()} />}
      </Campo>
      <p className="peq quieto">Não concorda? Cancele e use "Devolver para ajustes", com o motivo.</p>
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
      toast(`A ${o.codigo} voltou para a preparação.`, 'aviso');
      aoFechar();
    } catch {
      /* o motivo aparece embaixo do campo */
    }
  };
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} titulo={`Devolver a ${o.codigo} para ajustes`} acoes={<Rodape cancelar={aoFechar} confirmar={confirmar} rotulo="Devolver" variante="danger" ocupado={devolver.isPending} />}>
      <p>A ordem volta para a preparação e as assinaturas feitas são desfeitas: depois do ajuste, todos assinam de novo. As revisões atuais continuam valendo.</p>
      <Campo rotulo="O que precisa ajustar" dica="Quem preparou vai ler isto. Diga o que mudar, não só o que está errado." erro={devolver.error?.message}>
        {id => <textarea id={id} rows={4} value={motivo} onChange={e => setMotivo(e.target.value)} />}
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
      toast(`${o.codigo} liberada. As revisões novas valem a partir de agora.`, 'ok');
      aoFechar();
    } catch {
      /* o motivo aparece embaixo do campo da senha */
    }
  };
  let n = 0;
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} titulo={`Liberar a ${o.codigo}`} largo acoes={<Rodape cancelar={aoFechar} confirmar={confirmar} rotulo="Assinar e liberar" ocupado={liberar.isPending} />}>
      <p>Ao liberar, a partir de agora:</p>
      <ol className="depois">
        {o.itens.map(x => (
          <li key={x.codigo} data-n={dois(++n)}>
            <span>
              <span className="mono">{x.codigo}</span> passa a valer na Rev. {x.para}
              {x.de ? `, e a Rev. ${x.de} fica substituída` : ''}.
            </span>
          </li>
        ))}
        <li data-n={dois(++n)}>
          <span>As cópias controladas das revisões anteriores entram na lista de recolhimento.</span>
        </li>
        <li data-n={dois(++n)}>
          <span>Quem usa estes documentos recebe um aviso para tomar ciência do que mudou.</span>
        </li>
        {outras.map(x => (
          <li key={x.codigo} data-n={dois(++n)}>
            <span>
              A <span className="mono">{x.codigo}</span>, aberta sobre o mesmo documento, passa a partir da revisão nova. Quem prepara confere antes de seguir.
            </span>
          </li>
        ))}
      </ol>
      <blockquote className="significado">{SIGNIFICADOS.qualidade}</blockquote>
      <Campo rotulo="Sua senha do SOMA" dica="Liberar é uma assinatura: grava o seu nome, a hora e o significado acima." erro={liberar.error?.message}>
        {id => <input id={id} type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} onKeyDown={e => e.key === 'Enter' && void confirmar()} />}
      </Campo>
    </Dialogo>
  );
}
