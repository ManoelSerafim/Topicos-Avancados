# Plano de Tarefas — Pessoa 1 (`feat/backend-db-rag`)

> **Fonte única de contratos:** [docs/CONTRATOS.md](./CONTRATOS.md)  
> **Escopo:** Infraestrutura (`compose.yaml`), PostgreSQL + **TypeORM** (migrations e seed), persistência e revisão humana em `chamados`, ingestão documental RAG (Encontro 17), observabilidade técnica (Encontro 33) e evolução vetorial `pgvector` (Encontros 20–27).

---

## Arquivos sob responsabilidade exclusiva desta branch

Para evitar conflitos de merge com a branch `feat/frontend-avaliacao-docs`, esta branch atua prioritariamente em:
- `compose.yaml` (substituindo `docker-compose.yml`)
- `base-conhecimento/` (`.md` e `.txt` demonstrativos de priorização)
- `backend/package.json` / `backend/package-lock.json`
- `backend/src/database/` (configuração TypeORM, `data-source.ts`, migrations e seed)
- `backend/src/chamados/` (entities, DTOs de revisão/listagem, guard de perfil, `chamados.service.ts`, `chamados.controller.ts`, `chamados.module.ts`) — **sem mexer em `avaliacao-prioridade/`**
- `backend/src/rag/` (módulo completo de ingestão e consulta RAG)
- `backend/src/observabilidade/` (registro de execuções e `GET /observabilidade/resumo`)
- `backend/src/ia/providers/` (suporte a cancelamento `AbortSignal` e embeddings no Ollama)
- `backend/src/app.module.ts`

---

## Fase 1 — Infra (`compose.yaml`) + PostgreSQL (`pgvector`) + TypeORM

