# Evidências — Issue #5 (Quadro, criação e recuperação)

Branch da entrega: `feature/issue-5-board-task-form` (PR para `dev`, `Closes #5`).
Modo: `design:skeleton` (sem polish).

## O que foi validado

- **Loading e empty:** `Board` inicia em `loading` com o texto e as 4 colunas em esqueleto, hidrata via `load()` sem gravar estado inicial e assume `empty` com as 4 colunas (`Backlog`, `Hoje`, `Em andamento`, `Concluído`), contagens zeradas, faixa de orientação e recados de coluna vazia da Spec v0.
- **Criação em Backlog:** `TaskForm` com rótulo, placeholder e ajuda da Spec v0; título aparado; tarefa acrescentada ao fim de `Backlog`; campo limpo; confirmação `Tarefa criada em Backlog e salva neste navegador.` somente após `save()` retornar sucesso; recarga mantém tudo.
- **Título vazio:** mensagem inline `Informe um título para criar a tarefa.`, `aria-invalid="true"`, foco de volta no campo, nada criado e nada gravado, inclusive com apenas espaços.
- **Texto literal:** título com `<b>` e `&` aparece como texto, sem interpretar HTML.
- **Erro de leitura:** alerta com mensagem própria de leitura, quatro colunas visíveis, escrita bloqueada (nenhum `setItem` é chamado), rascunho preservado; `Tentar novamente` repete `load()`, recupera a tarefa salva e mantém o rascunho; storage corrompido não é sobrescrito.
- **Erro de escrita:** tarefa permanece em memória e visível na coluna, alerta da Spec v0 aparece, sucesso não é anunciado e `localStorage` fica intacto; `Tentar novamente` grava a lista mais recente sem duplicar tarefas (testado com 1 e 2 tarefas pendentes) e só então anuncia o sucesso; recarga mantém os dados.
- **Contagens derivadas:** quadro populado nas 4 colunas exibe `1, 2, 1, 1`.
- **Layout básico:** 1280×860 e 375×812 sem overflow horizontal.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.log` | Saída de lint, format:check, typecheck, Vitest (42/42), build, Playwright E2E (9/9) e `scripts/check.sh`, todos com exit 0. |
| `versions.log` | Versões de Node, npm e Biome usadas. |
| `browser-check.json` | Resultados objetivos das checagens no Chromium (mensagens, foco, contagens, storage, retry, recarga e overflow). |
| `01-empty.png` | Estado vazio em 1280×860. |
| `02-success-backlog.png` | Duas tarefas em Backlog com confirmação de sucesso em 1280×860. |
| `03-title-error.png` | Erro de título vazio inline com foco no campo. |
| `04-write-error.png` | Falha de escrita mantendo tarefa em memória + alerta e botão `Tentar novamente`. |
| `05-read-error.png` | Falha de leitura bloqueando escrita com rascunho preservado. |
| `06-read-recovered.png` | Recuperação após `Tentar novamente` mantendo o rascunho. |
| `07-board-counts.png` | Quadro com tarefas nas 4 colunas e contagens derivadas. |
| `08-mobile-375.png` | Visualização básica em 375×812. |

## Observação

`READ_ERROR` passou a ter texto distinto de `WRITE_ERROR` (nota não bloqueante do QA na #4), mantendo a mensagem da Spec v0 para falha ao salvar. O quadro entrega somente criação/leitura/recuperação; arraste e menu `Mover para` pertencem à Issue #6 (depende desta em `dev`).
