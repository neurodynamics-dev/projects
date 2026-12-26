/* As notificações, as mesmas do SOMA, presas ao sino da barra do alto. */

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { PORTAL_URL, PROJECTS_URL } from '../config';
import { chaves, useNotificacoes } from '../lib/consultas';
import { relativo } from '../lib/formato';
import { destino, ir } from '../lib/rota';
import { useSessao } from '../lib/sessao';
import { sb } from '../lib/supabase';
import { Botao, Carregando, Vazio } from './blocos';

export function Notificacoes({ onFechar }: { onFechar: () => void }) {
  const s = useSessao();
  const qc = useQueryClient();
  const notif = useNotificacoes(s.perfil.registro);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fora = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!ref.current?.contains(t) && !t.closest('#sino')) onFechar();
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { onFechar(); document.getElementById('sino')?.focus(); } };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    ref.current?.focus();
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [onFechar]);

  const marcar = useCallback(async (ids: number[]) => {
    if (!ids.length) return;
    await sb.rpc('notificacoes_marcar_lidas', { p_ids: ids });
    qc.invalidateQueries({ queryKey: chaves.notificacoes(s.perfil.registro) });
  }, [qc, s.perfil.registro]);

  const abrir = (id: number, href: string | null) => {
    void marcar([id]);
    onFechar();
    if (!href) return;
    const d = destino(href, PROJECTS_URL);
    if ('interno' in d) ir(d.interno);
    // um caminho do portal (#/...) que não é do Projects abre no SOMA
    else window.open(d.externo.startsWith('#') ? `${PORTAL_URL}/${d.externo}` : d.externo, '_blank', 'noopener');
  };

  const lista = notif.data ?? [];
  const naoLidas = lista.filter(n => !n.lida).map(n => n.id);
  return (
    <div className="n-menu pj-notif" ref={ref} role="dialog" aria-label="Notificações" tabIndex={-1}>
      <div className="n-sup-topo">
        <h2>Notificações</h2>
        {naoLidas.length > 0 && <Botao mini onClick={() => void marcar(naoLidas)}>Marcar todas como lidas</Botao>}
      </div>
      {notif.isLoading && <Carregando />}
      {!notif.isLoading && !lista.length && <Vazio titulo="Tudo lido" texto="Menções, prazos e decisões dos seus planos aparecem aqui." />}
      <ul className="n-lista">
        {lista.map(n => (
          <li key={n.id}>
            <button type="button" className={n.lida ? 'n-item' : 'n-item nova'} onClick={() => abrir(n.id, n.href)}>
              <span className="n-item-tx"><b>{n.titulo}</b>{n.corpo && <small>{n.corpo}</small>}</span>
              <span className="n-item-fim">{relativo(n.criado_em)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
