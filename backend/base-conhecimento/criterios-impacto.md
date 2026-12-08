# Critérios de Impacto e Abrangência

## 1. Objetivo

Este documento apresenta exemplos para avaliar o impacto de incidentes e solicitações de suporte.

A abrangência e o grau de bloqueio são fatores importantes para determinar a prioridade de um chamado.

A avaliação deve considerar o cenário descrito pelo solicitante, sem presumir informações que não foram fornecidas.

## 2. Classificação por abrangência

### 2.1. Impacto individual

O problema afeta apenas um usuário.

Exemplos:
- Um funcionário não consegue acessar sua conta.
- Um computador apresenta falha de inicialização.
- Uma aplicação apresenta erro somente para um usuário.

A prioridade depende da atividade afetada e da existência de alternativas.

Um problema individual pode ser ALTA quando impede uma atividade essencial e não existe alternativa adequada.

### 2.2. Impacto em pequeno grupo

O problema afeta alguns usuários de uma mesma equipe ou setor.

Exemplos:
- Três funcionários não conseguem acessar um sistema.
- Uma equipe apresenta falha em uma ferramenta utilizada diariamente.
- Usuários de uma mesma área não conseguem utilizar determinada funcionalidade.

A prioridade deve considerar a importância da atividade e o impacto na operação do grupo.

### 2.3. Impacto em um setor

O problema afeta uma área ou departamento inteiro.

Exemplos:
- Departamento financeiro sem acesso ao sistema utilizado para executar pagamentos.
- Setor de atendimento impossibilitado de registrar solicitações.
- Equipe administrativa sem acesso aos documentos necessários para suas atividades.

Pode representar prioridade ALTA ou CRITICA, dependendo da essencialidade da atividade e da existência de alternativas.

### 2.4. Impacto organizacional

O problema afeta diversos setores ou grande parte da organização.

Exemplos:
- Indisponibilidade de um serviço central utilizado por vários departamentos.
- Falha de autenticação que impede o acesso a diversos sistemas.
- Interrupção generalizada da conectividade corporativa.

Quando o problema comprometer serviços essenciais e não houver alternativa viável, deve ser avaliado como CRITICA.

## 3. Classificação por grau de bloqueio

### 3.1. Bloqueio total

O usuário ou grupo não consegue executar a atividade afetada.

Exemplos:
- Sistema não inicia.
- Serviço está completamente indisponível.
- Usuários não conseguem autenticar.
- Operação essencial não pode ser concluída.

O bloqueio total aumenta a relevância do chamado, mas a prioridade também depende da abrangência e da importância da atividade.

### 3.2. Bloqueio parcial

A atividade pode ser executada, mas com limitações.

Exemplos:
- Sistema permite consultas, mas não permite salvar alterações.
- Aplicação funciona, mas uma funcionalidade importante está indisponível.
- Parte dos registros não pode ser processada.

Pode justificar prioridade MEDIA ou ALTA, conforme o impacto operacional.

### 3.3. Alternativa operacional disponível

Existe outro procedimento ou recurso que permite continuar a atividade.

Exemplos:
- Sistema principal está indisponível, mas existe procedimento manual aprovado.
- Relatório apresenta erro, mas os dados podem ser consultados em outra tela.
- Um equipamento está indisponível, mas existe outro equipamento disponível para a mesma atividade.

A existência de alternativa pode reduzir a prioridade, desde que ela seja realmente viável e adequada.

### 3.4. Sem alternativa operacional

Não existe outro meio disponível para realizar a atividade afetada.

Exemplos:
- Serviço essencial indisponível e sem contingência.
- Sistema necessário para uma operação importante completamente inacessível.
- Processo interrompido sem procedimento alternativo.

A ausência de alternativa aumenta a gravidade, especialmente quando há impacto amplo.

## 4. Exemplos combinados de impacto

| Abrangência | Bloqueio | Alternativa | Avaliação possível |
|---|---|---|---|
| Um usuário | Parcial | Sim | MEDIA |
| Um usuário | Total | Não | MEDIA ou ALTA |
| Pequeno grupo | Parcial | Sim | MEDIA |
| Um setor | Total | Não | ALTA |
| Vários setores | Total | Não | CRITICA |
| Toda a organização | Total | Não | CRITICA |
| Um setor | Parcial | Sim | MEDIA ou ALTA |

A avaliação indicada na tabela é orientativa. A prioridade definitiva depende da importância do processo afetado e das evidências disponíveis.

## 5. Quando solicitar revisão humana

A revisão humana deve ser considerada quando:
- Não for possível identificar a quantidade de usuários afetados.
- Não estiver claro se o bloqueio é total ou parcial.
- O chamado não informar se existe alternativa operacional.
- Houver contradição entre a descrição e o impacto declarado.
- Existirem indícios de impacto elevado sem informações suficientes para confirmar sua abrangência.
- Não for possível determinar com segurança a prioridade adequada.

## 6. Orientações para a IA

Ao analisar um chamado:

1. Identificar a atividade afetada.
2. Identificar a abrangência informada.
3. Determinar se o bloqueio é total ou parcial.
4. Identificar se existe alternativa operacional.
5. Relacionar as informações aos critérios oficiais de prioridade.
6. Justificar a classificação utilizando fatos presentes no relato.
7. Solicitar revisão humana quando informações essenciais estiverem ausentes ou forem contraditórias.

A IA não deve transformar suposições em fatos nem atribuir abrangência maior do que a informada pelo solicitante.