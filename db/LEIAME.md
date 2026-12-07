# O banco do Projects

O Projects não tem banco próprio: ele vive no banco do SOMA (o Postgres
do Supabase), ao lado do portal. Tudo o que ele acrescenta está numa
migração só, [`projects_1.0.0.sql`](projects_1.0.0.sql):

- **Tabelas `pj_*`**, com RLS:
  - planos;
  - itens da EAP, dependências e linhas de base;
  - capacidades, engajamentos e alocações;
  - horas e taxas;
  - riscos, relatórios de status e quadros;
  - histórico de progresso.
- **Funções `pj_*`:** toda escrita passa por elas (`security definer`, um
  argumento `p jsonb`). As tabelas não têm política de escrita.
- **Leituras prontas para o app:** `pj_plano_dados`, `pj_carteira`,
  `pj_indicadores`, `pj_evm_serie` e `pj_carga`.
- **O esquema `bi` e o papel `bi_leitor`:** para o Apache Superset. Veja
  [superset/LEIAME.md](../superset/LEIAME.md).

O cabeçalho da migração explica o modelo: o plano é a camada de
planejamento de um projeto ou trabalho que já existe, e a tarefa é o
cartão de Atividades.

## Aplicar no Supabase

Pré-requisitos: o SOMA com as migrações 2.18.0 (contas, papéis, cartão
espelhado) e 2.23.0 (trabalhos). A migração confere e para com uma
mensagem clara se faltar alguma.

1. No painel do Supabase, abra o **SQL Editor**.
2. Cole o arquivo `projects_1.0.0.sql` **inteiro** e rode.
3. Confira a linha `projects_1.0.0` em `public.migracoes`.

A migração é idempotente: rodar de novo não apaga nada nem duplica
nada. O teste do banco aplica duas vezes seguidas para garantir isso.

Depois de aplicar:

- **Configuração** (`pj_config`, uma linha só): as horas de 1 FTE por
  semana, a capacidade padrão, as horas do dia, a taxa padrão, a moeda,
  o endereço do app e a cadência das sprints da equipe (`sprint_semanas`,
  de 1 a 8, e `sprint_inicio`, o dia em que a sprint 1 começou; os
  valores iniciais são duas semanas a partir de 05/01/2026). Acerte a
  cadência com a da equipe antes de usar: mudar depois renumera as
  sprints de todos os planos que não têm cadência própria. Os outros
  valores iniciais servem para começar. Quem muda
  é admin, a liderança e o PMO, na tela **Configuração** do app (no menu
  deles), que salva por `pj_config_salvar`: cada campo é conferido à
  parte, e a função guarda quem mudou e quando. A equipe toda lê a
  tabela, menos a taxa padrão, que é custo: ela vem só por
  `pj_config_ler`, e só para quem vê custos (como as taxas de
  `pj_taxas`). No SQL Editor, que roda como `postgres`, dá para mudar
  direto:

  ```sql
  update pj_config set horas_fte = 40, capacidade_padrao_h = 30, atualizado_em = now(), atualizado_por = null where id;
  ```
- **Superset:** a conta de leitura é criada à mão, fora do repositório,
  como em [superset/LEIAME.md](../superset/LEIAME.md).

## Testar

O teste ([`testes/projects_1.0.0.sql`](testes/projects_1.0.0.sql)) roda
num PostgreSQL 16 local, sobre a base dos testes do portal: as mesmas
pessoas fictícias, os mesmos grupos e papéis. Ele cobre:

- a migração aplicada duas vezes;
- as funções de escrita, com as permissões de quem pode e de quem não
  pode;
- a RLS de leitura (quem não vê o cartão não vê o item) e a conta
  bloqueada;
- a importação, os cálculos de carga e de valor agregado;
- as sprints: a cadência da equipe e a do plano, a sprint de cada data
  (`pj_sprint_de`), a coluna de cada cartão no quadro por sprint e os
  números da sprint em `pj_indicadores`;
- as visões do `bi`, lidas como `bi_leitor`.

Precisa de:

- um PostgreSQL 16 (o servidor e os clientes `psql`, `createdb` e
  `dropdb`);
- o repositório do portal clonado ao lado deste (`../membro`) ou
  apontado por `MEMBRO`.

Com o servidor apontado pelas variáveis do `psql`:

```bash
export PGHOST=/tmp/pg PGPORT=5544 PGUSER=postgres
```

```bash
bash db/testes/rodar.sh
```

Na primeira vez, o script monta a base do SOMA (os bancos `tbase` e
`pj_soma`) com o `preparar-base.sh` do portal. Depois, só copia
`pj_soma` e roda. Para refazer a base (quando o portal muda):

```bash
bash db/testes/rodar.sh --base
```

Cada verificação imprime `ok`. A primeira que falha para tudo com
`FALHOU: …`, e o script termina com erro. No fim, aparece `projects
1.0.0: tudo certo`.

## Os dados do teste ponta a ponta

O teste do app (`e2e/`) usa os dados de `e2e/dados/demo.json`, que saem
deste banco. Com a base do SOMA montada (o `rodar.sh` acima), gere de
novo depois de mudar a migração ou o roteiro `e2e/dados/demo.sql`:

```bash
npm run e2e:dados
```

O gerador:

1. monta o banco `pj_demo` a partir de `pj_soma`, com a migração;
2. roda o roteiro;
3. calcula os cronogramas com o motor do app;
4. exporta o que o Supabase devolveria ao Bruno Tavares (registro 11),
   com os ids e os carimbos de tempo trocados por valores fixos.

O arquivo sai igual a cada geração: um diff em `demo.json` é sempre uma
mudança de verdade.

## Mudar o banco

- **Versões:** a 1.0.0 é a primeira. Mudanças depois de publicada vão em
  migrações novas (`projects_1.1.0.sql`…), com o teste correspondente em
  `testes/`.
- **O `bi`:** os nomes e as colunas das visões são o contrato com os
  painéis. Acrescentar colunas não quebra nada; renomear ou mudar o
  sentido de uma pede aviso a quem mantém os painéis.
- **O que é do portal:** cartões, comentários, notificações, grupos e
  papéis. Se o Projects precisar de algo novo ali, a mudança vai no
  repositório do portal.
