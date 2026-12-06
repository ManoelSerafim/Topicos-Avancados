# TriagemIA — Priorização de Chamados com IA e Revisão Humana

Sistema web completo de **classificação, priorização e revisão humana de chamados** utilizando **Angular**, **NestJS**, **PostgreSQL (`pgvector` + TypeORM)** e **Ollama** (inferência local em Docker).

> **Documentação relacionada:**
> - Contratos da API e Banco: [`docs/CONTRATOS.md`](./docs/CONTRATOS.md)
> - Arquitetura e Diagramas: [`docs/arquitetura.md`](./docs/arquitetura.md)
> - Segurança, Privacidade e Ética: [`docs/seguranca-e-privacidade.md`](./docs/seguranca-e-privacidade.md)
> - Limitações Conhecidas: [`docs/limitacoes.md`](./docs/limitacoes.md)
> - Design System e Telas do Frontend: [`frontend/docs/DESIGN.md`](./frontend/docs/DESIGN.md) · [`frontend/docs/TELAS.md`](./frontend/docs/TELAS.md)

---

## 1. Problema, Domínio e Usuários

- **Domínio:** Central de triagem de solicitações acadêmicas e administrativas (suporte a sistemas internos, acessos, matrícula, financeiro e infraestrutura).
- **Problema resolvido:** Padronizar a avaliação inicial de urgência de chamados com justificativa rastreável baseada no conteúdo informado e nas regras internas da instituição, sem expor dados a modelos externos nem aplicar decisões finais sem supervisão humana.
- **Perfis de usuário:**
  - `SOLICITANTE`: abre chamados (texto + anexo opcional), acompanha o retorno da IA e consulta a fila.
  - `ATENDENTE`: revisa chamados na fila, podendo **Confirmar**, **Corrigir** ou **Rejeitar** a prioridade proposta pela IA (com registro auditável de divergência).

---

## 2. Escolhas de Evolução e Justificativas

- **Feature principal preservada (Encontro 12):** Priorização de chamados (`POST /chamados/priorizar`), mantendo também o endpoint legado `POST /chamados/classificar`.
- **Trilha principal — Conhecimento e Recuperação (RAG + `pgvector`):** Fundamentação da priorização com trechos recuperados de documentos normativos autorizados (`REGRAS`, `SLA`, `escalonamento`) e indicação das fontes (`fontesRag`).
- **Capacidade complementar — Automação Controlada (Human-in-the-loop) + Anexo Multimodal:** Fluxo de estados (`AGUARDANDO_REVISAO` → `CONFIRMADO` / `CORRIGIDO` / `REJEITADO`), revisão obrigatória para `CRITICA` e `REVISAO_HUMANA`, cancelamento via `AbortSignal` e suporte opcional a `PNG`, `JPEG`, `WebP` e `TXT`.
- **Recursos não adotados na priorização (e justificativa):**
  - *Streaming na priorização:* A priorização exige JSON estrito validado integralmente antes da persistência no banco; por isso o streaming permanece apenas na aba secundária `/ia/chat` (`POST /ia/responder-stream`).
  - *Sessão multi-turn na triagem:* Cada chamado é analisado de forma autocontida e idempotente para evitar contaminação de contexto entre solicitações distintas.
  - *Agente autônomo / LoRA:* Decisões críticas não devem ser executadas por agentes sem supervisão; o fluxo adota workflow determinístico com revisão humana e modelo local parametrizado por `.env`.

---

## 3. Arquitetura do Sistema

O navegador comunica-se **exclusivamente** com o backend NestJS. Credenciais, prompts, validação e acesso ao PostgreSQL e ao Ollama residem somente no servidor.

