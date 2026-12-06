# NRO Docs: o conceito

> Rascunho 2, dezembro de 2026. Base para discussão com a equipe: nada aqui
> está decidido até virar documento controlado.

## Resumo

O **Docs** (`docs.neurodynamics.dev`) é o repositório único da informação
digital da NeuroDynamics: documentos controlados, documentos de trabalho,
registros, fotos, vídeos e normas externas. Para cada item guardado, o Docs
informa:

1. **Identificação**: código, natureza e Owner.
2. **Situação de uso**: o estado do ciclo de vida (Draft, In Review,
   Released, Superseded ou Obsolete).
3. **Origem e alterações**: o histórico completo, com autor, Reviewer,
   aprovações e justificativa.
4. **Autenticidade da cópia**: toda cópia emitida sai no modelo do gerador
   DocNRO (NRO-PUB-002), com a legenda de autenticação (QR Code, código
   verificador e código de controle) conferida em `auth.neurodynamics.dev`.

Regras de base:

- **Todo item tem código e estado.**
- **Revisão Released não se edita.** A alteração parte de um Change Request
  e corre numa Change Order, num branch à parte; a revisão nova passa a
  Released somente no release.
- **Registro aprovado não se edita.** É a evidência de uma atividade
  executada; a correção é outro registro, ligado ao primeiro.

## 1. Situação atual

| Hoje | O que funciona | O que falta |
|---|---|---|
| **Drive CTA** | Uso conhecido por toda a equipe | Sem código, sem estado, sem aprovação; cópias e versões soltas |
| **Planilha NRO-PUB-001** | O primeiro rol de documentos e registros, com o padrão `NRO-XXX-YYY-Z` | Atualização manual, sujeita a esquecimento |
| **SOMA › Arquivos** (desde a 20.0) | Rol vivo, revisões A, B, C, grupo revisor, classes de acesso, relações pai e filho, registro escrito no portal, "nenhuma versão vale antes de alguém revisar" | Mudança restrita a "enviar revisão" de um arquivo; sem Change Request, Change Order nem aviso de revisão; fotos e documentos de trabalho fora; cópia baixada sem indicação de validade |
| **SOMA › documentos emitidos** | Código verificador, QR Code e validação pública em `auth.neurodynamics.dev` | Somente para declarações; documentos do rol fora |

O Docs parte do que o SOMA › Arquivos já faz e o leva para a estrutura de PLM
do [Cascadia](ARQUITETURA.md), com escopo ampliado para toda a informação
digital.

## 2. Cinco naturezas

Toda informação guardada tem uma natureza. A natureza define o rigor:
documento oficial segue processo; material de trabalho entra e sai sem
aprovação.

| Natureza | Definição | Exemplos | Identidade | Alteração | Estados |
|---|---|---|---|---|---|
| **Documento controlado** | Define como uma atividade é executada ou como o produto é | Política, procedimento, manual, especificação (USRS), plano de validação, matriz de riscos, template | `NRO-PRO-004-2`, `Rev. C` | Somente por **Change Order**; cada release consome a letra seguinte | Draft, In Review, Released, Superseded, Obsolete |
| **Registro** | Evidência de uma atividade executada | Ata, relatório de execução de teste, checklist preenchido, treinamento concluído, calibração | `NRO-PUB-003-12`, com a Rev. do template usado | **Imutável** depois de aprovado; correção por outro registro ligado | In Work, In Review, Approved, Void |
| **Documento não controlado** | Material de trabalho e de consulta | Rascunhos de ideias, apresentações, estudos, planilhas de apoio, notas de reunião informal | `ARQ-2026-0841` | Livre; versões automáticas v1, v2, v3 | Active, Archived |
| **Mídia** | Foto, vídeo, áudio, modelo 3D | Bancada montada, protótipo, evento, peça anatômica digitalizada | `MID-2026-0230`; pasta de mídia `PAS-2026-0019` | Substituição em vez de edição; pode virar evidência de um registro | Active, Archived |
| **Documento externo** | Norma, regulamento ou manual de terceiros | Norma ABNT NBR IEC 60601-1, RDC da ANVISA, datasheet, manual de equipamento, artigo | `REF-0031`, com a edição de origem | Edição nova do publicador; o Docs registra a edição em uso | In Use, Superseded, Withdrawn |

