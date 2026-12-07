# Painéis de gestão com o Apache Superset

O Projects grava tudo no banco do SOMA (o Postgres do Supabase). Para os
painéis da gestão (a carteira, a carga da equipe, a curva S, os riscos),
o [Apache Superset](https://superset.apache.org/) lê o esquema `bi`: um
conjunto de visões estáveis, feitas para isso, por uma conta só de
leitura.

```text
Projects (app)  ──escreve──▶  public.pj_*   (tabelas, com RLS)
                                   │
                                   ▼
Superset  ──lê, como bi_leitor──▶  bi.*      (visões estáveis)
```

## O que a migração já faz

A migração `db/projects_1.0.0.sql` cria:

- **O esquema `bi`** com as visões descritas [abaixo](#as-visões).
- **O papel `bi_leitor`**, sem login. Ele tem:
  - uso do esquema `bi` e leitura das visões;
  - execução das funções que as visões chamam (`pj_evm_em`,
    `pj_carga_base`, `pj_sprint_cadencia` e `pj_sprint_de`).

  Nada nas tabelas de `public`, nenhuma escrita.
- **O bloqueio da API:** os papéis `anon` e `authenticated` do Supabase
  não têm uso no `bi`. O `bi` também não entra na API do Supabase, porque
  o PostgREST só publica os esquemas configurados. Não acrescente `bi`
  aos esquemas expostos da API.

A conta com login, a que o Superset usa, **não está no repositório**:
senha não vai para o git. Ela é criada à mão, uma vez, como no próximo
passo.

## O que o bi mostra, e para quem

As visões rodam com os direitos do dono delas, não de quem consulta:
**o `bi` vê todos os planos**, sem a regra de visibilidade dos quadros
que o app aplica a cada pessoa. É uma fonte para a gestão.

Por isso:

- **Quem entra no Superset:** dê acesso aos painéis do Projects só a
  quem já vê os planos no SOMA (a gestão, o PMO, os responsáveis pelos
  projetos).
- **Equipe que só deve ver os próprios planos:** use as regras de *Row
  Level Security* do próprio Superset (Settings, Row Level Security),
  com um filtro por dataset. Por exemplo:

  ```sql
  plano_id in (select plano_id from bi.planos where equipe = 'Sinais')
  ```
- **Custo:** só sai somado por plano e mês (`bi.custos_mensais`). A taxa
  de cada pessoa nunca sai.
- **Pessoas:** aparecem pelo registro e pelo nome, com cargo e
  departamento. O e-mail não sai.
- **Ausências:** entram como horas (`ausente_h`, que junta férias e
  afastamentos), sem dizer o motivo.

## 1. Criar a conta do Superset

No painel do Supabase, abra o **SQL Editor** (ele roda como `postgres`)
e rode, trocando a senha por uma gerada na hora (um gerenciador de
senhas, ou `openssl rand -base64 32`):

```sql
create role superset_projects login password 'TROQUE-POR-UMA-SENHA-GERADA'
  in role bi_leitor connection limit 5;
alter role superset_projects set search_path = bi;
alter role superset_projects set default_transaction_read_only = on;
alter role superset_projects set statement_timeout = '60s';
```

O que cada linha faz:

- **`in role bi_leitor`:** a conta herda só a leitura do `bi`.
- **`connection limit 5`:** o Superset não ocupa as conexões do banco.
- **`search_path = bi`:** no SQL Lab, `select * from planos` já lê
  `bi.planos`.
- **`default_transaction_read_only`:** mesmo um erro de configuração no
  Superset não consegue escrever.
- **`statement_timeout`:** uma consulta pesada não segura o banco.

Guarde a senha no cofre da equipe. Ela não vai para o git, nem para
issue, nem para chat.

## 2. Conferir o acesso

Conecte com a conta nova (no psql, ou no SQL Lab depois do passo 3) e
rode [`conferir.sql`](conferir.sql). Toda linha deve dar `ok`:

| Conferência | O que garante |
| --- | --- |
| herda o bi_leitor | a conta tem a leitura do `bi` |
| não é superusuário | |
| não cria papéis nem bancos | |
| não contorna a RLS | |
| sessão só de leitura | |
| com limite de tempo | |
| vê o esquema bi | |
| lê as visões do bi | |
| não lê as taxas | o valor da hora de cada pessoa fica fora |
| não lê os planos crus | só as visões, nunca as tabelas |
| não lê os perfis | os e-mails e as contas ficam fora |
| não escreve no bi | |
| não cria no bi | |

## 3. Ligar o Superset ao banco

No Superset: **Settings, Database Connections, + Database,
PostgreSQL**. Use a conexão pelo *pooler* do Supabase em modo sessão
(*Session pooler*, porta 5432): ela funciona em IPv4 e guarda o
`search_path` e o modo só de leitura da sessão.

1. No painel do Supabase, botão **Connect**, copie a string do
   *Session pooler*.
2. Troque o usuário `postgres` por `superset_projects`. Mantenha o
   sufixo com a referência do projeto (`superset_projects.<ref>`), que o
   pooler usa para achar o banco.
3. Ponha a senha do passo 1 e `sslmode=require`:

   ```text
   postgresql://superset_projects.<ref>:<senha>@<host do pooler>:5432/postgres?sslmode=require
   ```

Na aba **Advanced**:

- **SQL Lab:**
  - marque *Expose database in SQL Lab*;
  - deixe desmarcados *Allow CREATE TABLE AS*, *Allow CREATE VIEW AS*,
    *Allow DML* e *Allow file uploads to database*. A conta já não
    escreve; desmarcar evita que o Superset ofereça a opção.
- **Performance:** um *Chart cache timeout* de 3600 (uma hora). As
  visões de carga e de curva S calculam na hora, e os painéis da gestão
  não precisam de dado ao segundo.
- **Security:** deixe *Impersonate logged in user* desmarcado. O banco
  não conhece os usuários do Superset; quem vê o quê se decide nos papéis
  e nas regras do Superset.

## 4. Os datasets

Crie um dataset por visão (**Datasets, + Dataset**, esquema `bi`). Os
nomes das visões e das colunas são o contrato com os painéis: mudar um
nome ou o sentido de uma coluna é uma migração nova, com aviso.
Acrescentar colunas não quebra nada.

### As visões

| Visão | Uma linha por | Para quê |
| --- | --- | --- |
| `bi.planos` | plano | a carteira: progresso, saúde, atrasos, desvio da linha de base, sprint atual e do fim |
| `bi.itens` | item da EAP (fase, tarefa, marco) | atrasos, caminho crítico, desvio por tarefa, entregas por sprint |
| `bi.dependencias` | dependência | dependências entre planos |
| `bi.alocacoes` | pessoa em uma tarefa | horas planejadas por pessoa e plano |
| `bi.engajamentos` | engajamento (FTE por período) | quem está comprometido com cada plano |
| `bi.horas` | lançamento de horas | horas por semana, mês, pessoa, categoria e estado |
| `bi.custos_mensais` | plano e mês | custo realizado: horas × taxa, das enviadas e das aprovadas |
| `bi.riscos` | risco, problema, premissa ou decisão | o RAID, a exposição (probabilidade × impacto) |
| `bi.status_relatorios` | relatório de status | a saúde, o SPI e o CPI ao longo do tempo |
| `bi.progresso_diario` | tarefa e dia em que o progresso mudou | o *burn-up* |
| `bi.carga_semanal` | pessoa, semana e plano | o uso da capacidade da equipe |
| `bi.carga_sprint` | pessoa, sprint e plano | a mesma carga, por sprint da equipe (para ler em FTE) |
| `bi.sprints` | sprint da equipe | a dimensão das sprints: número, rótulo, início, fim e a atual |
| `bi.evm_semanal` | plano e semana | a curva S: PV, EV e AC |
| `bi.pessoas` | pessoa | a capacidade semanal de cada uma |
| `bi.calendario` | dia | a dimensão de datas, com os feriados da equipe |

### Colunas e cuidados

**`bi.planos`**

- `codigo`, `nome`, `tipo` (`projeto` ou `trabalho`), `equipe`, `saude`.
- `progresso`: a média das tarefas pesada pela duração.
- Contagens: `tarefas`, `concluidas`, `atrasadas`, `criticas`, `marcos`.
- Datas: `inicio_previsto`, `fim_previsto` e `fim_linha_base`.
- `desvio_fim_dias`: positivo é atraso em relação à linha de base ativa,
  em dias corridos. O app mostra o mesmo desvio em sprints, contado em
  dias úteis do calendário do plano.
- Sprints: `sprint_semanas` e `sprint_inicio` são a cadência que vale no
  plano (a dele ou, sem ela, a da equipe); `sprint_atual` e
  `sprint_fim_previsto` são números de sprint nessa cadência.
- `lanca_horas`: se o plano lança horas. Nos que não lançam, não entra
  hora nova em `bi.horas`, e o AC da curva S para de crescer: use o SPI,
  não o CPI.

**`bi.itens`**

- `eap` (1.2.3); `ordem_eap`: ordene por ela para manter a ordem da EAP.
- `folha`: verdadeiro nas tarefas e marcos sem filhos. Filtre por ele
  para não contar as fases duas vezes.
- `atrasada`, `critica`, `folga_total`.
- `passou_data_limite`.
- `desvio_inicio_dias` e `desvio_fim_dias`, em relação à linha de base
  ativa.
- `sprint_comeco` (a do início), `sprint` (a do prazo) e
  `sprint_concluida` (a do dia em que o cartão foi concluído), na
  cadência do plano. As entregas por sprint, como na visão geral do
  app, são `count(*)` das folhas que não são marco, agrupado por
  `sprint_concluida`.

**`bi.carga_semanal`**

- Cada pessoa tem, por semana:
  - uma linha de **capacidade**, com `plano_id` nulo (`capacidade_h` e
    `ausente_h`);
  - uma linha por **plano** (`engajado_h` e `alocado_h`).
- O uso da capacidade é, por pessoa e semana:

  ```sql
  sum(alocado_h) / nullif(sum(capacidade_h) - sum(ausente_h), 0)
  ```
- A visão cobre de seis meses atrás a um ano à frente. `semana` é a
  segunda-feira.

**`bi.carga_sprint`**

- As mesmas linhas de `bi.carga_semanal` (capacidade com `plano_id` nulo,
  e uma por plano), agrupadas pela sprint da **equipe** (`sprint`, e
  `inicio_sprint`, o primeiro dia dela com carga). Planos com cadência
  própria também entram pela da equipe, para somar a carga de todos.
- Para ler em FTE, como o app, divida as horas pelas de 1 FTE numa
  sprint: `horas_fte × semanas da sprint` da Configuração (40 × 2 = 80
  com os valores iniciais). Por exemplo, o FTE alocado:

  ```sql
  sum(alocado_h) / 80.0
  ```
- Junte com `bi.sprints` por `sprint = numero` para ter o rótulo (S24) e
  as datas.

**`bi.sprints`**

- Uma linha por sprint da equipe, de um ano atrás a dois à frente:
  `numero`, `rotulo` (S24), `inicio`, `fim` e `atual` (verdadeiro na de
  hoje).
- A cadência é a da Configuração. Mudar a cadência renumera as sprints.

**`bi.evm_semanal`**

- `semana` é o **último dia** da semana (o domingo): a data de corte da
  medição.
- Duas séries:
  - em horas: `pv_h`, `ev_h`, `ac_h` e `bac_h`;
  - em dinheiro: `pv`, `ev`, `ac` e `bac`.
- EV e AC ficam vazios nas semanas futuras.
- Índices: SPI = `sum(ev_h) / sum(pv_h)`; CPI = `sum(ev_h) / sum(ac_h)`.
- `com_linha_base` diz se o PV vem da linha de base ou do plano atual.

**`bi.horas`**

- `semana` (a segunda-feira) e `mes` prontos para agrupar.
- `estado`: `enviado`, `aprovado` ou `recusado`. Para o realizado,
  filtre `estado <> 'recusado'`.

**`bi.calendario`**

- `dia_util` já desconta os fins de semana e os feriados da equipe.
- Junte por `data` às outras visões para contar dias úteis.

### Um painel para começar: a carteira

| Gráfico | Dataset | Como |
| --- | --- | --- |
| Tabela da carteira | `bi.planos` | código, nome, equipe, saúde, progresso, `fim_previsto`, `sprint_fim_previsto`, `desvio_fim_dias` |
| Tarefas atrasadas por plano | `bi.itens` | barras de `SUM(CASE WHEN atrasada THEN 1 ELSE 0 END)`, filtro `folha` |
| Curva S | `bi.evm_semanal` | linhas de `pv_h`, `ev_h` e `ac_h` por `semana`, filtro de plano |
| SPI e CPI | `bi.evm_semanal` | número grande com a última semana fechada |
| Uso da capacidade | `bi.carga_sprint` | mapa de calor pessoa × sprint, em FTE ou com a métrica de uso acima |
| Entregas por sprint | `bi.itens` | barras de `COUNT(*)` por `sprint_concluida`, filtro `folha` e `tipo <> 'marco'` |
| Riscos abertos | `bi.riscos` | mapa de calor probabilidade × impacto, filtro `status in ('aberto', 'monitorando')` |
| Custo do mês | `bi.custos_mensais` | barras empilhadas por plano |

## Desligar ou trocar a senha

```sql
-- trocar a senha (e atualizar a conexão no Superset)
alter role superset_projects password 'NOVA-SENHA-GERADA';

-- suspender o acesso
alter role superset_projects nologin;

-- remover de vez
drop role superset_projects;
```

## Testes

`db/testes/projects_1.0.0.sql` confere, a cada mudança no banco:

- que o `bi_leitor` lê o `bi` e não lê as tabelas;
- que cada visão responde como `bi_leitor`;
- os números principais: o resumo dos planos, a EAP, a linha de base, a
  carga (por semana e por sprint), as sprints, a curva S, o custo
  agregado e o calendário.

Para rodar, veja [db/LEIAME.md](../db/LEIAME.md).
