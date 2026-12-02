# Contratos do Projeto Final — Priorização de Chamados com IA

Este documento é a **fonte única de verdade** para integração entre Backend (NestJS + TypeORM + PostgreSQL + Ollama) e Frontend (Angular) nas duas branches de desenvolvimento (`feat/backend-db-rag` e `feat/frontend-avaliacao-docs`).

---

## 1. Visão Geral e Escolhas Arquiteturais

- **Feature principal preservada (Encontro 12):** Priorização de chamados (`POST /chamados/priorizar`), mantendo também o endpoint legado `POST /chamados/classificar`.
- **Stack obrigatória (Encontros 16, 18 e 19):**
  - **Frontend:** Angular (comunica-se **exclusivamente** com o backend NestJS).
  - **Backend:** NestJS (concentra prompts, validação de entrada/saída, autorização, persistência e integração com IA).
  - **Banco de Dados:** PostgreSQL com extensão `pgvector` (`pgvector/pgvector:pg16`), acessado via **TypeORM** com `synchronize: false` e migrations versionadas.
  - **Inferência local:** Ollama via Docker (`compose.yaml`).
- **Trilha principal:** **Conhecimento e recuperação** (RAG com base de regras de priorização, critérios de impacto e busca de chamados semelhantes com `pgvector`).
- **Capacidade complementar:** **Automação controlada / Human-in-the-loop** (fluxo com estados, revisão humana obrigatória para `REVISAO_HUMANA` e `CRITICA`, registro de divergência IA × atendente) + suporte multimodal opcional (`PNG`, `JPEG`, `WebP`, `TXT`).
- **Fronteira de segurança:** O navegador nunca acessa diretamente o Ollama nem o PostgreSQL. Credenciais, variáveis de ambiente e prompts residem somente no backend.

---

## 2. Enums e Domínio Compartilhado

```ts
export type ChamadoPrioridade = 'BAIXA' | 'MEDIA' | 'ALTA' | 'CRITICA';

export type PrioridadeProposta = ChamadoPrioridade | 'REVISAO_HUMANA';

export type ChamadoStatusFluxo =
  | 'AGUARDANDO_REVISAO'
  | 'CONFIRMADO'
  | 'CORRIGIDO'
  | 'REJEITADO';

export type OrigemAlteracao = 'IA' | 'REVISAO_HUMANA';

export type AcaoRevisao = 'CONFIRMAR' | 'CORRIGIR' | 'REJEITAR';

export type PerfilUsuario = 'SOLICITANTE' | 'ATENDENTE';

export interface FonteRagDto {
  documentoId: string;
  origem: string;
  titulo: string;
  trechoId: string;
}
```

---

## 3. Modelagem de Banco de Dados (PostgreSQL + TypeORM)

> **Regra obrigatória:** `synchronize: false` em todos os ambientes. Toda alteração de schema deve possuir migration versionada em `backend/src/database/migrations/`.

### 3.1. Tabela `chamados` (`ChamadoEntity`)

| Coluna | Tipo PostgreSQL | Regra | Descrição |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador único do chamado |
| `texto_original` | `text` | NOT NULL | Entrada original validada (trim) |
| `anexo_nome` | `varchar(255)` | NULL | Nome original do arquivo enviado (metadado) |
| `anexo_tipo` | `varchar(100)` | NULL | MIME type do anexo (não persiste binário bruto) |
| `prioridade_proposta` | `varchar(30)` | NOT NULL | `PrioridadeProposta` sugerida pela IA |
| `justificativa_proposta` | `text` | NOT NULL | Justificativa validada gerada pela IA |
| `revisao_humana_obrigatoria` | `boolean` | NOT NULL | `true` quando `prioridade_proposta` for `REVISAO_HUMANA` ou `CRITICA` |
| `prioridade_confirmada` | `varchar(30)` | NULL | `ChamadoPrioridade` definida após revisão humana |
| `justificativa_confirmada` | `text` | NULL | Justificativa final confirmada/corrigida |
| `status_fluxo` | `varchar(30)` | NOT NULL, default `'AGUARDANDO_REVISAO'` | `ChamadoStatusFluxo` |
| `origem_ultima_alteracao` | `varchar(30)` | NOT NULL, default `'IA'` | `'IA'` ou `'REVISAO_HUMANA'` |
| `revisado_por` | `varchar(120)` | NULL | Identificação do atendente revisor |
| `observacao_revisao` | `text` | NULL | Motivo da correção ou rejeição |
| `divergencia_ia` | `boolean` | NOT NULL, default `false` | `true` quando humano altera a prioridade proposta pela IA |
| `fontes_rag` | `jsonb` | NULL | Lista de `FonteRagDto` utilizadas (vazio/`null` antes da U2) |
| `modelo_utilizado` | `varchar(100)` | NOT NULL | Nome do modelo configurado no servidor |
| `versao_prompt` | `varchar(50)` | NOT NULL | Ex.: `'priorizacao-v1'` |
| `criado_em` | `timestamptz` | NOT NULL, default `now()` | Data de criação |
| `atualizado_em` | `timestamptz` | NOT NULL, auto-update | Data da última atualização |
| `revisado_em` | `timestamptz` | NULL | Data/hora da revisão humana |

