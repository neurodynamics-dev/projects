/* Os blocos são os da biblioteca (src/nro, que vem pronta de
   brand/_biblioteca/react e não se edita aqui). O Projects só acrescenta
   isto: aqui uma pessoa é o número de registro, e o rosto sai da equipe
   que a sessão carregou. */

import type { ReactNode } from 'react';
import { useSessao } from '../lib/sessao';
import { type Gente, Pessoa as PessoaNro, Retrato as RetratoNro, Retratos as RetratosNro } from '../nro/blocos';

export {
  Abas, Botao, BotaoIcone, Busca, Cabecalho, Camada, Campo, Carregando, Erro, Escolha, Esqueleto, Estado, type Familia, Folha, Html, Info, Item, Janela,
  Marca, Marcavel, Metrica, Nota, type Opcao, Progresso, Recorte, Secao, type Tom, Vazio, Widget,
} from '../nro/blocos';

type Registro = number | null | undefined;

export function useGente(): (r: Registro) => Gente | null {
  const s = useSessao();
  return r => (r ? s.porRegistro.get(r) ?? { nome: `Registro ${r}` } : null);
}

export function Retrato({ registro, ...p }: { registro: Registro; tam?: 'p' | 'g' | 'gg'; dica?: boolean; decorativo?: boolean }) {
  return <RetratoNro pessoa={useGente()(registro)} {...p} />;
}

export function Retratos({ registros, max }: { registros: number[]; max?: number }) {
  const gente = useGente();
  return <RetratosNro pessoas={registros.map(r => gente(r)!)} max={max} />;
}

export function Pessoa({ registro, ...p }: { registro: Registro; nome: ReactNode; sub?: ReactNode; href?: string }) {
  return <PessoaNro pessoa={useGente()(registro)} {...p} />;
}
