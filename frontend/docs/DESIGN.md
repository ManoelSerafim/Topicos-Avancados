# DESIGN.md — TriagemIA (Clean Light · Linear / Vercel Spec)

> Sistema visual adotado para o frontend Angular de **Priorização de Chamados com IA**, inspirado nos princípios de `frontend-design`, `awesome-design-md` (perfis Linear / Vercel) e auditoria anti-"AI slop" (`impeccable`).

---

## 1. Atmosfera e Princípios Visuais

- **Atmosfera:** **Linear Light / Vercel Minimal** — precisão tipográfica, superfícies monocromáticas claras (`Zinc`), bordas `1px` hairline sem sombras pesadas e foco absoluto na leitura e triagem rápida.
- **Hierarquia silenciosa:** 90%+ da tela usa tons neutros (`#FAFAFA`, `#FFFFFF`, `#09090B`, `#52525B`, `#71717A`). A cor aparece **somente** para comunicar prioridade, estado operacional ou ação principal.
- **Linguagem humana na UI:** Rótulos, botões e status exibem texto natural em português. Nomes técnicos de propriedades (`prioridadeConfirmada`, `revisaoHumanaObrigatoria`, `x-perfil-usuario`) pertencem à documentação de contratos, nunca à superfície visual do usuário.

---

## 2. Design Tokens Oficiais

### 2.1. Superfícies, Texto e Ações

| Token CSS | Valor | Uso |
|---|---|---|
| `--bg-canvas` | `#FAFAFA` | Fundo geral da aplicação |
| `--bg-surface` | `#FFFFFF` | Topbar, containers principais, tabelas e cards |
| `--bg-muted` | `#F4F4F5` | Controles segmentados, hovers sutis e rodapés discretos |
| `--border-hairline` | `#E4E4E7` | Bordas externas de containers, inputs e topbar (`1px`) |
| `--border-subtle` | `#F4F4F5` | Divisórias internas horizontais/verticais |
| `--text-primary` | `#09090B` | Títulos, valores principais e textos ativos |
| `--text-secondary` | `#52525B` | Descrições, textos de apoio e parágrafos |
| `--text-muted` | `#71717A` | Metadados, contadores, datas e rótulos auxiliares |
| `--action-primary` | `#18181B` | Botão de ação principal (texto `#FFFFFF`) |
| `--action-hover` | `#27272A` | Estado hover da ação principal |

### 2.2. Semântica de Prioridade (Dots `6px` + Texto Escuro)

Em vez de múltiplos pills coloridos pesados, as prioridades são comunicadas por um indicador circular de `6px` (ou `8px` no cabeçalho de resultado) acompanhado de texto em `#09090B`:

| Prioridade | Cor do Dot | Uso |
|---|---|---|
| `CRITICA` | `#DC2626` | Indisponibilidade ampla / risco imediato |
| `ALTA` | `#EA580C` | Pessoa ou processo essencial bloqueado |
| `MEDIA` | `#CA8A04` | Impacto parcial com alternativa |
| `BAIXA` | `#16A34A` | Dúvida sem bloqueio / melhoria |
| `REVISAO_HUMANA` | `#7C3AED` | Impacto ambíguo; exige decisão do atendente |

*(Único destaque em pill permitido na tela de triagem: tag hairline `Revisão obrigatória` em `#DC2626` sobre `#FEF2F2` com borda `#FECACA`.)*

### 2.3. Tipografia, Grid e Raios

- **Display / Corpo:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
  - Títulos de página: `22px`, peso `600`, `letter-spacing: -0.025em`
  - Títulos de seção/card: `14px–15px`, peso `600`, `letter-spacing: -0.01em`
  - Corpo e formulários: `13.5px–14px`, peso `400`/`500`, `line-height: 1.55`
- **Monospace (uso restrito):** `'JetBrains Mono', Consolas, monospace` apenas para IDs curtos (`#550e8400`), métricas (`1.840 ms`, `93,8%`), códigos HTTP e nomes de arquivos (`regras-priorizacao.md`).
- **Escala de espaçamento (Grid de 8px):** `8px`, `12px`, `16px`, `24px`, `32px`, `40px`.
- **Raios de borda:** `6px` para botões, inputs e tags; `10px` para containers principais.
- **Elevação:** Bordas `1px solid #E4E4E7` no lugar de sombras; sombra máxima permitida `0 1px 2px rgba(0, 0, 0, 0.03)`.

---

## 3. Estrutura do Shell (`52px` Topbar + Canvas Centralizado)

- **Topbar fixa de `52px`** (`#FFFFFF`, `border-bottom: 1px solid #E4E4E7`):
  - **Esquerda:** Marca minimalista (`22×22px` `#18181B` + `TriagemIA`) + links de navegação (`Nova triagem`, `Fila`, `Operação`, `Chat`). Aba ativa com texto `#09090B` e indicador inferior de `2px`.
  - **Direita:** Estado do serviço (`● Online · qwen2.5:0.5b`) e seletor segmentado `Solicitante | Atendente`.
- **Área de conteúdo:** Centralizada (`max-width: 1080px`), `padding: 32px 24px 48px`, sobre `#FAFAFA`.

---

## 4. Checklist Anti-"AI Slop" (`Impeccable`)

1. **Zero *Nested Cards*:** Nunca colocar um card com borda dentro de outro card com borda. Seções internas são separadas por `border-top: 1px solid #F4F4F5` e espaçamento `16px–20px`.
2. **Zero Sopa de Badges:** No máximo um micro-indicador semântico por linha; status e prioridades usam dot + texto limpo.
3. **Zero Gradientes Decorativos ou Emojis em Cards:** Superfícies sólidas, ícones SVG lineares de `14px–16px` em `#71717A`.
4. **Zero Vazamento de Contrato na UI:** Nunca mostrar nomes de campos JSON, cabeçalhos HTTP ou flags booleanas literais em labels para o usuário final.
5. **Densidade Calibrada:** Tabelas e métricas operacionais usam faixas contínuas divididas por linhas hairline de `1px`, nunca grids repetitivos de mini-cards idênticos.
