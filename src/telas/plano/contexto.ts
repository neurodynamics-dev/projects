/* O que toda seção do plano recebe: os dados, o cronograma calculado e
   o jeito de gravar itens já recalculados. */

import { createContext, useContext } from 'react';
import type { Edicao, LinhaSalvar, PlanoCalculado } from '../../lib/plano';
import type { DadosPlano } from '../../lib/tipos';

export interface CtxPlano {
  codigo: string;
  id: string;
  dados: DadosPlano;
  pc: PlanoCalculado;
  editor: boolean;
  gestor: boolean;
  /** grava edições de cronograma recalculando o plano (uma gravação só) */
  salvarEdicoes(edicoes: Map<string, Edicao>, op?: { mensagem?: string; naoAntesDe?: string | null }): Promise<boolean>;
  /** grava linhas já prontas de pj_itens_salvar */
  salvarLinhas(linhas: LinhaSalvar[], mensagem?: string): Promise<boolean>;
  recarregar(): Promise<unknown>;
  /** depois de uma mudança de estrutura (tarefa nova, dependência): relê, recalcula e grava */
  recalcularEGravar(mensagem?: string): Promise<boolean>;
  /** as tarefas do plano para o # do editor */
  referencias: { codigo: string; titulo: string; sub?: string }[];
}

export const ContextoPlano = createContext<CtxPlano | null>(null);

export function usePlanoAtual(): CtxPlano {
  const c = useContext(ContextoPlano);
  if (!c) throw new Error('usePlanoAtual fora da tela do plano');
  return c;
}
