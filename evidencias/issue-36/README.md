# Evidências — Issue #36 (Criar, editar e excluir cards completos)

Branch da entrega: `feature/issue-36-cards-completos` (PR #39 para `dev`, `Closes #36`).
Modo: `design:skeleton` (sem polish, sem temas/tokens finais).
Commit validado: `3e55ddb` (correção pós-QA sobre a entrega inicial `c429cbd`).

## O que foi validado

- **Retrocompatibilidade e campos completos:** cards legados só com título continuam visíveis, editáveis e exibem apenas o título (sem descrição, prioridade ou etiqueta). Cards completos exibem descrição curta, pílula de prioridade (`Baixa`, `Média`, `Alta`) e etiqueta com `#` apenas visual (`#Casa`), mantendo o valor salvo sem `#` (`Casa`). Respostas antigas sem os campos são normalizadas para `null`; os limites são 500 pontos de código para descrição e 30 para etiqueta, contados no cliente e no servidor.
- **Criação com opcionais e sugestões:** o formulário mantém `Título da tarefa`/`Criar tarefa` e o botão `+ Mais detalhes` revela `Descrição curta (opcional)`, prioridade em botões e `Etiqueta (até 1, opcional · texto livre)`. As sugestões mostram todas as etiquetas já usadas na conta (`#Casa`, `#Trabalho`, `#Pessoal`, `#Família`, `#Estudos`) mesmo ao editar um card que já tem etiqueta, sem duplicar por caixa/NFC; clicar preenche o campo e ainda é possível digitar uma etiqueta nova. O sucesso limpa os campos e persiste após recarregar.
- **Validação sem perda:** título vazio mostra `Informe um título para criar a tarefa.` (criação) ou `Informe um título para salvar a tarefa.` (edição), foca o campo inválido, não chama a API e preserva descrição, prioridade e etiqueta. Descrição com 501 caracteres e etiqueta com 31 caracteres exibem as mensagens de limite, focam o campo e preservam os demais; 500/30 são aceitos.
- **Edição:** `Editar` abre o diálogo acessível `Editar tarefa` preenchido com os dados atuais (inclusive card legado). `Cancelar` e `Esc` fecham sem `PUT`, mantêm o card e devolvem o foco ao botão `Editar`. `Salvar tarefa` mostra `Salvando…` e campos desabilitados; `503`/rede mantêm o diálogo aberto, preservam todos os campos e exibem erro com `Tentar novamente` reutilizando o mesmo `operationId`; o sucesso fecha o diálogo, atualiza o card no lugar preservando coluna e ordem, foca o card e anuncia `Tarefa atualizada e sincronizada com sua conta.`. `404` fecha, reconcilia pelo `GET` e não recria a tarefa.
- **Exclusão com confirmação honesta:** `Excluir` abre `Excluir esta tarefa?` com título, coluna/contador e explicação do efeito em `Hoje`. A mensagem mostra a contagem prevista (`cairá de X/3 para Y/3`) e só promete nova entrada quando o resultado fica abaixo de 3: em `5/3 → 4/3` e `4/3 → 3/3` informa que, como o resultado ainda é 3 ou mais, novas entradas em `Hoje` continuarão bloqueadas; em `3/3 → 2/3` informa que uma nova entrada será liberada. `Cancelar` e `Esc` fecham sem `DELETE`, mantêm o card e devolvem o foco ao botão `Excluir`. `Confirmar exclusão` mostra `Excluindo…`; falha (`503`) mantém card e diálogo com `Tentar novamente` no mesmo `operationId`; resposta perdida após commit também mantém o card até o retry, que remove uma única vez. Após confirmar em `5→4` e `4→3`, o contador e o estado bloqueado persistem (novas entradas seguem barradas); em `3→2`, a ajuda de limite some e uma nova entrada em `Hoje` é liberada. `404` reconcilia pelo `GET` sem recriar a tarefa.
- **Teclado, foco e mobile 390px:** diálogos nativos com foco inicial, `Esc`/`Cancelar` sem efeito colateral, foco devolvido ao acionador, botões desabilitados durante envio, `aria-invalid`/`aria-describedby` nos campos e alvos de toque de 48px. Em 390px os cards, o formulário e os dois diálogos não geram overflow horizontal.
- **Estados:** `loading` com esqueleto e botões ocupados; `empty` para quadro vazio e campos opcionais em branco; `error` para título vazio/limites/falha de rede/`404`/`401`; `success` para criar, editar, excluir e mover.

## Validação real com API + PostgreSQL 17

- A suíte Playwright real (`e2e-real/auth-board.spec.ts`, `npm run test:e2e:real`) roda no job **`CI/database`** contra **PostgreSQL 17 real migrado, API real e Vite real**, sem interceptação de API e sem testes pulados.
- **Resultado no commit `3e55ddb`:** run [50572597930](https://github.com/Kaduh15/kanban/actions/runs/50572597930), job [database](https://github.com/Kaduh15/kanban/actions/runs/50572597930/job/156047738755) verde, com **8/8 cenários reais**, incluindo o novo cenário de exclusão acima do limite:
  - cenários anteriores de cadastro/sessão, abas, isolamento A/B, importação legada, limite de `Hoje`, importação acima do limite e cards completos;
  - novo cenário real: importação legada com 5 tarefas em `Hoje` + 1 no `Backlog`; em `5/3 → 4/3`, `Cancelar` não envia `DELETE` e `Confirmar exclusão` remove o card, mantém `4/3` acima do limite, banner visível e opção de `Hoje` ainda `bloqueado`; em `4/3 → 3/3`, `Esc` não envia `DELETE` e `Confirmar exclusão` remove o card e mantém `3/3` no limite com novas entradas bloqueadas; em `3/3 → 2/3`, `Cancelar` não envia `DELETE` e `Confirmar exclusão` remove o card, mostra `2/3` neutro e libera a entrada da tarefa do `Backlog`; recarga preserva o resultado (`Hoje 1`, `Hoje 2`, `Aguardando vaga`) e o total de 3 `DELETE`.
  - os diálogos de `5/3 → 4/3` e `4/3 → 3/3` afirmam que novas entradas continuarão bloqueadas e não contêm promessa de nova vaga.
- CI do commit: `validate`, `app`, `database` e `sync` verdes. Log em `ci-database-job.txt`.
- **Ambiente local de Dev/QA:** sem permissão no socket Docker e sem binários PostgreSQL locais; a validação real obrigatória roda no job `CI/database`.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.txt` | Validação local no commit `3e55ddb`: lint e format:check (65 arquivos), typecheck, Vitest 136/136 + servidor 1/1, build, Playwright E2E simulado 55/55 e `scripts/check.sh`, todos com exit 0. |
| `versions.txt` | Versões de Node e npm usadas. |
| `browser-check.json` | Resultados objetivos no Chromium: card legado sem campos extras, card completo com descrição/prioridade/etiqueta, sugestões `#Pessoal`, `#Casa`, `#Família`, `#Estudos`, edição pré-preenchida, título vazio preservando campos e 0 `PUT`, cancelamento devolvendo foco, confirmação de exclusão com `3/3` → `2/3` e 1 `DELETE`, mobile sem overflow, e bloco `overLimit` com `5/3 → 4/3` (cancelar sem `DELETE`, confirmar mantém `4/3` `over` com banner) e `4/3 → 3/3` (Esc sem `DELETE`, confirmar mantém `3/3` `limit` sem banner). |
| `ci-database-job.txt` | Log do job `CI/database` no commit `3e55ddb` com os 8 cenários Playwright reais verdes contra PostgreSQL 17, API e Vite reais. |
| `01-quadro-cards-completos.png` | Quadro com card legado só com título, cards completos, prioridade, `#Etiquetas`, ações `Editar`/`Excluir` e espaço reservado do marcador. |
| `02-editar-tarefa.png` | Diálogo `Editar tarefa` preenchido com descrição, prioridade e sugestões de todas as etiquetas da conta. |
| `03-validacao-titulo-vazio.png` | Erro de título vazio com demais campos preservados e 0 `PUT`. |
| `04-excluir-confirmacao.png` | Diálogo `Excluir esta tarefa?` com coluna/contador `3/3`, prioridade e etiqueta. |
| `05-mobile-editar.png` | Edição em 390px sem overflow horizontal. |
| `06-mobile-excluir.png` | Confirmação de exclusão em 390px sem overflow horizontal. |
| `07-excluir-5-para-4.png` | Confirmação de exclusão com `Hoje (5/3)`, contagem prevista `5/3 → 4/3` e aviso de que novas entradas continuarão bloqueadas. |
| `08-excluir-4-para-3.png` | Confirmação de exclusão com `Hoje (4/3)`, contagem prevista `4/3 → 3/3` e aviso de que novas entradas continuarão bloqueadas. |

## Escopo preservado

- `server/` não foi alterado nesta entrega; nenhuma nova dependência; sem `impeccable`, sem tokens/temas finais; sem busca/filtros (reservados à #37); sem merge ou deploy.
