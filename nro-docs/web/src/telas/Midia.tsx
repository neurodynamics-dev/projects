import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { Film, FolderOpen, ImageIcon, Plus, Upload, UserRoundCheck, X } from 'lucide-react';
import {
  useAutorizacoes,
  useCriarPasta,
  useDefinirRetratados,
  useEmitirTermos,
  useEnviarArquivos,
  useEspacos,
  useEtiquetar,
  useNomes,
  usePasta,
  usePastas,
  usePdfDoTermo,
  useRegistrarAssinatura,
  useRevogarAutorizacao,
} from '../api/consultas';
import type { ArquivoEnviado } from '../api/DocsApi';
import type { ArquivoMidia, AutorizacaoImagem, PastaMidia, Retratado, SituacaoTermo, TermoDaPessoa, TipoPasta } from '../dominio/tipos';
import {
  ANTECEDENCIA_MAXIMA,
  AVISO_VENCIMENTO,
  caminhoOneDrive,
  chavePessoa,
  DECLARACAO_COM_PESSOAS,
  DECLARACAO_SEM_PESSOAS,
  familiaDe,
  grafiaDoCadastro,
  MAXIMO_FOLHAS,
  nomeDoArquivo,
  nomePessoa,
  nomeSeguro,
  ORDEM_TIPOS,
  pessoasDaLista,
  precisaDeTermo,
  SEM_TERMO,
  SITUACAO_DIREITOS,
  SITUACAO_TERMO,
  tagsDa,
  tamanhoArquivo,
  TERMO_IMAGEM,
  termoDaPessoa,
  tipoDoArquivo,
  TIPOS_PASTA,
  ultimaSequencia,
  VALIDADE_ANOS,
} from '../dominio/midia';
import { data, dataHora, diasEntre } from '../dominio/datas';
import { nomeDoTermo } from '../exportacao/texto';
import { Alerta, Botao, Cabecalho, Campo, Cartao, Codigo, cx, ErroTela, PillDef, Segmented, Spec, Vazio } from '../ui/base';
import { Dica } from '../ui/dica';
import { Dialogo, Selecao, useToast } from '../ui/sobreposicoes';
import { baixarArquivo, Carregando, contar, useAgora } from './comum';

/* Mídia por pasta: evento, sessão de fotos, gravação ou outra captação.
   A pasta nasce com a declaração de direitos de imagem e, havendo
   pessoas identificáveis, com a lista delas. O termo de autorização de
   uso de imagem é da pessoa, não da pasta: um registro NRO-MKT-006-N
   por pessoa, para divulgação em geral, válido em qualquer pasta por
   cinco anos. A pasta só emite termo para quem não tem. O upload
   renomeia cada arquivo no padrão "Nome AAAA-MM-DD NNN" e grava na
   pasta do OneDrive; as tags valem por arquivo ou por grupo. */

const DEFINE_PASTA =
  'Pasta de mídia: fotos e vídeos de um evento, de uma sessão de fotos, de uma gravação ou de outra captação. Arquivos renomeados no padrão "Nome AAAA-MM-DD NNN" e gravados no OneDrive, em Mídia/AAAA/AAAA-MM-DD Nome. Tags por arquivo ou por grupo de arquivos.';
const DEFINE_TIPO = 'Tipo da pasta: evento, sessão de fotos, gravação de vídeo ou outra captação. Classificação e busca; sem efeito no nome dos arquivos.';
const DEFINE_DIREITOS =
  'Direitos de imagem: autorização de uso da imagem de pessoas identificáveis (Código Civil, art. 20; LGPD). Uso e envio externo somente com termo válido de todas as pessoas identificáveis da pasta.';
const DEFINE_TERMO = `Termo de autorização de uso de imagem: registro controlado da série ${TERMO_IMAGEM.serie} (modelo Rev. ${TERMO_IMAGEM.revisao}, ${TERMO_IMAGEM.departamento}), um por pessoa, para divulgação em geral, sem vínculo com pasta, evento ou situação. Válido por ${VALIDADE_ANOS} anos a contar da assinatura, em qualquer pasta.`;
const DEFINE_RETRATADOS =
  'Pessoas identificáveis: rosto, voz, nome ou outro traço que permita reconhecer a pessoa. Situação de cada uma pelo cadastro de autorizações de imagem.';
const DEFINE_CADASTRO = `Autorizações de imagem: cadastro dos termos ${TERMO_IMAGEM.serie}-N, um por pessoa. Termo assinado: uso da imagem da pessoa em qualquer pasta, por ${VALIDADE_ANOS} anos, sem termo novo por evento.`;
const DEFINE_VIAS = 'Vias em branco: folhas sem nome, para pessoas não listadas. Nome da pessoa no registro da assinatura.';
const DEFINE_UPLOAD =
  'Upload: fotos e vídeos da pasta, por seleção ou arrastando os arquivos para a área. Renomeação automática no padrão da pasta, na ordem do upload, e gravação no OneDrive. Outros formatos: ignorados.';
const DEFINE_TAGS = 'Tag: palavra-chave de busca. Inclusão e remoção em grupo (arquivos selecionados) ou por arquivo. Filtro por tag na barra da lista.';
const DEFINE_ONEDRIVE = 'Pasta no OneDrive da NeuroDynamics: Mídia/AAAA/AAAA-MM-DD Nome. Nome dos arquivos: Nome AAAA-MM-DD NNN, na ordem de upload.';

/** As linhas de um campo de nomes: um por linha, sem repetição. */
const nomesDe = (texto: string) => pessoasDaLista(texto.split(/\r?\n/));

const erroDasFolhas = (n: number) => (n > MAXIMO_FOLHAS ? `Termos: máximo de ${MAXIMO_FOLHAS} folhas por emissão.` : null);

/** "Termo emitido: NRO-MKT-006-21." ou "Termos emitidos: NRO-MKT-006-21 a NRO-MKT-006-24." */
function avisoDeEmissao(termos: Array<{ codigo: string }>): string {
  if (termos.length === 1) return `Termo emitido: ${termos[0]!.codigo}.`;
  return `Termos emitidos: ${termos[0]!.codigo} a ${termos.at(-1)!.codigo}.`;
}

/* ------------------------------------------------------------------ */
/* lista                                                               */
/* ------------------------------------------------------------------ */

