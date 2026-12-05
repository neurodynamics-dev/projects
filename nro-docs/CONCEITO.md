# NRO Docs: o conceito

> Rascunho 1, dezembro de 2026. Base para discussão com a equipe: nada aqui
> está decidido até virar documento controlado (o que, aliás, é a ideia).

## Em dois minutos

O **Docs** (`docs.neurodynamics.dev`) é o lugar único da informação digital da
NeuroDynamics: documentos oficiais, documentos de trabalho, registros, fotos,
vídeos e normas externas. Ele responde, para qualquer coisa guardada nele, a
quatro perguntas:

1. **O que é isto?** Um código, uma natureza e um dono.
2. **Posso usar?** Um estado que não deixa dúvida: vigente, em mudança,
   rascunho, substituído ou obsoleto.
3. **De onde veio e o que mudou?** O histórico inteiro, com quem fez, quem
   revisou, quem aprovou e por quê.
4. **Esta cópia vale?** Toda cópia que sai do Docs leva marca d'água com o
   estado, quem baixou e um código que se confere em
   `auth.neurodynamics.dev`.

Três ideias bastam para começar a usar:

- **Tudo tem código e estado.** Nada de "relatorio_final_v3_agora_vai.docx".
- **Documento vigente não se edita: propõe-se uma mudança.** Como um pull
  request: a proposta corre num ramo à parte e só vira a nova revisão quando
  é aprovada.
- **Registro não se edita nunca.** Ele é a prova de que algo aconteceu.
  Errou? Faz-se outro registro, ligado ao primeiro.

## 1. De onde partimos

| Hoje | O que funciona | O que falta |
|---|---|---|
| **Drive CTA** | Todo mundo sabe usar | Sem código, sem estado, sem aprovação; cópias e versões soltas |
| **Planilha NRO-PUB-001** | O primeiro rol de documentos e registros, com o padrão `NRO-XXX-YYY-Z` | Viva só enquanto alguém lembra de atualizar |
| **SOMA › Arquivos** (desde a 20.0) | Rol vivo, revisões A, B, C, grupo revisor, classes de acesso, relações pai e filho, registro escrito no portal, "nenhuma versão vale antes de alguém revisar" | Mudança é só "enviar revisão" de um arquivo; não há pedido, ordem nem aviso de mudança; fotos e documentos de trabalho ficam fora; a cópia baixada não diz se vale |
| **SOMA › documentos emitidos** | Código verificador, QR Code e validação pública em `auth.neurodynamics.dev` | Vale só para declarações; documentos do rol não usam |

O Docs não começa do zero: ele **leva o que o SOMA › Arquivos já faz para uma
estrutura de PLM de verdade**, a do [Cascadia](ARQUITETURA.md), e amplia o
escopo para toda a informação digital.

## 2. O que mora no Docs: cinco naturezas

Toda informação guardada tem uma natureza. A natureza decide o rigor: o que é
oficial tem processo; o que é de trabalho entra e sai sem burocracia.

| Natureza | O que é | Exemplos | Identidade | Como muda | Estados |
|---|---|---|---|---|---|
| **Documento controlado** | Diz como as coisas devem ser feitas ou como o produto é | Política, procedimento, manual, especificação (USRS), plano de validação, matriz de riscos, template | `NRO-PRO-004-2`, `Rev. C` | Só por **ordem de mudança**; cada liberação ganha a letra seguinte | Rascunho, Em revisão, Vigente, Substituído, Obsoleto |
| **Registro** | Prova de que algo aconteceu | Ata, relatório de execução de teste, checklist preenchido, treinamento concluído, calibração | `NRO-PUB-003-12`, com a Rev. do template usado | **Não muda** depois de aprovado; corrige-se com outro registro ligado | Em preenchimento, Em verificação, Aprovado, Anulado |
| **Documento não controlado** | Material de trabalho e de consulta | Rascunhos de ideias, apresentações, estudos, planilhas de apoio, notas de reunião informal | `ARQ-2026-0841` | Livremente; versões automáticas v1, v2, v3 | Ativo, Arquivado |
| **Mídia** | Foto, vídeo, áudio, modelo 3D | Bancada montada, protótipo, evento, peça anatômica digitalizada | `MID-2026-0230` | Não se edita: substitui-se; pode virar evidência de um registro | Ativa, Arquivada |
| **Documento externo** | Feito fora, usado aqui | Norma ABNT NBR IEC 60601-1, RDC da ANVISA, datasheet, manual de equipamento, artigo | `REF-0031`, com a edição de origem | Nova edição de quem publicou; o Docs acompanha qual é a vigente | Em uso, Substituída, Retirada |

