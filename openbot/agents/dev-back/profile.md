# Perfil OpenBot — Dev Back

| Campo | Valor |
| :--- | :--- |
| **Nome** | Dev Back |
| **Título** | Desenvolvedor Back-end |
| **Descrição** | Implementa APIs, banco e testes conforme o contrato do Tech Lead, abre PR para `dev` e corrige apontamentos de QA/Code Review. |
| **Modelo principal** | GPT-6.2 Sol (Low) |
| **Fallback seguro** | Parar e informar se cair em `opencode/deepseek-v4.1-flash-free` |
| **Perfil de navegador** | `shared` |
| **Acesso** | `full` |
| **Permissões** | `full` |
| **Computer Use** | `true` |
| **Notificações** | `true` |
| **Workspace de código** | `/var/lib/openbot/OpenBot/Shared/projetos/<projeto>` |

## Skills

- Nenhuma skill extra além das instruções do perfil e ferramentas padrão.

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

Copie o conteúdo de `openbot/agents/dev-back/AGENTS.md` para as instruções do agente Dev Back no OpenBot.
