/* As rotas. O plano (Gantt, quadro, recursos) e a tarefa vêm em pedaços
   separados do código, carregados quando se abre. */

import { lazy, Suspense } from 'react';
import { casar, useCaminho } from './lib/rota';
import { useContaSessao } from './lib/sessao';
import { Casca } from './ui/Casca';
import { Carregando, Vazio } from './ui/comum';
import { AcessoEncerrado, ErroDeEntrada, Login } from './ui/Login';

const Carteira = lazy(() => import('./telas/Carteira'));
const Minhas = lazy(() => import('./telas/Minhas'));
const MinhasHoras = lazy(() => import('./telas/MinhasHoras'));
const Carga = lazy(() => import('./telas/Carga'));
const Plano = lazy(() => import('./telas/Plano'));
const Tarefa = lazy(() => import('./telas/Tarefa'));
const AtalhoRaid = lazy(() => import('./telas/AtalhoRaid'));
const Configuracao = lazy(() => import('./telas/Configuracao'));

function Rotas() {
  const c = useCaminho();
  let m: Record<string, string> | null;
  if (c === '/') return <Carteira />;
  if (c === '/minhas') return <Minhas />;
  if (c === '/horas') return <MinhasHoras />;
  if (c === '/carga') return <Carga />;
  if (c === '/config') return <Configuracao />;
  if ((m = casar('/pessoas/:registro', c))) return <Carga registro={Number(m.registro)} />;
  if ((m = casar('/p/:codigo/*', c))) return <Plano codigo={m.codigo.toUpperCase()} resto={m['*'] ?? ''} />;
  if ((m = casar('/t/:codigo', c))) return <Tarefa codigo={m.codigo.toUpperCase()} />;
  if ((m = casar('/r/:codigo', c))) return <AtalhoRaid codigo={m.codigo.toUpperCase()} />;
  return (
    <Vazio icone="alerta" titulo="Esta página não existe" texto="O endereço pode ter mudado ou estar incompleto.">
      <a className="btn ghost mini" href="#/">Ir para a carteira</a>
    </Vazio>
  );
}

export function App() {
  const { estado, recarregar } = useContaSessao();
  if (estado.fase === 'carregando') return <Carregando texto="Abrindo o Projects" />;
  if (estado.fase === 'fora') return <Login aviso={estado.aviso} />;
  if (estado.fase === 'encerrada') return <AcessoEncerrado />;
  if (estado.fase === 'erro') return <ErroDeEntrada mensagem={estado.mensagem} tentar={recarregar} />;
  return (
    <Casca>
      <Suspense fallback={<Carregando />}>
        <Rotas />
      </Suspense>
    </Casca>
  );
}
