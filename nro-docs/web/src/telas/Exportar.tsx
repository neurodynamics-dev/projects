import { getRouteApi, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useEmitir, useItem, usePreviaEmissao, useSessao } from '../api/consultas';
import type { Emissao, Finalidade, Revisao } from '../dominio/tipos';
import { ESTADOS } from '../dominio/estados';
import { FINALIDADES, montarCarimbo, substitutaDe } from '../dominio/carimbo';
import { data, dataHora } from '../dominio/datas';
import { Alerta, Botao, Cabecalho, Campo, Cartao, ErroTela, Segmented, Spec } from '../ui/base';
import { Dica } from '../ui/dica';
import { Selecao, useToast } from '../ui/sobreposicoes';
import { VisorPdf } from '../ui/VisorPdf';
import { nomeArq } from '../exportacao/texto';
import { baixarArquivo, Carregando, useAgora } from './comum';

/* A emissão de uma cópia. A prévia é o próprio arquivo carimbado (o
   mesmo carimbo da emissão, com os códigos em X); na emissão, o
   servidor gera o código verificador e o código de controle e devolve
   o arquivo. Nenhum arquivo sai do Docs sem carimbo. */

const rota = getRouteApi('/acervo/$codigo/copia');

const DEFINE_EMISSAO =
  'Emissão: cópia do arquivo do cofre com a legenda de autenticação do modelo NRO-PUB-002 em todas as folhas (QR Code, certidão, código verificador e código de controle). Cada emissão fica registrada no histórico do item.';
const DICA_REVISAO =
  'Somente a revisão Released tem validade para execução. As demais saem com marca diagonal: DRAFT, PROPOSED, SUPERSEDED ou OBSOLETE.';
const DICA_FOLHA = 'Folha de controle: primeira folha da cópia, com o histórico de revisões e as assinaturas eletrônicas da Change Order de release.';

function rotuloOpcao(r: Revisao): string {
  if (r.proposta) return `Rev. ${r.letra}, proposta (${r.ordem})`;
  return `Rev. ${r.letra}, ${ESTADOS[r.estado].rotulo}${r.data && r.estado !== 'vigente' ? ` em ${data(r.data)}` : ''}`;
}

/** O valor depois de um tempo sem mudar: a prévia não se refaz a cada tecla. */
function useCalmo<T>(valor: T, ms = 450): T {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return v;
}

