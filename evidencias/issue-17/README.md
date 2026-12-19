# Evidências — Issue #17 (Conectar quadro autenticado à API)

Branch da entrega: `feature/issue-17-conectar-quadro-api` (PR para `dev`, `Closes #17`).
Modo: `design:skeleton` (sem polish, sem temas finais).
Último commit validado: `b70420e` (correção do bloqueio 1 + E2E real no `CI/database` para o bloqueio 2).

## O que foi validado

- **Carregamento:** cabeçalho autenticado (nome, e-mail, `Sair`) visível + esqueleto nas 4 colunas e texto `Nenhuma tarefa aparece até a leitura terminar; a sessão não é perdida.`; o formulário só aparece quando o quadro está pronto.
- **Empty:** `GET /api/tasks` retorna `{tasks:[]}`; 4 colunas com contagens zeradas, orientação `Seu quadro está vazio. Crie sua primeira tarefa acima para começar.`, ajuda `A nova tarefa entra em Backlog e é sincronizada com sua conta.` e rodapé `Sincronizado com sua conta · suas tarefas ficam disponíveis em qualquer aparelho conectado`.
- **Criar:** `POST /api/tasks` com `{operationId,title}`; campo e botão ficam bloqueados durante o envio; o sucesso `Tarefa criada e sincronizada com sua conta.` só aparece depois da confirmação, o título é aparado, o campo é limpo e o quadro é relido (`GET /api/tasks`).
- **Mover:** menu acessível (`Mover para`, teclado, toque) e arraste nativo disparam `PATCH /api/tasks/:id` com `{operationId,column}`; o card aparece no destino, o sucesso `Tarefa movida para <coluna> e sincronizada com sua conta.` é anunciado, o foco vai para o card e a recarga mantém o estado vindo da API. Soltar na mesma coluna não chama a API.
- **Retorno à aba (corrigido no bloqueio 1):** com o quadro pronto, a revalidação atualiza em silêncio (`GET /api/tasks`) sem voltar ao esqueleto, sem apagar tarefas e sem perder foco do formulário, rascunho, menu aberto, `mutationError`/`success` ou o `pendingMutationRef` (o retry mantém o mesmo `operationId`). Ver prints `13`, `14` e `15` e `tabReturnSaveError` em `browser-check.json`.
- **Retorno à aba com falha:** em `503`/rede durante a atualização silenciosa, o último quadro visível permanece e nenhum `LOAD_ERROR` substitui as tarefas; em `401`, as tarefas e o estado sensível são limpos e a tela volta para **Entrar** com `Sua sessão terminou. Entre novamente.`.
- **Corrida entre mutações:** iniciar uma mutação invalida a leitura em andamento e `refreshAfterMutation` ignora resposta atrasada enquanto há gravação ativa (teste unitário dedicado).
- **Falha e retry sem duplicação:** em falha ao carregar aparece `Não foi possível carregar seu quadro. Verifique sua conexão e tente novamente.` com `Tentar novamente` e `Sair`; o retry recarrega as 4 colunas. Em falha ao criar/mover (inclusive resposta perdida após o servidor confirmar), aparece `Não foi possível salvar sua alteração no servidor. O quadro voltou ao último estado salvo. Tente novamente.`, o card fica na origem e o título permanece no campo; `Tentar novamente` reenvia o mesmo `operationId` e o mock idempotente devolve o recibo anterior, resultando em uma única tarefa.
- **Troca de conta A → sair → B:** Ana vê somente `Tarefa da Ana`; após `Sair` o quadro e os dados de Ana somem na hora; Bruno vê somente `Tarefa do Bruno`, sem nome, e-mail ou tarefa de Ana; recarregar mantém o quadro de Bruno.
- **Storage legado:** `kanban.board.v1` permanece intacto, com 0 leituras e 0 gravações durante loading, empty, criação, movimentação, retorno à aba, troca de conta e mobile; o leitor legado (`storage.ts`) segue coberto por testes unitários apenas para a importação futura (#18).
- **Mobile 390×844:** quadro sem overflow horizontal, cards visíveis e `Sair` com 48 px de altura.

## Validação real com API + PostgreSQL 17 (bloqueio 2)

- A suíte Playwright real (`e2e-real/auth-board.spec.ts`, comando `npm run test:e2e:real`) roda no job **`CI/database`** contra **PostgreSQL 17 real migrado, API real e Vite real** em `http://localhost:5173`, **sem interceptação de API e sem testes pulados**, separada da suíte simulada do job `CI/app`.
- **Resultado no commit `b70420e`:** run [50549263115](https://github.com/Kaduh15/kanban/actions/runs/50549263115), job [database](https://github.com/Kaduh15/kanban/actions/runs/50549263115/job/155974411813) verde, com Chromium instalado, health `200` antes dos testes e banco parado somente depois. Os 3 cenários reais passaram:
  1. cadastro, sessão após recarga, criar e mover persistindo, sair e entrar de novo;
  2. retorno à aba relê o quadro atualizado por outra aba da mesma conta;
  3. isolamento A/B com contas reais: sair, cadastrar B e voltar para A sem vazamento.
- **Evidência do job:** `ci-database-job.txt` (log do job `database` com os 3 testes verdes, o health check e o teste de perda do banco). CI do commit: `validate`, `app` e `database` verdes.
- **Ambiente local de Dev/QA:** continua sem permissão no socket Docker e sem binários PostgreSQL locais (veja `docker.txt`). A validação real obrigatória passou a ser executada no CI a cada PR, conforme decisão do Tech Lead.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.txt` | Saída local do commit `b70420e`: lint (52 arquivos), format:check (52), typecheck, Vitest 82/82 + testes do servidor, build, Playwright E2E simulado 34/34 e `scripts/check.sh`, todos com exit 0. |
| `versions.txt` | Versões de Node, npm, Biome e Playwright usadas. |
| `browser-check.json` | Resultados objetivos no Chromium: textos dos estados, contagens, sucesso, foco, requisições GET/POST/PATCH, operationIds únicos/repetidos, storage preservado, troca de conta, 401 e retorno à aba com `SAVE_ERROR` preservando banner/rascunho/`operationId`. |
| `docker.txt` | Tentativa de acesso ao Docker/PostgreSQL local e erro de permissão do socket. |
| `ci-database-job.txt` | Log do job `CI/database` no commit `b70420e` com a suíte E2E real contra PostgreSQL 17, API e Vite reais (3/3) e o teste de indisponibilidade do banco. |
| `01-quadro-loading.png` | Loading com cabeçalho e esqueleto de 4 colunas. |
| `02-quadro-vazio.png` | Empty com 4 colunas e orientação. |
| `03-tarefa-criada.png` | Tarefa criada em Backlog com mensagem de sucesso. |
| `04-menu-mover.png` | Tarefa movida para Hoje pelo menu acessível. |
| `05-arraste-concluido.png` | Segunda tarefa movida para Concluído por arraste nativo. |
| `06-erro-salvar-titulo-preservado.png` | Erro ao salvar com título preservado e card fora do quadro. |
| `07-retry-sucesso.png` | Retry concluído com sucesso sem duplicar. |
| `08-erro-carregar.png` | Erro ao carregar com Tentar novamente e Sair. |
| `09-conta-ana.png` | Quadro isolado da Ana. |
| `10-conta-bruno.png` | Quadro isolado do Bruno após A → sair → B. |
| `11-mobile-quadro.png` | Quadro autenticado em 390×844. |
| `12-sessao-expirada.png` | 401 na revalidação: Entrar com aviso neutro e sem dados da conta. |
| `13-erro-salvar-antes-retorno.png` | `SAVE_ERROR` ativo antes de alternar de aba. |
| `14-retorno-aba-erro-preservado.png` | Após voltar à aba: banner, rascunho e quadro preservados, sem esqueleto. |
| `15-retry-apos-retorno.png` | Retry após o retorno concluído com o mesmo `operationId` e sem duplicar. |

## Escopo preservado

- `server/` não foi alterado nesta entrega; nenhuma nova dependência; sem `impeccable`, sem tokens/temas finais; #18 não iniciada; sem merge ou deploy.
