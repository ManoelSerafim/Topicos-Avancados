# Especificação de Telas e Fluxo do Frontend — TriagemIA

> **Sistema visual e tokens:** [`./DESIGN.md`](./DESIGN.md)  
> **Fonte única de contratos:** [`../../docs/CONTRATOS.md`](../../docs/CONTRATOS.md)  
> **Plano da branch (`feat/frontend-avaliacao-docs`):** [`../../docs/TAREFAS-PESSOA-2-FRONTEND-AVALIACAO-DOCS.md`](../../docs/TAREFAS-PESSOA-2-FRONTEND-AVALIACAO-DOCS.md)

Este documento especifica as telas, o fluxo de navegação, os estados assíncronos e o mapeamento completo para os contratos HTTP da API NestJS no frontend Angular (**TriagemIA — Priorização de Chamados com IA**), seguindo a direção **Clean Light (Linear / Vercel Minimal)** definida em [`DESIGN.md`](./DESIGN.md).

---

## 1. Visão Geral e Fronteira Arquitetural

- **Papel do Angular:** Conduzir o ciclo completo de abertura de chamado, exibição da sugestão da IA com justificativa e fontes RAG, revisão humana por perfil autorizado, consulta ao histórico persistido e monitoramento operacional/RAG.
- **Comunicação exclusiva com o backend NestJS:** Todas as requisições HTTP apontam para `environment.apiUrl` (`http://localhost:3000`).
- **Fronteira de segurança (regra obrigatória):** O navegador **nunca** acessa diretamente o Ollama (`:11434`) ou o PostgreSQL (`:5432`), nem armazena prompts, credenciais ou regras autorizativas.
- **Trilha e capacidade complementar:**
  - **Trilha principal:** Conhecimento e recuperação (RAG com exibição das `fontesRag` consultadas).
  - **Capacidade complementar:** Automação controlada / Human-in-the-loop (`SOLICITANTE` vs `ATENDENTE`, revisão obrigatória para `CRITICA` e `REVISAO_HUMANA`, registro de `divergenciaIa`).

---

## 2. Identidade Visual e Regras Clean Light (Resumo de `DESIGN.md`)

| Aspecto | Definição |
|---|---|
| **Superfícies** | Canvas `#FAFAFA`, cards/tabelas `#FFFFFF`, controles neutros `#F4F4F5` |
| **Bordas e elevação** | Hairline `1px solid #E4E4E7` externa e `1px solid #F4F4F5` interna; sem sombras pesadas |
| **Ação primária** | Botão sólido `#18181B` com texto `#FFFFFF` (hover `#27272A`) |
| **Navegação** | Topbar minimalista de `52px` (`Nova triagem`, `Fila`, `Operação`, `Chat`) + seletor `Solicitante \| Atendente` |
| **Indicadores de prioridade** | Dot colorido de `6px` + texto escuro (`● Crítica #DC2626`, `● Alta #EA580C`, `● Média #CA8A04`, `● Baixa #16A34A`, `● Revisão humana #7C3AED`) |
| **Tipografia** | `Inter` (títulos `600`, corpo `400/500`) + `JetBrains Mono` restrito a IDs, métricas e nomes de arquivos |
| **Anti-poluição (`Impeccable`)** | Sem cards aninhados (*nested cards*), sem sopa de badges coloridos e sem nomes técnicos de DTOs expostos nos labels da UI |

---

## 3. Fluxo de Navegação e Rotas

```mermaid
flowchart LR
    Novo["/chamados/novo\nNova triagem (POST /chamados/priorizar)"] -->|201 Created| Resultado["Proposta da IA + Fontes consultadas"]
    Resultado -->|Abrir revisão| Revisao["/chamados/:id\nRevisão de chamado (PATCH /chamados/:id/revisao)"]
    Novo -->|Topbar / Fila| Fila["/chamados\nFila de chamados (GET /chamados)"]
    Fila -->|Revisar / Abrir| Revisao
    Revisao -->|Breadcrumb Fila| Fila
    Operacao["/operacao\nOperação e conhecimento"] -.->|Topbar| Fila
    Lab["/ia/chat\nChat Streaming (Legado)"] -.->|Topbar| Novo
```

| Rota Angular | Tela | Endpoints Utilizados | Perfis com Acesso |
|---|---|---|---|
| `/chamados/novo` | Nova triagem | `POST /chamados/priorizar` | `SOLICITANTE`, `ATENDENTE` |
| `/chamados` | Fila de chamados | `GET /chamados` | `SOLICITANTE`, `ATENDENTE` |
| `/chamados/:id` | Revisão de chamado | `GET /chamados/:id`, `PATCH /chamados/:id/revisao` | Leitura: ambos · Decisão: apenas `ATENDENTE` |
| `/operacao` | Operação e conhecimento | `GET /observabilidade/resumo`, `GET /rag/ingestao/status`, `POST /rag/ingestao` | Visualização e sincronização (`ATENDENTE`) |
| `/ia/chat` | Chat Streaming (legado preservado) | `POST /ia/responder-stream` | Secundário / Lab |

---

## 4. Detalhamento das Telas e Mapeamento de Contratos

