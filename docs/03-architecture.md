# Fatia 0 | Kanban pessoal, #1
## Decisões confirmadas
React e React DOM 19, TypeScript 5.9 estrito, CSS simples, Vite 7, Node.js 24 e npm. Biome 2, Vitest 4 e Playwright 1 no GitHub Actions. localStorage, arrastar nativo e menu acessível. Sem hospedagem, login, servidor de dados, serviços pagos ou integrações de produto.

[ADR 0001](adr/0001-stack.md) · [ADR 0002](adr/0002-quadro-local.md) · [Spec v0](02-ui-flows.md)

## Estrutura e execução
Aplicação única em src/main.tsx. src/features/board contém model.ts (operações puras), storage.ts (único acesso aos dados), Board.tsx, TaskForm.tsx, Card.tsx e MoveMenu.tsx. Estado React local ao quadro. Sem API, autenticação, migrations ou seed.
README informa origem local fixa, npm ci e npm run dev. CI para PRs em dev com npm ci, npm run lint, format:check, typecheck, test, build e test:e2e (Chromium instalado no job). Preservar automações existentes.

## Dados e operações
Chave kanban.board.v1, JSON {version:1,tasks:Task[]}. Task = {id:string,title:string,column:'backlog'|'today'|'doing'|'done'}. ID único e estável. Ordem do array por coluna. Exibir Backlog, Hoje, Em andamento, Concluído nessa ordem, contagens derivadas.
- create(tasks,id,title) devolve nova lista com título aparado no fim de Backlog. Vazio após trim retorna TITLE_REQUIRED, sem gravação. Renderizar texto literal.
- move(tasks,id,column) remove e acrescenta ao fim do destino preservando ID e título. ID ausente, destino inválido ou mesma coluna não alteram dados nem gravam. Sem limite em Hoje.
- load() devolve lista ou READ_ERROR. Chave ausente equivale a lista vazia. Validar versão, tipos, títulos, colunas e IDs únicos. save(tasks) grava snapshot completo ou retorna WRITE_ERROR. Proteger inclusive acesso ao storage.

## Fluxo e recuperação
Loading até hidratar uma vez, sem gravar estado inicial. Empty mantém quatro colunas. Erro de leitura bloqueia escrita para evitar sobrescrever dados desconhecidos, mantém navegação e rascunho. Tentar novamente repete leitura. Após criar ou mover, atualizar tela imediatamente. Se falhar escrita, manter alterações em memória e alerta até salvar. Repetir apenas gravação da lista mais recente, sem duplicar comandos. Success anunciado somente após gravar. Usar mensagens da Spec v0, foco no campo inválido e confirmação com destino real.
Arraste nativo e Mover para acionam move. Menu mostra só os três outros destinos, opera por toque e teclado, fecha por Esc ou clique externo sem mover. Restaurar foco no acionador após Esc e no card após mover.

## Entrega e validação
1. Base, modelo e armazenamento com testes Vitest de invariantes e falhas.
2. Quadro e criação com testes de recarga e recuperação.
3. Movimento com testes dos dois caminhos, cancelamento e recarga.
Cada PR exige execução real pelo QA no escopo entregue. Na integração cobrir os quatro estados e criação seguida de ambos os movimentos e recarga. Sem regras ou acabamento de outras fatias.

## Perguntas Abertas

# Fatia 1 | Contas isoladas (#7)

[Servidor local](adr/0003-servidor.md) · [Sessão por navegador](adr/0004-sessao.md) · [Quadro por conta](adr/0005-sincronizacao.md) · [Spec v0](02-ui-flows.md)

As decisões abaixo substituem a persistência ativa do ADR 0002. A seção anterior é histórica.

## Execução local
Aplicação modular. React → /api via proxy Vite → Fastify → PostgreSQL. Só loopback, mesma origem estável da Fatia 0 para enxergar os dados antigos. Outro endereço ou navegador não acessa aquela chave. Dois contextos Playwright simulam clientes distintos, sem exposição em rede. Node 24, TypeScript 5.9, Fastify 5, pg 8, PostgreSQL 17 com volume Compose. README e .env.example sem segredos. npm ci, docker compose up -d db, npm run db:migrate, npm run dev:api e npm run dev em terminais separados. CI mantém verificações anteriores, usa banco descartável, aplica migrações e executa integração real e E2E.