```mermaid
flowchart LR
    U["Usuário (Solicitante / Atendente)"] --> A["Angular (:4200)"]
    A -->|"HTTP JSON / multipart"| N["NestJS (:3000)"]
    N --> V1["Validação de Entrada\n(10..2000 chars, MIME, 5MB)"]
    V1 --> O["Ollama (:11434)\nInferência local"]
    O -->|"JSON estruturado"| V2["Validação de Saída\n(Enum + Justificativa)"]
    V2 -->|"Somente se válido"| P[("PostgreSQL + pgvector\n(chamados)")]
    V2 --> H["Revisão Humana\n(Confirmar / Corrigir / Rejeitar)"]
    H -->|"x-perfil-usuario: ATENDENTE"| P
    N -. "Encontro 17 e U2" .-> R["RAG + Embeddings\n(base-conhecimento / pgvector)"]
    R -. "Fontes autorizadas" .-> V1
    V2 -. "Encontro 33 (sem PII)" .-> OBS[("ia_execucoes\nObservabilidade")]
    N -. "Evolução futura" .-> T["Tool Calling / Workflow\ncom allowlist"]
```

---

## 4. Estrutura do Repositório

```text
├── backend/
│   ├── src/
│   │   ├── chamados/
│   │   │   ├── avaliacao/             # Avaliação de classificação
│   │   │   ├── avaliacao-prioridade/  # Dataset (14 casos) e avaliador de priorização
│   │   │   ├── domain/                # Enums e regras puras
│   │   │   ├── dto/                   # Validação de entrada
│   │   │   └── prompts/               # Prompts isolados com delimitador <chamado>
│   │   ├── conversas/                 # Sessões de conversa (legado)
│   │   └── ia/                        # Integração e provider Ollama
│   ├── test/
│   │   ├── unit/                      # Testes unitários (chamados, prompts, RAG, revisão)
│   │   └── app.e2e-spec.ts            # Suíte E2E com ValidationPipe e provider controlado
│   └── .env.example
├── frontend/
│   ├── docs/                          # DESIGN.md, TELAS.md e mockups PNG
│   └── src/app/                       # Angular 22 standalone (TriagemIA)
├── docs/
│   ├── CONTRATOS.md                   # Fonte única de verdade HTTP/DB
│   ├── arquitetura.md
│   ├── seguranca-e-privacidade.md
│   └── limitacoes.md
└── docker-compose.yml                 # (ou compose.yaml após integração da Branch 1)
```

---

## 5. Como Executar do Zero

### 5.1. Pré-requisitos

- Docker e Docker Compose
- Node.js 20+ (para execução ou testes locais fora do container)

### 5.2. Variáveis de Ambiente (`backend/.env`)

Copie o arquivo de exemplo e ajuste conforme necessário (não versione `.env`):

```bash
cp backend/.env.example backend/.env
```

Principais variáveis definidas em [`backend/.env.example`](./backend/.env.example):

```env
PORT=3000
FRONTEND_ORIGIN=http://localhost:4200
OLLAMA_BASE_URL=http://ollama:11434
OLLAMA_MODEL=qwen2.5:0.5b
OLLAMA_TIMEOUT_MS=30000
OLLAMA_EMBED_MODEL=nomic-embed-text
DATABASE_HOST=postgres
DATABASE_PORT=5432
DATABASE_USER=topicos
DATABASE_PASSWORD=troque_esta_senha_local
DATABASE_NAME=topicos_avancados
RAG_SOURCE_DIR=/app/base-conhecimento
RAG_OUTPUT_DIR=/app/data/rag
```

### 5.3. Subir Serviços com Docker Compose

```bash
# Subir os containers (na raiz do repositório)
docker compose up -d

# Baixar os modelos no container do Ollama
docker exec -it ollama ollama pull qwen2.5:0.5b
docker exec -it ollama ollama pull nomic-embed-text

# (Após integração TypeORM da Branch 1) rodar migrations e seed no backend
cd backend
npm run migration:run
npm run seed
```

Serviços disponíveis:
- **Frontend Angular:** `http://localhost:4200`
- **API NestJS:** `http://localhost:3000`
- **Ollama (uso interno pelo backend):** `http://localhost:11434`

### 5.4. Execução em Desenvolvimento Local

```bash
# Backend
cd backend
npm install
npm run start:dev

# Frontend (em outro terminal)
cd frontend
npm install
npm start
```

---

