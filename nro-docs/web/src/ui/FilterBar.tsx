import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useFora } from './sobreposicoes';
import { cx } from './base';

/* FilterBar: várias opções ativas ao mesmo tempo. OU dentro de um
   grupo, E entre grupos. Os valores ativos aparecem embaixo como tags
   removíveis. Aplica na hora: sem um segundo botão Synapse na tela. */

export interface GrupoFiltro {
  chave: string;
  rotulo: string;
  opcoes: Array<{ valor: string; rotulo: string }>;
  marcados: string[];
}

export function FilterBar({ grupos, aoMudar, total }: { grupos: GrupoFiltro[]; aoMudar: (chave: string, marcados: string[]) => void; total: ReactNode }) {
  const ativos = grupos.flatMap(g => g.marcados.map(v => ({ g, v, rotulo: g.opcoes.find(o => o.valor === v)?.rotulo ?? v })));
  return (
    <div className="fb">
      <div className="fb-grupos">
        {grupos.map(g => (
          <Grupo key={g.chave} grupo={g} aoMudar={m => aoMudar(g.chave, m)} />
        ))}
        <span className="fb-total">{total}</span>
      </div>
      {ativos.length > 0 && (
        <div className="fb-ativos">
          {ativos.map(a => (
            <span className="fb-tag" key={`${a.g.chave}:${a.v}`}>
              <span className="k">{a.g.rotulo}</span>
              {a.rotulo}
              <button type="button" aria-label={`Tirar o filtro ${a.g.rotulo}: ${a.rotulo}`} onClick={() => aoMudar(a.g.chave, a.g.marcados.filter(x => x !== a.v))}>
                ×
              </button>
            </span>
          ))}
          <button type="button" className="fb-limpa" onClick={() => grupos.forEach(g => g.marcados.length && aoMudar(g.chave, []))}>
            Limpar filtros
          </button>
        </div>
      )}
    </div>
  );
}

function Grupo({ grupo, aoMudar }: { grupo: GrupoFiltro; aoMudar: (m: string[]) => void }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const fechar = useCallback(() => setAberto(false), []);
  useFora(ref, aberto, fechar);
  const n = grupo.marcados.length;
  const alternar = (v: string) => aoMudar(grupo.marcados.includes(v) ? grupo.marcados.filter(x => x !== v) : [...grupo.marcados, v]);
  return (
    <div className="fb-grupo" ref={ref}>
      <button type="button" className={cx('fb-btn', n > 0 && 'ativo')} aria-expanded={aberto} aria-haspopup="listbox" onClick={() => setAberto(a => !a)}>
        {grupo.rotulo}
        {n > 0 && <span className="n">{n}</span>}
      </button>
      {aberto && (
        <div className="fb-pop" role="listbox" aria-multiselectable="true" aria-label={grupo.rotulo}>
          {grupo.opcoes.map(o => (
            <div
              key={o.valor}
              role="option"
              tabIndex={0}
              aria-selected={grupo.marcados.includes(o.valor)}
              onClick={() => alternar(o.valor)}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  alternar(o.valor);
                }
              }}
            >
              {o.rotulo}
            </div>
          ))}
          {n > 0 && (
            <>
              <hr />
              <div className="acts">
                <button type="button" className="limpar" onClick={() => aoMudar([])}>
                  Limpar
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