Duas fronteiras importam:

- **Não controlado pode virar controlado.** Um estudo que amadureceu entra numa
  ordem de mudança como "liberar" e nasce `Rev. A`. O caminho inverso não
  existe: um documento controlado sai de cena como obsoleto, nunca "volta a
  ser rascunho".
- **Mídia pode virar evidência.** A foto da bancada anexada a um relatório de
  teste passa a fazer parte do registro e fica travada junto com ele.

### Fotos e pessoas

Foto ou vídeo em que aparece alguém pede, no upload, a resposta a uma
pergunta: **há termo de uso de imagem?** Sem termo, a mídia fica restrita a
quem enviou e à gestão. Imagem de participante de pesquisa ou paciente é dado
pessoal sensível (LGPD, art. 11): classe confidencial, sempre, e ligada ao
termo de consentimento do estudo. As fotos que vão para as redes continuam
saindo do **banco de imagens** do SOMA › Studio, que pode passar a ler do Docs.

## 3. Os princípios

1. **Um lugar, uma verdade.** Cada coisa tem uma casa e um código. Para usar
   em outro lugar, liga-se; não se copia.
2. **Vigente é vigente.** De cada documento controlado existe, a cada momento,
   exatamente uma revisão vigente. Todo o resto aparece como o que é.
3. **Nada muda sem rastro.** Quem, quando, o quê e por quê ficam gravados, e
   ninguém apaga o rastro: nem o administrador.
4. **Mudança é proposta, não edição.** Depois de vigente, o documento só muda
   por ordem de mudança, que é revisada e aprovada antes de valer.
5. **Quem escreve não aprova.** Revisão e aprovação são sempre de outra
   pessoa (o SOMA já faz assim: "nunca quem enviou").
6. **O papel sabe o que é.** Toda cópia exportada diz o estado, a revisão,
   quem baixou e quando, e se confere pelo QR Code.
7. **Simples por padrão, rigoroso quando importa.** O rigor cresce com a
   natureza, a classe e o risco, nunca por hábito.

Os princípios 2 a 6 são a forma prática do que a literatura de integridade de
dados chama de **ALCOA+**: atribuível, legível, contemporâneo, original e
exato, mais completo, consistente, duradouro e disponível.

## 4. Identidade: código, revisão e estado

O padrão de código continua o da NRO-PUB-002, já vivo no SOMA:

```
NRO - PRO - 004 - 2      Rev. C
      │     │     │           └ revisão vigente (letra), só documentos
      │     │     └ PN: o exemplar (um por projeto, por teste, por reunião)
      │     └ SN: a série (a espécie de documento)
      └ emissor: departamento ou grupo (PUB, PES, PRO, CLI, REL, DIR, MKT)
```

Os outros objetos do Docs ganham códigos curtos, sempre em Plex Mono na tela:

| Objeto | Código | Exemplo |
|---|---|---|
| Pedido de mudança | `PM-0000` | `PM-0117` |
| Ordem de mudança | `OM-0000` | `OM-0042` |
| Desvio | `DSV-0000` | `DSV-0003` |
| Não conformidade | `RNC-0000` | `RNC-0012` |
| Ação corretiva e preventiva | `CAPA-0000` | `CAPA-0005` |
| Documento não controlado | `ARQ-AAAA-0000` | `ARQ-2026-0841` |
| Mídia | `MID-AAAA-0000` | `MID-2026-0230` |
| Documento externo | `REF-0000` | `REF-0031` |