### 4.1. Tela 1 — Nova triagem (`/chamados/novo`)

![Tela 1 — Nova triagem](./mockups/01-nova-triagem-priorizacao.png)

- **Objetivo:** Permitir a abertura de um chamado (com anexo multimodal opcional), acionar a priorização via backend e exibir de forma limpa a proposta da IA e as fontes consultadas.
- **Endpoint:** `POST /chamados/priorizar`
  - Envia `application/json` (`{ texto }`) quando não houver arquivo, ou `multipart/form-data` (`texto` + `arquivo`) quando houver anexo.
  - Suporta cancelamento em andamento via `AbortSignal` (`AbortController`).
- **Mapeamento UI ↔ Contrato (`ChamadoResponseDto`):**
  - *Descrição do chamado* + contador `N / 2000`: valida `10..2000` caracteres após `trim()` antes do envio.
  - *Anexo opcional*: pré-valida extensão/MIME (`image/png`, `image/jpeg`, `image/webp`, `text/plain`), tamanho até `5 MB` e, para `.txt`, conteúdo não vazio até `20.000` caracteres.
  - *Proposta da IA*: exibe `prioridadeProposta` (dot + nome legível), tag hairline `Revisão obrigatória` quando `revisaoHumanaObrigatoria === true` (`CRITICA` ou `REVISAO_HUMANA`), `statusFluxo`, `justificativaProposta` e lista de `fontesRag` (`titulo`, `origem`, `trechoId`).
  - *Rodapé do resultado*: exibe `#id`, `modeloUtilizado`, `criadoEm` e ação `Abrir revisão →` para `/chamados/:id`.

---

### 4.2. Tela 2 — Revisão de chamado (`/chamados/:id`)

![Tela 2 — Revisão de chamado](./mockups/02-mesa-revisao-humana.png)

- **Objetivo:** Apresentar o relato original e a análise imutável da IA à esquerda (sem caixas empilhadas) ao lado do painel único de decisão do atendente à direita.
- **Endpoints:**
  - `GET /chamados/:id` (retorna `400` se UUID inválido e `404` se não existir).
  - `PATCH /chamados/:id/revisao` (envia header `x-perfil-usuario: ATENDENTE`).
- **Payload enviado (`RevisarChamadoDto`):**
  ```json
  {
    "acao": "CORRIGIR",
    "prioridadeConfirmada": "ALTA",
    "justificativaConfirmada": "Confirmado com a coordenação...",
    "revisor": "Ana Souza",
    "observacao": "Validado pela equipe"
  }
  ```
- **Regras de negócio visíveis na UI:**
  - **Controle de perfil:** Quando o seletor da topbar está em `Solicitante`, o painel de decisão permanece em modo somente leitura e o backend bloqueia qualquer tentativa direta com `403 Forbidden`.
  - **`Confirmar` (`CONFIRMAR`):** Desabilitado automaticamente quando `prioridadeProposta === 'REVISAO_HUMANA'` (regra do contrato: backend retorna `400 Bad Request`; exige escolher `Corrigir` e definir prioridade concreta).
  - **`Corrigir` (`CORRIGIR`):** Exige seleção em `Baixa | Média | Alta | Crítica` (`BAIXA | MEDIA | ALTA | CRITICA`) e mostra em tempo real quando há divergência (`divergenciaIa = true`).
  - **`Rejeitar` (`REJEITAR`):** Exige preenchimento do campo `Observação` (`observacao`).
  - **Privacidade de anexo:** Exibe somente `anexo.nome` e a indicação de que apenas o metadado é retido no banco.

---

### 4.3. Tela 3 — Fila de chamados (`/chamados`)

![Tela 3 — Fila de chamados](./mockups/03-fila-e-historico-chamados.png)

- **Objetivo:** Consultar registros persistidos no PostgreSQL, filtrar pendências de revisão e comparar sugestão da IA vs. decisão final em uma tabela escaneável de densidade calibrada.
- **Endpoint:** `GET /chamados`
- **Query params ligados à barra de filtros:**
  - `status`: `AGUARDANDO_REVISAO | CONFIRMADO | CORRIGIDO | REJEITADO`
  - `prioridade`: `BAIXA | MEDIA | ALTA | CRITICA | REVISAO_HUMANA`
  - `revisaoObrigatoria`: `'true' | 'false'` (toggle `Revisão obrigatória`)
  - `pagina` (default `1`) e `limite` (`1..50`, default `20`).
- **Indicadores inline:** Totais do cabeçalho (`total`, `pendentes`, `confirmados`, `divergências`), coluna `Sugestão IA` com dot colorido, coluna `Decisão` com micro-tag hairline `Divergência` quando `divergenciaIa === true`, e ação `Revisar →` / `Abrir` para `/chamados/:id`.

---

### 4.4. Tela 4 — Operação e conhecimento (`/operacao`)

![Tela 4 — Operação e conhecimento](./mockups/04-observabilidade-e-base-rag.png)

