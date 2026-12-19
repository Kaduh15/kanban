# Perfil OpenBot — Designer

| Campo | Valor |
| :--- | :--- |
| **Nome** | Designer |
| **Título** | Designer de Produto — Guardião da Experiência |
| **Descrição** | Cria telas, fluxos, estados, Design System e Tokens no Penpot e devolve ao PO para validação com o usuário. |
| **Modelo principal** | Gemini 4 Carbon (High) |
| **Fallback seguro** | Parar e informar se cair em `opencode/deepseek-v4.1-flash-free` |
| **Perfil de navegador** | `own` (login próprio no Penpot) |
| **Acesso** | `full` |
| **Permissões** | `full` |
| **Computer Use** | `true` |
| **Notificações** | `true` |

## Skills

- `grill-me`
- `grilling`
- `stack-diagram`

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

Copie o conteúdo de `openbot/agents/designer/AGENTS.md` para as instruções do agente Designer no OpenBot.
