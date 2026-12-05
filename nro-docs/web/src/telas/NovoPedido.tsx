import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useApi } from '../api/contexto';
import { useCriarPedido, useItem } from '../api/consultas';
import type { Item, RespostaImpacto } from '../dominio/tipos';
import { CRITERIOS_IMPACTO, DEFINE_CR, RESPOSTAS, RITOS, sugerirRito } from '../dominio/rito';
import { rotuloRevisao } from '../dominio/codigos';
import { Alerta, Botao, Cabecalho, Campo, Cartao, Etapas, PillEstado, Segmented, Spec } from '../ui/base';
import { Dica } from '../ui/dica';
import { FluxoPedido } from '../ui/grafos';
import { Selecao, useToast } from '../ui/sobreposicoes';

/* Novo Change Request em quatro etapas: itens afetados, problema,
   análise de impacto e submissão. Os critérios de impacto definem o
   workflow sugerido; a triagem confirma. */

const rota = getRouteApi('/mudancas/pedidos/novo');
const ETAPAS = ['Itens afetados', 'Problema', 'Análise de impacto', 'Submissão'];
const ORIGENS = ['Melhoria', 'Não conformidade (NCR)', 'Ação corretiva (CAPA)', 'Auditoria', 'Mudança de norma', 'Mudança de outro documento', 'Solicitação de cliente ou parceiro'];

const DEFINE_NOVO = 'Change Request: solicitação de mudança. Sem efeito sobre a revisão Released: alteração somente pelo release de uma Change Order.';

