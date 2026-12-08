# Frontend Angular — TriagemIA (Priorização de Chamados com IA)

Interface web em **Angular 22** do sistema de classificação, priorização e revisão humana de chamados com IA local, conectada exclusivamente ao backend **NestJS** (`http://localhost:3000`).

> **Sistema Visual Clean Light:** [`docs/DESIGN.md`](./docs/DESIGN.md)  
> **Documentação das Telas e Mockups:** [`docs/TELAS.md`](./docs/TELAS.md)  
> **Contratos da API (fonte única):** [`../docs/CONTRATOS.md`](../docs/CONTRATOS.md)  
> **Plano de Tarefas da Branch:** [`../docs/TAREFAS-PESSOA-2-FRONTEND-AVALIACAO-DOCS.md`](../docs/TAREFAS-PESSOA-2-FRONTEND-AVALIACAO-DOCS.md)

---

## Visão Geral das Telas Documentadas

As telas seguem o padrão minimalista **Clean Light** ([`docs/DESIGN.md`](./docs/DESIGN.md)) e estão especificadas em [`docs/TELAS.md`](./docs/TELAS.md) com protótipos em [`docs/mockups/`](./docs/mockups/):

1. **Nova triagem (`/chamados/novo`)** — Formulário limpo com validação (`10..2000` chars), anexo multimodal opcional (`PNG`, `JPEG`, `WebP`, `TXT` até `5 MB`), cancelamento (`AbortController`) e exibição da proposta da IA + fontes consultadas (`POST /chamados/priorizar`).
2. **Revisão de chamado (`/chamados/:id`)** — Relato original e análise imutável da IA ao lado do painel único de decisão (`Confirmar`, `Corrigir`, `Rejeitar`) restrito ao perfil `ATENDENTE` (`PATCH /chamados/:id/revisao`).
3. **Fila de chamados (`/chamados`)** — Tabela paginada com filtros por status, prioridade e revisão obrigatória, destacando divergências entre IA e atendente (`GET /chamados`).
4. **Operação e conhecimento (`/operacao`)** — Faixa de telemetria agregada sem dados pessoais (`GET /observabilidade/resumo`) e tabela/sincronização da base RAG (`GET /rag/ingestao/status`, `POST /rag/ingestao`).
5. **Estados assíncronos e erros** — Indicador de carregamento, cancelamento sem persistência parcial e mensagens claras para `400`, `403`, `404`, `413`, `415`, `502`, `503` e `504`.

*(O fluxo anterior de streaming em `src/app/ia/chat-stream.component.ts` será mantido na aba secundária `/ia/chat`.)*

---

## Fronteira de Segurança

- O Angular comunica-se **exclusivamente** com o backend NestJS (`http://localhost:3000`).
- O navegador **nunca** acessa diretamente o Ollama (`11434`) ou o PostgreSQL (`5432`).
- Credenciais, variáveis de ambiente e prompts residem somente no backend.

---

## Comandos Locais

```bash
cd frontend

# Instalar dependências
npm install

# Servidor de desenvolvimento (http://localhost:4200)
npm start

# Build de produção
npm run build

# Testes unitários (Vitest)
npm test
```

Via Docker Compose na raiz do repositório:

```bash
docker compose up -d frontend
```
