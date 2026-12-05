# Projects

A gestão de projetos da NeuroDynamics: cronograma com Gantt e caminho
crítico, marcos, linhas de base, distribuição de FTE, horas, riscos,
relatórios de status e quadros kanban. Fica em
**[projects.neurodynamics.dev](https://projects.neurodynamics.dev)**.

O Projects faz parte do ecossistema do SOMA, como o Studio: usa o mesmo
login, os mesmos grupos e papéis e o mesmo banco. Um plano é a camada de
planejamento de um projeto ou de um trabalho que já existe no SOMA, e
cada tarefa do plano é um cartão de Atividades. O portal continua
mostrando os cartões, os prazos e os avisos sem precisar saber do
cronograma.

## O que tem

**Carteira:** todos os planos que a pessoa vê, com saúde, progresso,
próximos marcos e atrasos.

**Plano:**

- **Cronograma:**
  - EAP com numeração automática;
  - Gantt com linha de base, caminho crítico e folgas;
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
  - quadros por status, por responsável, por fase, por prioridade ou com
    colunas livres.
- **Recursos:**
  - capacidade de cada pessoa;
  - engajamento no plano (FTE por período);
  - alocação nas tarefas;
  - superalocação e nivelamento.
- **Horas:** lançamento por tarefa, com aprovação de quem gere o plano.
- **Valor agregado:**
  - curva S;
  - SPI, CPI, EAC, TCPI e cronograma agregado (*earned schedule*).
- **Riscos (RAID):** riscos, problemas, premissas e decisões, com a
  matriz de probabilidade e impacto.
- **Status:** relatórios com a saúde, os indicadores do dia e o texto
  em Markdown.

**Equipe:**

- a carga de todos os planos, pessoa a pessoa, por semana ou por mês;
- a página de cada pessoa;
- Minhas tarefas e Minhas horas.

**Configuração:** a semana de 1 FTE, o dia de trabalho, a capacidade
padrão, a moeda, a taxa padrão e o endereço do app, que valem para todos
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
