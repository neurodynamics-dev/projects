/* Os relatórios de status do plano, um por sprint (em geral na revisão
   dela): a saúde, o resumo, o que foi feito e o que vem, com a fotografia
   dos indicadores do dia (o banco guarda), a sprint inclusive: o que ela
   entregou e o que tinha a entregar. O mais recente dá a saúde do plano
   na carteira. O rascunho já vem com as tarefas concluídas desde o último
   relatório e as que têm trabalho até o fim da próxima sprint, como lista
   de verificação com os códigos (que viram links). */

import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { acao } from '../../lib/api';
import { chaves, doPlano, useRelatorios } from '../../lib/consultas';
import { exportarStatusMd } from '../../lib/exportar';
import { dataBr, dataMedia, indice, pct, relativo } from '../../lib/formato';
import { useNome } from '../../lib/sessao';
import type { Indicadores, RelatorioStatus, Saude } from '../../lib/tipos';
import { dia, hoje, iso } from '../../motor/datas';
import { type Cadencia, desvioDaLinhaDeBase, fimDaSprint, periodoDaSprint, rotuloSprint, sprintDe } from '../../motor/sprints';
import { Campo, Erro, Escolha, Esqueleto, Janela, Vazio } from '../../ui/blocos';
import { confirmar, EstadoSaude, SAUDE, useAvisos } from '../../ui/comum';
import { Ic } from '../../ui/icones';
import { MdEditor, MdVista, useMencoes } from '../../ui/Markdown';
import { CampoData } from '../Tarefa';
import { usePlanoAtual } from './contexto';

/** A sprint do relatório: a que a fotografia guardou ou, sem ela (os
    relatórios antigos), a da data na cadência de hoje. */
function sprintDoRelatorio(r: RelatorioStatus, c: Cadencia): number {
  const n = (r.indicadores as Partial<Indicadores> | null)?.sprint?.numero;
  return typeof n === 'number' ? n : sprintDe(c, dia(r.data));
}