> **Nota sobre retenção de anexos:** Por padrão, apenas metadados (`anexo_nome`, `anexo_tipo`) são armazenados para evitar retenção desnecessária de imagens/arquivos com possíveis dados pessoais.

### 3.2. Tabela `ia_execucoes` (`IaExecucaoEntity` — Encontro 33)

Registra métricas técnicas e falhas de observabilidade **sem armazenar texto do chamado, prompt completo ou dados pessoais**:

| Coluna | Tipo PostgreSQL | Regra | Descrição |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador da execução |
| `chamado_id` | `uuid` | NULL, FK -> `chamados.id` | Associado quando o chamado é persistido |
| `operacao` | `varchar(50)` | NOT NULL | Ex.: `'PRIORIZAR'`, `'CLASSIFICAR'`, `'RAG_CONSULTA'` |
| `modelo` | `varchar(100)` | NOT NULL | Modelo utilizado |
| `versao_prompt` | `varchar(50)` | NOT NULL | Versão do prompt/configuração |
| `duracao_ms` | `int` | NOT NULL | Duração técnica da inferência em ms |
| `tokens_entrada` | `int` | NULL | `prompt_eval_count` quando disponível |
| `tokens_saida` | `int` | NULL | `eval_count` quando disponível |
| `validacao_ok` | `boolean` | NOT NULL | Se a resposta cumpriu o contrato |
| `categoria_erro` | `varchar(80)` | NULL | Ex.: `'TIMEOUT'`, `'INDISPONIVEL'`, `'JSON_INVALIDO'`, `'BANCO'` |
| `etapa_falha` | `varchar(80)` | NULL | Ex.: `'VALIDACAO_ENTRADA'`, `'INFERENCIA'`, `'VALIDACAO_SAIDA'`, `'PERSISTENCIA'` |
| `criado_em` | `timestamptz` | NOT NULL, default `now()` | Timestamp da execução |

### 3.3. Espaço Reservado para Unidade 2 (`pgvector` — Encontros 20–27)

- A migration inicial deve garantir `CREATE EXTENSION IF NOT EXISTS vector;` no PostgreSQL.
- Na evolução da Unidade 2 serão adicionadas as tabelas:
  - `rag_documentos` (`id`, `titulo`, `origem`, `extensao`, `checksum`, `processado_em`, `quantidade_trechos`)
  - `rag_trechos` (`id`, `documento_id`, `ordem`, `texto`, `origem`, `titulo`, `embedding vector(768)`) utilizando `OLLAMA_EMBED_MODEL=nomic-embed-text`.

---

## 4. Contratos HTTP da API (NestJS <-> Angular)

