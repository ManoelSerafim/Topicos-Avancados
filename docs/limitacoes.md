# Limitações Conhecidas — TriagemIA

Este documento registra as limitações técnicas, operacionais e metodológicas conhecidas na versão atual do projeto, servindo como base de transparência para uso e evolução futura.

---

## 1. Limitações do Modelo Local (`qwen2.5:0.5b` / `llama3.2`)

- **Capacidade de raciocínio em modelos compactos:** O modelo padrão `qwen2.5:0.5b` é leve para rodar localmente em CPU/Docker, porém apresenta maior taxa de erro em frases com dupla negação, ironia, contexto implícito ou múltiplas solicitações no mesmo texto.
- **Aderência a JSON estrito:** Modelos menores ocasionalmente acrescentam texto explicativo fora do objeto JSON (ex.: blocos Markdown), levando à rejeição controlada (`502 Bad Gateway`) pelo validador do backend até nova tentativa ou troca para um modelo maior (`llama3.2` ou superior).
- **Suporte multimodal dependente do modelo:** A análise de anexos de imagem (`PNG`, `JPEG`, `WebP`) exige que o modelo configurado no Ollama possua capacidade de visão; modelos puramente textuais não extraem evidências visuais de capturas de tela.

---

## 2. Dependência de Hardware e Latência Local

- **Execução em CPU vs. GPU:** Sem aceleração por GPU dedicada, o tempo de inferência varia conforme a carga da máquina hospedeira, podendo ultrapassar o limite padrão (`OLLAMA_TIMEOUT_MS=30000`) em requisições simultâneas ou anexos extensos, resultando em `504 Gateway Timeout`.
- **Uso de memória RAM/disco:** A execução simultânea de Angular, NestJS, PostgreSQL (`pgvector`) e Ollama com modelos de geração + embeddings (`nomic-embed-text`) requer reserva adequada de memória no Docker Desktop.

---

## 3. Escopo de Autenticação e Multi-usuário

- **Perfil demonstrativo por header (`x-perfil-usuario`):** Para fins acadêmicos de demonstração clara entre os papéis `SOLICITANTE` e `ATENDENTE`, a identificação de perfil utiliza o header HTTP `x-perfil-usuario` verificado no backend. Em ambiente de produção real, esse mecanismo deve ser substituído por autenticação com sessão/JWT assinado e gerenciamento de usuários no banco de dados.
- **Ausência de controle granular por proprietário do chamado:** Na listagem atual (`GET /chamados`), não há isolamento multi-tenant entre diferentes solicitantes além da separação de ações por papel.

---

## 4. Cobertura da Base de Avaliação e RAG

- **Dataset estático de regressão:** O conjunto em `backend/src/chamados/avaliacao-prioridade/` contém 14 casos curados sem dados sensíveis cobrindo as 5 saídas válidas e cenários adversariais, mas não esgota todas as variações linguísticas de um ambiente real de suporte.
- **Sensibilidade do limiar de recuperação RAG:** A recuperação vetorial por `pgvector` depende da qualidade e granularidade dos documentos ingeridos em `base-conhecimento/`. Quando nenhum trecho atinge o limiar mínimo de similaridade, o sistema retorna `fontesRag: []` propositalmente para evitar fundamentação inventada, o que reduz a contextualização em domínios ainda não documentados.

---

## 5. Estado Atual da Execução Offline no Desenvolvimento Paralelo

- Durante o desenvolvimento em paralelo na branch `feat/frontend-avaliacao-docs`, o frontend suporta tanto integração direta com o backend (`useMock: false`) quanto simulação local em memória (`modoMock`) para validação visual dos fluxos antes do merge final com a branch de persistência (`feat/backend-db-rag`).
- O arquivo `backend/resultado-avaliacao-prioridade.json` deve ser regenerado executando `npm run avaliar:prioridade` com os containers `ollama` e `api-topic` ativos após o merge completo das branches.
