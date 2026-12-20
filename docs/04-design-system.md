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
| `text.muted` | `#71717A` | `#71717A` | Placeholders e notas discretas |
| `accent.primary` | `#18181B` | `#F4F4F5` | Ação primária (grafite / branco alto contraste) |
| `accent.primaryHover` | `#27272A` | `#E4E4E7` | Hover da ação primária |
| `accent.soft` | `#EEF2FF` | `#1E1B4B` | Fundo suave discreto de foco/timer ativo |
| `success.fg` | `#047857` | `#34D399` | Ponto de prioridade Baixa e sucesso |
| `success.bg` | `#ECFDF5` | `#052E16` | Fundo sutil de sucesso |
| `success.border` | `#A7F3D0` | `#065F46` | Borda sutil de sucesso |
| `warning.fg` | `#B45309` | `#FBBF24` | Ponto de prioridade Média e alerta `Hoje 3/3` |
| `warning.bg` | `#FFFBEB` | `#271A05` | Fundo sutil de alerta/limite |
| `warning.border` | `#FDE68A` | `#78350F` | Borda sutil de alerta/limite |
| `danger.fg` | `#BE123C` | `#FB7185` | Ponto de prioridade Alta, erro e `5/3` |
| `danger.bg` | `#FFF1F2` | `#2B0A14` | Fundo sutil de erro/exclusão |
| `danger.border` | `#FECDD3` | `#881337` | Borda sutil de erro/exclusão |
| `focus.ring` | `#4F46E5` | `#818CF8` | Anel de foco acessível por teclado |

---

## 3. Tipografia, Espaçamento e Raios

- **Família:** `Inter` (`400` corpo, `500–600` rótulos/botões, `700` títulos/timer).
- **Números alinhados:** `font-variant-numeric: tabular-nums` obrigatório nos relógios (`18:42`, `25:00`, `05:00`) e contadores (`2/3`, `3/3`, `5/3`).
- **Grade base:** múltiplos de `4px` (`4, 8, 12, 16, 20, 24, 32`).
- **Raios:** `6px` chip/etiqueta/botão de ação · `8px` input/botão/subcard timer · `10px` card · `12px` coluna/modal · `16px` auth split-screen · `999px` pill.
- **Breakpoints:** Desktop (`≥ 1024px`, referência `1280px`), Tablet (`768–1023px`), Mobile (`390px`, 1 coluna com alvos ≥ `44px`).

---

## 4. Status no Penpot e Exportações

- **Tokens atualizados:** `kanban-light-v1` (21/21) e `kanban-dark-v1` (21/21).
- **Pranchas recriadas no Penpot:** `32`, `33`, `34` (página `Design System`) e `35` (página `Telas e Fluxos`).
- **Pendente (congelamento da aba do Penpot MCP):** recriar e exportar `36` e `37` e re-exportar os PNGs `32`–`35` para `/var/lib/openbot/OpenBot/Shared/projetos/kanban/exports/`.
