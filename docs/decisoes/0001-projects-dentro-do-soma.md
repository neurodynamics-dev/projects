# 0001. O Projects dentro do SOMA

- **Estado:** aceita
- **Data:** 4/12/2026

## Contexto

A NeuroDynamics precisava de gestão de projetos de verdade:

- cronograma com Gantt e caminho crítico;
- marcos e linhas de base;
- distribuição de FTE e horas;
- riscos e relatórios de status;
- painéis para a gestão.

Os recursos de referência são os que costumam ser pagos no MS Project e
no OpenProject.

O SOMA (o portal do membro) já tinha as peças em volta:

- as contas, os grupos e os papéis;
- os projetos e os trabalhos;
- os quadros de Atividades, com cartões, comentários, menções e avisos.

O Studio mostrou o caminho para uma ferramenta nova: um app próprio, com
domínio próprio, sobre o mesmo banco, que se separa aos poucos do
portal.

As condições eram:

- o mesmo login e as mesmas permissões;
- os dados portáveis (nada preso num formato só nosso);
- um caminho para o Apache Superset;
- Markdown como no GitHub nos textos;
- o kanban refeito sobre uma biblioteca consolidada.

## Decisão

### 1. O mesmo banco, o mesmo login, outro app

O Projects é um app estático em `projects.neurodynamics.dev` que fala
com o mesmo projeto do Supabase que o portal:

- **Login:** a mesma conta e a mesma senha. A sessão fica guardada com
  a chave do Projects (`nd.projects.auth`), separada da do portal.
- **Permissões:** as mesmas funções do SOMA (`conta_ativa`,
  `papel_atual`, `sou_do_grupo`).
- **Banco:** tudo o que o Projects acrescenta fica no prefixo `pj_`,
  numa migração própria.

### 2. A tarefa é o cartão de Atividades

Não existe um segundo cadastro de tarefas:

- **A tarefa:** cada item da EAP (fase, tarefa ou marco) é um cartão do
  quadro da equipe. Ele tem o mesmo código (EQU-7), os mesmos
  comentários, checklists, etiquetas e avisos.
- **O que é de cronograma** fica em `pj_itens`, 1:1 com o cartão: o
  pai, a ordem, o tipo, o modo, o início, a duração, a restrição, a data
  limite, o progresso e o realizado.
- **O fim da tarefa** é o prazo do cartão. O portal, a agenda e o
  início do SOMA mostram o cronograma sem saber que ele existe.
- **O plano** é a camada de planejamento de um projeto ou trabalho que
  já existe (1:1). Ele nasce na primeira vez que alguém da equipe abre
  o cronograma.

### 3. Escrever por funções, ler pela RLS

- **Escrita:** toda escrita é uma função `pj_*` (`security definer`, um
  argumento `p jsonb`), que confere a permissão e os dados e devolve
  `{status, campo}`. As tabelas não têm política de escrita.
- **Leitura:** segue a regra dos cartões: quem não vê o cartão não vê o
  item dele. As leituras grandes (`pj_plano_dados`, `pj_carteira`,
  `pj_carga`) vêm numa ida só.

É o mesmo padrão das funções de Atividades do portal (`atividade_criar`,
`atividade_editar`).

### 4. O cálculo do cronograma no navegador

O motor (`src/motor/`) calcula no navegador e em TypeScript, sem
depender da tela:

- o CPM, com os calendários, as restrições, a data limite, o modo
  manual e o realizado;
- as linhas de base;
- o nivelamento de recursos;
- o valor agregado.

O app grava o resultado (`pj_itens_salvar`): as datas, a folga e o
caminho crítico. O portal e o `bi` leem esses valores já calculados.

O banco tem as contas que precisam valer sem o app: os dias úteis, a
carga das pessoas e o valor agregado ao longo do tempo. Essas contas
seguem as mesmas regras do motor (`calendario.ts` ↔ `pj_dias_uteis`,
`recursos.ts` ↔ `pj_carga_base`).

O motivo:

