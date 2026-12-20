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

## Fatia 2 | Limite de Hoje (#25)

Decisão aprovada pelo usuário em 19/12/2026. Ver [ADR 0006](adr/0006-hoje.md). Mantêm-se stack, schema e contratos da Fatia 1 com a seguinte extensão.

### Movimento e concorrência
Em PATCH /api/tasks/:id com {operationId,column}, boardStore.mutate mantém o bloqueio da conta até o commit. Após conferir sessão e recibo, moveTask localiza a tarefa da conta (404 se ausente). Mesma coluna continua 200 sem reordenar. Apenas para transição de outra coluna a today, consultar em comando separado, sob o bloqueio já adquirido, a quantidade em today da mesma conta. Com menos de três, gravar e devolver 200 {task}. Com três ou mais, rollback sem alteração de posição nem recibo de sucesso. Responder 409:

    {"error":{"code":"TODAY_LIMIT_REACHED","message":"Hoje atingiu o limite de 3 tarefas. Mova ou conclua uma tarefa antes de adicionar outra."}}

Repetir um sucesso com o mesmo operationId e conteúdo devolve o recibo antes de contar. OPERATION_CONFLICT permanece distinto. Saídas sempre permitidas. Criação permanece no Backlog. POST /api/tasks/import continua atômico e isento, preservando todas as tarefas e colunas válidas. Nenhuma normalização retroativa.

### Interface e aceite
Derivar n/3 das tarefas confirmadas, sem truncar nem mostrar zero antes da carga. Arraste e menu compartilham a regra. Com n ≥ 3, impedir entrada local, explicar conforme Spec 12–18, manter origem e foco, atualizar silenciosamente para detectar vaga remota. Em 409 TODAY_LIMIT_REACHED descartar tentativa pendente, preservar card, anunciar aviso acessível e reler quadro sem repetir movimento. Preservar aviso na releitura e ignorar respostas antigas. Manter fluxos de 401 e falhas transitórias. Abaixo de três, liberar automaticamente.

Testar PostgreSQL real com duas sessões da mesma conta em 2/3 disputando destinos today com cards diferentes (um 200, um 409, três persistidos), isolamento, repetição, mesma coluna, importação e redução 5→4→3→2. Validar teclado, arraste, mobile 390, quatro estados, duas abas e recarga no navegador com API real.

## Perguntas Abertas