## Persistência
Migrações SQL numeradas em server/migrations, transacionais, registrar versões aplicadas. Sem seed real. Todos os campos obrigatórios exceto onde indicado.
- users(id UUID PK, name text aparado não vazio, email text único normalizado trim + minúsculas, password_hash text, theme text nulo ou light/dark). Sem seletor de tema.
- sessions(token_hash PK, user_id FK users, created_at timestamptz). Um registro por entrada. Índice por usuário.
- tasks(id UUID PK gerado pelo servidor, user_id FK users, title text aparado não vazio, column_key text entre backlog/today/doing/done, position bigint). Índice único (user_id,column_key,position). Quadro vazio = zero linhas.
- operations(user_id FK users, operation_id UUID, request_hash, result JSONB, PK composta usuário + operação). Mesmo ID e conteúdo devolvem recibo anterior, conteúdo distinto retorna 409. Serializar gravações por usuário com bloqueio da linha users em transação. Gravar recibo e mudança juntos. Nunca aceitar proprietário do cliente. Consultas, inclusive movimentos, filtram pelo usuário autenticado.

## Segurança e sessão
Senhas de cadastro com 15–128 pontos de código Unicode, inclusive espaços, sem trim ou truncamento. Argon2id com salt aleatório por senha via biblioteca mantida (mínimo 19 MiB, 2 iterações, paralelismo 1). Mesmo caminho de verificação com hash fictício para conta ausente. Limitar tentativas por IP e e-mail, inclusive cadastro. Sem logs de senha, cookie ou conteúdo das tarefas.
Token aleatório de 32 bytes por sessão, guardar apenas SHA-256 do token. Cookie host-only HttpOnly, SameSite=Lax, Path=/, persistente com renovação de 365 dias ao validar sessão, sujeito à expiração do navegador. Secure em HTTPS, exceção HTTP apenas em localhost. Validar Origin exata em mutações, aceitar apenas JSON, sem CORS aberto. Cache-Control: no-store. SQL parametrizado.
Referências [OWASP senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) e [sessões](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

## API JSON /api
User = {id,name,email,theme}. Task = {id,title,column}. Erros {error:{code,message,field?}}. 400 VALIDATION, 401 SESSION_REQUIRED, 403 ORIGIN_DENIED, 404 TASK_NOT_FOUND inclusive tarefa alheia, 409 OPERATION_CONFLICT, 429 RATE_LIMITED, 500 INTERNAL, 503 UNAVAILABLE. Não expor detalhes internos.
- POST /auth/register {name,email,password} → 201 {user} e cookie. Validar formato e unicidade do e-mail, 409 EMAIL_IN_USE.
- POST /auth/login {email,password} → 200 {user} e cookie. 401 INVALID_CREDENTIALS com mesma mensagem para senha incorreta e e-mail desconhecido.
- GET /auth/session → 200 {user} ou 401. POST /auth/logout {} → 204 idempotente, revogar sessão atual e expirar cookie.
- GET /tasks → 200 {tasks:Task[]} por coluna e posição. Mutações abaixo exigem operationId UUID estável por intenção, repetido em retry. Após confirmação, reler quadro.
- POST /tasks {operationId,title} → 201 {task}, fim de Backlog.
- PATCH /tasks/:id {operationId,column} → 200 {task}, fim do destino, mesma coluna não altera ordem. Último movimento confirmado prevalece.
- POST /tasks/import {operationId,tasks:[{id,title,column}]} → 200 {imported:number}. Validar lote inteiro no formato legado v1, manter ordem por coluna e atribuir novos IDs. Transação integral, sem alterar cards preexistentes. Em falha, rollback.

## Cliente e testes de aceite
- src/features/auth e src/api. Verificar sessão antes de montar quadro. Sem visitante. Estados loading, empty, error, success conforme pranchas 04–11. Preservar campos exceto senha em erro, foco no inválido. Cadastro entra em quadro vazio com orientação. Separar nome e e-mail no cabeçalho.
- Sair limpa tela, memória e requisições pendentes imediatamente. Ignorar respostas antigas por geração de sessão. Avisar outras abas. Marcar saída pendente no navegador antes da requisição, impedir restauração e nova entrada até 204. Em falha oferecer nova tentativa sem mostrar dados. Revogação remota depende de conexão. Em 401 limpar dados. Revalidar sessão ao voltar à aba antes de operações.
- src/features/board mantém criação e movimento acessível. Recarregar ao abrir, atualizar ou voltar ao foco. Nunca exibir dados da conta anterior. Em falha preservar rascunho em memória da sessão, permitir repetir sem duplicar, só anunciar sucesso após confirmação. Sem gravar quadro autenticado localmente.
- Importação após autenticação se kanban.board.v1 válido e não vazio. Exibir quantidade, sem enviar títulos antes de consentimento. Agora não suprime na sessão atual sem apagar. Persistir identificador da operação associado à conta e ao resumo do lote antes do envio. Reutilizar se resposta perdida. Só remover chave após sucesso confirmado e se conteúdo ainda for idêntico. Se limpeza falhar, avisar e não reenviar lote confirmado. Nunca importar automaticamente.
- QA com duas contas e dois navegadores, acessos cruzados negados, sessão após reinício, logout offline, falhas e repetição de importação, ordem e identidade, teclado, arraste e recarga. Após aprovar cada PR, QA avisa diretamente o Tech Lead.

## Perguntas Abertas

# Fatia 2 | Limite de Hoje (#25)

Decisão aprovada pelo usuário em 19/12/2026. Ver [ADR 0006](adr/0006-hoje.md). Mantêm-se stack, schema e contratos da Fatia 1 com a seguinte extensão.

### Movimento e concorrência
Em PATCH /api/tasks/:id com {operationId,column}, boardStore.mutate mantém o bloqueio da conta até o commit. Após conferir sessão e recibo, moveTask localiza a tarefa da conta (404 se ausente). Mesma coluna continua 200 sem reordenar. Apenas para transição de outra coluna a today, consultar em comando separado, sob o bloqueio já adquirido, a quantidade em today da mesma conta. Com menos de três, gravar e devolver 200 {task}. Com três ou mais, rollback sem alteração de posição nem recibo de sucesso. Responder 409:

    {"error":{"code":"TODAY_LIMIT_REACHED","message":"Hoje atingiu o limite de 3 tarefas. Mova ou conclua uma tarefa antes de adicionar outra."}}

Repetir um sucesso com o mesmo operationId e conteúdo devolve o recibo antes de contar. OPERATION_CONFLICT permanece distinto. Saídas sempre permitidas. Criação permanece no Backlog. POST /api/tasks/import continua atômico e isento, preservando todas as tarefas e colunas válidas. Nenhuma normalização retroativa.

### Interface e aceite
Derivar n/3 das tarefas confirmadas, sem truncar nem mostrar zero antes da carga. Arraste e menu compartilham a regra. Com n ≥ 3, impedir entrada local, explicar conforme Spec 12–18, manter origem e foco, atualizar silenciosamente para detectar vaga remota. Em 409 TODAY_LIMIT_REACHED descartar tentativa pendente, preservar card, anunciar aviso acessível e reler quadro sem repetir movimento. Preservar aviso na releitura e ignorar respostas antigas. Manter fluxos de 401 e falhas transitórias. Abaixo de três, liberar automaticamente.

Testar PostgreSQL real com duas sessões da mesma conta em 2/3 disputando destinos today com cards diferentes (um 200, um 409, três persistidos), isolamento, repetição, mesma coluna, importação e redução 5→4→3→2. Validar teclado, arraste, mobile 390, quatro estados, duas abas e recarga no navegador com API real.

## Perguntas Abertas

# Fatia 3 | Cards completos, busca e filtros (#32)

[ADR 0007](adr/0007-cards.md) · Spec v0, pranchas 19–25 · design:skeleton.

## Dados e compatibilidade

Adicionar server/migrations/002_task_details.sql pelo executor transacional existente. Acrescentar a tasks três colunas text anuláveis com CHECK para os limites e enum abaixo. Sem alterar 001, ids, donos, posição, coluna, recibos ou títulos. Rodar antes da API, testar base populada e segunda execução. Em reversão da aplicação manter colunas. Importação v1 conserva regras anteriores e cria opcionais nulos, inclusive acima de 3 em Hoje.

Task mantém id, title, column. Acrescenta description (até 500), priority (low, medium, high para Baixa, Média, Alta) e label (uma string de até 30), todos aceitando null. Contar pontos de código Unicode após trim. Texto opcional em branco vira null. Rejeitar Unicode malformado, NUL, arrays e prioridade desconhecida. Título obrigatório após trim, sem novo limite. Renderizar texto simples. Ausência em respostas antigas equivale a null.

## API JSON por sessão

- GET /api/tasks mantém {tasks} completo e ordenado. POST /api/tasks aceita {operationId,title,description?,priority?,label?}, devolve 201 {task} em Backlog. Omissão equivale a null. Preservar hash anterior de criação simples e replay de recibos antigos.
- PUT /api/tasks/:id/details recebe {operationId,title,description,priority,label}, todos presentes, null limpa opcionais. Devolve 200 {task}. Somente detalhes, sem aceitar coluna, posição ou dono. Última edição confirmada prevalece. PATCH de movimento mantém contrato e devolve detalhes preservados.
- DELETE /api/tasks/:id recebe JSON {operationId} após confirmação explícita. Retorna 200 {deletedId}. Excluir somente a linha da tarefa da conta. Não reordenar as demais. Vaga liberada no commit se Hoje passar a menos de 3. Confirmar no cliente antes de remover da lista.
- Todas as escritas passam pela verificação de origem, sessão, bloqueio por conta e recibo de boardStore.mutate. UUID por intenção, mesma chave e conteúdo em retry, distinguir tipo, alvo e dados normalizados. Replay antes de consultar existência, inclusive DELETE. Reuso divergente dá 409 OPERATION_CONFLICT. Manter 409 TODAY_LIMIT_REACHED apenas para entrada por movimento. Erros no envelope {error:{code,message,field?}}. 400 VALIDATION, 401 encerra sessão, 403 ORIGIN_DENIED, 404 TASK_NOT_FOUND para id inexistente ou alheio. Falha transitória preserva formulário e quadro. Após sucesso ou 404 reconciliar pelo GET, ignorar leituras atrasadas e nunca recriar tarefa apagada por resposta antiga.

## Interface e aceite

Manter tasks integral por sessão. Derivar opções de etiquetas das tarefas atuais da conta, removendo duplicatas por trim, NFC e caixa pt-BR, preservando grafia para exibição. Permitir texto novo. Filtrar localmente sem alterar ordem ou origem. Busca por trecho em título OU descrição, com a mesma normalização e acentos preservados. Combinar com prioridade exata E etiqueta exata normalizada. Critério vazio é neutro. Limpar filtros zera os três. Reiniciar ao sair ou trocar conta. Distinguir quadro vazio de nenhum resultado e manter indicação de filtros ativos.

Hoje usa todas as tarefas confirmadas para contador e bloqueio, inclusive ocultas. Preservar regras de 409 e atualização entre abas. Cancelar ou Esc não envia alterações. Foco acessível, evitar duplo envio, manter campos em erro. Conferir quatro estados, teclado e 390px. Testar edição, exclusão e cancelamento, isolamento, reenvio, importação e persistência após recarga. Com 3 tarefas e só 1 visível, impedir quarta entrada. Excluir uma de Hoje, verificar 2/3 e nova entrada com API e PostgreSQL reais.

## Perguntas Abertas

# Fatia 4 | Pomodoro por conta (#41)

[ADR 0008](adr/0008-pomodoro.md) · Spec 26–31 · design:skeleton

## Persistência e invariantes

Migração 003_pomodoro.sql aditiva pelo executor atual. tasks.focus_cycles integer NOT NULL DEFAULT 0 CHECK não negativo. Incluir focusCycles nas respostas de tarefa e no quadro. Ausência em recibo legado equivale a zero, sem sobrescrever total mais recente. Criação e importação começam em zero. Nenhum cliente informa o total.

users.timer_revision bigint NOT NULL DEFAULT 0. Tabela task_timers com user_id e task_id, chave composta e FK composta para tasks(user_id,id) com ON DELETE CASCADE (adicionar UNIQUE correspondente). mode focus/break, state running/paused/finished, remaining_ms inteiro e ends_at timestamptz. CHECK de domínio: running só com prazo e restante nulo, paused só com restante positivo limitado à duração, finished sem prazo e com zero. Índice único parcial por user_id onde state='running'. Sem linha significa foco parado em 25:00. Manter vários cards pausados.

## Contrato autenticado

GET /api/pomodoro → 200 {revision,serverNow,timers:[{taskId,mode,state,remainingMs,endsAt,focusCycles}]}. Revisão decimal como string, instantes UTC ISO, remainingMs calculado pelo servidor para running. Não enviar dados de outra conta. GET sem efeitos, inclusive no vencimento. Cache desativado.

POST /api/pomodoro → JSON {operationId,taskId,revision,action}, action startFocus, startBreak, pause, resume, reset ou complete. 200 com o mesmo snapshot e pausedTaskId opcional. Em startFocus (inclusive no replay), incluir também `task` no topo com a tarefa atual projetada da base (id, título, coluna, detalhes e ciclos) ou `null` se tiver sido excluída; nunca restaurar dados históricos do recibo. GET e as demais ações preservam o formato sem `task`. Usar origem, sessão e recibos de boardStore.mutate, fingerprint de todos os campos da intenção. Guardar recibo mínimo da transição e reconstruir snapshot atual sob bloqueio em replay, sem repetir efeito. Reuso divergente 409 OPERATION_CONFLICT. 400 VALIDATION, 401 limpa sessão, 404 TASK_NOT_FOUND para ausente/alheia, 409 TIMER_STALE para revisão antiga ou transição incompatível. Usar envelope existente. Reconciliar por GET sem repetir comando obsoleto.

## Transições

Serializar por conta sob FOR UPDATE de users. Conferir recibo antes de revisão. Usar clock_timestamp() após adquirir bloqueio. Cada comando aceito incrementa revisão uma vez. startFocus inicia 1500000 ms em card sem timer ou finalizado e só é aceito em Hoje ou Em andamento: em Hoje move a tarefa para o fim de Em andamento; em Em andamento preserva a posição; em Backlog/Concluído responde 409 TIMER_STALE sem mutação. Pausa do timer anterior, início, movimento, revisão e recibo ocorrem na mesma transação, com rollback integral em falha e sem PATCH separado. Replay não move de novo nem reinicia o relógio. startBreak apenas após foco concluído, 300000 ms. resume usa restante pausado. Antes de ativar destino, pausar o anterior preservando milissegundos e devolver seu id. pause congela running. reset volta à duração integral parada do modo atual (paused, exibir Iniciar com ação resume), preservando ciclos. Pausar, retomar, zerar, pausa curta e concluir não mudam de coluna. Sem avanço automático de fase.

Ao vencer, aceitar complete apenas para running vencido da revisão indicada. Um único commit marca finished e incrementa focus_cycles somente em focus. Se houver vencido antes de outro comando, responder 409 TIMER_DUE sem mutação, reconciliar e concluir antes de nova ação. Dois aparelhos concorrentes não somam duas vezes, mesmo com UUIDs distintos. Repetir a mesma intenção após perda de resposta. Exclusão confirmada de tarefa com timer remove o timer e avança revisão na transação existente. Cancelamento, movimento, edição e filtro não alteram relógio. Não ressuscitar tarefa por replay.

## Cliente e validação

Controlador por conta acima da lista filtrada. GET ao montar, ao voltar ao foco, após conflito e a cada 5 s com página visível, sem sobreposição; uma leitura explícita de foco/reconciliação pode substituir uma leitura silenciosa em andamento. Atualizar outras abas locais por BroadcastChannel quando disponível. Descartar respostas antigas por conta, geração e revisão. Contagem local por prazo corrigido por serverNow e relógio monotônico, sem escrita por segundo. Ao chegar a zero ou reabrir com prazo vencido, enviar complete uma vez por revisão. Sem processo em segundo plano com navegador fechado. Em falha, manter zero, aviso e Tentar novamente com mesmo operationId, sem somar localmente. Recarregar quadro após confirmação. Logout limpa recursos, áudio, dados e callbacks.

Aplicar coluna e timer juntos somente após o sucesso de startFocus, atualizar o contador real de Hoje e focar o card no destino. Invalidar leituras antigas do quadro e reler silenciosamente quadro e timers, inclusive quando outra sessão mudar a revisão. Em erro incerto de startFocus (rede/servidor), avisar, reconciliar ambos e reutilizar o mesmo operationId no retry; nunca mover o card de forma otimista. Em 409 TIMER_STALE, reconciliar quadro e timers.

Alerta visual acessível ao término, uma vez por transição observada, sem anunciar segundos a leitores de tela. Som global inicialmente silenciado, ativação por gesto, falha discreta sem impedir controle. Card oculto mantém barra com Pausar e Voltar ao card (limpar filtros e focar). Avisar qual tarefa foi pausada. Cobrir quatro estados, teclado, 390 px, mudança de coluna e exclusão remota.

Timer compacto visível em Hoje e Em andamento; somente essas colunas iniciam foco novo. Backlog e Concluído ficam sem caixa ociosa e sem início de novo foco; se um timer em execução ou pausado for movido manualmente para lá, seus controles permanecem acessíveis para nunca ficar órfão, e a caixa some quando o ciclo conclui. Pausar, retomar, zerar, pausa curta e concluir preservam a coluna.

Testar 003 duas vezes em base populada, isolamento A/B, duas sessões concorrentes, prazo antecipado, retomada, expiração, resposta perdida, pausa sem crédito e exclusão. Usar relógio controlado em testes e prazos preparados em PostgreSQL isolado no CI, sem atalhos públicos. Validar dois contextos reais, filtros, recarga e falha de áudio.

## Design final v2 (#48) — ADR 0009

Reutilizar users.theme e User das respostas de cadastro, login e sessão. A restrição de 001 já aceita light, dark ou NULL. Sem migração, preenchimento retroativo ou armazenamento local.

PUT /api/me/theme exige sessão, origem válida e objeto JSON com uma única chave theme igual a "light" ou "dark". Atualizar somente a linha da sessão, com SQL parametrizado e RETURNING theme. Responder 200 {theme}, sem cache. Aplicar erros existentes 400 VALIDATION, 401 SESSION_REQUIRED, 403 ORIGIN_DENIED e 503 UNAVAILABLE. Escrita absoluta idempotente, prevalece o último commit. Outros aparelhos recebem o valor na próxima leitura da sessão.

Na ausência de sessão ou preferência explícita, usar prefers-color-scheme com base clara desde a primeira pintura. Aplicar data-theme no elemento html e color-scheme correspondente. Alternador autenticado com nome e estado acessíveis, prévia imediata e uma escrita por vez. Confirmar no estado da conta após sucesso. Em falha restaurar o confirmado, anunciar e permitir repetir. Em saída ou 401 remover sobrescrita e descartar respostas atrasadas por geração de sessão.

Importar tokens.css antes dos componentes. Mapear variáveis semânticas da referência 04 em :root e variantes de tema incluindo estados, foco e prioridades. Centralizar espaçamento, tipografia, raios e sombras. Respeitar movimento reduzido e contraste AA nos dois temas. Preservar ordem e nomes das colunas, Nome obrigatório, som acessível e margem do subtítulo. Nenhuma mudança de negócio.

Validar PostgreSQL com contas A/B, sessão nova, repetição e rejeições. No navegador cobrir falha, troca de conta e recarga, teclado, quatro estados, desktop, tablet e 390 px contra pranchas 32–37. Reexecutar Fatias 0–4.

## Perguntas Abertas
