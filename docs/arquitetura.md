# Arquitetura do Sistema — TriagemIA

> **Contratos da API:** [`./CONTRATOS.md`](./CONTRATOS.md)  
> **Especificação do Frontend:** [`../frontend/docs/TELAS.md`](../frontend/docs/TELAS.md)

Este documento descreve a arquitetura em camadas, o fluxo de dados ponta a ponta, os pontos de validação e revisão humana, e os limites previstos para evolução do sistema **TriagemIA — Priorização de Chamados com IA**.

---

## 1. Fronteiras de Confiança e Visão em Camadas

O sistema é dividido em quatro serviços principais orquestrados via Docker Compose:

1. **Frontend Angular (`:4200`)** — Interface web (`SOLICITANTE` e `ATENDENTE`). Comunica-se **exclusivamente** com o backend NestJS via HTTP. Não possui acesso ao Ollama, ao banco PostgreSQL nem a prompts/chaves.
2. **Backend NestJS (`:3000`)** — Fronteira autorizativa e de validação. Concentra:
   - Validação estrita de entrada (`ValidationPipe`, limites de tamanho/MIME, `ParseUUIDPipe`);
   - Engenharia de prompts com delimitadores (`<chamado>...</chamado>`);
   - Validação estruturada da saída do modelo antes de persistir qualquer dado;
   - Regras de autorização por perfil (`x-perfil-usuario: ATENDENTE`);
   - Orquestração de persistência (TypeORM), observabilidade (`ia_execucoes`) e ingestão/recuperação RAG.
3. **Banco de Dados PostgreSQL + `pgvector` (`:5432`)** — Armazena somente dados validados (`chamados`), telemetria operacional sem dados pessoais (`ia_execucoes`) e vetores para evolução RAG (`rag_documentos` / `rag_trechos`), utilizando `synchronize: false` e migrations versionadas.
4. **Ollama (`:11434`)** — Motor de inferência local (`OLLAMA_MODEL`, ex.: `qwen2.5:0.5b`, e embeddings `nomic-embed-text`), acessível apenas pela rede interna do backend.

---

## 2. Diagrama de Arquitetura e Fluxo Ponta a Ponta

> Os componentes com linha tracejada representam evoluções incrementais previstas no contrato do projeto (recuperação vetorial com `pgvector`, observabilidade e trilha futura de automação controlada).

```mermaid
flowchart LR
    U["Usuário (Solicitante / Atendente)"] --> A["Frontend Angular (:4200)"]
    A -->|"HTTP JSON / multipart + x-perfil-usuario"| N["Backend NestJS (:3000)"]

    subgraph Backend["Fronteira Segura NestJS"]
        V1["1. Validação de Entrada\n(10..2000 chars, MIME, 5MB)"]
        P["2. Montagem de Prompt\n(Delimitador chamado)"]
        V2["3. Validação de Saída\n(JSON estrito + Enum fechado)"]
        G["Guard de Perfil\n(ATENDENTE)"]
        V1 --> P --> V2
    end

    N --> V1
    P -->|"Inferência / Visão"| O["Ollama Local (:11434)"]
    O -->|"JSON estruturado"| V2
    V2 -->|"Somente se válido"| DB[("PostgreSQL + pgvector\n(chamados)")]
    V2 -->|"Exibe sugestão e fontes"| H["Revisão Humana\n(Confirmar / Corrigir / Rejeitar)"]
    H -->|"PATCH /chamados/:id/revisao"| G
    G -->|"Atualiza decisão e divergencia_ia"| DB

    N -. "Encontro 17 e U2 (pgvector)" .-> R["Ingestão e Busca RAG\n(base-conhecimento + rag_trechos)"]
    R -. "Trechos autorizados" .-> P
    V2 -. "Encontro 33 (sem PII)" .-> OBS[("ia_execucoes\n(latência, tokens, falhas)")]
    N -. "Evolução futura" .-> T["Workflow / Tool Calling\ncom allowlist"]
```

---

## 3. Máquina de Estados da Revisão Humana

Toda sugestão produzida pela IA nasce em estado pendente (`AGUARDANDO_REVISAO`) e exige ação explícita de um atendente humano para consolidação definitiva:

```mermaid
stateDiagram-v2
    [*] --> AGUARDANDO_REVISAO: POST /chamados/priorizar (origem = IA)
    AGUARDANDO_REVISAO --> CONFIRMADO: CONFIRMAR (proibido se REVISAO_HUMANA)
    AGUARDANDO_REVISAO --> CORRIGIDO: CORRIGIR (define BAIXA|MEDIA|ALTA|CRITICA)
    AGUARDANDO_REVISAO --> REJEITADO: REJEITAR (observação obrigatória)
```

---

## 4. Decisões de Persistência e Contratos

- **`chamados`:** Preserva separação explícita entre entrada original (`texto_original` + metadado de anexo sem binário bruto), proposta imutável da IA (`prioridade_proposta`, `justificativa_proposta`), decisão humana (`prioridade_confirmada`, `justificativa_confirmada`, `revisado_por`, `revisado_em`), origem da última alteração (`IA` ou `REVISAO_HUMANA`) e flag de auditoria `divergencia_ia`.
- **Falha atômica sem gravação parcial:** Se a validação de entrada falhar (`400`, `413`, `415`), o modelo estiver fora do ar (`503`), ocorrer timeout (`504`) ou o JSON retornado estiver fora do contrato (`502`), **nenhum registro é inserido em `chamados`**.
- **`ia_execucoes`:** Registra apenas métricas técnicas (`operacao`, `modelo`, `versao_prompt`, `duracao_ms`, `tokens_entrada`, `tokens_saida`, `validacao_ok`, `categoria_erro`, `etapa_falha`), sem armazenar texto do chamado nem prompt completo.
