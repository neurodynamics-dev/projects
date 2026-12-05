import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useApi } from '../api/contexto';
import { useCriarPedido, useItem } from '../api/consultas';
import type { Item, RespostaImpacto } from '../dominio/tipos';
import { PERGUNTAS_IMPACTO, RESPOSTAS, RITOS, sugerirRito } from '../dominio/rito';
import { RITOS_ROTULO } from '../dominio/estados';
import { rotuloRevisao } from '../dominio/codigos';
import { Alerta, Botao, Cabecalho, Campo, Cartao, Etapas, PillEstado, Segmented, Spec } from '../ui/base';
import { Selecao, useToast } from '../ui/sobreposicoes';

/* Pedir uma mudança em quatro passos curtos. Ninguém precisa saber o
   que é rito: as quatro perguntas de impacto escolhem por ela, e a
   tela explica a escolha. */

const rota = getRouteApi('/mudancas/pedidos/novo');
const ETAPAS = ['O que muda', 'Por quê', 'Impacto', 'Enviar'];
const ORIGENS = ['Melhoria', 'Não conformidade', 'Ação corretiva', 'Auditoria', 'Mudança de norma', 'Mudança de outro documento', 'Pedido de cliente ou parceiro'];

const DICAS = [
  'Escolha o documento que precisa mudar. Se a mudança mexe em mais de um, inclua os outros: vão todos na mesma ordem e são liberados juntos.',
  'Conte o problema como para quem não estava lá. A solução vem depois, na ordem de mudança: aqui basta dizer o que está errado ou faltando.',
  'As respostas escolhem o rito: quanto mais risco, mais gente aprova. Na dúvida, responda "não sei". A Qualidade confirma na triagem.',
  'Depois de enviado, o pedido vai para a triagem. Você acompanha pela página Início e recebe a decisão com o motivo.',
];

