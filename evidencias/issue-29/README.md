# Evidências — Issue #29 (Contador, aviso acessível e reconciliação de Hoje)

Branch da entrega: `feature/issue-29-limite-hoje-ui` (PR #31 para `dev`, `Closes #29`).
Modo: `design:skeleton` (sem polish, sem temas/tokens finais).
Commit validado: `d9f7f6f`.

## O que foi validado

- **Contador `n/3`:** pílula sempre visível no cabeçalho de `Hoje` (`0/3` a `3/3` e valores reais acima do limite, ex.: `5/3`), com apoio visual neutro (0 a 2), âmbar (`3/3`) e vermelho (acima do limite). Durante `loading` e erro de carga nenhum número é inventado; `Hoje` vazia mostra `0/3` e nenhuma linha de ajuda. Com `3/3` aparece `Limite atingido · libere espaço em Hoje`; acima de 3, `Acima do limite · novas entradas bloqueadas`.
- **Bloqueio por menu `Mover para`:** com `3/3` ou mais, a opção `Hoje` continua visível e acionável com selo `n/3 · bloqueado` e explicação `Limite atingido: escolher Hoje mantém o card aqui.` Escolher por clique, toque ou teclado fecha o menu, mantém o card na origem e o foco no card, não chama a API (0 `PATCH`) e exibe a faixa âmbar amigável com `role="alert"`. Em 390px aparece a versão curta do aviso.
- **Bloqueio por arraste:** soltar um card de outra coluna em `Hoje` cheia mantém origem e foco, contador inalterado (`3/3`) e nenhum `PATCH`; ao liberar espaço o mesmo arraste volta a mover.
- **Acima do limite / importação:** lote legado com 5 tarefas em `Hoje` é importado integralmente (`5/3`), todas as 5 seguem visíveis, a faixa âmbar explica que nada foi movido ou apagado, a ajuda e o rodapé ficam no estado acima do limite e apenas novas entradas são bloqueadas; `Hoje` em `5/3 → 4/3 → 3/3` mantém o bloqueio e em `2/3` libera automaticamente.
- **`409 TODAY_LIMIT_REACHED` entre duas abas:** com a conta em `2/3`, a aba A move um card e confirma `3/3`; a aba B ainda com `2/3` tenta mover outro card e recebe `409`. A tentativa pendente é descartada, o card e o foco permanecem na origem, o aviso acessível aparece, o quadro é relido para `3/3` preservando o aviso, sem `Tentar novamente`, sem retry automático e sem tarefa duplicada.
- **Liberação automática:** ao mover tarefas para fora de `Hoje` até `2/3`, menu e arraste voltam a aceitar entradas sem botão de desbloquear; `5/3` e `3/3` continuam bloqueando.
- **Falhas e sessão:** `401` continua encerrando a sessão e limpando o quadro; falhas transitórias mantêm o erro existente com `Tentar novamente`; `OPERATION_CONFLICT` não é confundido com o limite de `Hoje`.

## Validação real com API + PostgreSQL 17

- A suíte Playwright real (`e2e-real/auth-board.spec.ts`, comando `npm run test:e2e:real`) roda no job **`CI/database`** contra **PostgreSQL 17 real migrado, API real e Vite real**, sem interceptação de API e sem testes pulados.
- **Resultado no commit `d9f7f6f`:** run [50563861979](https://github.com/Kaduh15/kanban/actions/runs/50563861979), job [database](https://github.com/Kaduh15/kanban/actions/runs/50563861979/job/156020294322) verde, com **6/6 cenários reais**, incluindo os dois novos:
  1. `limite de Hoje real: contador, menu, arraste, teclado, 409 entre abas, mobile e liberação`, com duas abas da mesma conta, `409` real, reconciliação para `3/3`, bloqueio por menu/teclado/arraste, aviso curto em 390px, liberação automática e recarga;
  2. `importação real acima do limite 5/3 mantém tudo visível, bloqueia entradas e libera em 2/3`, com importação real, `5/3 → 4/3 → 3/3 → 2/3` e nova entrada aceita em `2/3`.
- CI do commit: `validate`, `app`, `database` e `sync` verdes. Log em `ci-database-job.txt`.
- **Ambiente local de Dev/QA:** sem permissão no socket Docker e sem binários PostgreSQL locais; a validação real obrigatória roda no job `CI/database`.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.txt` | Validação local no commit `d9f7f6f`: lint e format:check (60 arquivos), typecheck, Vitest 121/121 + servidor 1/1, build, Playwright E2E simulado 46/46 e `scripts/check.sh`, todos com exit 0. |
| `versions.txt` | Versões de Node e npm usadas. |
| `browser-check.json` | Resultados objetivos no Chromium: `5/3` com 5 cards e faixa/rodapé de acima do limite; menu `3/3 · bloqueado`, aviso `role="alert"`, card na origem e focado, 0 `PATCH`; mobile 390 com aviso curto e sem overflow. |
| `ci-database-job.txt` | Log do job `CI/database` no commit `d9f7f6f` com os 6 cenários Playwright reais verdes. |
| `01-hoje-5-3-acima-limite.png` | Quadro com `Hoje` em `5/3` acima do limite, todas as tarefas visíveis, faixa âmbar e contador vermelho. |
| `02-menu-hoje-bloqueado-3-3.png` | Menu `Mover para` com a opção `Hoje` e selo `3/3 · bloqueado` e explicação. |
| `03-aviso-bloqueio-3-3.png` | Faixa âmbar de bloqueio após tentativa, card mantido em Backlog e contador `3/3`. |
| `04-mobile-390-bloqueio.png` | Referência mobile 390px com contador, aviso curto e bloqueio por toque. |

## Escopo preservado

- `server/` não foi alterado nesta entrega; nenhuma nova dependência; sem `impeccable`, sem tokens/temas finais; sem merge ou deploy.