Duas fronteiras:

- **Não controlado pode virar controlado.** Um estudo maduro entra numa
  Change Order com a ação "release" e nasce `Rev. A`. O caminho inverso não
  existe: um documento controlado sai de uso como Obsolete e nunca volta a
  Draft.
- **Mídia pode virar evidência.** A foto da bancada anexada a um relatório de
  teste passa a fazer parte do registro e fica travada junto com ele.

### Mídia por pasta e termo de imagem por pessoa

Fotos e vídeos entram por **pastas de mídia** (`PAS-AAAA-NNNN`), de qualquer
captação: evento, sessão de fotos, gravação de vídeo ou outra.

1. **Abertura**: tipo, nome, data, local e espaço.
2. **Direitos de imagem**: resposta obrigatória a "Pessoas identificáveis nas
   imagens?", declaração de direitos de quem abre a pasta e, com pessoas
   identificáveis, a lista de nomes.
3. **Termo de autorização de uso de imagem**: um por pessoa, não por pasta.
   Registro controlado da série NRO-MKT-006 (modelo do Departamento de
   Marketing), com código verificador e código de controle, para
   divulgação em geral, sem vínculo com evento ou situação. Vale 5 anos a
   contar da assinatura, em qualquer pasta. A pasta consulta o cadastro e
   emite termo só para quem não tem termo em vigor; vias em branco para
   pessoas não listadas.
4. **Upload**: cada arquivo recebe o nome `Nome AAAA-MM-DD NNN.ext` e vai
   para `Mídia/AAAA/AAAA-MM-DD Nome` no OneDrive da NeuroDynamics.
5. **Tags**: por arquivo ou por grupo de arquivos, para busca e filtro.
6. **Situação dos direitos**, calculada pelo cadastro: Sem pessoas (uso
   liberado), Autorizado (todas as pessoas com termo em vigor) ou
   Autorização pendente (uso e envio externo bloqueados).
7. **Autorizações de imagem**: o cadastro dos termos. Registro da
   assinatura, renovação a partir de 90 dias do vencimento e revogação a
   pedido da pessoa (LGPD, art. 8º, § 5º), que bloqueia o uso em todas as
   pastas a partir do registro.

Imagem de participante de pesquisa ou paciente é dado pessoal sensível
(LGPD, art. 11): classe confidencial, sempre, ligada ao termo de
consentimento do estudo. As fotos para as redes continuam saindo do **banco
de imagens** do SOMA › Studio, que pode passar a ler do Docs.

## 3. Princípios

1. **Um lugar, uma verdade.** Cada item tem um código e um espaço. Uso em
   outro lugar por ligação, sem cópia.
2. **Uma revisão em vigor.** De cada documento controlado existe, a cada
   momento, exatamente uma revisão Released. As demais aparecem com o
   próprio estado.
3. **Nada muda sem rastro.** Autor, data, conteúdo e justificativa ficam
   gravados; nenhum perfil apaga o rastro, nem o administrador.
4. **Mudança por Change Order, não por edição.** Depois do release, o
   documento só muda por Change Order, revisada e aprovada antes do release.
5. **Quem escreve não aprova.** Parecer e aprovação são sempre de outra
   pessoa (regra do SOMA: "nunca quem enviou").
6. **A cópia informa a própria situação.** Toda cópia emitida traz estado,
   revisão, destinatário, data e os códigos de validação.
7. **Rigor proporcional.** O rigor cresce com a natureza, a classe e o
   risco.

Os princípios 2 a 6 são a forma prática do que a literatura de integridade de
dados chama de **ALCOA+**: atribuível, legível, contemporâneo, original e
exato, mais completo, consistente, duradouro e disponível.

## 4. Identidade: código, revisão e estado

O padrão de código continua o da NRO-PUB-002, já em uso no SOMA:

