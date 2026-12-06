# NRO Docs, a interface

As telas do Docs em funcionamento no navegador: acervo, documento, Change
Request e Change Order, check-out, check-in e lock, cópia carimbada com
verificador, validação, qualidade, projeto, pastas de mídia (evento, sessão
de fotos, gravação) com termo de imagem por pessoa e avisos de revisão. É a casca NRO da [ARQUITETURA.md](../ARQUITETURA.md)
(opção B). A execução atual usa uma API simulada no próprio navegador, com
a mesma história fictícia do canvas. O adaptador do Cascadia existe, ainda
parcial.

## Execução

Requisito: Node 22 ou posterior.

```bash
npm install
```

```bash
npm run dev
```

Endereço: <http://localhost:5180>. Outros comandos:

| Comando | Função |
|---|---|
| `npm test` | Testes das regras e da API simulada (Vitest) |
| `npm run typecheck` | Verificação de tipos (TypeScript estrito) |
| `npm run build` | Verificação de tipos e geração de `dist/` |
| `npm run ds` | Cópia do sistema de design de produção do repositório `brand` para `public/ds` (requer o `brand` ao lado deste repositório) |

`public/ds` é gerado: sem edição manual. O que é exclusivo do Docs fica em
`src/estilos/app.css`, com os tokens do sistema. Duas correções do sistema
de design ficam ali até a inclusão no repositório `brand`:

- no celular, `body.lt-recolhida` devolvia a largura do trilho do menu e
  deslocava a página;
- as barras (`.barra .fill`) usam `--green2`, sem definição em nenhum
  token. O `.avx` usa `--teal`, também sem definição, mas herda a cor do
  texto sem prejuízo.

## Linguagem

As telas seguem o PADROES §9 do SOMA:

