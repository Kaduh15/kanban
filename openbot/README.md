# Agentes no OpenBot

Os 6 agentes do Time de Dev rodam no OpenBot. Esta pasta guarda os **prompts** e os **metadados de configuração** de cada um para consulta, versionamento e ajuste.

## Papéis

| Pasta | Agente | Modelo principal | Perfil de navegador | Skills extras |
| :--- | :--- | :--- | :--- | :--- |
| `po/` | PO | Gemini 4 Hydrogen (High) | `shared` | `grill-me`, `grilling` |
| `designer/` | Designer | Gemini 4 Carbon (High) | `own` | `grill-me`, `grilling`, `stack-diagram` |
| `tech-lead/` | Tech Lead | GPT-6.3 Astra (Low) | `shared` | `grill-me`, `grilling`, `stack-diagram` |
| `dev-back/` | Dev Back | GPT-6.2 Sol (Low) | `shared` | — |
| `dev-front/` | Dev Front | Claude Sonnet 5.5 (Medium) | `own` | `chrome-extensions`, `modern-web-guidance` |
| `qa/` | QA | Gemini 4 Hydrogen (High) | `own` | — |

Todos os agentes têm `access: full`, `permissions: full`, `computerUse: true` e `notifications: true`, e compartilham os MCPs `github`, `Penpot Designer`, `context7`, `brave-search`, `exa`, `excalidraw`, `computer_use` e `hevy` (o `hevy` não faz parte do fluxo de dev).

## Como usar

1. Abra as configurações do agente no OpenBot.
2. Copie o conteúdo de `openbot/agents/<papel>/AGENTS.md` para as instruções do agente (campo de instruções / `AGENTS.md` do workspace dele).
3. Confira em `openbot/agents/<papel>/profile.md` se modelo, skills, MCPs, perfil de navegador e permissões batem com o configurado.
4. Garanta que os agentes consigam ler o `AGENTS.md` da raiz do projeto e acessar o repositório correto no GitHub.
5. Dev Back e Dev Front trabalham em `/var/lib/openbot/OpenBot/Shared/projetos/<projeto>`.

## Regra de segurança global

Se qualquer agente cair no modelo de fallback gratuito `opencode/deepseek-v4.1-flash-free`, ele deve **parar imediatamente e informar o usuário**, sem editar código, Penpot ou Issues. Essa regra está repetida no início de todos os prompts.

## Fonte de verdade

- Protocolo global: `AGENTS.md` na raiz do projeto.
- Estado operacional: labels `status:*` / `role:*` nas Issues e PRs do GitHub; modo de design em `design:skeleton` / `design:polish`.
- Escopo: uma Issue Pai = uma fatia vertical; roadmap em `docs/01-mvp-scope.md`.
- Artefatos: `docs/01-mvp-scope.md`, `docs/02-ui-flows.md` (Spec v0 + polish), `docs/03-architecture.md`, `docs/adr/`.
- Design: arquivo do Penpot com página exclusiva de Design System e Tokens (usado no `design:polish`; no `design:skeleton` basta wireframe/estrutura).
