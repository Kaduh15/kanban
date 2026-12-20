# Evidências — Issue #37 (Busca e filtros combinados sem alterar vagas de Hoje)

Branch da entrega: `feature/issue-37-busca-filtros` (PR #40 para `dev`, `Closes #37`).
Modo: `design:skeleton` (sem polish, sem temas/tokens finais).
Commit validado: `a54540e` (implementação `00e3c0d` + ajuste de expectativa do E2E real mobile).

## O que foi validado

- **Busca por texto:** procura trecho no título OU na descrição, sem diferenciar maiúsculas/minúsculas, normalizando NFC e caixa pt-BR e preservando acentos (`ORÇAMENTO` encontra `orçamento`, `orcamento` não encontra `orçamento`). Termo vazio ou só espaços é neutro; a ordem e a lista original da conta são preservadas.
- **Filtros combinados:** prioridade exata (`Baixa`, `Média`, `Alta`) e etiqueta exata normalizada por trim, NFC e caixa pt-BR, combinadas entre si e com a busca por E lógico. As opções de etiqueta vêm de todas as tarefas atuais da conta, sem duplicar por caixa/NFC, preservando a grafia; uma etiqueta ativa que deixe de existir no quadro continua visível no seletor para permitir limpar o critério. Critério neutro (`Todas`, vazio) não restringe.
- **Barra de filtros e Limpar filtros:** campo `Buscar por texto` com placeholder `Buscar título ou descrição…`, seletores rotulados `Prioridade` e `Etiqueta`, indicador `Filtro ativo · N critérios` e botão `Limpar filtros` visível apenas com filtro ativo. Quando não há nenhum resultado, há exatamente um `Limpar filtros`, dentro do painel de nenhum resultado. Limpar zera busca, prioridade e etiqueta e restaura o quadro completo imediatamente.
- **Contador e bloqueio reais de `Hoje`:** o quadro completo continua sendo a fonte de `todayCount`/`todayState` e das regras de movimento. Com `3/3` e apenas 1 card visível (`Revisar orçamento mensal`) sob `ORÇAMENTO + Alta + #Casa`, o contador continua `3/3` (`limit`), o helper mostra `Mostrando 1 de 3 tarefas salvas em Hoje (filtro ativo).` e o banner mostra `Filtro ativo: mostrando 2 de 5 tarefas. O contador de Hoje (3/3) continua exibindo o total real salvo na conta (não apenas os cards filtrados).`. O menu exibe `Hoje 3/3 · bloqueado`; clicar ou arrastar mantém o card no Backlog, mostra o aviso de limite e não envia `PATCH`.
- **Exclusão e edição sob filtro:** editar o título do card de `Hoje` mantendo os critérios atualiza o card no lugar e preserva busca/prioridade/etiqueta ativos. Excluir esse card em `Hoje (3/3)` mostra a confirmação com `cairá de 3/3 para 2/3` e liberação de nova entrada; após confirmar, o contador cai para `2/3` (`neutral`), o helper passa a `Mostrando 0 de 2 tarefas salvas em Hoje (filtro ativo).`, os critérios permanecem ativos e, ao limpar filtros, mover a tarefa do Backlog para `Hoje` volta a `3/3` (`limit`).
- **Importação acima do limite sob filtro:** com `Hoje 5/3` (`over`), filtrar por `Legado Hoje 5` mostra 1 card, mantém o contador `5/3`, o helper `Mostrando 1 de 5 tarefas salvas em Hoje (filtro ativo).` e o banner `Filtro ativo: mostrando 1 de 6 tarefas. O contador de Hoje (5/3)...`. Limpar restaura os 6 cards e o bloqueio de novas entradas permanece.
- **Estados e distinção de vazio:** `loading` não mostra a barra de filtros; quadro vazio mostra `Seu quadro está vazio...` sem painel de nenhum resultado e mantém `0/3`; nenhum resultado mostra `Nenhuma tarefa encontrada para “xyz” + Alta + #Casa.`, orientação e `Limpar filtros`, com `Hoje` ainda em `3/3`; colunas sem correspondência mostram `Nenhum resultado em <coluna>`; erro de leitura/gravação mantém o comportamento e os dados anteriores já cobertos pela suíte.
- **Reset e isolamento:** filtros não são persistidos: recarregar, sair, trocar de conta e `401`/expiração de sessão limpam os três critérios. O teste de troca de conta A/B confirma que os critérios de Ana não aparecem para Bruno e que tarefas ocultas/pesquisadas de Ana não vazam.
- **Mobile 390px:** barra de filtros empilhada, seletores e busca utilizáveis por toque, painel de nenhum resultado e `Limpar filtros` acionáveis sem overflow horizontal em todos os estados ativos, vazios e após limpar.

## Validação real com API + PostgreSQL 17

- A suíte Playwright real (`e2e-real/auth-board.spec.ts`, `npm run test:e2e:real`) roda no job **`CI/database`** contra **PostgreSQL 17 real migrado, API real e Vite real**, sem interceptação de API e sem testes pulados.
- **Resultado no commit `a54540e`:** run [50574108340](https://github.com/Kaduh15/kanban/actions/runs/50574108340), job [database](https://github.com/Kaduh15/kanban/actions/runs/50574108340/job/156052491663) verde, com **9/9 cenários reais**, incluindo:
  - novo cenário `busca e filtros reais`: cadastro real, criação de 5 tarefas com opcionais no PostgreSQL, 3 em `Hoje`, filtros `ORÇAMENTO + Alta + #Casa` mostrando 1 de 3 em `Hoje` (2 de 5 no total), bloqueio da quarta entrada por menu e arraste, `não existe` sem resultados mantendo `3/3`, `Limpar filtros`, edição e exclusão sob filtro (`3/3 → 2/3`), novo `Limpar filtros`, movimento liberado para `3/3`, recarga sem filtros persistidos e verificação mobile 390 sem overflow;
  - cenário real de importação `5/3` estendido para aplicar filtro com `Hoje 5/3`, helper `1 de 5`, banner de total real e `Limpar filtros` restaurando os 6 cards;
  - demais cenários reais de sessão, abas, isolamento A/B, importação legada, limite de `Hoje`, cards completos e exclusão acima do limite.
- CI do commit: `validate`, `app`, `database` e `sync` verdes. Log em `ci-database-job.txt`.
- **Ambiente local de Dev/QA:** sem permissão no socket Docker e sem binários PostgreSQL locais; a validação real obrigatória roda no job `CI/database`.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.txt` | Validação local no commit `a54540e`: lint e format:check (69 arquivos), typecheck, Vitest 144/144 + servidor 1/1, build, Playwright E2E simulado 60/60 e `scripts/check.sh`, todos com exit 0. |
| `versions.txt` | Versões de Node e npm usadas. |
| `browser-check.json` | Resultados objetivos no Chromium: estado inicial neutro, filtros combinados (`ORÇAMENTO`, `Alta`, `Casa`) com 2 de 5 visíveis, `Hoje 3/3` real e helper `1 de 3`, banner e status `3 critérios`; bloqueio por menu (`3/3 · bloqueado`, aviso, card no Backlog, 0 `PATCH`); nenhum resultado (`“xyz” + Alta + #Casa`, 1 `Limpar filtros`, `Hoje 3/3` e `0 de 3`); após limpar (campos vazios, banner/painel ausentes, 5 cards, `Hoje 3/3`); mobile sem overflow; quadro vazio distinto; e importação/estado `5/3` com filtro mantendo `5/3` real. |
| `ci-database-job.txt` | Log do job `CI/database` no commit `a54540e` com os 9 cenários Playwright reais verdes contra PostgreSQL 17, API e Vite reais. |
| `01-filtros-combinados.png` | Desktop 1280 com busca `ORÇAMENTO`, prioridade `Alta`, etiqueta `#Casa`, indicador `3 critérios`, banner de total real, `Hoje 3/3`, helper `1 de 3` e `Limpar filtros`. |
| `02-hoje-1-visivel-bloqueio.png` | Menu `Mover para` aberto com `Hoje 3/3 · bloqueado` e aviso de limite com apenas 1 card visível em `Hoje`. |
| `03-nenhum-resultado.png` | Estado sem resultados com critérios ativos, orientação, botão único `Limpar filtros`, `Hoje 3/3` real e `Nenhum resultado em ...` nas colunas. |
| `04-mobile-390-filtros.png` | Mobile 390px com filtros combinados ativos, banner, `Hoje 3/3`, helper e `Limpar filtros` sem overflow. |
| `05-quadro-vazio.png` | Quadro vazio com mensagem própria, barra de filtros neutra e `0/3`, distinto de nenhum resultado. |
| `06-hoje-5-3-com-filtro.png` | `Hoje 5/3` acima do limite com filtro ativo `Hoje 5`, 1 de 5 visível e contador/banner reais preservados. |

## Escopo preservado

- `server/` não foi alterado nesta entrega; nenhuma nova dependência; sem `impeccable`, sem tokens/temas finais; sem polish; sem merge ou deploy.