### 1.1. Migrar `docker-compose.yml` para `compose.yaml`
- Renomear `docker-compose.yml` para `compose.yaml` (conforme exigência do Encontro 16).
- Adicionar serviço `postgres`:
  - Imagem: `pgvector/pgvector:pg16`
  - Variáveis de ambiente usando defaults locais ou `.env`: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`
  - Volume persistente: `postgres_data:/var/lib/postgresql/data`
  - `healthcheck` com `pg_isready`
- Atualizar serviço `api-topic` (backend):
  - `depends_on` aguardando `postgres` (`condition: service_healthy`) e `ollama`.
  - Montar `./base-conhecimento:/app/base-conhecimento:ro` (somente leitura) e volume `rag_data:/app/data/rag`.
  - Garantir execução das migrations ao subir ou documentar script automático claro sem depender de passos manuais ocultos.

### 1.2. Configurar TypeORM + Migrations + Seed
- Instalar no `backend/`:
  ```bash
  npm install typeorm @nestjs/typeorm pg
  ```
- Criar `backend/src/database/data-source.ts` lendo variáveis `DATABASE_*` (`backend/.env.example`) com **`synchronize: false`** obrigatório.
- Configurar `TypeOrmModule.forRootAsync(...)` em `AppModule`.
- Adicionar scripts em `backend/package.json`:
  - `typeorm`: `ts-node -r tsconfig-paths/register ./node_modules/typeorm/cli.js -d src/database/data-source.ts`
  - `migration:generate`: `npm run typeorm -- migration:generate`
  - `migration:run`: `npm run typeorm -- migration:run`
  - `migration:revert`: `npm run typeorm -- migration:revert`
  - `seed`: `ts-node -r tsconfig-paths/register src/database/seed.ts`
- Criar **Migration inicial** contendo:
  1. `CREATE EXTENSION IF NOT EXISTS vector;`
  2. Tabela `chamados` (conforme Seção 3.1 de `docs/CONTRATOS.md`)
  3. Tabela `ia_execucoes` (conforme Seção 3.2 de `docs/CONTRATOS.md`)
- Criar `backend/src/database/seed.ts` com 4–5 chamados demonstrativos **sem dados pessoais** cobrindo estados `AGUARDANDO_REVISAO`, `CONFIRMADO`, `CORRIGIDO` e `REJEITADO`.

**Critério de aceite Fase 1:**
- `docker compose up -d` sobe `postgres`, `ollama`, `api-topic` e `frontend`.
- Migrations criam todas as tabelas do zero sem `synchronize: true`.
- Seed popula dados demonstrativos limpos.

---

## Fase 2 — Persistência, Revisão Humana, Anexo e Cancelamento

### 2.1. Entidades e Persistência Segura (`POST /chamados/priorizar`)
- Criar `ChamadoEntity` (`backend/src/chamados/entities/chamado.entity.ts`) mapeando exatamente as colunas de `docs/CONTRATOS.md`.
- Aceitar requisição `application/json` ou `multipart/form-data` com `texto` + `arquivo` opcional.
- Concluir suporte a **anexo** (`image/png`, `image/jpeg`, `image/webp` e `text/plain` até 20.000 chars / 5 MB):
  - Remover o bloco temporário que retornava `REVISAO_HUMANA` fixo sem validar JSON.
  - Garantir que, mesmo com imagem ou TXT, a resposta do Ollama seja validada com `parseAndValidatePriorizacao()` e `isChamadoPrioridade()`.
- **Regra crítica (Encontro 18):**
  - Validar entrada -> chamar modelo -> validar saída estruturada -> **somente então** salvar no PostgreSQL.
  - Em caso de timeout (`504`), Ollama fora (`503`), resposta inválida (`502`), ou erro de banco (`503`), **nunca gravar linha parcial em `chamados`**.
- Suportar cancelamento de requisição (`AbortSignal`) propagado até o `OllamaProvider` (interrompendo a inferência quando o cliente cancelar).
- Definir `revisaoHumanaObrigatoria = (prioridade === 'REVISAO_HUMANA' || prioridade === 'CRITICA')`.
- Retornar `ChamadoResponseDto` completo (`201 Created`).

### 2.2. Consulta e Fluxo de Revisão Humana
- Implementar `GET /chamados` com filtros (`status`, `prioridade`, `revisaoObrigatoria`, `pagina`, `limite`) retornando `{ itens, total }`.
- Implementar `GET /chamados/:id` (validando `ParseUUIDPipe`, retornando `404` se não existir).
- Implementar `PATCH /chamados/:id/revisao` protegido por `PerfilAtendenteGuard` (checando header `x-perfil-usuario === 'ATENDENTE'`, retornando `403 Forbidden` caso contrário):
  - Validar `RevisarChamadoDto` (`acao`, `prioridadeConfirmada`, `justificativaConfirmada`, `revisor`, `observacao`).
  - Aplicar regras exatas da Seção 4.5 de `docs/CONTRATOS.md`:
    - Bloquear `CONFIRMAR` quando `prioridadeProposta === 'REVISAO_HUMANA'` (`400 Bad Request`).
    - Exigir `prioridadeConfirmada` válida em `CORRIGIR` e calcular `divergenciaIa`.
    - Exigir `observacao` em `REJEITAR`.
    - Atualizar `origemUltimaAlteracao = 'REVISAO_HUMANA'`, `revisadoPor`, `revisadoEm`.

**Critério de aceite Fase 2:**
- Nenhum chamado inválido ou com erro de IA é gravado no banco.
- `SOLICITANTE` recebe `403` ao tentar `PATCH /chamados/:id/revisao`.
- Todas as respostas batem 100% com `ChamadoResponseDto` de `docs/CONTRATOS.md`.

---

## Fase 3 — Ingestão Documental RAG (Encontro 17)

### 3.1. Base de Conhecimento Demonstrativa (`base-conhecimento/`)
Criar na raiz do repositório documentos `.md` e `.txt` **sem dados sensíveis**, úteis para priorização:
- `base-conhecimento/regras-priorizacao.md` (critérios oficiais de `CRITICA`, `ALTA`, `MEDIA`, `BAIXA` e `REVISAO_HUMANA`)
- `base-conhecimento/criterios-impacto.md` (exemplos de abrangência, bloqueio total vs. alternativo)
- `base-conhecimento/escalonamento.txt` (procedimentos para casos críticos e encaminhamento para revisão humana)

### 3.2. Módulo `backend/src/rag/`
Implementar conforme Encontro 17:
- `tipos.ts`: `DocumentoCatalogado`, `TrechoDocumento`, `ResultadoIngestao`.
- `ingestao.service.ts`:
  - Lê `RAG_SOURCE_DIR` (`.txt`, `.md`), normaliza quebras de linha/espaços, calcula checksum SHA-256, divide em trechos de até 1.200 caracteres preservando ordem e origem.
  - Grava `documentos.json` e `trechos.jsonl` em `RAG_OUTPUT_DIR`.
  - Trata **diretório ausente** e **arquivo ilegível** de forma controlada sem expor caminhos internos do sistema de arquivos ao cliente.
- `rag.controller.ts`: `POST /rag/ingestao` e `GET /rag/ingestao/status`.
- Registrar `RagModule` em `AppModule`.

**Critério de aceite Fase 3:**
- Primeira execução de `POST /rag/ingestao` processa os 3 documentos; segunda execução sem alterações reporta `documentosIgnorados: 3`.
- `GET /rag/ingestao/status` retorna catálogo resumido.

---

## Fase 4 — Observabilidade (E33) e Evolução U2 (`pgvector` + RAG aplicado)

### 4.1. Observabilidade Técnica (`backend/src/observabilidade/`)
- Criar `IaExecucaoEntity` e serviço de registro.
- Gravar em `ia_execucoes` cada execução (sucesso ou falha): `operacao`, `modelo`, `versaoPrompt`, `duracaoMs`, `tokensEntrada`, `tokensSaida`, `validacaoOk`, `categoriaErro`, `etapaFalha`.
- **Proibido gravar texto do chamado, prompt completo ou dados pessoais em `ia_execucoes` ou logs do console.**
- Expor `GET /observabilidade/resumo`.

### 4.2. Embeddings e Busca Vetorial com `pgvector` (Encontros 20–27)
- Adicionar método `gerarEmbedding()` em `OllamaProvider` usando `OLLAMA_EMBED_MODEL` (`POST /api/embeddings` ou `/api/embed`).
- Criar migration para tabelas `rag_documentos` e `rag_trechos` (`embedding vector(768)`).
- Persistir trechos vetorizados durante a ingestão e implementar recuperação Top-K (com score mínimo de similaridade) ao priorizar chamados.
- Inserir trechos recuperados no prompt de priorização (delimitados como contexto não confiável) e preencher `fontesRag` no `ChamadoResponseDto`. Se nenhuma fonte atingir o limiar de relevância, retornar `fontesRag: []` sem inventar fonte.

---

## Checklist de PR para `main`

- [ ] Código compilando com `npm run build` sem erros
- [ ] Migrations testadas do zero em banco limpo (`migration:run`)
- [ ] Variáveis sensíveis fora do Git (apenas `.env.example` atualizado)
- [ ] Contratos de `docs/CONTRATOS.md` respeitados integralmente
- [ ] PR aberto para revisão da Pessoa 2 antes do merge na `main`