**Revisão.** Letras A, B, C… (depois de Z, AA). A letra só é gasta na
liberação: proposta devolvida ou cancelada não consome letra, como o SOMA já
faz. Enquanto corre numa ordem de mudança, a próxima revisão aparece como
**"Rev. D proposta, OM-0042"**, nunca como "Rev. D".

## 5. Ciclos de vida

### Documento controlado

```
            liberar (OM)                      revisar (OM)
Rascunho ──────────────► Vigente Rev. A ─────────────────► Vigente Rev. B
    ▲          │              │                                  │
    └─devolver─┘              │ tornar obsoleto (OM)             └► Rev. A fica Substituída
       (Em revisão)           ▼
                          Obsoleto
```

- **Rascunho**: existe, ainda não vale. Pode ser editado por quem escreve.
- **Em revisão**: dentro de uma ordem de mudança, esperando parecer e
  aprovação.
- **Vigente**: a revisão que vale. Só leitura.
- **Substituído**: uma revisão anterior. Fica legível para sempre, carimbada.
- **Obsoleto**: o documento inteiro saiu de uso. Fica legível, carimbado, e
  some das buscas comuns.

### Registro

`Em preenchimento → Em verificação → Aprovado`. Aprovado, trava: arquivo,
dados e evidências. Se algo estiver errado, cria-se um **registro de
correção** ligado ao original ("errata"), ou o original é **anulado** com
motivo, sem sumir. Registro tem **prazo de guarda**, definido pela série.

### Não controlado, mídia e externo

Não controlado e mídia: `Ativo ↔ Arquivado`, com versões automáticas.
Externo: `Em uso → Substituída` (quando sai edição nova, alguém confirma se a
nova vale para nós) `→ Retirada`.

## 6. Mudanças: pedido, ordem e aviso

O coração do PLM. Três objetos, nomes em português com a sigla do mercado
entre parênteses, para quem for ler a literatura:

| Objeto | Sigla no mercado | Quem cria | Para quê |
|---|---|---|---|
| **Pedido de mudança** (`PM`) | ECR, *engineering change request* | Qualquer pessoa | Dizer que algo precisa mudar e por quê. Não altera nada |
| **Ordem de mudança** (`OM`) | ECO, *engineering change order* | Dono do documento ou Qualidade | O pacote do que muda: documentos afetados, ação em cada um, proposta, impacto, aprovações |
| **Aviso de mudança** | ECN, *engineering change notice* | O Docs, sozinho, na liberação | Contar a quem usa o que mudou e pedir **ciência** (ou treinamento) |
| **Desvio** (`DSV`) | *deviation* | Dono ou Qualidade | Autorizar, por tempo ou quantidade limitados, fazer diferente do vigente sem mudá-lo |

### O fluxo

```
RNC / CAPA / ideia / auditoria
            │
            ▼
   PM: pedido de mudança ── triagem (dono + Qualidade): aceitar, juntar a outro, recusar
            │ aceito
            ▼
   OM: ordem de mudança
     1. Preparar: itens afetados e ação em cada um (liberar, revisar, tornar obsoleto),
        cópias de trabalho num ramo próprio, impacto (onde é usado, riscos, treinamento)
     2. Revisar: parecer técnico de quem não escreveu
     3. Aprovar: dono, Qualidade e, no rito crítico, o comitê de mudanças
     4. Liberar: o ramo entra na linha vigente; as revisões ganham letra;
        as anteriores viram Substituídas e recebem o carimbo
            │
            ▼
   Aviso de mudança → ciência de quem usa → treinamento, se a OM pediu
            │
            ▼
   Eficácia (quando veio de uma CAPA): o problema voltou?
```

### O ramo, para quem nunca usou Git

Pense na **linha vigente** como a estante oficial. Uma ordem de mudança abre
uma **bancada ao lado** (o ramo), tira dela uma cópia de trabalho de cada
documento afetado e deixa a equipe mexer à vontade. A estante não muda.
Quando a OM é aprovada, tudo o que estava na bancada entra na estante **de uma
vez**, com as letras novas. Duas OMs podem tocar o mesmo documento ao mesmo
tempo; o Docs avisa o conflito e a segunda refaz a proposta sobre a revisão
que acabou de entrar. É o mecanismo **ECO-as-branch** do Cascadia, sem o
vocabulário de Git na tela.

