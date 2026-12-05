import { getRouteApi } from '@tanstack/react-router';
import { Bell } from 'lucide-react';
import { useAvisos, useItensPorCodigo, useNomes, useSessao, useTomarCiencia } from '../api/consultas';
import type { Aviso } from '../dominio/tipos';
import { dataHora, quando } from '../dominio/datas';
import { Alerta, Botao, Cabecalho, cx, ErroTela, Pill, Vazio } from '../ui/base';
import { Dica } from '../ui/dica';
import { useToast } from '../ui/sobreposicoes';
import { Carregando, ComCodigos, LinkCodigo, useAgora } from './comum';

/* Avisos de revisão. No release de uma revisão nova, os usuários do
   documento recebem o resumo das alterações e registram a ciência.
   Leitura também no celular, na bancada. */

const rota = getRouteApi('/avisos');
const DEFINE_AVISO =
  'Aviso de revisão: resumo das alterações de uma revisão Released, enviado aos usuários do documento no release. Ciência: registro de leitura, com nome, data e hora.';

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
        dica={DEFINE_AVISO}
        meta={<span>{faltam ? `${faltam} ${faltam === 1 ? 'aviso com ciência pendente' : 'avisos com ciência pendente'}` : 'Sem ciência pendente'}</span>}
      />
      {avisos.length === 0 ? (
        <Vazio glyph={<Bell className="ic" strokeWidth={1.4} />} titulo="Nenhum aviso de revisão." />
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
        {pendente ? <Pill tom="caution">Ciência pendente</Pill> : minha?.em ? <Pill tom="nominal">Ciência registrada</Pill> : null}
      </span>
      <span className="tt">{itemDe(a.item)?.titulo ?? a.item}</span>
      <span className="peq quieto">Release: {quando(a.publicadoEm, agora)}</span>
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
        {a.id}, release em {dataHora(a.publicadoEm)}
      </span>
      <h2>
        {titulo}: Rev. {a.revisao}
      </h2>
      <p className="mudo">
        <LinkCodigo codigo={a.item} />: Rev. {a.revisao} Released pela <LinkCodigo codigo={a.ordem} />
        {a.origem ? (
          <>
            {' '}(origem: <ComCodigos texto={a.origem} />)
          </>
        ) : null}
        {a.anterior ? `. Rev. ${a.anterior} Superseded.` : '.'}
      </p>

      <section aria-label="Alterações">
        <h3 className="sub-tit">Alterações</h3>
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
                toast(`Ciência registrada: Rev. ${a.revisao}.`, 'ok');
              } catch (e) {
                toast(e instanceof Error ? e.message : 'Falha no registro da ciência.', 'erro');
              }
            }}
          >
            {tomar.isPending ? 'Registrando...' : 'Registrar ciência'}
          </Botao>
          <p className="peq quieto">
            {a.exige === 'treinamento' ? 'Treinamento obrigatório nesta revisão: agendamento pela Qualidade.' : 'Ciência: registro de nome, data e hora no histórico do documento.'}{' '}
            <Dica texto="Ciência: declaração de leitura das alterações da revisão. Dúvidas: Owner do documento, antes do registro." rotulo="Definição: ciência" />
          </p>
        </>
      ) : minha?.em ? (
        <Alerta tom="nominal" titulo={`Ciência registrada: ${dataHora(minha.em)}`}>
          Registro no histórico do documento.
        </Alerta>
      ) : null}

      <div className="linha-acao">
        <LinkCodigo codigo={a.item} className="btn ghost">
          Abrir item
        </LinkCodigo>
        <LinkCodigo codigo={a.ordem} className="btn ghost">
          Abrir {a.ordem}
        </LinkCodigo>
      </div>

      <p className="peq quieto">
        Ciência: {feitos} de {a.ciencia.length}
        {a.ciencia.some(c => !c.em) ? `. Pendente: ${a.ciencia.filter(c => !c.em).map(c => (c.pessoa === eu ? `${nome(c.pessoa)} (sessão)` : nome(c.pessoa))).join(', ')}.` : '.'}
      </p>
    </article>
  );
}
