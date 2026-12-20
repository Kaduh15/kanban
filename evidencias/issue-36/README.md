# Evidências — Issue #36 (Criar, editar e excluir cards completos)

Branch da entrega: `feature/issue-36-cards-completos` (PR #39 para `dev`, `Closes #36`).
Modo: `design:skeleton` (sem polish, sem temas/tokens finais).
Commit validado: `c429cbd`.

## O que foi validado

- **Retrocompatibilidade e campos completos:** cards legados só com título continuam visíveis, editáveis e exibem apenas o título (sem descrição, prioridade ou etiqueta). Cards completos exibem descrição curta, pílula de prioridade (`Baixa`, `Média`, `Alta`) e etiqueta com `#` apenas visual (`#Casa`), mantendo o valor salvo sem `#` (`Casa`). Respostas antigas sem os campos são normalizadas para `null`; os limites são 500 pontos de código para descrição e 30 para etiqueta, contados no cliente e no servidor.
- **Criação com opcionais e sugestões:** o formulário mantém `Título da tarefa`/`Criar tarefa` e o botão `+ Mais detalhes` revela `Descrição curta (opcional)`, prioridade em botões e `Etiqueta (até 1, opcional · texto livre)`. As sugestões mostram todas as etiquetas já usadas na conta (`#Casa`, `#Trabalho`, `#Pessoal`, `#Família`, `#Estudos`) mesmo ao editar um card que já tem etiqueta, sem duplicar por caixa/NFC; clicar preenche o campo e ainda é possível digitar uma etiqueta nova. O sucesso limpa os campos e persiste após recarregar.
- **Validação sem perda:** título vazio mostra `Informe um título para criar a tarefa.` (criação) ou `Informe um título para salvar a tarefa.` (edição), foca o campo inválido, não chama a API e preserva descrição, prioridade e etiqueta. Descrição com 501 caracteres e etiqueta com 31 caracteres exibem as mensagens de limite, focam o campo e preservam os demais; 500/30 são aceitos.
- **Edição:** `Editar` abre o diálogo acessível `Editar tarefa` preenchido com os dados atuais (inclusive card legado). `Cancelar` e `Esc` fecham sem `PUT`, mantêm o card e devolvem o foco ao botão `Editar`. `Salvar tarefa` mostra `Salvando…` e campos desabilitados; `503`/rede mantêm o diálogo aberto, preservam todos os campos e exibem erro com `Tentar novamente` reutilizando o mesmo `operationId`; o sucesso fecha o diálogo, atualiza o card no lugar preservando coluna e ordem, foca o card e anuncia `Tarefa atualizada e sincronizada com sua conta.`. `404` fecha, reconcilia pelo `GET` e não recria a tarefa.
- **Exclusão com confirmação:** `Excluir` abre `Excluir esta tarefa?` com título, coluna/contador e explicação do efeito em `Hoje`. `Cancelar` e `Esc` fecham sem `DELETE`, mantêm o card e devolvem o foco ao botão `Excluir`. `Confirmar exclusão` mostra `Excluindo…`; falha (`503`) mantém card e diálogo com `Tentar novamente` no mesmo `operationId`; resposta perdida após commit também mantém o card até o retry, que remove uma única vez. O sucesso remove o card, reduz `Hoje` de `3/3` para `2/3`, limpa a ajuda de limite e libera uma nova entrada em `Hoje` automaticamente. `404` reconcilia pelo `GET` sem recriar a tarefa.
- **Teclado, foco e mobile 390px:** diálogos nativos com foco inicial, `Esc`/`Cancelar` sem efeito colateral, foco devolvido ao acionador, botões desabilitados durante envio, `aria-invalid`/`aria-describedby` nos campos e alvos de toque de 48px. Em 390px os cards, o formulário e os dois diálogos não geram overflow horizontal.
- **Estados:** `loading` com esqueleto e botões ocupados; `empty` para quadro vazio e campos opcionais em branco; `error` para título vazio/limites/falha de rede/`404`/`401`; `success` para criar, editar, excluir e mover.

## Validação real com API + PostgreSQL 17

- A suíte Playwright real (`e2e-real/auth-board.spec.ts`, `npm run test:e2e:real`) roda no job **`CI/database`** contra **PostgreSQL 17 real migrado, API real e Vite real**, sem interceptação de API e sem testes pulados.
- **Resultado no commit `c429cbd`:** run [50571598645](https://github.com/Kaduh15/kanban/actions/runs/50571598645), job [database](https://github.com/Kaduh15/kanban/actions/runs/50571598645/job/156044583456) verde, com **7/7 cenários reais**, incluindo o novo cenário de cards completos:
  - importação legada criando tarefa só com título no servidor real;
  - criação de card com descrição, prioridade `Alta` e etiqueta `Casa` persistindo após recarga;
  - sugestão `#Casa` no campo de etiqueta, edição de card legado com descrição/prioridade `Média`/etiqueta e foco no card após salvar;
  - `Esc` cancelando edição sem salvar e devolvendo o foco ao botão `Editar`;
  - exclusão em `Hoje 3/3`: `Cancelar` mantém; `Confirmar exclusão` remove, mostra `2/3` neutro e libera nova entrada em `Hoje`;
  - recarga preservando colunas, detalhes e etiqueta, e edição em viewport 390px sem overflow.
- CI do commit: `validate`, `app`, `database` e `sync` verdes. Log em `ci-database-job.txt`.
- **Ambiente local de Dev/QA:** sem permissão no socket Docker e sem binários PostgreSQL locais; a validação real obrigatória roda no job `CI/database`.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.txt` | Validação local no commit `c429cbd`: lint e format:check (65 arquivos), typecheck, Vitest 135/135 + servidor 1/1, build, Playwright E2E simulado 54/54 e `scripts/check.sh`, todos com exit 0. |
| `versions.txt` | Versões de Node e npm usadas. |
| `browser-check.json` | Resultados objetivos no Chromium: card legado sem campos extras, card completo com descrição/prioridade/etiqueta, sugestões `#Pessoal`, `#Casa`, `#Família`, `#Estudos`, edição pré-preenchida, título vazio preservando campos e 0 `PUT`, cancelamento devolvendo foco, confirmação de exclusão com `3/3` → `2/3` e 1 `DELETE`, mobile sem overflow. |
| `ci-database-job.txt` | Log do job `CI/database` no commit `c429cbd` com os 7 cenários Playwright reais verdes contra PostgreSQL 17, API e Vite reais. |
| `01-quadro-cards-completos.png` | Quadro com card legado só com título, cards completos, prioridade, `#Etiquetas`, ações `Editar`/`Excluir` e espaço reservado do marcador. |
| `02-editar-tarefa.png` | Diálogo `Editar tarefa` preenchido com descrição, prioridade e sugestões de todas as etiquetas da conta. |
| `03-validacao-titulo-vazio.png` | Erro de título vazio com demais campos preservados e 0 `PUT`. |
| `04-excluir-confirmacao.png` | Diálogo `Excluir esta tarefa?` com coluna/contador `3/3`, prioridade e etiqueta. |
| `05-mobile-editar.png` | Edição em 390px sem overflow horizontal. |
| `06-mobile-excluir.png` | Confirmação de exclusão em 390px sem overflow horizontal. |

## Escopo preservado

- `server/` não foi alterado nesta entrega; nenhuma nova dependência; sem `impeccable`, sem tokens/temas finais; sem busca/filtros (reservados à #37); sem merge ou deploy.