- **Objetivo:** Expor métricas operacionais agregadas sem dados pessoais e gerenciar a sincronização de documentos autorizados da base RAG.
- **Endpoints:**
  - `GET /observabilidade/resumo`: alimenta a faixa contínua de 4 métricas (`totalExecucoes`, `taxaValidacaoOk`, `duracaoMediaMs`, `taxaDivergenciaIa`) e o rodapé de `errosPorCategoria` (`TIMEOUT`, `JSON_INVALIDO`, `INDISPONIVEL`, `BANCO`).
  - `GET /rag/ingestao/status`: lista `fontes[]` (`titulo`, `origem`, `quantidadeTrechos`, `processadoEm`) na tabela da base documental.
  - `POST /rag/ingestao`: acionado pelo botão `Sincronizar documentos`, exibindo o resumo (`documentosProcessados`, `documentosIgnorados`, `trechosGerados`, `erros`).

---

### 4.5. Tela 5 — Estados assíncronos e mensagens de erro

![Tela 5 — Estados assíncronos e mensagens de erro](./mockups/05-estados-loading-cancelamento-erros.png)

- **Estados da submissão:** `idle` → `loading` → `success` | `error` | `cancelled`.
- **Carregamento e cancelamento:** Barra superior fina de `2px` indica processamento em curso; o botão primário fica desabilitado para evitar reenvios e o botão `Cancelar` dispara `abortController.abort()`.
- **Tratamento padronizado de erros HTTP (`CONTRATOS.md` §5):**

| Status HTTP | Situação | Mensagem na Interface | Efeito na Persistência |
|---|---|---|---|
| `400` | Texto fora de `10..2000` chars, `.txt` vazio/`> 20.000`, UUID inválido ou revisão inválida | Explica exatamente o ajuste necessário nos campos | Nenhuma gravação |
| `403` | Tentativa de revisão sem `x-perfil-usuario: ATENDENTE` | Informa restrição ao perfil `Atendente` | Nenhuma alteração |
| `404` | `id` de chamado não encontrado | Estado vazio com retorno para `/chamados` | Nenhuma alteração |
| `413` / `415` | Anexo maior que `5 MB` ou MIME fora de `PNG/JPEG/WebP/TXT` | Informa limite de tamanho e formatos aceitos | Nenhuma gravação |
| `502` | IA retornou JSON inválido ou prioridade fora do domínio | Informa falha na resposta da IA e orienta reenvio | Nada salvo em `chamados` |
| `503` | Ollama ou PostgreSQL indisponível | Informa indisponibilidade temporária dos serviços | Nenhuma gravação |
| `504` | Timeout na inferência do Ollama | Informa tempo limite excedido e permite tentar novamente | Nenhuma gravação |

> **Regra de segurança:** A interface nunca exibe stack traces, caminhos internos do servidor ou mensagens SQL brutas.

---

## 5. Matriz de Autorização na UI (`PerfilUsuario`)

| Ação | `SOLICITANTE` | `ATENDENTE` | Validação no Backend |
|---|---|---|---|
| Abrir novo chamado (`POST /chamados/priorizar`) | Permitido | Permitido | Validação de entrada + IA + persistência |
| Consultar fila e detalhe (`GET /chamados*`) | Permitido | Permitido | Somente dados validados (sem binários) |
| Confirmar / Corrigir / Rejeitar (`PATCH /chamados/:id/revisao`) | Bloqueado (somente leitura) | Permitido | Guard exige `x-perfil-usuario: ATENDENTE` (`403`) |
| Operação e sincronização RAG (`/operacao`) | Somente leitura / oculto | Permitido | `/observabilidade/resumo` e `/rag/ingestao*` |

---

## 6. Arquitetura Angular Planejada

Estrutura prevista em `frontend/src/` para a etapa de implementação:

```text
frontend/src/
├── environments/
│   └── environment.ts                       # apiUrl: 'http://localhost:3000', useMock: false
└── app/
    ├── core/
    │   ├── models/
    │   │   └── chamados.contracts.ts        # Tipos/DTOs espelhados de docs/CONTRATOS.md
    │   └── services/
    │       ├── perfil-sessao.service.ts     # Perfil ativo (SOLICITANTE | ATENDENTE)
    │       └── http-error.mapper.ts         # Tradução de status HTTP para mensagens limpas
    ├── chamados/
    │   ├── services/
    │   │   └── chamados-api.service.ts      # priorizar(), listar(), buscarPorId(), revisar()
    │   ├── pages/
    │   │   ├── nova-triagem.component.*     # /chamados/novo + loading/cancelamento/erros
    │   │   ├── fila-chamados.component.*    # /chamados
    │   │   └── revisao-chamado.component.*  # /chamados/:id
    │   └── components/
    │       └── prioridade-dot.component.*   # Indicador dot + texto padrão DESIGN.md
    ├── operacao/
    │   ├── services/
    │   │   └── operacao-api.service.ts      # observabilidade e ingestão RAG
    │   └── pages/
    │       └── operacao-painel.component.*  # /operacao
    ├── ia/
    │   └── chat-stream.component.*          # Fluxo legado preservado em /ia/chat
    ├── app.routes.ts                        # Roteamento standalone
    └── app.ts / app.html / app.css          # Topbar minimalista (52px) + container
```
