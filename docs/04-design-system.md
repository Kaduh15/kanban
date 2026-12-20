# 04 — Design System, Tokens Finais e Polish (`design:polish` — v2)

- **Issue Pai:** [#48](https://github.com/Kaduh15/kanban/issues/48) — `[POLISH] Design System, temas claro/escuro e visual final (design:polish)`
- **Modo:** `design:polish` (revisão **v2**)
- **Direção visual aprovada:** **Minimalista técnico (estilo Linear / Raycast)**
- **Skill aplicada:** `impeccable` (modo **Operate** — precisão, alto contraste, bordas hairline 1px neutras e zero ruído visual)
- **Arquivo no Penpot:** [kanban](https://penpot-penpot-ea77c5-132-226-157-144.sslip.io/#/workspace?team-id=849747d9-4a1d-80ab-8009-1718ef472f56&project-id=849747d9-4a1d-80ab-8009-1f141014f70f&file-id=849747d9-4a1d-80ab-8009-1f14228ad1cf&page-id=849747d9-4a1d-80ab-8009-1f14228ad1d0)
- **Histórico preservado:** `docs/02-ui-flows.md`, pranchas `00`–`31` e tokens provisórios `kanban-wireframe-v0`. Nenhuma funcionalidade da Fatia 5 foi incluída.
- **Data:** 2026-12-20

---

## 1. Mudanças da Revisão v2

1. **Paleta e bordas:** saída do azul genérico `#2563EB` e eliminação de bordas coloridas em volta de cards e modais inteiros. Uso exclusivo de bordas hairline `1px` neutras (`#E4E4E7` claro / `#27272A` escuro), botão primário grafite (`#18181B` no claro, `#F4F4F5` no escuro) e acento índigo discreto (`#4F46E5` / `#818CF8`) apenas em foco/ativo.
2. **Login e Cadastro (prancha 33):** layout **split-screen** no desktop com painel lateral de proposta de valor + prévia abstrata minimalista do foco diário (`Hoje 2/3` + Pomodoro). Remoção de textos de rascunho/internos da UI (spinner + `"Criando conta..."` e `"E-mail ou senha incorretos."`).
3. **Quadro, cards e timer (pranchas 34 e 35):** barra de ações discreta (`Mover ▾` + menu `⋯`, sem depender de hover no mobile), `tabular-nums` nos relógios e contadores, relógio escuro em branco nítido (`#F4F4F5`) com alto contraste, selo `5/3 acima do limite` posicionado **exclusivamente no cabeçalho da coluna `Hoje`** e 2–3 cards realistas por coluna.
4. **Modais e os 4 estados (prancha 36):** modais com borda neutra hairline e sombra sutil; prévia visual real de `skeleton`, `empty` de busca com `Limpar filtros`, erro de rede com `Tentar novamente` e toast discreto de sucesso (`Ciclo concluído · +1`).
5. **Mobile 390px (prancha 37):** logo `"K"` perfeitamente centralizado no login mobile, nova paleta neutra nos temas claro e escuro, alvos ≥ `44px` e alto contraste no timer escuro.

---

## 2. Tokens Finais (`kanban-light-v1` e `kanban-dark-v1`)

42 tokens atualizados no Penpot (21 em cada conjunto):

| Token | Tema Claro (`kanban-light-v1`) | Tema Escuro (`kanban-dark-v1`) | Uso |
| :--- | :--- | :--- | :--- |
| `bg.canvas` | `#F6F6F7` | `#09090B` | Fundo principal da aplicação |
| `bg.surface` | `#FFFFFF` | `#18181B` | Cards, cabeçalho, modais e auth |
| `bg.subtle` | `#F1F1F3` | `#111114` | Colunas, inputs e fundos secundários |
| `border.default` | `#E4E4E7` | `#27272A` | Hairline 1px padrão (cards, modais, colunas) |
| `border.strong` | `#D4D4D8` | `#3F3F46` | Bordas de botões secundários e foco leve |
| `text.primary` | `#09090B` | `#F4F4F5` | Títulos, texto principal e relógios (contraste > 16:1) |
| `text.secondary` | `#52525B` | `#A1A1AA` | Descrições e rótulos secundários |
| `text.muted` | `#5F5F6A` | `#8F8F99` | Placeholders e notas discretas (ajustado para AA em todas as superfícies) |
| `accent.primary` | `#18181B` | `#F4F4F5` | Ação primária (grafite / branco alto contraste) |
| `accent.primaryHover` | `#27272A` | `#E4E4E7` | Hover da ação primária |
| `accent.soft` | `#EEF2FF` | `#1E1B4B` | Fundo suave discreto de foco/timer ativo |
| `success.fg` | `#047857` | `#34D399` | Ponto de prioridade Baixa e sucesso |
| `success.bg` | `#ECFDF5` | `#052E16` | Fundo sutil de sucesso |
| `success.border` | `#A7F3D0` | `#065F46` | Borda sutil de sucesso |
| `warning.fg` | `#AA4E08` | `#FBBF24` | Ponto de prioridade Média e alerta `Hoje 3/3` (ajustado para AA também sobre `bg.subtle`) |
| `warning.bg` | `#FFFBEB` | `#271A05` | Fundo sutil de alerta/limite |
| `warning.border` | `#FDE68A` | `#78350F` | Borda sutil de alerta/limite |
| `danger.fg` | `#BE123C` | `#FB7185` | Ponto de prioridade Alta, erro e `5/3` |
| `danger.bg` | `#FFF1F2` | `#2B0A14` | Fundo sutil de erro/exclusão |
| `danger.border` | `#FECDD3` | `#881337` | Borda sutil de erro/exclusão |
| `focus.ring` | `#4F46E5` | `#818CF8` | Anel de foco acessível por teclado |

### 2.1 Tokens derivados implementados (`src/tokens.css`)

| Token | Claro | Escuro | Uso |
| :--- | :--- | :--- | :--- |
| `accent.onPrimary` | `#FFFFFF` | `#09090B` | Texto sobre a ação primária |
| `accent.softText` | `#3730A3` | `#C7D2FE` | Texto em timer ativo, filtro ativo e etiquetas |
| `accent.softBorder` | `#C7D2FE` | `#3730A3` | Borda hairline de estados suaves/ativos |
| `danger.solid` / `danger.solidHover` | `#BE123C` / `#9F1239` | `#FB7185` / `#FDA4AF` | Botão destrutivo |
| `danger.onSolid` | `#FFFFFF` | `#09090B` | Texto sobre botão destrutivo |
| `overlay` | `rgba(9, 9, 11, 0.48)` | `rgba(0, 0, 0, 0.66)` | Fundo de modais |
| `shadow.popover` | `0 10px 28px rgba(9,9,11,.14), 0 2px 6px rgba(9,9,11,.06)` | `0 12px 32px rgba(0,0,0,.5), 0 2px 8px rgba(0,0,0,.35)` | Menu `Mover para` |
| `shadow.modal` | `0 18px 48px rgba(9,9,11,.16), 0 2px 6px rgba(9,9,11,.06)` | `0 20px 56px rgba(0,0,0,.6), 0 2px 8px rgba(0,0,0,.4)` | Modais e diálogos |

- Espaçamento: `4, 8, 12, 16, 20, 24, 32px`; raios: `6px` chips/etiquetas, `8px` inputs/botões/subcard do timer, `10px` cards, `12px` colunas/modais, `16px` superfícies de autenticação, `999px` pills.
- `data-theme` é aplicado em `<html>` com `color-scheme` correspondente; sem sessão ou sem preferência explícita o fallback é `prefers-color-scheme` com base clara. Não há armazenamento local de tema.
- Movimento reduzido respeitado (`prefers-reduced-motion: reduce` zera animações e transições); seleção de texto, carets, scrollbar e anel de foco usam tokens do tema.

---

## 3. Tipografia, Espaçamento e Raios

- **Família:** `Inter` (`400` corpo, `500–600` rótulos/botões, `700` títulos/timer).
- **Números alinhados:** `font-variant-numeric: tabular-nums` obrigatório nos relógios (`18:42`, `25:00`, `05:00`) e contadores (`2/3`, `3/3`, `5/3`).
- **Grade base:** múltiplos de `4px` (`4, 8, 12, 16, 20, 24, 32`).
- **Raios:** `6px` chip/etiqueta/botão de ação · `8px` input/botão/subcard timer · `10px` card · `12px` coluna/modal · `16px` auth split-screen · `999px` pill.
- **Breakpoints:** Desktop (`≥ 1024px`, referência `1280px`), Tablet (`768–1023px`), Mobile (`390px`, 1 coluna com alvos ≥ `44px`).

---

## 4. Status no Penpot e Exportações

- **Tokens atualizados:** `kanban-light-v1` (21/21) e `kanban-dark-v1` (21/21) no Penpot; `text.muted` e `warning.fg` do tema claro ajustados para AA também sobre `bg.subtle` conforme medições abaixo.
- **Pranchas no Penpot:** `32`, `33`, `34` (página `Design System`) e `35`, `36`, `37` (página `Polish v2 — Modais e Mobile`), preservando `00`–`31`.
- **Exports v2 disponíveis** em `/var/lib/openbot/OpenBot/Shared/projetos/kanban/exports/` (6/6 confirmados em disco, usados como referência visual da #52):
  - `32-v2-design-system-tokens.png`
  - `33-v2-login-cadastro.png`
  - `34-v2-quadro-claro.png`
  - `35-v2-quadro-escuro.png`
  - `36-v2-modais-estados.png`
  - `37-v2-mobile-390.png`
- **Tokens implementados no app:** `src/tokens.css`, importado antes dos componentes em `src/main.tsx`; implementação e evidências da #52 na branch `feature/issue-52-design-system-temas` (PR para `dev`).

---

## 5. Medições de contraste (WCAG AA)

Medições calculadas por luminância relativa (fórmula WCAG 2.x) sobre os valores finais de `src/tokens.css`. Placeholders usam `color: var(--text-muted)` com `opacity: 1` (sem transparência adicional), portanto a razão real é a da tabela. Alvo: texto normal ≥ 4,5:1 e foco/UI ≥ 3:1.

| Combinação | Claro | Escuro | Situação |
| :--- | ---: | ---: | :--- |
| `text.primary` sobre `bg.canvas` | 18,42:1 | 18,10:1 | AA/AAA |
| `text.primary` sobre `bg.surface` | 19,90:1 | 16,12:1 | AA/AAA |
| `text.primary` sobre `bg.subtle` | 17,64:1 | 17,15:1 | AA/AAA |
| `text.secondary` sobre `bg.canvas` | 7,16:1 | 7,76:1 | AA/AAA |
| `text.secondary` sobre `bg.surface` | 7,73:1 | 6,91:1 | AA/AAA |
| `text.secondary` sobre `bg.subtle` | 6,85:1 | 7,35:1 | AA/AAA |
| `text.muted` (placeholder, opacity 1) sobre `bg.surface` | 6,30:1 | 5,53:1 | AA |
| `text.muted` (placeholder, opacity 1) sobre `bg.subtle` | 5,59:1 | 5,89:1 | AA |
| `text.muted` sobre `bg.canvas` | 5,84:1 | 6,21:1 | AA |
| `text.primary` (timer ativo) sobre `accent.soft` | 17,79:1 | 14,54:1 | AA/AAA |
| `text.secondary` (modo/ciclos) sobre `accent.soft` | 6,91:1 | 6,24:1 | AA |
| `accent.softText` sobre `accent.soft` | 8,88:1 | 10,72:1 | AA/AAA |
| `accent.onPrimary` sobre `accent.primary` | 17,72:1 | 18,10:1 | AA/AAA |
| `accent.onPrimary` sobre `accent.primaryHover` | 14,89:1 | 15,68:1 | AA/AAA |
| `success.fg` sobre `success.bg` | 5,21:1 | 7,75:1 | AA |
| `success.fg` sobre `bg.subtle` | 4,86:1 | 9,80:1 | AA |
| `warning.fg` sobre `warning.bg` | 5,33:1 | 10,18:1 | AA |
| `warning.fg` sobre `bg.subtle` | 4,90:1 | 11,29:1 | AA |
| `danger.fg` sobre `danger.bg` | 5,72:1 | 6,75:1 | AA |
| `danger.fg` sobre `bg.surface` | 6,29:1 | 6,58:1 | AA |
| `danger.fg` sobre `bg.subtle` | 5,57:1 | 7,00:1 | AA |
| `danger.onSolid` sobre `danger.solid` | 6,29:1 | 7,39:1 | AA |
| `focus.ring` sobre `bg.surface` (não texto) | 6,29:1 | 5,94:1 | AA (≥ 3:1) |
| `focus.ring` sobre `bg.canvas` (não texto) | 5,82:1 | 6,67:1 | AA (≥ 3:1) |
| `focus.ring` sobre `bg.subtle` (não texto) | 5,57:1 | 6,32:1 | AA (≥ 3:1) |

### 5.1 Validação no navegador (Chromium)

- **Desktop 1280, tablet 820 e mobile 390 nos dois temas:** sem overflow horizontal (`scrollWidth <= innerWidth`), colunas reais na ordem `Backlog`, `Hoje`, `Em andamento`, `Concluído`; 4 colunas no desktop, 2 no tablet e 1 no mobile 390.
- **Alvos de toque no mobile:** botões, inputs e links das telas de autenticação e do quadro com altura ≥ 44px; nenhuma ação depende de hover.
- **Autenticação:** campo `Nome` preservado no cadastro; subtítulo do login claro (`Use seu e-mail e senha para acessar seu quadro.`) com margem direita dentro do painel; botão de som do Pomodoro preservado e acessível no cabeçalho.
- **Capturas e medições:** prints claro/escuro em desktop, tablet e 390px, modais, foco e tabela de razões versionados nas evidências da #52.
