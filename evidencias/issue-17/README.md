# Evidências — Issue #17 (Conectar quadro autenticado à API)

Branch da entrega: `feature/issue-17-conectar-quadro-api` (PR para `dev`, `Closes #17`).
Modo: `design:skeleton` (sem polish, sem temas finais).

## O que foi validado

- **Carregamento:** cabeçalho autenticado (nome, e-mail, `Sair`) visível + esqueleto nas 4 colunas e texto `Nenhuma tarefa aparece até a leitura terminar; a sessão não é perdida.`; o formulário só aparece quando o quadro está pronto.
- **Empty:** `GET /api/tasks` retorna `{tasks:[]}`; 4 colunas com contagens zeradas, orientação `Seu quadro está vazio. Crie sua primeira tarefa acima para começar.`, ajuda `A nova tarefa entra em Backlog e é sincronizada com sua conta.` e rodapé `Sincronizado com sua conta · suas tarefas ficam disponíveis em qualquer aparelho conectado`.
- **Criar:** `POST /api/tasks` com `{operationId,title}`; campo e botão ficam bloqueados durante o envio; o sucesso `Tarefa criada e sincronizada com sua conta.` só aparece depois da confirmação, o título é aparado, o campo é limpo e o quadro é relido (`GET /api/tasks`).
- **Mover:** menu acessível (`Mover para`, teclado, toque) e arraste nativo disparam `PATCH /api/tasks/:id` com `{operationId,column}`; o card aparece no destino, o sucesso `Tarefa movida para <coluna> e sincronizada com sua conta.` é anunciado, o foco vai para o card e a recarga mantém o estado vindo da API. Soltar na mesma coluna não chama a API.
- **Retorno à aba:** ao voltar à aba/foco, o App revalida a sessão e o quadro relê `GET /api/tasks`; alterações feitas por outro aparelho aparecem sem consulta periódica. Em 503 a sessão e o quadro permanecem; em 401 os dados somem e a tela volta para **Entrar** com `Sua sessão terminou. Entre novamente.`.
- **Falha e retry sem duplicação:** em falha ao carregar aparece `Não foi possível carregar seu quadro. Verifique sua conexão e tente novamente.` com `Tentar novamente` e `Sair`; o retry recarrega as 4 colunas. Em falha ao criar/mover (inclusive resposta perdida após o servidor confirmar), aparece `Não foi possível salvar sua alteração no servidor. O quadro voltou ao último estado salvo. Tente novamente.`, o card fica na origem e o título permanece no campo; `Tentar novamente` reenvia o mesmo `operationId` e o mock idempotente devolve o recibo anterior, resultando em uma única tarefa.
- **Troca de conta A → sair → B:** Ana vê somente `Tarefa da Ana`; após `Sair` o quadro e os dados de Ana somem na hora; Bruno vê somente `Tarefa do Bruno`, sem nome, e-mail ou tarefa de Ana; recarregar mantém o quadro de Bruno.
- **Storage legado:** `kanban.board.v1` permanece intacto, com 0 leituras e 0 gravações durante loading, empty, criação, movimentação, retorno à aba, troca de conta e mobile; o leitor legado (`storage.ts`) segue coberto por testes unitários apenas para a importação futura (#18).
- **Mobile 390×844:** quadro sem overflow horizontal, cards visíveis e `Sair` com 48 px de altura.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.log` | Saída de lint, format:check, typecheck, Vitest 78/78 + testes do servidor, build, Playwright E2E 31/31 e `scripts/check.sh`, todos com exit 0. |
| `versions.log` | Versões de Node, npm e Biome usadas. |
| `browser-check.json` | Resultados objetivos no Chromium: textos dos estados, contagens, sucesso, foco, requisições GET/POST/PATCH, operationIds únicos/repetidos, storage preservado, troca de conta e 401. |
| `docker.log` | Tentativa de acesso ao Docker/PostgreSQL local e erro de permissão do socket. |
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

## Pendência de validação real

- **API + PostgreSQL reais não acessíveis neste ambiente de desenvolvimento:** o Docker está instalado, mas o usuário do agente não tem permissão no socket (`permission denied while trying to connect to the Docker daemon socket at unix:///var/run/docker.sock`); não há binários locais `postgres`, `psql`, `pg_ctl` ou `initdb`. Veja `docker.log`.
- Por isso os E2E e as capturas usam a API simulada por rota (`e2e/helpers/mockAuthApi.ts`), com contratos conferidos contra `server/board/routes.ts`, `server/board/store.ts` e `docs/03-architecture.md`.
- **O QA deve validar ponta a ponta no navegador com API + PostgreSQL reais antes de aprovar**, incluindo login/sessão da #16, criação/movimentação/recarga, retorno à aba, falha/retry sem duplicação, troca de duas contas/dois navegadores, 401/revogação e isolamento de dados.
- `server/` não foi alterado; nenhuma nova dependência; sem `impeccable`, sem tokens/temas finais; #18 não iniciada.
