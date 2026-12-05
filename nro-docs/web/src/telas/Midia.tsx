import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { Film, FolderOpen, ImageIcon, Plus, Upload, X } from 'lucide-react';
import {
  useCriarPasta,
  useEmitirTermo,
  useEnviarArquivos,
  useEspacos,
  useEtiquetar,
  useNomes,
  usePasta,
  usePastas,
  usePdfDoTermo,
  useRegistrarAssinados,
} from '../api/consultas';
import type { ArquivoEnviado } from '../api/DocsApi';
import type { ArquivoEvento, PastaEvento } from '../dominio/tipos';
import {
  ANTECEDENCIA_MAXIMA,
  caminhoOneDrive,
  DECLARACAO_COM_PESSOAS,
  DECLARACAO_SEM_PESSOAS,
  familiaDe,
  nomeDoArquivo,
  nomeSeguro,
  pessoasDoTermo,
  SITUACAO_DIREITOS,
  tagsDa,
  tamanhoArquivo,
  TERMO_IMAGEM,
  tipoDoArquivo,
  ultimaSequencia,
} from '../dominio/midia';
import { data, dataHora, diasEntre } from '../dominio/datas';
import { nomeDoTermo } from '../exportacao/texto';
import { Alerta, Botao, Cabecalho, Campo, Cartao, Codigo, cx, ErroTela, PillDef, Segmented, Spec, Vazio } from '../ui/base';
import { Dica } from '../ui/dica';
import { Selecao, useToast } from '../ui/sobreposicoes';
import { baixarArquivo, Carregando, contar, useAgora } from './comum';

/* Mídia por pasta de evento. A pasta nasce com a declaração de direitos
   de imagem e, havendo pessoas identificáveis, com o termo de
   autorização (registro controlado NRO-MKT-006-N). O upload renomeia
   cada arquivo no padrão "Evento AAAA-MM-DD NNN" e grava na pasta do
   OneDrive; as tags valem por arquivo ou por grupo de arquivos. */

const DEFINE_PASTA =
  'Pasta de evento: fotos e vídeos de um evento. Arquivos renomeados no padrão "Evento AAAA-MM-DD NNN" e gravados no OneDrive, em Mídia/AAAA/AAAA-MM-DD Evento. Tags por arquivo ou por grupo de arquivos.';
const DEFINE_DIREITOS =
  'Direitos de imagem: autorização de uso da imagem de pessoas identificáveis (Código Civil, art. 20; LGPD). Sem termo assinado por todas as pessoas, uso e envio externo bloqueados.';
const DEFINE_TERMO = `Termo de autorização de uso de imagem: registro controlado da série ${TERMO_IMAGEM.serie} (modelo Rev. ${TERMO_IMAGEM.revisao}, ${TERMO_IMAGEM.departamento}), com código verificador e código de controle. Uma folha por pessoa: participantes listados e vias em branco.`;
const DEFINE_UPLOAD =
  'Upload: fotos e vídeos do evento, por seleção ou arrastando os arquivos para a área. Renomeação automática no padrão da pasta, na ordem do upload, e gravação no OneDrive. Outros formatos: ignorados.';
const DEFINE_TAGS = 'Tag: palavra-chave de busca. Inclusão e remoção em grupo (arquivos selecionados) ou por arquivo. Filtro por tag na barra da lista.';
const DEFINE_ONEDRIVE = 'Pasta no OneDrive da NeuroDynamics: Mídia/AAAA/AAAA-MM-DD Evento. Nome dos arquivos: Evento AAAA-MM-DD NNN, na ordem de upload.';