export function Exportar() {
  const { codigo } = rota.useParams();
  const busca = rota.useSearch();
  const navegar = rota.useNavigate();
  const q = useItem(codigo);
  const { data: sessao } = useSessao();
  const agora = useAgora();
  const emitir = useEmitir();
  const toast = useToast();
  const [destino, setDestino] = useState('');
  const [folha, setFolha] = useState(true);
  const [emitida, setEmitida] = useState<{ emissao: Emissao; pdf: Uint8Array } | null>(null);
  const [tentou, setTentou] = useState(false);

  const det = q.data;
  const item = det?.item;
  const controlado = item?.natureza === 'controlado';
  const revisoes = det?.revisoes ?? [];
  // a revisão pedida na URL; se não existir, a Released; se nenhuma, a mais nova
  const revisao = controlado ? revisoes.find(r => r.letra === busca.rev) ?? revisoes.find(r => r.letra === item?.revisao) ?? revisoes[0] ?? null : null;
  const letra = revisao?.letra ?? '';
  const fin: Finalidade = busca.fin ?? 'consulta';
  const proximoNumero = Math.max(0, ...(det?.copias ?? []).map(c => c.numero)) + 1;
  const destinoCalmo = useCalmo(destino.trim());

  const previa = usePreviaEmissao(
    { item: codigo, revisao: letra || item?.revisao || '', finalidade: fin, ...(fin !== 'consulta' && destinoCalmo ? { destino: destinoCalmo } : {}), folhaDeControle: !!controlado && folha },
    !!item && !emitida,
  );

  if (q.isPending) return <Carregando />;
  if (q.error || !item)
    return (
      <ErroTela
        erro={q.error}
        acao={
          <Link className="btn ghost" to="/acervo">
            Acervo
          </Link>
        }
      />
    );

  const carimbo = montarCarimbo({
    item,
    revisao,
    substituta: substitutaDe(revisoes, revisao),
    finalidade: fin,
    destino,
    numeroCopia: fin === 'controlada' ? proximoNumero : undefined,
    pessoa: sessao?.pessoa ?? { nome: '' },
    em: agora,
    verificador: 'XXXX-XXXX-XXXX',
    controle: 'XXXXXXXX',
  });

  const mudar = (s: { rev?: string; fin?: Finalidade }) => {
    setEmitida(null);
    setTentou(false);
    void navegar({ search: atual => ({ ...atual, ...s }), replace: true });
  };

  const nomeDoArquivo = (e: Emissao) => `${nomeArq(`${e.item} ${item.titulo.toUpperCase()}${controlado && e.revisao ? ` REV. ${e.revisao}` : ''}`)} ${e.verificador}.pdf`;

  const emitirCopia = async () => {
    setTentou(true);
    if (carimbo.bloqueio || carimbo.falta) return;
    try {
      const r = await emitir.mutateAsync({
        item: item.codigo,
        revisao: letra || item.revisao || '',
        finalidade: fin,
        ...(destino.trim() ? { destino: destino.trim() } : {}),
        folhaDeControle: !!controlado && folha,
      });
      baixarArquivo(r.pdf, nomeDoArquivo(r.emissao));
      setEmitida(r);
      toast(`Cópia emitida: ${r.emissao.verificador}.`, 'ok');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha na emissão.', 'erro');
    }
  };

  const destinoRotulo = fin === 'controlada' ? 'Local da cópia' : 'Destinatário';
  const destinoDica =
    fin === 'controlada'
      ? 'Local: onde a cópia física fica disponível. Recolhimento obrigatório no release da revisão seguinte.'
      : 'Destinatário: pessoa e instituição. Registrado na emissão e impresso na certidão da cópia.';

  return (
    <>
      <Cabecalho
        voltar={
          <Link className="cab-voltar" to="/acervo/$codigo" params={{ codigo: item.codigo }}>
            <span className="s" aria-hidden="true">
              ←
            </span>
            {item.codigo}
          </Link>
        }
        eyebrow="Emissão de cópia"
        titulo={item.titulo}
        dica={DEFINE_EMISSAO}
      />

      <div className="exp-grade">
        <div>
          {controlado && busca.rev && !revisoes.some(r => r.letra === busca.rev) && (
            <Alerta tom="caution" titulo={`Rev. ${busca.rev}: inexistente`}>
              Revisão sem registro neste documento. Seleção: {revisao ? `Rev. ${revisao.letra}` : 'nenhuma revisão'}.
            </Alerta>
          )}
          {controlado && revisoes.length > 0 && (
            <div className="opcao">
              <Campo rotulo="Revisão" dica={DICA_REVISAO}>
                {id => <Selecao id={id} valor={letra} opcoes={revisoes.map(r => ({ valor: r.letra, rotulo: rotuloOpcao(r) }))} aoMudar={v => mudar({ rev: v })} />}
              </Campo>
            </div>
          )}

          <div className="opcao">
            <div className="fld-rot">
              <span className="rotulo">Finalidade</span>
              <Dica texto={FINALIDADES[fin].define} rotulo={`Definição: ${FINALIDADES[fin].rotulo}`} />
            </div>
            <Segmented rotulo="Finalidade" valor={fin} opcoes={(['consulta', 'controlada', 'externa'] as const).map(f => ({ chave: f, rotulo: FINALIDADES[f].rotulo }))} aoMudar={f => mudar({ fin: f })} />
          </div>

          {fin !== 'consulta' && (
            <div className="opcao">
              <Campo rotulo={destinoRotulo} dica={destinoDica} nota={fin === 'controlada' ? `Cópia controlada nº ${emitida?.emissao.numeroCopia ?? proximoNumero}.` : undefined} erro={tentou && carimbo.falta ? carimbo.falta : undefined}>
                {id => (
                  <input
                    id={id}
                    value={destino}
                    onChange={e => {
                      setDestino(e.target.value);
                      setEmitida(null);
                    }}
                    placeholder={fin === 'controlada' ? 'Bancada 2 do LABBIO' : 'Pessoa, instituição'}
                  />
                )}
              </Campo>
            </div>
          )}

          {controlado && (
            <div className="opcao">
              <label className="marcar">
                <input
                  type="checkbox"
                  checked={folha}
                  onChange={e => {
                    setFolha(e.target.checked);
                    setEmitida(null);
                  }}
                />
                <span>Folha de controle</span>
                <Dica texto={DICA_FOLHA} rotulo="Definição: folha de controle" />
              </label>
            </div>
          )}

          <Spec
            className="exp-situacao"
            pares={[
              ['Situação na emissão', carimbo.situacao],
              ['Marca diagonal', carimbo.diagonal ?? 'Nenhuma'],
              ['Marca d’água', carimbo.mosaico ? `${carimbo.mosaico} (classe confidencial)` : 'Nenhuma'],
            ]}
          />

          {carimbo.bloqueio && (
            <Alerta tom="critical" titulo="Emissão bloqueada">
              {carimbo.bloqueio}
            </Alerta>
          )}

          <div className="opcao acoes-exp">
            <Botao variante="solid" onClick={() => void emitirCopia()} disabled={!!carimbo.bloqueio || emitir.isPending}>
              {emitir.isPending ? 'Emitindo...' : 'Emitir cópia'}
            </Botao>
          </div>

          {emitida && (
            <Cartao titulo="Cópia emitida" className="emitida">
              <Spec
                pares={[
                  ['Código verificador', <span className="mono">{emitida.emissao.verificador}</span>],
                  ['Código de controle', <span className="mono">{emitida.emissao.controle}</span>],
                  ['Emitida em', dataHora(emitida.emissao.em)],
                  !!emitida.emissao.numeroCopia && ['Cópia controlada', `nº ${emitida.emissao.numeroCopia}`],
                ]}
              />
              <div className="linha-acao">
                <Botao mini onClick={() => baixarArquivo(emitida.pdf, nomeDoArquivo(emitida.emissao))}>
                  Baixar arquivo
                </Botao>
                <Link className="btn ghost mini" to="/validar/$verificador" params={{ verificador: emitida.emissao.verificador }} search={{ k: emitida.emissao.controle }}>
                  Validar
                </Link>
                <Link className="btn ghost mini" to="/acervo/$codigo" params={{ codigo: item.codigo }} search={{ aba: 'atividade' }}>
                  Histórico do item
                </Link>
              </div>
            </Cartao>
          )}
        </div>

        <VisorPdf
          className="previa"
          pdf={emitida?.pdf ?? previa.data ?? null}
          rotulo={emitida ? `Cópia emitida ${emitida.emissao.verificador}` : 'Prévia da cópia'}
          carregando={!emitida && previa.isFetching}
          falha={!emitida && previa.error ? (previa.error instanceof Error ? previa.error.message : 'Falha ao gerar a prévia.') : null}
          rodape={<span className="peq quieto">{emitida ? `Arquivo emitido, ${emitida.emissao.verificador}.` : 'Prévia: códigos gerados na emissão.'}</span>}
        />
      </div>
    </>
  );
}
