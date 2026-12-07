# Projects

A gestão de projetos da NeuroDynamics: cronograma com Gantt e caminho
crítico, marcos, linhas de base, distribuição de FTE, horas, riscos,
relatórios de status e quadros kanban. Fica em
**[projects.neurodynamics.dev](https://projects.neurodynamics.dev)**.

Os planos são tocados por gente com pouca disponibilidade, e acompanhar
em horas não funciona: **a unidade de tempo é a sprint** (em geral de
duas semanas). As durações se leem e se digitam em sprints, o
acompanhamento é o que se entrega em cada uma e a carga das pessoas é
em FTE por sprint. Lançar horas é opcional, plano a plano.

O Projects faz parte do ecossistema do SOMA, como o Studio: usa o mesmo
login, os mesmos grupos e papéis e o mesmo banco. Um plano é a camada de
planejamento de um projeto ou de um trabalho que já existe no SOMA, e
cada tarefa do plano é um cartão de Atividades. O portal continua
mostrando os cartões, os prazos e os avisos sem precisar saber do
cronograma.

## O que tem

**Carteira:** todos os planos que a pessoa vê, com saúde, progresso,
próximos marcos, atrasos, a sprint de cada data e o desvio da linha de
base em sprints.

**Sprints:** a cadência é a da equipe (na Configuração: quantas semanas
e o dia em que a sprint 1 começou), e um plano pode ter a dele. Por
dentro, o cronograma continua em dias úteis: dependências, feriados e
folgas são contas de dias, e a sprint é como a duração se mostra e se
digita (numa sprint de duas semanas, 1,5 sprint são 15 dias úteis; `3d`
digita em dias).

**Plano:**

- **Visão geral:**
  - a sprint atual: o que já se entregou, o que falta entregar até o fim
    dela e o que está atrasado;
  - as entregas por sprint, com a média das sprints fechadas;
  - o término previsto em duas leituras: pelo cronograma e pelo ritmo
    das entregas (uma simulação sobre as sprints fechadas, com 50% e
    85% de confiança).
- **Cronograma:**
  - EAP com numeração automática;
  - durações em sprints e a coluna Sprint (S22–S25);
  - Gantt na escala de sprints, com linha de base, caminho crítico e
    folgas;
  - dependências término-início, início-início, término-término e
    início-término, com defasagem;
  - as oito restrições do MS Project e data limite;
  - agendamento automático ou manual;
  - calendário do plano com feriados e exceções.
- **Linhas de base:** até onze (0 a 10), como no MS Project, com o
  desvio de cada tarefa.
- **Quadro:** kanban feito do zero sobre o [dnd-kit](https://dndkit.com/):
  - arrastar com o mouse, o dedo ou o teclado;
  - limite de WIP;
  - quadro por sprint: a atual e as próximas; soltar um cartão numa
    sprint planeja a tarefa nela, e o quadro diz por quê quando as
    dependências não deixam;
  - quadros por status, por responsável, por fase, por prioridade ou com
    colunas livres, com o filtro por sprint.
- **Recursos:**
  - capacidade de cada pessoa;
  - engajamento no plano, em FTE por sprint;
  - alocação nas tarefas;
  - superalocação e nivelamento.
- **Horas (opcional, desligado por padrão):** lançamento por tarefa,
  com aprovação de quem gere o plano. O plano que deixa de lançar guarda
  as que já tem.
- **Valor agregado:**
  - curva S;
  - SPI e cronograma agregado (*earned schedule*), com o SV(t) em
    sprints;
  - com horas: CPI, EAC e TCPI; sem horas, em % do trabalho planejado.
- **Riscos (RAID):** riscos, problemas, premissas e decisões, com a
  matriz de probabilidade e impacto.
- **Status:** um relatório por sprint, com a saúde, o retrato da sprint
  (entregues, a entregar, desvio do término) e o texto em Markdown; o
  rascunho já traz o que tem trabalho até o fim da próxima sprint.

**Equipe:**

- a carga de todos os planos, pessoa a pessoa, em FTE por sprint (ou
  por semana e por mês);
- a página de cada pessoa;
- Minhas tarefas e, se algum plano lança horas, Minhas horas.

**Configuração:** a cadência das sprints, a semana de 1 FTE, o dia de
trabalho, a capacidade padrão, a moeda, a taxa padrão e o endereço do
app, que valem para todos
os planos. Admin, liderança e PMO mudam; a taxa padrão só aparece para
quem vê custos.

**Markdown como no GitHub** em todo campo de texto, com as convenções
do portal:

- `@Nome` menciona e avisa a pessoa;
- os códigos do SOMA viram link: tarefas (`EQU-7`), trabalhos (`TRB-5`),
  riscos (`RSK-2`), documentos (`NRO-PES-007`), eventos (`EXT-3`);
- `- [ ]` vira uma lista de verificação que se marca com um clique.

**Portabilidade:**

- MS Project XML (MSPDI) e CSV, nos dois sentidos;
- o plano inteiro em JSON, que volta pela importação com o RAID, os
  quadros, os engajamentos e a linha de base;
- marcos e tarefas em iCalendar;
- horas em CSV e status em Markdown.

Veja [docs/FORMATOS.md](docs/FORMATOS.md).

**Painéis de gestão:** o esquema `bi` do banco, só de leitura, para o
Apache Superset. Veja [superset/LEIAME.md](superset/LEIAME.md).

## Como é feito

| Parte | Onde | O quê |
| --- | --- | --- |
| Banco | `db/` | uma migração (`projects_1.0.0.sql`) sobre o banco do SOMA: tabelas `pj_*` com RLS, funções `pj_*` para escrever, o esquema `bi` |
| Motor | `src/motor/` | CPM com calendários, restrições, linhas de base, nivelamento e valor agregado, em TypeScript, sem depender da tela |
| Markdown | `src/md/` | markdown-it com menções, códigos e listas de verificação; a saída passa pelo DOMPurify |
| Portabilidade | `src/portabilidade/` | MS Project XML, CSV, JSON e iCalendar sobre um modelo comum |
| App | `src/telas/`, `src/ui/`, `src/lib/` | Vite, React 19, TypeScript estrito, TanStack Query, supabase-js |
| Visual | `ds/` | o design system da NeuroDynamics. Não edite aqui: vem do repositório brand (`scripts/distribuir.mjs`) |

As decisões de arquitetura estão em [docs/decisoes](docs/decisoes/).

## Rodar

Precisa do Node 22.

```bash
npm ci
```

```bash
npm run dev
```

O app abre em `http://localhost:5180` com o banco do SOMA. Para apontar
outro projeto do Supabase (um de teste), crie um `.env.local`, que fica
fora do git:

```bash
VITE_SUPABASE_URL=https://<projeto>.supabase.co
VITE_SUPABASE_CHAVE=<chave publicável do projeto>
VITE_PORTAL_URL=https://<portal de teste>
```

A chave publicável é pública por desenho: quem protege os dados é a RLS
do banco.

## Testar

| Comando | O quê |
| --- | --- |
| `npm run tipos` | TypeScript estrito no app e nos testes |
| `npm test` | testes de unidade (motor, Markdown, portabilidade) |
| `npm run build` | o build de produção, com a política de conteúdo |
| `npm run e2e` | testes ponta a ponta no Chromium, no computador e no celular |
| `bash db/testes/rodar.sh` | a migração e as regras do banco num PostgreSQL 16 |

Antes do primeiro `npm run e2e`, instale o navegador do Playwright:

```bash
npx playwright install chromium
```

O teste ponta a ponta roda sem rede e sem banco: `e2e/mock.ts` faz o
papel do Supabase com os dados de `e2e/dados/demo.json`. Esses dados
saem de um banco de verdade: o roteiro `e2e/dados/demo.sql` monta dois
planos pelas funções do próprio Projects, e `npm run e2e:dados` exporta
o resultado. Sempre o mesmo dia, sexta, 4/12/2026; só pessoas fictícias,
as dos testes do portal.

Para ver as telas, use a variável `E2E_TELAS` com uma pasta: cada tela
vira uma captura, nos dois temas e no celular.

```bash
E2E_TELAS=/tmp/telas npx playwright test telas celular
```

O teste do banco e a geração dos dados precisam de um PostgreSQL 16 e
do repositório do portal (membro). Veja [db/LEIAME.md](db/LEIAME.md).

O GitHub Actions roda tudo isso a cada pull request
(`.github/workflows/testes.yml`).

## Publicar

O site é estático (GitHub Pages). A cada push na `main`, o workflow
`.github/workflows/publicar.yml` confere os tipos e os testes de
unidade, faz o build e publica.

Uma vez só, alguém com acesso de administração ao repositório precisa:

1. Em **Settings, Pages**, escolher a fonte **GitHub Actions**.
2. Em **Custom domain**, pôr `projects.neurodynamics.dev` e marcar
   **Enforce HTTPS**.
3. No DNS de `neurodynamics.dev`, criar o CNAME `projects` apontando
   para `neurodynamics-dev.github.io`.

As rotas são por âncora (`#/p/EQUIO`), então o Pages não precisa de
regra de reescrita.

Antes da primeira publicação, aplique a migração do banco no Supabase:
veja [db/LEIAME.md](db/LEIAME.md).

## Outras pastas

| Pasta | O que é |
| --- | --- |
| [nro-docs](nro-docs/README.md) | O NRO Docs, projeto à parte do Projects: conceito, desenhos e telas em funcionamento (documentos, registros, mídia, mudanças controladas e qualidade, sobre o Cascadia PLM). Tem o próprio `package.json`, em `nro-docs/web` |
