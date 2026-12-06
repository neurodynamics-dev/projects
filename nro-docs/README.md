# NRO Docs

> Rascunho 2, dezembro de 2026. Conceito, desenhos e telas em funcionamento
> do **Docs**, o repositório único da informação digital da NeuroDynamics:
> documentos controlados, documentos não controlados, registros, mídia e
> documentos externos, com mudança controlada, qualidade e cópias
> verificáveis.

## Conteúdo

| Arquivo | Conteúdo | Leitura |
|---|---|---|
| [CONCEITO.md](CONCEITO.md) | Cinco naturezas, código e estado, ciclos de vida, Change Request e Change Order, branch, check-out e lock, exportação no modelo do gerador, mídia por pasta com termo de imagem por pessoa, qualidade, funções, níveis de maturidade e decisões | 20 min; o Resumo basta para começar |
| [ARQUITETURA.md](ARQUITETURA.md) | O [Cascadia PLM](https://github.com/Cascadia-PLM/Cascadia-App) como estrutura: três opções, a recomendada, riscos e próximos passos | 10 min |
| [GLOSSARIO.md](GLOSSARIO.md) | Termos da tela, com as definições dos ícones de informação | Consulta |
| [web/](web/README.md) | Telas em funcionamento no navegador, com a história fictícia | 10 min de roteiro |

## A história da demonstração

Dados fictícios: na bancada 2 do Nebula, um estímulo disparou sem intenção
detectada (NCR-0012); a ação corretiva (CAPA-0005) originou o Change Request
CR-0117, que corre na Change Order CO-0042 sobre a USRS, a matriz de riscos e
o plano de validação. As pessoas são inventadas.

## As telas em funcionamento

A pasta [web](web/README.md) tem a interface do Docs em React, com o sistema
de design de produção da marca, sobre uma API simulada no navegador. O
adaptador do Cascadia existe, ainda parcial.

```bash
cd web && npm install && npm run dev
```

Endereço: <http://localhost:5180>. O [roteiro](web/README.md#roteiro) cobre o
Change Request, a aprovação e o release da CO-0042 com troca de pessoa, o
check-out, o check-in e o lock do branch, a cópia em PDF no modelo do gerador
com validação pelo código verificador, a pasta de mídia (evento, sessão de
fotos, gravação) e o cadastro de autorizações de uso de imagem, um termo
por pessoa.

## O canvas da primeira rodada

Os rascunhos visuais da primeira rodada estão num canvas, privado até ser
compartilhado: <https://claude.ai/artifact/XrxeVLTVqExz4qQYTTNR6W>. O canvas
usa os termos da primeira rodada (pedido, ordem e rito, linha vigente e
ramos); a referência atual de termos e telas é a pasta [web](web/README.md).

| Página | Conteúdo |
|---|---|
| **Conceito** | Capa, as cinco naturezas e os níveis de maturidade, do 0 ao 5 |
| **Fluxos** | Mapa da informação, ciclos de vida, fluxo da mudança, linha principal e branches, exportação com carimbo e validação |
| **Telas** | Início, acervo, documento, novo Change Request, Change Order, cópia carimbada, qualidade, projeto (arquivo de projeto), mídia e registro de ciência no celular |

## Ordem de leitura

1. CONCEITO, Resumo.
2. As telas em funcionamento, pelo roteiro.
3. GLOSSARIO, para os termos.
4. ARQUITETURA, para a decisão técnica.
5. CONCEITO, seção 15, para as decisões em aberto.

## Decisões

Em aberto, da [seção 15 do conceito](CONCEITO.md#15-decisões):

1. A arquitetura: a opção B, o Cascadia como motor e uma casca NRO, é a
   recomendada.
2. Hospedagem do Docs (servidor Node e PostgreSQL 18).
3. Quem é a Qualidade e quem forma o CCB.
4. O piloto: nível 1 no espaço institucional e nível 2 só no Nebula?
5. Os prazos de guarda de cada série de registro.
6. O fork do Cascadia, público ou privado (licença AGPL-3.0).

Decididas: termos do PLM em inglês na tela; documentos no modelo do gerador
DocNRO; check-out, check-in e lock no branch da Change Order; mídia por pasta
de qualquer captação, com termo de autorização de uso de imagem por pessoa,
para divulgação em geral e válido 5 anos em qualquer pasta.
