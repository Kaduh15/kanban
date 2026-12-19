# Evidências — Issue #6 (Mover por arraste e menu acessível)

Branch da entrega: `feature/issue-6-move-drag-menu` (PR para `dev`, `Closes #6`).
Modo: `design:skeleton` (sem polish).

## O que foi validado

- **Menu `Mover para`:** lista somente os três outros destinos (coluna atual omitida), destaca a coluna de origem (`data-menu-open="true"` + contorno), atualiza `aria-expanded`, fecha ao escolher, por clique externo ou `Esc`, e não move nesses cancelamentos.
- **Teclado:** `Enter` abre o menu e foca o primeiro destino; `ArrowDown`/`ArrowUp`/`Home`/`End` navegam; `Enter` no destino move; `Esc` fecha e restaura o foco no acionador; após mover, o foco vai para o card na coluna de destino.
- **Toque:** menu abre e move por `tap` em viewport 390×844 com `hasTouch`, sem overflow horizontal.
- **Arraste nativo:** arrastar pelo marcador (6 pontos) e soltar em outra coluna move usando `move()`; soltar na mesma coluna não altera dados, não grava e não anuncia sucesso; foco vai para o card movido.
- **Contrato e identidade:** `data-task-id` e o ID no `localStorage` permanecem os mesmos após cada movimento; título e posição ao fim do destino são preservados; contagens atualizadas em todas as colunas.
- **Quarta tarefa em Hoje:** 4 tarefas movidas para `Hoje` (1 por arraste + 3 pelo menu) sem bloqueio, contagem `4`, zero alertas, recarga mantém as 4 na ordem.
- **Falha de escrita e retry:** movimento aparece imediatamente em memória na coluna de destino; alerta da Spec v0 aparece e sucesso não é anunciado; `Tentar novamente` com falha não duplica cards; após liberar gravação, retry salva sem duplicar e só então anuncia `Tarefa movida para <destino> e salva neste navegador.`; duas movimentações falhas seguidas gravam a lista mais recente no retry único.
- **Recarga:** persistência conferida após menu e após arraste; mensagens de sucesso não reaparecem ao recarregar.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.log` | Saída de lint, format:check, typecheck, Vitest (42/42), build, Playwright E2E (16/16) e `scripts/check.sh`, todos com exit 0. |
| `versions.log` | Versões de Node, npm e Biome usadas. |
| `browser-check.json` | Resultados objetivos no Chromium (destinos, destaque, foco, IDs, contagens, quarta tarefa, falha/retry e overflow). |
| `01-menu-open.png` | Menu aberto em card de `Em andamento`, mostrando `Backlog`, `Hoje` e `Concluído` e a origem destacada. |
| `02-moved-success.png` | Card movido para `Hoje` com confirmação de sucesso e foco no card. |
| `03-drag-success.png` | Card movido por arraste nativo para `Hoje` com confirmação. |
| `04-fourth-in-today.png` | Quatro tarefas em `Hoje` sem bloqueio. |
| `05-write-error-move.png` | Falha de escrita ao mover: card em memória no destino + alerta com `Tentar novamente`. |
| `06-mobile-menu.png` | Menu aberto em viewport 390×844. |

## Observação

O rodapé da Spec v0 (`Arraste um card pelo marcador à esquerda ou use Mover para...`) foi incluído agora que ambos os caminhos existem. Sem alterações de contrato em `model.ts`/`storage.ts` além da constante de rótulos `COLUMN_LABELS`. A Fatia 1 (#7) não foi tocada.