### Ritos

Nem toda mudança merece o mesmo peso. O rito é escolhido na OM e pode ser
elevado por quem aprova:

| Rito | Quando | Aprovação |
|---|---|---|
| **Editorial** | Erro de digitação, formatação, link quebrado; nada que mude o que se faz | Dono |
| **Padrão** | Muda conteúdo, mas fica num departamento ou num projeto | Dono e Qualidade |
| **Crítico** | Afeta segurança, requisito de produto, mais de um departamento ou algo regulatório | Dono, Qualidade e comitê de mudanças |

Toda liberação, inclusive editorial, gasta letra: a regra é uma só.

### Impacto: as perguntas que a OM faz

Em vez de um campo "impacto" em branco, perguntas fechadas, que o Docs
pré-preenche com o que sabe (relações, onde é usado, quem leu):

- Quais documentos ligados a estes precisam ser conferidos? (pais, filhos,
  onde é usado)
- A mudança afeta a segurança de quem usa o dispositivo ou participa de um
  teste? Se sim, a matriz de riscos entra na OM.
- Há testes ou registros em andamento com a revisão atual?
- Quem precisa tomar ciência? Basta ciência ou precisa de treinamento?
- Há cópias controladas impressas que precisam ser recolhidas?

## 7. Exportação e marca d'água

Baixar é exportar. Toda exportação gera um **PDF carimbado** e um registro de
emissão (quem, quando, o quê, para quê), no mesmo mecanismo das declarações
do SOMA: código verificador, código de controle (SHA-256) e QR Code para
`auth.neurodynamics.dev`. O arquivo original (`.docx`, `.xlsx`) só desce sem
carimbo para quem edita, dentro de uma OM.

### O que o carimbo diz

| Situação | Marca diagonal | Faixa de rodapé em todas as folhas |
|---|---|---|
| Vigente, consulta | nenhuma | `NRO-PRO-004-2 Rev. C, vigente desde 12/11/2026.` "Cópia não controlada quando impressa." Baixada por, em, QR |
| Vigente, cópia controlada | nenhuma | "Cópia controlada nº 3, Bancada 2 do LABBIO." O Docs lembra de recolhê-la quando sair a Rev. D |
| Rascunho ou proposta em OM | RASCUNHO, ou PROPOSTA OM-0042 | "Não vigente. Não usar para execução." |
| Substituído | SUBSTITUÍDO | "Substituído pela Rev. D em 04/12/2026." |
| Obsoleto | OBSOLETO | "Fora de uso desde …" |
| Confidencial (qualquer estado) | nome de quem baixou, em mosaico leve | "Confidencial, uso exclusivo de Ana Ribeiro." |
| Externo licenciado (norma) | nenhuma | "Cópia licenciada para uso interno da NeuroDynamics." Envio para fora bloqueado |
| Não controlado | nenhuma | "Documento não controlado. Não substitui documento vigente." |

O carimbo segue o registro formal da marca: cinza neutro (Sulco) na diagonal,
faixa com o código à direita, Archivo, nada das cores funcionais da
interface. Opcionalmente, a exportação anexa uma **folha de controle**: o
histórico de revisões e as aprovações (nome, papel, data e hora, significado
de cada aprovação), como pede a prática de assinatura eletrônica.

### A validação

Quem recebe o papel lê o QR Code e vê, em `auth.neurodynamics.dev`: o que foi
emitido, por quem e quando, se o código de controle confere e, o mais
importante, **o estado de hoje**: "Vigente" ou "Substituído pela Rev. D em
04/12/2026". O papel envelhece; a validação, não.

## 8. Qualidade, na medida de uma equipe de P&D

Não vamos montar um sistema de gestão da qualidade de fábrica. Vamos praticar
o que ele tem de útil, para que, quando um projeto for a caminho de registro
na ANVISA, a casa já esteja em ordem.