- **Registro impessoal e técnico.** Sem slogans, sem descrição de tela,
  sem tratamento próximo. Estado vazio em uma linha ("Nenhuma pasta de
  mídia.").
- **Definições no ícone de informação** (`src/ui/dica.tsx`), ao lado do
  termo. A instrução entra no ícone somente quando nenhuma definição
  resolve; em último caso, em forma de pergunta.
- **Termos do PLM em inglês**: Change Request, Change Order, Deviation,
  Nonconformance, Corrective action, Owner, Reviewer, CCB, Triage,
  workflow (Critical, Standard, Editorial), Draft, In Review, In Approval,
  Released, Superseded, Release, Check-out, Check-in, Undo check-out,
  Lock, Unlock, branch e iteração.
- **Mensagens de validação** no formato "Campo obrigatório." ou "Campo:
  mínimo de N caracteres.".

## Documentos no modelo do gerador

Todo PDF emitido segue o modelo NRO-PUB-002, como o gerador DocNRO do SOMA
o desenha (`membro/doc-nro.js`):

- `src/exportacao/docnro.ts`: o gerador, portado do jsPDF para o pdf-lib,
  com as mesmas medidas, cores, tamanhos e textos fixos. Alteração no
  `doc-nro.js` exige a mesma alteração aqui.
- `src/exportacao/carimbarPdf.ts`: o carimbo dos arquivos do cofre. Em
  toda folha, a legenda de autenticação no lugar do rodapé (QR, certidão
  da emissão, código verificador e código de controle), a nota da classe
  e a paginação; marca diagonal quando a revisão não está em vigor
  (PROPOSED, SUPERSEDED, DRAFT, NOT APPROVED, VOID, WITHDRAWN); mosaico
  com o nome de quem baixou nos confidenciais; folha de controle antes do
  documento, quando pedida.
- `src/exportacao/termoImagem.ts`: o termo de autorização de uso de
  imagem (série NRO-MKT-006), um registro por pessoa e uma folha por
  registro, cada uma com o seu código verificador.
- `src/exportacao/texto.ts`: o nome dos arquivos ("NRO-XXX-000 TÍTULO
  REV. B.pdf") e o conjunto de caracteres da Helvetica do PDF.
- `src/ui/VisorPdf.tsx`: a prévia desenha as folhas do próprio arquivo
  emitido (pdf.js, carregado sob demanda).

## Check-out, check-in e lock

Regras em `src/dominio/edicao.ts`, no modelo do Cascadia:

- cada Change Order tem um branch, com uma cópia de trabalho de cada item
  afetado;
- **Check-out** reserva a cópia de trabalho para uma pessoa; **Check-in**
  grava uma iteração nova (C.1, C.2...), com nota obrigatória; **Undo
  check-out** descarta a edição (pela própria pessoa ou, forçado, pela
  Qualidade);
- **Lock** fecha o branch inteiro: automático na submissão da CO, manual
  pela Qualidade (com motivo). **Unlock** na devolução da CO ou pela
  Qualidade. Lock manual somente sem check-out aberto;
- a revisão Released é somente leitura.

Visualizações em `src/ui/grafos.tsx`, em SVG próprio: grafo de revisões e
branches (linha principal com os releases, um branch por CO com as
iterações, o check-out e o lock), ciclo de vida com o estado atual e
workflow da Change Order e do Change Request.

## Mídia por pasta e termo de imagem por pessoa

Regras em `src/dominio/midia.ts`; telas em `src/telas/Midia.tsx`.

1. **Nova pasta**: tipo (evento, sessão de fotos, gravação de vídeo ou
   outro), nome, data (até 365 dias à frente), local e espaço. Código
   `PAS-AAAA-NNNN`.
2. **Direitos de imagem**: "Pessoas identificáveis nas imagens?" (Sim ou
   Não) e a declaração de direitos, obrigatória para abrir a pasta. Com
   pessoas identificáveis, a lista de nomes, um por linha, com a situação
   de cada pessoa no cadastro de autorizações enquanto se digita.
3. **Termo de autorização de uso de imagem**: um registro controlado da
   série NRO-MKT-006 por pessoa, para divulgação em geral, sem vínculo com
   pasta, evento ou situação. Vale 5 anos a contar da assinatura, em
   qualquer pasta. A pasta emite termo só para quem não tem termo ou tem o
   termo vencido: uma folha por registro, num PDF só, mais as vias em
   branco pedidas (nome da pessoa no registro da assinatura).
4. **Upload** de fotos e vídeos. Cada arquivo recebe o nome
   `Nome AAAA-MM-DD NNN.ext`, com a sequência continuada entre envios, e
   vai para `Mídia/AAAA/AAAA-MM-DD Nome` no OneDrive. Caracteres não
   aceitos pelo OneDrive (`" * : < > ? / \ |`) são removidos.
5. **Tags** por arquivo ou por grupo de arquivos selecionados, com filtro.
6. **Situação da pasta**, calculada pelo cadastro: "Autorizado" quando
   todas as pessoas listadas têm termo em vigor; senão, "Autorização
   pendente" (uso e envio externo bloqueados), com o nome de quem falta.
   Inclusão e remoção de pessoas na própria pasta.
7. **Autorizações de imagem** (`/midia/autorizacoes`): o cadastro dos
   termos, com busca por pessoa ou código, filtro por situação (aguardando
   assinatura, válida, a vencer, vencida, revogada), registro da
   assinatura, revogação a pedido da pessoa (LGPD, art. 8º, § 5º) e
   emissão de termos sem pasta. Termo a vencer: renovação a partir de 90
   dias do vencimento.

Nome digitado com caixa, acento ou espaço diferente encontra a pessoa no
cadastro ("marcos  vieira" é Marcos Vieira), e o registro usa a grafia do
cadastro.

## A demonstração

Dados fictícios: pessoas, documentos, ordens e números.

- **Data da história**: sexta-feira, 04/12/2026, a partir das 09:10. O
  relógio avança enquanto a aba está aberta.
- **Três pessoas.** A faixa do topo indica a pessoa da sessão; "Trocar
  pessoa" mostra as mesmas telas com outra:
  - Carla Mendes, supervisora do Nebula, Owner da CO-0042 e da USRS;
  - Ana Ribeiro, da Qualidade: aprovação, devolução, release, lock e
    cópias controladas;
  - Elisa Rocha, do CCB, última aprovação do workflow Critical.
- **Persistência** no navegador (`localStorage`). Para o estado inicial:
  "Trocar pessoa", "Restaurar dados".
- **Senha do SOMA** nas assinaturas: qualquer senha com quatro caracteres
  ou mais.

### Roteiro

1. Carla, **Início**: pendências, itens em acompanhamento e alterações dos
   últimos 7 dias.
2. **Acervo**, **NRO-PRO-004-2** (USRS do Nebula): Rev. C Released, Rev. D
   proposta na CO-0042; grafo de revisões e branches.
3. **CO-0042**: workflow, itens afetados, origem, análise de impacto e
   assinaturas. "Trocar para Ana", no cartão de assinaturas, troca para a
   próxima pessoa que assina.
4. Ana **aprova** pela Qualidade; Elisa, pelo CCB; Ana faz o **Release**:
   Rev. D Released, Rev. C Superseded, cópia controlada anterior na lista de
   recolhimento e aviso de revisão para os usuários do documento.
5. USRS, **Baixar cópia**, "Cópia controlada", com o local: PDF no modelo
   do gerador, com a folha de controle. Validação pelo código verificador.
6. Revisão proposta como cópia controlada: bloqueio com o motivo.
7. **CO-0044**, como Carla: Check-out e Check-in de NRO-PRO-021-2. Como
   Ana: Undo check-out forçado em NRO-PRO-016, Lock e Unlock do branch.
8. **Novo Change Request**: quatro etapas, workflow sugerido pelas
   respostas de impacto, submissão para Triage.
9. **Mídia**, "Nova pasta" do tipo sessão de fotos: lista de pessoas com a
   situação de cada uma no cadastro, termo só para quem não tem, upload com
   os nomes novos e tags. Em **Autorizações de imagem**: registro da
   assinatura, revogação e emissão de termos.
10. Carla, **Avisos**: registro de ciência da revisão nova.

## Organização do código

| Pasta | Conteúdo |
|---|---|
| `src/dominio` | Regras, sem tela: tipos, códigos e letras de revisão, estados por natureza, workflow sugerido, carimbo da cópia, leitura da Change Order, check-out e lock, pastas de mídia. A API simulada usa as mesmas regras das telas |
| `src/api` | Contrato `DocsApi` e consultas (TanStack Query). `simulada/` guarda a história e o cofre de arquivos; `cascadia/` é o adaptador do motor |
| `src/exportacao` | Gerador DocNRO, carimbo dos PDFs, termo de autorização de uso de imagem e nomes de arquivo |
| `src/casca` | Menu lateral, gaveta do celular, busca rápida (tecla `/`) e troca de pessoa |
| `src/telas` | Uma tela por arquivo; `edicao.tsx` reúne check-out, check-in e lock |
| `src/ui` | Peças do sistema de design em React (cartão, pill de estado, SectionNav, Segmented, FilterBar, diálogo, toast, seleção), Dica, VisorPdf e grafos |
| `src/testes` | Testes das regras e da API simulada (Vitest) |

A API simulada passa por `comoHttp` (`src/api/simulada/SimuladaApi.ts`):
cada resposta é uma cópia (`structuredClone`), como numa resposta HTTP. Sem
isso, a tela recebia o próprio objeto alterado, e o cache do TanStack Query
não percebia a mudança.

Rotas em `src/rotas.tsx`: `/`, `/acervo`, `/acervo/:codigo`,
`/acervo/:codigo/copia`, `/mudancas/pedidos`, `/mudancas/pedidos/novo`,
`/mudancas/ordens`, `/mudancas/ordens/:codigo`, `/qualidade`,
`/projetos/:id`, `/midia`, `/midia/nova`, `/midia/autorizacoes`,
`/midia/:id`, `/avisos` e
`/validar/:verificador`. Deviations, séries e espaços, e pessoas e funções
têm uma página provisória.

## Com o Cascadia

```bash
VITE_DOCS_API=cascadia VITE_CASCADIA_URL=https://cascadia.exemplo VITE_CASCADIA_DESIGN=<id-do-design> npm run dev
```

O adaptador (`src/api/cascadia/CascadiaApi.ts`) foi escrito a partir da
documentação pública da API v1, sem código do Cascadia, e ainda não foi
executado contra um servidor real.

| Implementado | Resposta "não implementado" |
|---|---|
| Sessão, pessoas e espaços (designs) | Início, Change Requests e avisos com ciência |
| Acervo, busca e detalhe do item | Cópia carimbada, validação e recolhimento de cópias |
| Change Orders: leitura, aprovação, devolução e release | Painel da Qualidade e arquivo de projeto |
| | Pastas de mídia, upload para o OneDrive e autorizações de imagem |

O que responde "não implementado" depende do módulo `cascadia-nro`, a etapa
1 da ARQUITETURA.md: naturezas novas, carimbo e verificador no servidor,
avisos, assinatura com senha e a integração com o OneDrive (Microsoft
Graph).

## Diferenças em relação ao Docs em produção

- **Carimbo e termo gerados no navegador**, somente na demonstração. Em
  produção, a emissão é do servidor, que guarda o hash de cada cópia.
- **Validação** em `auth.neurodynamics.dev/v/<verificador>`, sem login.
  Na demonstração, rota `/validar/<verificador>`, dentro do app.
- **Arquivos do cofre de demonstração**: o PDF baixado tem uma folha de
  conteúdo, não as folhas do documento enviado.
- **Upload de mídia sem envio**: os arquivos ficam no navegador (nome,
  tamanho e miniatura). O caminho no OneDrive é o mesmo que o servidor
  usará.
- **Menu no celular** em gaveta, padrão do sistema de design.