```
NRO - PRO - 004 - 2      Rev. C
      │     │     │           └ revisão Released (letra), só documentos
      │     │     └ PN: o exemplar (um por projeto, por teste, por reunião)
      │     └ SN: a série (a espécie de documento)
      └ emissor: departamento ou grupo (PUB, PES, PRO, CLI, REL, DIR, MKT)
```

Os outros objetos do Docs têm códigos curtos, sempre em Plex Mono na tela:

| Objeto | Código | Exemplo |
|---|---|---|
| Change Request | `CR-0000` | `CR-0117` |
| Change Order | `CO-0000` | `CO-0042` |
| Deviation | `DEV-0000` | `DEV-0003` |
| Nonconformance | `NCR-0000` | `NCR-0012` |
| Corrective and Preventive Action | `CAPA-0000` | `CAPA-0005` |
| Documento não controlado | `ARQ-AAAA-0000` | `ARQ-2026-0841` |
| Mídia | `MID-AAAA-0000` | `MID-2026-0230` |
| Pasta de mídia | `PAS-AAAA-0000` | `PAS-2026-0019` |
| Termo de autorização de uso de imagem | `NRO-MKT-006-N` | `NRO-MKT-006-21` |
| Documento externo | `REF-0000` | `REF-0031` |

**Revisão.** Letras A, B, C… (depois de Z, AA). A letra só é consumida no
release: Change Order devolvida ou cancelada não consome letra, como no SOMA.
Enquanto corre numa Change Order, a próxima revisão aparece como **"Rev. D
proposta, CO-0042"** (Proposed), nunca como "Rev. D". As gravações
intermediárias da cópia de trabalho são iterações (D.1, D.2...).

## 5. Ciclos de vida

### Documento controlado

```
       release (CO)                      revisão (CO)
Draft ──────────────► Released Rev. A ─────────────────► Released Rev. B
  ▲           │              │                                  │
  └─devolução─┘              │ obsolescência (CO)               └► Rev. A: Superseded
    (In Review)              ▼
                         Obsolete
```

- **Draft**: existe, sem validade. Edição pelo autor.
- **In Review**: dentro de uma Change Order, em parecer e aprovação.
- **Released**: a revisão em vigor. Somente leitura.
- **Superseded**: revisão anterior. Legível, com a marca SUPERSEDED nas
  cópias.
- **Obsolete**: o documento inteiro saiu de uso. Legível, com a marca
  OBSOLETE nas cópias, fora das buscas comuns.

### Registro

`In Work → In Review → Approved`. Depois de aprovado, trava: arquivo, dados e
evidências. Correção por **registro de correção** ligado ao original
(errata), ou **anulação** do original com motivo (Void), sem exclusão.
Registro tem **prazo de guarda**, definido pela série.

### Não controlado, mídia e externo

Não controlado e mídia: `Active ↔ Archived`, com versões automáticas.
Externo: `In Use → Superseded` (edição nova publicada; confirmação da edição
aplicável) `→ Withdrawn`.

## 6. Mudanças: Change Request, Change Order e aviso de revisão

O núcleo do PLM. Termos em inglês, como no mercado e na literatura de PLM
(diretriz de linguagem do SOMA):

| Objeto | Sigla | Origem | Função |
|---|---|---|---|
| **Change Request** | `CR` (ECR) | Qualquer pessoa | Solicitação de mudança, com justificativa. Sem efeito sobre a revisão Released |
| **Change Order** | `CO` (ECO) | Owner do documento ou Qualidade | Pacote da mudança: itens afetados, ação em cada um, cópias de trabalho no branch, análise de impacto, aprovações e release |
| **Aviso de revisão** | ECN | O Docs, no release | Resumo das alterações para os usuários do documento, com registro de **ciência** (ou treinamento) |
| **Deviation** | `DEV` | Owner ou Qualidade | Autorização temporária para execução diferente da revisão Released, por prazo ou quantidade definidos, sem alteração do documento |

### Fluxo

