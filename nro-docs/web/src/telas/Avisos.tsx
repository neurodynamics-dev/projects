import { getRouteApi, Link } from '@tanstack/react-router';
import { Bell } from 'lucide-react';
import { useAvisos, useItensPorCodigo, useNomes, useSessao, useTomarCiencia } from '../api/consultas';
import type { Aviso } from '../dominio/tipos';
import { dataHora, quando } from '../dominio/datas';
import { Alerta, Botao, Cabecalho, cx, ErroTela, Pill, Vazio } from '../ui/base';
import { useToast } from '../ui/sobreposicoes';
import { Carregando, ComCodigos, LinkCodigo, useAgora } from './comum';

/* Avisos de revisão. Quando uma revisão nova passa a valer, quem usa
   o documento recebe o resumo do que mudou e registra que leu. Pensado
   para o celular: muita gente toma ciência no corredor da bancada. */

const rota = getRouteApi('/avisos');

export function Avisos() {
  const { id } = rota.useSearch();
  const navegar = rota.useNavigate();
  const q = useAvisos();
  const agora = useAgora();
  const { data: sessao } = useSessao();
  const eu = sessao?.pessoa.id;

  if (q.isPending) return <Carregando />;
  if (q.error) return <ErroTela erro={q.error} />;

  const avisos = q.data;
  const pendente = (a: Aviso) => a.ciencia.some(c => c.pessoa === eu && !c.em);
  const escolhido = avisos.find(a => a.id === id) ?? avisos.find(pendente) ?? avisos[0];
  const faltam = avisos.filter(pendente).length;

  const escolher = (a: Aviso) => {
    void navegar({ search: { id: a.id }, replace: true });
    if (window.matchMedia('(max-width: 900px)').matches) setTimeout(() => document.getElementById('aviso-det')?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  return (
    <>
      <Cabecalho
        eyebrow="Avisos"
        titulo="Avisos de revisão"
        lead={
          faltam
            ? `${faltam === 1 ? 'Um aviso pede' : `${faltam} avisos pedem`} a sua ciência. Tomar ciência registra que você leu o que mudou no que se faz.`
            : 'Quando uma revisão nova passa a valer, quem usa o documento recebe aqui o resumo do que mudou.'
        }
      />
      {avisos.length === 0 ? (
        <Vazio
          glyph={<Bell className="ic" strokeWidth={1.4} />}
          titulo="Nenhum aviso para você"
          texto="Você recebe aviso quando muda um documento que você usa, ou de um projeto em que você está."
          acao={
            <Link className="btn ghost" to="/acervo">
              Ver o acervo
            </Link>
          }
        />
      ) : (
        <div className="avisos-grade">
          <ul className="lista-avisos" aria-label="Avisos">
            {avisos.map(a => (
              <li key={a.id}>
                <ItemAviso a={a} on={a.id === escolhido?.id} pendente={pendente(a)} agora={agora} eu={eu} aoEscolher={() => escolher(a)} />
              </li>
            ))}
          </ul>
          {escolhido && <Detalhe a={escolhido} pendente={pendente(escolhido)} eu={eu} />}
        </div>
      )}
    </>
  );
}

function ItemAviso({ a, on, pendente, agora, eu, aoEscolher }: { a: Aviso; on: boolean; pendente: boolean; agora: string; eu?: string; aoEscolher: () => void }) {
  const itemDe = useItensPorCodigo();
  const minha = a.ciencia.find(c => c.pessoa === eu);
  return (
    <button type="button" className={cx('aviso-item', on && 'on')} aria-current={on ? 'true' : undefined} onClick={aoEscolher}>
      <span className="linha-topo">
        <span className="cod">
          {a.item} Rev. {a.revisao}
        </span>
        {pendente ? <Pill tom="caution">Pendente</Pill> : minha?.em ? <Pill tom="nominal">Ciente</Pill> : null}
      </span>
      <span className="tt">{itemDe(a.item)?.titulo ?? a.item}</span>
      <span className="peq quieto">Publicado {quando(a.publicadoEm, agora)}</span>
    </button>
  );
}

function Detalhe({ a, pendente, eu }: { a: Aviso; pendente: boolean; eu?: string }) {
  const itemDe = useItensPorCodigo();
  const { nome } = useNomes();
  const tomar = useTomarCiencia();
  const toast = useToast();
  const minha = a.ciencia.find(c => c.pessoa === eu);
  const feitos = a.ciencia.filter(c => c.em).length;
  const titulo = itemDe(a.item)?.titulo ?? a.item;

  return (
    <article className="aviso-det" id="aviso-det" aria-label={`Aviso ${a.id}`}>
      <span className="eyebrow">
        {a.id}, publicado em {dataHora(a.publicadoEm)}
      </span>
      <h2>
        {titulo} mudou para a Rev. {a.revisao}
      </h2>
      <p className="mudo">
        <LinkCodigo codigo={a.item} /> passou da Rev. {a.anterior} para a Rev. {a.revisao} pela <LinkCodigo codigo={a.ordem} />
        {a.origem ? (
          <>
            , por causa da <ComCodigos texto={a.origem} />
          </>
        ) : null}
        . A Rev. {a.anterior} não vale mais.
      </p>

      <section aria-label="O que mudou">
        <h3 className="sub-tit">O que mudou no que se faz</h3>
        <div className="mudou-lista">
          {a.mudancas.map(m => (
            <div key={m.secao + m.texto}>
              <b>{m.secao}</b>
              <span>{m.texto}</span>
            </div>
          ))}
        </div>
      </section>

      {pendente ? (
        <>
          <Botao
            variante="solid"
            className="ciente"
            disabled={tomar.isPending}
            onClick={async () => {
              try {
                await tomar.mutateAsync(a.id);
                toast(`Ciência da Rev. ${a.revisao} registrada.`, 'ok');
              } catch (e) {
                toast(e instanceof Error ? e.message : 'Não deu para registrar a ciência.', 'erro');
              }
            }}
          >
            {tomar.isPending ? 'Registrando...' : 'Li e tomei ciência'}
          </Botao>
          <p className="peq quieto">
            {a.exige === 'treinamento' ? 'Esta revisão também pede treinamento: a Qualidade marca a data com você.' : 'Registra o seu nome e a hora. Se algo não ficou claro, fale com a dona do documento antes.'}
          </p>
        </>
      ) : minha?.em ? (
        <Alerta tom="nominal" titulo={`Você tomou ciência em ${dataHora(minha.em)}`}>
          Fica registrado no histórico do documento.
        </Alerta>
      ) : null}

      <div className="linha-acao">
        <LinkCodigo codigo={a.item} className="btn ghost">
          Abrir o documento
        </LinkCodigo>
        <LinkCodigo codigo={a.ordem} className="btn ghost">
          Ver a {a.ordem}
        </LinkCodigo>
      </div>

      <p className="peq quieto">
        {feitos} de {a.ciencia.length} pessoas já tomaram ciência
        {a.ciencia.some(c => !c.em) ? `. Faltam: ${a.ciencia.filter(c => !c.em).map(c => (c.pessoa === eu ? 'você' : nome(c.pessoa))).join(', ')}.` : '.'}
      </p>
    </article>
  );
}
