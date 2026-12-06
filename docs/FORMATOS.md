# Formatos de importação e exportação

O Projects lê e grava formatos abertos, para que um plano nunca fique
preso nele: dá para levar o cronograma ao MS Project e trazer de volta,
abrir numa planilha, guardar o plano inteiro num arquivo versionável e
pôr os marcos na agenda. Para painéis e relatórios com os dados vivos, o
caminho é o esquema `bi` do banco (veja [superset/LEIAME.md](../superset/LEIAME.md)).

| Formato | Exporta | Importa | Para quê |
| --- | :-: | :-: | --- |
| [MS Project XML (MSPDI)](#ms-project-xml-mspdi) | sim | sim | MS Project, ProjectLibre, GanttProject e o que usa a biblioteca MPXJ |
| [Planilha CSV](#planilha-csv) | sim | sim | Excel, Google Planilhas, LibreOffice, o "Salvar como CSV" do MS Project |
| [JSON do Projects](#json-do-projects-nroprojects-versão-1) | sim | sim, menos o histórico | guardar, versionar no git, copiar um plano, integrar com outros sistemas |
| [iCalendar](#icalendar) | sim | não | marcos e tarefas no Google Agenda, no Outlook e no celular |
| [Horas em CSV](#horas-em-csv) | sim | não | folha, prestação de contas |
| [Status em Markdown](#relatório-de-status-em-markdown) | sim | não | e-mail, wiki, git |
| `.mpp` do MS Project | não | não | formato fechado: salve como XML no MS Project ou no ProjectLibre |

Onde ficam no app:

- **Exportar:** o botão Exportar, na barra do cronograma e em Ajustes do plano.
- **Horas em CSV:** o botão CSV na seção Horas do plano.
- **Status em Markdown:** o botão Baixar em Markdown de cada relatório da seção Status.
- **Importar:** em Ajustes do plano, para quem edita o plano.

O código fica em `src/portabilidade/` (leitura e escrita de cada formato,
sem depender da tela nem do banco) e em `src/lib/exportar.ts` (o plano
calculado nesse modelo). Os testes estão em `src/portabilidade/portabilidade.test.ts`
e em `e2e/portabilidade.spec.ts`.

## O modelo comum

Todo arquivo passa por um formato neutro, o `CronogramaPortavel`
(`src/portabilidade/modelo.ts`). Ler um arquivo dá um cronograma; exportar
parte de um. Assim, cada formato só precisa saber se traduzir de e para
esse modelo.

**Tarefas**

| Campo | Tipo | O que é |
| --- | --- | --- |
| `chave` | texto | identifica a tarefa dentro do arquivo: o UID no MS Project, a linha no CSV, o id do cartão no JSON |
| `pai` | texto | a chave da tarefa acima na EAP |
| `titulo` | texto | até 300 caracteres |
| `tipo` | `tarefa`, `fase` ou `marco` | tarefa com filhos é sempre fase; marco tem duração zero |
| `descricao` | Markdown | a descrição do cartão |
| `status` | `backlog`, `a_fazer`, `fazendo`, `revisao`, `concluida` | a coluna do quadro |
| `prioridade` | `baixa`, `media`, `alta`, `urgente` | |
| `inicio`, `prazo` | data `AAAA-MM-DD` | o prazo é o último dia da tarefa (inclusive) |
| `duracao` | número | em dias úteis do calendário do plano (a tela mostra em sprints: numa sprint de duas semanas, 15 dias úteis são 1,5 sprint) |
| `modo` | `automatico` ou `manual` | manual: o cálculo não move as datas |
| `restricao` | `asap`, `alap`, `mso`, `mfo`, `snet`, `snlt`, `fnet`, `fnlt` | as oito restrições do MS Project, abaixo |
| `restricao_data` | data | a data da restrição (não vale para `asap` e `alap`) |
| `data_limite` | data | o *deadline*: avisa se passar, mas não prende a tarefa |
| `progresso` | 0 a 100 | % concluída |
| `estimativa_h` | número | o trabalho estimado, em horas |
| `inicio_real`, `fim_real` | data | o realizado |
| `etiquetas` | lista de texto | até 12 |
| `eap` | texto | a numeração do arquivo (1.2.3), só para mostrar |
| `codigo` | texto | o código do cartão no SOMA (EQU-7), na exportação |
| `responsavel` | número | o registro da pessoa no SOMA, na exportação |

As restrições: `asap` o mais cedo possível; `alap` o mais tarde
possível; `mso` deve iniciar em; `mfo` deve terminar em; `snet` não
iniciar antes de; `snlt` não iniciar depois de; `fnet` não terminar
antes de; `fnlt` não terminar depois de.

**Dependências:** `de` e `para` (chaves de tarefas), `tipo` (`fs`
término-início, `ss` início-início, `ff` término-término, `sf`
início-término) e `defasagem` em dias úteis (negativa é antecipação).

**Recursos:** `chave`, `nome`, `email` (o que o MS Project XML traz; a
prévia não associa por ele, porque o app não carrega os e-mails das
pessoas do SOMA) e `registro` (a pessoa no SOMA, quando já se sabe quem
é).

**Alocações:** `item` (a tarefa), `recurso`, `unidades` em FTE (1 = 100 %
do tempo, 0,5 = meio período) e `trabalho_h` (as horas, quando o arquivo
traz).

**Calendário:** `diasUteis` (1 = segunda a 7 = domingo), `horasDia` e as
`excecoes` (`data`, `util`, `nome`): feriados e dias úteis extras.

**Avisos:** o que se perdeu ou se aproximou na leitura (uma defasagem em
porcentagem, uma tarefa de outro projeto). A prévia da importação mostra
os avisos antes de gravar.

## Como a importação funciona

1. Em Ajustes do plano, **Escolher o arquivo** (até 15 MB). O formato
   sai da extensão e, se ela não disser, do começo do arquivo (`<?xml` ou
   `<Project` é MS Project; `{` é JSON; o resto é CSV). O texto é lido
   como UTF-8 e, se não for, como Windows-1252 (o CSV do Excel no Brasil).
2. **A prévia** mostra o formato, quantas tarefas, fases, marcos,
   dependências e alocações vieram, os avisos da leitura e a tabela de
   pessoas. Cada recurso do arquivo é associado a uma pessoa do SOMA:
   - pelo registro, quando o arquivo traz (o JSON do Projects);
   - pelo nome inteiro, sem acento nem maiúsculas;
   - pelo primeiro e último nome.

   A associação só acontece quando há uma pessoa só que combina. Dá para
   trocar qualquer uma, ou escolher **Não associar**. Quem ficar sem
   pessoa fica de fora das alocações e não vira responsável.

   Num JSON do Projects, a prévia mostra também **O resto do plano**: o
   RAID, os quadros, os engajamentos e a linha de base, cada um com uma
   caixa para escolher se entra (veja [o JSON do Projects](#json-do-projects-nroprojects-versão-1)).
3. **Importar** grava tudo numa transação só (`pj_importar`): ou entra o
   arquivo inteiro, ou nada.

O que acontece no banco:

- Cada tarefa vira um cartão no quadro da equipe dona do plano, com o
  código dela (EQU-18, EQU-19…). As tarefas entram no fim da lista; nada
  do que o plano já tem muda.
- O status segue o progresso:
  - 100 % é concluída;
  - acima de zero é fazendo, ou em revisão se o arquivo disser;
  - zero fica com o status do arquivo, ou a fazer.
- O responsável é o do arquivo (passando pela associação da prévia) ou a
  primeira pessoa alocada. Quem é alocado entra nas pessoas do cartão e
  passa a seguir o cartão.
- Cada pessoa recebe um aviso só ("3 atividades do cronograma são
  suas"), não um por tarefa. Com o resto do plano de um JSON, o aviso
  junta tudo o que ficou com ela ("Com você: 3 atividades, um registro
  do RAID e um engajamento confirmado.").
- O banco confere tudo antes de gravar:
  - chaves únicas e o pai antes do filho;
  - datas válidas, com o prazo depois do início;
  - progresso de 0 a 100;
  - nenhuma dependência em ciclo;
  - nenhuma dependência entre uma tarefa e uma fase acima dela.

  Se algo falhar, a mensagem diz a tarefa (a chave do arquivo) e o campo.
- Até 3.000 tarefas por importação. Do resto do plano de um JSON: até
  1.000 registros do RAID, 50 quadros, 1.000 engajamentos e 6.000 itens
  de linha de base.
- Depois de importar, o plano é recalculado e as datas calculadas são
  gravadas.

## MS Project XML (MSPDI)

O formato XML aberto do MS Project (o esquema
`http://schemas.microsoft.com/project`). No MS Project, use **Arquivo,
Salvar como, XML (\*.xml)**; no ProjectLibre, **Salvar como, MSPDI**.

### Exportação

O arquivo `CODIGO-cronograma.xml` sai no formato do Project 2010
(`SaveVersion` 14), que as versões mais novas abrem sem conversão:

- **Projeto:**
  - título;
  - autor (quem exportou);
  - início;
  - data de status;
  - minutos por dia (`MinutesPerDay` = horas por dia do plano × 60).
- **Calendário "Padrão":** os dias úteis do plano, das 08:00 às 12:00 e
  das 13:00 até completar as horas do dia, mais os feriados e as exceções
  do plano.
- **Tarefas:**
  - UID e ID de 1 em diante, na ordem da EAP;
  - `WBS` e `OutlineNumber` (1.2.3) e `OutlineLevel`;
  - início às 08:00 e término no fim do dia;
  - duração em horas úteis (3 dias de 8 h = `PT24H0M0S`);
  - trabalho;
  - modo manual;
  - marco e resumo (só fase com filhos);
  - % concluída;
  - início e término reais;
  - restrição e data da restrição;
  - data limite.
- **Prioridade:** urgente 1000, alta 700, média 500, baixa 200.
- **Notas:** o código do cartão na primeira linha e, abaixo, a descrição.
- **Dependências:** `PredecessorLink`:
  - tipo: 0 término-término, 1 término-início, 2 início-término, 3
    início-início;
  - defasagem em décimos de minuto, formatada em dias (`LagFormat` 7).
- **Recursos de trabalho:** cada pessoa alocada ou responsável, só com o
  nome. O e-mail não sai do SOMA.
- **Atribuições:**
  - unidades em FTE;
  - trabalho: as horas da alocação ou, sem elas, unidades × horas por dia
    × duração.

As datas são as do cálculo do Projects (o caminho crítico, o
nivelamento e as restrições já aplicados). O MS Project recalcula ao
abrir; com o mesmo calendário, chega às mesmas datas.

### Importação

| No MSPDI | No Projects |
| --- | --- |
| `Title` (ou `Name`) | o nome do projeto na prévia |
| `CalendarUID` (ou o calendário base) | dias úteis, horas por dia (`MinutesPerDay`) e exceções |
| `Task`, na ordem do `ID` | tarefas; a hierarquia sai do `OutlineLevel` |
| `Summary` | fase |
| `Milestone`, ou duração zero | marco |
| `Duration` | dias úteis (horas ÷ horas por dia), arredondado, no mínimo 1 |
| `Start`, `Finish` | início e prazo (um término à meia-noite é do dia anterior) |
| `ConstraintType` 0 a 7, `ConstraintDate` | `asap`, `alap`, `mso`, `mfo`, `snet`, `snlt`, `fnet`, `fnlt` |
| `Deadline` | data limite |
| `PercentComplete` | progresso |
| `Work` | estimativa em horas |
| `ActualStart`, `ActualFinish` | início e término reais |
| `Priority` (0 a 1000) | 900 ou mais urgente, 650 alta, 350 média, abaixo baixa |
| `Notes` | descrição |
| `Manual` | modo manual |
| `WBS` (ou `OutlineNumber`) | a EAP, para mostrar |
| `PredecessorLink` | dependências, com tipo e defasagem |
| `Resource` de trabalho (`Type` 1) | recursos, com `EmailAddress` para achar a pessoa |
| `Assignment` | alocações: `Units` em FTE, `Work` em horas |

Fica de fora, com aviso na prévia:

- tarefas inativas;
- tarefas e dependências de outros projetos (`ExternalTask`,
  `CrossProject`).

Fica de fora sem aviso: a tarefa-resumo do projeto (UID 0, que só dá o
nome), as linhas vazias (`IsNull`), os recursos de material e de custo e
as atribuições sem recurso.

Entra por aproximação, também com aviso:

- defasagem em porcentagem (`LagFormat` 19 e 20): a porcentagem da
  duração da predecessora;
- defasagem em tempo decorrido (dias corridos): × 5/7;
- exceção de calendário que se repete: só a primeira ocorrência;
- marco com duração: vira marco de duração zero.

## Planilha CSV

### Exportação

O arquivo `CODIGO-cronograma.csv` sai pronto para o Excel brasileiro
abrir com dois cliques:

- ponto e vírgula entre as colunas, vírgula decimal;
- datas `dd/mm/aaaa`;
- UTF-8 com BOM e quebras de linha CRLF.

Colunas, uma tarefa por linha, na ordem da EAP:

| Coluna | Exemplo |
| --- | --- |
| Id | 7 (a linha; as predecessoras apontam para ele) |
| EAP | 2.1 |
| Código | EQU-7 |
| Nome | Eletrônica e sensores |
| Tipo | Tarefa, Fase ou Marco |
| Nível | 2 |
| Status | A fazer, Fazendo, Revisão, Concluída, Backlog |
| Prioridade | Alta |
| Responsável | Hugo Reis |
| Recursos | Hugo Reis[50%]; Mateus Cruz[25%] |
| Início, Término | 26/10/2026 |
| Duração | 30 dias |
| % concluída | 70 |
| Predecessoras | 3;5II+2 dias |
| Folga total | 4 (dias úteis, do cálculo) |
| Crítica | Sim ou Não |
| Data limite | |
| Restrição | Não iniciar antes de |
| Data da restrição | |
| Estimativa (h) | 120 |
| Início real, Término real | |
| Modo | Automático ou Manual |
| Etiquetas | hardware, eletrônica |
| Descrição | o Markdown da descrição |

As predecessoras usam a notação do MS Project em português:

- `3` é término-início com a tarefa 3;
- `5II+2 dias` é início-início com 2 dias de defasagem;
- os tipos são TI, II, TT e IT.

### Importação

A primeira linha é o cabeçalho, em português ou em inglês, com ou sem
acento. O separador é descoberto pela primeira linha (`;`, tabulação ou
`,`). Só a coluna do nome é obrigatória.

| Campo | Cabeçalhos aceitos |
| --- | --- |
| nome | Nome, Nome da tarefa, Título, Tarefa, Atividade, Name, Task Name |
| linha | Id, Nº, Número, Linha, Row |
| hierarquia | Nível, Nível da estrutura de tópicos, Outline Level, Level; ou EAP, EDT, WBS, Número da estrutura de tópicos, Outline Number |
| início | Início, Data de início, Começo, Start, Start Date |
| término | Término, Fim, Data de término, Prazo, Data final, Finish, End, Due Date |
| duração | Duração, Dias, Duration |
| predecessoras | Predecessoras, Predecessores, Depende de, Dependências, Predecessors |
| progresso | % concluída, Concluída, Progresso, % Complete, Progress |
| recursos | Nomes dos recursos, Recursos, Responsável, Responsáveis, Resource Names, Assignee, Assigned To |
| marco | Marco, Milestone (sim ou não) |
| fase | Resumo, Summary (sim ou não) |
| tipo | Tipo, Type (Tarefa, Fase, Marco) |
| descrição | Notas, Anotações, Descrição, Notes, Description |
| prioridade | Prioridade, Priority (texto ou 0 a 1000) |
| data limite | Data limite, Prazo final, Deadline |
| restrição | Tipo de restrição, Restrição, Constraint Type; e Data da restrição, Constraint Date |
| trabalho | Trabalho, Estimativa, Horas estimadas, Work |
| etiquetas | Etiquetas, Tags, Labels |
| modo | Modo, Modo da tarefa, Agendamento, Task Mode |
| realizado | Início real, Término real, Actual Start, Actual Finish |

Como cada valor é lido:

- **Datas:** `2026-03-02`, `02/03/2026`, `Seg 02/03/26 08:00`, `2 de
  março de 2026` e `March 2, 2026`. Se a planilha usa dia/mês ou
  mês/dia, decide a coluna inteira: um número acima de 12 resolve. Sem
  pista, vale dia/mês, ou mês/dia quando o cabeçalho é em inglês.
- **Duração:** `3`, `3 dias`, `3d`, `3 days`, `24h`, `2 sem`, `1 mês` (20
  dias úteis), `4,5`.
- **Predecessoras:** a notação do MS Project em português ou em inglês:
  `3;5TI+2 dias;7II-1d`, `3FS+2 days,5SS`. Uma predecessora que não
  existe na planilha vira aviso.
- **Recursos:** separados por `;` ou `,`, com as unidades entre
  colchetes: `Ana Figueiredo; Hugo Reis[50%]`.
- **Progresso:** de 0 a 100, com ou sem `%`, ou uma fração (`0,5` ou
  `0.5`).
- **Restrição:** o texto do MS Project em português ou em inglês ("Não
  iniciar antes de", "Start No Earlier Than") ou o código (`snet`).
- **Trabalho:** um número solto é em horas; com unidade (`3 dias`), é
  convertido pelas horas do dia do plano.

A hierarquia sai do nível ou da EAP (1.2.3 fica dentro de 1.2). Linha
com filhos vira fase; linha sem fase e com duração zero vira marco.

Uma planilha mínima:

```csv
Nome;Início;Duração;Predecessoras;Recursos
Levantamento;01/02/2027;5 dias;;Ana Figueiredo
Protótipo;;10 dias;1;Hugo Reis[50%]
Protótipo pronto;;0;2;
```

## JSON do Projects (`nro.projects`, versão 1)

O plano inteiro num arquivo, sem perda: para guardar, versionar no git,
comparar versões ou levar para outro sistema. O arquivo
`CODIGO-plano.json` é um JSON indentado com dois espaços:

```json
{
  "formato": "nro.projects",
  "versao": 1,
  "exportado_em": "2026-12-04T15:00:00.000Z",
  "origem": "https://projects.neurodynamics.dev/#/p/EQUIO",
  "plano": { "codigo": "EQUIO", "nome": "Équio", "inicio": "2026-10-05", "dias_uteis": [1, 2, 3, 4, 5],
             "sprint_semanas": null, "sprint_inicio": null, "lanca_horas": true, "...": "..." },
  "cronograma": {
    "nome": "EQUIO Équio",
    "inicio": "2026-10-05",
    "fimAlvo": "2027-03-31",
    "dataStatus": "2026-12-04",
    "calendario": { "diasUteis": [1, 2, 3, 4, 5], "horasDia": 8, "excecoes": [{ "data": "2026-12-25", "util": false, "nome": "Natal" }] },
    "tarefas": [
      { "chave": "…uuid do cartão…", "pai": "…", "titulo": "Eletrônica e sensores", "tipo": "tarefa",
        "status": "fazendo", "prioridade": "alta", "inicio": "2026-10-26", "prazo": "2026-12-08", "duracao": 30,
        "progresso": 70, "estimativa_h": 72, "etiquetas": ["hardware", "eletrônica"], "codigo": "EQU-7", "responsavel": 42, "...": "..." }
    ],
    "relacoes": [{ "de": "…", "para": "…", "tipo": "ss", "defasagem": 5 }],
    "recursos": [{ "chave": "r42", "nome": "Hugo Reis", "registro": 42 }],
    "alocacoes": [{ "item": "…", "recurso": "r42", "unidades": 0.5, "trabalho_h": null }],
    "avisos": []
  },
  "extras": {
    "linhas_base": [{ "numero": 0, "nome": "Plano aprovado", "...": "..." }],
    "linha_base_ativa": [{ "atividade_id": "…", "codigo": "EQU-7", "inicio": "2026-10-26", "fim": "2026-12-04", "...": "..." }],
    "engajamentos": [{ "registro": 42, "inicio": "2026-10-05", "fim": "2027-03-31", "fte": 0.5, "estado": "confirmado", "...": "..." }],
    "quadros": [{ "nome": "Sprints", "tipo": "sprint", "config": { "sprints": 3, "wip": { "sprint": 4 } }, "colunas": [], "cartoes": [] },
                { "nome": "Fluxo de entrega", "tipo": "manual", "config": {},
                  "colunas": [{ "nome": "A fazer", "ordem": 1, "cor": null, "wip": null, "conclui": false }],
                  "cartoes": [{ "atividade_id": "…", "coluna": 0, "ordem": 1 }] }],
    "riscos": [{ "codigo": "RSK-2", "tipo": "risco", "titulo": "…", "probabilidade": 3, "impacto": 4, "atividades": ["…"], "...": "..." }],
    "status": [], "horas": []
  }
}
```

Os blocos:

- **`plano`:** o registro do plano como o banco devolve:
  - código e nome;
  - projeto ou trabalho do SOMA a que pertence;
  - início, fim alvo e data de status;
  - calendário (dias úteis, horas por dia, feriados);
  - a cadência das sprints (`sprint_semanas` e `sprint_inicio`, vazios
    quando o plano segue a da equipe) e se o plano lança horas
    (`lanca_horas`);
  - saúde e orçamento.
- **`cronograma`:** o modelo comum descrito acima, com as datas do
  cálculo e:
  - os ids dos cartões como chaves;
  - os responsáveis como registro do SOMA;
  - as pessoas como recursos `r<registro>`, só com nome e registro, sem
    e-mail: as alocadas, as responsáveis e as que os `extras` citam.
- **`extras`:** o resto do plano, como o banco devolve:
  - as linhas de base e os itens da linha de base ativa;
  - os engajamentos (FTE por pessoa e período);
  - os quadros e as colunas (no quadro por sprint, `config.sprints` é
    quantas sprints ele mostra depois da atual, e `config.wip.sprint` o
    limite de cada uma); nos quadros manuais, onde está cada cartão
    (`cartoes`: o `atividade_id`, a `coluna`, que é a posição dela em
    `colunas`, a partir de 0, e a `ordem`);
  - os riscos, problemas, premissas e decisões (RAID), com as tarefas a
    que se ligam;
  - os relatórios de status;
  - as horas lançadas.

Regras de compatibilidade:

- O leitor recusa `formato` diferente de `nro.projects` e `versao` maior
  que a que conhece. Campos novos numa mesma versão são ignorados por
  leitores antigos; mudar o sentido de um campo exige versão nova.
- Cada campo é conferido na leitura: data fora do formato vira vazia,
  tipo ou restrição desconhecidos viram o padrão, chave repetida ou
  vazia deixa a tarefa de fora (com aviso), dependência ou alocação que
  aponta para o que não existe é ignorada.
- Os `extras` também são conferidos. O que não dá para importar (um
  registro do RAID sem título, um quadro de tipo desconhecido, um
  engajamento com datas ou FTE inválidos) fica de fora, com aviso. Uma
  pessoa que os `extras` citam e que não está nos recursos entra neles
  como "Registro N", para a prévia associar.
- Também se aceita um cronograma solto: um objeto com `tarefas` (e, se
  quiser, `relacoes`, `recursos`, `alocacoes`, `calendario`) no
  primeiro nível. É o jeito mais simples de outro sistema gerar um plano
  para o Projects.

### Importação

Entra o `cronograma`, como nos outros formatos, e o resto do plano que
se escolher na prévia, na seção **O resto do plano**:

| Extra | O que entra | Quem importa |
| --- | --- | --- |
| `riscos` | cada registro do RAID, com código novo (RSK-…, PRB-…, PRM-…, DEC-…), ligado às tarefas importadas | quem edita o plano |
| `quadros` | os quadros, com a configuração; nos manuais, as colunas e os cartões | quem edita o plano |
| `engajamentos` | o FTE de cada pessoa por período, proposto ou confirmado | quem gere o plano |
| `linha_base_ativa` | a linha de base que o plano de origem usava, com o nome dela | quem gere o plano |
| `status`, `horas` | nada: ficam no arquivo, como histórico do plano de origem | |

O bloco `plano` não entra: o plano de destino fica com o calendário, a
cadência das sprints e a escolha de lançar horas dele. Para copiar,
ajuste em **Ajustes** antes de importar: as durações estão em dias úteis
e caem nas mesmas datas com o mesmo calendário, e as sprints seguem a
cadência do plano de destino.

As regras:

- **Pessoas:** passam pela associação da prévia, como os recursos.
  - O registro do RAID de quem ficou sem pessoa entra sem responsável.
  - O engajamento dela fica de fora.
  - No quadro por responsável, o limite de cada coluna segue a pessoa
    associada.
- **Quadros:**
  - Um quadro com o mesmo nome e tipo de um que o plano já tem fica de
    fora.
  - A exceção é o quadro que o plano nunca configurou, como o Quadro que
    nasce com ele: esse recebe a configuração do arquivo.
  - No quadro por fase, os limites seguem as fases novas.
- **Linha de base:**
  - Entra no número que tinha, se estiver livre; senão, no primeiro
    livre de 0 a 10.
  - Se o plano não tinha uma linha de base ativa, a importada passa a
    ser a ativa.
  - Os itens dela seguem as tarefas novas. Os de tarefas que já tinham
    saído do plano de origem continuam nela, para a comparação, como numa
    linha de base salva no próprio plano.
- **Textos:** a descrição de um risco que cita um código do plano de
  origem (EQU-7) continua citando esse código.
- **Conferência:** o resto do plano entra na mesma transação das
  tarefas. Se um extra não passar na conferência do banco, nada entra, e
  a mensagem diz qual. Por exemplo: um impacto fora de 1 a 5, um FTE
  acima de 2, uma cor de coluna inválida ou as onze linhas de base já
  ocupadas.

## iCalendar

Dois arquivos `.ics` (RFC 5545):

- **`CODIGO-marcos.ics`:** os marcos.
- **`CODIGO-tarefas.ics`:** cada tarefa (sem as fases).

São eventos de dia inteiro: o `DTEND` é o dia seguinte ao prazo, como a
norma pede.

- **`UID`:** `<id do cartão>@projects.neurodynamics.dev`, fixo. Importar
  de novo na agenda atualiza os eventos em vez de duplicar.
- **Título:** "Marco: Protótipo funcional (EQU-10)" ou o título da
  tarefa com o código.
- **Descrição:** o plano e, quando é o caso, "No caminho crítico".
- **`URL`:** a tarefa no Projects.
- **`CATEGORIES`:** o código do plano.
- **`TRANSP:TRANSPARENT`:** o evento não marca a pessoa como ocupada.
- **Formato:** texto escapado e linhas dobradas em 75 bytes, com fuso
  `America/Sao_Paulo` e o nome da agenda em `X-WR-CALNAME`.

## Horas em CSV

`CODIGO-horas.csv`, no mesmo padrão da planilha do cronograma, com as
colunas:

- Data;
- Registro e Pessoa;
- Tarefa (o código);
- Categoria;
- Horas;
- Descrição;
- Estado (enviado, aprovado, recusado) e Motivo da recusa.

Uma linha por lançamento, em ordem de data e de registro.

## Relatório de status em Markdown

`CODIGO-status-AAAA-MM-DD.md`, para colar num e-mail, num wiki ou
guardar no git. Traz:

- a saúde e o autor;
- o resumo, as realizações e os próximos passos (o Markdown como foi
  escrito);
- a tabela de indicadores do dia do relatório (progresso, tarefas
  concluídas, atrasadas, marcos atrasados, SPI e CPI);
- o link para a seção de status do plano.
