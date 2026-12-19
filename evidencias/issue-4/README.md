# Evidências — Issue #4 (Base React, CI e armazenamento local)

Branch da entrega: `feature/issue-4-base-react-dev` (PR para `dev`).

## O que foi validado

- **Base React 19 + TypeScript 5.9 + Vite 7 + Biome 2 + Vitest 4 + Playwright 1** com versões fixadas em `package-lock.json`.
- **Modelo (`src/features/board/model.ts`)**: `create` com trim, título obrigatório, ID inválido/duplicado; `move` com movimentação entre colunas, imutabilidade, ID ausente, mesma coluna, destino inválido e ausência de limite em `Hoje`.
- **Armazenamento (`src/features/board/storage.ts`)**: chave `kanban.board.v1`, snapshot `{version:1,tasks}`, chave ausente como lista vazia, validação de versão/tipos/títulos/colunas/IDs únicos, `READ_ERROR`, `WRITE_ERROR`, quota excedida, `SecurityError` e acesso ao `localStorage` bloqueado.
- **CI (`.github/workflows/ci.yml`)**: preserva `./scripts/check.sh` e acrescenta job `app` com `npm ci`, lint, format:check, typecheck, test, build, instalação do Chromium e E2E.
- **Abertura local no Chromium**: build de produção servido por `vite preview` em `127.0.0.1:4783`, sem erros de página, PIN 1280×800 e 375×667 sem estouro horizontal, e roundtrip real de `localStorage` no navegador.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.log` | Saída de lint, format:check, typecheck, test (40/40), build, test:e2e (1/1) e `scripts/check.sh`, todos com exit 0. |
| `versions.log` | Versões de Biome, Node e npm usadas na validação local. |
| `browser-check.json` | Checagem no Chromium: título, H1, 0 erros de página, roundtrip do `localStorage` e ausência de overflow em 375px. |
| `app-1280x800.png` | Print do app aberto no Chromium em 1280×800. |
| `app-375x667.png` | Print do app aberto no Chromium em 375×667. |

## Observação de escopo (`design:skeleton`)

A Issue #4 entrega a base executável, o contrato de modelo/armazenamento e a CI. O quadro visual com as 4 colunas, criação de tarefa e movimentação em `src/main.tsx`/`Board.tsx` pertence à Issue #5 (depende desta em `dev`); a Issue #6 depende da #5. O `src/main.tsx` desta entrega é apenas a casca que comprova build e abertura no Chromium.
