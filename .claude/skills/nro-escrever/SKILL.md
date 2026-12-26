---
name: nro-escrever
description: Use ao escrever ou revisar qualquer texto que a pessoa lê num sistema da NeuroDynamics, como título, botão, ajuda, erro, estado vazio, aviso, e-mail automático ou notificação. Traz o vocabulário da equipe e pares certo e errado.
---

<!-- Cópia de neurodynamics-dev/brand/.claude/skills/nro-escrever/SKILL.md. Mude lá e rode node scripts/levar-skills.mjs. -->

# Escrever na interface

A referência é `fundamentos/redacao/`, no repositório `brand`. Aqui está o que mais se usa.

## As regras

1. **O fato primeiro.** Quem faz, o que houve, até quando.
2. **Botão é verbo e objeto:** "Conceder acesso". O aviso repete as palavras: "Acesso concedido".
3. **Erro diz o que houve e o que fazer.**
4. **Vazio diz o que vai aparecer ali** e oferece o próximo passo.
5. **Frase normal:** só a primeira letra maiúscula. Sem emoji, sem exclamação, sem reticências.
6. **Um nome para cada coisa**, do botão ao e-mail.
7. Número brasileiro: 1.284; 0,94; 15 de outubro de 2026; 14:30. Código e protocolo não quebram a linha.

Sem travessão no meio da frase, ponto médio entre itens ou seta no fim do link: use vírgula, dois-pontos ou duas frases.

## Certo e errado

| Errado | Certo |
|---|---|
| Submeter nova revisão | Enviar nova revisão |
| ✔ Membros importados. | Membros importados. O quadro tem 48 registros. |
| Abrir ticket → | Pedir acesso |
| Clique em "Criar no Meet": o Google abre uma sala nova. | "Criar no Meet" abre uma sala nova. Copie o endereço aqui. |
| Algo deu errado! Tente novamente. | Não foi possível salvar: informe o título. |
| Você ainda não possui atividades. | Nenhuma atividade aberta. |
| Tem certeza? Botões "Sim" e "Não" | Excluir o aviso? Ele sai da tela de todos. Botões "Excluir" e "Cancelar" |

## Vocabulário

| Em vez de | Escreva |
|---|---|
| ticket, chamado | pedido |
| submeter | enviar |
| onboarding, offboarding | entrada, saída |
| usuário | pessoa, ou o nome dela |
| deletar | excluir |
| saiba mais | o que a pessoa vai ver: "Ver os prazos" |

A lista que o auditor usa está em `scripts/auditoria/regras.json`. Palavra nova entra lá e aqui.

## Antes de entregar

Leia em voz alta. Alguém que entrou hoje entende sem perguntar? Tire tudo que não muda o que ela faz em seguida.
