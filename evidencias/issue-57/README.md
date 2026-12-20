# Evidências — Issue #57 (Pomodoro move a tarefa de Hoje para Em andamento ao iniciar)

- **PR única:** [#58](https://github.com/Kaduh15/kanban/pull/58) para `dev`, `Closes #57`.
- **Branch da entrega:** `feature/issue-57-pomodoro` (backend `aa0b397` + interface/docs/E2E `886dc59`).
- **Commit validado:** `886dc59`.
- **Base:** `dev` (`23c9f17`, com #55/#56 integrados).
- **Escopo:** `src/`, `e2e/`, `e2e-real/` e `docs/`; `server/` veio de `aa0b397` do Dev Back; `package.json` não foi alterado; sem migração, merge, deploy ou Fatia 5.

## O que mudou

| Situação | Antes | Depois (`886dc59`) |
| :--- | :--- | :--- |
| Iniciar Pomodoro em `Hoje` | Card continuava em `Hoje`; contador `3/3` não mudava. | Card só vai para o **fim de `Em andamento`** após a confirmação do servidor (sem movimento antecipado); o timer começa rodando no destino, o foco vai para o card e `Hoje` cai de `3/3` para `2/3` (vaga liberada). Com `4/3`, vai para `3/3` e novas entradas seguem bloqueadas. |
| Pausar, retomar, zerar, pausa curta ou concluir | Timer permanecia na coluna atual. | Permanecem em `Em andamento` (ou na coluna atual em caso de movimento manual); nunca devolvem para `Hoje`. |
| Timer compacto nas colunas | `Hoje` mostrava timer; `Em andamento` sem timer ficava limpa; `Backlog` podia iniciar foco pelo menu `⋯`. | `Hoje` e `Em andamento` mostram o timer compacto e iniciam foco novo. `Backlog` e `Concluído` ficam sem caixa ociosa e sem `Iniciar foco` no menu. Um timer em execução/pausado movido manualmente para lá mantém os controles para não ficar órfão; ao concluir, a caixa some. |
| Falha incerta ao iniciar (rede/servidor) | Erro genérico sem reconciliar o quadro. | Aviso claro, reconciliação silenciosa de quadro e timers, `Tentar novamente` reutilizando o mesmo `operationId`; o replay aplica a tarefa atual projetada da base (inclusive `null` se excluída) sem desfazer movimento manual nem reiniciar o relógio. |
| `TIMER_STALE` (card saiu de `Hoje`/`Em andamento` em outro aparelho) | Reconciliava apenas timers. | Reconcilia quadro e timers; o card reaparece na coluna real sem caixa de timer. |
| Demais regras | Fatia 4 + v2 (#55/#56). | Timer único por conta, pausa do anterior, ciclos/crédito único, pausa curta, som acessível, pílula sob filtro, faixa índigo, temas claro/escuro, contraste AA, teclado, alvos ≥ `44px` e 390px sem overflow preservados. |

## Medições no Chromium (`browser-check.json`)

Dados equivalentes: 8 tarefas; `Hoje` começa em `3/3` (`Revisar proposta do cliente` + 2); `Em andamento` tem 1 card (`Atualizar roadmap do mês`). Após clicar em `Iniciar` em `Revisar proposta do cliente`:

| Medição | Desktop claro 1280×900 | Desktop escuro 1280×900 | Tablet claro 820×1100 | Mobile claro 390×844 | Mobile escuro 390×844 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `Hoje` antes → depois | `3/3` (`limit`) → `2/3` (`neutral`) | idem | idem | idem | idem |
| Ordem em `Em andamento` | `Atualizar roadmap do mês`, `Revisar proposta do cliente` | idem | idem | idem | idem |
| Card ativo / coluna | `Revisar proposta do cliente` em `doing` | idem | idem | idem | idem |
| Foco após iniciar | card `Revisar proposta do cliente` | idem | idem | idem | idem |
| Timer ativo | `18:42`, `running`, 38px, botão na mesma linha | idem | idem | 56px, botão na mesma linha | idem |
| Faixa vertical índigo | 2px | 2px | 2px | 2px | 2px |
| Pílula do topo | `Foco ativo • 18:42 Pausar` | idem | idem | idem | idem |
| Caixas de timer em `Backlog` / `Concluído` | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Overflow horizontal | não | não | não | não | não |
| Alvos < 44px no mobile | — | — | — | 0 de 30 controles | 0 de 30 controles |

Fluxo no desktop claro (`flowLight`): pausar, zerar (`25:00`) e retomar mantiveram o card em `doing`; o filtro que esconde o card ativo manteve a pílula com `Pausar` e `Voltar ao card` (barra de 48px); o menu do card ativo em `Em andamento` listou `Zerar`, `Editar`, `Excluir`.

### Contraste AA

- Tokens de cor não foram alterados nesta issue; `contrast.json` reúne os mesmos 25 pares por tema validados em #52/#55 (zero falhas de texto AA; pior texto 4,90:1 claro / 5,53:1 escuro; foco mínimo 5,57:1).
- Estados novos usam tokens já aprovados: botão primário `accent.onPrimary` em `accent.primary` (17,72:1 claro / 18,10:1 escuro), pílula `accent.softText` em `accent.soft` (8,88:1 / 10,72:1), etiqueta neutra `text.secondary` em `bg.subtle` (6,85:1 / 7,35:1).

## Capturas (`depois/`)

- `hoje-3-3-light.png` — estado inicial `Hoje` em `3/3`.
- `desktop-light.png` / `desktop-dark.png` — depois de iniciar em `Hoje`: card movido para o fim de `Em andamento`, `Hoje` em `2/3`, timer `18:42` e pílula ativa.
- `hoje-2-3-apos-iniciar-light.png` — mesmo estado do desktop claro.
- `tablet-light.png` — tablet 820×1100.
- `mobile-light.png` / `mobile-dark.png` — mobile 390×844 nos dois temas.
- `menu-acoes-light.png` — menu `⋯` do card ativo em `Em andamento`.
- `filtro-timer-oculto-light.png` — filtro escondendo o card ativo com pílula e `Voltar ao card`.

## Validação local (`886dc59`)

- `checks.txt`: lint e format:check, typecheck, Vitest **191/191** + servidor 1/1, build, Playwright E2E simulado **87/87** (85 anteriores + 2 novos cenários do fluxo #57 em `e2e/pomodoro.spec.ts`) e `./scripts/check.sh` verdes.
- Testes unitários novos/atualizados: `pomodoro.test.ts` (timer compacto em `Hoje`/`Em andamento`, `Backlog`/`Concluído` sem caixa ociosa nem novo foco, timer em execução/pausado preservado após movimento manual), `api/pomodoro.test.ts` (contrato de `task` apenas em `startFocus`, id/formato e `null`), `BoardPomodoro.test.tsx` (sem movimento antecipado, `3/3 → 2/3`, ordem em `Em andamento`, foco no destino, pausa/reset/fim sem mudar coluna, erro incerto com reconciliação e retry do mesmo `operationId`, replay após movimento manual, `TIMER_STALE`, replay com tarefa excluída).
- E2E simulados atualizados para o novo contrato (iniciar só em `Hoje`/`Em andamento`, `Backlog`/`Concluído` limpos) + 2 cenários novos: `Hoje 3/3` com POST bloqueado por gate (sem movimento antecipado), liberação de vaga e permanência em `Em andamento`; falha incerta com reconciliação/retry e `TIMER_STALE`.

## Validação real com API + PostgreSQL 17 (`886dc59`)

- **CI run [50644015689](https://github.com/Kaduh15/kanban/actions/runs/50644015689)** verde (`validate`, `app`, `database`).
- [Job database 156270431153](https://github.com/Kaduh15/kanban/actions/runs/50644015689/job/156270431153) com **13/13 cenários Playwright reais** no PostgreSQL 17 + API + Vite reais, sem skips (log em `ci-database-job.txt`), incluindo:
  - Dois aparelhos: iniciar em `Hoje` move para o fim de `Em andamento` (`2/3 → 1/3`, `1/3 → 0/3`), pausa o timer anterior, pílula sob filtro, movimento manual de timer pausado preservando controles, fim com crédito único, pausa curta, novo foco e exclusão segura.
  - Novo cenário real de limites: `4/3 → 3/3` continua bloqueando nova entrada; `3/3 → 2/3` libera a vaga; ordem em `Em andamento` preservada; pausar/zerar/retomar e concluir mantêm a coluna.
  - Regressão das Fatias 0–4 + tema real atualizada para o novo contrato (ex.: tarefa criada em `Backlog` é movida para `Em andamento` antes de iniciar foco).
- O teste de integração do servidor (`server/tests/pomodoro.integration.ts`, em `aa0b397`) cobre rollback integral, duas sessões concorrentes, `4/3 → 3/3` bloqueado, replay após movimento manual, tarefa excluída (`task: null`) e isolamento A/B.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.txt` | Validação local completa no commit `886dc59`. |
| `versions.txt` | Versões de Node e npm usadas. |
| `browser-check.json` | Medições de geometria, contador antes/depois, ordem das colunas, foco, timer, pílula, filtro, menu e alvos mobile. |
| `contrast.json` | 25 pares de contraste por tema (tokens preservados de #52/#55). |
| `ci-database-job.txt` | Log do job `CI/database` no commit `886dc59` com 13/13 cenários reais verdes. |
| `depois/*.png` | Capturas claras/escuro em desktop 1280×900, tablet 820×1100 e mobile 390×844, além de estados de `Hoje 3/3`, menu e filtro. |

## Escopo preservado

- `package.json` intocado; nenhuma dependência nova; sem migração; regras das Fatias 0–4, temas por conta, contraste AA, foco visível, `tabular-nums`, alvos ≥ `44px` no mobile e 390px sem overflow preservados; sem Fatia 5, merge ou deploy.
