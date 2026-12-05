# NRO Docs

> Rascunho 1, dezembro de 2026. A base do conceito, os primeiros desenhos e
> as primeiras telas funcionando do **Docs**, o lugar único da informação
> digital da NeuroDynamics: documentos oficiais, documentos não controlados,
> registros, fotos e referências externas, com mudança controlada, qualidade
> e cópias carimbadas.

## O que tem aqui

| Arquivo | Para quê | Tempo de leitura |
|---|---|---|
| [CONCEITO.md](CONCEITO.md) | O que é o Docs: as cinco naturezas, código e estado, ciclos de vida, mudanças, exportação e carimbo, qualidade, papéis, níveis de maturidade e as decisões em aberto | 20 min; "Em dois minutos" basta para começar |
| [ARQUITETURA.md](ARQUITETURA.md) | Como usar o [Cascadia PLM](https://github.com/Cascadia-PLM/Cascadia-App) como estrutura: três opções, a recomendada, riscos e próximos passos | 10 min |
| [GLOSSARIO.md](GLOSSARIO.md) | As palavras novas que aparecem na tela, uma linha cada | Para consultar |
| [web/](web/README.md) | As telas funcionando no navegador, com a história fictícia: rode e use | 10 min de roteiro |

## O canvas: fluxos e primeiras telas

Os rascunhos visuais estão num canvas, privado até ser compartilhado:
<https://claude.ai/artifact/XrxeVLTVqExz4qQYTTNR6W>

| Página | O que mostra |
|---|---|
| **Conceito** | A capa em dois minutos, as cinco naturezas e os níveis de maturidade, do 0 ao 5 |
| **Fluxos** | O mapa da informação, os ciclos de vida, o fluxo da mudança (pedido, ordem e aviso), a linha vigente e os ramos, a exportação com carimbo e validação |
| **Telas** | Início, acervo, documento, novo pedido de mudança, ordem de mudança, cópia carimbada, qualidade, projeto (arquivo de projeto), mídia e o celular tomando ciência |

As telas marcadas como interativas respondem a cliques no modo Play: o
pedido anda pelas quatro etapas e sugere o rito, a ordem pode ser aprovada
ou devolvida com assinatura, e o carimbo da cópia muda com a revisão e a
finalidade.

As telas contam uma história só, com **dados fictícios**: na bancada 2 do
Nebula, um estímulo disparou sem intenção detectada (RNC-0012); a ação
corretiva (CAPA-0005) pediu uma mudança (PM-0117), que corre na ordem
OM-0042 sobre a USRS, a matriz de riscos e o plano de validação. As pessoas
das telas são inventadas.

## As telas funcionando

A pasta [web](web/README.md) tem a interface do Docs em React, com o
sistema de design de produção da marca. Ela roda sobre uma API simulada no
navegador, com a mesma história do canvas, e já tem o adaptador do
Cascadia, ainda parcial.

```bash
cd web && npm install && npm run dev
```

Abre em <http://localhost:5180>. Dá para pedir uma mudança, aprovar e
liberar a OM-0042 trocando de pessoa, baixar uma cópia carimbada em PDF e
conferir a cópia pelo verificador. O roteiro de dez minutos está no
[README da web](web/README.md#um-roteiro-de-dez-minutos).

## Como ler

1. CONCEITO, "Em dois minutos".
2. Canvas, página Fluxos: "Fluxo da mudança" e "Linha vigente e ramos".
3. Canvas, página Telas, nesta ordem: Início, Documento, Novo pedido, Ordem,
   Baixar cópia carimbada.
4. As telas funcionando, pelo roteiro de dez minutos.
5. ARQUITETURA, para a decisão técnica.
6. CONCEITO, seção 15, para o que a equipe precisa decidir.

## O que a equipe decide

Da [seção 15 do conceito](CONCEITO.md#15-decisões-que-dependem-da-equipe):

1. A arquitetura: a opção B, o Cascadia como motor e uma casca NRO, é a
   recomendada.
2. Onde o Docs vai morar (servidor Node e PostgreSQL 18).
3. Quem é a Qualidade e quem forma o comitê de mudanças.
4. Os nomes na tela: PM e OM, ou também ECR e ECO.
5. O piloto: nível 1 no espaço institucional e nível 2 só no Nebula?
6. Os prazos de guarda de cada série de registro.
7. O fork do Cascadia, público ou privado (licença AGPL-3.0).
