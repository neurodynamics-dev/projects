/* O cronograma: a EAP (a tabela, editável como a do MS Project) e o
   Gantt lado a lado, com a mesma rolagem vertical. A tabela é a
   representação acessível (treegrid); o Gantt é o desenho dela.

   O tempo se lê em sprints: a duração aparece e se digita em sprints
   (1,5; ou 3d para dias úteis), cada tarefa mostra a sprint em que cai,
   digitar o número da sprint planeja a tarefa nela, e o Gantt abre na
   escala de sprints. Por dentro, as contas seguem em dias úteis. */

import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { acao } from '../../lib/api';
import { useEscrever, chaves } from '../../lib/consultas';
import { dataCurta, lerNumero, nomeCurto, num } from '../../lib/formato';
import { type Edicao, ordemDepois } from '../../lib/plano';
import { useNome } from '../../lib/sessao';
import type { TipoRelacao } from '../../lib/tipos';
import { type Dia, dia, hoje, iso } from '../../motor/datas';
import { avancar, progressoAgregado, recuar, reordenar, visiveis, type NoEap } from '../../motor/eap';
import { fimDaSprint, inicioDaSprint, lerDuracao, numeroSprints, rotuloSprint, rotuloSprints, sprintDe, textoDiasUteis,
  textoSprints } from '../../motor/sprints';
import type { ItemMotor } from '../../lib/plano';
import { lerPredecessoras } from '../../portabilidade/csv';
import { BotaoIcone, Escolha, Nota, Vazio } from '../../ui/blocos';
import { confirmar, useAvisos } from '../../ui/comum';
import { Ic } from '../../ui/icones';
import { usePlanoAtual } from './contexto';
import { ALTURA_CAB, ALTURA_LINHA, CabecalhoTempo, type Escala, ESCALAS, faixaDoPlano, Gantt, xDe } from './Gantt';
import { Inspetor } from './Inspetor';
import { MenuExportar } from './Exportar';

const LIG_PT: Record<string, string> = { fs: 'TI', ss: 'II', ff: 'TT', sf: 'IT' };
type Campo = 'titulo' | 'duracao' | 'inicio' | 'prazo' | 'sprint' | 'pred' | 'progresso';
type Filtro = 'todas' | 'sprint' | 'proxima' | 'criticas' | 'atrasadas' | 'minhas' | 'marcos';

/* as colunas da tabela (a mesma conta de --gt-tabela no CSS): o divisor
   entre a tabela e o gráfico para nas bordas delas */
const COLUNAS = [38, 50, 270, 88, 78, 80, 80, 90, 54, 104];
const BORDAS = COLUNAS.map((_, k) => COLUNAS.slice(0, k + 1).reduce((a, b) => a + b, 0));
const LARGURA_TABELA = BORDAS[BORDAS.length - 1];
const MIN_TABELA = BORDAS[1] + 160;
/** no celular o id e a EAP saem (a folha os zera) e fica só o nome, para o gráfico caber */
const MIN_ESTREITA = 150;
const minimo = (tela: number) => (tela && tela < 600 ? MIN_ESTREITA : MIN_TABELA);
const CHAVE_DIVISAO = 'nd.projects.divisao';
const divisaoSalva = (): number | null => {
  try { const v = Number(localStorage.getItem(CHAVE_DIVISAO)); if (v >= MIN_ESTREITA && v <= LARGURA_TABELA) return v; } catch { /* ok */ }
  return null;
};
/** sem escolha da pessoa, a tabela fica com as colunas inteiras que cabem em metade da largura: o gráfico é a outra metade */
const divisaoPadrao = (tela: number) => (tela ? tela < 600 ? MIN_ESTREITA : Math.max(MIN_TABELA, ...BORDAS.filter(b => b <= tela * 0.5)) : LARGURA_TABELA);

const CHAVE_ESCALA = 'nd.projects.escala';
/** a escala que a pessoa escolheu; sem escolha, a de sprints (a unidade de tempo da equipe) */
const escalaSalva = (): Escala => {
  try { const v = localStorage.getItem(CHAVE_ESCALA); if ((ESCALAS as readonly string[]).includes(v ?? '')) return v as Escala; } catch { /* ok */ }
  return 'sprint';
};
const NOME_ESCALA: Record<Escala, string> = { dia: 'Dia', semana: 'Semana', sprint: 'Sprint', mes: 'Mês', trimestre: 'Trimestre' };

