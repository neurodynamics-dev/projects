/* O menu de exportar do plano: MS Project, planilha, o plano inteiro em
   JSON e a agenda dos marcos. */

import { useEffect, useRef, useState } from 'react';
import { cronogramaDoPlano, descricoesDe, exportarCsv, exportarIcal, exportarJson, exportarMspdi } from '../../lib/exportar';
import { useNome, useSessao } from '../../lib/sessao';
import { useAvisos } from '../../ui/comum';
import { Ic } from '../../ui/icones';
import { usePlanoAtual } from './contexto';

type Formato = 'mspdi' | 'csv' | 'json' | 'marcos' | 'tarefas';

const OPCOES: { k: Formato; t: string; d: string }[] = [
  { k: 'mspdi', t: 'MS Project (XML)', d: 'Abre no MS Project, no ProjectLibre e no GanttProject.' },
  { k: 'csv', t: 'Planilha (CSV)', d: 'Excel, Google Planilhas, LibreOffice. Ponto e vírgula, vírgula decimal.' },
  { k: 'json', t: 'Plano inteiro (JSON)', d: 'Sem perda: cronograma, linha de base, riscos, status e horas.' },
  { k: 'marcos', t: 'Marcos na agenda (iCal)', d: 'Google Agenda, Outlook, celular.' },
  { k: 'tarefas', t: 'Tarefas na agenda (iCal)', d: 'Cada tarefa como evento de dia inteiro.' },
];

export function MenuExportar() {
  const { pc } = usePlanoAtual();
  const s = useSessao();
  const nome = useNome();
  const { avisar, falhou } = useAvisos();
  const [aberto, setAberto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);

  const exportar = async (f: Formato) => {
    setAberto(false);
    setOcupado(true);
    try {
      const comTexto = f === 'mspdi' || f === 'json' || f === 'csv';
      const desc = comTexto ? await descricoesDe(pc.dados.itens.filter(i => i.tem_descricao).map(i => i.id)) : undefined;
      const c = cronogramaDoPlano(pc, nome, desc);
      if (f === 'mspdi') exportarMspdi(pc, c, s.perfil.nome);
      else if (f === 'csv') exportarCsv(pc, c, nome);
      else if (f === 'json') await exportarJson(pc, c, nome);
      else exportarIcal(pc, f === 'tarefas');
      avisar('Arquivo gerado.');
    } catch (e) { falhou(e); } finally { setOcupado(false); }
  };

  return (
    <div className="menu-sel" ref={ref}>
      <button className="btn ghost mini" aria-haspopup="menu" aria-expanded={aberto} disabled={ocupado} onClick={() => setAberto(a => !a)}>
        <Ic n="baixar" />{ocupado ? 'Gerando' : 'Exportar'}
      </button>
      {aberto && (
        <div className="menu-pop" role="menu">
          {OPCOES.map(o => (
            <button key={o.k} role="menuitem" className="menu-op" onClick={() => void exportar(o.k)}>
              <b>{o.t}</b><span>{o.d}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