export default function Status() {
  const { id, codigo, dados, gestor, pc } = usePlanoAtual();
  const q = useRelatorios(id);
  const nome = useNome();
  const qc = useQueryClient();
  const { avisar, falhou } = useAvisos();
  const [editando, setEditando] = useState<RelatorioStatus | 'novo' | null>(null);
  const ano = new Date().getFullYear();

  const excluir = async (r: RelatorioStatus) => {
    if (!await confirmar('Excluir o relatório?', `O relatório de ${dataBr(r.data)} sai do histórico.`, { sim: 'Excluir', perigo: true })) return;
    try {
      await acao('pj_status_excluir', { id: r.id });
      await Promise.all([qc.invalidateQueries({ queryKey: chaves.status(id) }), ...doPlano(id).map(k => qc.invalidateQueries({ queryKey: k }))]);
      avisar('Relatório excluído.');
    } catch (e) { falhou(e); }
  };

  if (q.isLoading) return <Esqueleto />;
  if (q.isError) return <Erro erro={q.error} tentar={() => q.refetch()} />;
  const lista = q.data ?? [];

  return (
    <div className="stt">
      <div className="n-barra">
        {lista.length > 0 && (
          <ol className="st-trilha" aria-label="Saúde nos últimos relatórios">
            {[...lista].slice(0, 12).reverse().map(r => (
              <li key={r.id} title={`${rotuloSprint(sprintDoRelatorio(r, pc.cadencia))}, ${dataBr(r.data)}: ${SAUDE[r.saude].rotulo}`}>
                <span className={`st-ponto t-${SAUDE[r.saude].tom}`} aria-hidden="true" />
                <span className="n-ajuda">{rotuloSprint(sprintDoRelatorio(r, pc.cadencia))}</span>
              </li>
            ))}
          </ol>
        )}
        <span className="total">{lista.length} {lista.length === 1 ? 'relatório' : 'relatórios'}</span>
        {gestor && <button className="btn solid mini" onClick={() => setEditando('novo')}><Ic n="mais" />Novo relatório</button>}
      </div>

      {lista.length === 0 ? (
        <Vazio titulo="Nenhum relatório ainda"
          texto={gestor ? 'O relatório de status conta à equipe e à gestão como o plano vai: a saúde, o que foi feito e o que vem. O rascunho já sai pronto do cronograma.' : 'Quem gere o plano ainda não publicou um relatório.'} />
      ) : (
        <div className="st-lista">
          {lista.map(r => {
            const i = (r.indicadores ?? {}) as Record<string, unknown>;
            const evm = (i.evm ?? {}) as Record<string, unknown>;
            const sp = (i as Partial<Indicadores>).sprint;
            const n = sprintDoRelatorio(r, pc.cadencia);
            const desvio = typeof i.desvio_fim === 'number' ? i.desvio_fim : null;
            return (
              <article key={r.id} className="n-secao st-rel" aria-labelledby={`st-${r.id}`}>
                <header className="st-rel-cab">
                  <div>
                    <h2 id={`st-${r.id}`}>{rotuloSprint(n)}, <span className="st-rel-data">{dataMedia(r.data, ano)}</span></h2>
                    <span className="n-ajuda">{r.autor ? nome(r.autor) : ''}{r.autor ? ', ' : ''}{relativo(r.criado_em)}</span>
                  </div>
                  <EstadoSaude saude={r.saude} />
                  <div className="st-rel-acoes">
                    <button className="n-bic p" aria-label="Baixar em Markdown" title="Baixar em Markdown" onClick={() => exportarStatusMd(codigo, dados.plano.nome, r, SAUDE[r.saude].rotulo, r.autor ? nome(r.autor) : '', n, pc.diasSprint)}><Ic n="baixar" /></button>
                    {gestor && <button className="n-bic p" aria-label="Editar o relatório" onClick={() => setEditando(r)}><Ic n="editar" /></button>}
                    {gestor && <button className="n-bic p" aria-label="Excluir o relatório" onClick={() => void excluir(r)}><Ic n="lixo" /></button>}
                  </div>
                </header>
                <MdVista fonte={r.resumo} plano={codigo} />
                {(r.realizacoes || r.proximos) && (
                  <div className="st-colunas">
                    {r.realizacoes && <section><h3>Realizações</h3><MdVista fonte={r.realizacoes} plano={codigo} /></section>}
                    {r.proximos && <section><h3>Próximos passos</h3><MdVista fonte={r.proximos} plano={codigo} /></section>}
                  </div>
                )}
                {'progresso' in i && (
                  <dl className="st-foto">
                    <div><dt>Progresso</dt><dd>{pct(Number(i.progresso))}</dd></div>
                    <div><dt>Concluídas</dt><dd>{String(i.concluidas ?? '')} de {String(i.tarefas ?? '')}</dd></div>
                    {sp && <div><dt>Entregues na {rotuloSprint(sp.numero)}</dt><dd>{sp.entregues}</dd></div>}
                    {sp && <div><dt>A entregar na {rotuloSprint(sp.numero)}</dt><dd>{sp.pendentes}</dd></div>}
                    <div><dt>Atrasadas</dt><dd>{String(i.atrasadas ?? '')}</dd></div>
                    <div><dt>Marcos atrasados</dt><dd>{String(i.marcos_atrasados ?? '')}</dd></div>
                    {desvio !== null && <div><dt>Término</dt><dd>{desvioDaLinhaDeBase(desvio, pc.diasSprint)}</dd></div>}
                    <div><dt>SPI</dt><dd>{evm.spi == null ? 'n/d' : indice(Number(evm.spi))}</dd></div>
                    {evm.cpi != null && <div><dt>CPI</dt><dd>{indice(Number(evm.cpi))}</dd></div>}
                  </dl>
                )}
              </article>
            );
          })}
        </div>
      )}
      {editando && <EditorStatus r={editando === 'novo' ? null : editando} ultimo={lista[0] ?? null} onFechar={() => setEditando(null)} />}
    </div>
  );
}

