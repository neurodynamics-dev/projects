/* Os ícones de traço do SOMA: 24×24, traço 1,7, pontas redondas. */

import type { SVGProps } from 'react';

const D: Record<string, string> = {
  carteira: 'M4 5h7v6H4zM13 5h7v4h-7zM13 11h7v8h-7zM4 13h7v6H4z',
  tarefas: 'M9 11.5l2.2 2.2L15.5 9.5M5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-13A1.5 1.5 0 0 1 5.5 4z',
  carga: 'M4 20V10M9.3 20V4M14.6 20v-7M20 20v-11',
  horas: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  plano: 'M4 6h9M7 11h10M10 16h10M4 4v16',
  soma: 'M14 4h6v6M20 4l-8.5 8.5M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10',
  sino: 'M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M13.7 21a2 2 0 0 1-3.4 0',
  sol: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4',
  lua: 'M20 14.6A8.5 8.5 0 0 1 9.4 4a8.5 8.5 0 1 0 10.6 10.6z',
  sair: 'M9 20H5.5A1.5 1.5 0 0 1 4 18.5v-13A1.5 1.5 0 0 1 5.5 4H9M15.5 16.5 20 12l-4.5-4.5M20 12H9',
  recolher: 'M5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11A2.5 2.5 0 0 1 5.5 4zM9.5 4v16M16 9.5 13.5 12l2.5 2.5',
  expandir: 'M5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11A2.5 2.5 0 0 1 5.5 4zM9.5 4v16M13.5 9.5 16 12l-2.5 2.5',
  busca: 'M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM16 16l4.5 4.5',
  menu: 'M4 7h16M4 12h16M4 17h10',
  mais: 'M12 5v14M5 12h14',
  menos: 'M5 12h14',
  direita: 'M9 6l6 6-6 6',
  esquerda: 'M15 6l-6 6 6 6',
  baixo: 'M6 9l6 6 6-6',
  cima: 'M6 15l6-6 6 6',
  fechar: 'M6 6l12 12M18 6 6 18',
  editar: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  lixo: 'M4 7h16M10 11v6M14 11v6M5.5 7l1 12.5A1.5 1.5 0 0 0 8 21h8a1.5 1.5 0 0 0 1.5-1.5L18.5 7M9 7V4.5A.5.5 0 0 1 9.5 4h5a.5.5 0 0 1 .5.5V7',
  ligar: 'M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1',
  baixar: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14',
  subir: 'M12 15V4M7.5 8.5 12 4l4.5 4.5M5 20h14',
  filtro: 'M4 5h16l-6 7.5V19l-4 1.5v-8z',
  recuar: 'M4 6h16M10 10h10M10 14h10M4 18h16M7 10l-3 2 3 2',
  avancar: 'M4 6h16M10 10h10M10 14h10M4 18h16M4 10l3 2-3 2',
  bandeira: 'M5 21V4M5 4h11l-2 4 2 4H5',
  marco: 'M12 3l7 9-7 9-7-9z',
  alerta: 'M12 9v4M12 17h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  copiar: 'M9 9h10.5A1.5 1.5 0 0 1 21 10.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 9 19.5zM5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5',
  olho: 'M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  calcular: 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4',
  quadro: 'M4 5h4.5v14H4zM9.75 5h4.5v9h-4.5zM15.5 5H20v11h-4.5z',
  riscos: 'M12 3 3 7v5c0 5 3.8 8.4 9 9 5.2-.6 9-4 9-9V7zM12 8v4M12 16h.01',
  status: 'M5 4h14v16H5zM8.5 8.5h7M8.5 12h7M8.5 15.5h4',
  ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  recursos: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2.5 21a6.5 6.5 0 0 1 13 0M16 3.3a4 4 0 0 1 0 7.4M21.5 21a6.5 6.5 0 0 0-4-6',
  visao: 'M4 19V5M4 19h16M8 15l4-4 3 3 5-6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  relogio: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  arrastar: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  hoje: 'M5 5h14v15H5zM5 9h14M9 3v4M15 3v4M12 13v3',
  zoomMais: 'M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM16 16l4.5 4.5M11 8v6M8 11h6',
  zoomMenos: 'M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM16 16l4.5 4.5M8 11h6',
  negrito: 'M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z',
  italico: 'M10 5h8M6 19h8M14 5l-4 14',
  lista: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  listaNum: 'M10 6h10M10 12h10M10 18h10M4 5h1.5v4M4 9h3M4 15.5c0-1 2.8-1 2.8.6 0 1.1-2.8 1.6-2.8 2.9h3',
  caixa: 'M4.5 4h15a.5.5 0 0 1 .5.5v15a.5.5 0 0 1-.5.5h-15a.5.5 0 0 1-.5-.5v-15a.5.5 0 0 1 .5-.5zM8 12l3 3 5-6',
  citacao: 'M6 17h3l2-4V7H5v6h3M14 17h3l2-4V7h-6v6h3',
  codigo: 'M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14',
  arroba: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1',
  cerquilha: 'M5 9h14M5 15h14M10 4 8 20M16 4l-2 16',
  tabela: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14',
  dinheiro: 'M12 3v18M16.5 7.5c-.8-1.2-2.4-2-4.5-2-2.8 0-4.5 1.4-4.5 3.2 0 4.3 9.5 2.2 9.5 6.6 0 1.9-1.9 3.2-5 3.2-2.3 0-4-.8-5-2.3',
};

export type NomeIcone = keyof typeof D;

export function Ic({ n, className, ...props }: { n: NomeIcone } & SVGProps<SVGSVGElement>) {
  return (
    <svg className={className ?? 'ic'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
      <path d={D[n]} />
    </svg>
  );
}