export default function Cronograma() {
  const ctx = usePlanoAtual();
  const { dados, pc, editor, codigo } = ctx;
  const nome = useNome();
  const { escrever } = useEscrever();
  const { avisar, falhou } = useAvisos();
  const [escala, setEscala] = useState<Escala>(escalaSalva);
  const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set());
  const [sel, setSel] = useState<string | null>(null);
  const [inspetor, setInspetor] = useState(false);
  const [linhaBase, setLinhaBase] = useState(dados.linha_base.length > 0);
  const [critico, setCritico] = useState(true);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [editando, setEditando] = useState<{ id: string; campo: Campo; valor: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [divisao, setDivisao] = useState<number | null>(divisaoSalva);
  const [tela, setTela] = useState(0);
  const rolo = useRef<HTMLDivElement>(null);
  const r = pc.resultado.itens;
  const eu = dados.plano.eu.registro;
  const cad = pc.cadencia;
  const sprintAtual = sprintDe(cad, hoje());
  const porSemana = dados.plano.dias_uteis?.length || 5;
  /** 'S24: 23/11/26 a 06/12/26' */
  const dicaSprints = (a: number, b: number) =>
    `${rotuloSprints(a, b)}: ${dataCurta(iso(inicioDaSprint(cad, Math.min(a, b))))} a ${dataCurta(iso(fimDaSprint(cad, Math.max(a, b))))}`;

  useEffect(() => { try { localStorage.setItem(CHAVE_ESCALA, escala); } catch { /* ok */ } }, [escala]);

  // o Id de cada linha é a posição na EAP inteira (como o Id do MS Project)
  const idLinha = useMemo(() => new Map(pc.arvore.lista.map((n, k) => [n.item.id, k + 1])), [pc.arvore]);

  const linhas = useMemo(() => {
    const todas = visiveis(pc.arvore, recolhidos);
    if (filtro === 'todas') return todas;
    const hj = iso(hoje());
    const casa = (n: NoEap<ItemMotor>) => {
      const c = r.get(n.item.id);
      const it = n.item.cartao;
      if (!c || n.filhos.length) return false;
      if (filtro === 'sprint' || filtro === 'proxima') {
        const n = filtro === 'sprint' ? sprintAtual : sprintAtual + 1;
        return c.inicio <= iso(fimDaSprint(cad, n)) && c.prazo >= iso(inicioDaSprint(cad, n));
      }
      if (filtro === 'criticas') return c.critica;
      if (filtro === 'marcos') return it.tipo === 'marco';
      if (filtro === 'atrasadas') return it.status !== 'concluida' && c.prazo < hj;
      return it.responsavel === eu || it.pessoas.includes(eu ?? -1);
    };
    const manter = new Set<string>();
    for (const n of pc.arvore.lista) {
      if (!casa(n)) continue;
      for (let p: NoEap<ItemMotor> | null = n; p; p = p.pai) manter.add(p.item.id);
    }
    return pc.arvore.lista.filter(n => manter.has(n.item.id) && !temAncestralRecolhido(n, recolhidos));
  }, [pc.arvore, recolhidos, filtro, r, eu, cad, sprintAtual]);

  const faixa = useMemo(() => faixaDoPlano(pc, escala), [pc, escala]);
  const predecessorasTexto = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of dados.relacoes) {
      if (!LIG_PT[l.tipo]) continue;
      const ref = idLinha.get(l.de_id) ?? dados.externos.find(e => e.id === l.de_id)?.codigo ?? '?';
      const t = l.tipo === 'fs' && !l.defasagem ? '' : LIG_PT[l.tipo];
      const lag = l.defasagem ? `${l.defasagem > 0 ? '+' : ''}${l.defasagem}d` : '';
      m.set(l.para_id, [m.get(l.para_id), `${ref}${t}${lag}`].filter(Boolean).join('; '));
    }
    return m;
  }, [dados.relacoes, dados.externos, idLinha]);

  // a largura visível, para a divisão padrão e para o gráfico nunca sumir
  useEffect(() => {
    const el = rolo.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setTela(el.clientWidth));
    ro.observe(el);
    setTela(el.clientWidth);
    return () => ro.disconnect();
  }, [dados.itens.length > 0]);

  // rolar até hoje na primeira vez (na escala de sprints, até o começo da sprint atual)
  const antesDeHoje = () => (escala === 'sprint' ? inicioDaSprint(cad, sprintAtual) - 3 : hoje() - 7);
  useEffect(() => {
    const el = rolo.current;
    if (!el) return;
    const alvo = xDe(Math.max(faixa.de, Math.min(antesDeHoje(), faixa.ate)), faixa, escala);
    el.scrollLeft = Math.max(0, alvo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [escala]);

  const irHoje = () => { if (rolo.current) rolo.current.scrollLeft = Math.max(0, xDe(antesDeHoje(), faixa, escala)); };

  const itemSel = sel ? pc.arvore.porId.get(sel) ?? null : null;

  /* ---------- edição ---------- */

  const edicao = (id: string, e: Edicao) => new Map([[id, e]]);

  const moverDias = (id: string, passos: number) => {
    const c = r.get(id); const it = pc.porId.get(id);
    if (!c || !it) return;
    if (it.inicio_real) { avisar('A tarefa já começou: mude o início real no detalhe, se for o caso.', 'aviso'); return; }
    const novo = iso(dia(c.inicio) + passos);
    const cal = pc.calendario;
    const ini = cal.proximoUtil(dia(novo));
    if (it.modo === 'manual') {
      const fim = it.tipo === 'marco' ? ini : cal.fimDe(ini, Math.max(1, c.duracao));
      void ctx.salvarEdicoes(edicao(id, { inicio: iso(ini), prazo: iso(fim) }), { mensagem: `${it.codigo} movida.` });
    } else {
      // como no MS Project: arrastar uma tarefa automática põe "não iniciar antes de"
      void ctx.salvarEdicoes(edicao(id, { restricao: 'snet', restricaoData: iso(ini) }),
        { mensagem: `${it.codigo} não inicia antes de ${dataCurta(iso(ini))}.` });
    }
  };

  const esticar = (id: string, novoFim: Dia) => {
    const c = r.get(id); const it = pc.porId.get(id);
    if (!c || !it || it.tipo === 'marco') return;
    const cal = pc.calendario;
    const fim = cal.anteriorUtil(novoFim);
    const dur = Math.max(1, cal.contar(dia(c.inicio), fim));
    const e: Edicao = it.modo === 'manual' ? { duracao: dur, prazo: iso(Math.max(fim, dia(c.inicio))) } : { duracao: dur };
    void ctx.salvarEdicoes(edicao(id, e), { mensagem: textoDuracao(it.codigo, dur) });
  };

  /** 'EQUIO-12: 1,5 sprint (15 dias úteis).' */
  const textoDuracao = (codigo: string, d: number) => `${codigo}: ${textoSprints(d, pc.diasSprint)} (${textoDiasUteis(d)}).`;

  const ligar = async (de: string, para: string, tipo: TipoRelacao = 'fs', defasagem = 0) => {
    try {
      await acao('pj_relacao_salvar', { de_id: de, para_id: para, tipo, defasagem });
      await ctx.recalcularEGravar('Dependência criada.');
    } catch (e) { falhou(e); }
  };

  const commit = async () => {
    const ed = editando;
    if (!ed) return;
    setEditando(null);
    const it = pc.porId.get(ed.id);
    const c = r.get(ed.id);
    if (!it || !c) return;
    const v = ed.valor.trim();
    const cal = pc.calendario;
    try {
      if (ed.campo === 'titulo') {
        if (!v || v === it.titulo) return;
        await escrever('atividade_editar', { id: it.id, titulo: v }, [chaves.plano(ctx.id)]);
        return;
      }
      if (ed.campo === 'progresso') {
        const n = lerNumero(v.replace('%', ''));
        if (n === null || n < 0 || n > 100) { avisar('O progresso vai de 0 a 100.', 'aviso'); return; }
        if (n === it.progresso) return;
        await ctx.salvarEdicoes(edicao(it.id, { progresso: n }), { mensagem: `${it.codigo}: ${num(n, 0)}% concluída.` });
        return;
      }
      if (ed.campo === 'duracao') {
        const lida = lerDuracao(v, pc.diasSprint, porSemana);
        if (lida === null || lida > 10000) { avisar('A duração é em sprints, como 1,5, ou em dias úteis, como 3d.', 'aviso'); return; }
        // zero só quando se digita zero (vira marco); uma fração pequena fica em 1 dia útil
        const zero = (lerNumero(v.replace(/[^\d.,]/g, '')) ?? 1) === 0;
        const d = zero ? 0 : Math.max(1, lida);
        if (d === c.duracao && !(zero && it.tipo !== 'marco')) return;
        if (d === 0 && it.tipo !== 'marco') {
          await ctx.salvarEdicoes(edicao(it.id, { tipo: 'marco', duracao: 0 }), { mensagem: `${it.codigo} virou marco.` });
          return;
        }
        const e: Edicao = it.modo === 'manual' ? { duracao: d, prazo: iso(cal.fimDe(dia(c.inicio), d)) } : { duracao: d, ...(it.tipo === 'marco' ? { tipo: 'tarefa' } : {}) };
        await ctx.salvarEdicoes(edicao(it.id, e), { mensagem: textoDuracao(it.codigo, d) });
        return;
      }
      if (ed.campo === 'sprint') {
        // planejar na sprint: a tarefa não começa antes do primeiro dia útil dela
        const m = /^s?\s*(-?\d{1,4})$/i.exec(v);
        if (!m) { if (v) avisar('Digite o número da sprint, como 26 ou S26.', 'aviso'); return; }
        const n = Number(m[1]);
        if (n === sprintDe(cad, dia(c.inicio))) return;
        if (it.inicio_real) { avisar('A tarefa já começou: mude o início real no detalhe, se for o caso.', 'aviso'); return; }
        const ini = cal.proximoUtil(inicioDaSprint(cad, n));
        if (it.modo === 'manual') {
          const fim = it.tipo === 'marco' ? ini : cal.fimDe(ini, Math.max(1, c.duracao));
          await ctx.salvarEdicoes(edicao(it.id, { inicio: iso(ini), prazo: iso(fim) }), { mensagem: `${it.codigo} planejada na ${rotuloSprint(n)}.` });
        } else {
          await ctx.salvarEdicoes(edicao(it.id, { restricao: 'snet', restricaoData: iso(ini) }),
            { mensagem: `${it.codigo} planejada na ${rotuloSprint(n)}: não inicia antes de ${dataCurta(iso(ini))}.` });
        }
        return;
      }
      if (ed.campo === 'inicio' || ed.campo === 'prazo') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
        if (ed.campo === 'inicio') {
          if (v === c.inicio) return;
          const ini = cal.proximoUtil(dia(v));
          const e: Edicao = it.modo === 'manual'
            ? { inicio: iso(ini), prazo: iso(it.tipo === 'marco' ? ini : cal.fimDe(ini, Math.max(1, c.duracao))) }
            : { restricao: 'snet', restricaoData: iso(ini) };
          await ctx.salvarEdicoes(edicao(it.id, e), { mensagem: it.modo === 'manual' ? `${it.codigo} movida.` : `${it.codigo} não inicia antes de ${dataCurta(iso(ini))}.` });
        } else {
          if (v === c.prazo) return;
          if (it.tipo === 'marco') {
            const e: Edicao = it.modo === 'manual' ? { inicio: v, prazo: v } : { restricao: 'snet', restricaoData: v };
            await ctx.salvarEdicoes(edicao(it.id, e), { mensagem: `${it.codigo} em ${dataCurta(v)}.` });
            return;
          }
          // mudar o término muda a duração (o início fica)
          const fim = cal.anteriorUtil(dia(v));
          if (fim < dia(c.inicio)) { avisar('O término não pode vir antes do início.', 'aviso'); return; }
          const dur = Math.max(1, cal.contar(dia(c.inicio), fim));
          await ctx.salvarEdicoes(edicao(it.id, it.modo === 'manual' ? { duracao: dur, prazo: iso(fim) } : { duracao: dur }),
            { mensagem: textoDuracao(it.codigo, dur) });
        }
        return;
      }
      if (ed.campo === 'pred') await salvarPredecessoras(it.id, v);
    } catch (e) { falhou(e); }
  };

  /** "3; 5TI+2d; NEB-12II" → as dependências da tarefa (cria, muda e apaga) */
  const salvarPredecessoras = async (id: string, texto: string) => {
    const lidas = lerPredecessoras(texto, pc.horasDia);
    const porEap = new Map(pc.arvore.lista.map(n => [n.eap, n.item.id]));
    const porCodigo = new Map(dados.itens.map(i => [i.codigo.toUpperCase(), i.id]));
    const desejadas = new Map<string, { tipo: TipoRelacao; defasagem: number }>();
    for (const l of lidas) {
      let alvo: string | undefined;
      if (/^\d+$/.test(l.id)) alvo = pc.arvore.lista[Number(l.id) - 1]?.item.id;
      else if (/^\d+(\.\d+)+$/.test(l.id)) alvo = porEap.get(l.id);
      else alvo = porCodigo.get(l.id.toUpperCase());
      if (!alvo) { avisar(`Não achei a tarefa ${l.id}. Use o Id da linha, a EAP ou o código.`, 'aviso'); return; }
      if (alvo === id) { avisar('Uma tarefa não depende dela mesma.', 'aviso'); return; }
      desejadas.set(alvo, { tipo: l.tipo, defasagem: l.defasagem });
    }
    const atuais = dados.relacoes.filter(x => x.para_id === id && LIG_PT[x.tipo] && pc.porId.has(x.de_id));
    let mudou = false;
    for (const a of atuais) {
      const d = desejadas.get(a.de_id);
      if (!d) { await acao('pj_relacao_excluir', { id: a.id }); mudou = true; }
      else if (d.tipo !== a.tipo || d.defasagem !== a.defasagem) { await acao('pj_relacao_salvar', { id: a.id, tipo: d.tipo, defasagem: d.defasagem }); mudou = true; }
      desejadas.delete(a.de_id);
    }
    for (const [de, d] of desejadas) { await acao('pj_relacao_salvar', { de_id: de, para_id: id, tipo: d.tipo, defasagem: d.defasagem }); mudou = true; }
    if (mudou) await ctx.recalcularEGravar('Dependências atualizadas.');
  };

  const novo = async (tipo: 'tarefa' | 'marco' | 'fase') => {
    if (ocupado) return;
    setOcupado(true);
    try {
      const base = itemSel?.item.cartao ?? null;
      const paiId = base ? base.pai_id : null;
      const titulo = tipo === 'marco' ? 'Novo marco' : tipo === 'fase' ? 'Nova fase' : 'Nova tarefa';
      const ini = base ? r.get(base.id)?.prazo ?? pc.inicioProjeto : pc.inicioProjeto;
      const res = await acao<{ status: string; id: string; codigo: string }>('pj_item_criar', {
        // uma tarefa nova dura uma sprint
        plano_id: ctx.id, pai_id: paiId, ordem: ordemDepois(dados, paiId, base?.id), tipo, titulo,
        duracao: tipo === 'marco' ? 0 : pc.diasSprint, inicio: ini, status: 'a_fazer', prioridade: 'media',
      });
      await ctx.recalcularEGravar(`${res.codigo} criada.`);
      setSel(res.id);
      setEditando({ id: res.id, campo: 'titulo', valor: titulo });
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  const remover = async () => {
    if (!itemSel) return;
    const it = itemSel.item.cartao;
    const filhos = itemSel.filhos.length;
    const ok = await confirmar(`Tirar ${it.codigo} do plano?`,
      `${it.titulo}. O cartão continua no quadro do SOMA, com a descrição e os comentários; só sai do cronograma${filhos ? `, e as ${filhos} subtarefas sobem um nível` : ''}. As dependências dele são apagadas.`,
      { sim: 'Tirar do plano', perigo: true });
    if (!ok) return;
    try {
      await acao('pj_item_remover', { id: it.id, arquivar: false });
      setSel(null);
      await ctx.recalcularEGravar(`${it.codigo} saiu do plano.`);
    } catch (e) { falhou(e); }
  };

  const estrutura = async (mov: { id: string; paiId: string | null; ordem: number }[], msg: string) => {
    if (!mov.length) return;
    const m = new Map<string, Edicao>();
    for (const x of mov) m.set(x.id, { paiId: x.paiId, ordem: x.ordem });
    // quem ganha filhos vira fase (a tarefa-resumo do MS Project)
    const pai = mov[0].paiId ? pc.porId.get(mov[0].paiId) : null;
    if (pai && pai.tipo !== 'fase') {
      if (pai.tipo === 'marco') { avisar('Um marco não tem subtarefas.', 'aviso'); return; }
      m.set(pai.id, { ...(m.get(pai.id) ?? {}), tipo: 'fase' });
    }
    await ctx.salvarEdicoes(m, { mensagem: msg });
  };

  const tecla = (e: KeyboardEvent<HTMLDivElement>) => {
    if (editando) return;
    const k = linhas.findIndex(n => n.item.id === sel);
    if (e.key === 'ArrowDown') { e.preventDefault(); const n = linhas[Math.min(linhas.length - 1, k + 1)]; if (n) setSel(n.item.id); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); const n = linhas[Math.max(0, k - 1)]; if (n) setSel(n.item.id); }
    else if (e.key === 'ArrowRight' && itemSel?.filhos.length) { e.preventDefault(); setRecolhidos(s => { const n = new Set(s); n.delete(itemSel.item.id); return n; }); }
    else if (e.key === 'ArrowLeft' && itemSel?.filhos.length) { e.preventDefault(); setRecolhidos(s => new Set(s).add(itemSel.item.id)); }
    else if (e.key === 'Enter' && sel) { e.preventDefault(); setInspetor(true); }
    else if (e.key === 'F2' && sel && editor) { e.preventDefault(); setEditando({ id: sel, campo: 'titulo', valor: itemSel?.item.cartao.titulo ?? '' }); }
    else if (e.key === 'Tab' && editor && sel && e.altKey) {
      e.preventDefault();
      void estrutura(e.shiftKey ? avancar(pc.arvore, sel) : recuar(pc.arvore, sel), e.shiftKey ? 'Subiu um nível.' : 'Desceu um nível.');
    }
  };

  const alternar = (id: string) => setRecolhidos(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const celula = (n: NoEap<ItemMotor>, campo: Campo, texto: string, valorInicial: string, classe = '', dica = '') => {
    const it = n.item.cartao;
    const resumo = n.filhos.length > 0;
    const podeEditar = editor && !(resumo && campo !== 'titulo' && campo !== 'pred');
    if (editando && editando.id === it.id && editando.campo === campo) {
      const tipoInput = campo === 'inicio' || campo === 'prazo' ? 'date' : 'text';
      return (
        <div role="gridcell" className={`gt-c ${classe} editando`}>
          <input autoFocus type={tipoInput} value={editando.valor} aria-label={ROTULO[campo]}
            onChange={e => setEditando({ ...editando, valor: e.target.value })}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void commit(); } if (e.key === 'Escape') { e.preventDefault(); setEditando(null); } }}
            onBlur={() => void commit()} />
        </div>
      );
    }
    return (
      <div role="gridcell" className={`gt-c ${classe}${podeEditar ? ' ed' : ''}`}
        onDoubleClick={() => podeEditar && setEditando({ id: it.id, campo, valor: valorInicial })}
        title={[dica, podeEditar ? 'Clique duas vezes para editar' : ''].filter(Boolean).join('. ') || undefined}>
        {texto}
      </div>
    );
  };

  // a largura da tabela: a que a pessoa arrastou ou a padrão, sempre deixando o gráfico à vista
  const largura = Math.max(minimo(tela), Math.min(divisao ?? divisaoPadrao(tela), LARGURA_TABELA, tela ? tela - 160 : LARGURA_TABELA));
  const mudarDivisao = (v: number | null, gravar: boolean) => {
    const n = v === null ? null : Math.round(Math.max(minimo(tela), Math.min(v, LARGURA_TABELA)));
    setDivisao(n);
    if (gravar) try { if (n === null) localStorage.removeItem(CHAVE_DIVISAO); else localStorage.setItem(CHAVE_DIVISAO, String(n)); } catch { /* ok */ }
  };

  if (!dados.itens.length) {
    return (
      <>
        <Vazio solto titulo="O cronograma está vazio"
          texto="Crie a primeira tarefa aqui, traga as tarefas de um arquivo do MS Project, CSV ou JSON (em Ajustes), ou ponha no plano os cartões que já existem no quadro.">
          {editor ? (
            <div className="n-acoes">
              <button className="btn solid" onClick={() => void novo('tarefa')} disabled={ocupado}><Ic n="mais" />Primeira tarefa</button>
              <a className="btn ghost" href={`#/p/${codigo}/ajustes`}><Ic n="subir" />Importar</a>
            </div>
          ) : <p>Quem edita o plano são os responsáveis pelo projeto e a gestão.</p>}
        </Vazio>
      </>
    );
  }

  return (
    <div className="gt n-superficie">
      <div className="gt-barra-ferr" role="toolbar" aria-label="Cronograma">
        {editor && (
          <div className="gt-grupo">
            <button className="btn solid mini" onClick={() => void novo('tarefa')} disabled={ocupado} title="Nova tarefa abaixo da selecionada"><Ic n="mais" />Tarefa</button>
            <button className="btn ghost mini" onClick={() => void novo('marco')} disabled={ocupado} title="Novo marco abaixo da selecionada"><Ic n="marco" />Marco</button>
            <button className="btn ghost mini" onClick={() => void novo('fase')} disabled={ocupado} title="Nova fase (tarefa-resumo)"><Ic n="plano" />Fase</button>
            <span className="gt-sep" />
            <button className="n-bic" disabled={!sel} onClick={() => sel && void estrutura(avancar(pc.arvore, sel), 'Subiu um nível.')} title="Subir um nível (Alt+Shift+Tab)" aria-label="Subir um nível"><Ic n="recuar" /></button>
            <button className="n-bic" disabled={!sel} onClick={() => sel && void estrutura(recuar(pc.arvore, sel), 'Desceu um nível.')} title="Descer um nível (Alt+Tab)" aria-label="Descer um nível"><Ic n="avancar" /></button>
            <button className="n-bic" disabled={!sel} onClick={() => {
              if (!itemSel) return;
              const irmaos = itemSel.pai ? itemSel.pai.filhos : pc.arvore.raiz;
              const k = irmaos.indexOf(itemSel);
              if (k > 0) void estrutura(reordenar(pc.arvore, itemSel.item.id, { paiId: itemSel.pai?.item.id ?? null, antesDe: irmaos[k - 1].item.id }), 'Movida para cima.');
            }} title="Mover para cima" aria-label="Mover para cima"><Ic n="cima" /></button>
            <button className="n-bic" disabled={!sel} onClick={() => {
              if (!itemSel) return;
              const irmaos = itemSel.pai ? itemSel.pai.filhos : pc.arvore.raiz;
              const k = irmaos.indexOf(itemSel);
              if (k >= 0 && k < irmaos.length - 1) void estrutura(reordenar(pc.arvore, itemSel.item.id, { paiId: itemSel.pai?.item.id ?? null, antesDe: irmaos[k + 2]?.item.id ?? null }), 'Movida para baixo.');
            }} title="Mover para baixo" aria-label="Mover para baixo"><Ic n="baixo" /></button>
            <button className="n-bic" disabled={!sel} onClick={() => {
              const k = linhas.findIndex(n => n.item.id === sel);
              const ant = linhas[k - 1];
              if (ant && sel) void ligar(ant.item.id, sel);
            }} title="Ligar à tarefa de cima (término-início)" aria-label="Ligar à tarefa de cima"><Ic n="ligar" /></button>
            <button className="n-bic" disabled={!sel} onClick={() => void remover()} title="Tirar do plano" aria-label="Tirar do plano"><Ic n="lixo" /></button>
          </div>
        )}
        <div className="gt-grupo">
          <Escolha<Filtro> valor={filtro} rotulo="Filtro" onMudar={setFiltro} opcoes={[
            { valor: 'todas', rotulo: 'Todas as tarefas' },
            { valor: 'sprint', rotulo: `Só a sprint atual (${rotuloSprint(sprintAtual)})` },
            { valor: 'proxima', rotulo: `Só a próxima sprint (${rotuloSprint(sprintAtual + 1)})` },
            { valor: 'criticas', rotulo: 'Só as críticas' },
            { valor: 'atrasadas', rotulo: 'Só as atrasadas' }, { valor: 'marcos', rotulo: 'Só os marcos' }, { valor: 'minhas', rotulo: 'Só as minhas' },
          ]} />
          <button className={`n-escolha${critico ? ' on' : ''}`} aria-pressed={critico} onClick={() => setCritico(v => !v)}>Caminho crítico</button>
          <button className={`n-escolha${linhaBase ? ' on' : ''}`} aria-pressed={linhaBase} disabled={!dados.linha_base.length}
            title={dados.linha_base.length ? 'Mostrar a linha de base ativa' : 'Ainda não há linha de base (crie em Ajustes)'} onClick={() => setLinhaBase(v => !v)}>Linha de base</button>
          <BotaoIcone n="recolher" rotulo="Recolher tudo" onClick={() => setRecolhidos(new Set(pc.arvore.lista.filter(n => n.filhos.length).map(n => n.item.id)))} />
          <BotaoIcone n="expandir" rotulo="Expandir tudo" onClick={() => setRecolhidos(new Set())} />
        </div>
        <div className="gt-grupo gt-dir">
          <div className="n-recorte" role="group" aria-label="Escala do tempo">
            {ESCALAS.map(e => (
              <button key={e} className={escala === e ? 'on' : ''} aria-pressed={escala === e} onClick={() => setEscala(e)}>{NOME_ESCALA[e]}</button>
            ))}
          </div>
          <button className="btn ghost mini" onClick={irHoje}><Ic n="hoje" />Hoje</button>
          <MenuExportar />
        </div>
      </div>

      {pc.resultado.emCiclo.length > 0 && (
        <Nota tom="erro" titulo="Há um ciclo de dependências">
          {pc.resultado.emCiclo.length} tarefas dependem umas das outras em roda. O cálculo ignorou uma das ligações; abra uma delas e confira as predecessoras.
        </Nota>
      )}

      <div className={`gt-corpo-tela${inspetor && itemSel ? ' com-inspetor' : ''}`}>
        <div className="gt-area">
        <div className="gt-rolo" ref={rolo} tabIndex={0} onKeyDown={tecla} aria-label="Cronograma: use as setas para escolher a tarefa">
          <div className="gt-grade" style={{ gridTemplateColumns: `${largura}px auto` }}>
            <div className="gt-canto" id="gt-canto" role="row" style={{ height: ALTURA_CAB }}>
              <div role="columnheader" className="gt-c num">Id</div>
              <div role="columnheader" className="gt-c">EAP</div>
              <div role="columnheader" className="gt-c nomecol">Nome</div>
              <div role="columnheader" className="gt-c num" title={`Em sprints de ${pc.diasSprint} dias úteis. Para digitar em dias úteis, use d: 3d.`}>Duração</div>
              <div role="columnheader" className="gt-c" title="A sprint em que a tarefa começa e a em que termina. Digite o número de uma sprint para planejar a tarefa nela.">Sprint</div>
              <div role="columnheader" className="gt-c">Início</div>
              <div role="columnheader" className="gt-c">Término</div>
              <div role="columnheader" className="gt-c" title="Id da linha, EAP ou código; TI, II, TT, IT; +2d de defasagem">Predec.</div>
              <div role="columnheader" className="gt-c num">%</div>
              <div role="columnheader" className="gt-c">Responsável</div>
            </div>
            <div className="gt-cab"><CabecalhoTempo escala={escala} faixa={faixa} cadencia={cad} /></div>
            <div className="gt-tab" role="treegrid" aria-owns="gt-canto" aria-label="Estrutura analítica do plano" aria-rowcount={linhas.length}>
              {linhas.map(n => {
                const it = n.item.cartao;
                const c = r.get(it.id);
                if (!c) return null;
                const resumo = n.filhos.length > 0;
                const prog = resumo ? progressoAgregado(n, id => r.get(id)?.duracao ?? 1) : it.progresso;
                const atrasada = it.status !== 'concluida' && c.prazo < iso(hoje()) && !resumo;
                return (
                  <div key={it.id} role="row" aria-level={n.nivel + 1} aria-expanded={resumo ? !recolhidos.has(it.id) : undefined}
                    aria-selected={sel === it.id}
                    className={`gt-linha${sel === it.id ? ' escolhida' : ''}${resumo ? ' resumo' : ''}${c.critica && critico ? ' critica' : ''}${it.status === 'concluida' ? ' feita' : ''}`}
                    style={{ height: ALTURA_LINHA }} onClick={() => setSel(it.id)} onDoubleClick={() => { setSel(it.id); setInspetor(true); }}>
                    <div role="gridcell" className="gt-c num id">{idLinha.get(it.id)}</div>
                    <div role="gridcell" className="gt-c eap">{n.eap}</div>
                    <div role="gridcell" className="gt-c nomecol" style={{ paddingLeft: 8 + n.nivel * 16 }}>
                      {resumo ? (
                        <button className="gt-abre" onClick={e => { e.stopPropagation(); alternar(it.id); }}
                          aria-label={recolhidos.has(it.id) ? `Expandir ${it.titulo}` : `Recolher ${it.titulo}`}>
                          <Ic n={recolhidos.has(it.id) ? 'direita' : 'baixo'} />
                        </button>
                      ) : <span className="gt-abre-vazio" />}
                      {it.tipo === 'marco' && <span className="gt-ico-marco" aria-label="Marco" />}
                      {editando && editando.id === it.id && editando.campo === 'titulo' ? (
                        <input className="gt-in-nome" autoFocus value={editando.valor} aria-label="Nome"
                          onChange={e => setEditando({ ...editando, valor: e.target.value })}
                          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void commit(); } if (e.key === 'Escape') { e.preventDefault(); setEditando(null); } }}
                          onBlur={() => void commit()} />
                      ) : (
                        <span className={`gt-nome${editor ? ' ed' : ''}`} title={`${it.codigo} ${it.titulo}`}
                          onDoubleClick={e => { if (!editor) return; e.stopPropagation(); setEditando({ id: it.id, campo: 'titulo', valor: it.titulo }); }}>
                          {it.titulo}
                        </span>
                      )}
                      {c.conflitos.length > 0 && <span className="gt-conf" title={c.conflitos.join(', ')}><Ic n="alerta" /></span>}
                      {it.modo === 'manual' && <span className="gt-manual" title="Agendada à mão">M</span>}
                      {it.restricao !== 'asap' && it.modo !== 'manual' && <span className="gt-restr" title={`Restrição: ${it.restricao.toUpperCase()} ${dataCurta(it.restricao_data)}`}>R</span>}
                    </div>
                    {it.tipo === 'marco' && !resumo
                      ? celula(n, 'duracao', 'marco', '0', 'num', 'Sem duração')
                      : celula(n, 'duracao', textoSprints(c.duracao, pc.diasSprint), numeroSprints(c.duracao, pc.diasSprint), 'num', textoDiasUteis(c.duracao))}
                    {(() => {
                      const a = sprintDe(cad, dia(c.inicio)), b = sprintDe(cad, dia(c.prazo));
                      return celula(n, 'sprint', rotuloSprints(a, b), String(a), `spr${a <= sprintAtual && sprintAtual <= b ? ' agora' : ''}`, dicaSprints(a, b));
                    })()}
                    {celula(n, 'inicio', dataCurta(c.inicio), c.inicio)}
                    {celula(n, 'prazo', dataCurta(c.prazo), c.prazo, atrasada ? 'atrasada' : '')}
                    {celula(n, 'pred', predecessorasTexto.get(it.id) ?? '', predecessorasTexto.get(it.id) ?? '', 'pred')}
                    {celula(n, 'progresso', `${num(prog, 0)}%`, String(it.progresso), 'num')}
                    <div role="gridcell" className="gt-c resp" title={it.responsavel ? nome(it.responsavel) : ''}>{it.responsavel ? nomeCurto(nome(it.responsavel)) : ''}</div>
                  </div>
                );
              })}
            </div>
            <div className="gt-desenho">
              <Gantt linhas={linhas} pc={pc} escala={escala} faixa={faixa} selecionado={sel} onSelecionar={setSel}
                onAbrir={id => { setSel(id); setInspetor(true); }} linhaBase={linhaBase && dados.linha_base.length > 0} critico={critico}
                editavel={editor} onMover={moverDias} onEsticar={esticar} onLigar={(de, para) => void ligar(de, para)} />
            </div>
          </div>
        </div>
        <Divisor largura={largura} min={minimo(tela)} max={Math.min(LARGURA_TABELA, tela ? tela - 160 : LARGURA_TABELA)}
          onMudar={mudarDivisao} />
        </div>
        {inspetor && itemSel && (
          <Inspetor no={itemSel} onFechar={() => setInspetor(false)} onSelecionar={setSel} />
        )}
      </div>
      <p className="gt-legenda">
        <span><i className="lg-barra" /> feito</span>
        <span><i className="lg-barra falta" /> a fazer</span>
        <span><i className="lg-barra folga" /> folga</span>
        <span><i className="lg-barra critica" /> caminho crítico</span>
        <span><i className="lg-resumo" /> fase</span>
        <span><i className="lg-marco" /> marco</span>
        <span><i className="lg-lb" /> linha de base</span>
        <span><i className="lg-hoje" /> hoje</span>
        <span><i className="lg-sprint" /> sprint atual ({rotuloSprint(sprintAtual)})</span>
        {editor && <span className="gt-dica-ed">Arraste a barra para mudar o início, a ponta para a duração e a bolinha até outra barra para ligar. Clique duas vezes numa célula para editar.</span>}
      </p>
    </div>
  );
}

