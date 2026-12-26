/* O quadro kanban do plano, feito do zero sobre o dnd-kit (arrastar com
   mouse, toque e teclado, com leitor de tela). Os cartões são as tarefas
   do plano (os cartões do SOMA): mover entre colunas troca o campo do
   cartão pelo atividade_editar do portal (o histórico e os avisos são os
   de sempre). Um plano pode ter vários quadros: por status, por sprint,
   por responsável, por fase, por prioridade ou com colunas próprias; cada
   um com limite de cartões por coluna (WIP), raias e filtros.

   O por sprint tem a sprint atual e as próximas: o cartão fica na sprint
   em que a tarefa começa (a atrasada, na atual). Soltar numa sprint
   planeja a tarefa nela, como arrastar no Gantt: "não iniciar antes de"
   o começo da sprint, recalculando o cronograma; se as dependências não
   deixam, o quadro diz por quê e não muda nada. */

import {
  type Announcements, type CollisionDetection, closestCenter, DndContext, type DragEndEvent, type DragOverEvent, DragOverlay,
  type DragStartEvent, KeyboardCode, type KeyboardCoordinateGetter, KeyboardSensor, MeasuringStrategy, MouseSensor, pointerWithin,
  rectIntersection, TouchSensor, useDroppable, useSensor, useSensors,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { type CSSProperties, type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { acao, type Resposta } from '../../lib/api';
import { dataBr, dataCurta } from '../../lib/formato';
import { type Edicao, type LinhaSalvar, planejar, textoDirecionador } from '../../lib/plano';
import { ir } from '../../lib/rota';
import { ativoNaEquipe, useNome, useSessao } from '../../lib/sessao';
import type { ColunaQuadro, ConfigQuadro, Item, Quadro as TQuadro, TipoQuadro } from '../../lib/tipos';
import { dia, hoje, iso } from '../../motor/datas';
import {
  fimDaSprint, inicioDaSprint, periodoDaSprint, rotuloSprint, rotuloSprints, sprintDe, sprintDoCartao, sprintsDaTarefa,
} from '../../motor/sprints';
import { Busca, Campo, Escolha, Janela, Marcavel, type Opcao, Recorte, Retrato, Retratos, Vazio } from '../../ui/blocos';
import { confirmar, MARCA_STATUS, PRIORIDADE, STATUS_CARTAO, TOM_PRIORIDADE, useAvisos } from '../../ui/comum';
import { Ic, MarcaEstado } from '../../ui/icones';
import { junta } from '../../ui/junta';
import { ConteudoTarefa } from '../Tarefa';
import { usePlanoAtual } from './contexto';

type Raias = NonNullable<ConfigQuadro['raias']>;

interface Coluna {
  chave: string;
  rotulo: string;
  sub?: string;
  wip: number | null;
  /** aceita cartões (a coluna "A distribuir" do quadro manual não aceita) */
  recebe: boolean;
  conclui?: boolean;
  /** a linha de baixo do cabeçalho (no quadro por sprint, as datas) */
  nota?: string;
  /** a sprint atual (destacada) */
  atual?: boolean;
}
interface Raia { chave: string; rotulo: string }

const SEP = '\u0001';
const cont = (raia: string, col: string) => `${raia}${SEP}${col}`;
const partes = (c: string) => { const k = c.indexOf(SEP); return { raia: c.slice(0, k), col: c.slice(k + 1) }; };
const SEM_COLUNA = '__sem';
/** a coluna das sprints depois das que o quadro mostra */
const DEPOIS = 'depois';
/** quantas sprints depois da atual o quadro por sprint mostra (config.sprints, de 1 a 8) */
const sprintsAFrente = (c: ConfigQuadro) => { const n = Number(c.sprints); return Number.isInteger(n) && n >= 1 && n <= 8 ? n : 3; };
/** '07/12' */
type FiltroSprint = 'todas' | 'atual' | 'proxima';
const FILTROS_SPRINT: Opcao<FiltroSprint>[] = [
  { valor: 'todas', rotulo: 'Todas as sprints' },
  { valor: 'atual', rotulo: 'Sprint atual' },
  { valor: 'proxima', rotulo: 'Próxima sprint' },
];
/** quando o último arrasto terminou (o clique que vem logo depois não abre o cartão) */
const ultimoArrasto = { t: 0 };

const TIPOS: Opcao<TipoQuadro>[] = [
  { valor: 'status', rotulo: 'Por status', sub: 'Backlog, a fazer, fazendo, revisão, concluída' },
  { valor: 'sprint', rotulo: 'Por sprint', sub: 'A sprint atual e as próximas (mover planeja a tarefa na sprint)' },
  { valor: 'responsavel', rotulo: 'Por responsável', sub: 'Uma coluna por pessoa' },
  { valor: 'fase', rotulo: 'Por fase', sub: 'As fases do cronograma (mover troca a fase)' },
  { valor: 'prioridade', rotulo: 'Por prioridade', sub: 'Urgente, alta, média, baixa' },
  { valor: 'manual', rotulo: 'Colunas próprias', sub: 'Você define as colunas (ex.: um fluxo de aprovação)' },
];
const RAIAS: Opcao<Raias>[] = [
  { valor: 'nenhuma', rotulo: 'Sem raias' },
  { valor: 'responsavel', rotulo: 'Raias por responsável' },
  { valor: 'prioridade', rotulo: 'Raias por prioridade' },
  { valor: 'fase', rotulo: 'Raias por fase' },
  { valor: 'etiqueta', rotulo: 'Raias por etiqueta' },
];

export default function Quadro({ quadroId }: { quadroId: string | null }) {
  const ctx = usePlanoAtual();
  const { dados, codigo, editor } = ctx;
  const quadros = useMemo(() => [...dados.quadros].sort((a, b) => a.ordem - b.ordem), [dados.quadros]);
  const quadro = quadroId ? quadros.find(q => q.id === quadroId) ?? null : quadros[0] ?? null;
  const [editando, setEditando] = useState<TQuadro | 'novo' | null>(null);

  if (quadroId && !quadros.some(q => q.id === quadroId)) {
    return (
      <Vazio titulo="Quadro não encontrado" texto="Ele pode ter sido excluído.">
        <a className="btn ghost mini" href={`#/p/${codigo}/quadro`}>Abrir o quadro principal</a>
      </Vazio>
    );
  }

  return (
    <div className="qd">
      <div className="qd-topo">
        <nav className="n-secoes qd-abas" aria-label="Quadros do plano">
          {quadros.length === 0 && <a className="on" aria-current="page" href={`#/p/${codigo}/quadro`}>Por status</a>}
          {quadros.map(q => (
            <a key={q.id} href={`#/p/${codigo}/quadro/${q.id}`} className={quadro?.id === q.id ? 'on' : ''} aria-current={quadro?.id === q.id ? 'page' : undefined}>{q.nome}</a>
          ))}
        </nav>
        {editor && (
          <div className="qd-acoes">
            {quadro && <button className="btn ghost mini" onClick={() => setEditando(quadro)}><Ic n="ajustes" />Configurar</button>}
            <button className="btn ghost mini" onClick={() => setEditando('novo')}><Ic n="mais" />Novo quadro</button>
          </div>
        )}
      </div>
      <Kanban key={quadro?.id ?? 'status'} quadro={quadro} />
      {editando && <EditorQuadro quadro={editando === 'novo' ? null : editando} onFechar={() => setEditando(null)} />}
    </div>
  );
}

/* ---------------- o quadro ---------------- */

function Kanban({ quadro }: { quadro: TQuadro | null }) {
  const { dados, pc, id: planoId, editor, recarregar, recalcularEGravar, salvarLinhas } = usePlanoAtual();
  const s = useSessao();
  const nome = useNome();
  const { avisar, falhou } = useAvisos();
  const eu = s.perfil.registro;
  const tipo: TipoQuadro = quadro?.tipo ?? 'status';
  const config: ConfigQuadro = quadro?.config ?? {};
  const chaveRaias = `nd.projects.raias.${quadro?.id ?? planoId}`;
  const [raias, setRaias] = useState<Raias>(() => (localStorage.getItem(chaveRaias) as Raias | null) ?? config.raias ?? 'nenhuma');
  const [busca, setBusca] = useState('');
  const [minhas, setMinhas] = useState(false);
  const [criticas, setCriticas] = useState(false);
  const [semConcluidas, setSemConcluidas] = useState(false);
  const [filtroSprint, setFiltroSprint] = useState<FiltroSprint>('todas');
  const [aberto, setAberto] = useState<string | null>(null);
  const [recolhidas, setRecolhidas] = useState<Set<string>>(new Set());
  useEffect(() => { localStorage.setItem(chaveRaias, raias); }, [raias, chaveRaias]);

  // as mudanças otimistas (até a releitura chegar)
  const [local, setLocal] = useState<Map<string, { col: string; raia: string; ordem: number }>>(new Map());
  useEffect(() => { setLocal(new Map()); }, [dados]);

  const manual = useMemo(() => new Map((quadro?.cartoes ?? []).map(c => [c.atividade_id, c])), [quadro]);
  const fases = useMemo(() => pc.arvore.lista.filter(n => n.item.cartao.tipo === 'fase' || n.filhos.length > 0), [pc]);
  const folha = useCallback((it: Item) => it.tipo !== 'fase' && !(pc.arvore.porId.get(it.id)?.filhos.length), [pc]);

  /* as sprints: a atual, quantas o quadro mostra e a de cada cartão (pelo cronograma calculado) */
  const cad = pc.cadencia;
  const hj = hoje();
  const atual = sprintDe(cad, hj);
  const aFrente = sprintsAFrente(config);
  const sprintDoItem = useCallback((it: Item) => {
    const c = pc.resultado.itens.get(it.id);
    const ini = it.inicio_real ?? c?.inicio ?? null, fim = it.fim_real ?? c?.prazo ?? null;
    return sprintDoCartao(cad, hj, ini ? dia(ini) : null, fim ? dia(fim) : null, it.status === 'concluida');
  }, [pc, cad, hj]);
  const naSprint = useCallback((it: Item, n: number) => {
    const c = pc.resultado.itens.get(it.id);
    if (!c) return false;
    const sp = sprintsDaTarefa(cad, hj, dia(it.inicio_real ?? c.inicio), dia(it.fim_real ?? c.prazo), it.status === 'concluida');
    return sp.de <= n && n <= sp.ate;
  }, [pc, cad, hj]);

  /* as colunas */
  const colunas: Coluna[] = useMemo(() => {
    const wip = (k: string) => { const v = config.wip?.[k]; return typeof v === 'number' && v > 0 ? v : null; };
    switch (tipo) {
      case 'status':
        return (Object.keys(STATUS_CARTAO) as (keyof typeof STATUS_CARTAO)[]).map(k => ({ chave: k, rotulo: STATUS_CARTAO[k], wip: wip(k), recebe: true, conclui: k === 'concluida' }));
      case 'prioridade':
        return (['urgente', 'alta', 'media', 'baixa'] as const).map(k => ({ chave: k, rotulo: PRIORIDADE[k], wip: wip(k), recebe: true }));
      case 'responsavel': {
        const regs = new Set<number>();
        for (const i of dados.itens) if (folha(i) && i.responsavel) regs.add(i.responsavel);
        for (const e of dados.engajamentos) regs.add(e.registro);
        const lista = [...regs].filter(r => { const m = s.porRegistro.get(r); return !m || ativoNaEquipe(m) || dados.itens.some(i => i.responsavel === r); })
          .sort((a, b) => nome(a).localeCompare(nome(b), 'pt-BR'));
        return [{ chave: '', rotulo: 'Sem responsável', wip: wip(''), recebe: true },
          ...lista.map(r => ({ chave: String(r), rotulo: nome(r), wip: wip(String(r)), recebe: true }))];
      }
      case 'fase':
        return [{ chave: '', rotulo: 'Fora de fase', wip: wip(''), recebe: true },
          ...fases.map(n => ({ chave: n.item.id, rotulo: n.item.cartao.titulo, sub: n.eap, wip: wip(n.item.id), recebe: n.item.cartao.tipo === 'fase' }))];
      case 'sprint': {
        const w = wip('sprint');
        const lista: Coluna[] = [];
        for (let n = atual; n <= atual + aFrente; n++) {
          lista.push({ chave: String(n), rotulo: rotuloSprint(n), nota: `${n === atual ? 'Atual: ' : ''}${periodoDaSprint(cad, n)}`, wip: w, recebe: true, atual: n === atual });
        }
        return [...lista, { chave: DEPOIS, rotulo: 'Mais adiante', nota: `${rotuloSprint(atual + aFrente + 1)} em diante`, wip: null, recebe: false }];
      }
      case 'manual': {
        const cols = [...(quadro?.colunas ?? [])].sort((a, b) => a.ordem - b.ordem);
        const soltos = dados.itens.some(i => folha(i) && !manual.has(i.id));
        return [
          ...(soltos || !cols.length ? [{ chave: SEM_COLUNA, rotulo: 'A distribuir', wip: null, recebe: false }] : []),
          ...cols.map(c => ({ chave: c.id, rotulo: c.nome, wip: c.wip, recebe: true, conclui: c.conclui })),
        ];
      }
    }
  }, [tipo, config.wip, dados, folha, s.porRegistro, nome, fases, quadro, manual, atual, aFrente, cad]);

  const colDe = useCallback((it: Item): string => {
    switch (tipo) {
      case 'status': return it.status;
      case 'prioridade': return it.prioridade;
      case 'responsavel': return it.responsavel ? String(it.responsavel) : '';
      case 'fase': return it.pai_id ?? '';
      case 'manual': return manual.get(it.id)?.coluna_id ?? SEM_COLUNA;
      case 'sprint': { const n = sprintDoItem(it); return n === 'feitas' ? n : n > atual + aFrente ? DEPOIS : String(n); }
    }
  }, [tipo, manual, sprintDoItem, atual, aFrente]);
  const ordemDe = useCallback((it: Item) => (tipo === 'manual' ? manual.get(it.id)?.ordem ?? Number.MAX_SAFE_INTEGER : it.ordem_cartao ?? 0), [tipo, manual]);

  /* as raias */
  const raiaDe = useCallback((it: Item): string => {
    switch (raias) {
      case 'responsavel': return it.responsavel ? String(it.responsavel) : '';
      case 'prioridade': return it.prioridade;
      case 'fase': return it.pai_id ?? '';
      case 'etiqueta': return it.etiquetas[0] ?? '';
      default: return '';
    }
  }, [raias]);

  /* os cartões filtrados */
  const cartoes = useMemo(() => {
    const t = busca.trim().toLowerCase();
    // o filtro pela sprint (nos outros quadros; no por sprint, as colunas já são as sprints)
    const alvo = tipo === 'sprint' || filtroSprint === 'todas' ? null : filtroSprint === 'atual' ? atual : atual + 1;
    return dados.itens.filter(i => folha(i)
      && (!t || i.codigo.toLowerCase().includes(t) || i.titulo.toLowerCase().includes(t) || i.etiquetas.some(e => e.toLowerCase().includes(t)))
      && (!minhas || i.responsavel === eu || (eu !== null && i.pessoas.includes(eu)))
      && (!criticas || pc.resultado.itens.get(i.id)?.critica)
      && (!semConcluidas || i.status !== 'concluida')
      // no por sprint, o que terminou antes da sprint atual sai do quadro
      && (tipo !== 'sprint' || sprintDoItem(i) !== 'feitas')
      && (alvo === null || naSprint(i, alvo)));
  }, [dados.itens, folha, busca, minhas, criticas, semConcluidas, eu, pc, tipo, filtroSprint, atual, sprintDoItem, naSprint]);
  const porId = useMemo(() => new Map(dados.itens.map(i => [i.id, i])), [dados.itens]);

  const listaRaias: Raia[] = useMemo(() => {
    if (raias === 'nenhuma') return [{ chave: '', rotulo: '' }];
    const ks = new Set(cartoes.map(i => local.get(i.id)?.raia ?? raiaDe(i)));
    const rot = (k: string) => {
      if (raias === 'responsavel') return k ? nome(Number(k)) : 'Sem responsável';
      if (raias === 'prioridade') return PRIORIDADE[k as keyof typeof PRIORIDADE] ?? k;
      if (raias === 'fase') return k ? porId.get(k)?.titulo ?? 'Fase' : 'Fora de fase';
      return k || 'Sem etiqueta';
    };
    const ordem = (k: string) => raias === 'prioridade' ? ['urgente', 'alta', 'media', 'baixa'].indexOf(k)
      : raias === 'fase' ? (k ? pc.arvore.lista.findIndex(n => n.item.id === k) : 1e6) : 0;
    return [...ks].map(k => ({ chave: k, rotulo: rot(k) }))
      .sort((a, b) => ordem(a.chave) - ordem(b.chave) || (a.chave === '' ? 1 : b.chave === '' ? -1 : a.rotulo.localeCompare(b.rotulo, 'pt-BR')));
  }, [raias, cartoes, local, raiaDe, nome, porId, pc]);

  /* os contêineres (raia × coluna) com os ids em ordem */
  const base = useMemo(() => {
    const m: Record<string, string[]> = {};
    for (const r of listaRaias) for (const c of colunas) m[cont(r.chave, c.chave)] = [];
    const ord = new Map<string, number>();
    for (const i of cartoes) {
      const o = local.get(i.id);
      const k = cont(o?.raia ?? (raias === 'nenhuma' ? '' : raiaDe(i)), o?.col ?? colDe(i));
      ord.set(i.id, o?.ordem ?? ordemDe(i));
      (m[k] ??= []).push(i.id);
    }
    for (const k of Object.keys(m)) m[k].sort((a, b) => (ord.get(a)! - ord.get(b)!) || (porId.get(a)!.codigo < porId.get(b)!.codigo ? -1 : 1));
    return { m, ord };
  }, [listaRaias, colunas, cartoes, local, raias, raiaDe, colDe, ordemDe, porId]);

  const [arrasto, setArrasto] = useState<{ id: string; origem: string; itens: Record<string, string[]> } | null>(null);
  const itens = arrasto?.itens ?? base.m;
  const contagem = useMemo(() => {
    const n = new Map<string, number>();
    for (const [k, v] of Object.entries(itens)) { const { col } = partes(k); n.set(col, (n.get(col) ?? 0) + v.length); }
    return n;
  }, [itens]);

  const podeMover = useCallback((it: Item) => editor || it.responsavel === eu || (eu !== null && it.pessoas.includes(eu)), [editor, eu]);

  const sensores = useSensors(
    // mouse: arrasta depois de 6 px; toque: segurar um instante (assim o dedo ainda rola a página)
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: coordenadasDoTeclado,
      keyboardCodes: { start: [KeyboardCode.Space], cancel: [KeyboardCode.Esc], end: [KeyboardCode.Space, KeyboardCode.Enter] },
    }),
  );

  // primeiro o que está sob o ponteiro; se não houver, o mais perto
  const colisao: CollisionDetection = useCallback(args => {
    const sob = pointerWithin(args);
    if (sob.length) {
      const cartao = sob.find(c => !String(c.id).includes(SEP));
      return cartao ? [cartao] : sob;
    }
    const r = rectIntersection(args);
    return r.length ? r : closestCenter(args);
  }, []);

  const achar = (id: string, mapa: Record<string, string[]>) => (id in mapa ? id : Object.keys(mapa).find(k => mapa[k].includes(id)));
  const colunaPorChave = useMemo(() => new Map(colunas.map(c => [c.chave, c])), [colunas]);

  const inicio = (e: DragStartEvent) => {
    ultimoArrasto.t = Date.now();
    const id = String(e.active.id);
    const origem = achar(id, base.m);
    if (!origem) return;
    setArrasto({ id, origem, itens: Object.fromEntries(Object.entries(base.m).map(([k, v]) => [k, [...v]])) });
  };

  const sobre = (e: DragOverEvent) => {
    const { active, over } = e;
    if (!over || !arrasto) return;
    const id = String(active.id), alvo = String(over.id);
    const de = achar(id, arrasto.itens), para = achar(alvo, arrasto.itens);
    if (!de || !para || de === para) return;
    if (!colunaPorChave.get(partes(para).col)?.recebe) return;
    if (partes(para).raia !== partes(de).raia && !(raias === 'responsavel' || raias === 'prioridade')) return;
    setArrasto(a => {
      if (!a) return a;
      const n = { ...a.itens };
      const daLista = n[de].filter(x => x !== id);
      const paraLista = [...n[para]];
      let k = alvo in n ? paraLista.length : paraLista.indexOf(alvo);
      if (k >= 0 && !(alvo in n)) {
        const abaixo = active.rect.current.translated && active.rect.current.translated.top > over.rect.top + over.rect.height / 2;
        if (abaixo) k += 1;
      }
      paraLista.splice(k < 0 ? paraLista.length : k, 0, id);
      n[de] = daLista;
      n[para] = paraLista;
      return { ...a, itens: n };
    });
  };

  const fim = (e: DragEndEvent) => {
    ultimoArrasto.t = Date.now();
    const a = arrasto;
    setArrasto(null);
    const { active, over } = e;
    if (!a || !over) return;
    const id = String(active.id);
    const destino = achar(id, a.itens);
    if (!destino) return;
    let lista = a.itens[destino];
    const alvo = String(over.id);
    if (!(alvo in a.itens) && lista.includes(alvo) && alvo !== id) lista = arrayMove(lista, lista.indexOf(id), lista.indexOf(alvo));
    void gravarMovimento(id, a.origem, destino, lista);
  };

  /** O primeiro dia útil em que a tarefa pode começar na sprint n (na atual, de hoje em diante). */
  const comecoNaSprint = (n: number) => pc.calendario.proximoUtil(Math.max(inicioDaSprint(cad, n), hj));

  /** Planejar a tarefa na sprint n, como arrastar no Gantt: a automática
      ganha "não iniciar antes de" o começo da sprint; a manual vai inteira
      para lá. A prévia recalcula o plano: se as dependências não deixam a
      tarefa começar na sprint, devolve o porquê (e nada se grava). */
  const planejarNaSprint = (it: Item, n: number): { linhas: LinhaSalvar[]; mensagem: string } | string => {
    if (!editor) return 'Mudar a tarefa de sprint replaneja o cronograma: é de quem edita o plano.';
    if (it.status === 'concluida') return `${it.codigo} já está concluída.`;
    if (it.inicio_real) return `${it.codigo} já começou e fica na sprint atual. Se ela parou, ajuste o início real no detalhe.`;
    const c = pc.resultado.itens.get(it.id);
    if (!c) return `${it.codigo} não está no cronograma.`;
    const cal = pc.calendario;
    const ini = comecoNaSprint(n);
    const e: Edicao = it.modo === 'manual'
      ? { inicio: iso(ini), prazo: iso(it.tipo === 'marco' ? ini : cal.fimDe(ini, Math.max(1, c.duracao))) }
      : { restricao: 'snet', restricaoData: iso(ini) };
    const { pc: depois, linhas } = planejar(dados, new Map([[it.id, e]]));
    const novo = depois.resultado.itens.get(it.id);
    const cai = novo ? sprintDe(cad, dia(novo.inicio)) : n;
    if (novo && cai > n) {
      return `${it.codigo} não cabe na ${rotuloSprint(n)}: só pode começar na ${rotuloSprint(cai)}. ${textoDirecionador(novo, porId, dados.externos)}`;
    }
    return { linhas, mensagem: it.modo === 'manual' ? `${it.codigo} planejada na ${rotuloSprint(n)}.`
      : `${it.codigo} planejada na ${rotuloSprint(n)}: não inicia antes de ${dataCurta(iso(ini))}.` };
  };

  const gravarMovimento = async (id: string, origem: string, destino: string, lista: string[]) => {
    const it = porId.get(id);
    if (!it) return;
    const o = partes(origem), d = partes(destino);
    const k = lista.indexOf(id);
    const antes = base.m[origem]?.indexOf(id);
    if (origem === destino && antes === k) return;
    const col = colunaPorChave.get(d.col);
    if (!col?.recebe) return;
    if (!podeMover(it)) { avisar('Só quem edita o plano, o responsável ou as pessoas do cartão podem movê-lo.', 'aviso'); return; }
    // no por sprint, mudar de sprint replaneja a tarefa (a prévia diz antes se ela cabe)
    let replano: { linhas: LinhaSalvar[]; mensagem: string } | null = null;
    if (tipo === 'sprint' && o.col !== d.col) {
      const r = planejarNaSprint(it, Number(d.col));
      if (typeof r === 'string') { avisar(r, 'aviso'); return; }
      replano = r;
    }
    // o limite da coluna (o banco confere de novo)
    if (o.col !== d.col && col.wip !== null) {
      const n = Object.entries(base.m).reduce((t, [kk, v]) => t + (partes(kk).col === d.col ? v.filter(x => x !== id).length : 0), 0);
      if (n >= col.wip && config.wip_estrito) { avisar(`A coluna ${col.rotulo} está no limite de ${col.wip} cartões. Termine algo antes de puxar outro.`, 'aviso'); return; }
    }
    const oa = k > 0 ? base.ord.get(lista[k - 1]) : undefined;
    const od = k < lista.length - 1 ? base.ord.get(lista[k + 1]) : undefined;
    const ordem = oa !== undefined && od !== undefined ? (oa + od) / 2 : oa !== undefined ? oa + 1 : od !== undefined ? od - 1 : 1;
    setLocal(m => new Map(m).set(id, { col: d.col, raia: d.raia, ordem }));
    try {
      let r: Resposta | null = null;
      if (quadro) r = await acao('pj_quadro_mover', { quadro_id: quadro.id, atividade_id: id, para: d.col, ordem });
      else if (editor) {
        // o quadro padrão passa a existir no primeiro movimento de quem edita o plano
        const novo = await acao('pj_quadro_salvar', { plano_id: planoId, nome: 'Por status', tipo: 'status', config: { raias } });
        r = await acao('pj_quadro_mover', { quadro_id: novo.id, atividade_id: id, para: d.col, ordem });
      } else r = await acao('atividade_editar', { id, status: d.col, ordem });
      if (d.raia !== o.raia) {
        if (raias === 'responsavel') await acao('atividade_editar', { id, responsavel: d.raia ? Number(d.raia) : null });
        if (raias === 'prioridade') await acao('atividade_editar', { id, prioridade: d.raia });
      }
      if (r?.acima_do_limite) avisar(`${col.rotulo} passou do limite: ${String(r.n)} cartões para ${String(r.wip)}.`, 'aviso');
      if (replano) {
        // a data, pelo cronograma: uma gravação só, já recalculada
        const ok = replano.linhas.length ? await salvarLinhas(replano.linhas, replano.mensagem) : (await recarregar(), true);
        if (!ok) setLocal(m => { const n = new Map(m); n.delete(id); return n; });
        return;
      }
      const mexeuNoCronograma = (tipo === 'status' && o.col !== d.col) || tipo === 'fase' || (tipo === 'manual' && col.conclui);
      if (mexeuNoCronograma) await recalcularEGravar(); else await recarregar();
    } catch (err) {
      setLocal(m => { const n = new Map(m); n.delete(id); return n; });
      falhou(err);
    }
  };

  const criar = async (colChave: string, raiaChave: string, titulo: string) => {
    const p: Record<string, unknown> = { plano_id: planoId, titulo, tipo: 'tarefa' };
    if (tipo === 'status') p.status = colChave;
    if (tipo === 'prioridade') p.prioridade = colChave;
    if (tipo === 'responsavel' && colChave) p.responsavel = Number(colChave);
    if (tipo === 'fase' && colChave) p.pai_id = colChave;
    if (raias === 'responsavel' && raiaChave) p.responsavel = Number(raiaChave);
    if (raias === 'prioridade' && raiaChave) p.prioridade = raiaChave;
    if (raias === 'fase' && raiaChave && tipo !== 'fase') p.pai_id = raiaChave;
    if (tipo === 'sprint') {
      // a tarefa nova é da sprint da coluna: começa nela (não antes) e vai até o fim dela
      const n = Number(colChave);
      const ini = comecoNaSprint(n);
      const fim = Math.max(ini, pc.calendario.anteriorUtil(fimDaSprint(cad, n)));
      Object.assign(p, { inicio: iso(ini), duracao: Math.max(1, pc.calendario.contar(ini, fim)), prazo: iso(fim), restricao: 'snet', restricao_data: iso(ini) });
    }
    try {
      const r = await acao<Resposta & { codigo?: string }>('pj_item_criar', p);
      if (quadro && tipo === 'manual' && r.id) await acao('pj_quadro_mover', { quadro_id: quadro.id, atividade_id: r.id, para: colChave });
      await recalcularEGravar(`${r.codigo ?? 'Tarefa'} criada.`);
      return true;
    } catch (e) { falhou(e); return false; }
  };

  const nomeCont = (c: string) => {
    const { raia, col } = partes(c);
    const rc = colunaPorChave.get(col)?.rotulo ?? col;
    const rr = listaRaias.find(r => r.chave === raia)?.rotulo;
    return rr ? `${rc}, raia ${rr}` : rc;
  };
  const codDe = (id: string | number) => porId.get(String(id))?.codigo ?? 'cartão';
  const anuncios: Announcements = {
    onDragStart: ({ active }) => `Pegou ${codDe(active.id)}. Use as setas para mover, espaço para soltar e Esc para cancelar.`,
    // sobre o próprio lugar (logo ao pegar) não diz nada: fica a instrução de como mover
    onDragOver: ({ active, over }) => over?.id === active.id ? undefined
      : over ? `${codDe(active.id)} sobre ${String(over.id).includes(SEP) ? nomeCont(String(over.id)) : codDe(over.id)}.` : `${codDe(active.id)} fora de uma coluna.`,
    onDragEnd: ({ active, over }) => over ? `${codDe(active.id)} solto.` : `${codDe(active.id)} solto fora de uma coluna: nada mudou.`,
    onDragCancel: ({ active }) => `Movimento cancelado. ${codDe(active.id)} voltou ao lugar.`,
  };

  const ativo = arrasto ? porId.get(arrasto.id) : null;
  const n = colunas.length;
  // cinco colunas cabem em 1440px; mais do que isso, o quadro rola de lado
  const modelo = { '--qd-n': n } as CSSProperties;

  return (
    <div className="n-kan qd-kan">
      <div className="n-kan-barra">
        <Busca rotulo="Buscar no quadro" placeholder="Buscar cartão, código ou etiqueta" valor={busca} onMudar={setBusca} />
        <div className="n-kan-filtros aberta">
          <Marcavel ligada={minhas} onMudar={setMinhas}>Minhas</Marcavel>
          <Marcavel ligada={criticas} onMudar={setCriticas}>Caminho crítico</Marcavel>
          {tipo !== 'status' && <Marcavel ligada={semConcluidas} onMudar={setSemConcluidas}>Esconder concluídas</Marcavel>}
          {tipo !== 'sprint' && (
            <Escolha valor={filtroSprint} rotulo="Sprint" className="qd-sprint"
              opcoes={FILTROS_SPRINT.map(f => ({ ...f, sub: f.valor === 'todas' ? undefined : `${rotuloSprint(f.valor === 'atual' ? atual : atual + 1)}, ${periodoDaSprint(cad, f.valor === 'atual' ? atual : atual + 1)}` }))}
              onMudar={setFiltroSprint} />
          )}
          <Escolha valor={raias} opcoes={RAIAS.filter(r => r.valor !== tipo)} onMudar={setRaias} rotulo="Raias" className="qd-raias" />
        </div>
        <span className="total">{cartoes.length} {cartoes.length === 1 ? 'cartão' : 'cartões'}</span>
      </div>

      {tipo === 'sprint' && editor && (
        <p className="n-ajuda qd-dica">Arraste um cartão para outra sprint para planejar a tarefa nela: ela não começa antes do primeiro dia da sprint, e o cronograma se recalcula.</p>
      )}
      {!quadro && editor && (
        <p className="n-ajuda qd-dica">Este é o quadro padrão, por status. Crie quadros próprios em <b>Novo quadro</b>: por responsável, por fase, com colunas suas e limite de cartões por coluna.</p>
      )}

      <DndContext sensors={sensores} collisionDetection={colisao} onDragStart={inicio} onDragOver={sobre} onDragEnd={fim}
        onDragCancel={() => setArrasto(null)} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        accessibility={{ announcements: anuncios, screenReaderInstructions: { draggable: 'Para mover um cartão, aperte espaço, use as setas e aperte espaço de novo para soltar. Enter abre o cartão.' } }}>
        <div className="qd-rolo">
          <div className="n-kan-grade n-kan-cabs qd-cabecas" style={modelo}>
            {colunas.map(c => {
              const qt = contagem.get(c.chave) ?? 0;
              const marca = tipo === 'status' ? MARCA_STATUS[c.chave as keyof typeof STATUS_CARTAO] : undefined;
              const passou = c.wip !== null && qt > c.wip;
              return (
                <div key={c.chave} className={junta('n-kan-col qd-cabeca', c.atual && 'atual', !qt && 'vazia')}>
                  <div className="n-kan-cab">
                    <h3>
                      {marca && <MarcaEstado n={marca.marca} className={junta('n-kan-marca', marca.tom !== 'neutro' && marca.tom)} />}
                      <span>{c.sub && <span className="n-cod">{c.sub} </span>}{c.rotulo}</span>
                      <span className={junta('n-kan-n', passou && 'passou')} title={c.wip !== null ? `Limite de ${c.wip} cartões` : undefined}>
                        {qt}{c.wip !== null && <> de {c.wip}</>}
                      </span>
                    </h3>
                  </div>
                  {c.nota && <span className="qd-nota">{c.nota}</span>}
                  {passou && <span className="n-kan-limite">Passou do limite de {c.wip}</span>}
                </div>
              );
            })}
          </div>
          {listaRaias.map(r => {
            const fechada = recolhidas.has(r.chave);
            const total = colunas.reduce((t, c) => t + (itens[cont(r.chave, c.chave)]?.length ?? 0), 0);
            return (
              <section key={r.chave} className={raias === 'nenhuma' ? 'qd-raia so' : 'qd-raia'}>
                {raias !== 'nenhuma' && (
                  <button className="qd-raia-cab" aria-expanded={!fechada} onClick={() => setRecolhidas(st => { const x = new Set(st); if (x.has(r.chave)) x.delete(r.chave); else x.add(r.chave); return x; })}>
                    <Ic n={fechada ? 'direita' : 'baixo'} />
                    {raias === 'responsavel' && r.chave && <Retrato registro={Number(r.chave)} tam="p" />}
                    <b>{r.rotulo}</b><span className="n-kan-n">{total}</span>
                  </button>
                )}
                {!fechada && (
                  <div className="n-kan-grade" style={modelo}>
                    {colunas.map(c => (
                      <ColunaKanban key={c.chave} id={cont(r.chave, c.chave)} coluna={c} ids={itens[cont(r.chave, c.chave)] ?? []}
                        porId={porId} onAbrir={setAberto} podeMover={podeMover} arrastando={!!arrasto}
                        onCriar={editor && c.recebe ? (t: string) => criar(c.chave, r.chave, t) : undefined} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
        <DragOverlay dropAnimation={{ duration: 160, easing: 'cubic-bezier(.2,.8,.3,1)' }}>
          {ativo ? <div className={junta(classeCartao(ativo), 'qd-mao')}><CartaoVista it={ativo} /></div> : null}
        </DragOverlay>
      </DndContext>

      <Janela aberto={!!aberto} onFechar={() => setAberto(null)} tamanho="larga" titulo={aberto ?? ''}>
        {aberto && <ConteudoTarefa codigo={aberto} compacto onAbrirPagina={() => { setAberto(null); ir(`/t/${aberto}`); }} />}
      </Janela>
      {cartoes.length === 0 && !busca && !minhas && !criticas && (
        <p className="n-ajuda qd-dica">O plano ainda não tem tarefas. Crie no cronograma ou direto numa coluna, em <b>Adicionar</b>.</p>
      )}
    </div>
  );
}

function ColunaKanban({ id, coluna, ids, porId, onAbrir, podeMover, onCriar, arrastando }: {
  id: string;
  coluna: Coluna;
  ids: string[];
  porId: Map<string, Item>;
  onAbrir: (codigo: string) => void;
  podeMover: (it: Item) => boolean;
  onCriar?: (titulo: string) => Promise<boolean>;
  arrastando: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: !coluna.recebe });
  return (
    <div ref={setNodeRef} role="group" className={junta('n-kan-col', isOver && coluna.recebe && 'alvo', !coluna.recebe && arrastando && 'nega', coluna.atual && 'atual', !ids.length && 'vazia')}
      aria-label={coluna.nota ? `${coluna.rotulo}, ${coluna.nota}` : coluna.rotulo}>
      <SortableContext id={id} items={ids} strategy={verticalListSortingStrategy}>
        <div className="n-kan-cartoes">
          {ids.map(x => { const it = porId.get(x); return it ? <CartaoArrastavel key={x} it={it} onAbrir={onAbrir} pode={podeMover(it)} /> : null; })}
          {!ids.length && <div className="qd-vazio">{coluna.recebe ? 'Solte aqui' : coluna.chave === DEPOIS ? 'Nada mais adiante' : 'Nada a distribuir'}</div>}
        </div>
      </SortableContext>
      {onCriar && <NovoCartao onCriar={onCriar} />}
    </div>
  );
}

/* As setas pelo teclado: para cima e para baixo, a ordem dentro da coluna
   (como o dnd-kit faz); para os lados, a coluna vizinha, na altura mais
   perto da do cartão (ou a coluna vazia). Sem isso, a seta para a direita
   podia parar num cartão da mesma coluna. Logo depois de pegar o cartão, o
   dnd-kit pode não ter medido as colunas ainda: a medida vem do elemento. */
const coordenadasDoTeclado: KeyboardCoordinateGetter = (evento, args) => {
  const { active, collisionRect, droppableRects, droppableContainers } = args.context;
  if ((evento.code !== KeyboardCode.Right && evento.code !== KeyboardCode.Left) || !active || !collisionRect) {
    return sortableKeyboardCoordinates(evento, args);
  }
  evento.preventDefault();
  const lado = evento.code === KeyboardCode.Right ? 1 : -1;
  const cx = collisionRect.left + collisionRect.width / 2;
  let melhor: { x: number; y: number; d: number } | null = null;
  for (const c of droppableContainers.getEnabled()) {
    if (c.id === active.id) continue;
    const r = droppableRects.get(c.id) ?? c.rect.current ?? c.node.current?.getBoundingClientRect();
    if (!r) continue;
    const dx = (r.left + r.width / 2 - cx) * lado;
    if (dx < collisionRect.width / 2) continue;   // na mesma coluna ou do outro lado
    const d = dx * 1000 + Math.abs(r.top - collisionRect.top);
    if (!melhor || d < melhor.d) melhor = { x: r.left, y: r.top, d };
  }
  return melhor ? { x: melhor.x, y: melhor.y } : undefined;
};

function CartaoArrastavel({ it, onAbrir, pode }: { it: Item; onAbrir: (codigo: string) => void; pode: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: it.id, disabled: !pode });
  const estilo = { transform: CSS.Translate.toString(transform), transition };
  const tecla = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && !isDragging) { e.preventDefault(); onAbrir(it.codigo); return; }
    listeners?.onKeyDown?.(e);
  };
  return (
    <div ref={setNodeRef} style={estilo} {...attributes} {...listeners} onKeyDown={tecla}
      aria-roledescription="cartão arrastável" aria-label={`${it.codigo} ${it.titulo}`}
      className={junta(classeCartao(it), pode && 'move', isDragging && 'vaga')} onClick={() => { if (Date.now() - ultimoArrasto.t > 300) onAbrir(it.codigo); }}>
      <CartaoVista it={it} />
    </div>
  );
}

const classeCartao = (it: Item) => junta('n-kan-cartao', it.sinalizada && 'trava', it.status === 'concluida' && 'apagado')!;

function CartaoVista({ it }: { it: Item }) {
  const { pc } = usePlanoAtual();
  const c = pc.resultado.itens.get(it.id);
  const hj = iso(hoje());
  const atrasada = it.status !== 'concluida' && !!c && c.prazo < hj;
  const sprints = c ? rotuloSprints(sprintDe(pc.cadencia, dia(c.inicio)), sprintDe(pc.cadencia, dia(c.prazo))) : '';
  // o término com o dia e o mês (e o ano, se não for este)
  const termino = !c ? '' : c.prazo.slice(0, 4) === hj.slice(0, 4) ? `${c.prazo.slice(8, 10)}/${c.prazo.slice(5, 7)}` : dataCurta(c.prazo);
  const pessoas = [...(it.responsavel ? [it.responsavel] : []), ...it.pessoas.filter(p => p !== it.responsavel)];
  const tp = TOM_PRIORIDADE[it.prioridade];
  return (
    <>
      <span className="n-kan-topo">
        {it.tipo === 'marco' && <Ic n="marco" className="qd-marco" />}
        <span className="n-cod">{it.codigo}</span>
        {c?.critica && it.status !== 'concluida'
          ? <span className="n-kan-nivel erro" title="No caminho crítico">Crítica</span>
          : tp !== 'neutro' && it.status !== 'concluida' && <span className={junta('n-kan-nivel', tp)}>{PRIORIDADE[it.prioridade]}</span>}
      </span>
      <span className="n-kan-tit">{it.titulo}</span>
      {it.sinalizada && <span className="n-kan-alerta"><Ic n="alerta" />Sinalizada</span>}
      {it.etiquetas.length > 0 && <span className="n-kan-ets">{it.etiquetas.slice(0, 3).map(e => <span key={e} className="n-kan-et">{e}</span>)}</span>}
      <span className="n-kan-pe">
        {pessoas.length ? <Retratos registros={pessoas} max={3} /> : <span className="qd-sem">sem responsável</span>}
        <span className="n-kan-meta">
          {it.progresso > 0 && it.status !== 'concluida' && <span>{Math.round(it.progresso)}%</span>}
          {c && sprints && <span title={`${sprints}: de ${dataBr(c.inicio)} a ${dataBr(c.prazo)}`}>{sprints}</span>}
          {c && <span className={junta('n-kan-prazo', atrasada && 'erro')} title={atrasada ? `Atrasada: o término era ${dataBr(c.prazo)}` : `${it.tipo === 'marco' ? 'Data' : 'Término'}: ${dataBr(c.prazo)}`}>{termino}</span>}
        </span>
      </span>
    </>
  );
}

function NovoCartao({ onCriar }: { onCriar: (titulo: string) => Promise<boolean> }) {
  const [aberto, setAberto] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (aberto) ref.current?.focus(); }, [aberto]);
  const enviar = async () => {
    const t = titulo.trim();
    if (!t) { setAberto(false); return; }
    setOcupado(true);
    const ok = await onCriar(t);
    setOcupado(false);
    if (ok) { setTitulo(''); ref.current?.focus(); }
  };
  if (!aberto) return <button type="button" className="btn ghost mini qd-add" onClick={() => setAberto(true)}><Ic n="mais" />Adicionar</button>;
  return (
    <div className="n-kan-compor">
      <textarea ref={ref} rows={2} value={titulo} placeholder="Título da tarefa" aria-label="Título da nova tarefa" disabled={ocupado}
        onChange={e => setTitulo(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void enviar(); }
          if (e.key === 'Escape') { e.stopPropagation(); setAberto(false); setTitulo(''); }
        }} />
      <div className="n-acoes">
        <button className="btn solid mini" disabled={ocupado} onClick={() => void enviar()}>{ocupado ? 'Criando' : 'Criar'}</button>
        <button className="btn ghost mini" onClick={() => { setAberto(false); setTitulo(''); }}>Cancelar</button>
      </div>
    </div>
  );
}

/* ---------------- configurar um quadro ---------------- */

interface ColunaEdit { id?: string; nome: string; wip: string; conclui: boolean }

function EditorQuadro({ quadro, onFechar }: { quadro: TQuadro | null; onFechar: () => void }) {
  const { id: planoId, codigo, dados, pc, recarregar } = usePlanoAtual();
  const nome = useNome();
  const { avisar, falhou } = useAvisos();
  const [titulo, setTitulo] = useState(quadro?.nome ?? '');
  const [tipo, setTipo] = useState<TipoQuadro>(quadro?.tipo ?? 'status');
  const [raias, setRaias] = useState<Raias>(quadro?.config.raias ?? 'nenhuma');
  const [estrito, setEstrito] = useState(!!quadro?.config.wip_estrito);
  const [aFrente, setAFrente] = useState(String(sprintsAFrente(quadro?.config ?? {})));
  const [wip, setWip] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(quadro?.config.wip ?? {}).map(([k, v]) => [k, String(v)])));
  const [cols, setCols] = useState<ColunaEdit[]>(() => [...(quadro?.colunas ?? [])].sort((a: ColunaQuadro, b: ColunaQuadro) => a.ordem - b.ordem)
    .map(c => ({ id: c.id, nome: c.nome, wip: c.wip ? String(c.wip) : '', conclui: c.conclui })));
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const derivadas: { chave: string; rotulo: string }[] = useMemo(() => {
    if (tipo === 'status') return Object.entries(STATUS_CARTAO).map(([k, v]) => ({ chave: k, rotulo: v }));
    if (tipo === 'sprint') return [{ chave: 'sprint', rotulo: 'Cada sprint' }];
    if (tipo === 'prioridade') return Object.entries(PRIORIDADE).map(([k, v]) => ({ chave: k, rotulo: v }));
    if (tipo === 'fase') return [{ chave: '', rotulo: 'Fora de fase' }, ...pc.arvore.lista.filter(n => n.item.cartao.tipo === 'fase').map(n => ({ chave: n.item.id, rotulo: `${n.eap} ${n.item.cartao.titulo}` }))];
    if (tipo === 'responsavel') {
      const regs = new Set<number>();
      for (const i of dados.itens) if (i.responsavel) regs.add(i.responsavel);
      for (const e of dados.engajamentos) regs.add(e.registro);
      return [{ chave: '', rotulo: 'Sem responsável' }, ...[...regs].map(r => ({ chave: String(r), rotulo: nome(r) })).sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'))];
    }
    return [];
  }, [tipo, pc, dados, nome]);

  useEffect(() => {
    if (tipo === 'manual' && !cols.length) setCols([{ nome: 'A fazer', wip: '', conclui: false }, { nome: 'Fazendo', wip: '', conclui: false }, { nome: 'Feito', wip: '', conclui: true }]);
  }, [tipo, cols.length]);

  const salvar = async () => {
    setErro(null);
    if (!titulo.trim()) { setErro('Dê um nome ao quadro.'); return; }
    if (tipo === 'manual' && (!cols.length || cols.some(c => !c.nome.trim()))) { setErro('Toda coluna precisa de nome.'); return; }
    const limites: Record<string, number> = {};
    if (tipo !== 'manual') for (const [k, v] of Object.entries(wip)) { const n = Number(v); if (v.trim() && Number.isInteger(n) && n > 0) limites[k] = n; }
    const config: ConfigQuadro = { ...(quadro?.config ?? {}), raias, wip_estrito: estrito, wip: limites };
    if (tipo === 'sprint') config.sprints = Number(aFrente); else delete config.sprints;
    const p: Record<string, unknown> = { nome: titulo.trim(), tipo, config };
    if (quadro) p.id = quadro.id; else p.plano_id = planoId;
    if (tipo === 'manual') p.colunas = cols.map((c, k) => ({ id: c.id ?? null, nome: c.nome.trim(), ordem: k + 1, wip: c.wip.trim() ? Number(c.wip) : null, conclui: c.conclui }));
    setOcupado(true);
    try {
      const r = await acao('pj_quadro_salvar', p);
      await recarregar();
      avisar(quadro ? 'Quadro salvo.' : 'Quadro criado.');
      onFechar();
      if (!quadro && r.id) ir(`/p/${codigo}/quadro/${r.id}`);
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  const excluir = async () => {
    if (!quadro) return;
    if (!await confirmar('Excluir o quadro?', `O quadro ${quadro.nome} sai do plano. Os cartões continuam no cronograma e no quadro da equipe.`, { sim: 'Excluir', perigo: true })) return;
    setOcupado(true);
    try {
      await acao('pj_quadro_excluir', { id: quadro.id });
      await recarregar();
      avisar('Quadro excluído.');
      onFechar();
      ir(`/p/${codigo}/quadro`);
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  const mexer = (k: number, d: -1 | 1) => setCols(cs => { const n = [...cs]; const j = k + d; if (j < 0 || j >= n.length) return cs; [n[k], n[j]] = [n[j], n[k]]; return n; });

  return (
    <Janela aberto onFechar={onFechar} tamanho="larga" titulo={quadro ? 'Configurar o quadro' : 'Novo quadro'}
      rodape={<>
        {quadro && <button className="btn perigo pj-ini" onClick={excluir} disabled={ocupado}><Ic n="lixo" />Excluir</button>}
        <button className="btn ghost" onClick={onFechar}>Cancelar</button>
        <button className="btn solid" onClick={salvar} disabled={ocupado}>{ocupado ? 'Salvando' : 'Salvar'}</button>
      </>}>
      <div className="form-grid">
        <Campo rotulo="Nome" htmlFor="qd-nome" erro={erro}><input id="qd-nome" value={titulo} maxLength={80} onChange={e => setTitulo(e.target.value)} placeholder="Ex.: Sprint, Revisão técnica" /></Campo>
        <Campo rotulo="Colunas" htmlFor="qd-tipo"><Escolha id="qd-tipo" valor={tipo} opcoes={TIPOS} onMudar={v => { setTipo(v); setWip({}); }} /></Campo>
        {tipo === 'sprint' && (
          <Campo rotulo="Sprints à frente" htmlFor="qd-sprints" ajuda="Quantas sprints depois da atual têm coluna; as seguintes ficam em Mais adiante.">
            <Escolha id="qd-sprints" valor={aFrente} onMudar={setAFrente}
              opcoes={['1', '2', '3', '4', '5', '6', '7', '8'].map(v => ({ valor: v, rotulo: v === '1' ? 'A próxima' : `As próximas ${v}` }))} />
          </Campo>
        )}
        <Campo rotulo="Raias" htmlFor="qd-raias" ajuda="Agrupam as linhas. Arrastar entre raias de responsável ou de prioridade troca esse campo."><Escolha id="qd-raias" valor={raias} opcoes={RAIAS.filter(r => r.valor !== tipo)} onMudar={setRaias} /></Campo>
        <Campo rotulo="Limite de cartões (WIP)" ajuda={estrito ? 'Coluna cheia recusa cartão novo.' : 'Coluna cheia avisa, mas aceita.'}>
          <Recorte rotulo="Limite estrito" atual={estrito ? 's' : 'n'} onMudar={k => setEstrito(k === 's')} itens={[{ k: 'n', rotulo: 'Avisar' }, { k: 's', rotulo: 'Recusar' }]} />
        </Campo>
      </div>

      {tipo !== 'manual' ? (
        <div className="n-rola"><table className="n-tabela qd-wip">
          <thead><tr><th>Coluna</th><th className="num">Limite</th></tr></thead>
          <tbody>
            {derivadas.map(d => (
              <tr key={d.chave}>
                <td>{d.rotulo}</td>
                <td className="num"><input type="number" min={1} max={999} inputMode="numeric" aria-label={`Limite de ${d.rotulo}`} placeholder="sem" value={wip[d.chave] ?? ''} onChange={e => setWip(w => ({ ...w, [d.chave]: e.target.value }))} /></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      ) : (
        <div className="qd-cols">
          <div className="n-rola"><table className="n-tabela qd-wip">
            <thead><tr><th>Coluna</th><th className="num">Limite</th><th>Ao entrar, conclui</th><th><span className="sr">Ordem</span></th></tr></thead>
            <tbody>
              {cols.map((c, k) => (
                <tr key={c.id ?? `n${k}`}>
                  <td><input value={c.nome} maxLength={60} aria-label={`Nome da coluna ${k + 1}`} onChange={e => setCols(cs => cs.map((x, j) => j === k ? { ...x, nome: e.target.value } : x))} /></td>
                  <td className="num"><input type="number" min={1} max={999} placeholder="sem" aria-label={`Limite da coluna ${k + 1}`} value={c.wip} onChange={e => setCols(cs => cs.map((x, j) => j === k ? { ...x, wip: e.target.value } : x))} /></td>
                  <td>
                    <div className="n-recorte" role="radiogroup" aria-label={`A coluna ${k + 1} conclui o cartão`}>
                      <button type="button" role="radio" aria-checked={!c.conclui} className={!c.conclui ? 'on' : undefined} onClick={() => setCols(cs => cs.map((x, j) => j === k ? { ...x, conclui: false } : x))}>Não</button>
                      <button type="button" role="radio" aria-checked={c.conclui} className={c.conclui ? 'on' : undefined} onClick={() => setCols(cs => cs.map((x, j) => j === k ? { ...x, conclui: true } : x))}>Sim</button>
                    </div>
                  </td>
                  <td className="qd-ordem">
                    <button className="n-bic p" aria-label="Subir" onClick={() => mexer(k, -1)} disabled={k === 0}><Ic n="cima" /></button>
                    <button className="n-bic p" aria-label="Descer" onClick={() => mexer(k, 1)} disabled={k === cols.length - 1}><Ic n="baixo" /></button>
                    <button className="n-bic p" aria-label="Remover a coluna" onClick={() => setCols(cs => cs.filter((_, j) => j !== k))}><Ic n="lixo" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <button className="btn ghost mini" onClick={() => setCols(cs => [...cs, { nome: '', wip: '', conclui: false }])}><Ic n="mais" />Coluna</button>
          <p className="n-ajuda">Cartões de uma coluna removida voltam para <b>A distribuir</b>.</p>
        </div>
      )}
    </Janela>
  );
}
