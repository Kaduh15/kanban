# Evidências — Issue #52 (Design System v2, temas claro/escuro e responsividade)

- **PR:** [#54](https://github.com/Kaduh15/kanban/pull/54) para `dev`, `Closes #52`.
- **Branch da entrega:** `feature/issue-52-design-system-temas`.
- **Commit validado:** `8ea7c43` (implementação `bcd9a45` + ajuste mobile `162c05d` + robustez do E2E real `071e659` + correção de revalidação A→B `8ea7c43`).
- **Base:** `dev` com #49 (Design System v2), #50 (ADR 0009) e #51/PR #53 (`PUT /api/me/theme` real) integrados.
- **Escopo:** `src/` e `e2e*`; `docs/04-design-system.md` atualizado conforme pedido do Tech Lead (valores finais, seção 4 e medições AA). `server/` e `package.json` não foram alterados; sem merge, deploy ou Fatia 5.

## O que foi entregue

- **Tokens e visual (impeccable, modo Operate):** `src/tokens.css` importado antes dos componentes em `src/main.tsx`; paleta neutra com hairlines 1px, botão primário grafite/branco, acento índigo discreto em foco/ativo, `Inter` + `tabular-nums` em relógios e contadores, raios, espaçamento, sombras de popover/modal, seleção/caret/scrollbar temáticos, anel de foco visível e `prefers-reduced-motion`.
- **Correção pós-revisão técnica (A→B):** na revalidação de sessão que retorna outra conta, a geração é incrementada, o `PUT /api/me/theme` em andamento é abortado e prévia/erro/retry são limpos antes de instalar o novo usuário; o mesmo reset vale ao detectar logout pendente na revalidação/mensagem de sessão. Respostas atrasadas do PUT da conta A são ignoradas por geração e checagem do id capturado, mantendo o tema de B intacto e nenhum retry herdado (coberto sem `BroadcastChannel` em teste unitário com PUT atrasado de sucesso e de falha após erro anterior, e em E2E de revalidação A→B).
- **Tema claro/escuro por conta (ADR 0009):** alternador acessível (`aria-label` com nome e próximo estado, `aria-pressed`, `aria-busy`) no cabeçalho autenticado e como prévia nas telas de autenticação; `data-theme` e `color-scheme` no `<html>`; fallback `prefers-color-scheme` com base clara desde a primeira pintura (inclusive antes do JS via CSS); sem armazenamento local. `PUT /api/me/theme` com prévia imediata, uma escrita por vez, confirmação no estado da conta, restauração do tema confirmado + anúncio + `Tentar novamente` em falha, descarte por geração de sessão em saída/401 e isolamento A/B.
- **Autenticação:** split-screen no desktop com painel lateral de proposta de valor e prévia abstrata do foco diário; logo `K` centralizado no mobile 390; campo `Nome` preservado no cadastro; subtítulo do login claro (`Use seu e-mail e senha para acessar seu quadro.`) com margem/quebra limpa.
- **Quadro, cards, filtros, modais, importação e Pomodoro:** nomes e ordem reais das colunas (`Backlog`, `Hoje`, `Em andamento`, `Concluído`), contador `X/3` e selo de limite no cabeçalho de `Hoje`, cards completos com prioridade/etiqueta, timer nos quatro estados com `tabular-nums` e alto contraste no tema escuro, barra discreta de timer oculto, menu `Mover para`, confirmação de exclusão, oferta de importação, quatro estados (`loading` com esqueletos, `empty`, `error`, `success`), cabeçalho com som acessível preservado.
- **Responsividade e acessibilidade:** desktop ≥ 1024 com 4 colunas, tablet 768–1023 com 2 colunas, mobile 390 com 1 coluna; alvos ≥ 44px no mobile sem depender de hover; foco visível em todos os controles; textos preservando regras das Fatias 0–4 (limite de 3 em `Hoje`, exclusão honesta, importação opcional, timer único por conta e busca/filtros com total real).
- **Contraste AA:** `text.muted` ajustado para `#5F5F6A` (claro) e `#8F8F99` (escuro) e `warning.fg` claro para `#AA4E08`; todos os pares de texto medidos ≥ 4,5:1 (incluindo placeholders com `opacity: 1`) e foco ≥ 5,5:1 nos dois temas. Medições completas em `contrast.json` e na seção 5 de `docs/04-design-system.md`.

## Validação local (`8ea7c43`)

- lint e format:check (87 arquivos), typecheck, Vitest **180/180** + servidor 1/1, build, Playwright E2E simulado **79/79** (70 anteriores + 9 de tema/polish em `e2e/theme.spec.ts`) e `./scripts/check.sh` verdes (`checks.txt`).
- Novos testes: `src/api/theme.test.ts`, `src/features/theme/theme.test.ts`, 8 testes de tema em `src/features/auth/App.test.tsx` (incluindo revalidação A→B sem broadcast com PUT atrasado de sucesso/falha após erro anterior e logout pendente) e 9 E2E em `e2e/theme.spec.ts` (incluindo revalidação A→B com PUT atrasado).

## Validação real com API + PostgreSQL 17 (`8ea7c43`)

- **CI run [50623087738](https://github.com/Kaduh15/kanban/actions/runs/50623087738)** verde (`validate`, `app`, `database`), com [job database 156204923278](https://github.com/Kaduh15/kanban/actions/runs/50623087738/job/156204923278) e **12/12 cenários Playwright reais** contra PostgreSQL 17, API e Vite reais, sem skips:
  - 11 cenários anteriores das Fatias 0–4 preservados e verdes (regressão real).
  - Novo cenário `tema real por conta`: cadastro real com fallback claro, alternância para escuro persistida em `users.theme`, recarga sem armazenamento local, login em segundo aparelho exibindo o tema salvo, falha de rede no `PUT` restaurando o confirmado com anúncio e `Tentar novamente` persistindo o novo tema, outro aparelho recebendo o valor atualizado, saída removendo a sobrescrita e voltando ao fallback, cadastro de conta B sem herdar o tema de A (`theme = NULL`) e novo login em A recuperando o tema persistido.
- Log em `ci-database-job.txt`; `Project Sync` verde no commit inicial.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.txt` | Validação local completa no commit `8ea7c43` (lint, format, typecheck, Vitest 180/180 + servidor 1/1, build, E2E simulado 79/79 e `check.sh`). |
| `versions.txt` | Versões de Node e npm usadas. |
| `browser-check.json` | Medições objetivas no Chromium: tema/colorScheme aplicados, fallback `prefers-color-scheme: dark`, prévia antes do login, `PUT /api/me/theme` exato, ausência de overflow em desktop/tablet/mobile nos dois temas, colunas reais, `Nome` visível, subtítulo com margem, alvo de toque de 44px, anel de foco `2px solid rgb(79,70,229)` e diálogo de importação. |
| `contrast.json` | 25 pares de contraste por tema (claro e escuro) calculados sobre os tokens finais, com marcação AA/UI e zero falhas de texto. |
| `ci-database-job.txt` | Log do job `CI/database` no commit `8ea7c43` com os 12 cenários reais verdes. |
| `01-auth-light.png` | Login split-screen no tema claro com subtítulo e prévia do foco diário. |
| `02-auth-dark.png` | Mesma tela no tema escuro após alternar pela prévia. |
| `03-register-light.png` | Cadastro no desktop com campo `Nome`, `E-mail` e `Senha`. |
| `04-auth-mobile.png` | Login em 390px com logo `K` centralizado, alternador de 44px e subtítulo com margem. |
| `05-board-light.png` | Quadro claro em 1280 com as 4 colunas reais, formulário, filtros, cards completos e timer em execução. |
| `06-board-dark.png` | Quadro escuro em 1280 com relógio de alto contraste e estado ativo do timer. |
| `07-modal-dark.png` | Diálogo de edição no tema escuro com foco visível e campos opcionais. |
| `08-delete-dark.png` | Confirmação de exclusão no tema escuro com aviso honesto do contador de `Hoje`. |
| `09-tablet-light.png` | Quadro no tablet 820 em 2 colunas, sem overflow. |
| `10-mobile-light.png` | Quadro em 390px no claro, 1 coluna, alvos ≥ 44px. |
| `11-mobile-dark.png` | Quadro em 390px no escuro, sem overflow. |
| `12-focus-light.png` | Foco de teclado visível na tela de login (anel índigo de 2px). |
| `13-import-light.png` | Oferta de importação opcional `kanban.board.v1` estilizada no tema claro. |

## Escopo preservado

- `server/` e `package.json` intocados; nenhuma dependência nova; sem polish fora do escopo; sem Fatia 5; sem merge ou deploy.
