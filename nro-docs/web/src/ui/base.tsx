import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { Estado, Tom } from '../dominio/tipos';
import { DEFINE_ESTADO, ESTADOS } from '../dominio/estados';
import { Dica } from './dica';

/* Componentes finos sobre o neuro.css (design system de produção).
   Não estilizam nada por conta própria: escrevem a marcação que a
   folha já conhece (.pill, .alerta, .btn, .cab, .nav1, .seg...). */

export function cx(...xs: Array<string | false | null | undefined>) {
  return xs.filter(Boolean).join(' ');
}

export function Pill({ tom, children, titulo }: { tom: Tom; children: ReactNode; titulo?: string }) {
  return (
    <span className={`pill st-${tom}`} title={titulo}>
      <span className="dt" aria-hidden="true" />
      {children}
    </span>
  );
}

/** A pill e, quando pedida, a definição no ícone ao lado. */
export function PillDef({ tom, children, define }: { tom: Tom; children: ReactNode; define?: string }) {
  if (!define) return <Pill tom={tom}>{children}</Pill>;
  return (
    <span className="pill-def">
      <Pill tom={tom}>{children}</Pill>
      <Dica texto={define} rotulo={`Definição: ${typeof children === 'string' ? children : 'estado'}`} />
    </span>
  );
}

export function PillEstado({ estado, definir }: { estado: Estado; definir?: boolean }) {
  const e = ESTADOS[estado];
  return (
    <PillDef tom={e.tom} define={definir ? DEFINE_ESTADO[estado] : undefined}>
      {e.rotulo}
    </PillDef>
  );
}

const ICONE_ALERTA: Record<Tom, string> = { nominal: '✓', caution: '!', critical: '×', signal: 'i', idle: 'i' };

export function Alerta({ tom = 'signal', titulo, children, acao }: { tom?: Tom; titulo: ReactNode; children?: ReactNode; acao?: ReactNode }) {
  return (
    <div className={`alerta st-${tom}`} role={tom === 'critical' ? 'alert' : 'status'}>
      <span className="ic" aria-hidden="true">
        {ICONE_ALERTA[tom]}
      </span>
      <div className="alerta-corpo">
        <b>{titulo}</b>
        {children && <p>{children}</p>}
        {acao && <div className="alerta-acao">{acao}</div>}
      </div>
    </div>
  );
}

export type Variante = 'solid' | 'ghost' | 'claro' | 'danger';

