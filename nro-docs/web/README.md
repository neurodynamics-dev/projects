# NRO Docs, a interface

As telas do Docs funcionando no navegador: acervo, documento, pedido e
ordem de mudança, cópia carimbada com verificador, validação, qualidade,
projeto, mídia e avisos de revisão. É a casca NRO da
[ARQUITETURA.md](../ARQUITETURA.md) (opção B). Hoje ela roda sobre uma API
simulada no próprio navegador, com a mesma história fictícia do canvas. O
adaptador do Cascadia já existe, mas ainda é parcial.

## Rodar

Precisa do Node 22 ou mais novo.

```bash
npm install
```

```bash
npm run dev
```

Abre em <http://localhost:5180>. Outros comandos:

| Comando | O que faz |
|---|---|
| `npm test` | Testes das regras: códigos, rito, carimbo, ordem de mudança e a API simulada |
| `npm run typecheck` | Confere os tipos (TypeScript estrito) |
| `npm run build` | Confere os tipos e gera `dist/` para publicar |
| `npm run ds` | Copia de novo o sistema de design de produção do repositório `brand` para `public/ds` (precisa do `brand` ao lado deste repositório) |

`public/ds` é gerado: não edite à mão. O que é só do Docs fica em
`src/estilos/app.css`, montado com os tokens do sistema. Duas correções do
sistema de design moram ali até chegarem ao repositório `brand`:

- no celular, `body.lt-recolhida` devolvia a largura do trilho do menu e
  empurrava a página;
- as barras (`.barra .fill`) pintam com `--green2`, que nenhum token
  define. O `.avx` usa `--teal`, que também falta, mas herda a cor do
  texto e fica bem assim.

## A demonstração

Tudo o que aparece é fictício: pessoas, documentos, ordens e números.

- **O dia da história** é sexta-feira, 04/12/2026, a partir das 09:10. O
  relógio anda a partir daí enquanto a aba está aberta.
- **Três pessoas** contam a história. A faixa do topo diz quem você é, e
  "Trocar de pessoa" mostra as mesmas telas pelos olhos de outra:
  - Carla Mendes, supervisora do Nebula, dona da OM-0042 e da USRS;
  - Ana Ribeiro, da Qualidade, que aprova, devolve, libera e cuida das
    cópias;
  - Elisa Rocha, do comitê de mudanças, a última aprovação do rito
    crítico.
- **O que você faz fica salvo** neste navegador (`localStorage`). Para
  voltar ao começo, abra "Trocar de pessoa" e escolha "Recomeçar a
  história".
- **A senha do SOMA** pedida nas assinaturas é qualquer senha com quatro
  caracteres ou mais.

### Um roteiro de dez minutos

1. Como Carla, no **Início**: o que é a sua vez, o que você acompanha e o
   que mudou na semana.
2. **Acervo**, depois **NRO-PRO-004-2** (a USRS do Nebula): a Rev. C vale,
   e a Rev. D está proposta na OM-0042.
3. **OM-0042**: o que muda, por quê, o impacto e quem assina. O botão "Ver
   como Ana", nas assinaturas, troca para a próxima pessoa que assina.
4. Como Ana, **aprove** pela Qualidade. Troque para Elisa e aprove pelo
   comitê. Volte para Ana e **libere**: a Rev. D passa a valer, a C fica
   substituída, a cópia controlada antiga entra na lista de recolher e sai
   um aviso para quem usa o documento.
5. Na USRS, **Baixar cópia**: escolha "Cópia controlada", diga o local e
   baixe. O PDF sai carimbado em todas as folhas, com a folha de controle
   antes do documento. Abra a validação pelo verificador.
6. Tente baixar uma proposta como cópia controlada: o Docs explica por que
   não pode.
7. **Pedir mudança**: as quatro etapas do pedido e o rito sugerido pelas
   respostas de impacto.
8. Como Carla, em **Avisos**, tome ciência da revisão nova.

## Como o código está organizado

| Pasta | O que tem |
|---|---|
| `src/dominio` | As regras, sem tela: tipos, códigos e letras de revisão, estados de cada natureza, rito sugerido, carimbo da cópia e leitura da ordem de mudança. A API simulada usa as mesmas regras que a tela |
| `src/api` | O contrato `DocsApi` e as consultas (TanStack Query). `simulada/` guarda a história e o cofre de arquivos; `cascadia/` é o adaptador do motor |
| `src/exportacao` | O carimbo no PDF: faixa de rodapé em todas as folhas, marca diagonal quando a revisão não vale, mosaico com o nome em documento confidencial, QR e folha de controle |
| `src/casca` | Menu lateral, gaveta do celular, busca rápida (tecla `/`) e troca de pessoa |
| `src/telas` | Uma tela por arquivo |
| `src/ui` | Peças do sistema de design em React: cartão, pill de estado, SectionNav, Segmented, FilterBar, diálogo, toast e seleção |
| `src/testes` | Testes das regras e da API simulada (Vitest) |

As rotas são declaradas em `src/rotas.tsx`: `/`, `/acervo`,
`/acervo/:codigo`, `/acervo/:codigo/copia`, `/mudancas/pedidos`,
`/mudancas/pedidos/novo`, `/mudancas/ordens`, `/mudancas/ordens/:codigo`,
`/qualidade`, `/projetos/:id`, `/avisos` e `/validar/:verificador`.
Desvios, séries e espaços, e pessoas e papéis ainda mostram uma página
"em breve" que diz o que vai ter ali.

## Com o Cascadia

```bash
VITE_DOCS_API=cascadia VITE_CASCADIA_URL=https://cascadia.exemplo VITE_CASCADIA_DESIGN=<id-do-design> npm run dev
```

O adaptador (`src/api/cascadia/CascadiaApi.ts`) foi escrito a partir da
documentação pública da API v1, sem código do Cascadia, e ainda não rodou
contra um servidor de verdade.

| Já traduz | Responde "ainda não" |
|---|---|
| Sessão, pessoas e espaços (designs) | Mesa, pedidos de mudança e avisos com ciência |
| Acervo, busca e detalhe do item | Cópia carimbada, validação e recolhimento de cópias |
| Ordens de mudança: ler, aprovar, devolver e liberar | Painel da Qualidade e arquivo de projeto |

O que responde "ainda não" depende do módulo `cascadia-nro`, a etapa 1 da
ARQUITETURA.md. Lá ficam as naturezas novas, o carimbo e o verificador no
servidor, os avisos e a assinatura com senha.

## O que é diferente do Docs de verdade

- **O carimbo é feito no navegador**, só na demonstração. No Docs de
  verdade quem carimba é o servidor, que guarda o hash de cada cópia
  emitida.
- **A validação** mora em `auth.neurodynamics.dev/v/<verificador>` e
  abre sem login. Aqui ela é a rota `/validar/<verificador>`, dentro do
  app.
- **Os arquivos são de demonstração**: o PDF baixado tem uma folha de
  conteúdo, e não as folhas do documento enviado ao cofre.
- **No celular** o menu é uma gaveta, e não a barra inferior do rascunho:
  é o padrão do sistema de design.
