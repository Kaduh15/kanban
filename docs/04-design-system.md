# 04 — Design System, Tokens Finais e Polish (`design:polish`)

- **Issue Pai:** [#48](https://github.com/Kaduh15/kanban/issues/48) — `[POLISH] Design System, temas claro/escuro e visual final (design:polish)`
- **Modo:** `design:polish`
- **Skill aplicada:** `impeccable` (modo **Operate** — foco em legibilidade, calma visual, precisão e contraste sem ruído)
- **Arquivo no Penpot:** [kanban](https://penpot-penpot-ea77c5-132-226-157-144.sslip.io/#/workspace?team-id=849747d9-4a1d-80ab-8009-1718ef472f56&project-id=849747d9-4a1d-80ab-8009-1f141014f70f&file-id=849747d9-4a1d-80ab-8009-1f14228ad1cf&page-id=849747d9-4a1d-80ab-8009-1f14228ad1d0)
- **Histórico preservado:** `docs/02-ui-flows.md`, pranchas `00`–`31` e tokens provisórios `kanban-wireframe-v0`. Nenhuma funcionalidade da Fatia 5 foi incluída.
- **Data:** 2026-12-20

---

## 1. Direção Visual (`impeccable` — modo Operate)

- **Conceito:** *Papel Quente (Claro) / Ardósia Noturna (Escuro)* — workspace calmo de foco diário, sem sombras pesadas ou excesso de bordas.
- **Hierarquia:** contraste sutil entre canvas (`#F8F9FB` / `#0B1120`), colunas (`#F1F4F8` / `#1E293B`) e cards (`#FFFFFF` / `#111827`).
- **Acessibilidade (WCAG AA):**
  - Texto primário: `#0F172A` sobre `#FFFFFF` (claro) e `#F1F5F9` sobre `#111827` (escuro) — acima de **12:1**.
  - Estados nunca dependem apenas de cor: prioridade (`Baixa`/`Média`/`Alta`), contador de `Hoje` (`0/3`, `3/3`, `5/3`) e timer Pomodoro combinam cor semântica + rótulo textual claro.
  - Foco visível de teclado (`focus.ring`: `#2563EB` claro / `#60A5FA` escuro).
  - Alvos de toque ≥ 44px no mobile `390px`, sem dependência de hover.

---

## 2. Tokens Finais (`kanban-light-v1` e `kanban-dark-v1`)

Criados como 2 conjuntos separados no Penpot (21 tokens cada, 42 no total):

| Token | Tema Claro (`kanban-light-v1`) | Tema Escuro (`kanban-dark-v1`) | Uso |
| :--- | :--- | :--- | :--- |
| `bg.canvas` | `#F8F9FB` | `#0B1120` | Fundo principal da aplicação |
| `bg.surface` | `#FFFFFF` | `#111827` | Cards, cabeçalho, modais e auth |
| `bg.subtle` | `#F1F4F8` | `#1E293B` | Colunas, inputs e fundos secundários |
| `border.default` | `#E2E8F0` | `#283548` | Divisórias e bordas padrão |
| `border.strong` | `#CBD5E1` | `#3B4C63` | Bordas de botões secundários e foco leve |
| `text.primary` | `#0F172A` | `#F1F5F9` | Títulos, texto principal e valores |
| `text.secondary` | `#475569` | `#CBD5E1` | Descrições e rótulos secundários |
| `text.muted` | `#64748B` | `#94A3B8` | Placeholders e notas discretas |
| `accent.primary` | `#2563EB` | `#60A5FA` | Ação primária, Pomodoro ativo e links |
| `accent.primaryHover` | `#1D4ED8` | `#93C5FD` | Hover da ação primária |
| `accent.soft` | `#EFF6FF` | `#172554` | Fundo suave de foco/etiqueta/timer ativo |
| `success.fg` | `#047857` | `#34D399` | Prioridade Baixa, sucesso e ciclo concluído |
| `success.bg` | `#ECFDF5` | `#064E3B` | Fundo de sucesso / pausa concluída |
| `success.border` | `#6EE7B7` | `#10B981` | Borda de sucesso |
| `warning.fg` | `#B45309` | `#FBBF24` | Prioridade Média, `Hoje 3/3` e timer pausado |
| `warning.bg` | `#FFFBEB` | `#451A03` | Fundo de alerta/limite |
| `warning.border` | `#FCD34D` | `#D97706` | Borda de alerta/limite |
| `danger.fg` | `#B91C1C` | `#F87171` | Prioridade Alta, erro, exclusão e `5/3` |
| `danger.bg` | `#FEF2F2` | `#450A0A` | Fundo de erro/exclusão |
| `danger.border` | `#FCA5A5` | `#DC2626` | Borda de erro/exclusão |
| `focus.ring` | `#2563EB` | `#60A5FA` | Anel de foco acessível por teclado |

---

## 3. Tipografia, Espaçamento e Raios

- **Família:** `Inter` (`400` corpo, `600` rótulos/botões, `700` títulos/timer).
- **Escala:** Timer `24–28px / 700` · Título de tela `20–22px / 700` · Coluna/modal `14–16px / 700` · Corpo `12–13px / 400` · Badges `11px / 600`.
- **Grade base:** múltiplos de `4px` (`4, 8, 12, 16, 20, 24, 32`).
- **Raios:** `6px` chip/etiqueta · `8px` input/botão/subcard timer · `10px` card · `12px` coluna/modal · `16px` auth · `999px` pill.
- **Breakpoints:** Desktop (`≥ 1024px`, referência `1280px`), Tablet (`768–1023px`, scroll horizontal suave ou 2 colunas), Mobile (`390px`, 1 coluna com alvos ≥ 44px).

---

## 4. Pranchas e PNGs Exportados (`exports/`)

| Prancha | Arquivo PNG | Conteúdo |
| :--- | :--- | :--- |
| `32 - Polish Design System e Tokens Claro-Escuro` | `32-polish-design-system-tokens.png` | Tokens claro/escuro, tipografia, componentes e racional `impeccable` |
| `33 - Polish Login e Cadastro (Claro e Escuro)` | `33-polish-login-cadastro.png` | Login (claro) e Cadastro (escuro) com alternador, erro e loading |
| `34 - Polish Quadro Principal Desktop (Tema Claro)` | `34-polish-quadro-claro.png` | 4 colunas, busca/filtros, `Hoje 2/3`, Pomodoro (parado, ativo, pausado, concluído) |
| `35 - Polish Quadro Principal Desktop (Tema Escuro)` | `35-polish-quadro-escuro.png` | Quadro completo escuro, `Hoje 3/3`, aviso de limite e selo `5/3` |
| `36 - Polish Modais Fluxos e 4 Estados (Claro e Escuro)` | `36-polish-modais-estados.png` | Modais criar/editar, excluir, importar `kanban.board.v1` e 4 estados refinados |
| `37 - Polish Mobile 390px (Claro e Escuro)` | `37-polish-mobile-390.png` | Login, quadro + timer ativo (claro) e quadro + `Hoje 3/3` (escuro) |