export function Botao({ variante = 'ghost', mini, className, children, ...resto }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; mini?: boolean }) {
  return (
    <button type="button" className={cx('btn', variante, mini && 'mini', className)} {...resto}>
      {children}
    </button>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <span className="eyebrow">{children}</span>;
}

export function Rotulo({ children, as: Tag = 'span' }: { children: ReactNode; as?: 'span' | 'h2' | 'h3' | 'dt' }) {
  return <Tag className="rotulo">{children}</Tag>;
}

/* O cabeçalho da tela: sem texto de apresentação. A definição do que
   a tela mostra, quando precisa existir, fica no ícone ao lado do título. */
export function Cabecalho({
  voltar,
  trilha,
  eyebrow,
  titulo,
  acoes,
  meta,
  dica,
}: {
  voltar?: ReactNode;
  trilha?: ReactNode[];
  eyebrow?: ReactNode;
  titulo: ReactNode;
  acoes?: ReactNode;
  meta?: ReactNode;
  dica?: string;
}) {
  return (
    <header className="cab">
      {voltar}
      {trilha && (
        <nav className="trilha" aria-label="Você está em">
          {trilha.map((t, i) => (
            <span key={i}>{t}</span>
          ))}
        </nav>
      )}
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <div className="cab-linha">
        <h1>
          {titulo}
          {dica && <Dica texto={dica} rotulo="Definição" />}
        </h1>
        {acoes && <div className="cab-acoes">{acoes}</div>}
      </div>
      {meta && <div className="cab-meta">{meta}</div>}
    </header>
  );
}

export function Codigo({ children }: { children: ReactNode }) {
  return <span className="cab-cod">{children}</span>;
}

export interface OpcaoNav<K extends string> {
  chave: K;
  rotulo: ReactNode;
  n?: number;
  /** contador de pendência da pessoa: Synapse */
  sua?: boolean;
}

/** SectionNav: sempre o primeiro seletor da tela. */
export function SectionNav<K extends string>({ itens, atual, aoEscolher, rotulo }: { itens: OpcaoNav<K>[]; atual: K; aoEscolher: (k: K) => void; rotulo: string }) {
  return (
    <nav className="nav1" aria-label={rotulo}>
      {itens.map(i => (
        <button key={i.chave} type="button" className={cx(i.chave === atual && 'on')} aria-current={i.chave === atual ? 'page' : undefined} onClick={() => aoEscolher(i.chave)}>
          {i.rotulo}
          {i.n !== undefined && <span className={cx('n', i.sua && 'sua')}>{i.n.toLocaleString('pt-BR')}</span>}
        </button>
      ))}
    </nav>
  );
}

/** Abas: o nível 2, dentro de uma seção. */
export function Abas<K extends string>({ itens, atual, aoEscolher, rotulo }: { itens: OpcaoNav<K>[]; atual: K; aoEscolher: (k: K) => void; rotulo: string }) {
  return (
    <div className="abas" role="tablist" aria-label={rotulo}>
      {itens.map(i => (
        <button key={i.chave} type="button" role="tab" aria-selected={i.chave === atual} className={cx('aba', i.chave === atual && 'on')} onClick={() => aoEscolher(i.chave)}>
          {i.rotulo}
          {i.n !== undefined && <span className={cx('n', i.sua && 'sua')}>{i.n}</span>}
        </button>
      ))}
    </div>
  );
}

/** Segmented: um filtro exclusivo. */
export function Segmented<K extends string>({ opcoes, valor, aoMudar, rotulo, desativadas }: { opcoes: Array<{ chave: K; rotulo: ReactNode }>; valor: K | undefined; aoMudar: (k: K) => void; rotulo: string; desativadas?: K[] }) {
  return (
    <div className="seg" role="radiogroup" aria-label={rotulo}>
      {opcoes.map(o => (
        <button key={o.chave} type="button" role="radio" aria-checked={o.chave === valor} className={cx(o.chave === valor && 'on')} disabled={desativadas?.includes(o.chave)} onClick={() => aoMudar(o.chave)}>
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}

export function Chip({ on, children, onClick }: { on?: boolean; children: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" className={cx('chip', on && 'on')} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

/** Um campo de formulário. `dica`: a regra do campo, no ícone ao lado
    do rótulo. `nota`: um dado curto sob o campo (o número que a cópia
    vai receber, o nome que o arquivo vai ter). */
export function Campo({ rotulo, dica, nota, erro, children, id }: { rotulo: ReactNode; dica?: string; nota?: ReactNode; erro?: ReactNode; children: (id: string) => ReactNode; id?: string }) {
  const gerado = useId();
  const i = id ?? gerado;
  return (
    <div className={cx('fld', !!erro && 'erro')}>
      <div className="fld-rot">
        <label htmlFor={i}>{rotulo}</label>
        {dica && <Dica texto={dica} rotulo={`Regra: ${typeof rotulo === 'string' ? rotulo : 'campo'}`} />}
      </div>
      {children(i)}
      {erro ? (
        <div className="mini erro-msg" role="alert">
          {erro}
        </div>
      ) : (
        nota && <div className="mini">{nota}</div>
      )}
    </div>
  );
}

export function Spec({ pares, className }: { pares: Array<[ReactNode, ReactNode] | null | false>; className?: string }) {
  return (
    <dl className={cx('spec', className)}>
      {pares.filter(Boolean).map((p, i) => {
        const [k, v] = p as [ReactNode, ReactNode];
        return (
          <div key={i}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export function Etapas({ etapas, atual, aoEscolher, rotulo }: { etapas: string[]; atual: number; aoEscolher?: (i: number) => void; rotulo: string }) {
  return (
    <ol className="etapas" aria-label={rotulo}>
      {etapas.map((e, i) => (
        <li key={e} className={cx(i < atual && 'feita', i === atual && 'atual')} aria-current={i === atual ? 'step' : undefined}>
          {aoEscolher && i <= atual ? (
            <a
              href="#"
              onClick={ev => {
                ev.preventDefault();
                aoEscolher(i);
              }}
            >
              <span className="n">{String(i + 1).padStart(2, '0')}</span>
              <span className="t">{e}</span>
            </a>
          ) : (
            <span className="r">
              <span className="n">{String(i + 1).padStart(2, '0')}</span>
              <span className="t">{e}</span>
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** O estado vazio: uma linha, e a ação quando houver. */
export function Vazio({ glyph, titulo, texto, acao }: { glyph?: ReactNode; titulo: ReactNode; texto?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="vazio">
      {glyph && (
        <div className="glyph" aria-hidden="true">
          {glyph}
        </div>
      )}
      <h3>{titulo}</h3>
      {texto && <p>{texto}</p>}
      {acao}
    </div>
  );
}

export function Avatar({ nome, tamanho = 30 }: { nome: string; tamanho?: number }) {
  const ini = nome
    .split(' ')
    .filter(p => p.length > 2 || p === nome)
    .map(p => p[0])
    .slice(0, 2)
    .join('');
  return (
    <span className="avx" style={{ width: tamanho, height: tamanho, fontSize: Math.round(tamanho * 0.38) }} aria-hidden="true">
      {ini}
    </span>
  );
}

export function Metrica({ rotulo, valor, variacao, tom }: { rotulo: string; valor: string; variacao: string; tom: 'bom' | 'ruim' | 'neutro' }) {
  return (
    <div className="metrica">
      <span className="rot">{rotulo}</span>
      <div className="val">{valor}</div>
      <span className={cx('var', tom === 'bom' ? 'sobe' : tom === 'ruim' ? 'desce' : 'neutro')}>{variacao}</span>
    </div>
  );
}

export function Barras({ itens, rotulo }: { itens: Array<{ k: string; n: number }>; rotulo: string }) {
  const max = Math.max(1, ...itens.map(i => i.n));
  return (
    <div className="barras" role="list" aria-label={rotulo}>
      {itens.map(i => (
        <div className="barra" key={i.k} role="listitem">
          <span className="k">{i.k}</span>
          <span className="trilho">
            <span className="fill" style={{ width: `${(100 * i.n) / max}%` }} />
          </span>
          <span className="n">{i.n}</span>
        </div>
      ))}
    </div>
  );
}

export function Esqueleto({ linhas = 3, altura = 44 }: { linhas?: number; altura?: number }) {
  return (
    <div className="skel-linhas aparece" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="skel" style={{ height: altura }} />
      ))}
    </div>
  );
}

export function Cartao({ titulo, dica, acao, children, className, rotulo }: { titulo?: ReactNode; dica?: string; acao?: ReactNode; children: ReactNode; className?: string; rotulo?: string }) {
  return (
    <section className={cx('card', className)} aria-label={rotulo}>
      {(titulo || acao) && (
        <div className="card-topo">
          {titulo && (
            <h2 className="card-tit">
              {titulo}
              {dica && <Dica texto={dica} rotulo="Definição" />}
            </h2>
          )}
          {acao}
        </div>
      )}
      {children}
    </section>
  );
}

/** O estado de erro: o que falhou e a condição para seguir. */
export function ErroTela({ erro, acao }: { erro: unknown; acao?: ReactNode }) {
  const msg = erro instanceof Error ? erro.message : 'Falha de comunicação com o servidor. Recarregue a página.';
  return (
    <div className="estado-erro">
      <Alerta tom="critical" titulo="Falha ao carregar">
        {msg}
      </Alerta>
      {acao}
    </div>
  );
}
