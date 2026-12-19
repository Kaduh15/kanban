# 03 — Arquitetura e Contratos (por fatia)

> Preenchido pelo **Tech Lead** (`role:tech-lead`). Documento vivo: a arquitetura evolui por fatia e só o necessário para a fatia atual deve ser detalhado. **Nenhuma decisão estrutural pode ser presumida ou ficar em aberto para os Devs.**

## Contexto

- **Projeto:**
- **Issue Pai (fatia atual):** #
- **Fatia atual:** <título>
- **Documentos relacionados:** `docs/01-mvp-scope.md`, `docs/02-ui-flows.md`, `docs/adr/`
- **Penpot / Design System:** (quando aplicável)

## Decisões Técnicas Confirmadas pelo Usuário

> Toda decisão estrutural (stack, linguagem, framework, banco, ORM, auth, hospedagem, bibliotecas principais) deve ter **confirmação explícita do usuário** registrada em ADR. Decisões já confirmadas são herdadas nas fatias seguintes; só novas decisões ou mudanças são perguntadas.

| Decisão | Valor escolhido | ADR | Confirmado pelo usuário em |
| :--- | :--- | :--- | :--- |
| Linguagem / runtime | | `docs/adr/0001-...md` | |
| Framework front-end | | | |
| Framework back-end | | | |
| Banco de dados | | | |
| ORM / query builder | | | |
| Autenticação | | | |
| Hospedagem / deploy | | | |

## Stack e Versões (da fatia atual)

| Camada | Tecnologia | Versão | Observações |
| :--- | :--- | :--- | :--- |
| Linguagem | | | |
| Frontend | | | |
| Backend | | | |
| Banco de dados | | | |
| ORM / query builder | | | |
| Testes | | | |
| Lint / formatação | | | |

## Estilo Arquitetural

- Padrão escolhido (padrão: monolito modular por feature/domínio):
- Justificativa curta:
- O que explicitamente NÃO será feito agora (ex.: microserviços, filas, abstrações prematuras):

## Estrutura de Pastas

```text
src/
├── features/
│   └── <feature>/
│       ├── ...
└── shared/
```

## Modelo de Dados (da fatia atual)

### Entidades

| Entidade | Campos | Chaves / índices | Observações |
| :--- | :--- | :--- | :--- |
| | | | |

### Relacionamentos

- 

### Migrations e Seed

- Estratégia de migrations:
- Seed/fixtures:

## Contratos de API (da fatia atual)

### Padrão de erro

```json
{ "code": "VALIDATION_ERROR", "message": "Mensagem legível", "details": [] }
```

### Endpoints

#### `METHOD /path`

- **Objetivo:**
- **Autenticação / autorização:**
- **Request:**
  ```json
  {}
  ```
- **Response de sucesso:** status e corpo
- **Erros:** status, `code` e quando ocorrem
- **Regras de negócio relacionadas:**

## Autenticação e Autorização

- Estratégia:
- Expiração/renovação:
- Onde a permissão é validada:

## Decisões Arquiteturais (ADRs)

| ADR | Título | Status |
| :--- | :--- | :--- |
| `docs/adr/0001-...md` | | aceita |

## Quebra em Sub-issues (somente da fatia atual)

| Sub-issue | Papel | Modo de design | Objetivo | Depende de |
| :--- | :--- | :--- | :--- | :--- |
| # | `role:backend` | `não se aplica` | | |
| # | `role:frontend` | `design:skeleton` | | |

## Perguntas Abertas

> **Gate obrigatório:** deve estar vazio antes de mover a Issue Pai para `status:in-progress` e criar as Sub-issues em `status:ready`. Se houver pergunta sem resposta, pergunte ao usuário (`ask_user`, uma por vez) e pare; não presuma a resposta.

- Nenhuma.

## Decisões Assumidas (proibido)

> Este bloco deve permanecer vazio. Qualquer item aqui é uma decisão não confirmada pelo usuário e bloqueia a criação de Sub-issues até virar pergunta + ADR.

- Nenhuma.
