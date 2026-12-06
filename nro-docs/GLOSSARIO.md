# Glossário do Docs

Os termos da tela, em ordem alfabética, com as definições dos ícones de
informação. Termos do PLM em inglês, como no mercado, conforme a diretriz de
linguagem do SOMA.

## Termos

| Na tela | Definição |
|---|---|
| **Acervo** | Itens da NeuroDynamics em cinco naturezas: documento controlado, registro, documento não controlado, mídia e documento externo |
| **Análise de impacto** | Efeito da mudança em segurança, produto, requisito regulatório, documentos relacionados, cópias controladas e treinamento |
| **Assinatura eletrônica** | Confirmação por senha do SOMA, com registro de nome, data, hora e significado |
| **Autorizações de imagem** | Cadastro dos termos de autorização de uso de imagem, um por pessoa: busca, situação, registro da assinatura, revogação e emissão |
| **Aviso de revisão** | Resumo das alterações de uma revisão Released, enviado aos usuários do documento no release (ECN, *engineering change notice*) |
| **Baseline** | Registro das revisões em vigor numa data, para comparação e investigação |
| **Branch** | Linha de trabalho de uma Change Order sobre o item, a partir da revisão Released |
| **CAPA** | Corrective and Preventive Action: ação sobre a causa de uma NCR. Encerramento após a verificação de eficácia |
| **CCB** | Change Control Board: comitê de mudanças. Aprovação final do workflow Critical |
| **Change Order** (`CO`) | Pacote da mudança: itens afetados, origem, análise de impacto, aprovações e release. Um branch por CO (ECO) |
| **Change Request** (`CR`) | Solicitação de mudança. Sem efeito sobre a revisão Released: alteração somente pelo release de uma Change Order (ECR) |
| **Check-in** | Gravação da cópia de trabalho como iteração nova (D.1, D.2...), com nota |
| **Check-out** | Edição exclusiva da cópia de trabalho de um item afetado |
| **Ciclo de vida** | Estados do item e transições permitidas |
| **Ciência** | Registro de leitura de um aviso de revisão, com nome, data e hora |
| **Classe** | Público: leitura por toda a equipe. Controlado: grupo do emissor, equipe do projeto, grupo revisor e grupos de leitura. Confidencial: somente grupos de leitura e grupo revisor, com o nome de quem baixou em marca d'água |
| **Código** | Identidade do item: `NRO-PRO-004-2` (emissor, série e exemplar), conforme a NRO-PUB-002 |
| **Código de controle** | Os oito primeiros caracteres (hexadecimais) do SHA-256 do conteúdo emitido. Confirma que o conteúdo impresso é o registrado na emissão |
| **Código verificador** | Doze caracteres em três grupos de quatro (alfabeto de Crockford, sem I, L, O e U), impressos na legenda de autenticação, para consulta em `auth.neurodynamics.dev` |
| **Cópia controlada** | Cópia física numerada, num local definido. Recolhimento obrigatório no release da revisão seguinte |
| **Cópia de trabalho** | Versão do item em edição no branch de uma Change Order. Sem validade até o release |
| **Deviation** (`DEV`) | Autorização temporária para execução diferente da revisão Released, por prazo ou quantidade definidos, sem alteração do documento |
| **Documento controlado** | Define como se executa uma atividade. Alteração somente por Change Order; cada release consome uma letra de revisão |
| **Documento externo** | Norma, regulamento ou manual de terceiros adotado pela NeuroDynamics. Controle da edição em uso |
| **Documento não controlado** | Material de trabalho e de consulta. Alteração livre, com versões automáticas |
| **Emissão** | Cópia do arquivo do cofre com a legenda de autenticação do modelo NRO-PUB-002 em todas as folhas. Registrada no histórico do item |
| **Espaço** | Projeto ou departamento: a fronteira de permissão do acervo |
| **Iteração** | Cada check-in da cópia de trabalho (D.1, D.2...). A letra de revisão só é consumida no release |
| **Legenda de autenticação** | Rodapé de toda folha emitida: QR Code, certidão da emissão, código verificador e código de controle |
| **Lock** | Branch da Change Order fechado para check-out. Automático na submissão (In Review, In Approval) ou pela Qualidade |
| **Marca diagonal** | Marca das cópias sem validade para execução: PROPOSED, DRAFT, SUPERSEDED, OBSOLETE, NOT APPROVED, VOID ou WITHDRAWN |
| **Mídia** | Foto, vídeo ou modelo 3D. Substituição em vez de edição. Com pessoas identificáveis, uso condicionado à autorização de uso de imagem |
| **Natureza** | Tipo do item. Define o ciclo de vida, a aprovação e a emissão de cópias |
| **Nonconformance** (`NCR`) | Registro de resultado, produto ou processo fora do especificado. Análise de causa; CAPA quando a causa exige |
| **Owner** | Responsável pelo documento e pela Change Order |
| **Pasta de mídia** (`PAS`) | Fotos e vídeos de um evento, de uma sessão de fotos, de uma gravação ou de outra captação, em `Mídia/AAAA/AAAA-MM-DD Nome` no OneDrive, com os arquivos nomeados `Nome AAAA-MM-DD NNN` |
| **Pessoa identificável** | Pessoa reconhecível na imagem pelo rosto, pela voz, pelo nome ou por outro traço. Uso da imagem condicionado a termo em vigor da pessoa |
| **Proposed** | Revisão proposta numa Change Order aberta, na cópia de trabalho do branch. Sem letra consumida até o release |
| **Qualidade** | Conformidade com o procedimento de controle de mudanças (NRO-PUB-005); release |
| **Registro** | Evidência de uma atividade executada. Imutável depois de aprovado; correção por outro registro ligado |
| **Release** | Fusão do branch na linha principal: a letra nova passa a Released e a anterior a Superseded. Pela Qualidade, com todas as aprovações |
| **Reviewer** | Revisor técnico. Parecer sobre o conteúdo antes das aprovações |
| **Revisão** | Letra (A, B, C...) de cada release de um documento controlado. Depois de Z, AA |
| **Revisão periódica** | Confirmação do conteúdo pelo Owner a cada 24 meses, ou Change Request |
| **Revogação** | Registro do pedido da pessoa retratada de encerrar a autorização de uso de imagem (LGPD, art. 8º, § 5º). Uso bloqueado em todas as pastas a partir do registro; usos anteriores preservados |
| **Série** | Sequência de documentos de um emissor, como `NRO-PRO-004`, com o seu template |
| **Tag** | Palavra-chave de busca, por arquivo ou por grupo de arquivos |
| **Termo de autorização de uso de imagem** | Registro controlado da série NRO-MKT-006, um por pessoa, com código verificador e código de controle. Divulgação em geral, sem vínculo com pasta, evento ou situação. Validade de 5 anos a contar da assinatura, em qualquer pasta |
| **Triage** | Avaliação do Change Request pela Qualidade e pelo Owner do item, com confirmação do workflow |
| **Undo check-out** | Descarte da edição da cópia de trabalho; forçado pela Qualidade quando necessário |
| **Unlock** | Reabertura do branch para check-out: na devolução da Change Order ou pela Qualidade |
| **Validação** | Confirmação da origem de uma cópia ou de um termo emitido pelo Docs, pelo código verificador e pelo código de controle. Situação da data da consulta |
| **Via em branco** | Folha do termo emitida sem nome, para pessoa não listada. Nome da pessoa no registro da assinatura |
| **Workflow** | Peso do processo de uma Change Order: Editorial, Standard ou Critical |

