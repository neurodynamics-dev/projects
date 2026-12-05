import { Link, useParams } from '@tanstack/react-router';
import { Hourglass } from 'lucide-react';
import { Cabecalho, Vazio } from '../ui/base';

/* As páginas que o menu já mostra e que entram numa fase seguinte do
   Docs: a definição de cada uma fica no ícone do título. */

const PAGINAS: Record<string, { eyebrow: string; titulo: string; define: string; acao: { rotulo: string; codigo?: string } }> = {
  desvios: {
    eyebrow: 'Mudanças',
    titulo: 'Deviations',
    define:
      'Deviation: autorização temporária para execução diferente da revisão Released, por prazo ou quantidade definidos, sem alteração do documento. Exemplo: eletrodo alternativo até a reposição do padrão.',
    acao: { rotulo: 'Change Orders' },
  },
  series: {
    eyebrow: 'Gestão',
    titulo: 'Séries e espaços',
    define: 'Série: sequência de documentos de um emissor, como NRO-PRO-004. Espaço: projeto ou departamento. Codificação conforme a NRO-PUB-002.',
    acao: { rotulo: 'NRO-PUB-002', codigo: 'NRO-PUB-002' },
  },
  pessoas: {
    eyebrow: 'Gestão',
    titulo: 'Pessoas e funções',
    define: 'Funções por espaço: autor, Reviewer, Owner, Qualidade e CCB. Cadastro de pessoas no SOMA. Até a implantação, funções conforme a NRO-PUB-005.',
    acao: { rotulo: 'NRO-PUB-005', codigo: 'NRO-PUB-005' },
  },
};

export function EmBreve({ pagina }: { pagina?: string }) {
  const params = useParams({ strict: false }) as { pagina?: string };
  const p = PAGINAS[pagina ?? params.pagina ?? ''] ?? {
    eyebrow: 'Docs',
    titulo: 'Em implantação',
    define: 'Página prevista para uma fase seguinte do Docs.',
    acao: { rotulo: 'Início' },
  };
  return (
    <>
      <Cabecalho eyebrow={p.eyebrow} titulo={p.titulo} dica={p.define} />
      <Vazio
        glyph={<Hourglass className="ic" strokeWidth={1.4} />}
        titulo="Em implantação: fase 2 do Docs."
        acao={
          p.acao.codigo ? (
            <Link className="btn ghost" to="/acervo/$codigo" params={{ codigo: p.acao.codigo }}>
              {p.acao.rotulo}
            </Link>
          ) : pagina === 'desvios' ? (
            <Link className="btn ghost" to="/mudancas/ordens">
              {p.acao.rotulo}
            </Link>
          ) : (
            <Link className="btn ghost" to="/">
              {p.acao.rotulo}
            </Link>
          )
        }
      />
    </>
  );
}