### DTO padrão de retorno de chamado (`ChamadoResponseDto`)

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "textoOriginal": "Sistema de folha de pagamento fora do ar para toda a empresa desde as 8h.",
  "anexo": {
    "nome": "erro-login.png",
    "mimeType": "image/png"
  },
  "prioridadeProposta": "CRITICA",
  "justificativaProposta": "Indisponibilidade ampla relatada impede o funcionamento para toda a empresa.",
  "revisaoHumanaObrigatoria": true,
  "prioridadeConfirmada": null,
  "justificativaConfirmada": null,
  "statusFluxo": "AGUARDANDO_REVISAO",
  "origemUltimaAlteracao": "IA",
  "revisadoPor": null,
  "observacaoRevisao": null,
  "divergenciaIa": false,
  "fontesRag": [],
  "modeloUtilizado": "qwen2.5:0.5b",
  "versaoPrompt": "priorizacao-v1",
  "criadoEm": "2026-12-02T16:30:00.000Z",
  "atualizadoEm": "2026-12-02T16:30:00.000Z",
  "revisadoEm": null
}
```

*(Quando não houver anexo, `"anexo": null`.)*

---

### 4.1. `POST /chamados/classificar` *(legado preservado)*

Mantém contrato original do Encontro 12:
- **Body:** `{ "texto": string (10..2000) }`
- **Response `200/201`:** `{ "texto": string, "categoria": "ACESSO"|"FINANCEIRO"|"MATRICULA"|"DOCUMENTOS"|"OUTROS", "modelo": string }`

---

### 4.2. `POST /chamados/priorizar`

Aceita `application/json` (`{ texto }`) **ou** `multipart/form-data` (`texto` + campo opcional `arquivo`).

- **Validação de entrada:**
  - `texto`: string obrigatória, entre `10` e `2000` caracteres após `trim()`.
  - `arquivo` (opcional): máximo `5 MB`, MIME permitido apenas `image/png`, `image/jpeg`, `image/webp` ou `text/plain`. Para `.txt`, limite de `20.000` caracteres e não pode estar vazio.
- **Comportamento obrigatório:**
  1. Valida entrada antes de chamar o Ollama.
  2. Executa inferência (e valida JSON estruturado `{ prioridade, justificativa }`, inclusive quando houver anexo).
  3. **Somente após validação bem-sucedida**, persiste em `chamados` e registra métrica em `ia_execucoes`.
  4. **Em qualquer falha (entrada, IA, validação ou banco), nenhum registro parcial pode ser gravado em `chamados`.**
  5. Suporta cancelamento via `AbortSignal` quando o cliente abortar a requisição.
- **Response `201 Created`:** `ChamadoResponseDto`.

---

### 4.3. `GET /chamados`

Lista chamados persistidos para consulta e revisão.

- **Query params opcionais:**
  - `status`: `AGUARDANDO_REVISAO | CONFIRMADO | CORRIGIDO | REJEITADO`
  - `prioridade`: `BAIXA | MEDIA | ALTA | CRITICA | REVISAO_HUMANA`
  - `revisaoObrigatoria`: `'true' | 'false'`
  - `pagina`: número >= 1 (default `1`)
  - `limite`: número 1..50 (default `20`)
- **Response `200 OK`:**
```json
{
  "itens": [ /* ChamadoResponseDto[] */ ],
  "total": 12
}
```

---

### 4.4. `GET /chamados/:id`

- **Param:** `id` (UUID válido; retorna `400` se formato inválido e `404` se não existir).
- **Response `200 OK`:** `ChamadoResponseDto`.

---

### 4.5. `PATCH /chamados/:id/revisao`

Registra a decisão humana sobre a prioridade proposta pela IA.

- **Header obrigatório de autorização:**
  - `x-perfil-usuario: ATENDENTE`
  - Validado por Guard/regra no backend: retorna `403 Forbidden` se ausente ou diferente de `ATENDENTE` (ex.: `SOLICITANTE`).
- **Body (`RevisarChamadoDto`):**
```json
{
  "acao": "CONFIRMAR",
  "prioridadeConfirmada": "ALTA",
  "justificativaConfirmada": "Confirmado impedimento total de usuário essencial.",
  "revisor": "Ana Souza",
  "observacao": "Validado com a equipe de suporte."
}
```
- **Regras de negócio no backend:**
  - `acao` obrigatória: `'CONFIRMAR' | 'CORRIGIR' | 'REJEITAR'`.
  - `revisor`: string obrigatória (2..120 chars).
  - Se `acao === 'CONFIRMAR'`:
    - **Proibido** confirmar quando `prioridade_proposta === 'REVISAO_HUMANA'` (`400 Bad Request` — deve usar `CORRIGIR` escolhendo uma prioridade concreta).
    - Define `status_fluxo = 'CONFIRMADO'`, `prioridade_confirmada = prioridade_proposta`, `justificativa_confirmada = justificativaConfirmada ?? justificativa_proposta`, `divergencia_ia = false`.
  - Se `acao === 'CORRIGIR'`:
    - Exige `prioridadeConfirmada` válida em `BAIXA | MEDIA | ALTA | CRITICA` (`400` se ausente ou `REVISAO_HUMANA`).
    - Define `status_fluxo = 'CORRIGIDO'`, `divergencia_ia = (prioridadeConfirmada !== prioridade_proposta)`.
  - Se `acao === 'REJEITAR'`:
    - Exige `observacao` não vazia explicando o motivo (`400` se ausente).
    - Define `status_fluxo = 'REJEITADO'`, `divergencia_ia = true`.
  - Em todas as ações válidas: atualiza `origem_ultima_alteracao = 'REVISAO_HUMANA'`, `revisado_por`, `revisado_em = now()`.
- **Response `200 OK`:** `ChamadoResponseDto` atualizado.

---

### 4.6. `POST /rag/ingestao` e `GET /rag/ingestao/status` *(Encontro 17)*

- `POST /rag/ingestao`: processa arquivos `.txt` e `.md` de `RAG_SOURCE_DIR` (somente leitura) e gera `documentos.json` e `trechos.jsonl` em `RAG_OUTPUT_DIR`.
  - **Response `201/200`:**
    ```json
    {
      "documentosProcessados": 3,
      "documentosIgnorados": 0,
      "trechosGerados": 5,
      "erros": []
    }
    ```
- `GET /rag/ingestao/status`:
  - **Response `200`:**
    ```json
    {
      "documentos": 3,
      "trechos": 5,
      "fontes": [
        {
          "titulo": "regras-priorizacao",
          "origem": "regras-priorizacao.md",
          "quantidadeTrechos": 2,
          "processadoEm": "2026-12-02T16:30:00.000Z"
        }
      ]
    }
    ```

---

### 4.7. `GET /observabilidade/resumo` *(Encontro 33)*

- **Response `200 OK`:**
```json
{
  "totalExecucoes": 25,
  "taxaValidacaoOk": 0.92,
  "duracaoMediaMs": 1840,
  "taxaDivergenciaIa": 0.16,
  "errosPorCategoria": {
    "JSON_INVALIDO": 1,
    "TIMEOUT": 1
  }
}
```

---

## 5. Contrato Padrão de Erros HTTP

Todas as falhas devem retornar JSON padronizado do NestJS (`{ statusCode, message, error }`) sem vazar stack traces, caminhos internos do sistema de arquivos ou SQL bruto:

| Status HTTP | Quando usar | Efeito na persistência |
|---|---|---|
| `400 Bad Request` | Texto vazio/curto/longo, UUID inválido, transição de revisão inválida, `.txt` vazio ou > 20.000 chars | Nenhuma gravação |
| `403 Forbidden` | Tentativa de revisar sem header `x-perfil-usuario: ATENDENTE` | Nenhuma alteração |
| `404 Not Found` | `id` de chamado não encontrado | Nenhuma alteração |
| `413 Payload Too Large` | Anexo acima de 5 MB | Nenhuma gravação |
| `415 Unsupported Media Type` | Anexo fora de PNG, JPEG, WebP ou TXT | Nenhuma gravação |
| `502 Bad Gateway` | Resposta da IA não é JSON válido ou inventou prioridade/categoria fora da lista | Nenhuma gravação em `chamados` (pode registrar falha em `ia_execucoes`) |
| `503 Service Unavailable` | Ollama ou PostgreSQL indisponível | Nenhuma gravação |
| `504 Gateway Timeout` | Timeout na inferência do Ollama | Nenhuma gravação |

---

## 6. Regras de Revisão Humana e Limites de Automação

1. **Exigem revisão humana obrigatória:** todos os chamados com `prioridade_proposta === 'REVISAO_HUMANA'` ou `prioridade_proposta === 'CRITICA'`.
2. **Quem pode confirmar/corrigir/rejeitar:** apenas perfil `ATENDENTE` (validado no backend via Guard; o perfil `SOLICITANTE` apenas envia e consulta chamados).
3. **O que pode ser corrigido:** `prioridade_confirmada` (para `BAIXA`, `MEDIA`, `ALTA` ou `CRITICA`) e `justificativa_confirmada`. O campo `texto_original` e os campos `*_proposta` da IA são imutáveis para preservar auditoria e cálculo de `divergencia_ia`.
4. **Ações proibidas automaticamente:** a IA nunca confirma prioridade definitiva, nunca fecha ou encaminha chamado automaticamente, nunca altera permissões e nunca executa ações externas sem confirmação humana.

---

## 7. Variáveis de Ambiente Compartilhadas (`backend/.env.example`)

- `PORT`, `FRONTEND_ORIGIN`
- `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT_MS`, `OLLAMA_EMBED_MODEL`
- `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME`
- `RAG_SOURCE_DIR`, `RAG_OUTPUT_DIR`