const DICAS = [
  'Itens afetados: item principal e itens alterados em conjunto. Todos entram na mesma Change Order, com release conjunto. Somente documento controlado.',
  'Problema: o que está errado, ausente ou ambíguo no item. Solução proposta na Change Order.',
  'Análise de impacto: os critérios definem o workflow (Editorial, Standard ou Critical). Critério indefinido: confirmação pela Qualidade na triagem.',
  'Submissão: CR em Triage. Decisão da triagem registrada com motivo.',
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
    !item ? 'Item obrigatório.' : titulo.trim().length < 6 ? 'Título: mínimo de seis caracteres.' : null,
    problema.trim().length < 12 ? 'Problema: mínimo de 12 caracteres.' : null,
    respostas.some(r => !r) ? 'Resposta obrigatória nos quatro critérios. Indefinido é aceito.' : null,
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
      toast(`${p.codigo}: Triage.`, 'ok');
      void navegar({ to: '/mudancas/pedidos', search: { sel: p.codigo } });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha na submissão do Change Request.', 'erro');
    }
  };

  const erro = tentou ? erros[etapa] : null;
  const tituloEtapa = (texto: string) => (
    <h2>
      {texto} <Dica texto={DICAS[etapa]!} rotulo={`Definição: ${texto}`} />
    </h2>
  );

  return (
    <>
      <Cabecalho
        voltar={
          <Link className="cab-voltar" to="/mudancas/pedidos">
            <span className="s" aria-hidden="true">
              ←
            </span>
            Change Requests
          </Link>
        }
        eyebrow="Change Request"
        titulo="Novo Change Request"
        dica={DEFINE_NOVO}
      />
      <Etapas etapas={ETAPAS} atual={etapa} aoEscolher={setEtapa} rotulo="Etapas do Change Request" />

      <div className="fluxo-grade">
        <div className="fluxo-corpo">
          {etapa === 0 && (
            <>
              {tituloEtapa('Itens afetados')}
              {item ? (
                <div className="item-escolhido">
                  <span className="q">
                    <span className="cod">{item.codigo}</span>
                    <b>{item.titulo}</b>
                    <span className="peq mudo linha-topo">
                      <PillEstado estado={item.estado} definir /> {rotuloRevisao(item)}
                      {item.emOrdem ? `. CO aberta: ${item.emOrdem}; merge possível na triagem.` : ''}
                    </span>
                  </span>
                  <Botao mini onClick={() => setItem(null)}>
                    Trocar
                  </Botao>
                </div>
              ) : (
                <EscolherDocumento id="doc-principal" rotulo="Item" aoEscolher={setItem} excluir={junto.map(j => j.codigo)} erro={tentou && !item ? 'Item obrigatório.' : undefined} />
              )}
              <Campo
                rotulo="Título"
                dica="Título: síntese da mudança. Mínimo de seis caracteres. Exemplo: critério de confirmação em duas janelas."
                erro={tentou && item && titulo.trim().length < 6 ? 'Título: mínimo de seis caracteres.' : undefined}
              >
                {id => <input id={id} value={titulo} maxLength={90} onChange={e => setTitulo(e.target.value)} />}
              </Campo>
              <div>
                <div className="fld-rot">
                  <span className="rotulo">Itens relacionados</span>
                  <Dica texto="Itens relacionados: itens alterados em conjunto, na mesma Change Order." rotulo="Definição: itens relacionados" />
                </div>
                {junto.length > 0 && (
                  <div className="chips junto">
                    {junto.map(j => (
                      <span className="fb-tag" key={j.codigo}>
                        <span className="k mono">{j.codigo}</span>
                        {j.titulo}
                        <button type="button" aria-label={`Remover ${j.codigo}`} onClick={() => setJunto(js => js.filter(x => x.codigo !== j.codigo))}>
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <EscolherDocumento id="doc-junto" rotulo="Incluir item (opcional)" aoEscolher={i => setJunto(js => [...js, i])} excluir={[item?.codigo ?? '', ...junto.map(j => j.codigo)]} />
              </div>
            </>
          )}

          {etapa === 1 && (
            <>
              {tituloEtapa('Problema')}
              <Campo rotulo="Problema" dica="Problema: descrição objetiva da falha, da ausência ou da ambiguidade. Mínimo de 12 caracteres." erro={erro ?? undefined}>
                {id => <textarea id={id} rows={5} value={problema} onChange={e => setProblema(e.target.value)} />}
              </Campo>
              <div className="dois-campos">
                <Campo rotulo="Origem">{id => <Selecao id={id} valor={origem} opcoes={ORIGENS.map(o => ({ valor: o, rotulo: o }))} aoMudar={setOrigem} />}</Campo>
                <Campo rotulo="Evidência (opcional)" dica="Evidência: código de mídia, registro ou NCR.">
                  {id => <input id={id} className="mono" value={evidencia} placeholder="MID-2026-0230" onChange={e => setEvidencia(e.target.value.toUpperCase())} />}
                </Campo>
              </div>
            </>
          )}

          {etapa === 2 && (
            <>
              {tituloEtapa('Análise de impacto')}
              <div>
                {CRITERIOS_IMPACTO.map((c, i) => (
                  <div className="pergunta" key={c.rotulo}>
                    <span id={`criterio-${i}`}>
                      {c.rotulo} <Dica texto={c.define} rotulo={`Definição: ${c.rotulo}`} />
                    </span>
                    <Segmented<RespostaImpacto>
                      rotulo={c.rotulo}
                      valor={respostas[i]}
                      opcoes={RESPOSTAS.map(r => ({ chave: r.valor, rotulo: r.rotulo }))}
                      aoMudar={v => setRespostas(rs => rs.map((x, j) => (j === i ? v : x)))}
                    />
                  </div>
                ))}
              </div>
              {erro && (
                <Alerta tom="caution" titulo="Análise de impacto incompleta">
                  {erro}
                </Alerta>
              )}
              <Cartao className="rito-sugerido" rotulo="Workflow sugerido">
                <span className="rotulo">
                  Workflow sugerido <Dica texto={RITOS[sugestao.rito].define} rotulo={`Definição: workflow ${RITOS[sugestao.rito].nome}`} />
                </span>
                <span className="rito-nome">{RITOS[sugestao.rito].nome}</span>
                <p className="peq">{sugestao.motivo}</p>
                {sugestao.confirmar && <p className="peq quieto">Confirmação pela Qualidade na triagem.</p>}
              </Cartao>
            </>
          )}

          {etapa === 3 && item && (
            <>
              {tituloEtapa('Revisão e submissão')}
              <Cartao>
                <Spec
                  pares={[
                    ['Item', `${item.codigo}, ${item.titulo}`],
                    junto.length > 0 && ['Itens relacionados', junto.map(j => j.codigo).join(', ')],
                    ['Título', titulo],
                    ['Problema', problema],
                    ['Origem', origem],
                    !!evidencia.trim() && ['Evidência', evidencia],
                    ['Workflow sugerido', `${RITOS[sugestao.rito].nome}. ${sugestao.motivo}`],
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
                {criar.isPending ? 'Submetendo...' : 'Submeter para triagem'}
              </Botao>
            )}
          </div>
        </div>

        <aside className="ajuda" aria-label="Workflow do Change Request">
          <Cartao titulo="Workflow do Change Request" dica={DEFINE_CR}>
            <FluxoPedido />
          </Cartao>
        </aside>
      </div>
    </>
  );
}

/** Busca de documento controlado por código ou título. */
function EscolherDocumento({ id, rotulo, aoEscolher, excluir, erro }: { id: string; rotulo: string; aoEscolher: (i: Item) => void; excluir: string[]; erro?: string | undefined }) {
  const api = useApi();
  const [texto, setTexto] = useState('');
  const termo = texto.trim();
  const { data } = useQuery({ queryKey: ['busca', termo], queryFn: () => api.buscar(termo), enabled: termo.length > 1 });
  const opcoes = (termo.length > 1 ? data ?? [] : []).filter(i => !excluir.includes(i.codigo));
  const controlados = opcoes.filter(i => i.natureza === 'controlado');
  const outros = opcoes.length - controlados.length;
  return (
    <div>
      <Campo id={id} rotulo={rotulo} dica="Busca por código ou título. Somente documento controlado." erro={erro}>
        {i => <input id={i} autoComplete="off" value={texto} placeholder="USRS, PRO-004" onChange={e => setTexto(e.target.value)} />}
      </Campo>
      {termo.length > 1 && (
        <ul className="sugestoes" aria-label="Itens encontrados">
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
          {controlados.length === 0 && <li className="sug-nada">Nenhum documento controlado para "{termo}".</li>}
          {outros > 0 && <li className="sug-nada">Change Request somente para documento controlado. Registro, mídia e documento não controlado: alteração direta, conforme a natureza.</li>}
        </ul>
      )}
    </div>
  );
}
