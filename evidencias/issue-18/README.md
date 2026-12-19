# Evidências — Issue #18 (Oferecer importação opcional e validar fluxo completo)

Branch da entrega: `feature/issue-18-importacao-opcional` (PR #24 para `dev`, `Closes #18`).
Modo: `design:skeleton` (sem polish, sem temas finais).
Último commit validado: `d526758` (correção do bloqueio do Tech Lead).

## O que foi validado

- **Oferta após login:** com `kanban.board.v1` válido e não vazio, o modal abre sobre o quadro pronto com selo `IMPORTAÇÃO OPCIONAL`, título `Encontramos tarefas antigas neste navegador`, quantidade, resumo por coluna (`5 tarefas locais · Backlog (2) · Hoje (1) · Em andamento (1) · Concluído (1)`), ajuda da Spec v0, `Importar para minha conta` e `Agora não`. Nenhum título aparece antes do consentimento e nenhuma chamada a `/api/tasks/import` é feita.
- **Agora não na sessão:** fecha a oferta sem importar nem apagar; a chave local permanece idêntica, o quadro vazio aparece, a oferta não reabre ao recarregar a mesma sessão e o armazenamento de operação fica vazio. Outra conta no mesmo navegador ainda recebe a oferta.
- **Consentimento explícito e loading:** `Importar para minha conta` persiste `operationId`, hash e resumo do lote em `kanban.import.v1` antes do `POST /api/tasks/import`; o estado `Importando tarefas locais` mostra `Não feche esta aba.`, barra de progresso e botão desabilitado `Importando tarefas...` com a cópia local intacta e o lote ainda ausente do servidor.
- **Success e limpeza:** após confirmação do servidor aparece `N tarefas importadas e sincronizadas com sua conta.` + resumo + `Ver meu quadro`; as tarefas são somadas às existentes nas colunas de origem, preservam a ordem do lote e recebem novos IDs. A chave `kanban.board.v1` só é removida depois da confirmação e se o conteúdo bruto continuar idêntico; o estado de operação é limpo. Ao recarregar, o quadro mantém as tarefas e a oferta não volta.
- **Lote inválido:** JSON inválido, versão diferente, campo extra na tarefa, título vazio/NUL/surrogate isolado, coluna inválida, ID vazio ou IDs duplicados não abrem a oferta, não chamam a API e preservam a chave local. Ausente ou lista vazia segue direto ao quadro.
- **Perda de resposta:** quando o servidor confirma mas a resposta se perde, aparece `Não foi possível importar as tarefas antigas. Nada foi apagado.` com `Tentar novamente` e `Agora não`; a cópia local fica intacta. O `operationId` foi persistido antes do envio; após recarregar, o retry reenvia o mesmo `operationId` e o mesmo lote, recebe o recibo idempotente e resulta em uma única importação (2 tarefas, sem duplicação).
- **Cópia alterada durante o envio:** se `kanban.board.v1` mudar enquanto o pedido está em andamento, o sucesso avisa que a cópia local foi mantida porque o conteúdo mudou e não a remove; a cópia alterada permanece intacta.
- **Falha ao limpar:** se `removeItem` falhar, o sucesso avisa `As tarefas foram importadas, mas não foi possível remover a cópia local deste navegador. Ela não será importada novamente.`; a chave local permanece e a operação fica marcada como confirmada. Em nova sessão aparece `Importação já confirmada` sem botão de importar e sem novo `POST /api/tasks/import`.
- **401 e isolamento:** em `401` a sessão é encerrada pelo callback do quadro e a cópia local permanece; o estado de operação é associado por conta e o fluxo real em dois contextos confirma que A e B não veem tarefas um do outro.
- **Mobile 390×844:** modal cabe na largura sem overflow horizontal; botões `Importar para minha conta` e `Agora não` com 48 px de altura.
- **Duas abas da mesma conta (correção do bloqueio):** a aba A confirma a importação com falha simulada em `removeItem` da chave legada; a oferta antiga ainda aberta na aba B, ao clicar em `Importar para minha conta`, trata o lote como já importado: mostra `Importação já confirmada` com aviso de limpeza, mantém o recibo confirmado com o mesmo `operationId`/`imported`, não abre nova operação, não faz novo `POST /api/tasks/import` e não duplica tarefas. Coberto por teste unitário com dois componentes montados e E2E simulado com duas abas reais do mesmo contexto.

## Validação real com API + PostgreSQL 17

- A suíte Playwright real (`e2e-real/auth-board.spec.ts`, comando `npm run test:e2e:real`) roda no job **`CI/database`** contra **PostgreSQL 17 real migrado, API real e Vite real** em `http://localhost:5173`, **sem interceptação de API e sem testes pulados**, separada da suíte simulada do job `CI/app`.
- **Resultado no commit `1fbe23f`:** run [50551720032](https://github.com/Kaduh15/kanban/actions/runs/50551720032), job [database](https://github.com/Kaduh15/kanban/actions/runs/50551720032/job/155982082646) verde, com Chromium instalado, health `200` antes dos testes e banco parado somente depois. Os **4 cenários reais** passaram:
  1. cadastro, sessão após recarga, criar e mover persistindo, sair e entrar de novo;
  2. retorno à aba relê o quadro atualizado por outra aba da mesma conta;
  3. isolamento A/B com contas reais: sair, cadastrar B e voltar para A sem vazamento;
  4. **importação real:** oferta após login, `Agora não` suprimindo na recarga da mesma sessão, nova aba importando com consentimento, limpeza só após sucesso, persistência na recarga e segundo contexto de navegador com outra conta importando seu próprio lote, mantendo isolamento nas recargas dos dois contextos.
- **Evidência do job:** `ci-database-job.txt` (log do job `database` com os 4 testes reais verdes, health check e teste de perda do banco). CI do commit: `validate`, `app` e `database` verdes.

- **Correção do bloqueio (`d526758`):** run [50552747199](https://github.com/Kaduh15/kanban/actions/runs/50552747199), job [database](https://github.com/Kaduh15/kanban/actions/runs/50552747199/job/155985282395) verde novamente com **4/4** cenários reais; log em `fix-ci-database.txt`.
- **Ambiente local de Dev/QA:** continua sem permissão no socket Docker e sem binários PostgreSQL locais (veja `docker.txt`). A validação real obrigatória é executada no CI a cada PR, conforme decisão do Tech Lead.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.txt` | Saída local do commit `1fbe23f`: lint (58 arquivos), format:check (58), typecheck, Vitest 117/117 + teste do servidor, build, Playwright E2E simulado 40/40 e `scripts/check.sh`, todos com exit 0. |
| `versions.txt` | Versões de Node, npm, Biome e Playwright usadas. |
| `browser-check.json` | Resultados objetivos no Chromium: textos e resumo da oferta, títulos não exibidos, zero chamadas antes do consentimento, `Agora não` após recarga, loading, success, limpeza da chave, soma nas colunas, perda de resposta com mesmo `operationId`, lote inválido, cópia alterada, falha de limpeza sem reenvio e mobile. |
| `docker.txt` | Tentativa de acesso ao Docker/PostgreSQL local e erro de permissão do socket. |
| `ci-database-job.txt` | Log do job `CI/database` no commit `1fbe23f` com a suíte E2E real contra PostgreSQL 17, API e Vite reais (4/4) e o teste de indisponibilidade do banco. |
| `fix-checks.txt` | Validação local no commit `d526758`: lint, format:check (58 arquivos), typecheck, Vitest 118/118 + servidor, build, Playwright E2E simulado 41/41 e `scripts/check.sh`, todos com exit 0. |
| `fix-ci-database.txt` | Log do job `CI/database` no commit `d526758` (run 50552747199): 4/4 cenários Playwright reais verdes contra PostgreSQL 17, API e Vite reais. |
| `01-oferta-importacao.png` | Oferta de importação sobre o quadro com quantidade e resumo. |
| `02-agora-nao-board.png` | Após `Agora não`, quadro vazio com a cópia local preservada. |
| `03-importando.png` | Estado de loading da importação com barra de progresso e botão ocupado. |
| `04-importacao-sucesso.png` | Success com contagem, resumo por coluna e `Ver meu quadro`. |
| `05-quadro-apos-importar.png` | Quadro com as tarefas importadas somadas à tarefa existente. |
| `06-erro-importacao.png` | Erro após perda de resposta, com `Tentar novamente`, `Agora não` e cópia local intacta. |
| `07-retry-apos-recarga.png` | Retry após recarga concluído com o mesmo `operationId` e sem duplicar. |
| `08-lote-invalido-sem-oferta.png` | Lote inválido: nenhuma oferta e quadro segue vazio. |
| `09-copia-alterada-aviso.png` | Aviso de que a cópia local foi mantida porque mudou durante o envio. |
| `10-falha-limpeza-aviso.png` | Aviso de falha ao remover a cópia local após importação confirmada. |
| `11-confirmado-sem-reenvio.png` | Nova sessão mostra `Importação já confirmada`, sem botão de importar. |
| `12-mobile-oferta.png` | Oferta em 390×844 sem overflow horizontal e com alvos de 48 px. |

## Escopo preservado

- `server/` não foi alterado nesta entrega; nenhuma nova dependência; sem `impeccable`, sem tokens/temas finais; #18 última sub-issue da Fatia 1; sem merge ou deploy.
