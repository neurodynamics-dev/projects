# 0002. A sprint como unidade de tempo

- **Estado:** aceita
- **Data:** 6/12/2026

## Contexto

A primeira versão media o tempo como o MS Project: durações em dias
úteis, trabalho em horas, carga da equipe por semana, valor agregado em
horas e folha de horas para todo plano.

Os planos da NeuroDynamics são tocados por gente com pouca
disponibilidade, que divide o tempo com outras atividades. Lançar horas
toda semana não acontece, e um cronograma em dias dá uma precisão que
ninguém acompanha. A equipe já trabalha em sprints, em geral de duas
semanas.

## Decisão

### 1. A cadência da equipe, com a do plano por cima

- A Configuração guarda a cadência da equipe: quantas semanas a sprint
  dura (1 a 8) e o dia em que a sprint 1 começou. A numeração é a mesma
  para todos: S24 é a mesma quinzena em todo plano.
- Um plano pode ter cadência própria, campo a campo; o que ele não
  define vem da equipe.
- A conta é uma só, no banco (`pj_sprint_de`) e no app (`sprintDe`), com
  testes dos dois lados.

### 2. Por dentro, dias úteis

O cronograma continua calculado em dias úteis: dependências, defasagens,
feriados, exceções e folgas. A sprint é como a duração se mostra e se
digita: numa sprint de duas semanas com cinco dias úteis por semana,
1,5 sprint são 15 dias úteis. `3d` ainda digita em dias.

O motivo:

- o MS Project XML e o CSV continuam trocando durações sem perda;
- feriados e exceções não cabem numa sprint inteira;
- o motor de cronograma, já testado, não muda.

### 3. Horas opcionais, plano a plano

`pj_planos.lanca_horas`, desligado por padrão:

- **Sem horas:** ninguém lança. O valor agregado vai em porcentagem do
  trabalho planejado, com o SPI e o cronograma agregado; o CPI, o EAC e
  o TCPI, que pedem custo real, saem da tela.
- **Com horas:** tudo como antes, para o plano que precisa prestar
  contas de horas ou de custo.
- **Ao desligar:** as horas já lançadas ficam para consulta, correção e
  aprovação; lançamento novo, não.

### 4. Acompanhar o que se entrega em cada sprint

- **Visão geral:** a sprint atual (entregues, a entregar, atrasadas), as
  entregas por sprint e o término previsto em duas leituras:
  - pelo cronograma;
  - pelo ritmo das entregas: uma simulação de Monte Carlo que sorteia,
    sprint a sprint, as entregas de uma das sprints fechadas até cobrir
    as tarefas abertas. Pede pelo menos três sprints fechadas e alguma
    entrega nelas.
- **Status:** um relatório por sprint, com o retrato dela.
- **Quadro por sprint:** o cartão fica na sprint em que a tarefa começa;
  soltar em outra planeja a tarefa nela ("não iniciar antes de" o
  começo da sprint), e as dependências podem recusar.
- **Carga:** em FTE por sprint da equipe. Uma sprint de duas semanas com
  40 h por semana para 1 FTE tem 80 h; quem tem 40 h alocadas nela está
  com 0,5 FTE.
- **Desvios:** do término e o SV(t), em sprints com uma casa, e os dias
  no detalhe.

## Alternativas consideradas

- **Pontos de história e velocidade:** pediriam estimar cada tarefa em
  pontos, o que a equipe não faz. O ritmo conta tarefas entregues, que
  não pede estimativa; o custo é supor tarefas de tamanho parecido, e a
  tela diz isso. A previsão pelo cronograma, que considera a duração de
  cada tarefa, fica ao lado.
- **Guardar as durações em sprints:** quebraria a troca com o MS
  Project, arredondaria feriados e exceções e mudaria o motor.
- **Tirar as horas de vez:** há planos que precisam delas, por contrato
  ou por custo.

## Consequências

- **Mudar a cadência renumera as sprints** de todos os planos que seguem
  a da equipe. Acerte a cadência antes de usar.
- **Planos com cadência própria** numeram as sprints de outro jeito. A
  carga da equipe, que soma todos os planos, usa sempre a cadência da
  equipe.
- **A previsão pelo ritmo erra** quando as tarefas têm tamanhos muito
  diferentes; por isso ela nunca aparece sozinha.
- **O `bi`** ganhou `bi.sprints` e `bi.carga_sprint`, e as sprints em
  `bi.planos` e `bi.itens`. Veja [superset/LEIAME.md](../../superset/LEIAME.md).
