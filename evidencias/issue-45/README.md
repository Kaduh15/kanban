# Evidências — Issue #45 (Timer Pomodoro nos cards, alertas e sincronização)

Branch da entrega: `feature/issue-45-timer-alertas-sincronizacao` (PR #47 para `dev`, `Closes #45`).
Modo: `design:skeleton` (sem polish, sem temas/tokens finais).
Commit validado: `f72f815` (implementação `2ba8ba0` + ajustes de layout, barra superior e robustez de arraste nos E2E reais).
Base: `dev` com a #46 (backend da #44) integrada. `server/` e `package.json` não foram alterados nesta entrega.

## O que foi validado

- **Timer por conta direto no card (`CardTimer.tsx`, `usePomodoro.ts`, `pomodoro.ts`):** cada card mostra `Foco` (`25:00`) ou `Pausa curta` (`05:00`), contagem regressiva `mm:ss`, ciclos persistidos (`0 ciclos`, `1 ciclo`, `2 ciclos`) e controles `Iniciar`, `Pausar`, `Retomar` e `Zerar`. Cards antigos ou sem timer iniciam parados em `25:00` com os ciclos recebidos do servidor (ex.: `2 ciclos` no card de orçamento). Após `Zerar`, o card volta à duração integral parada e exibe `Iniciar` com ação `resume`.
- **Contrato de ações:** `resume` é usado em pausas, inclusive pausa curta e após reset; `startFocus` somente sem timer ou finalizado; `startBreak` somente após foco finalizado; `complete` somente para timer em execução vencido. Ao finalizar o foco, o card oferece `Iniciar pausa curta`, `Iniciar novo foco` e `Zerar`; ao finalizar a pausa curta, `Iniciar novo foco` e `Zerar`. Concluir a pausa curta não soma ciclos.
- **Um timer ativo por conta e aviso de pausa:** iniciar em outro card pausa o anterior preservando o tempo restante e mostra `A tarefa “Revisar orçamento mensal” foi pausada para manter um timer ativo por vez.`. No exemplo das evidências, o card A foi pausado com `18:42` preservado, o card B ficou pausado com `12:15` e o card C iniciou em `25:00`.
- **Fim de ciclo, crédito único e falhas:** ao chegar a zero ou reabrir com prazo vencido, o controlador envia `complete` uma vez por revisão, exibe `Salvando ciclo (+1)…` e só soma localmente após confirmação, recarregando o quadro (`GET /api/tasks`). Em falha após o commit no servidor, o card permanece em `00:00` e `0 ciclos` com o aviso `Não foi possível salvar o ciclo concluído. O contador segue em 00:00 e o ciclo ainda não foi creditado.` e `Tentar novamente`; o reenvio reutiliza o mesmo `operationId` e a mesma revisão, e o ciclo é creditado uma única vez (`1 ciclo` no card e no servidor, sem duplicar). `TIMER_STALE` e `TIMER_DUE` reconciliam por `GET` sem repetir comando obsoleto; `401` encerra a sessão.
- **Alerta visual e som suave na barra superior:** o botão global fica no cabeçalho autenticado (`Som suave: Silenciado`/`Ligado`), inicialmente silenciado e ativado por gesto. O fim do foco mostra alerta acessível `Foco concluído em “Orçamento da casa”. +1 ciclo salvo (1 ciclo no total). Inicie a pausa curta no card ou um novo foco.`; o fim da pausa curta mostra `Pausa curta concluída em “...”.`. Quando o navegador bloqueia o áudio, aparece o aviso discreto `O navegador bloqueou o som suave. O alerta visual continua ativo.` com `Tentar ligar o som`, sem impedir o alerta visual nem o crédito do ciclo. O contador não usa região viva e não anuncia segundos.
- **Filtros, movimento e exclusão:** quando o card com timer ativo fica oculto por busca/filtro, uma barra discreta mostra `Timer ativo oculto pelo filtro: “Planejar viagem de férias” · Foco 25:00 · 0 ciclos.` com `Pausar` (ou `Retomar`, conforme o estado) e `Voltar ao card`; voltar limpa o filtro, foca o card e remove a barra. O contador de `Hoje` continua real sob filtro (`2/3`, `Mostrando 0 de 2 tarefas salvas em Hoje (filtro ativo).`). Mover preserva timer e contador. Excluir com timer ativo abre a confirmação com `O timer desta tarefa será encerrado com segurança e não poderá ser retomado.`; confirmar remove a tarefa e o timer com segurança, e a leitura periódica reconcilia a exclusão remota.
- **Sincronização e reset:** o controlador fica acima da lista filtrada, faz `GET` ao montar, ao voltar ao foco, após conflito e a cada 5 s com a página visível (sem sobreposição), descarta respostas antigas por conta, geração e revisão, usa `BroadcastChannel` para outras abas locais e calcula a contagem local pelo prazo corrigido por `serverNow` e relógio monotônico, sem escrita por segundo. Recarregar a página preserva o timer no servidor; sair ou trocar de conta limpa timers, áudio, filtros, avisos e callbacks.
- **Mobile 390px:** timer no card, controles, barra de timer oculto e alerta de fim de ciclo sem overflow horizontal (`document.documentElement.scrollWidth <= window.innerWidth` verdadeiro nos três estados em `browser-check.json`).

## Validação real com API + PostgreSQL 17

- A suíte Playwright real (`e2e-real/auth-board.spec.ts`, `npm run test:e2e:real`) roda no job **`CI/database`** contra **PostgreSQL 17 real migrado, API real e Vite real**, sem testes pulados.
- **Resultado no commit `f72f815`:** run [50611950934](https://github.com/Kaduh15/kanban/actions/runs/50611950934), job [database 156170073430](https://github.com/Kaduh15/kanban/actions/runs/50611950934/job/156170073430) verde, com **11/11 cenários reais**, incluindo os dois novos cenários de Pomodoro:
  - `Pomodoro real em dois aparelhos`: cadastro real, duas tarefas com uma em `Hoje`, foco iniciado no aparelho A, login no aparelho B (que vê o timer em execução), início no B pausando A com aviso e tempo preservado, retomada no A pausando B, filtro ocultando o timer ativo com barra `Pausar`/`Retomar` e `Voltar ao card` focando o card, movimento para `Hoje` preservando timer e contador `2/3`, prazo encurtado diretamente no PostgreSQL isolado do CI, conclusão concorrente nos dois aparelhos com crédito único (`focus_cycles = 1` no banco e `1 ciclo` nas duas telas), pausa curta concluída sem novo crédito, novo foco persistindo após recarga no aparelho B e exclusão com timer ativo removendo tarefa e timer no banco e nas duas telas.
  - `Pomodoro real: áudio bloqueado e resposta perdida`: `AudioContext` bloqueado no navegador com aviso discreto e alerta visual de fim de ciclo funcionando; segundo ciclo com resposta descartada após o commit real no servidor, aviso de falha com `Tentar novamente`, reenvio do mesmo `operationId` e crédito final único (`2 ciclos` no total, sem duplicar).
- CI do commit: `validate`, `app` e `database` verdes; `Project Sync` verde no commit inicial da PR. Log em `ci-database-job.txt`.
- **Ambiente local de Dev/QA:** sem permissão no socket Docker e sem binários PostgreSQL locais; a validação real obrigatória roda no job `CI/database`.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.txt` | Validação local no commit `f72f815`: lint e format:check (80 arquivos), typecheck, Vitest 168/168 + servidor 1/1, build, Playwright E2E simulado 70/70 e `scripts/check.sh`, todos com exit 0. |
| `versions.txt` | Versões de Node e npm usadas. |
| `browser-check.json` | Resultados objetivos no Chromium: estado inicial (som silenciado, Foco 25:00, 2 ciclos legados, 0 ciclos), fim de foco com alerta e `1 ciclo`, troca de card pausando o anterior com `18:42` preservado e aviso, estados simultâneos (em execução, pausado, parado e concluído), barra de timer oculto por filtro com `Pausar`/`Voltar ao card` e foco restaurado, confirmação de exclusão com aviso de timer, erro ao salvar ciclo mantendo `00:00`/`0 ciclos` e retry com mesmo `operationId`/revisão creditando `1 ciclo`, áudio bloqueado sem quebrar alerta visual e mobile 390 sem overflow em execução, filtro e fim de ciclo. |
| `ci-database-job.txt` | Log do job `CI/database` no commit `f72f815` com os 11 cenários Playwright reais verdes contra PostgreSQL 17, API e Vite reais. |
| `01-quadro-com-timer.png` | Desktop 1280 com som suave na barra superior, card em execução (`Foco 18:42`, 2 ciclos, `Pausar`/`Zerar`), card pausado (`12:15`, `Retomar`/`Zerar`), card parado (`25:00`, `Iniciar`) e card concluído (`00:00`, `1 ciclo`, `Iniciar pausa curta`/`Iniciar novo foco`/`Zerar`). |
| `02-troca-pausa-aviso.png` | Iniciar no card C pausa o card A (`18:42` preservado) e exibe o aviso com o nome da tarefa pausada. |
| `03-fim-ciclo-alerta.png` | Fim do foco com alerta visual acessível, `+1 ciclo salvo (1 ciclo no total)` e ações de pausa curta/novo foco/zerar. |
| `04-timer-oculto-filtro.png` | Filtro sem resultados mantendo `Hoje` real (`2/3`) e barra de timer oculto com `Pausar` e `Voltar ao card`. |
| `05-exclusao-com-timer.png` | Confirmação de exclusão de tarefa com timer ativo avisando que o timer será encerrado com segurança. |
| `06-mobile-390-timer.png` | Mobile 390px com timer em execução (`18:42`), controles por toque e sem overflow horizontal. |
| `07-audio-bloqueado.png` | Som ligado com áudio bloqueado pelo navegador: aviso discreto com `Tentar ligar o som` e alerta visual de fim de ciclo preservado. |
| `08-erro-salvar-ciclo.png` | Falha após commit ao salvar ciclo: card em `00:00`, `0 ciclos` sem soma local, aviso e `Tentar novamente`. |

## Escopo preservado

- `server/` não foi alterado nesta entrega; nenhuma nova dependência; sem `impeccable`, sem tokens/temas finais; sem polish; sem merge ou deploy.
