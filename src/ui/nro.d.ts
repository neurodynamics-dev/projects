/* Os globais da biblioteca NRO UI (public/ui/nro-ui.js), carregada antes
   do app. Só o que o Projects usa; a lista inteira está na vitrine. */

export interface ItemMenu {
  texto?: string;
  detalhe?: string;
  icone?: string;
  href?: string;
  fora?: boolean;
  fazer?: () => void;
  perigo?: boolean;
  marcado?: boolean;
  atalho?: string;
  /** o nome de um grupo */
  titulo?: string;
  /** quem é, no alto do menu da conta */
  eu?: { nome: string; foto_url?: string | null };
  seloHtml?: string;
  /** uma escolha na própria linha: a aparência */
  linha?: string;
  opcoes?: [string, string][];
  valor?: string;
  aoMudar?: (v: string) => void;
}

export interface Pergunta {
  titulo: string;
  texto?: string;
  botao?: string;
  cancelar?: string;
  confirma?: boolean;
  perigo?: boolean;
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      /** a luz da casa atrás de um widget (biblioteca, blocos/pintura.js) */
      'n-pintura': { cena: 'veu' | 'horizonte' | 'fitas' | 'seda' | 'ceu'; v?: string; vivo?: string; noite?: string };
    }
  }
}

declare global {
  var NRO_ICONES: Record<string, string>;
  var NRO_ESTADOS: Record<string, string>;
  var NRO: {
    menu(botao: HTMLElement, itens: (ItemMenu | '-')[], op?: { rotulo?: string }): HTMLElement | undefined;
    recado(texto: string, op?: { erro?: boolean; acao?: { rotulo: string; fazer: () => void }; tempo?: number }): HTMLElement;
    perguntar(p: Pergunta): Promise<boolean>;
    tema(t: 'claro' | 'escuro' | 'sistema'): void;
    temaEscolhido(): 'claro' | 'escuro' | 'sistema';
  };
}
