/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DOCS_API?: 'simulada' | 'cascadia';
  readonly VITE_CASCADIA_URL?: string;
  readonly VITE_CASCADIA_DESIGN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