function EditorStatus({ r, ultimo, onFechar }: { r: RelatorioStatus | null; ultimo: RelatorioStatus | null; onFechar: () => void }) {
  const { id, codigo, dados, pc, referencias } = usePlanoAtual();
  const qc = useQueryClient();
  const mencoes = useMencoes();
  const { avisar, falhou } = useAvisos();

  const rascunho = useMemo(() => {
    const desde = ultimo?.data ?? pc.inicioProjeto;
    const cad = pc.cadencia;
    // o que vem: o que tem trabalho até o fim da próxima sprint (as atrasadas inclusive)
    const ate = fimDaSprint(cad, sprintDe(cad, hoje()) + 1);
    const feitas: string[] = [], proximas: string[] = [];
    for (const no of pc.arvore.lista) {
      const it = no.item.cartao;
      if (no.filhos.length) continue;
      const fim = it.fim_real ?? it.concluida_em?.slice(0, 10) ?? null;
      if (it.status === 'concluida' && fim && fim >= desde) feitas.push(`- [x] ${it.codigo} ${it.titulo} (${rotuloSprint(sprintDe(cad, dia(fim)))})`);
      const c = pc.resultado.itens.get(it.id);
      if (it.status !== 'concluida' && c && dia(c.inicio) <= ate) {
        const s = rotuloSprint(sprintDe(cad, dia(c.prazo)));
        proximas.push(`- [ ] ${it.codigo} ${it.titulo} (${it.tipo === 'marco' ? `marco, ${s}, ${dataBr(c.prazo)}` : `${s}, até ${dataBr(c.prazo)}`})`);
      }
    }
    return { feitas: feitas.join('\n'), proximas: proximas.slice(0, 25).join('\n') };
  }, [pc, ultimo]);

  const [data, setData] = useState<string | null>(r?.data ?? iso(hoje()));
  const [saude, setSaude] = useState<Saude>(r?.saude ?? dados.plano.saude);
  const [resumo, setResumo] = useState(r?.resumo ?? '');
  const [realizacoes, setRealizacoes] = useState(r?.realizacoes ?? rascunho.feitas);
  const [proximos, setProximos] = useState(r?.proximos ?? rascunho.proximas);
  const [avisarEquipe, setAvisarEquipe] = useState(!r);
  const [atualizar, setAtualizar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const salvar = async () => {
    setErro(null);
    if (!resumo.trim()) { setErro('Escreva o resumo: duas ou três frases sobre como o plano vai.'); return; }
    setOcupado(true);
    try {
      await acao('pj_status_salvar', {
        id: r?.id ?? null, plano_id: id, data, saude, resumo, realizacoes, proximos,
        mencionados: mencoes(`${resumo}\n${realizacoes}\n${proximos}`), avisar_equipe: avisarEquipe, atualizar_indicadores: atualizar,
      });
      await Promise.all([qc.invalidateQueries({ queryKey: chaves.status(id) }), ...doPlano(id).map(k => qc.invalidateQueries({ queryKey: k }))]);
      avisar(avisarEquipe ? 'Relatório publicado: a equipe foi avisada.' : 'Relatório salvo.');
      onFechar();
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  return (
    <Janela aberto onFechar={onFechar} tamanho="larga" titulo={r ? `Relatório de ${dataBr(r.data)}` : 'Novo relatório de status'}
      rodape={<><button className="btn ghost" onClick={onFechar}>Cancelar</button><button className="btn solid" disabled={ocupado} onClick={() => void salvar()}>{ocupado ? 'Salvando' : r ? 'Salvar' : 'Publicar'}</button></>}>
      <div className="form-grid">
        <Campo rotulo="Data" htmlFor="st-data"
          ajuda={data ? `Na ${rotuloSprint(sprintDe(pc.cadencia, dia(data)))}, de ${periodoDaSprint(pc.cadencia, sprintDe(pc.cadencia, dia(data)))}.` : undefined}>
          <CampoData id="st-data" valor={data} onMudar={setData} />
        </Campo>
        <Campo rotulo="Saúde" htmlFor="st-saude"><Escolha id="st-saude" valor={saude} opcoes={(Object.keys(SAUDE) as Saude[]).map(k => ({ valor: k, rotulo: SAUDE[k].rotulo }))} onMudar={setSaude} /></Campo>
        <Campo rotulo="Avisar a equipe" ajuda="O grupo do plano e quem está engajado.">
          <div className="n-recorte" role="radiogroup" aria-label="Avisar a equipe">
            <button type="button" role="radio" aria-checked={avisarEquipe} className={avisarEquipe ? 'on' : undefined} onClick={() => setAvisarEquipe(true)}>Sim</button>
            <button type="button" role="radio" aria-checked={!avisarEquipe} className={!avisarEquipe ? 'on' : undefined} onClick={() => setAvisarEquipe(false)}>Não</button>
          </div>
        </Campo>
        {r && (
          <Campo rotulo="Indicadores" ajuda="A fotografia é a do dia do relatório.">
            <div className="n-recorte" role="radiogroup" aria-label="Atualizar os indicadores">
              <button type="button" role="radio" aria-checked={!atualizar} className={!atualizar ? 'on' : undefined} onClick={() => setAtualizar(false)}>Manter</button>
              <button type="button" role="radio" aria-checked={atualizar} className={atualizar ? 'on' : undefined} onClick={() => setAtualizar(true)}>Atualizar</button>
            </div>
          </Campo>
        )}
      </div>
      {erro && <p className="n-erro">{erro}</p>}
      <MdEditor valor={resumo} onMudar={setResumo} rotulo="Resumo" plano={codigo} referencias={referencias} linhas={4} autoFocus
        placeholder="Como o plano vai, o que preocupa e o que se pede à gestão." />
      <MdEditor valor={realizacoes} onMudar={setRealizacoes} rotulo="Realizações" plano={codigo} referencias={referencias} linhas={5} />
      <MdEditor valor={proximos} onMudar={setProximos} rotulo="Próximos passos" plano={codigo} referencias={referencias} linhas={5} />
    </Janela>
  );
}