```
NCR / CAPA / melhoria / auditoria
            │
            ▼
   CR: Change Request ── Triage (Owner + Qualidade): Accepted, Merged ou Rejected
            │ Accepted
            ▼
   CO: Change Order, com um branch
     1. Draft: itens afetados e ação em cada um (release, revisão, obsolescência);
        check-out e check-in das cópias de trabalho; análise de impacto
     2. In Review: parecer do Reviewer; lock do branch na submissão
     3. In Approval: Owner, Qualidade e, no workflow Critical, o CCB
     4. Release: o branch entra na linha principal; as revisões novas passam a
        Released e as anteriores a Superseded
            │
            ▼
   Aviso de revisão → ciência dos usuários → treinamento, se a CO pediu
            │
            ▼
   Eficácia (origem em CAPA): verificação de recorrência do problema
```

### Branch, check-out, check-in e lock

Mecanismo **ECO-as-branch** do Cascadia:

- **Branch**: linha de trabalho de uma Change Order sobre os itens afetados, a
  partir da revisão Released. A linha principal não muda até o release.
- **Cópia de trabalho**: a versão do item em edição no branch.
- **Check-out**: edição exclusiva da cópia de trabalho por uma pessoa.
  **Check-in**: gravação de uma iteração nova (D.1, D.2...), com nota.
  **Undo check-out**: descarte da edição; forçado pela Qualidade quando
  necessário.
- **Lock**: branch fechado para check-out. Automático na submissão da CO (In
  Review, In Approval); manual pela Qualidade, com motivo e sem check-out
  aberto. **Unlock**: na devolução da CO ou pela Qualidade.
- **Release**: fusão do branch na linha principal, de uma vez, com as letras
  novas.
- **Conflito**: duas COs sobre o mesmo item são possíveis; no release da
  primeira, o Docs sinaliza o conflito e a segunda refaz a proposta sobre a
  revisão nova.

Três visualizações mostram o processo: o grafo de revisões e branches (linha
principal com os releases, um branch por CO, iterações, check-out e lock), o
ciclo de vida do item com o estado atual e o workflow da CO.

### Workflows

O workflow define o peso do processo. Sugerido no Change Request pelas
respostas de impacto, confirmado na Triage e elevável por quem aprova:

| Workflow | Critério | Parecer e aprovação |
|---|---|---|
| **Editorial** | Somente forma: digitação, formatação, nomes | Aprovação do Owner; release pela Qualidade, sem aviso de revisão |
| **Standard** | Conteúdo, dentro de uma equipe | Parecer do Reviewer; aprovação do Owner e da Qualidade |
| **Critical** | Segurança, produto, requisito regulatório ou documento usado por outras equipes | Parecer do Reviewer; aprovação do Owner, da Qualidade e do CCB; análise de impacto completa |

Critério indefinido nunca leva a Editorial: Standard até a confirmação na
Triage. Todo release, inclusive Editorial, consome letra.

### Análise de impacto: as perguntas da CO

Perguntas fechadas, pré-preenchidas com o que o Docs registra (relações, uso,
leitores):

- Quais documentos ligados a estes precisam de conferência? (pais, filhos,
  onde é usado)
- A mudança afeta a segurança de quem usa o dispositivo ou participa de um
  teste? Se sim, a matriz de riscos entra na CO.
- Há testes ou registros em andamento com a revisão atual?
- Quem registra ciência? Basta ciência ou é preciso treinamento?
- Há cópias controladas impressas a recolher?

## 7. Exportação no modelo do gerador

Toda exportação gera um **PDF no modelo NRO-PUB-002**, pelo mesmo gerador das
declarações do SOMA (DocNRO), e um registro de emissão (pessoa, data, item e
finalidade). Em toda folha, a **legenda de autenticação**: QR Code, certidão
da emissão, código verificador e código de controle (SHA-256), para validação
em `auth.neurodynamics.dev`. O arquivo original (`.docx`, `.xlsx`) sai sem
carimbo somente para quem tem o check-out da cópia de trabalho, dentro de uma
CO.

