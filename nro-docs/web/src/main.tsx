import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { ApiProvider } from './api/contexto';
import { escolherApi } from './api';
import { criarRouter } from './rotas';
import { ToastProvider } from './ui/sobreposicoes';
import { instalarDicas } from './ui/dica';
import './estilos/app.css';

// o tema escolhido vale antes de a página pintar, como no SOMA
try {
  if (localStorage.getItem('nd.tema') === 'claro') document.documentElement.dataset.tema = 'claro';
} catch {
  /* sem armazenamento: tema escuro */
}

instalarDicas();

const api = escolherApi();
const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 5_000 } },
});
const router = criarRouter(queryClient);

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <ApiProvider api={api}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>
    </ApiProvider>
  </StrictMode>,
);