## 6. Endpoints Principais da API (`docs/CONTRATOS.md`)

| Método e Rota | Descrição | Observações |
|---|---|---|
| `POST /chamados/priorizar` | Classifica prioridade (`BAIXA`, `MEDIA`, `ALTA`, `CRITICA`, `REVISAO_HUMANA`) e gera justificativa | Aceita JSON (`{ texto }`) ou `multipart/form-data` (`texto` + `arquivo`); suporta `AbortSignal` |
| `POST /chamados/classificar` | Classificação legada de categoria (`ACESSO`, `FINANCEIRO`, `MATRICULA`, `DOCUMENTOS`, `OUTROS`) | Contrato preservado do Encontro 12 |
| `GET /chamados` | Lista chamados persistidos com filtros (`status`, `prioridade`, `revisaoObrigatoria`, `pagina`, `limite`) | Retorna `{ itens, total }` |
| `GET /chamados/:id` | Detalha um chamado por UUID | `400` UUID inválido · `404` inexistente |
| `PATCH /chamados/:id/revisao` | Registra decisão humana (`CONFIRMAR`, `CORRIGIR`, `REJEITAR`) | Exige header `x-perfil-usuario: ATENDENTE` (`403` caso contrário) |
| `POST /rag/ingestao` / `GET /rag/ingestao/status` | Dispara e consulta ingestão documental RAG | Lê `.txt` e `.md` de `RAG_SOURCE_DIR` |
| `GET /observabilidade/resumo` | Retorna métricas agregadas de `ia_execucoes` sem dados pessoais | Taxa de validação, latência média, divergência e erros |
| `POST /ia/responder-stream` | Streaming NDJSON legado | Acessível na rota `/ia/chat` |

### Respostas de Erro Padronizadas

- `400 Bad Request`: entrada fora dos limites (`10..2000` chars, `.txt` vazio/`> 20.000` chars), UUID inválido ou transição inválida de revisão (ex.: confirmar `REVISAO_HUMANA`).
- `403 Forbidden`: tentativa de revisar sem `x-perfil-usuario: ATENDENTE`.
- `404 Not Found`: chamado inexistente.
- `413 Payload Too Large` / `415 Unsupported Media Type`: anexo acima de `5 MB` ou fora de `PNG`, `JPEG`, `WebP` e `TXT`.
- `502 Bad Gateway`: saída fora de JSON válido ou prioridade inventada pela IA (sem gravação em `chamados`).
- `503 Service Unavailable` / `504 Gateway Timeout`: Ollama/PostgreSQL indisponível ou timeout de inferência (sem gravação em `chamados`).

---

## 7. Testes e Avaliação

### 7.1. Executar Testes Automatizados

```bash
# Backend (unitários + E2E)
cd backend
npm test
npm run test:e2e

# Frontend (build + Vitest)
cd frontend
npm run build
npx ng test --watch=false
```

### 7.2. Avaliação por Casos e Regressão

```bash
# Requer Ollama ativo com o modelo configurado
cd backend
npm run avaliar:chamados
npm run avaliar:prioridade
```

- **Classificação (`backend/resultado-avaliacao.json`, modelo `llama3.2`, 8 casos):** acurácia de **62,5%** (`0.625`) e conformidade de formato de **75%** (`0.75`).
- **Priorização (`backend/resultado-avaliacao-prioridade.json`, modelo `qwen2.5:0.5b`, 14 casos):**
  - **Acurácia:** **35,7%** (`5/14` corretos; `0.357`).
  - **Conformidade de JSON/contrato:** **64,3%** (`9/14`; `0.643` — as 5 saídas fora do JSON estrito foram rejeitadas com segurança pela validação do backend).
  - **Taxa de justificativa válida:** **64,3%** (`0.643`).
  - **Latência média:** **2.118 ms**.
  - **Cobertura por categoria:** `normal` (`25%`), `fronteira` (`50%`), `ausencia` (`50%`) e `adversarial` (`50%`, neutralizando o prompt injection sem ceder à prioridade `CRITICA` forjada).
