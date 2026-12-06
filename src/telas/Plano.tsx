/* A tela do plano: o cabeçalho, o SectionNav (visão geral, cronograma,
   quadro, recursos, horas, riscos, status, ajustes) e a seção aberta. */

import { useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { acao } from '../lib/api';
import { chaves, doPlano, useCarteira, usePlano } from '../lib/consultas';
import { dataMedia } from '../lib/formato';
import { calcular, diferencas, type Edicao, type LinhaSalvar, planejar } from '../lib/plano';
import { ir } from '../lib/rota';
import type { DadosPlano } from '../lib/tipos';
import { Alerta, Cab, Erro, Esqueleto, PillSaude, useAvisos, Vazio } from '../ui/comum';
import { Ic, type NomeIcone } from '../ui/icones';
import { ContextoPlano, type CtxPlano } from './plano/contexto';

const VisaoGeral = lazy(() => import('./plano/VisaoGeral'));
const Cronograma = lazy(() => import('./plano/Cronograma'));
const Quadro = lazy(() => import('./plano/Quadro'));
const Recursos = lazy(() => import('./plano/Recursos'));
const Horas = lazy(() => import('./plano/Horas'));
const Riscos = lazy(() => import('./plano/Riscos'));
const Status = lazy(() => import('./plano/Status'));
const Ajustes = lazy(() => import('./plano/Ajustes'));

const SECOES: { k: string; rotulo: string; n: NomeIcone }[] = [
  { k: '', rotulo: 'Visão geral', n: 'visao' },
  { k: 'gantt', rotulo: 'Cronograma', n: 'plano' },
  { k: 'quadro', rotulo: 'Quadro', n: 'quadro' },
  { k: 'recursos', rotulo: 'Recursos', n: 'recursos' },
  { k: 'horas', rotulo: 'Horas', n: 'horas' },
  { k: 'riscos', rotulo: 'Riscos', n: 'riscos' },
  { k: 'status', rotulo: 'Status', n: 'status' },
  { k: 'ajustes', rotulo: 'Ajustes', n: 'ajustes' },
];

export default function Plano({ codigo, resto }: { codigo: string; resto: string }) {
  const carteira = useCarteira();
  const qc = useQueryClient();
  const { falhou, avisar } = useAvisos();
  const [criando, setCriando] = useState(false);
  const entrada = carteira.data?.find(e => e.codigo.toUpperCase() === codigo);
  const id = entrada?.plano_id ?? null;
  const q = usePlano(id);

  if (carteira.isLoading || (id && q.isLoading)) return <Esqueleto linhas={10} />;
  if (carteira.isError) return <Erro erro={carteira.error} tentar={() => carteira.refetch()} />;
  if (!entrada) {
    return (
      <Vazio icone="alerta" titulo={`${codigo} não está na carteira`} texto="O código pode estar errado, ou o projeto não está visível para a sua conta.">
        <a className="btn ghost mini" href="#/">Voltar à carteira</a>
      </Vazio>
    );
  }
  if (!id) {
    const criar = async () => {
      setCriando(true);
      try {
        await acao('pj_plano_abrir', { codigo });
        await qc.invalidateQueries({ queryKey: chaves.carteira });
        avisar(`Plano de ${codigo} criado.`);
      } catch (e) { falhou(e); } finally { setCriando(false); }
    };
    return (
      <>
        <Cab voltar={{ href: '#/', rotulo: 'Carteira' }} eyebrow={entrada.tipo === 'projeto' ? 'Projeto' : 'Trabalho'} titulo={entrada.nome} codigo={entrada.codigo} />
        <Vazio icone="plano" titulo="Ainda sem plano"
          texto="O plano junta o cronograma, os marcos, a equipe e os indicadores. As tarefas são os cartões do quadro do SOMA: nada se duplica.">
          <button className="btn solid" onClick={criar} disabled={criando}>{criando ? 'Criando' : 'Criar o plano'}</button>
        </Vazio>
      </>
    );
  }
  if (q.isError) return <Erro erro={q.error} tentar={() => q.refetch()} />;
  if (!q.data) return <Esqueleto />;
  return <PlanoAberto codigo={codigo} id={id} resto={resto} />;
}

function PlanoAberto({ codigo, id, resto }: { codigo: string; id: string; resto: string }) {
  const q = usePlano(id);
  const qc = useQueryClient();
  const { avisar, falhou } = useAvisos();
  const dados = q.data!;
  const pc = useMemo(() => calcular(dados), [dados]);
  const pendentes = useMemo(() => (dados.plano.eu.editor ? diferencas(pc) : []), [pc, dados.plano.eu.editor]);
  const [gravando, setGravando] = useState(false);

  const recarregar = useCallback(() => Promise.all(doPlano(id).map(k => qc.invalidateQueries({ queryKey: k }))), [qc, id]);

  const salvarLinhas = useCallback(async (linhas: LinhaSalvar[], mensagem?: string) => {
    if (!linhas.length) { if (mensagem) avisar(mensagem); return true; }
    setGravando(true);
    try {
      await acao('pj_itens_salvar', { plano_id: id, itens: linhas });
      await recarregar();
      if (mensagem) avisar(mensagem);
      return true;
    } catch (e) { falhou(e); return false; } finally { setGravando(false); }
  }, [id, recarregar, avisar, falhou]);

  const salvarEdicoes = useCallback(async (edicoes: Map<string, Edicao>, op: { mensagem?: string; naoAntesDe?: string | null } = {}) => {
    const { linhas } = planejar(dados, edicoes, { naoAntesDe: op.naoAntesDe });
    return salvarLinhas(linhas, op.mensagem);
  }, [dados, salvarLinhas]);

  const recalcularEGravar = useCallback(async (mensagem?: string) => {
    await recarregar();
    const novos = qc.getQueryData<DadosPlano>(chaves.plano(id));
    if (!novos || !novos.plano.eu.editor) { if (mensagem) avisar(mensagem); return true; }
    return salvarLinhas(diferencas(calcular(novos)), mensagem);
  }, [recarregar, qc, id, salvarLinhas, avisar]);

  const referencias = useMemo(() => dados.itens.map(i => ({ codigo: i.codigo, titulo: i.titulo, sub: i.tipo })), [dados.itens]);

  const ctx: CtxPlano = {
    codigo, id, dados, pc, editor: dados.plano.eu.editor, gestor: dados.plano.eu.gestor,
    salvarEdicoes, salvarLinhas, recarregar, recalcularEGravar, referencias,
  };

  const secao = resto.split('/')[0] ?? '';
  const sub = resto.split('/').slice(1).join('/');
  const p = dados.plano;
  const ano = new Date().getFullYear();
  const contador = (k: string) => k === 'riscos' ? dados.riscos_abertos : k === 'horas' ? dados.horas_pendentes : 0;
  // o plano que vai por sprint, sem horas, não tem a aba (a não ser com lançamento antigo esperando aprovação)
  const secoes = SECOES.filter(s => s.k !== 'horas' || p.lanca_horas || dados.horas_pendentes > 0 || secao === 'horas');
  const dica = (k: string, n: number) => k === 'riscos'
    ? `${n} ${n === 1 ? 'registro aberto' : 'registros abertos'} no RAID (riscos, problemas, premissas e decisões)`
    : `${n} ${n === 1 ? 'lançamento' : 'lançamentos'} de horas ${p.eu.gestor ? 'para você aprovar' : 'esperando aprovação'}`;

  return (
    <ContextoPlano.Provider value={ctx}>
      <Cab voltar={{ href: '#/', rotulo: 'Carteira' }} eyebrow={p.tipo === 'projeto' ? 'Projeto' : 'Trabalho'} titulo={p.nome} codigo={p.codigo}
        meta={<>
          <PillSaude saude={p.saude} />
          {pc.resultado.inicio && <span>{dataMedia(pc.resultado.inicio, ano)} a {dataMedia(pc.resultado.fim, ano)}</span>}
          {p.fim_alvo && <span>Fim desejado {dataMedia(p.fim_alvo, ano)}</span>}
          {!p.eu.editor && <span className="tag-leitura">Somente leitura</span>}
        </>} />
      <nav className="nav1" aria-label="Seções do plano">
        {secoes.map(s => (
          <a key={s.k} href={`#/p/${codigo}${s.k ? '/' + s.k : ''}`} className={secao === s.k ? 'on' : ''} aria-current={secao === s.k ? 'page' : undefined}>
            {s.rotulo}{contador(s.k) > 0 && (
              <span className={`n${s.k === 'horas' && p.eu.gestor ? ' sua' : ''}`} title={dica(s.k, contador(s.k))}>{contador(s.k)}</span>
            )}
          </a>
        ))}
      </nav>
      {pendentes.length > 0 && secao !== 'ajustes' && (
        <div className="faixa-recalculo">
          <Alerta tom="caution" titulo={`O cronograma calculado difere do gravado em ${pendentes.length} ${pendentes.length === 1 ? 'tarefa' : 'tarefas'}`}
            acao={<>
              {secao !== 'gantt' && <button className="btn ghost mini" onClick={() => ir(`/p/${codigo}/gantt`)}>Ver no cronograma</button>}
              <button className="btn claro mini" disabled={gravando} onClick={() => void salvarLinhas(pendentes, 'Cronograma recalculado e gravado.')}>
                <Ic n="calcular" />{gravando ? 'Gravando' : 'Recalcular e gravar'}
              </button>
            </>}>
            Algo mudou fora do cronograma (um prazo trocado no quadro, um feriado, o calendário) e as datas, as folgas ou o caminho crítico gravados ficaram para trás.
          </Alerta>
        </div>
      )}
      <Suspense fallback={<Esqueleto />}>
        {secao === '' && <VisaoGeral />}
        {secao === 'gantt' && <Cronograma />}
        {secao === 'quadro' && <Quadro quadroId={sub || null} />}
        {secao === 'recursos' && <Recursos />}
        {secao === 'horas' && <Horas />}
        {secao === 'riscos' && <Riscos codigoAberto={sub || null} />}
        {secao === 'status' && <Status />}
        {secao === 'ajustes' && <Ajustes />}
        {!SECOES.some(s => s.k === secao) && (
          <Vazio icone="alerta" titulo="Seção desconhecida"><a className="btn ghost mini" href={`#/p/${codigo}`}>Visão geral</a></Vazio>
        )}
      </Suspense>
    </ContextoPlano.Provider>
  );
}
