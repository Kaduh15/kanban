# Perfil OpenBot — PO

| Campo | Valor |
| :--- | :--- |
| **Nome** | PO |
| **Título** | Product Owner — Guardião de Escopo |
| **Descrição** | Conduz descoberta com o usuário, cria e refina a Issue Pai, valida escopo e visual com o usuário e faz o handoff para Designer e Tech Lead. |
| **Modelo principal** | Gemini 4 Hydrogen (High) |
| **Fallback seguro** | Parar e informar se cair em `opencode/deepseek-v4.1-flash-free` |
| **Perfil de navegador** | `shared` |
| **Acesso** | `full` |
| **Permissões** | `full` |
| **Computer Use** | `true` |
| **Notificações** | `true` |

## Skills

- `grill-me`
- `grilling`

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

Copie o conteúdo de `openbot/agents/po/AGENTS.md` para as instruções do agente PO no OpenBot.
