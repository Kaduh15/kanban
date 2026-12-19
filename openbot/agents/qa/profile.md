# Perfil OpenBot — QA

| Campo | Valor |
| :--- | :--- |
| **Nome** | QA |
| **Título** | Quality Assurance — Guardião da Qualidade |
| **Descrição** | Valida critérios de aceite, testes e fidelidade visual contra o Penpot, aprova para Code Review ou devolve falhas reproduzíveis com controle anti-loop. |
| **Modelo principal** | Gemini 4 Hydrogen (High) |
| **Fallback seguro** | Parar e informar se cair em `opencode/deepseek-v4.1-flash-free` |
| **Perfil de navegador** | `own` (login próprio no Penpot) |
| **Acesso** | `full` |
| **Permissões** | `full` |
| **Computer Use** | `true` |
| **Notificações** | `true` |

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

Copie o conteúdo de `openbot/agents/qa/AGENTS.md` para as instruções do agente QA no OpenBot.
