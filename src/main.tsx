import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../ds/tokens.css';
import '../ds/neuro.css';
import '../ds/select.css';
import './estilo/app.css';
import { App } from './App';
import { ErroApi } from './lib/api';
import { ProvedorSessao } from './lib/sessao';
import { ProvedorAvisos } from './ui/comum';

const consultas = new QueryClient({
  defaultOptions: {
    queries: {
      // sem permissão ou não encontrado não melhora tentando de novo
      retry: (n, e) => n < 2 && !(e instanceof ErroApi && ['sem_permissao', 'nao_encontrado', 'invalido', 'sem_registro'].includes(e.status)),
      refetchOnWindowFocus: false,
    },
  },
});

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <QueryClientProvider client={consultas}>
      <ProvedorAvisos>
        <ProvedorSessao>
          <App />
        </ProvedorSessao>
      </ProvedorAvisos>
    </QueryClientProvider>
  </StrictMode>,
);
