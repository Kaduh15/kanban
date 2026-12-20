# Evidências — Issue #55 (Quadro logado fiel ao visual v2 do Penpot)

- **PR:** [#56](https://github.com/Kaduh15/kanban/pull/56) para `dev`, `Closes #55`.
- **Branch da entrega:** `feature/issue-55-quadro-fiel-v2`.
- **Commit validado:** `71fa65b` (implementação `a49af9f` + ajustes de cabeçalho mobile/filtros no tablet `183d0c1` + E2E reais `257e01f`/`a5ddc68` + prioridade do timer oculto na pílula `71fa65b`).
- **Base:** `dev` (`da52d17`, com #48/#51/#52 integrados).
- **Escopo:** `src/` e `e2e*`; `server/` e `package.json` não foram alterados; sem merge, deploy ou Fatia 5.

## O que foi corrigido

| Área | Antes (PR #54 · `05-board-light` / `06-board-dark`) | Depois (PR #56 · `depois/desktop-light.png` / `depois/desktop-dark.png`) |
| :--- | :--- | :--- |
| **Cabeçalho** | 57px, mas com subtítulo longo, bloco nome/e-mail e botão textual `Som suave: Silenciado`. | `Kanban Foco` + K, `+ Nova tarefa`, som em ícone com nome/estado acessíveis, tema e `Sair`; identidade em círculo de iniciais com popover expansível (nome/e-mail, Esc/clique externo e retorno de foco); sem subtítulo. |
| **Criação de tarefa** | Formulário fixo acima do quadro (`Título da tarefa`, campo largo, `+ Mais detalhes`, `Criar tarefa` e duas linhas de ajuda), empurrando as colunas para y≈321px. | Sem formulário fixo; `+ Nova tarefa` abre diálogo `Nova tarefa` (560×258 no desktop; 354px no 390) com foco inicial no título, `+ Mais detalhes`, `Cancelar`/`Criar tarefa`, Esc/Cancelar devolvendo foco ao botão, campos opcionais e rascunho preservado em falha. |
| **Barra de filtros** | Duas linhas (rótulos acima dos selects), sem `Limpar filtros` visível sem filtro e sem resumo do timer; selo `Filtro ativo · N critérios`. | Linha única de 48px no desktop com busca, `Prioridade: Todas`, `Etiqueta: Todas`, `Limpar filtros` sempre presente (desabilitado sem filtro) e pílula `● Foco ativo • 18:42 • Pausar` à direita, ligada ao mesmo timer. Sob filtro, a pílula vira `.pomodoro-hidden-bar` com `Voltar ao card` (prioridade para o timer oculto entre pausados). No tablet 820 faz quebra limpa em 2 linhas (88px), sem overflow. |
| **Cards** | Alça `⋮⋮` permanente em todos os cards, etiquetas em índigo saturado, três ações abertas (`Mover para ▾`, `Editar`, `Excluir` em vermelho) e caixa de timer grande em todos os cards. | Sem alça visível (arraste pelo conteúdo do card preservado), etiquetas neutras (`text.secondary` em `bg-subtle`), rodapé com `Mover ▾` + menu `⋯` (`Editar`, `Excluir` e ações secundárias do Pomodoro), navegação por setas/Home/End/Esc, clique externo e retorno de foco ao gatilho. |
| **Pomodoro** | `FOCO 25:00 0 ciclos [Iniciar]` em todos os cards; no ativo, `Pausar`/`Zerar` quebravam para duas linhas. | Linha única compacta (altura 38px no desktop, 56px no mobile) com relógio `tabular-nums`, status (`Foco`, `Parado`, `Concluído`, `Pausa concluída`), ciclos e controle primário; faixa vertical índigo de 2px no card ativo (`::before`). Cards fora de Hoje sem histórico não mostram caixa; `Iniciar foco` fica no menu `⋯`; `Zerar`/ações secundárias ficam no menu. |
| **Geometria 1280×900** | Colunas em y≈321px; margens 32px; intervalos 14px. | Margens 24px; intervalo 16px; cabeçalho 57px; barra de filtros y=81/h=48; colunas x=24, y=145 (144±8), altura 690 até y=835; rodapé em y=853; fundos das colunas até perto do rodapé. |
| **Cor e contraste** | Etiquetas em `accent.soft` índigo. | Tokens v2 preservados; `text.secondary` #52525B/#A1A1AA, `text.primary` #09090B/#F4F4F5, `bg.subtle` #F1F1F3/#111114, acento índigo #4F46E5/#818CF8 em foco/ativo. |

## Medições no Chromium (arquivo `browser-check.json`)

| Medição | Claro 1280×900 | Escuro 1280×900 | Tablet 820×1100 | Mobile 390×844 |
| :--- | :--- | :--- | :--- | :--- |
| Overflow horizontal | não | não | não | não (claro e escuro) |
| Cabeçalho | 57px | 57px | 57px | 103px (2 linhas, igual nos 2 temas) |
| Barra de filtros | x=24, y=81, h=48 | x=24, y=81, h=48 | x=20, y=77, h=88 (2 linhas) | x=16, h=266 (coluna) |
| Colunas | x=24, y=145, h=690, 4 colunas | x=24, y=145, h=690, 4 colunas | x=20, y=181, h=854, 2 colunas | 1 coluna, sem overflow |
| Intervalo entre colunas | 16px | 16px | 16px | — |
| Timer ativo | h=38px, botão na mesma linha | h=38px, botão na mesma linha | h=38px, botão na mesma linha | h=56px, botão na mesma linha |
| Faixa do card ativo | 2px, índigo | 2px, índigo | 2px, índigo | 2px, índigo |
| Caixas de timer em Backlog/Em andamento/Concluído sem histórico | 0 | 0 | 0 | 0 |
| Pílula do timer | `Foco ativo • 18:42 Pausar` | `Foco ativo • 18:42 Pausar` | igual | igual |
| Alvos <44px no mobile | — | — | — | 0 de 26 controles verificados |
| Diálogo de criação | 560×258, foco em `task-title`, anel `2px solid rgb(79, 70, 229)` | — | — | 354px; botões `+ Mais detalhes`, `Cancelar`, `Criar tarefa` com 44px |
| Menu `⋯` no card ativo | `Zerar`, `Editar`, `Excluir` | — | — | — |
| Filtro escondendo timer ativo | pílula + `Voltar ao card`, barra h=48 | — | — | — |
| Hoje 3/3 | contador `3/3`, estado `limit`, ajuda `Limite atingido · libere espaço em Hoje` | — | — | — |
| Hoje 5/3 | contador `5/3`, estado `over`, aviso de 5/3 acima do limite e entradas bloqueadas | — | — | — |
| Etiqueta neutra | texto `rgb(82,82,91)`, fundo `rgb(241,241,243)`, borda `rgb(228,228,231)` | tokens escuros equivalentes | — | — |

### Contraste AA (`contrast.json` — 25 pares por tema, zero falhas)

- Mesmos tokens finais da #52, sem regressão: pior par de texto **4,90:1 no claro** (`warning.fg` em `bg.subtle`) e **5,53:1 no escuro** (`text.muted` em `bg.surface`); foco mínimo **5,57:1**.
- Novos usos: etiqueta neutra `text.secondary` em `bg.subtle` = **6,85:1 (claro)** / **7,35:1 (escuro)**; pílula `accent.softText` em `accent.soft` = **8,88:1 / 10,72:1**; botão primário da pílula `accent.onPrimary` em `accent.primary` = **17,72:1 / 18,10:1**; excluir no menu `danger.fg` em `bg.surface` = **6,29:1 / 6,58:1**; foco no diálogo `rgb(79,70,229)` sobre superfície clara = **6,29:1** (>=3:1 para UI).

## Comparativos antes/depois

- `comparativos/comparativo-desktop-light.png` — 1280×900 claro, lado a lado.
- `comparativos/comparativo-desktop-dark.png` — 1280×900 escuro, lado a lado.
- `comparativos/comparativo-tablet-light.png` — 820×1100 claro, lado a lado.
- `comparativos/comparativo-mobile-light.png` — 390×844 claro, lado a lado.
- `comparativos/comparativo-mobile-dark.png` — 390×844 escuro, lado a lado.
- Originais em `antes/` (prints da branch `evidence/issue-52`) e `depois/` (mesmos dados: 7 tarefas, timer de Foco em `Revisar proposta do cliente` com 18:42, temas claro/escuro).
- Extras `depois/`: `dialogo-criar-light.png`, `menu-acoes-light.png`, `filtro-timer-oculto-light.png`, `mobile-dialogo-light.png`, `hoje-3-3-light.png`, `hoje-5-3-light.png`.

## Validação local (`71fa65b`)

- `checks.txt`: lint e format:check (91 arquivos), typecheck, Vitest **184/184** + servidor 1/1, build, Playwright E2E simulado **85/85** (79 anteriores + 6 novos em `e2e/polish.spec.ts`) e `./scripts/check.sh` verdes.
- Novos testes unitários: `pomodoro.test.ts` (apresentação do timer compacto, faixa ativa, visibilidade por coluna/histórico, primário/secundários), `Board.test.tsx` (diálogo por `+ Nova tarefa`, foco inicial, Cancelar devolvendo foco e rascunho), `BoardPomodoro.test.tsx` (pílula na barra ligada ao mesmo timer) e `App.test.tsx` (identidade em popover com Esc/clique externo e foco).
- Testes existentes atualizados sem enfraquecer asserções: criação em diálogo, foco retornando ao gatilho `Mais ações`, menu `⋯` para Editar/Excluir/Zerar/ações secundárias, `Limpar filtros` sempre presente/desabilitado e sem duplicação no estado vazio, timer fora de Hoje via menu e sem caixa quando inativo sem histórico.

## Validação real com API + PostgreSQL 17 (`71fa65b`)

- **CI run [50639112626](https://github.com/Kaduh15/kanban/actions/runs/50639112626)** verde (`validate`, `app`, `database`); [job database 156255030837](https://github.com/Kaduh15/kanban/actions/runs/50639112626/job/156255030837) com **12/12 cenários Playwright reais** no PostgreSQL 17 + API + Vite reais, sem skips (log em `ci-database-job.txt`):
  - 11 cenários anteriores das Fatias 0–4 + tema real atualizados para o novo diálogo de criação, menu `⋯`, barra de filtros/pílula e timer compacto (incluindo cenário real de dois aparelhos, filtro com timer oculto, pausa/retomada, pausa curta, exclusão e áudio bloqueado).
  - Cobertura real adicional do fluxo `+ Nova tarefa` → diálogo → criação, edição/exclusão via menu `⋯`, `Limpar filtros` da barra no estado vazio e timer em Backlog iniciado pelo menu.
- `Project Sync` verde no commit inicial da PR.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.txt` | Validação local completa no commit `71fa65b` (lint, format, typecheck, Vitest 184/184 + servidor 1/1, build, E2E 85/85 e `check.sh`). |
| `versions.txt` | Versões de Node e npm usadas. |
| `browser-check.json` | Geometria, temas, diálogo, menu, pílula/filtro oculto, alvos mobile, Hoje 3/3 e 5/3, cores das etiquetas. |
| `contrast.json` | 25 pares de contraste por tema (claro/escuro) com marcação AA/UI e zero falhas de texto. |
| `ci-database-job.txt` | Log do job `CI/database` no commit `71fa65b` com 12/12 cenários reais verdes. |
| `antes/*.png` / `depois/*.png` | Prints equivalentes antes/depois (desktop claro/escuro, tablet claro, mobile claro/escuro) e extras de diálogo, menu, filtro oculto e Hoje 3/3 e 5/3. |
| `comparativos/*.png` | Composições lado a lado antes/depois para desktop claro/escuro, tablet e mobile claro/escuro. |

## Escopo preservado

- `server/` e `package.json` intocados; nenhuma dependência nova; regras das Fatias 0–4, temas claros/escuros por conta, contraste AA, foco visível, `tabular-nums` e alvos >=44px no mobile preservados; sem Fatia 5, merge ou deploy.
