# 01 — Escopo do MVP e Roadmap de Fatias

> Preenchido pelo **PO** (`role:po`). Não inclui decisões de stack, banco ou arquitetura. A **Issue Pai representa uma única fatia vertical**; este documento guarda a visão completa, o roadmap e o detalhe da fatia atual.

## Projeto

- **Nome:** Kanban Pessoal com Foco Diário (`Kaduh15/kanban`)
- **Issue Pai atual:** #1
- **Data:** 2026-12-19
- **Status do roadmap:** aprovado pelo usuário

## Problema e Contexto

Quem organiza tarefas pessoais no dia a dia costuma perder o foco diante de listas longas e precisa de um quadro minimalista, pronto para usar sem login, que ajude a limitar as prioridades do dia e acompanhar o andamento sem perder os dados ao recarregar o navegador.

## Público-alvo

Usuário individual gerenciando suas tarefas pessoais em um único navegador e aparelho.

## Visão do Produto (não detalhada)

Um gerenciador de tarefas estilo Trello minimalista, salvo localmente no navegador, com quatro colunas (`Backlog`, `Hoje`, `Em andamento`, `Concluído`), limite máximo de 3 tarefas em `Hoje`, timer Pomodoro integrado no card, filtros/busca e temas claro e escuro.

## Roadmap de Fatias

| Ordem | Fatia | Objetivo em uma linha | Status | Issue Pai |
| :--- | :--- | :--- | :--- | :--- |
| 0 | Walking skeleton | Setup mínimo + quadro de 4 colunas, criar e mover tarefas salvando no navegador | `em andamento` | #1 |
| 1 | Limite de foco em "Hoje" | Contador `0/3` a `3/3` e bloqueio amigável ao tentar colocar a 4ª tarefa em `Hoje` | `não iniciada` | — |
| 2 | Cards completos, busca e filtros | Descrição curta, prioridade, etiqueta, editar/excluir (com confirmação), busca por texto e filtro rápido | `não iniciada` | — |
| 3 | Timer Pomodoro no card | 1 timer ativo por vez (25/5 min), alerta visual e sonoro suave e contador de ciclos concluídos | `não iniciada` | — |
| Polish | Polish visual/Tokens/DS | Design System, tokens claro e escuro, responsividade fina e skill `impeccable` | `polish pendente` | — |

> Regras: **WIP = 1 fatia**; só a fatia atual ganha critérios detalhados. Fatias futuras ficam em uma linha até chegarem a vez. Itens de `design:polish` sugeridos pelo QA/Designer são consolidados aqui e não bloqueiam a fatia funcional.

## Fatia Atual — Detalhe

### Fatia 0 — Walking skeleton do Kanban Pessoal com Foco Diário

- **Tipo de design:** `design:skeleton` (UI funcional; polish fica depois)
- **É walking skeleton?** sim
- **Objetivo da fatia:** Entregar o menor fluxo real ponta a ponta: abrir o quadro com 4 colunas, criar tarefas com título, mover entre colunas e manter tudo salvo no próprio navegador.
- **Escopo (o que ENTRA nesta fatia):**
  - Quadro com 4 colunas: `Backlog`, `Hoje`, `Em andamento` e `Concluído`.
  - Criação rápida de tarefa com título obrigatório.
  - Movimentação de tarefas entre colunas (arrastar e soltar e/ou ação de mover no card).
  - Persistência local automática no navegador (sem cadastro ou login).
  - Os 4 estados da interface: `loading`, `empty`, `error` e `success`.
- **Fora desta fatia (roadmap):**
  - Regra de limite de 3 tarefas em `Hoje` (Fatia 1).
  - Descrição curta, prioridade, etiqueta, edição/exclusão, busca e filtros (Fatia 2).
  - Timer Pomodoro 25/5 min integrado ao card (Fatia 3).
  - Design System/tokens, temas claro e escuro finais e uso da skill `impeccable` (`design:polish`).

### Histórias / Fluxos da Fatia

#### História 1 — Criar, visualizar e mover tarefas no quadro

**Como** usuário individual, **quero** criar tarefas com título e movê-las entre `Backlog`, `Hoje`, `Em andamento` e `Concluído` sem perder meus dados ao recarregar a página, **para** acompanhar meu trabalho diário de forma simples e imediata.

**Critérios de aceite (Given/When/Then):**

- **Dado** que o usuário abre o quadro pela primeira vez sem tarefas salvas
- **Quando** a página termina de carregar
- **Então** vê as 4 colunas e uma orientação amigável para criar a primeira tarefa.
- **Dado** que o usuário informa um título válido e confirma a criação
- **Quando** envia a nova tarefa
- **Então** o card aparece imediatamente na coluna correspondente e fica salvo no navegador.
- **Dado** que o usuário tenta criar uma tarefa com título vazio
- **Quando** confirma o envio
- **Então** o card não é criado e aparece um aviso claro informando que o título é obrigatório.
- **Dado** que existe pelo menos uma tarefa no quadro
- **Quando** o usuário move o card para outra coluna
- **Então** o card passa a aparecer na nova coluna e sai da anterior.
- **Dado** que o usuário criou ou moveu tarefas
- **Quando** recarrega a página no mesmo navegador
- **Então** todas as tarefas permanecem nas mesmas colunas.

**Estados e erros esperados:**

- Carregando (`loading`): indicação simples durante a leitura inicial dos dados salvos no navegador.
- Vazio (`empty`): orientação amigável no quadro sem tarefas e nas colunas vazias.
- Erro (`error`): mensagem clara ao tentar enviar título vazio ou se ocorrer falha ao ler/gravar dados no navegador, sem quebrar a navegação.
- Sucesso (`success`): card visível imediatamente na coluna após criar ou mover.

### Regras de Negócio e Restrições da Fatia

- Permissões/perfis: uso individual, sem login ou contas nesta versão.
- Limites e cálculos: título obrigatório e não vazio (o limite de 3 em `Hoje` entra na Fatia 1).
- Integrações externas: nenhuma.
- Comportamento offline/falha: dados ficam apenas no navegador local; em caso de falha de leitura/gravação, exibir aviso claro.

### Riscos e Dependências

- Nenhuma dependência externa; depende apenas do Spec v0 do Designer e da entrevista técnica do Tech Lead para iniciar o setup da Fatia 0.

## Aprovação de Escopo

- [x] Escopo e critérios de aceite da fatia atual revisados pelo usuário (2026-12-19)
- [x] Pronto para seguir ao Design (`status:design` + `role:designer` + `design:skeleton`)

## Polish Pendente (não bloqueante da fatia funcional)

| Item | Origem (QA/Designer/US) | Fatia/Tela | Vira Issue Pai? | Status |
| :--- | :--- | :--- | :--- | :--- |
| Aplicar skill `impeccable`, Design System, tokens e temas claro/escuro com responsividade fina | Usuário | Todo o app | Sim (`design:polish`) | Pendente |
