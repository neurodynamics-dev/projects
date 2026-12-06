# NRO Docs: o Cascadia como estrutura

> Proposta de decisão (no formato de um ADR), dezembro de 2026. Decide-se
> com a equipe; até lá, é rascunho.

## Contexto

O [Cascadia](https://github.com/Cascadia-PLM/Cascadia-App) é um PLM de código
aberto (AGPL-3.0), feito em TypeScript: servidor Hono, interface Vite e React
com TanStack Router, PostgreSQL 18 com Drizzle, RabbitMQ para tarefas em
segundo plano. A ideia que o distingue é a **Change Order como branch**
(*ECO-as-branch*): cada mudança corre num branch isolado, a linha principal
(`main`, com as revisões Released) é protegida, e as letras de revisão só são
dadas no release, quando o branch entra na linha principal.

O que ele já resolve, e que o Docs precisa:

| Precisamos de | O Cascadia tem | Onde ler |
|---|---|---|
| Change Order com aprovação | `ChangeOrder` (ECO, ECN, MCO, Deviation), branch por CO, lock de escopo na saída de Draft, votação de aprovadores por estado, conflito entre COs paralelas | `docs/features/change-management.md` |
| Revisão só no release | Esquemas de revisão (A→B, Z→AA, numérico, prefixado), letra dada no *merge* | `docs/features/versioning.md` |
| Ciclos de vida configuráveis | Estados como configuração, nunca como texto no código; ciclos por tipo de item; transições com guardas | `docs/features/workflow-engine.md` |
| Cofre de arquivos | Check-out e check-in, histórico de versões, armazenamento local ou compatível com S3 | `docs/features/file-vault.md` |
| Carimbo em PDF | `vault/pdf/watermark` (pdf-lib), tarefa `document.watermark.apply` e a extensão que carimba **SUPERSEDED** nos PDFs das revisões substituídas | `cascadia-api/src/extensions/core/superseded-watermarks.ts` |
| Impacto | Onde é usado, recursivo; riscos que exigem ciência antes do release | `ImpactAssessmentService` |
| Problemas | `Issue` (categoria qualidade, ligado à CO que o resolve) | `docs/features/item-types.md` |
| Baselines | Tags de projeto e "abrir como estava" | `docs/features/versioning.md` |
| Trilha e integração | Log de eventos ordenado, webhooks assinados, API REST com contrato OpenAPI v1, servidor MCP | `docs/api/`, `docs/features/webhooks.md` |
| Carga inicial com revisões antigas | `initialRevisionOverride`: release de uma vez de um acervo que já está na Rev. C | `docs/features/change-management.md` |
| Produto, no nível 4 | Peças, BOM, requisitos e testes com rastreabilidade, software e firmware, visualização 3D | `cascadia-feature-list.md` |

O que ele **não** tem e o Docs precisa:

- interface em português com os termos do PLM em inglês (as frases do
  Cascadia estão escritas direto nos componentes, sem camada de tradução);
- a identidade visual da NeuroDynamics e a linguagem do SOMA (registro
  impessoal, definições no ícone de informação);
- o código `NRO-XXX-YYY-Z` e as naturezas do [conceito](CONCEITO.md)
  (registro, não controlado, mídia, externo), com o ciclo de vida de cada uma;
- a emissão **por cópia** no modelo do gerador DocNRO (NRO-PUB-002), com a
  legenda de autenticação (QR Code, código verificador e código de controle)
  e o registro de quem, quando e para quê: o Cascadia carimba o arquivo
  guardado, gerando versão nova, não a cópia que sai;
- pastas de mídia (evento, sessão de fotos, gravação) no OneDrive e o
  cadastro de autorizações de uso de imagem, um termo por pessoa;
- CAPA, revisão periódica e prazo de guarda;
- o login e os grupos do SOMA.

## Opções

### A. Fork completo

Copiar o Cascadia para `neurodynamics-dev/docs`, traduzir e vestir a interface
dele, e acrescentar os tipos e regras da NRO.

- A favor: um código só; todas as telas do Cascadia (BOM, 3D, grafo de
  versões) já prontas para o nível 4.
- Contra: traduzir e redesenhar centenas de componentes React; cada
  atualização do Cascadia passa a conflitar com a nossa interface; a
  experiência continua a de uma ferramenta de engenharia.

### B. Cascadia como motor, casca NRO (recomendada)

O servidor, o banco, os ciclos de vida, o branch por CO e o cofre são os do
Cascadia, mexidos o mínimo. A interface do Docs é nossa, no design system da
marca, em português, e fala com o motor pela API v1. As regras da NRO entram
como **módulo**, do mesmo jeito que o `cascadia-design-engine` entra no
Cascadia: registrando-se nos pontos de extensão, sem que o núcleo o conheça.

- A favor: interface restrita ao uso da equipe, na linguagem do SOMA; a marca
  vem pronta (`neuro.css` e os componentes do pacote v3); o núcleo continua
  perto do original, e as melhorias do Cascadia chegam com `git merge`. A
  própria interface do Cascadia só conversa com o servidor pela API: tudo o
  que ela faz, a nossa também pode fazer.
- Contra: duas interfaces por um tempo (a do Cascadia, em inglês, fica para
  a Qualidade configurar o que a nossa ainda não cobre); escrever as telas.

### C. Só os conceitos, dentro do SOMA

Reescrever o modelo no Supabase do SOMA, como evolução do módulo Arquivos.

- A favor: nenhuma infraestrutura nova; mesma pilha e mesmo login.
- Contra: reconstruir do zero o que o Cascadia já resolveu e testou (branches,
  *merge*, conflito, aprovações, carimbo), e deixar o nível 4 inalcançável.
  Não é usar o Cascadia como estrutura.

## Proposta

**Opção B**, em etapas, cada uma utilizável sozinha:

| Etapa | O que | Para quê |
|---|---|---|
| 0 | Subir a demonstração do Cascadia (`docker compose -f docker-compose.demo.yml up -d`) e navegar a ECO-000014 | Demonstração de branch, aprovação e release à equipe antes da discussão de telas |
| 1 | Fork em `neurodynamics-dev/docs` (nome a decidir), com o módulo `cascadia-nro`: numeração `NRO-XXX-YYY-Z`, naturezas e ciclos de vida, workflows, "quem escreve não aprova", emissão no modelo do gerador DocNRO com registro de emissão | O motor com as regras da casa |
| 2 | Piloto na interface nativa do Cascadia, com poucas pessoas (Qualidade e a equipe do Nebula) | Validar o modelo antes de escrever telas |
| 3 | A casca NRO: as telas desenhadas em `docs.neurodynamics.dev` | Abertura para toda a equipe |
| 4 | Integrações com o SOMA (abaixo) e a migração do módulo Arquivos | Um lugar só |

### O que vai no módulo `cascadia-nro` e o que toca o núcleo

| Peça | Onde | Ponto de extensão |
|---|---|---|
| Emissão por cópia no modelo DocNRO (legenda de autenticação, marca diagonal, folha de controle) e registro de emissão | módulo | rota nova (`registerRoutes`) com o gerador de `nro-docs/web/src/exportacao`, que roda também no Node |
| Marcas OBSOLETE, PROPOSED, DRAFT, NOT APPROVED, VOID e WITHDRAWN | módulo | extensão `consumed` em `design.released`, como a de SUPERSEDED |
| Regras de aprovação (workflows, quem escreve não aprova) | módulo | `ApprovalRegistry` (`beforeVote`) |
| Aviso de revisão, ciência e treinamento no SOMA | módulo | extensão `consumed` + webhook para o SOMA |
| Sincronia de grupos e funções do SOMA | módulo | tarefa periódica (`registerMaintenanceJobType`) |
| Conversão de `.docx` e `.xlsx` para PDF de leitura | módulo | tarefa nova (LibreOffice sem tela num *worker*) ou PDF obrigatório no release |
| Lock manual do branch e undo check-out forçado, pela Qualidade | módulo | a confirmar: o núcleo tem o lock de escopo na saída de Draft e o check-out do cofre |
| Pastas de mídia no OneDrive, cadastro de autorizações de uso de imagem (um termo por pessoa) | módulo | rota nova + Microsoft Graph (criação da pasta, sessão de upload) |
| Naturezas como tipos de item (registro, não controlado, mídia, externo), CAPA | **núcleo** | tipos de item se declaram em 8 pontos do núcleo (`docs/development/adding-item-types.md`); manter como patch pequeno e isolado |
| Numeração `NRO-XXX-YYY-Z` | **núcleo** | `cascadia-api/src/items/numbering` |

### Correspondência de conceitos

| Cascadia | NRO Docs |
|---|---|
| Organization | NeuroDynamics |
| Program (fronteira de permissão) | Espaço: um por emissor (PUB, PES, PRO…) e um por projeto |
| Design (contêiner versionado, com `main` e branches) | O acervo do espaço |
| `main` protegido | A linha principal (revisões Released) |
| Change order ECO | Change Order (`CO`) |
| Change order ECN | Change Order de workflow Editorial. O aviso de revisão não é objeto próprio: o Docs o gera no release (workflows Standard e Critical) |
| Change order Deviation | Deviation (`DEV`) |
| Issue | Change Request (`CR`) e Nonconformance (`NCR`), por categoria |
| Released, Superseded, Obsolete | Os mesmos termos |
| Change actions `release`, `revise`, `obsolete` | Release, revisão, obsolescência |
| Approval votes por estado | Aprovações do workflow (Owner, Qualidade, CCB) |
| Baseline (tag) | Baseline |
| Document | Documento controlado |

### Integrações com o SOMA e o OneDrive

- **Login**: o Cascadia aceita Google OAuth; as contas da equipe entram com
  o e-mail NRO. Os grupos (e a pertença efetiva, com subgrupos) vêm do SOMA
  por sincronia.
- **Validação**: as cópias e os termos emitidos entram no mesmo registro de emissões
  que `auth.neurodynamics.dev` já confere (`doc_emitidos` e `doc_validar()`),
  ou o `auth` passa a perguntar ao Docs. Uma página de validação só.
- **Treinamentos**: a CO que pede treinamento cria a atribuição em
  SOMA › Treinamentos; a conclusão volta como registro.
- **Arquivos**: o módulo do SOMA vira uma vitrine (o rol de cada projeto,
  com link para o Docs) até sair de cena.
- **Banco de imagens**: o Studio pode ler as fotos aprovadas do Docs.
- **OneDrive**: as pastas de mídia ficam no OneDrive da NeuroDynamics
  (Microsoft Graph); o Docs guarda o índice, as tags, as pessoas de cada
  pasta e o cadastro de autorizações de uso de imagem.

### Migração do SOMA › Arquivos

| SOMA | Docs |
|---|---|
| `doc_emissores` | Espaços institucionais |
| `doc_series` (tipo, subtipo, classe, grupo revisor, leitura) | Séries, com natureza e classe |
| `doc_arquivos` (cabeça e PNs) | Documentos controlados e registros |
| `doc_revisoes` aprovadas | Histórico: entram de uma vez numa **CO de carga inicial**, cada uma com a letra que já tem (`initialRevisionOverride`) |
| `doc_relacoes` | Relações pai e filho |
| `doc_padrao_projeto` | Índice do DHF de cada projeto |
| `doc_eventos` | Trilha de auditoria importada |
| bucket `arquivos` (Supabase Storage) | Cofre do Cascadia (o Storage do Supabase fala o protocolo S3: conferir se serve de armazenamento direto) |

## Riscos e o que fazer com eles

| Risco | Mitigação |
|---|---|
| **Licença AGPL**: quem modifica e oferece o sistema pela rede precisa oferecer o código a quem usa | O fork fica acessível a toda a equipe (público, ou privado com acesso para quem usa o Docs). Nada de segredo no código |
| **PostgreSQL 18** exigido | Banco próprio no servidor do Docs; conferir se o plano do Supabase já oferece a versão antes de pensar em dividir banco com o SOMA |
| **Servidor para manter** (até hoje tudo da NRO é GitHub Pages e Supabase) | Começar com o guia *single-server* do Cascadia (Docker Compose num servidor só) e cópia de segurança diária do banco e do cofre |
| **Divergir do Cascadia** e perder as atualizações | Tudo o que dá vai no módulo; o patch de núcleo fica pequeno, isolado e documentado; `git merge` do upstream todo mês |
| **Ninguém usar** | Piloto curto, telas restritas ao uso da equipe e o SOMA apontando para o Docs em vez de concorrer com ele |

## Próximos passos

1. Conversar este conceito com a equipe e fechar as decisões de
   [CONCEITO.md, seção 15](CONCEITO.md#15-decisões).
2. Etapa 0: a demonstração do Cascadia rodando, com a equipe olhando junto.
3. Escolher onde o servidor vai morar.
4. Criar o repositório do fork e o esqueleto do módulo `cascadia-nro`.