- o cálculo é instantâneo enquanto se arrasta uma barra no Gantt;
- o motor tem testes de unidade;
- o site continua estático, sem servidor para manter.

### 5. O kanban sobre o dnd-kit

O quadro foi refeito do zero sobre o [dnd-kit](https://dndkit.com/):

- arrastar com o mouse, o dedo e o teclado, com anúncios para o leitor
  de tela;
- limites de WIP;
- quadros por status, responsável, fase, prioridade ou colunas livres.

O dnd-kit é mantido, modular e acessível. O react-beautiful-dnd, a
alternativa mais conhecida, foi descontinuado pela Atlassian.

### 6. Markdown com as convenções do portal

Os textos usam markdown-it, com o HTML digitado desligado, e a saída
passa pelo DOMPurify. Valem as convenções da 2.17.0 do portal:

- `@Nome` menciona;
- os códigos do SOMA viram link;
- `- [ ]` vira lista de verificação.

O que se escreve num lugar se lê igual no outro.

### 7. Portabilidade por formatos abertos

Um modelo neutro (`src/portabilidade/modelo.ts`) liga o plano aos
formatos:

- MS Project XML (MSPDI) e CSV, nos dois sentidos;
- JSON próprio e versionado (`nro.projects`), com o plano inteiro, que
  volta pela importação (menos o histórico: os relatórios de status e as
  horas);
- iCalendar.

O `.mpp`, binário e fechado, fica de fora: o MS Project e o ProjectLibre
salvam em XML. Veja [FORMATOS.md](../FORMATOS.md).

### 8. BI por visões estáveis, sem API

O Superset lê o esquema `bi`, por uma conta só de leitura que herda o
papel `bi_leitor`. As visões são o contrato com os painéis:

- não ficam expostas na API do Supabase;
- não mostram taxas de pessoas;
- mostram o custo só agregado.

Veja [superset/LEIAME.md](../../superset/LEIAME.md).

### 9. O OpenProject como referência, não como código

O OpenProject serviu de referência de recursos e de conceitos:

- os tipos de relação;
- as linhas de base;
- os quadros;
- o RAID.

O código dele é GPLv3: nada foi copiado, e a implementação daqui é
original. As regras de agendamento e o formato do XML seguem a
documentação pública do MS Project.

## Alternativas consideradas

- **Instalar o OpenProject ao lado do SOMA:**
  - seria um segundo login e um segundo cadastro de pessoas e tarefas;
  - os cartões e os avisos do portal não conversariam com ele;
  - seria um servidor Ruby para manter.
- **Um banco só do Projects:**
  - copiaria contas, grupos e cartões;
  - a sincronização seria o problema principal.

  Fica como caminho para quando a separação do portal estiver madura: o
  prefixo `pj_` e a fronteira das funções facilitam a mudança.
- **Calcular o cronograma no banco, em PL/pgSQL:**
  - o Gantt interativo dependeria de uma ida ao servidor a cada
    arrasto;
  - o motor seria mais difícil de testar e de evoluir.
- **Tarefas próprias do Projects, ligadas aos cartões:** duas fontes da
  verdade para o prazo e o status.

## Consequências

- **Para a equipe:**
  - nada a migrar;
  - as tarefas do plano aparecem no portal como sempre;
  - um login só.
- **Acoplamento:** o Projects depende do esquema do SOMA (atividades,
  grupos, papéis). Mudanças nessas tabelas precisam passar pelos testes
  dos dois repositórios. O teste do banco daqui roda sobre a base de
  testes do portal.
- **Duas implementações da mesma regra:** as regras de calendário e de
  carga estão em TypeScript e em SQL. Os testes dos dois lados e os
  dados de demonstração conferem que batem: os dados são gerados no
  banco real, com o motor do app.
- **Os limites atuais:**
  - planos grandes (milhares de itens) calculam no navegador;
  - a importação aceita até 3.000 tarefas por vez;
  - do JSON, os relatórios de status e as horas não voltam pela
    importação: ficam no arquivo, como o histórico do plano de origem.