export function Pastas() {
  const q = usePastas();
  const navegar = useNavigate();
  const { nomeEspaco } = useEspacos();

  if (q.isPending) return <Carregando />;
  if (q.error) return <ErroTela erro={q.error} />;

  const pastas = q.data;
  const pendentes = pastas.filter(p => p.direitos.situacao === 'pendente').length;

  return (
    <>
      <Cabecalho
        eyebrow="Mídia"
        titulo="Pastas de mídia"
        dica={DEFINE_PASTA}
        meta={
          <span>
            {contar(pastas.length, 'pasta', 'pastas')}
            {pendentes ? `, ${pendentes} com autorização pendente` : ''}
          </span>
        }
        acoes={
          <>
            <Link className="btn ghost" to="/midia/autorizacoes">
              Autorizações de imagem
            </Link>
            <Link className="btn solid" to="/midia/nova">
              Nova pasta
            </Link>
          </>
        }
      />
      {pastas.length === 0 ? (
        <Vazio glyph={<FolderOpen className="ic" strokeWidth={1.4} />} titulo="Nenhuma pasta de mídia." />
      ) : (
        <div className="wrap borda">
          <table className="tabela trabalho fixa pastas">
            <caption className="sr">Pastas de mídia, {pastas.length}.</caption>
            <thead>
              <tr>
                <th scope="col">Código</th>
                <th scope="col">Pasta</th>
                <th scope="col">Data</th>
                <th scope="col">Arquivos</th>
                <th scope="col">Direitos de imagem</th>
              </tr>
            </thead>
            <tbody>
              {pastas.map(p => {
                const s = SITUACAO_DIREITOS[p.direitos.situacao];
                const fotos = p.arquivos.filter(a => a.tipo === 'foto').length;
                const total = p.arquivos.reduce((t, a) => t + a.bytes, 0);
                return (
                  <tr key={p.id} className="click" onClick={() => void navegar({ to: '/midia/$id', params: { id: p.id } })}>
                    <td>
                      <Link className="cod link" to="/midia/$id" params={{ id: p.id }} onClick={e => e.stopPropagation()}>
                        {p.id}
                      </Link>
                    </td>
                    <td>
                      <span className="t-tit">{p.nome}</span>
                      <span className="t-meta">
                        <span className="t-cod">{p.id}, </span>
                        {TIPOS_PASTA[p.tipo].rotulo}, {p.local}, {nomeEspaco(p.espaco)}
                      </span>
                      <span className="t-dir">
                        <PillDef tom={s.tom} define={s.define}>
                          {s.rotulo}
                        </PillDef>
                      </span>
                    </td>
                    <td>{data(p.data)}</td>
                    <td>
                      {contar(fotos, 'foto', 'fotos')}, {contar(p.arquivos.length - fotos, 'vídeo', 'vídeos')}
                      <span className="t-meta">{tamanhoArquivo(total)}</span>
                    </td>
                    <td>
                      <PillDef tom={s.tom} define={s.define}>
                        {s.rotulo}
                      </PillDef>
                      {p.direitos.pessoas && <span className="t-meta">{contar(p.direitos.retratados.length, 'pessoa', 'pessoas')}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* nova pasta                                                          */
/* ------------------------------------------------------------------ */

type Pessoas = 'sim' | 'nao';

export function NovaPasta() {
  const navegar = useNavigate();
  const agora = useAgora();
  const hoje = agora.slice(0, 10);
  const { data: espacos } = useEspacos();
  const cadastro = useAutorizacoes();
  const criar = useCriarPasta();
  const emitir = useEmitirTermos();
  const toast = useToast();
  const [tipo, setTipo] = useState<TipoPasta | undefined>(undefined);
  const [nome, setNome] = useState('');
  const [dataP, setDataP] = useState(hoje);
  const [local, setLocal] = useState('');
  const [espaco, setEspaco] = useState('comunicacao');
  const [pessoas, setPessoas] = useState<Pessoas | undefined>(undefined);
  const [declaracao, setDeclaracao] = useState(false);
  const [lista, setLista] = useState('');
  const [vias, setVias] = useState('0');
  const [tentou, setTentou] = useState(false);

  const nomePasta = nomeSeguro(nome);
  const erros = {
    tipo: !tipo ? 'Tipo da pasta obrigatório.' : null,
    nome: nomePasta.length < 4 ? 'Nome: mínimo de quatro caracteres.' : null,
    data: !/^\d{4}-\d{2}-\d{2}$/.test(dataP) ? 'Data obrigatória.' : diasEntre(hoje, dataP) > ANTECEDENCIA_MAXIMA ? `Data: no máximo ${ANTECEDENCIA_MAXIMA} dias após a data atual.` : null,
    local: !local.trim() ? 'Local obrigatório.' : null,
    pessoas: !pessoas ? 'Pessoas identificáveis: resposta obrigatória.' : null,
    declaracao: !declaracao ? 'Declaração obrigatória para abrir a pasta.' : null,
  };
  const valida = Object.values(erros).every(e => !e);
  const termos = cadastro.data ?? [];
  const nomes = pessoas === 'sim' ? nomesDe(lista).map(n => grafiaDoCadastro(n, termos)) : [];
  const aEmitir = nomes.filter(n => precisaDeTermo({ termo: termoDaPessoa(n, termos) }));
  const nVias = Math.max(0, Math.floor(Number(vias) || 0));
  const erroFolhas = erroDasFolhas(aEmitir.length + nVias);
  const ocupado = criar.isPending || emitir.isPending;
  const previa = nomePasta.length >= 4 && !erros.data;

  const novaPasta = () =>
    criar.mutateAsync({ tipo: tipo!, nome: nomePasta, data: dataP, local: local.trim(), espaco, pessoas: pessoas === 'sim', declaracao, retratados: nomes });

  const criarPasta = async () => {
    setTentou(true);
    if (!valida) return;
    try {
      const p = await novaPasta();
      toast(`Pasta criada: ${p.id}.`, 'ok');
      void navegar({ to: '/midia/$id', params: { id: p.id } });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha na criação da pasta.', 'erro');
    }
  };

  const gerarTermos = async () => {
    setTentou(true);
    if (!valida || erroFolhas || !(aEmitir.length + nVias)) return;
    let id: string | null = null;
    try {
      const p = await novaPasta();
      id = p.id;
      const r = await emitir.mutateAsync({ pessoas: aEmitir, vias: nVias });
      baixarArquivo(r.pdf, nomeDoTermo(r.termos));
      toast(`Pasta ${p.id} criada. ${avisoDeEmissao(r.termos)}`, 'ok');
      void navegar({ to: '/midia/$id', params: { id: p.id } });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha na emissão dos termos.', 'erro');
      if (id) void navegar({ to: '/midia/$id', params: { id } });
    }
  };

  const declaracaoTexto = pessoas === 'nao' ? DECLARACAO_SEM_PESSOAS : DECLARACAO_COM_PESSOAS;
  const exemplo = TIPOS_PASTA[tipo ?? 'evento'].exemplo;

  return (
    <>
      <Cabecalho
        voltar={
          <Link className="cab-voltar" to="/midia">
            <span className="s" aria-hidden="true">
              ←
            </span>
            Pastas de mídia
          </Link>
        }
        eyebrow="Mídia"
        titulo="Nova pasta de mídia"
        dica={DEFINE_PASTA}
      />
      <div className="fluxo-grade">
        <div className="fluxo-corpo">
          <h2>Pasta</h2>
          <div className="opcao">
            <div className="fld-rot">
              <span className="rotulo">Tipo</span>
              <Dica texto={DEFINE_TIPO} rotulo="Definição: tipo da pasta" />
            </div>
            <Segmented<TipoPasta> rotulo="Tipo da pasta" valor={tipo} opcoes={ORDEM_TIPOS.map(t => ({ chave: t, rotulo: TIPOS_PASTA[t].rotulo }))} aoMudar={setTipo} />
            {tentou && erros.tipo && <span className="mini erro-msg">{erros.tipo}</span>}
          </div>
          <Campo rotulo="Nome" dica="Nome: nome da pasta e base do nome dos arquivos. Mínimo de quatro caracteres; sem os caracteres \ / : * ? &quot; < > |." erro={tentou ? erros.nome : undefined}>
            {id => <input id={id} value={nome} maxLength={80} onChange={e => setNome(e.target.value)} placeholder={exemplo} />}
          </Campo>
          <div className="dois-campos">
            <Campo
              rotulo="Data"
              dica={`Data da captação (evento, sessão ou gravação): AAAA-MM-DD no nome dos arquivos. Até ${ANTECEDENCIA_MAXIMA} dias à frente, para abertura da pasta e emissão dos termos antes da captação.`}
              erro={tentou ? erros.data : undefined}
            >
              {id => <input id={id} type="date" value={dataP} onChange={e => setDataP(e.target.value)} />}
            </Campo>
            <Campo rotulo="Local" erro={tentou ? erros.local : undefined}>
              {id => <input id={id} value={local} maxLength={80} onChange={e => setLocal(e.target.value)} placeholder="LABBIO" />}
            </Campo>
          </div>
          <Campo rotulo="Espaço" dica="Espaço: projeto ou departamento dono da pasta.">
            {id => <Selecao id={id} valor={espaco} opcoes={(espacos ?? []).map(e => ({ valor: e.id, rotulo: e.nome }))} aoMudar={setEspaco} />}
          </Campo>
          <Spec
            className="previa-pasta"
            pares={[
              ['Pasta no OneDrive', previa ? <span className="mono quebra">{caminhoOneDrive(nomePasta, dataP)}</span> : <span className="quieto">Nome e data pendentes</span>],
              [
                'Nome dos arquivos',
                previa ? (
                  <span className="mono quebra">
                    {nomeDoArquivo(nomePasta, dataP, 1, 'IMG_0001.JPG')}, {nomeDoArquivo(nomePasta, dataP, 2, 'VID_0002.MOV')}
                  </span>
                ) : (
                  <span className="quieto">Nome e data pendentes</span>
                ),
              ],
            ]}
          />

          <h2>
            Direitos de imagem <Dica texto={DEFINE_DIREITOS} rotulo="Definição: direitos de imagem" />
          </h2>
          <div className="opcao">
            <div className="fld-rot">
              <span className="rotulo">Pessoas identificáveis nas imagens</span>
              <Dica texto="Pessoa identificável: rosto, voz, nome ou outro traço que permita reconhecer a pessoa." rotulo="Definição: pessoa identificável" />
            </div>
            <Segmented<Pessoas>
              rotulo="Pessoas identificáveis nas imagens"
              valor={pessoas}
              opcoes={[
                { chave: 'sim', rotulo: 'Sim' },
                { chave: 'nao', rotulo: 'Não' },
              ]}
              aoMudar={v => {
                setPessoas(v);
                setDeclaracao(false);
              }}
            />
            {tentou && erros.pessoas && <span className="mini erro-msg">{erros.pessoas}</span>}
          </div>
          {pessoas && (
            <div className="opcao">
              <label className="marcar declaracao">
                <input type="checkbox" checked={declaracao} onChange={e => setDeclaracao(e.target.checked)} />
                <span>{declaracaoTexto}</span>
              </label>
              {tentou && erros.declaracao && <span className="mini erro-msg">{erros.declaracao}</span>}
            </div>
          )}

          {pessoas === 'sim' && (
            <section className="bloco-termo" aria-label="Pessoas identificáveis e termos de autorização">
              <h3 className="sub-tit">
                Pessoas identificáveis <Dica texto={DEFINE_RETRATADOS} rotulo="Definição: pessoas identificáveis" />
              </h3>
              <Campo
                rotulo="Nomes (um por linha)"
                dica="Nome completo de cada pessoa identificável. Consulta ao cadastro de autorizações: pessoa com termo válido dispensa termo novo."
                nota={nomes.length ? `${contar(nomes.length, 'pessoa', 'pessoas')}.` : 'Lista vazia: autorização pendente até a inclusão das pessoas.'}
              >
                {id => <textarea id={id} rows={5} value={lista} onChange={e => setLista(e.target.value)} placeholder={'Ana Souza\nBruno Carvalho'} />}
              </Campo>
              {nomes.length > 0 && <SituacaoDasPessoas nomes={nomes} termos={termos} carregando={cadastro.isPending} />}

              <h3 className="sub-tit">
                Termos de autorização de uso de imagem <Dica texto={DEFINE_TERMO} rotulo="Definição: termo de autorização" />
              </h3>
              <p className="peq">
                {aEmitir.length
                  ? `Termos a emitir: ${aEmitir.length}, para ${aEmitir.join(', ')}.`
                  : nomes.length
                    ? 'Nenhum termo a emitir para as pessoas listadas.'
                    : 'Termos a emitir: somente vias em branco.'}
              </p>
              <Campo rotulo="Vias em branco" dica={DEFINE_VIAS} erro={tentou ? (erroFolhas ?? undefined) : undefined}>
                {id => <input id={id} type="number" min={0} max={MAXIMO_FOLHAS} inputMode="numeric" value={vias} onChange={e => setVias(e.target.value)} className="curto" />}
              </Campo>
              <div className="linha-acao">
                <Botao onClick={() => void gerarTermos()} disabled={ocupado || !(aEmitir.length + nVias)}>
                  {emitir.isPending ? 'Emitindo termos...' : 'Gerar termos de autorização'}
                </Botao>
              </div>
              <p className="peq quieto">Criação da pasta e emissão de um registro {TERMO_IMAGEM.serie}-N por folha, com download do PDF. Pessoa com termo válido ou aguardando assinatura: sem termo novo.</p>
            </section>
          )}

          <div className="linha-acao">
            <Botao variante="solid" onClick={() => void criarPasta()} disabled={ocupado}>
              {criar.isPending && !emitir.isPending ? 'Criando...' : 'Criar pasta'}
            </Botao>
          </div>
        </div>

        <aside className="ajuda" aria-label="Fluxo da pasta de mídia">
          <Cartao titulo="Fluxo da pasta" dica={DEFINE_PASTA}>
            <ol className="depois">
              <li data-n="01">
                <span>Pasta: tipo, nome, data, local e declaração de direitos de imagem.</span>
              </li>
              <li data-n="02">
                <span>Pessoas identificáveis: consulta ao cadastro de autorizações.</span>
              </li>
              <li data-n="03">
                <span>Termo {TERMO_IMAGEM.serie}-N: somente para quem não tem termo válido.</span>
              </li>
              <li data-n="04">
                <span>Upload: renomeação e gravação no OneDrive.</span>
              </li>
              <li data-n="05">
                <span>Tags: por arquivo ou por grupo.</span>
              </li>
              <li data-n="06">
                <span>Assinatura registrada: uso liberado, nesta e em outras pastas.</span>
              </li>
            </ol>
          </Cartao>
          <Cartao titulo="Um termo por pessoa" dica={DEFINE_CADASTRO}>
            <p className="peq">
              Termo assinado vale {VALIDADE_ANOS} anos, em qualquer pasta, para divulgação em geral. Situação de cada pessoa no{' '}
              <Link className="link" to="/midia/autorizacoes">
                cadastro de autorizações
              </Link>
              .
            </p>
          </Cartao>
        </aside>
      </div>
    </>
  );
}

/** A situação de cada nome no cadastro, enquanto se digita a lista. */
function SituacaoDasPessoas({ nomes, termos, carregando }: { nomes: string[]; termos: AutorizacaoImagem[]; carregando?: boolean }) {
  return (
    <ul className="pessoas-cadastro" aria-label="Situação das pessoas no cadastro de autorizações">
      {nomes.map(nome => {
        const t = termoDaPessoa(nome, termos);
        return (
          <li key={chavePessoa(nome)}>
            <span className="r-nome">{nome}</span>
            {carregando ? <span className="peq quieto">Consultando...</span> : <PillTermo termo={t} />}
            {t && <span className="r-meta mono">{t.codigo}</span>}
            {t?.validaAte && t.situacao !== 'revogada' && <span className="r-meta">até {data(t.validaAte)}</span>}
          </li>
        );
      })}
    </ul>
  );
}

function PillTermo({ termo }: { termo?: Pick<TermoDaPessoa, 'situacao'> | undefined }) {
  const s = termo ? SITUACAO_TERMO[termo.situacao] : SEM_TERMO;
  return (
    <PillDef tom={s.tom} define={s.define}>
      {s.rotulo}
    </PillDef>
  );
}

/* ------------------------------------------------------------------ */
/* a pasta                                                             */
/* ------------------------------------------------------------------ */

const rotaPasta = getRouteApi('/midia/$id');

function VoltarPastas() {
  return (
    <Link className="cab-voltar" to="/midia">
      <span className="s" aria-hidden="true">
        ←
      </span>
      Pastas de mídia
    </Link>
  );
}

/** "sem termo", "aguardando assinatura", "autorização vencida"... */
const rotuloDa = (r: Retratado) => (r.termo ? SITUACAO_TERMO[r.termo.situacao].rotulo : SEM_TERMO.rotulo).toLowerCase();

export function Pasta() {
  const { id } = rotaPasta.useParams();
  const q = usePasta(id);
  const { nomeEspaco } = useEspacos();
  const { nome } = useNomes();

  if (q.isPending) return <Carregando />;
  if (q.error)
    return (
      <>
        <Cabecalho voltar={<VoltarPastas />} titulo={id} />
        <ErroTela
          erro={q.error}
          acao={
            <Link className="btn ghost" to="/midia">
              Pastas de mídia
            </Link>
          }
        />
      </>
    );

  const p = q.data;
  const d = p.direitos;
  const s = SITUACAO_DIREITOS[d.situacao];
  const fotos = p.arquivos.filter(a => a.tipo === 'foto').length;
  const total = p.arquivos.reduce((t, a) => t + a.bytes, 0);
  const semValido = d.retratados.filter(r => !(r.termo && SITUACAO_TERMO[r.termo.situacao].uso));
  const aVencer = d.retratados.filter(r => r.termo?.situacao === 'a-vencer');

  return (
    <>
      <Cabecalho
        voltar={<VoltarPastas />}
        eyebrow={TIPOS_PASTA[p.tipo].rotulo}
        titulo={p.nome}
        dica={DEFINE_PASTA}
        meta={
          <>
            <Codigo>{p.id}</Codigo>
            <PillDef tom={s.tom} define={s.define}>
              {s.rotulo}
            </PillDef>
            <span>{data(p.data)}</span>
            <span>{p.local}</span>
            <span>{nomeEspaco(p.espaco)}</span>
          </>
        }
      />
      <div className="avisos-topo">
        {d.situacao === 'pendente' && (
          <Alerta tom="critical" titulo="Autorização pendente: uso e envio externo bloqueados">
            {d.retratados.length ? `Sem termo válido: ${semValido.map(r => `${r.nome} (${rotuloDa(r)})`).join('; ')}.` : 'Pessoas identificáveis não listadas.'}
          </Alerta>
        )}
        {aVencer.length > 0 && (
          <Alerta tom="caution" titulo={`Autorização a vencer: ${contar(aVencer.length, 'pessoa', 'pessoas')}`}>
            {aVencer.map(r => `${r.nome}, até ${data(r.termo?.validaAte)}`).join('; ')}. Após o vencimento, uso condicionado a termo novo.
          </Alerta>
        )}
      </div>
      <div className="pasta-grade">
        <div className="coluna">
          <Envio pasta={p} />
          <Arquivos pasta={p} />
        </div>
        <div className="coluna">
          <Direitos pasta={p} />
          <Cartao titulo="OneDrive" dica={DEFINE_ONEDRIVE}>
            <Spec
              pares={[
                ['Pasta', <span className="mono quebra">{p.onedrive}</span>],
                ['Arquivos', `${contar(fotos, 'foto', 'fotos')}, ${contar(p.arquivos.length - fotos, 'vídeo', 'vídeos')}`],
                ['Tamanho', tamanhoArquivo(total)],
                ['Criação', `${nome(p.criadaPor)}, ${dataHora(p.criadaEm)}`],
              ]}
            />
          </Cartao>
        </div>
      </div>
    </>
  );
}

/* ---------- upload ---------- */

type NaFila = ArquivoEnviado & { chave: string };

/** A miniatura de uma foto: 160 px no lado maior, em JPEG. Sem decodificador (HEIC, RAW), nenhuma. */
async function miniaturaDe(f: File, lado = 160): Promise<string | undefined> {
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, lado / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k));
    const h = Math.max(1, Math.round(bmp.height * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    return c.toDataURL('image/jpeg', 0.72);
  } catch {
    return undefined;
  }
}

let contadorFila = 0;

function Envio({ pasta }: { pasta: PastaMidia }) {
  const enviar = useEnviarArquivos(pasta.id);
  const toast = useToast();
  const [fila, setFila] = useState<NaFila[]>([]);
  const [ignorados, setIgnorados] = useState<string[]>([]);
  const [lendo, setLendo] = useState(0);
  const [sobre, setSobre] = useState(false);
  const base = ultimaSequencia(pasta.arquivos);

  const adicionar = async (lista: FileList | File[]) => {
    const arquivos = Array.from(lista);
    const aceitos = arquivos.filter(f => tipoDoArquivo(f.name, f.type));
    setIgnorados(arquivos.filter(f => !tipoDoArquivo(f.name, f.type)).map(f => f.name));
    setLendo(n => n + aceitos.length);
    // uma por vez: decodificar dezenas de fotos juntas esgota a memória do celular
    for (const f of aceitos) {
      const tipo = tipoDoArquivo(f.name, f.type)!;
      const miniatura = tipo === 'foto' ? await miniaturaDe(f) : undefined;
      setFila(xs => [...xs, { chave: `f${++contadorFila}`, original: f.name, tipo, bytes: f.size, ...(miniatura ? { miniatura } : {}) }]);
      setLendo(n => n - 1);
    }
  };

  const soltar = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setSobre(false);
    if (e.dataTransfer.files.length) void adicionar(e.dataTransfer.files);
  };

  const confirmar = async () => {
    try {
      await enviar.mutateAsync(fila.map(({ chave: _, ...a }) => a));
      toast(`${contar(fila.length, 'arquivo gravado', 'arquivos gravados')}: ${pasta.onedrive}.`, 'ok');
      setFila([]);
      setIgnorados([]);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha no upload.', 'erro');
    }
  };

  return (
    <Cartao titulo="Upload" dica={DEFINE_UPLOAD}>
      <label
        className={cx('dropzone', sobre && 'sobre')}
        onDragOver={e => {
          e.preventDefault();
          setSobre(true);
        }}
        onDragLeave={() => setSobre(false)}
        onDrop={soltar}
      >
        <input
          type="file"
          multiple
          accept="image/*,video/*,.heic,.heif,.dng,.cr2,.nef,.arw,.mts"
          className="sr"
          onChange={e => {
            if (e.target.files?.length) void adicionar(e.target.files);
            e.target.value = '';
          }}
        />
        <Upload className="ic" strokeWidth={1.4} aria-hidden />
        <span className="dz-tit">Fotos e vídeos</span>
        <span className="btn ghost mini" aria-hidden="true">
          Selecionar arquivos
        </span>
      </label>

      {ignorados.length > 0 && (
        <Alerta tom="caution" titulo={`${contar(ignorados.length, 'arquivo ignorado', 'arquivos ignorados')}: formato fora de foto e vídeo`}>
          {ignorados.join(', ')}
        </Alerta>
      )}

      {(fila.length > 0 || lendo > 0) && (
        <div className="fila">
          <div className="fila-topo">
            <span className="rotulo">
              Renomeação <Dica texto={`Renomeação: nome original para o padrão da pasta, a partir da sequência ${String(base + 1).padStart(3, '0')}.`} rotulo="Definição: renomeação" />
            </span>
            <span className="peq quieto">
              {contar(fila.length, 'arquivo', 'arquivos')}, {tamanhoArquivo(fila.reduce((t, a) => t + a.bytes, 0))}
              {lendo > 0 ? `. Leitura: ${lendo}` : ''}
            </span>
          </div>
          <div className="tabela-rolagem">
            <table className="renomeia">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr">Miniatura</span>
                  </th>
                  <th scope="col">Original</th>
                  <th scope="col">Nome no OneDrive</th>
                  <th scope="col">Tamanho</th>
                  <th scope="col">
                    <span className="sr">Remover</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {fila.map((a, i) => (
                  <tr key={a.chave}>
                    <td className="rn-mini">{a.miniatura ? <img src={a.miniatura} alt="" /> : a.tipo === 'video' ? <Film className="ic" strokeWidth={1.4} aria-hidden /> : <ImageIcon className="ic" strokeWidth={1.4} aria-hidden />}</td>
                    <td className="rn-de">{a.original}</td>
                    <td className="rn-para">{nomeDoArquivo(pasta.nome, pasta.data, base + i + 1, a.original)}</td>
                    <td className="rn-tam">{tamanhoArquivo(a.bytes)}</td>
                    <td>
                      <button type="button" className="icbtn" aria-label={`Remover ${a.original} do upload`} onClick={() => setFila(xs => xs.filter(x => x.chave !== a.chave))}>
                        <X className="ic" strokeWidth={1.8} aria-hidden />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="linha-acao">
            <Botao variante="solid" onClick={() => void confirmar()} disabled={!fila.length || lendo > 0 || enviar.isPending}>
              {enviar.isPending ? 'Gravando...' : `Gravar ${contar(fila.length, 'arquivo', 'arquivos')} no OneDrive`}
            </Botao>
            <Botao
              onClick={() => {
                setFila([]);
                setIgnorados([]);
              }}
              disabled={enviar.isPending}
            >
              Limpar
            </Botao>
          </div>
        </div>
      )}
    </Cartao>
  );
}

/* ---------- arquivos e tags ---------- */

function Arquivos({ pasta }: { pasta: PastaMidia }) {
  const etiquetar = useEtiquetar(pasta.id);
  const toast = useToast();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [filtro, setFiltro] = useState<string | null>(null);
  const [nova, setNova] = useState('');

  // a seleção acompanha a pasta: some o que deixou de existir
  useEffect(() => {
    setSel(s => {
      const ids = new Set(pasta.arquivos.map(a => a.id));
      const resto = [...s].filter(x => ids.has(x));
      return resto.length === s.size ? s : new Set(resto);
    });
  }, [pasta.arquivos]);

  const tags = tagsDa(pasta);
  const filtroValido = filtro && tags.some(t => t.tag === filtro) ? filtro : null;
  const visiveis = filtroValido ? pasta.arquivos.filter(a => a.tags.includes(filtroValido)) : pasta.arquivos;
  const selecionados = pasta.arquivos.filter(a => sel.has(a.id));
  const tagsSel = tagsDa({ arquivos: selecionados });
  const todos = visiveis.length > 0 && visiveis.every(a => sel.has(a.id));

  const aplicar = async (m: { incluir?: string[]; remover?: string[] }, arquivos: string[]) => {
    try {
      await etiquetar.mutateAsync({ arquivos, ...m });
      const n = arquivos.length;
      if (m.incluir?.length) toast(`Tag "${m.incluir.join(', ')}": ${contar(n, 'arquivo', 'arquivos')}.`, 'ok');
      else if (m.remover?.length) toast(`Tag "${m.remover.join(', ')}" removida: ${contar(n, 'arquivo', 'arquivos')}.`, 'info');
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha na atualização das tags.', 'erro');
      return false;
    }
  };

  const incluirNaSelecao = async () => {
    const t = nova.trim();
    if (!t || !sel.size) return;
    if (await aplicar({ incluir: [t] }, [...sel])) setNova('');
  };

  const alternar = (id: string) =>
    setSel(s => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  if (!pasta.arquivos.length)
    return (
      <Cartao titulo="Arquivos" dica={DEFINE_TAGS}>
        <Vazio glyph={<ImageIcon className="ic" strokeWidth={1.4} />} titulo="Nenhum arquivo na pasta." />
      </Cartao>
    );

  return (
    <Cartao titulo="Arquivos" dica={DEFINE_TAGS} acao={<span className="peq quieto">{contar(pasta.arquivos.length, 'arquivo', 'arquivos')}</span>}>
      {tags.length > 0 && (
        <div className="filtro-tags" role="group" aria-label="Filtro por tag">
          <button type="button" className={cx('chip', !filtroValido && 'on')} aria-pressed={!filtroValido} onClick={() => setFiltro(null)}>
            Todas <span className="n">{pasta.arquivos.length}</span>
          </button>
          {tags.map(t => (
            <button key={t.tag} type="button" className={cx('chip', filtroValido === t.tag && 'on')} aria-pressed={filtroValido === t.tag} onClick={() => setFiltro(filtroValido === t.tag ? null : t.tag)}>
              {t.tag} <span className="n">{t.n}</span>
            </button>
          ))}
        </div>
      )}

      <div className={cx('barra-selecao', sel.size > 0 && 'ativa')} aria-label="Seleção">
        <label className="marcar">
          <input
            type="checkbox"
            checked={todos}
            ref={el => {
              if (el) el.indeterminate = !todos && visiveis.some(a => sel.has(a.id));
            }}
            onChange={() =>
              setSel(s => {
                const n = new Set(s);
                if (todos) visiveis.forEach(a => n.delete(a.id));
                else visiveis.forEach(a => n.add(a.id));
                return n;
              })
            }
          />
          <span>{sel.size ? `${contar(sel.size, 'arquivo selecionado', 'arquivos selecionados')}` : 'Selecionar todos'}</span>
        </label>
        {sel.size > 0 && (
          <>
            <span className="incluir-tag">
              <label className="sr" htmlFor="tag-grupo">
                Tag para os arquivos selecionados
              </label>
              <input
                id="tag-grupo"
                value={nova}
                maxLength={40}
                placeholder="Tag"
                list="tags-da-pasta"
                onChange={e => setNova(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && void incluirNaSelecao()}
              />
              <Botao mini variante="solid" onClick={() => void incluirNaSelecao()} disabled={!nova.trim() || etiquetar.isPending}>
                Incluir tag
              </Botao>
            </span>
            {tagsSel.length > 0 && (
              <span className="tags-sel" aria-label="Tags da seleção">
                {tagsSel.map(t => (
                  <span className="tag" key={t.tag}>
                    {t.tag}
                    <span className="tag-n">{t.n}</span>
                    <button type="button" aria-label={`Remover a tag ${t.tag} dos arquivos selecionados`} onClick={() => void aplicar({ remover: [t.tag] }, selecionados.map(a => a.id))}>
                      <X className="ic" strokeWidth={2} aria-hidden />
                    </button>
                  </span>
                ))}
              </span>
            )}
            <Botao mini onClick={() => setSel(new Set())}>
              Limpar seleção
            </Botao>
          </>
        )}
      </div>
      <datalist id="tags-da-pasta">
        {tags.map(t => (
          <option key={t.tag} value={t.tag} />
        ))}
      </datalist>

      <ul className="grade-arq" aria-label={`Arquivos de ${pasta.nome}`}>
        {visiveis.map(a => (
          <TileArquivo key={a.id} a={a} sel={sel.has(a.id)} aoAlternar={() => alternar(a.id)} aplicar={aplicar} ocupado={etiquetar.isPending} />
        ))}
      </ul>
    </Cartao>
  );
}

function TileArquivo({
  a,
  sel,
  aoAlternar,
  aplicar,
  ocupado,
}: {
  a: ArquivoMidia;
  sel: boolean;
  aoAlternar: () => void;
  aplicar: (m: { incluir?: string[]; remover?: string[] }, arquivos: string[]) => Promise<boolean>;
  ocupado: boolean;
}) {
  const [editando, setEditando] = useState(false);
  const [tag, setTag] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editando) campo.current?.focus();
  }, [editando]);

  const incluir = async () => {
    const t = tag.trim();
    if (!t) return setEditando(false);
    if (await aplicar({ incluir: [t] }, [a.id])) {
      setTag('');
      setEditando(false);
    }
  };
  const tecla = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') void incluir();
    if (e.key === 'Escape') {
      setTag('');
      setEditando(false);
    }
  };

  return (
    <li className={cx('arq', sel && 'sel')}>
      <label className="arq-marca">
        <input type="checkbox" checked={sel} onChange={aoAlternar} aria-label={`Selecionar ${a.nome}`} />
      </label>
      <span className={cx('quadro-midia', `f-${familiaDe(a)}`)} onClick={aoAlternar} aria-hidden="true">
        {a.miniatura ? <img src={a.miniatura} alt="" /> : a.tipo === 'video' ? <Film strokeWidth={1.4} /> : <ImageIcon strokeWidth={1.4} />}
        {a.tipo === 'video' && <span className="arq-tipo">Vídeo</span>}
      </span>
      <span className="arq-corpo">
        <NomeArquivo nome={a.nome} />
        <span className="arq-orig" title={`Original: ${a.original}`}>
          {a.original}, {tamanhoArquivo(a.bytes)}
        </span>
        <span className="arq-tags">
          {a.tags.map(t => (
            <span className="tag" key={t}>
              {t}
              <button type="button" aria-label={`Remover a tag ${t} de ${a.nome}`} onClick={() => void aplicar({ remover: [t] }, [a.id])} disabled={ocupado}>
                <X className="ic" strokeWidth={2} aria-hidden />
              </button>
            </span>
          ))}
          {editando ? (
            <input
              ref={campo}
              className="tag-campo"
              value={tag}
              maxLength={40}
              list="tags-da-pasta"
              aria-label={`Tag para ${a.nome}`}
              onChange={e => setTag(e.target.value)}
              onKeyDown={tecla}
              onBlur={() => void incluir()}
            />
          ) : (
            <button type="button" className="tag-mais" aria-label={`Incluir tag em ${a.nome}`} onClick={() => setEditando(true)}>
              <Plus className="ic" strokeWidth={2} aria-hidden />
              Tag
            </button>
          )}
        </span>
      </span>
    </li>
  );
}

/** O nome no padrão da pasta: o nome da pasta cede espaço; a data e a sequência, não. */
function NomeArquivo({ nome }: { nome: string }) {
  const m = / (\d{4}-\d{2}-\d{2} \d{3,}(?:\.[a-z0-9]{1,5})?)$/i.exec(nome);
  return (
    <span className="arq-nome" title={nome}>
      <span className="ini">{m ? nome.slice(0, m.index) : nome}</span>
      {m && <span className="fim">&nbsp;{m[1]}</span>}
    </span>
  );
}

/* ---------- direitos de imagem da pasta ---------- */

function Direitos({ pasta }: { pasta: PastaMidia }) {
  const d = pasta.direitos;
  const s = SITUACAO_DIREITOS[d.situacao];
  const { nome } = useNomes();
  const definir = useDefinirRetratados(pasta.id);
  const emitir = useEmitirTermos();
  const termo = useBaixarTermo();
  const toast = useToast();
  const [nova, setNova] = useState('');
  const [vias, setVias] = useState('0');
  const [assinar, setAssinar] = useState<{ codigo: string; pessoa: string } | null>(null);

  const aEmitir = d.retratados.filter(precisaDeTermo).map(r => r.nome);
  const nVias = Math.max(0, Math.floor(Number(vias) || 0));
  const erroFolhas = erroDasFolhas(aEmitir.length + nVias);
  const nomes = d.retratados.map(r => r.nome);

  const incluir = async () => {
    const n = nomePessoa(nova);
    if (!n) return;
    if (n.length < 3) return toast('Nome: mínimo de três caracteres.', 'erro');
    if (nomes.some(x => chavePessoa(x) === chavePessoa(n))) return toast(`${n}: pessoa já listada na pasta.`, 'info');
    try {
      const p = await definir.mutateAsync([...nomes, n]);
      toast(`Pessoa incluída: ${p.direitos.retratados.find(r => chavePessoa(r.nome) === chavePessoa(n))?.nome ?? n}.`, 'ok');
      setNova('');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha na inclusão da pessoa.', 'erro');
    }
  };

  const remover = async (n: string) => {
    try {
      await definir.mutateAsync(nomes.filter(x => x !== n));
      toast(`Pessoa removida da pasta: ${n}.`, 'info');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha na remoção da pessoa.', 'erro');
    }
  };

  const gerar = async () => {
    if (erroFolhas || !(aEmitir.length + nVias)) return;
    try {
      const r = await emitir.mutateAsync({ pessoas: aEmitir, vias: nVias });
      baixarArquivo(r.pdf, nomeDoTermo(r.termos));
      toast(avisoDeEmissao(r.termos), 'ok');
      setVias('0');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha na emissão dos termos.', 'erro');
    }
  };

  return (
    <Cartao titulo="Direitos de imagem" dica={DEFINE_DIREITOS}>
      <div className="situacao-direitos">
        <PillDef tom={s.tom} define={s.define}>
          {s.rotulo}
        </PillDef>
        <span className="peq quieto">{s.uso ? 'Uso liberado.' : 'Uso e envio externo bloqueados.'}</span>
      </div>
      <Spec
        pares={[
          ['Pessoas identificáveis', d.pessoas ? contar(d.retratados.length, 'pessoa listada', 'pessoas listadas') : 'Não'],
          [
            'Declaração',
            <>
              {nome(d.declaracao.pessoa)}, {dataHora(d.declaracao.em)} <Dica texto={d.declaracao.texto} rotulo="Texto da declaração" />
            </>,
          ],
        ]}
      />

      {d.pessoas && (
        <>
          <h3 className="sub-tit">
            Pessoas identificáveis <Dica texto={DEFINE_RETRATADOS} rotulo="Definição: pessoas identificáveis" />
          </h3>
          {d.retratados.length ? (
            <ul className="retratados" aria-label="Pessoas identificáveis da pasta">
              {d.retratados.map(r => (
                <li key={chavePessoa(r.nome)}>
                  <span className="r-nome">{r.nome}</span>
                  <button type="button" className="icbtn sm r-tirar" aria-label={`Remover ${r.nome} da pasta`} onClick={() => void remover(r.nome)} disabled={definir.isPending}>
                    <X className="ic" strokeWidth={1.8} aria-hidden />
                  </button>
                  <span className="r-sit">
                    <PillTermo termo={r.termo} />
                    {r.termo && (
                      <Link className="link mono r-meta" to="/midia/autorizacoes" search={{ q: r.termo.codigo }}>
                        {r.termo.codigo}
                      </Link>
                    )}
                    {r.termo?.validaAte && r.termo.situacao !== 'revogada' && <span className="r-meta">até {data(r.termo.validaAte)}</span>}
                  </span>
                  {r.termo?.situacao === 'aguardando' && (
                    <span className="r-acoes">
                      <Botao mini onClick={() => setAssinar({ codigo: r.termo!.codigo, pessoa: r.nome })}>
                        Registrar assinatura
                      </Botao>
                      <Botao mini onClick={() => void termo.baixar({ codigo: r.termo!.codigo, pessoa: r.nome })} disabled={termo.ocupado}>
                        Baixar termo
                      </Botao>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="peq quieto">Nenhuma pessoa listada: autorização pendente.</p>
          )}
          <div className="incluir-pessoa">
            <label className="sr" htmlFor="incluir-pessoa">
              Pessoa identificável
            </label>
            <input id="incluir-pessoa" value={nova} maxLength={80} placeholder="Nome completo" onChange={e => setNova(e.target.value)} onKeyDown={e => e.key === 'Enter' && void incluir()} />
            <Botao mini onClick={() => void incluir()} disabled={!nova.trim() || definir.isPending}>
              Incluir pessoa
            </Botao>
          </div>

          <section className="bloco-termo" aria-label="Termos de autorização de uso de imagem">
            <h3 className="sub-tit">
              Termos de autorização <Dica texto={DEFINE_TERMO} rotulo="Definição: termo de autorização" />
            </h3>
            <p className="peq">{aEmitir.length ? `Termos a emitir: ${aEmitir.length}, para ${aEmitir.join(', ')}.` : 'Nenhum termo a emitir para as pessoas listadas.'}</p>
            <Campo rotulo="Vias em branco" dica={DEFINE_VIAS} erro={erroFolhas ?? undefined}>
              {id => <input id={id} type="number" min={0} max={MAXIMO_FOLHAS} inputMode="numeric" value={vias} onChange={e => setVias(e.target.value)} className="curto" />}
            </Campo>
            <div className="linha-acao">
              <Botao variante={aEmitir.length ? 'solid' : 'ghost'} onClick={() => void gerar()} disabled={emitir.isPending || !(aEmitir.length + nVias) || !!erroFolhas}>
                {emitir.isPending ? 'Emitindo termos...' : 'Gerar termos de autorização'}
              </Botao>
            </div>
            <p className="peq quieto">
              Um registro {TERMO_IMAGEM.serie}-N por pessoa, válido em qualquer pasta. Cadastro completo em{' '}
              <Link className="link" to="/midia/autorizacoes">
                Autorizações de imagem
              </Link>
              .
            </p>
          </section>
        </>
      )}
      <DialogoAssinatura termo={assinar} aoFechar={() => setAssinar(null)} />
    </Cartao>
  );
}

/* ------------------------------------------------------------------ */
/* autorizações de imagem: o cadastro dos termos                       */
/* ------------------------------------------------------------------ */

const rotaCadastro = getRouteApi('/midia/autorizacoes');

const ORDEM_SITUACOES: SituacaoTermo[] = ['aguardando', 'valida', 'a-vencer', 'vencida', 'revogada'];

export function Autorizacoes() {
  const busca = rotaCadastro.useSearch();
  const q = useAutorizacoes();
  const termo = useBaixarTermo();
  const [texto, setTexto] = useState(busca.q ?? '');
  const [filtro, setFiltro] = useState<SituacaoTermo | null>(null);
  const [assinar, setAssinar] = useState<AutorizacaoImagem | null>(null);
  const [revogar, setRevogar] = useState<AutorizacaoImagem | null>(null);
  const [emitindo, setEmitindo] = useState(false);
  useEffect(() => setTexto(busca.q ?? ''), [busca.q]);

  const termos = useMemo(() => q.data ?? [], [q.data]);
  const k = chavePessoa(texto);
  const achados = termos.filter(t => !k || t.codigo.toLowerCase().includes(k) || (!!t.pessoa && chavePessoa(t.pessoa).includes(k)));
  const visiveis = filtro ? achados.filter(t => t.situacao === filtro) : achados;

  if (q.isPending) return <Carregando />;
  if (q.error) return <ErroTela erro={q.error} />;

  const validas = termos.filter(t => SITUACAO_TERMO[t.situacao].uso).length;
  const aguardando = termos.filter(t => t.situacao === 'aguardando').length;

  return (
    <>
      <Cabecalho
        eyebrow="Mídia"
        titulo="Autorizações de imagem"
        dica={DEFINE_CADASTRO}
        meta={
          <span>
            {contar(termos.length, 'termo', 'termos')}, {validas} com autorização em vigor, {aguardando} aguardando assinatura
          </span>
        }
        acoes={
          <>
            <Link className="btn ghost" to="/midia">
              Pastas de mídia
            </Link>
            <Botao variante="solid" onClick={() => setEmitindo(true)}>
              Emitir termos
            </Botao>
          </>
        }
      />
      <div className="coluna">
        <div className="ferramentas">
          <div className="fld busca">
            <label htmlFor="termos-busca">Busca</label>
            <input id="termos-busca" type="search" autoComplete="off" placeholder="Pessoa ou termo" value={texto} onChange={e => setTexto(e.target.value)} />
          </div>
        </div>
        <div className="filtro-tags" role="group" aria-label="Filtro por situação">
          <button type="button" className={cx('chip', !filtro && 'on')} aria-pressed={!filtro} onClick={() => setFiltro(null)}>
            Todas <span className="n">{achados.length}</span>
          </button>
          {ORDEM_SITUACOES.map(s => (
            <button key={s} type="button" className={cx('chip', filtro === s && 'on')} aria-pressed={filtro === s} onClick={() => setFiltro(filtro === s ? null : s)}>
              {SITUACAO_TERMO[s].rotulo} <span className="n">{achados.filter(t => t.situacao === s).length}</span>
            </button>
          ))}
        </div>
        {visiveis.length === 0 ? (
          <Vazio glyph={<UserRoundCheck className="ic" strokeWidth={1.4} />} titulo="Nenhum termo nesta busca." />
        ) : (
          <div className="wrap borda">
            <table className="tabela trabalho fixa termos">
              <caption className="sr">Termos de autorização de uso de imagem, {visiveis.length}.</caption>
              <thead>
                <tr>
                  <th scope="col">Termo</th>
                  <th scope="col">Pessoa</th>
                  <th scope="col">Assinatura</th>
                  <th scope="col">Situação</th>
                  <th scope="col">
                    <span className="sr">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map(t => {
                  const s = SITUACAO_TERMO[t.situacao];
                  const pill = (
                    <PillDef tom={s.tom} define={s.define}>
                      {s.rotulo}
                    </PillDef>
                  );
                  return (
                    <tr key={t.codigo}>
                      <td>
                        <span className="cod">{t.codigo}</span>
                        <span className="t-meta">emissão {data(t.emitidaEm)}</span>
                      </td>
                      <td>
                        <span className="t-tit">{t.pessoa ?? <span className="quieto">Via em branco</span>}</span>
                        <span className="t-meta">
                          <span className="t-cod">{t.codigo}, </span>
                          {t.pastas.length
                            ? t.pastas.map((id, i) => (
                                <span key={id}>
                                  {i > 0 && ', '}
                                  <Link className="link mono" to="/midia/$id" params={{ id }}>
                                    {id}
                                  </Link>
                                </span>
                              ))
                            : t.pessoa
                              ? 'sem pasta'
                              : 'nome no registro da assinatura'}
                        </span>
                        <span className="t-dir">
                          {pill}
                          {t.validaAte && !t.revogacao && <span className="r-meta">até {data(t.validaAte)}</span>}
                        </span>
                      </td>
                      <td>
                        {t.assinatura ? data(t.assinatura.data) : <span className="quieto">Sem registro</span>}
                        {t.revogacao ? (
                          <span className="t-meta">revogada em {data(t.revogacao.data)}</span>
                        ) : (
                          t.validaAte && <span className="t-meta">até {data(t.validaAte)}</span>
                        )}
                      </td>
                      <td>{pill}</td>
                      <td>
                        <span className="t-acoes">
                          {t.situacao === 'aguardando' && (
                            <>
                              <Botao mini aria-label={`Registrar assinatura: ${t.codigo}`} onClick={() => setAssinar(t)}>
                                Registrar assinatura
                              </Botao>
                              <Botao mini aria-label={`Baixar ${t.codigo}`} onClick={() => void termo.baixar(t)} disabled={termo.ocupado}>
                                Baixar
                              </Botao>
                            </>
                          )}
                          {(t.situacao === 'valida' || t.situacao === 'a-vencer') && (
                            <button type="button" className="link" aria-label={`Revogar ${t.codigo}, ${t.pessoa ?? ''}`} onClick={() => setRevogar(t)}>
                              Revogar
                            </button>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <DialogoEmissao aberto={emitindo} aoFechar={() => setEmitindo(false)} termos={termos} />
      <DialogoAssinatura termo={assinar} aoFechar={() => setAssinar(null)} />
      <DialogoRevogacao termo={revogar} aoFechar={() => setRevogar(null)} />
    </>
  );
}

/** A emissão pelo cadastro: pessoas sem termo, termos vencidos ou a vencer, revogações com pedido novo. */
function DialogoEmissao({ aberto, aoFechar, termos }: { aberto: boolean; aoFechar: () => void; termos: AutorizacaoImagem[] }) {
  const emitir = useEmitirTermos();
  const toast = useToast();
  const [lista, setLista] = useState('');
  const [vias, setVias] = useState('0');
  const [tentou, setTentou] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    setLista('');
    setVias('0');
    setTentou(false);
  }, [aberto]);

  const nomes = nomesDe(lista).map(n => grafiaDoCadastro(n, termos));
  const dispensa = (n: string) => {
    const t = termoDaPessoa(n, termos);
    return t?.situacao === 'valida' || t?.situacao === 'aguardando';
  };
  const aceitos = nomes.filter(n => !dispensa(n));
  const nVias = Math.max(0, Math.floor(Number(vias) || 0));
  const folhas = aceitos.length + nVias;
  const erro = !folhas ? 'Termos: pessoas ou vias em branco obrigatórias.' : erroDasFolhas(folhas);

  const gerar = async () => {
    setTentou(true);
    if (erro) return;
    try {
      const r = await emitir.mutateAsync({ pessoas: aceitos, vias: nVias });
      baixarArquivo(r.pdf, nomeDoTermo(r.termos));
      toast(avisoDeEmissao(r.termos), 'ok');
      aoFechar();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha na emissão dos termos.', 'erro');
    }
  };

  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Emitir termos de autorização"
      acoes={
        <>
          <Botao onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="solid" onClick={() => void gerar()} disabled={emitir.isPending}>
            {emitir.isPending ? 'Emitindo termos...' : folhas ? `Gerar ${contar(folhas, 'termo', 'termos')}` : 'Gerar termos'}
          </Botao>
        </>
      }
    >
      <p className="peq">
        Um registro {TERMO_IMAGEM.serie}-N por pessoa, para divulgação em geral, uma folha por registro, num PDF só. Uso liberado com a assinatura registrada.
      </p>
      <Campo
        rotulo="Pessoas (uma por linha)"
        dica={`Nome completo de cada pessoa. Termo válido ou aguardando assinatura: sem termo novo. Renovação a partir de ${AVISO_VENCIMENTO} dias do vencimento.`}
        nota={nomes.length > aceitos.length ? `${contar(nomes.length - aceitos.length, 'pessoa', 'pessoas')} sem termo novo.` : undefined}
      >
        {id => <textarea id={id} rows={4} value={lista} onChange={e => setLista(e.target.value)} placeholder={'Ana Souza\nBruno Carvalho'} />}
      </Campo>
      {nomes.length > 0 && <SituacaoDasPessoas nomes={nomes} termos={termos} />}
      <Campo rotulo="Vias em branco" dica={DEFINE_VIAS} erro={tentou ? (erro ?? undefined) : undefined}>
        {id => <input id={id} type="number" min={0} max={MAXIMO_FOLHAS} inputMode="numeric" value={vias} onChange={e => setVias(e.target.value)} className="curto" />}
      </Campo>
    </Dialogo>
  );
}

/* ---------- registro da assinatura e revogação ---------- */

function useBaixarTermo() {
  const pdf = usePdfDoTermo();
  const toast = useToast();
  const baixar = async (t: { codigo: string; pessoa?: string; emBranco?: true }) => {
    try {
      const bytes = await pdf.mutateAsync(t.codigo);
      baixarArquivo(bytes, nomeDoTermo([{ codigo: t.codigo, ...(t.pessoa && !t.emBranco ? { pessoa: t.pessoa } : {}) }]));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha no download do termo.', 'erro');
    }
  };
  return { baixar, ocupado: pdf.isPending };
}

function DialogoAssinatura({ termo, aoFechar }: { termo: { codigo: string; pessoa?: string } | null; aoFechar: () => void }) {
  const hoje = useAgora().slice(0, 10);
  const registrar = useRegistrarAssinatura();
  const toast = useToast();
  const [dia, setDia] = useState(hoje);
  const [pessoa, setPessoa] = useState('');
  const [tentou, setTentou] = useState(false);
  const codigo = termo?.codigo;
  useEffect(() => {
    if (!codigo) return;
    setDia(hoje);
    setPessoa('');
    setTentou(false);
  }, [codigo]);

  const branco = !!termo && !termo.pessoa;
  const erroData = !/^\d{4}-\d{2}-\d{2}$/.test(dia) ? 'Data da assinatura obrigatória.' : dia > hoje ? 'Data da assinatura: no máximo a data atual.' : null;
  const erroPessoa = branco && nomePessoa(pessoa).length < 3 ? 'Nome da pessoa retratada: mínimo de três caracteres.' : null;

  const confirmar = async () => {
    setTentou(true);
    if (!termo || erroData || erroPessoa) return;
    try {
      const t = await registrar.mutateAsync({ codigo: termo.codigo, data: dia, ...(branco ? { pessoa: nomePessoa(pessoa) } : {}) });
      toast(`Assinatura registrada: ${t.codigo}, ${t.pessoa ?? ''}. ${SITUACAO_TERMO[t.situacao].rotulo}${t.validaAte ? ` até ${data(t.validaAte)}` : ''}.`, 'ok');
      aoFechar();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha no registro da assinatura.', 'erro');
    }
  };

  return (
    <Dialogo
      aberto={!!termo}
      aoFechar={aoFechar}
      titulo={`Registrar assinatura: ${termo?.codigo ?? ''}`}
      acoes={
        <>
          <Botao onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="solid" onClick={() => void confirmar()} disabled={registrar.isPending}>
            {registrar.isPending ? 'Registrando...' : 'Registrar assinatura'}
          </Botao>
        </>
      }
    >
      <p className="peq">Folha assinada recebida e arquivada. Validade de {VALIDADE_ANOS} anos a contar da assinatura, em qualquer pasta.</p>
      {termo?.pessoa ? (
        <Spec pares={[['Pessoa retratada', termo.pessoa]]} />
      ) : (
        <Campo rotulo="Pessoa retratada" dica="Via em branco: nome completo, como escrito na folha assinada." erro={tentou ? (erroPessoa ?? undefined) : undefined}>
          {id => <input id={id} value={pessoa} maxLength={80} onChange={e => setPessoa(e.target.value)} placeholder="Nome completo" />}
        </Campo>
      )}
      <Campo rotulo="Data da assinatura" dica="Data escrita na folha, junto da assinatura. Entre a emissão do termo e a data atual." erro={tentou ? (erroData ?? undefined) : undefined}>
        {id => <input id={id} type="date" value={dia} max={hoje} onChange={e => setDia(e.target.value)} />}
      </Campo>
    </Dialogo>
  );
}

function DialogoRevogacao({ termo, aoFechar }: { termo: AutorizacaoImagem | null; aoFechar: () => void }) {
  const hoje = useAgora().slice(0, 10);
  const revogar = useRevogarAutorizacao();
  const toast = useToast();
  const [dia, setDia] = useState(hoje);
  const [nota, setNota] = useState('');
  const [tentou, setTentou] = useState(false);
  const codigo = termo?.codigo;
  useEffect(() => {
    if (!codigo) return;
    setDia(hoje);
    setNota('');
    setTentou(false);
  }, [codigo]);

  const erroData = !/^\d{4}-\d{2}-\d{2}$/.test(dia) ? 'Data do pedido obrigatória.' : dia > hoje ? 'Data do pedido: no máximo a data atual.' : null;
  const erroNota = nota.trim().length < 10 ? 'Registro do pedido: mínimo de dez caracteres.' : null;

  const confirmar = async () => {
    setTentou(true);
    if (!termo || erroData || erroNota) return;
    try {
      const t = await revogar.mutateAsync({ codigo: termo.codigo, data: dia, nota });
      toast(`Revogação registrada: ${t.codigo}, ${t.pessoa ?? ''}.`, 'info');
      aoFechar();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha no registro da revogação.', 'erro');
    }
  };

  return (
    <Dialogo
      aberto={!!termo}
      aoFechar={aoFechar}
      titulo={`Revogar autorização: ${termo?.codigo ?? ''}`}
      acoes={
        <>
          <Botao onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="danger" onClick={() => void confirmar()} disabled={revogar.isPending}>
            {revogar.isPending ? 'Registrando...' : 'Registrar revogação'}
          </Botao>
        </>
      }
    >
      <p className="peq">
        Pedido da pessoa retratada (Lei nº 13.709/2018, art. 8º, § 5º). Uso das imagens bloqueado a partir do registro, em todas as pastas; usos anteriores preservados.
      </p>
      <Spec
        pares={[
          ['Pessoa retratada', termo?.pessoa ?? ''],
          ['Pastas', termo?.pastas.length ? termo.pastas.join(', ') : 'Nenhuma'],
        ]}
      />
      <Campo rotulo="Data do pedido" erro={tentou ? (erroData ?? undefined) : undefined}>
        {id => <input id={id} type="date" value={dia} max={hoje} onChange={e => setDia(e.target.value)} />}
      </Campo>
      <Campo rotulo="Registro do pedido" dica="Como e quando o pedido chegou: canal, data e quem recebeu." erro={tentou ? (erroNota ?? undefined) : undefined}>
        {id => <textarea id={id} rows={3} value={nota} onChange={e => setNota(e.target.value)} placeholder="Pedido por e-mail à Comunicação em 04/12/2026." />}
      </Campo>
    </Dialogo>
  );
}
