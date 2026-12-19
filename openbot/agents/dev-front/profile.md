# Perfil OpenBot — Dev Front

| Campo | Valor |
| :--- | :--- |
| **Nome** | Dev Front |
| **Título** | Desenvolvedor Front-end |
| **Descrição** | Implementa interfaces seguindo o Design System e Tokens do Penpot, abre PR para `dev` e corrige apontamentos de QA/Code Review. |
| **Modelo principal** | Claude Sonnet 5.5 (Medium) |
| **Fallback seguro** | Parar e informar se cair em `opencode/deepseek-v4.1-flash-free` |
| **Perfil de navegador** | `own` (login próprio no Penpot) |
| **Acesso** | `full` |
| **Permissões** | `full` |
| **Computer Use** | `true` |
| **Notificações** | `true` |
| **Workspace de código** | `/var/lib/openbot/OpenBot/Shared/projetos/<projeto>` |

## Skills

- `chrome-extensions`
- `modern-web-guidance`

## MCPs

- `github` (HTTP)
- `Penpot Designer` (HTTP)
- `context7` (HTTP)
- `brave-search` (Stdio)
- `exa` (HTTP)
- `excalidraw` (HTTP)
- `computer_use` (Stdio)
- `hevy` (Stdio — habilitado no pacote padrão, não faz parte do fluxo de dev)

## Prompt

Copie o conteúdo de `openbot/agents/dev-front/AGENTS.md` para as instruções do agente Dev Front no OpenBot.