## Estados

| Objeto | Estados |
|---|---|
| Documento controlado | Draft, In Review, Released, Superseded, Obsolete |
| Registro | In Work, In Review, Approved, Void |
| Documento não controlado e mídia | Active, Archived |
| Documento externo | In Use, Superseded, Withdrawn |
| Change Request | Triage, Accepted, Rejected, Merged |
| Change Order | Draft, In Review, In Approval, Released, Cancelled |
| Nonconformance | Open, Investigation, Action, Closed |
| CAPA | In Progress, Effectiveness Check, Effective |
| Direitos de imagem da pasta de mídia | Sem pessoas, Autorizado, Autorização pendente |
| Termo de autorização de uso de imagem | Aguardando assinatura, Autorização válida, Autorização a vencer (90 dias ou menos), Autorização vencida, Autorização revogada |
| Direitos de imagem da mídia catalogada | Sem pessoas, Autorização válida, Autorização a vencer, Sem autorização |

## Workflows

| Workflow | Definição |
|---|---|
| **Editorial** | Alteração somente de forma. Aprovação do Owner; release pela Qualidade, sem aviso de revisão |
| **Standard** | Alteração de conteúdo dentro de uma equipe. Parecer do Reviewer; aprovação do Owner e da Qualidade |
| **Critical** | Alteração com efeito em segurança, produto, requisito regulatório ou outras equipes. Parecer do Reviewer; aprovação do Owner, da Qualidade e do CCB; análise de impacto completa |
