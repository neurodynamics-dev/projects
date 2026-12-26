/* Os ícones vêm da biblioteca (NRO_ICONES, NRO_ESTADOS). Aqui ficam só os
   nomes que o Projects usa para os assuntos dele. */

import { junta } from './junta';

const NOME = {
  carteira: 'painel', tarefas: 'tarefa', carga: 'carga', horas: 'relogio', plano: 'cronograma', soma: 'externo',
  sino: 'sino', sol: 'sol', lua: 'lua', sair: 'sair', recolher: 'recolher', expandir: 'expandir', busca: 'buscar', menu: 'menu',
  mais: 'mais', menos: 'menos', direita: 'direita', esquerda: 'esquerda', baixo: 'baixo', cima: 'cima', voltar: 'seta-esquerda', fechar: 'fechar',
  editar: 'editar', lixo: 'excluir', ligar: 'link', baixar: 'baixar', subir: 'subir', filtro: 'filtrar', recuar: 'recuar', avancar: 'avancar',
  bandeira: 'bandeira', marco: 'marco', alerta: 'alerta', copiar: 'copiar', olho: 'ver', calcular: 'recalcular', quadro: 'quadro',
  riscos: 'risco', status: 'relatorio', ajustes: 'ajustes', pessoas: 'pessoas', pessoa: 'pessoa', visao: 'grafico', check: 'visto', relogio: 'relogio',
  arrastar: 'arrastar', hoje: 'hoje', zoomMais: 'aproximar', zoomMenos: 'afastar', negrito: 'negrito', italico: 'italico',
  lista: 'lista', listaNum: 'lista-numerada', tarefa: 'tarefa', citacao: 'citacao', codigo: 'codigo', arroba: 'mencao',
  cerquilha: 'cerquilha', tabela: 'tabela', dinheiro: 'dinheiro', opcoes: 'opcoes', calendario: 'calendario', conversa: 'conversa',
  historico: 'historico', projeto: 'projetos',
} as const;

export type NomeIcone = keyof typeof NOME;

/** o ícone de traço, 20 px (p: 16, g: 24). Decorativo: quem dá nome é o botão */
export function Ic({ n, tam, className }: { n: NomeIcone; tam?: 'p' | 'g'; className?: string }) {
  return <svg className={junta('n-ic', tam, className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: NRO_ICONES[NOME[n]] }} />;
}

export type NomeEstado = 'rascunho' | 'aberto' | 'andamento1' | 'andamento2' | 'andamento3' | 'espera' | 'aprovado' | 'recusado' | 'cancelado' | 'vencido';

/** a marca de um estado: a forma diz tanto quanto a cor */
export function MarcaEstado({ n, className }: { n: NomeEstado; className?: string }) {
  return <svg className={className} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: NRO_ESTADOS[n] }} />;
}