| Prática | No Docs | Inspiração |
|---|---|---|
| Controle de documentos | Códigos, estados, revisões, OM | ISO 13485, 4.2.4 |
| Controle de registros | Registros travados, prazo de guarda, anulação com motivo | ISO 13485, 4.2.5 |
| Controle de mudanças de projeto | PM, OM, impacto, aprovação, aviso | ISO 13485, 7.3.9 |
| Arquivo de projeto (DHF) | Montado sozinho a partir do rol do projeto | ISO 13485, 7.3.10 |
| Não conformidade | `RNC`: o que saiu do previsto, contenção, decisão | ISO 13485, 8.3 |
| Ação corretiva e preventiva | `CAPA`: causa raiz, ações (que viram PMs), verificação de eficácia | ISO 13485, 8.5.2 e 8.5.3 |
| Competência e treinamento | Ciência e treinamento disparados pela OM, concluídos no SOMA › Treinamentos | ISO 13485, 6.2 |
| Revisão periódica | O dono confirma, a cada 24 meses, que o documento continua certo | Prática comum de SGQ |
| Trilha de auditoria | Tudo gravado, nada apagável, exportável | 21 CFR Part 11, 11.10(e) |

**Guarda de registros.** Por padrão, pelo menos a vida útil do dispositivo
e nunca menos de 2 anos depois da liberação do produto (ISO 13485, 4.2.5);
dados de pesquisa com seres humanos, 5 anos depois do fim do estudo
(Resolução CNS 466/2012). A série de cada registro guarda o seu prazo.

**Indicadores** que a Qualidade acompanha: OMs abertas e o tempo de cada
etapa, revisões periódicas vencidas, ciências pendentes, RNCs e CAPAs
abertas e há quanto tempo.

## 9. Papéis

| Papel | Quem é | Pode |
|---|---|---|
| **Leitor** | Todo membro | Ler o que a classe permite, baixar cópia carimbada, abrir PM, tomar ciência |
| **Autor** | Quem está no grupo do emissor ou na equipe do projeto | Criar rascunhos, enviar não controlados e mídia, preencher registros, editar cópias de trabalho numa OM |
| **Dono** | O responsável pela série (o grupo do emissor, ou o supervisor no projeto) | Abrir OM, aprovar mudanças dos seus documentos, fazer a revisão periódica |
| **Revisor** | O grupo revisor da série | Dar o parecer técnico de uma revisão ou registro |
| **Qualidade** | O PMO, hoje, como controle de documentos | Triar PMs, conferir forma (código, template, rito), aprovar no rito padrão e crítico, liberar, configurar séries |
| **Comitê de mudanças** | Diretoria, Qualidade e os donos envolvidos | Aprovar no rito crítico |
| **Administrador** | `admin` | Configurar o sistema. Não aprova nada por ser admin |

Os grupos são os do SOMA (pertença efetiva, com subgrupos). As classes de
acesso também continuam: **público** (toda a equipe), **controlado** (emissor,
projeto, revisores e grupos de leitura) e **confidencial** (só os grupos de
leitura e o revisor).

## 10. Como o acervo se organiza

- **Espaços.** O institucional, um por emissor (PUB, PES, PRO, CLI, REL, DIR,
  MKT), e os projetos (Nebula, Calima, Órion, Opalina…). O espaço é a fronteira
  de permissão, como o *program* do Cascadia.
- **Séries.** Dentro do espaço, como hoje: documento único, template com
  documentos filhos, template com registros filhos.
- **Rol do projeto e DHF.** O padrão de projeto do SOMA (termo de abertura,
  USRS, matriz de riscos, plano de validação, rastreabilidade, relatórios)
  vira o **índice do arquivo de projeto (DHF)**: o Docs mostra o que existe,
  em que estado e o que falta, por fase.
- **Linhas de base.** Num marco de projeto (fim de fase, revisão de projeto),
  congela-se o conjunto das revisões vigentes: "Nebula, fim da fase II". Dá
  para abrir o projeto como estava naquele dia.
- **Relações.** Pai e filho (como hoje), "verifica" (teste → requisito),
  "evidencia" (mídia → registro), "substitui" e "deriva de" (externo →
  interno). São elas que alimentam o impacto das OMs.

## 11. O primeiro contato

Quase ninguém na equipe usou PLM. A interface precisa ensinar sem palestrar:

- **A língua da casa.** Na tela, "vigente", "proposta", "ordem de mudança",
  "aviso de mudança", "tomar ciência". Siglas do mercado (ECO, ECR) só no
  glossário e nas dicas.
- **Três ideias no início**, num cartão que some depois de lido, e um tour de
  cinco minutos com os dados da própria pessoa, no estilo do tour do SOMA.
- **O próximo passo sempre visível.** Em cada objeto, uma frase diz em que pé
  está e o que falta ("Faltam duas aprovações: Qualidade e comitê.").
- **Assistentes, não formulários.** Pedido de mudança em quatro etapas curtas,
  com perguntas fechadas.
- **Erro que ensina.** "Este documento está vigente e não pode ser editado.
  Para mudar, abra um pedido de mudança." com o botão que faz isso.
- **Glossário de bolso** a um clique, com a sigla em inglês para quem quiser
  ler mais. Ver [GLOSSARIO.md](GLOSSARIO.md).

## 12. Níveis de maturidade

Começamos pelo básico e só subimos de nível quando o anterior virou hábito.

| Nível | Nome | O que liga | Pronto quando |
|---|---|---|---|
| 0 | **Hoje** | Drive CTA e SOMA › Arquivos | (ponto de partida) |
| 1 | **Acervo único** | As cinco naturezas, códigos, estados, busca, trilha de auditoria, exportação carimbada com QR | Ninguém mais procura documento oficial no Drive; toda cópia baixada se confere |
| 2 | **Mudança controlada** | PM, OM com ramo, ritos, impacto, aprovação, aviso e ciência, carimbo de substituído, cópias controladas | Nenhum documento vigente mudou fora de uma OM em 3 meses |
| 3 | **Qualidade** | RNC, CAPA, desvios, revisão periódica, prazos de guarda, indicadores, treinamento disparado pela OM | Toda RNC tem decisão e toda CAPA tem verificação de eficácia |
| 4 | **Produto** | Itens do Cascadia: peças, estrutura (BOM), firmware, requisitos, riscos e testes ligados; DHF e rastreabilidade montados sozinhos; linhas de base | O DHF de um projeto sai do Docs sem montagem manual |
| 5 | **Regulatório** | Assinatura eletrônica com significado, validação do próprio sistema, pacote de submissão | Um projeto pronto para conversar com a ANVISA |

O piloto sugerido: o nível 1 inteiro no espaço institucional e o nível 2
num projeto só (Nebula), antes de abrir para todos.

## 13. Normas e boas práticas que inspiram

O Docs não certifica nada. Ele ajuda a praticar desde cedo o que estas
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
  controlado e entra em toda OM que toca segurança.
- **IEC 62304**, ciclo de vida de software de dispositivo médico: gestão de
  configuração e resolução de problemas, para o firmware no nível 4.
- **ISO 10007:2017**, gestão de configuração: linhas de base e controle de
  mudanças.
- **ISO 9001:2015, 7.5**, informação documentada, para o que não é produto.
- **ALCOA+**, integridade de dados.
- **LGPD** (Lei nº 13.709/2018) e **Resolução CNS 466/2012**, para dados
  pessoais, imagens de pessoas e dados de pesquisa.

## 14. Fora do escopo, por ora

- Edição simultânea de texto: escrever continua no Google Docs, no Word ou no
  próprio SOMA (registros com formulário). O Docs guarda, controla e conta a
  história.
- Compras, estoque e financeiro.
- Os itens de produto (peças, BOM, firmware) até o nível 4.

## 15. Decisões que dependem da equipe

1. **Hospedagem** do Docs (o Cascadia precisa de um servidor Node e de
   PostgreSQL 18). Ver [ARQUITETURA.md](ARQUITETURA.md).
2. **Quem é a Qualidade** e quem forma o comitê de mudanças.
3. **Nomes**: PM e OM, ou as siglas do mercado (ECR, ECO) também na tela?
4. **Piloto**: Nebula, ou outro projeto?
5. **Prazos de guarda** por série de registro.
6. **Fork público ou privado** do Cascadia (licença AGPL).
