import { Link, useParams } from '@tanstack/react-router';
import { Hourglass } from 'lucide-react';
import { Cabecalho, Vazio } from '../ui/base';

/* As páginas que o menu já mostra, mas que chegam depois. Cada uma
   diz o que vai ser e quando, para ninguém achar que sumiu algo. */

const PAGINAS: Record<string, { eyebrow: string; titulo: string; texto: string; acao: { rotulo: string; codigo?: string } }> = {
  desvios: {
    eyebrow: 'Mudanças',
    titulo: 'Desvios',
    texto:
      'Um desvio autoriza fazer diferente do documento vigente por um tempo ou numa quantidade definida, sem mudar o documento. Por exemplo: usar outro eletrodo enquanto o de sempre não chega. Chega na segunda fase do Docs, quando pedidos e ordens já estiverem em uso.',
    acao: { rotulo: 'Ver as ordens de mudança' },
  },
  series: {
    eyebrow: 'Gestão',
    titulo: 'Séries e espaços',
    texto:
      'Onde a Qualidade cria as séries de documentos, como NRO-PRO-004, define os emissores e organiza os espaços de cada projeto e departamento. Até lá, as séries seguem o padrão de codificação da NRO-PUB-002.',
    acao: { rotulo: 'Ler o padrão de codificação', codigo: 'NRO-PUB-002-1' },
  },
  pessoas: {
    eyebrow: 'Gestão',
    titulo: 'Pessoas e papéis',
    texto:
      'Quem escreve, revisa, aprova e libera em cada espaço. As pessoas vêm do SOMA; aqui se define o comitê de mudanças e quem revisa cada série. Até lá, os papéis seguem o procedimento de controle de mudanças.',
    acao: { rotulo: 'Ler o procedimento', codigo: 'NRO-DIR-002-1' },
  },
};

export function EmBreve({ pagina }: { pagina?: string }) {
  const params = useParams({ strict: false }) as { pagina?: string };
  const p = PAGINAS[pagina ?? params.pagina ?? ''] ?? {
    eyebrow: 'Docs',
    titulo: 'Em breve',
    texto: 'Esta parte do Docs ainda está sendo construída.',
    acao: { rotulo: 'Voltar ao início' },
  };
  return (
    <>
      <Cabecalho eyebrow={p.eyebrow} titulo={p.titulo} />
      <Vazio
        glyph={<Hourglass className="ic" strokeWidth={1.4} />}
        titulo="Ainda não está pronto"
        texto={p.texto}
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