const ROTULO: Record<Campo, string> = {
  titulo: 'Nome', duracao: 'Duração em sprints', inicio: 'Início', prazo: 'Término', sprint: 'Sprint em que a tarefa começa',
  pred: 'Predecessoras', progresso: 'Porcentagem concluída',
};

function temAncestralRecolhido(n: NoEap<ItemMotor>, recolhidos: Set<string>): boolean {
  for (let p = n.pai; p; p = p.pai) if (recolhidos.has(p.item.id)) return true;
  return false;
}

/** O divisor entre a tabela e o gráfico: arrasta com o mouse ou o dedo,
    anda pelas setas do teclado e volta ao padrão com dois cliques. */
function Divisor({ largura, min, max, onMudar }: {
  largura: number; min: number; max: number; onMudar: (v: number | null, gravar: boolean) => void;
}) {
  const inicio = useRef<{ x: number; l: number } | null>(null);
  const [arrastando, setArrastando] = useState(false);
  return (
    <div className={`gt-divisor${arrastando ? ' arrastando' : ''}`} style={{ left: largura + 1 }}
      role="separator" aria-orientation="vertical" aria-label="Divisão entre a tabela e o gráfico"
      aria-valuenow={largura} aria-valuemin={min} aria-valuemax={max} tabIndex={0}
      title="Arraste para mudar a largura da tabela; dois cliques voltam ao padrão"
      onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); inicio.current = { x: e.clientX, l: largura }; setArrastando(true); }}
      onPointerMove={e => { if (inicio.current) onMudar(inicio.current.l + e.clientX - inicio.current.x, false); }}
      onPointerUp={e => {
        if (!inicio.current) return;
        onMudar(inicio.current.l + e.clientX - inicio.current.x, true);
        inicio.current = null;
        setArrastando(false);
      }}
      onPointerCancel={() => { inicio.current = null; setArrastando(false); }}
      onDoubleClick={() => onMudar(null, true)}
      onKeyDown={e => {
        const passo = e.shiftKey ? 80 : 24;
        const v = e.key === 'ArrowLeft' ? largura - passo : e.key === 'ArrowRight' ? largura + passo
          : e.key === 'Home' ? min : e.key === 'End' ? max : null;
        if (v === null) return;
        e.preventDefault();
        onMudar(v, true);
      }} />
  );
}
