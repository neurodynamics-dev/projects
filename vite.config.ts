/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { SUPABASE_URL } from './src/config.ts';

/* A política de conteúdo vai só no build: no dev, o Vite injeta scripts
   em linha (o HMR e o React Refresh) que ela bloquearia. O GitHub Pages
   não deixa pôr cabeçalhos, então ela vai numa <meta>. */
function politicaDeConteudo(urlSupabase: string): Plugin {
  const supa = new URL(urlSupabase);
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    // o React escreve estilos pelo CSSOM; o markdown-it alinha colunas de tabela com style=""
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    `connect-src 'self' ${supa.origin} wss://${supa.host}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'nro-csp',
    apply: 'build',
    transformIndexHtml: html => html.replace('<meta charset="utf-8">',
      `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">\n<meta name="referrer" content="strict-origin-when-cross-origin">`),
  };
}

export default defineConfig(({ mode }) => ({
  base: '/',
  // o .env.local pode apontar outro banco (VITE_SUPABASE_URL): a política acompanha
  plugins: [react(), politicaDeConteudo(loadEnv(mode, '.', 'VITE_').VITE_SUPABASE_URL || SUPABASE_URL)],
  build: { target: 'es2022', sourcemap: true, chunkSizeWarningLimit: 900 },
  server: { port: 5180 },
  preview: { port: 5181 },
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    environment: 'node',
  },
}));
