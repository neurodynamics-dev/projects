import { getRouteApi, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useEmitir, useItem, useSessao } from '../api/consultas';
import type { Emissao, Finalidade, Revisao } from '../dominio/tipos';
import { ESTADOS } from '../dominio/estados';
import { FINALIDADES, montarCarimbo, substitutaDe } from '../dominio/carimbo';
import { data } from '../dominio/datas';
import { Alerta, Botao, Cabecalho, Campo, Cartao, ErroTela, Segmented } from '../ui/base';
import { Selecao, useToast } from '../ui/sobreposicoes';
import { baixarArquivo, Carregando, useAgora } from './comum';

/* Baixar é exportar: toda cópia sai carimbada. A tela mostra, antes
   de baixar, exatamente o que vai no rodapé, e por que uma cópia não
   pode sair quando não pode. Quem carimba é o servidor. */

const rota = getRouteApi('/acervo/$codigo/copia');
const MODELO_VERIFICADOR = 'XXXX-XXXX';

function rotuloOpcao(r: Revisao): string {
  if (r.proposta) return `Rev. ${r.letra}, proposta na ${r.ordem}`;
  if (r.estado === 'vigente') return `Rev. ${r.letra}, vigente`;
  return `Rev. ${r.letra}, ${ESTADOS[r.estado].rotulo.toLowerCase()}${r.data ? ` em ${data(r.data)}` : ''}`;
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
  const [emitida, setEmitida] = useState<Emissao | null>(null);
  const [tentou, setTentou] = useState(false);
  const [qr, setQr] = useState('');

  const det = q.data;
  const item = det?.item;
  const controlado = item?.natureza === 'controlado';
  const revisoes = det?.revisoes ?? [];
  // a revisão pedida na URL; se não existir, a que vale; se nada valer ainda, a mais nova
  const revisao = controlado ? revisoes.find(r => r.letra === busca.rev) ?? revisoes.find(r => r.letra === item?.revisao) ?? revisoes[0] ?? null : null;
  const letra = revisao?.letra;
  const fin: Finalidade = busca.fin ?? 'consulta';
  const proximoNumero = Math.max(0, ...(det?.copias ?? []).map(c => c.numero)) + 1;

  const carimbo = item
    ? montarCarimbo({
        item,
        revisao,
        substituta: substitutaDe(revisoes, revisao),
        finalidade: fin,
        destino: emitida?.destino ?? destino,
        numeroCopia: fin === 'controlada' ? emitida?.numeroCopia ?? proximoNumero : undefined,
        pessoa: sessao?.pessoa ?? { nome: '' },
        em: emitida?.em ?? agora,
        verificador: emitida?.verificador ?? MODELO_VERIFICADOR,
      })
    : null;

  const validacao = carimbo?.validacao ?? '';
  useEffect(() => {
    if (!validacao) return;
    let vivo = true;
    QRCode.toString(`https://${validacao}`, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#1D1D1F', light: '#FFFFFF' } })
      .then(svg => vivo && setQr(svg))
      .catch(() => vivo && setQr(''));
    return () => {
      vivo = false;
    };
  }, [validacao]);

  if (q.isPending) return <Carregando />;
  if (q.error || !item || !carimbo)
    return (
      <ErroTela
        erro={q.error}
        acao={
          <Link className="btn ghost" to="/acervo">
            Ir para o acervo
          </Link>
        }
      />
    );

  const mudar = (s: { rev?: string; fin?: Finalidade }) => {
    setEmitida(null);
    setTentou(false);
    void navegar({ search: atual => ({ ...atual, ...s }), replace: true });
  };

  const baixar = async () => {
    setTentou(true);
    if (carimbo.bloqueio || carimbo.falta) return;
    try {
      const { emissao, pdf } = await emitir.mutateAsync({
        item: item.codigo,
        revisao: letra ?? item.revisao ?? '',
        finalidade: fin,
        destino: destino.trim() || undefined,
        folhaDeControle: controlado && folha,
      });
      const rev = controlado ? `-Rev${emissao.revisao}` : '';
      baixarArquivo(pdf, `${emissao.item}${rev}-${emissao.verificador}.pdf`);
      setEmitida(emissao);
      toast(`Cópia baixada. Verificador ${emissao.verificador}.`, 'ok');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não deu para baixar a cópia.', 'erro');
    }
  };

  const rotulo = controlado && letra ? `${item.codigo} Rev. ${letra}` : item.codigo;
  const folhas = (item.paginas ?? 1) + (controlado && folha ? 1 : 0);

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
        eyebrow="Baixar uma cópia"
        titulo={item.titulo}
        lead="Toda cópia sai do Docs carimbada: o rodapé diz qual revisão é, se vale, para que serve e quem baixou. A marca diagonal só aparece quando a revisão não vale."
      />

      <div className="exp-grade">
        <div>
          {controlado && busca.rev && !revisoes.some(r => r.letra === busca.rev) && (
            <Alerta tom="caution" titulo={`A Rev. ${busca.rev} ainda não existe`}>
              A proposta ainda está sendo preparada e não foi enviada para revisão. Abaixo está a {revisao?.estado === 'vigente' ? 'revisão que vale hoje' : 'revisão mais nova'}.
            </Alerta>
          )}
          {controlado && revisoes.length > 0 && (
            <div className="opcao">
              <Campo rotulo="Revisão" dica={revisao?.estado === 'vigente' ? 'A que vale hoje.' : revisao?.proposta ? 'Ainda não vale: a cópia sai marcada como proposta.' : 'Não vale mais: a cópia sai marcada.'}>
                {id => <Selecao id={id} valor={letra ?? ''} opcoes={revisoes.map(r => ({ valor: r.letra, rotulo: rotuloOpcao(r) }))} aoMudar={v => mudar({ rev: v })} />}
              </Campo>
            </div>
          )}

          <div className="opcao">
            <span className="rotulo" id="rot-fin">
              Para que é a cópia
            </span>
            <Segmented
              rotulo="Para que é a cópia"
              valor={fin}
              opcoes={(['consulta', 'controlada', 'externa'] as const).map(f => ({ chave: f, rotulo: FINALIDADES[f].rotulo }))}
              aoMudar={f => mudar({ fin: f })}
            />
            <span className="dica">{FINALIDADES[fin].explica}</span>
          </div>

          {fin !== 'consulta' && (
            <div className="opcao">
              <Campo
                rotulo={fin === 'controlada' ? 'Onde a cópia vai ficar' : 'Para quem vai'}
                dica={
                  fin !== 'controlada'
                    ? 'Pessoa e instituição. Fica registrado na emissão.'
                    : emitida?.numeroCopia
                      ? `Saiu como a cópia controlada nº ${emitida.numeroCopia} deste documento.`
                      : `Vai ser a cópia controlada nº ${proximoNumero} deste documento.`
                }
                erro={tentou && carimbo.falta ? carimbo.falta : undefined}
              >
                {id => (
                  <input
                    id={id}
                    value={destino}
                    onChange={e => {
                      setDestino(e.target.value);
                      setEmitida(null);
                    }}
                    placeholder={fin === 'controlada' ? 'Por exemplo: Bancada 2 do LABBIO' : 'Por exemplo: Dra. Paula Reis, hospital parceiro'}
                  />
                )}
              </Campo>
            </div>
          )}

          {controlado && (
            <div className="opcao">
              <label className="marcar">
                <input type="checkbox" checked={folha} onChange={e => setFolha(e.target.checked)} />
                <span>
                  Incluir a folha de controle
                  <small>Uma folha antes do documento, com o histórico de revisões e quem assinou cada aprovação.</small>
                </span>
              </label>
            </div>
          )}

          {carimbo.bloqueio && (
            <Alerta tom="critical" titulo="Esta cópia não pode sair">
              {carimbo.bloqueio}
            </Alerta>
          )}

          <div className="opcao acoes-exp">
            <Botao variante="solid" onClick={() => void baixar()} disabled={!!carimbo.bloqueio || emitir.isPending}>
              {emitir.isPending ? 'Carimbando a cópia...' : 'Baixar cópia carimbada'}
            </Botao>
          </div>

          {emitida && (
            <Cartao titulo="Cópia emitida" className="emitida">
              <p className="peq mudo">Quem tiver esta cópia na mão confere se ela ainda vale pelo QR ou pelo verificador:</p>
              <span className="verificador mono">{emitida.verificador}</span>
              <div className="linha-acao">
                <Link className="btn ghost mini" to="/validar/$verificador" params={{ verificador: emitida.verificador }}>
                  Abrir a validação
                </Link>
                <Link className="btn ghost mini" to="/acervo/$codigo" params={{ codigo: item.codigo }} search={{ aba: 'atividade' }}>
                  Ver na atividade do documento
                </Link>
              </div>
            </Cartao>
          )}
        </div>

        <figure className="previa">
          <div className="folha-a4" aria-hidden="true">
            {carimbo.mosaico && (
              <div className="mosaico">
                {Array.from({ length: 60 }, (_, i) => (
                  <span key={i}>{carimbo.mosaico}</span>
                ))}
              </div>
            )}
            <div className="fa-corpo">
              <span className="t2">NeuroDynamics</span>
              <span className="t1">{item.titulo}</span>
              {[92, 84, 96, 70, 0, 88, 94, 79, 90, 0, 86, 74, 92, 60].map((w, i) => (w ? <i key={i} style={{ width: `${w}%` }} /> : <br key={i} />))}
            </div>
            {carimbo.diagonal && (
              <div className="diagonal" style={{ '--n': carimbo.diagonal.length } as React.CSSProperties}>
                {carimbo.diagonal}
              </div>
            )}
            <div className="faixa">
              <div className="ln">
                {carimbo.linhas.map(l => (
                  <span key={l}>{l}</span>
                ))}
                <span>Valide em {carimbo.validacao}</span>
              </div>
              <span className="rot">
                {rotulo}
                <br />
                Folha {controlado && folha ? 2 : 1} de {folhas}
              </span>
              <span className="qr" dangerouslySetInnerHTML={{ __html: qr }} />
            </div>
          </div>
          <figcaption className="peq quieto">
            {emitida ? 'A primeira folha do documento na cópia que você baixou.' : `Prévia da primeira folha do documento${controlado && folha ? ', depois da folha de controle' : ''}. O verificador de verdade (no lugar de ${MODELO_VERIFICADOR}) é gerado na hora de baixar.`}
          </figcaption>
          <div className="sr" aria-live="polite">
            Rodapé da cópia: {carimbo.linhas.join(' ')} {carimbo.diagonal ? `Marca diagonal: ${carimbo.diagonal}.` : 'Sem marca diagonal.'}
          </div>
        </figure>
      </div>
    </>
  );
}