/** As linhas do campo de participantes: um nome por linha. */
const nomesDe = (texto: string) =>
  texto
    .split(/\r?\n/)
    .map(x => x.trim().replace(/\s+/g, ' '))
    .filter(Boolean);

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
        titulo="Pastas de evento"
        dica={DEFINE_PASTA}
        meta={
          <span>
            {contar(pastas.length, 'pasta', 'pastas')}
            {pendentes ? `, ${pendentes} com autorização pendente` : ''}
          </span>
        }
        acoes={
          <Link className="btn solid" to="/midia/nova">
            Nova pasta
          </Link>
        }
      />
      {pastas.length === 0 ? (
        <Vazio glyph={<FolderOpen className="ic" strokeWidth={1.4} />} titulo="Nenhuma pasta de evento." />
      ) : (
        <div className="wrap borda">
          <table className="tabela trabalho fixa pastas">
            <caption className="sr">Pastas de evento, {pastas.length}.</caption>
            <thead>
              <tr>
                <th scope="col">Código</th>
                <th scope="col">Evento</th>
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
                        {p.local}, {nomeEspaco(p.espaco)}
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
  const criar = useCriarPasta();
  const emitir = useEmitirTermo();
  const toast = useToast();
  const [nome, setNome] = useState('');
  const [dataEv, setDataEv] = useState(hoje);
  const [local, setLocal] = useState('');
  const [espaco, setEspaco] = useState('comunicacao');
  const [pessoas, setPessoas] = useState<Pessoas | undefined>(undefined);
  const [declaracao, setDeclaracao] = useState(false);
  const [participantes, setParticipantes] = useState('');
  const [vias, setVias] = useState('0');
  const [tentou, setTentou] = useState(false);
  const [tentouTermo, setTentouTermo] = useState(false);

  const evento = nomeSeguro(nome);
  const erros = {
    nome: evento.length < 4 ? 'Evento: mínimo de quatro caracteres.' : null,
    data: !/^\d{4}-\d{2}-\d{2}$/.test(dataEv) ? 'Data obrigatória.' : diasEntre(hoje, dataEv) > ANTECEDENCIA_MAXIMA ? `Data: no máximo ${ANTECEDENCIA_MAXIMA} dias após a data atual.` : null,
    local: !local.trim() ? 'Local obrigatório.' : null,
    pessoas: !pessoas ? 'Pessoas identificáveis: resposta obrigatória.' : null,
    declaracao: !declaracao ? 'Declaração obrigatória para abrir a pasta.' : null,
  };
  const valida = Object.values(erros).every(e => !e);
  const lista = nomesDe(participantes);
  const nVias = Math.max(0, Math.floor(Number(vias) || 0));
  const erroTermo = !lista.length && !nVias ? 'Termo: participantes ou vias em branco obrigatórios.' : lista.length + nVias > 200 ? 'Termo: máximo de 200 folhas por emissão.' : null;
  const ocupado = criar.isPending || emitir.isPending;
  const previa = evento.length >= 4 && !erros.data;

  const novaPasta = () =>
    criar.mutateAsync({ nome: evento, data: dataEv, local: local.trim(), espaco, pessoas: pessoas === 'sim', declaracao });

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

  const gerarTermo = async () => {
    setTentou(true);
    setTentouTermo(true);
    if (!valida || erroTermo) return;
    let id: string | null = null;
    try {
      const p = await novaPasta();
      id = p.id;
      const r = await emitir.mutateAsync({ pasta: p.id, participantes: lista, vias: nVias });
      const t = r.pasta.direitos.termo!;
      baixarArquivo(r.pdf, nomeDoTermo({ codigo: t.codigo, evento: r.pasta.nome }));
      toast(`Pasta ${p.id} criada. Termo emitido: ${t.codigo}.`, 'ok');
      void navegar({ to: '/midia/$id', params: { id: p.id } });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha na emissão do termo.', 'erro');
      if (id) void navegar({ to: '/midia/$id', params: { id } });
    }
  };

  const declaracaoTexto = pessoas === 'nao' ? DECLARACAO_SEM_PESSOAS : DECLARACAO_COM_PESSOAS;

  return (
    <>
      <Cabecalho
        voltar={
          <Link className="cab-voltar" to="/midia">
            <span className="s" aria-hidden="true">
              ←
            </span>
            Pastas de evento
          </Link>
        }
        eyebrow="Mídia"
        titulo="Nova pasta de evento"
        dica={DEFINE_PASTA}
      />
      <div className="fluxo-grade">
        <div className="fluxo-corpo">
          <h2>Evento</h2>
          <Campo rotulo="Evento" dica="Evento: nome da pasta e base do nome dos arquivos. Mínimo de quatro caracteres; sem os caracteres \ / : * ? &quot; < > |." erro={tentou ? erros.nome : undefined}>
            {id => <input id={id} value={nome} maxLength={80} onChange={e => setNome(e.target.value)} placeholder="Oficina de neurociência na escola" />}
          </Campo>
          <div className="dois-campos">
            <Campo rotulo="Data" dica={`Data do evento: AAAA-MM-DD no nome dos arquivos. Até ${ANTECEDENCIA_MAXIMA} dias à frente, para emissão do termo antes do evento.`} erro={tentou ? erros.data : undefined}>
              {id => <input id={id} type="date" value={dataEv} onChange={e => setDataEv(e.target.value)} />}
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
              ['Pasta no OneDrive', previa ? <span className="mono quebra">{caminhoOneDrive(evento, dataEv)}</span> : <span className="quieto">Evento e data pendentes</span>],
              [
                'Nome dos arquivos',
                previa ? (
                  <span className="mono quebra">
                    {nomeDoArquivo(evento, dataEv, 1, 'IMG_0001.JPG')}, {nomeDoArquivo(evento, dataEv, 2, 'VID_0002.MOV')}
                  </span>
                ) : (
                  <span className="quieto">Evento e data pendentes</span>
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
            <section className="bloco-termo" aria-label="Termo de autorização de uso de imagem">
              <h3 className="sub-tit">
                Termo de autorização de uso de imagem <Dica texto={DEFINE_TERMO} rotulo="Definição: termo de autorização" />
              </h3>
              <CamposTermo participantes={participantes} setParticipantes={setParticipantes} vias={vias} setVias={setVias} erro={tentouTermo ? erroTermo : null} />
              <div className="linha-acao">
                <Botao onClick={() => void gerarTermo()} disabled={ocupado}>
                  {emitir.isPending ? 'Emitindo termo...' : 'Gerar termo de autorização de uso de imagem'}
                </Botao>
              </div>
              <p className="peq quieto">Criação da pasta e emissão do registro {TERMO_IMAGEM.serie}-N, com download do PDF.</p>
            </section>
          )}

          <div className="linha-acao">
            <Botao variante="solid" onClick={() => void criarPasta()} disabled={ocupado}>
              {criar.isPending && !emitir.isPending ? 'Criando...' : 'Criar pasta'}
            </Botao>
          </div>
        </div>

        <aside className="ajuda" aria-label="Fluxo da pasta de evento">
          <Cartao titulo="Fluxo da pasta" dica={DEFINE_PASTA}>
            <ol className="depois">
              <li data-n="01">
                <span>Pasta: evento, data, local e declaração de direitos de imagem.</span>
              </li>
              <li data-n="02">
                <span>Termo {TERMO_IMAGEM.serie}-N: pessoas identificáveis.</span>
              </li>
              <li data-n="03">
                <span>Upload: renomeação e gravação no OneDrive.</span>
              </li>
              <li data-n="04">
                <span>Tags: por arquivo ou por grupo.</span>
              </li>
              <li data-n="05">
                <span>Termos assinados: uso liberado.</span>
              </li>
            </ol>
          </Cartao>
        </aside>
      </div>
    </>
  );
}

function CamposTermo({
  participantes,
  setParticipantes,
  vias,
  setVias,
  erro,
}: {
  participantes: string;
  setParticipantes: (v: string) => void;
  vias: string;
  setVias: (v: string) => void;
  erro: string | null;
}) {
  const n = nomesDe(participantes).length + Math.max(0, Math.floor(Number(vias) || 0));
  return (
    <>
      <Campo
        rotulo="Participantes (um por linha)"
        dica="Participantes: nomes impressos nas folhas do termo, uma folha por pessoa. Menor de idade: assinatura do responsável legal."
        nota={`Folhas do termo: ${n}.`}
        erro={erro ?? undefined}
      >
        {id => <textarea id={id} rows={5} value={participantes} onChange={e => setParticipantes(e.target.value)} placeholder={'Ana Souza\nBruno Lima'} />}
      </Campo>
      <Campo rotulo="Vias em branco" dica="Vias em branco: folhas sem nome, para pessoas não listadas.">
        {id => <input id={id} type="number" min={0} max={200} inputMode="numeric" value={vias} onChange={e => setVias(e.target.value)} className="curto" />}
      </Campo>
    </>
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
      Pastas de evento
    </Link>
  );
}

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
              Pastas de evento
            </Link>
          }
        />
      </>
    );

  const p = q.data;
  const s = SITUACAO_DIREITOS[p.direitos.situacao];
  const fotos = p.arquivos.filter(a => a.tipo === 'foto').length;
  const total = p.arquivos.reduce((t, a) => t + a.bytes, 0);

  return (
    <>
      <Cabecalho
        voltar={<VoltarPastas />}
        eyebrow="Pasta de evento"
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
        {p.direitos.situacao === 'pendente' && (
          <Alerta tom="critical" titulo="Autorização pendente: uso e envio externo bloqueados">
            {p.direitos.termo ? `Termos assinados: ${p.direitos.assinados} de ${pessoasDoTermo(p.direitos.termo)}.` : `Termo ${TERMO_IMAGEM.serie} não emitido.`}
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

function Envio({ pasta }: { pasta: PastaEvento }) {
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

function Arquivos({ pasta }: { pasta: PastaEvento }) {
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
  a: ArquivoEvento;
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

/** O nome no padrão da pasta: o evento cede espaço; a data e a sequência, não. */
function NomeArquivo({ nome }: { nome: string }) {
  const m = / (\d{4}-\d{2}-\d{2} \d{3,}(?:\.[a-z0-9]{1,5})?)$/i.exec(nome);
  return (
    <span className="arq-nome" title={nome}>
      <span className="ini">{m ? nome.slice(0, m.index) : nome}</span>
      {m && <span className="fim">&nbsp;{m[1]}</span>}
    </span>
  );
}

/* ---------- direitos de imagem ---------- */

function Direitos({ pasta }: { pasta: PastaEvento }) {
  const d = pasta.direitos;
  const s = SITUACAO_DIREITOS[d.situacao];
  const { nome } = useNomes();
  const pdf = usePdfDoTermo();
  const emitir = useEmitirTermo();
  const registrar = useRegistrarAssinados(pasta.id);
  const toast = useToast();
  const [assinados, setAssinados] = useState(String(d.assinados));
  const [participantes, setParticipantes] = useState('');
  const [vias, setVias] = useState('0');
  const [tentou, setTentou] = useState(false);
  useEffect(() => setAssinados(String(d.assinados)), [d.assinados]);

  const total = pessoasDoTermo(d.termo);
  const lista = nomesDe(participantes);
  const nVias = Math.max(0, Math.floor(Number(vias) || 0));
  const erroTermo = !lista.length && !nVias ? 'Termo: participantes ou vias em branco obrigatórios.' : lista.length + nVias > 200 ? 'Termo: máximo de 200 folhas por emissão.' : null;
  const nAssinados = Math.floor(Number(assinados));
  const assinadosValido = Number.isFinite(nAssinados) && nAssinados >= 0 && nAssinados <= total;

  const baixar = async () => {
    if (!d.termo) return;
    try {
      const bytes = await pdf.mutateAsync(pasta.id);
      baixarArquivo(bytes, nomeDoTermo({ codigo: d.termo.codigo, evento: pasta.nome }));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha no download do termo.', 'erro');
    }
  };

  const gerar = async () => {
    setTentou(true);
    if (erroTermo) return;
    try {
      const r = await emitir.mutateAsync({ pasta: pasta.id, participantes: lista, vias: nVias });
      const t = r.pasta.direitos.termo!;
      baixarArquivo(r.pdf, nomeDoTermo({ codigo: t.codigo, evento: r.pasta.nome }));
      toast(`Termo emitido: ${t.codigo}.`, 'ok');
      setParticipantes('');
      setVias('0');
      setTentou(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha na emissão do termo.', 'erro');
    }
  };

  const gravarAssinados = async () => {
    if (!assinadosValido) return;
    try {
      const p = await registrar.mutateAsync(nAssinados);
      toast(`Termos assinados: ${nAssinados} de ${total}. ${SITUACAO_DIREITOS[p.direitos.situacao].rotulo}.`, p.direitos.situacao === 'autorizado' ? 'ok' : 'info');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Falha no registro dos termos assinados.', 'erro');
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
          ['Pessoas identificáveis', d.pessoas ? 'Sim' : 'Não'],
          [
            'Declaração',
            <>
              {nome(d.declaracao.pessoa)}, {dataHora(d.declaracao.em)} <Dica texto={d.declaracao.texto} rotulo="Texto da declaração" />
            </>,
          ],
          !!d.termo && [
            'Termo',
            <Link className="link mono" to="/validar/$verificador" params={{ verificador: d.termo.verificador }} search={{ k: d.termo.controle }}>
              {d.termo.codigo}
            </Link>,
          ],
          !!d.termo && ['Código verificador', <span className="mono">{d.termo.verificador}</span>],
          !!d.termo && ['Código de controle', <span className="mono">{d.termo.controle}</span>],
          !!d.termo && ['Emissão', `${nome(d.termo.emitidoPor)}, ${dataHora(d.termo.emitidoEm)}`],
          !!d.termo && ['Folhas', `${d.termo.participantes.length} nominais, ${d.termo.vias} em branco`],
          !!d.termo && ['Termos assinados', `${d.assinados} de ${total}`],
        ]}
      />

      {d.termo && (
        <>
          <div className="linha-acao">
            <Botao mini onClick={() => void baixar()} disabled={pdf.isPending}>
              {pdf.isPending ? 'Gerando...' : 'Baixar termo'}
            </Botao>
          </div>
          <Campo
            rotulo="Termos assinados recebidos"
            dica="Termos assinados: folhas assinadas recebidas e arquivadas. Autorizado: todas as folhas do termo assinadas."
            erro={!assinadosValido ? `Termos assinados: de 0 a ${total}.` : undefined}
          >
            {id => (
              <span className="assinados">
                <input id={id} type="number" min={0} max={total} inputMode="numeric" value={assinados} onChange={e => setAssinados(e.target.value)} />
                <span className="peq quieto">de {total}</span>
                <Botao onClick={() => void gravarAssinados()} disabled={!assinadosValido || nAssinados === d.assinados || registrar.isPending}>
                  Registrar
                </Botao>
              </span>
            )}
          </Campo>
        </>
      )}

      {d.pessoas && !d.termo && (
        <section className="bloco-termo" aria-label="Termo de autorização de uso de imagem">
          <h3 className="sub-tit">
            Termo de autorização de uso de imagem <Dica texto={DEFINE_TERMO} rotulo="Definição: termo de autorização" />
          </h3>
          <CamposTermo participantes={participantes} setParticipantes={setParticipantes} vias={vias} setVias={setVias} erro={tentou ? erroTermo : null} />
          <Botao variante="solid" onClick={() => void gerar()} disabled={emitir.isPending}>
            {emitir.isPending ? 'Emitindo termo...' : 'Gerar termo de autorização de uso de imagem'}
          </Botao>
        </section>
      )}
    </Cartao>
  );
}
