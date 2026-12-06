# Regras Oficiais de Priorização de Chamados

## 1. Objetivo

Este documento estabelece os critérios utilizados para classificar a prioridade dos chamados de suporte técnico.

A classificação deve considerar o impacto causado pelo problema, a abrangência dos usuários afetados, a disponibilidade de alternativas e a urgência para restabelecer o serviço.

A prioridade proposta deve ser justificada com base nas informações disponíveis no chamado e nos critérios definidos neste documento.

## 2. Níveis de prioridade

### 2.1. CRITICA

Deve ser utilizada quando o problema provoca impacto extremamente elevado nas atividades da organização, comprometendo serviços essenciais ou impedindo a continuidade de operações importantes.

Critérios:
- Indisponibilidade total de um sistema ou serviço essencial.
- Impacto generalizado, atingindo grande parte ou toda a organização.
- Bloqueio de atividades essenciais, sem alternativa operacional viável.
- Risco significativo de interrupção de processos institucionais.
- Necessidade de atuação imediata para restabelecer o funcionamento.

Exemplos:
- Sistema corporativo essencial indisponível para todos os usuários.
- Serviço de autenticação indisponível, impedindo o acesso aos principais sistemas.
- Falha generalizada na infraestrutura de rede, sem conectividade alternativa.

### 2.2. ALTA

Deve ser utilizada quando o problema causa impacto significativo nas atividades de um setor, grupo relevante de usuários ou processo importante, mas não compromete necessariamente toda a organização.

Critérios:
- Indisponibilidade de funcionalidade importante.
- Bloqueio de atividades relevantes de um setor ou grupo de usuários.
- Existência de alternativa limitada ou pouco eficiente.
- Prejuízo operacional significativo enquanto o problema persistir.

Exemplos:
- Sistema de um departamento apresenta falha que impede a execução de atividades importantes.
- Integração entre sistemas está indisponível e exige procedimentos manuais.
- Grupo de usuários não consegue acessar uma funcionalidade essencial para suas tarefas.

### 2.3. MEDIA

Deve ser utilizada quando o problema afeta parcialmente as atividades, mas existe possibilidade de continuidade do trabalho sem comprometimento significativo da operação.

Critérios:
- Falha em funcionalidade secundária.
- Impacto restrito a um usuário ou pequeno grupo.
- Existência de alternativa operacional adequada.
- Lentidão ou instabilidade que não impede completamente a execução das atividades.
- Problema que exige correção, mas permite continuidade temporária do trabalho.

Exemplos:
- Relatório apresenta erro, mas os dados podem ser consultados por outra funcionalidade.
- Aplicação apresenta lentidão ocasional.
- Funcionalidade secundária não está disponível, mas as atividades principais continuam funcionando.

### 2.4. BAIXA

Deve ser utilizada quando o problema apresenta impacto reduzido, não compromete atividades essenciais e não exige intervenção urgente.

Critérios:
- Problemas visuais ou ajustes de apresentação.
- Dúvidas de utilização.
- Solicitações de orientação ou configuração simples.
- Pequenas inconsistências sem impacto operacional relevante.
- Melhorias que não impedem o uso normal do sistema.

Exemplos:
- Solicitação de alteração de texto em uma tela.
- Dúvida sobre como utilizar uma funcionalidade.
- Ajuste de formatação em um relatório sem impacto nos dados.

### 2.5. REVISAO_HUMANA

Deve ser utilizada quando as informações disponíveis não permitem determinar uma prioridade com segurança.

Não representa uma prioridade operacional definitiva. Indica que o chamado precisa ser analisado por um atendente antes da definição da prioridade.

Critérios:
- Descrição insuficiente para identificar o impacto.
- Informações contraditórias sobre a abrangência do problema.
- Ausência de dados sobre a quantidade de usuários afetados.
- Não está claro se existe alternativa operacional.
- Possibilidade de impacto crítico sem evidências suficientes.
- Situação que não se enquadra claramente nos critérios anteriores.

Exemplos:
- Usuário informa que o sistema não funciona, mas não especifica qual funcionalidade está indisponível.
- Relato menciona vários usuários afetados, mas não informa a abrangência.
- Chamado apresenta informações conflitantes sobre a disponibilidade do serviço.

Quando houver dúvida relevante, a IA não deve inventar informações nem assumir um impacto que não foi informado.

## 3. Fatores obrigatórios para avaliação

A análise deve considerar os seguintes fatores:

### 3.1. Abrangência

Identificar quantos usuários, equipes ou setores são afetados.

### 3.2. Impacto operacional

Avaliar quais atividades foram prejudicadas e a importância dessas atividades para a organização.

### 3.3. Grau de bloqueio

Identificar se o problema:
- Impede totalmente a execução da atividade.
- Permite execução parcial.
- Permite continuidade por meio de alternativa.
- Não compromete a execução da atividade.

### 3.4. Alternativa operacional

Verificar se existe outra forma de realizar a atividade enquanto o problema não é corrigido.

### 3.5. Urgência

Avaliar se a situação exige atuação imediata ou se pode aguardar atendimento programado.

## 4. Diretrizes para classificação

- A prioridade deve ser baseada nas evidências descritas no chamado.
- Não presumir quantidade de usuários afetados.
- Não presumir indisponibilidade total quando houver apenas relato de falha parcial.
- A existência de alternativa operacional deve ser considerada na avaliação do impacto.
- Problemas que afetam serviços essenciais devem receber atenção especial.
- A justificativa deve explicar a relação entre o problema relatado e a prioridade proposta.
- Quando faltarem informações importantes, utilizar REVISAO_HUMANA.
- A IA não deve apresentar uma classificação como definitiva quando a revisão humana for obrigatória.

## 5. Regra de segurança

A classificação automática não substitui a decisão do atendente quando houver necessidade de revisão humana.

A prioridade confirmada deve ser registrada somente após a decisão humana correspondente, conforme o fluxo de revisão definido pelo sistema.