### Conteúdo do carimbo

| Situação | Marca diagonal | Situação na legenda |
|---|---|---|
| Released, consulta | nenhuma | "Revisão em vigor (Released) desde 12/11/2026." Cópia não controlada, autenticidade verificável |
| Released, cópia controlada | nenhuma | "Cópia controlada nº 3", com o local (Bancada 2 do LABBIO). Recolhimento no release da Rev. D |
| Proposta em CO | PROPOSED CO-0042 | "Revisão proposta na CO-0042, sem release: sem validade para execução." |
| Draft | DRAFT | "Rascunho: sem validade para execução." |
| Superseded | SUPERSEDED | "Revisão substituída pela Rev. D em 04/12/2026: sem validade para execução." |
| Obsolete | OBSOLETE | "Documento obsoleto desde …: sem validade para execução." |
| Registro não aprovado ou anulado | NOT APPROVED, VOID | "Registro não aprovado: sem valor de prova." |
| Externo Superseded ou Withdrawn | SUPERSEDED, WITHDRAWN | "Edição substituída (Superseded): confirmar a edição em uso." |
| Confidencial (qualquer estado) | nome de quem baixou, em mosaico | "Uso exclusivo de Ana Ribeiro." |
| Externo licenciado (norma) | nenhuma | "Edição em uso (In Use), licenciada para uso interno." Envio externo bloqueado |
| Não controlado | nenhuma | "Documento não controlado: não substitui documento controlado." |

Medidas, cores, fontes e textos fixos são os do gerador DocNRO, sem as cores
funcionais da interface. Opcionalmente, a exportação anexa uma **folha de
controle** no mesmo modelo: histórico de revisões e aprovações (nome, função,
data e hora, significado de cada assinatura), conforme a prática de
assinatura eletrônica.

### Validação

O QR Code abre, em `auth.neurodynamics.dev`: o conteúdo emitido, a pessoa e a
data da emissão, a conferência do código de controle e **a situação na data
da consulta**: "Cópia autêntica, revisão em vigor" ou "Cópia autêntica, sem
validade para execução", com a revisão substituta. A legenda impressa traz a
situação da emissão; a validação informa a atual.

## 8. Qualidade, na medida de uma equipe de P&D

O Docs não implanta um sistema de gestão da qualidade de fábrica. Aplica o que
esse sistema tem de útil, para que um projeto a caminho de registro na ANVISA
encontre a base pronta.

| Prática | No Docs | Referência |
|---|---|---|
| Controle de documentos | Códigos, estados, revisões, Change Orders | ISO 13485, 4.2.4 |
| Controle de registros | Registros travados, prazo de guarda, anulação com motivo (Void) | ISO 13485, 4.2.5 |
| Controle de mudanças de projeto | CR, CO, análise de impacto, aprovação, aviso de revisão | ISO 13485, 7.3.9 |
| Arquivo de projeto (DHF) | Montado a partir do rol do projeto | ISO 13485, 7.3.10 |
| Nonconformance | `NCR`: resultado fora do especificado, contenção, decisão | ISO 13485, 8.3 |
| Corrective and Preventive Action | `CAPA`: causa raiz, ações (que viram CRs), verificação de eficácia | ISO 13485, 8.5.2 e 8.5.3 |
| Competência e treinamento | Ciência e treinamento disparados pela CO, concluídos no SOMA › Treinamentos | ISO 13485, 6.2 |
| Revisão periódica | Confirmação do conteúdo pelo Owner a cada 24 meses | Prática comum de SGQ |
| Trilha de auditoria | Tudo gravado, nada apagável, exportável | 21 CFR Part 11, 11.10(e) |

**Guarda de registros.** Por padrão, pelo menos a vida útil do dispositivo e
nunca menos de 2 anos depois da liberação do produto para o mercado (ISO
13485, 4.2.5); dados de pesquisa com seres humanos, 5 anos depois do fim do
estudo (Resolução CNS 466/2012). A série de cada registro guarda o seu prazo.