export function NovoPedido() {
  const { item: codigoInicial } = rota.useSearch();
  const navegar = useNavigate();
  const criar = useCriarPedido();
  const toast = useToast();
  const inicial = useItem(codigoInicial ?? '', !!codigoInicial);
  const [etapa, setEtapa] = useState(0);
  const [item, setItem] = useState<Item | null>(null);
  const [junto, setJunto] = useState<Item[]>([]);
  const [titulo, setTitulo] = useState('');
  const [problema, setProblema] = useState('');
  const [origem, setOrigem] = useState(ORIGENS[0]!);
  const [evidencia, setEvidencia] = useState('');
  const [respostas, setRespostas] = useState<Array<RespostaImpacto | undefined>>([undefined, undefined, undefined, undefined]);
  const [tentou, setTentou] = useState(false);

  useEffect(() => {
    if (inicial.data && !item && inicial.data.item.natureza === 'controlado') setItem(inicial.data.item);
  }, [inicial.data, item]);

  const erros = [
    !item ? 'Escolha o documento.' : titulo.trim().length < 6 ? 'Dê um título curto, com pelo menos seis letras.' : null,
    problema.trim().length < 12 ? 'Conte o problema em uma ou duas frases.' : null,
    respostas.some(r => !r) ? 'Responda as quatro perguntas. Na dúvida, "não sei" vale.' : null,
    null,
  ];
  const sugestao = sugerirRito(respostas);

  const seguir = () => {
    if (erros[etapa]) return setTentou(true);
    setTentou(false);
    setEtapa(e => Math.min(e + 1, ETAPAS.length - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const enviar = async () => {
    if (!item) return;
    try {
      const p = await criar.mutateAsync({ titulo, item: item.codigo, itensJunto: junto.map(j => j.codigo), problema, origem, evidencia, respostas: respostas as RespostaImpacto[] });
      toast(`${p.codigo} enviado para a triagem.`, 'ok');
      void navegar({ to: '/mudancas/pedidos', search: { sel: p.codigo } });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não deu para enviar o pedido.', 'erro');
    }
  };

  const erro = tentou ? erros[etapa] : null;

  return (
    <>
      <Cabecalho
        voltar={
          <Link className="cab-voltar" to="/mudancas/pedidos">
            <span className="s" aria-hidden="true">
              ←
            </span>
            Pedidos
          </Link>
        }
        eyebrow="Pedido de mudança"
        titulo="Pedir uma mudança"
        lead="Pedir não muda nada ainda: o documento continua valendo como está. O pedido vai para a triagem, e só uma ordem de mudança liberada faz valer a revisão nova."
      />
      <Etapas etapas={ETAPAS} atual={etapa} aoEscolher={setEtapa} rotulo="Etapas do pedido" />

      <div className="fluxo-grade">
        <div className="fluxo-corpo">
          {etapa === 0 && (
            <>
              <h2>Qual documento precisa mudar?</h2>
              {item ? (
                <div className="item-escolhido">
                  <span className="q">
                    <span className="cod">{item.codigo}</span>
                    <b>{item.titulo}</b>
                    <span className="peq mudo">
                      {rotuloRevisao(item)} vigente. {item.emOrdem ? `Já há uma ordem aberta sobre ele: a ${item.emOrdem}. A triagem pode juntar este pedido a ela.` : ''}
                    </span>
                  </span>
                  <Botao mini onClick={() => setItem(null)}>
                    Trocar
                  </Botao>
                </div>
              ) : (
                <EscolherDocumento id="doc-principal" rotulo="Documento" aoEscolher={setItem} excluir={junto.map(j => j.codigo)} erro={tentou && !item ? 'Escolha o documento.' : undefined} />
              )}
              <Campo rotulo="Título do pedido" dica="Em poucas palavras, o que muda. Por exemplo: exigir confirmação em duas janelas." erro={tentou && item && titulo.trim().length < 6 ? 'Dê um título curto, com pelo menos seis letras.' : undefined}>
                {id => <input id={id} value={titulo} maxLength={90} onChange={e => setTitulo(e.target.value)} />}
              </Campo>
              <div>
                <span className="rotulo">Outros documentos que mudam junto</span>
                {junto.length > 0 && (
                  <div className="chips junto">
                    {junto.map(j => (
                      <span className="fb-tag" key={j.codigo}>
                        <span className="k mono">{j.codigo}</span>
                        {j.titulo}
                        <button type="button" aria-label={`Tirar ${j.codigo}`} onClick={() => setJunto(js => js.filter(x => x.codigo !== j.codigo))}>
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <EscolherDocumento id="doc-junto" rotulo="Incluir outro (opcional)" aoEscolher={i => setJunto(js => [...js, i])} excluir={[item?.codigo ?? '', ...junto.map(j => j.codigo)]} />
              </div>
            </>
          )}

          {etapa === 1 && (
            <>
              <h2>Por que mudar?</h2>
              <Campo rotulo="O problema" dica="O que está errado, faltando ou difícil de seguir. Quem faz a triagem não estava lá." erro={erro ?? undefined}>
                {id => <textarea id={id} rows={5} value={problema} onChange={e => setProblema(e.target.value)} />}
              </Campo>
              <div className="dois-campos">
                <Campo rotulo="De onde veio">{id => <Selecao id={id} valor={origem} opcoes={ORIGENS.map(o => ({ valor: o, rotulo: o }))} aoMudar={setOrigem} />}</Campo>
                <Campo rotulo="Evidência (opcional)" dica="Código de uma foto, registro ou RNC.">
                  {id => <input id={id} className="mono" value={evidencia} placeholder="MID-2026-0230" onChange={e => setEvidencia(e.target.value.toUpperCase())} />}
                </Campo>
              </div>
            </>
          )}

          {etapa === 2 && (
            <>
              <h2>O tamanho da mudança</h2>
              <div>
                {PERGUNTAS_IMPACTO.map((p, i) => (
                  <div className="pergunta" key={p}>
                    <span id={`pergunta-${i}`}>{p}</span>
                    <Segmented<RespostaImpacto>
                      rotulo={p}
                      valor={respostas[i]}
                      opcoes={RESPOSTAS.map(r => ({ chave: r.valor, rotulo: r.rotulo }))}
                      aoMudar={v => setRespostas(rs => rs.map((x, j) => (j === i ? v : x)))}
                    />
                  </div>
                ))}
              </div>
              {erro && (
                <Alerta tom="caution" titulo="Falta responder">
                  {erro}
                </Alerta>
              )}
              <Cartao className="rito-sugerido" rotulo="Rito sugerido">
                <span className="rotulo">Rito sugerido</span>
                <span className="rito-nome">{RITOS_ROTULO[sugestao.rito]}</span>
                <p className="peq">{sugestao.motivo}</p>
                <p className="peq mudo">{RITOS[sugestao.rito].quem}</p>
                {sugestao.confirmar && <p className="peq quieto">A Qualidade confirma o rito na triagem.</p>}
              </Cartao>
            </>
          )}

          {etapa === 3 && item && (
            <>
              <h2>Confira e envie</h2>
              <Cartao>
                <Spec
                  pares={[
                    ['Documento', `${item.codigo}, ${item.titulo}`],
                    junto.length > 0 && ['Muda junto', junto.map(j => j.codigo).join(', ')],
                    ['Título', titulo],
                    ['O problema', problema],
                    ['De onde veio', origem],
                    !!evidencia.trim() && ['Evidência', evidencia],
                    ['Rito sugerido', `${RITOS_ROTULO[sugestao.rito]}. ${sugestao.motivo}`],
                  ]}
                />
              </Cartao>
            </>
          )}

          <div className="linha-acao">
            {etapa > 0 && (
              <Botao onClick={() => setEtapa(e => e - 1)} disabled={criar.isPending}>
                Voltar
              </Botao>
            )}
            {etapa < ETAPAS.length - 1 ? (
              <Botao variante="solid" onClick={seguir}>
                Continuar
              </Botao>
            ) : (
              <Botao variante="solid" onClick={() => void enviar()} disabled={criar.isPending}>
                {criar.isPending ? 'Enviando...' : 'Enviar para a triagem'}
              </Botao>
            )}
          </div>
        </div>

        <aside className="ajuda" aria-label="Ajuda">
          <Cartao titulo="Neste passo">
            <p>{DICAS[etapa]}</p>
          </Cartao>
          <Cartao titulo="O que acontece depois">
            <ol className="depois">
              <li data-n="01">A triagem confirma o rito e decide, com a dona do documento.</li>
              <li data-n="02">Aceito, o pedido vira uma ordem de mudança com a proposta.</li>
              <li data-n="03">Aprovada e liberada, a revisão nova vale e quem usa recebe aviso.</li>
            </ol>
          </Cartao>
        </aside>
      </div>
    </>
  );
}

/** Busca um documento controlado pelo código ou pelo título. */
function EscolherDocumento({ id, rotulo, aoEscolher, excluir, erro }: { id: string; rotulo: string; aoEscolher: (i: Item) => void; excluir: string[]; erro?: string }) {
  const api = useApi();
  const [texto, setTexto] = useState('');
  const termo = texto.trim();
  const { data } = useQuery({ queryKey: ['busca', termo], queryFn: () => api.buscar(termo), enabled: termo.length > 1 });
  const opcoes = (termo.length > 1 ? data ?? [] : []).filter(i => !excluir.includes(i.codigo));
  const controlados = opcoes.filter(i => i.natureza === 'controlado');
  const outros = opcoes.length - controlados.length;
  return (
    <div>
      <Campo id={id} rotulo={rotulo} dica="Digite parte do código ou do título." erro={erro}>
        {i => <input id={i} autoComplete="off" value={texto} placeholder="Por exemplo: USRS ou PRO-004" onChange={e => setTexto(e.target.value)} />}
      </Campo>
      {termo.length > 1 && (
        <ul className="sugestoes" aria-label="Documentos encontrados">
          {controlados.map(i => (
            <li key={i.codigo}>
              <button
                type="button"
                onClick={() => {
                  aoEscolher(i);
                  setTexto('');
                }}
              >
                <span className="cod">{i.codigo}</span>
                <span className="sug-tit">
                  {i.titulo} <PillEstado estado={i.estado} />
                </span>
              </button>
            </li>
          ))}
          {controlados.length === 0 && <li className="sug-nada">Nenhum documento controlado com "{termo}".</li>}
          {outros > 0 && <li className="sug-nada">Pedido de mudança é só para documento controlado. Registros, mídia e arquivos de trabalho mudam direto, cada um do seu jeito.</li>}
        </ul>
      )}
    </div>
  );
}