**Indicadores** da Qualidade: COs abertas e o tempo de cada etapa, revisões
periódicas vencidas, ciências pendentes, NCRs e CAPAs abertas e o tempo de
cada uma.

## 9. Funções

| Função | Quem é | Atribuições |
|---|---|---|
| **Leitor** | Todo membro | Leitura conforme a classe, emissão de cópia, abertura de CR, registro de ciência |
| **Autor** | Grupo do emissor ou equipe do projeto | Criação de drafts, envio de não controlados e mídia, preenchimento de registros, check-out e check-in de cópias de trabalho numa CO |
| **Owner** | Responsável pela série (grupo do emissor, ou supervisor no projeto) | Abertura de CO, aprovação das mudanças dos seus documentos, revisão periódica |
| **Reviewer** | Grupo revisor da série | Parecer técnico de revisão ou registro |
| **Qualidade** | O PMO, hoje, como controle de documentos | Triage de CRs, conferência de forma (código, template, workflow), aprovação nos workflows Standard e Critical, release, lock e unlock de branch, undo check-out forçado, configuração de séries |
| **CCB** (Change Control Board) | Diretoria, Qualidade e Owners envolvidos | Aprovação no workflow Critical |
| **Administrador** | `admin` | Configuração do sistema. Sem poder de aprovação por ser administrador |

Os grupos são os do SOMA (pertença efetiva, com subgrupos). As classes de
acesso também continuam: **público** (toda a equipe), **controlado** (emissor,
projeto, revisores e grupos de leitura) e **confidencial** (somente os grupos
de leitura e o revisor).

## 10. Organização do acervo

- **Espaços.** O institucional, um por emissor (PUB, PES, PRO, CLI, REL, DIR,
  MKT), e os projetos (Nebula, Calima, Órion, Opalina…). O espaço é a
  fronteira de permissão, como o *program* do Cascadia.
- **Séries.** Dentro do espaço, como hoje: documento único, template com
  documentos filhos, template com registros filhos.
- **Rol do projeto e DHF.** O padrão de projeto do SOMA (termo de abertura,
  USRS, matriz de riscos, plano de validação, rastreabilidade, relatórios) é
  o **índice do arquivo de projeto (DHF)**: o que existe, em que estado e o
  que falta, por fase.
- **Baselines.** Num marco de projeto (fim de fase, revisão de projeto),
  registro do conjunto das revisões Released: "Nebula, fim da fase II".
  Consulta do projeto como estava na data.
- **Relações.** Pai e filho (como hoje), "verifica" (teste → requisito),
  "evidencia" (mídia → registro), "substitui" e "deriva de" (externo →
  interno). As relações alimentam a análise de impacto das COs.

## 11. Linguagem e interface

A interface segue a diretriz de linguagem do SOMA (PADROES §9):

- **Registro impessoal e técnico.** Sem slogans, sem descrições de tela, sem
  tratamento próximo. Estado vazio em uma linha.
- **Termos do PLM em inglês**, como no mercado: Change Request, Change Order,
  Released, Superseded, Check-out, Lock, Owner, CCB. Definições no
  [glossário](GLOSSARIO.md).
- **Definição antes de instrução.** Definições no ícone de informação, ao lado
  do termo; instrução somente quando nenhuma definição resolve e, em último
  caso, em forma de pergunta.
- **Situação sempre visível.** Em cada objeto, uma linha com o estado e as
  pendências: "In Approval. Aprovações pendentes: Qualidade e CCB."
- **Bloqueio com motivo**: "Cópia controlada somente da revisão em vigor
  (Released)."
- **Etapas curtas**: Change Request em quatro etapas, com perguntas fechadas.
- **Processo visível**: grafo de revisões e branches, ciclo de vida e
  workflow em diagramas.

## 12. Níveis de maturidade

Cada nível começa quando o anterior está em uso regular.

| Nível | Nome | Escopo | Critério de conclusão |
|---|---|---|---|
| 0 | **Hoje** | Drive CTA e SOMA › Arquivos | (ponto de partida) |
| 1 | **Acervo único** | As cinco naturezas, códigos, estados, busca, trilha de auditoria, exportação no modelo do gerador com QR e código verificador, pastas de mídia com termo de uso de imagem por pessoa | Nenhum documento oficial buscado no Drive; toda cópia emitida verificável |
| 2 | **Mudança controlada** | CR, CO com branch (check-out, check-in e lock), workflows, análise de impacto, aprovação, aviso de revisão e ciência, marca SUPERSEDED, cópias controladas | Nenhuma revisão Released alterada fora de uma CO em 3 meses |
| 3 | **Qualidade** | NCR, CAPA, Deviations, revisão periódica, prazos de guarda, indicadores, treinamento disparado pela CO | Toda NCR com decisão e toda CAPA com verificação de eficácia |
| 4 | **Produto** | Itens do Cascadia: peças, estrutura (BOM), firmware, requisitos, riscos e testes ligados; DHF e rastreabilidade montados automaticamente; baselines | DHF de um projeto emitido pelo Docs sem montagem manual |
| 5 | **Regulatório** | Assinatura eletrônica com significado, validação do próprio sistema, pacote de submissão | Projeto em condição de submissão à ANVISA |

Piloto sugerido: o nível 1 inteiro no espaço institucional e o nível 2 num
projeto só (Nebula), antes da abertura para todos.

## 13. Normas e boas práticas de referência

O Docs não certifica nada. Ele apoia, desde já, a prática do que estas
referências pedem:

- **ISO 13485:2016**, sistema de gestão da qualidade para dispositivos
  médicos: controle de documentos e registros, mudanças de projeto, DHF, não
  conformidade e CAPA.
- **RDC ANVISA nº 665/2022**, boas práticas de fabricação de produtos médicos
  no Brasil.
- **21 CFR Part 820** (FDA, a QMSR em vigor desde fevereiro de 2026, que
  incorpora a ISO 13485) e **21 CFR Part 11**, registros e assinaturas
  eletrônicas.
- **ISO 14971:2019**, gestão de riscos: a matriz de riscos é documento
  controlado e entra em toda CO que toca segurança.
- **IEC 62304**, ciclo de vida de software de dispositivo médico: gestão de
  configuração e resolução de problemas, para o firmware no nível 4.
- **ISO 10007:2017**, gestão de configuração: baselines e controle de
  mudanças.
- **ISO 9001:2015, 7.5**, informação documentada, para o que não é produto.
- **ALCOA+**, integridade de dados.
- **LGPD** (Lei nº 13.709/2018) e **Resolução CNS 466/2012**, para dados
  pessoais, imagens de pessoas e dados de pesquisa.

## 14. Fora do escopo, por ora

- Edição simultânea de texto: a escrita continua no Google Docs, no Word ou no
  próprio SOMA (registros com formulário). O Docs guarda, controla e registra
  o histórico.
- Compras, estoque e financeiro.
- Os itens de produto (peças, BOM, firmware) até o nível 4.

## 15. Decisões

Em aberto:

1. **Hospedagem** do Docs (o Cascadia precisa de um servidor Node e de
   PostgreSQL 18). Ver [ARQUITETURA.md](ARQUITETURA.md).
2. **Quem é a Qualidade** e quem forma o CCB.
3. **Piloto**: Nebula, ou outro projeto?
4. **Prazos de guarda** por série de registro.
5. **Fork público ou privado** do Cascadia (licença AGPL).

Decididas em dezembro de 2026:

- Termos do PLM em inglês na tela (Change Request, Change Order, Released,
  Check-out, Lock), conforme a diretriz de linguagem do SOMA.
- Documentos emitidos no modelo do gerador DocNRO (NRO-PUB-002).
- Check-out, check-in e lock no branch da Change Order, com visualização do
  processo.
- Mídia por pasta de qualquer captação (evento, sessão de fotos, gravação):
  nome padronizado, OneDrive como destino e tags.
- Termo de autorização de uso de imagem por pessoa, para divulgação em
  geral, válido 5 anos em qualquer pasta: um termo por pessoa, não um por
  evento.
