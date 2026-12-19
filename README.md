# Kanban Foco Diário

Aplicação local de quadro kanban pessoal (Fatia 0 — walking skeleton), com React 19, TypeScript 5.9 estrito, CSS simples, Vite 7, Biome 2, Vitest 4 e Playwright 1. A Fatia 1 adiciona uma API local e PostgreSQL, com cadastro, sessão e quadro por conta. Depois de autenticar, o quadro carrega, cria e move tarefas pela API (`/api/tasks`), sem gravar o quadro da conta no navegador. Se existir um lote válido e não vazio em `kanban.board.v1` da Fatia 0, o app oferece importação opcional após o login, sem enviar títulos antes do consentimento explícito; a cópia local só é removida após a confirmação do servidor e se o conteúdo continuar idêntico. "Agora não" suprime a oferta apenas na sessão atual do navegador sem apagar a chave.

## Executar localmente

- **Requisitos:** Node.js 24 e npm.
- **Origem local fixa:** `http://localhost:5173` (`npm run dev`). O quadro autenticado usa a API e o PostgreSQL locais; a chave legada `kanban.board.v1` é apenas lida para a oferta de importação opcional e nunca recebe o quadro da conta.
- **Instalação reproduzível:** `npm ci`
- **Desenvolvimento:** `npm run dev`
- **Build e pré-visualização:** `npm run build` e `npm run preview` (`http://localhost:4173`).

## API local e PostgreSQL

Instale o Docker com Compose para executar a API. Copie `.env.example` para
`.env` caso ainda não exista. A configuração de exemplo usa credenciais locais
de desenvolvimento. Execute na raiz:

```sh
npm ci
docker compose up -d --wait db
npm run db:migrate
npm run dev:api
```

Em outro terminal, execute `npm run dev`. A origem continua em
`http://localhost:5173`. Consulte `http://localhost:5173/api/health` para
verificar a conexão com o banco migrado. A API escuta apenas em
`127.0.0.1:3001` e devolve HTTP 503 se o banco estiver indisponível.

A API de autenticação aceita a origem exata de `AUTH_ORIGIN` (padrão
`http://localhost:5173`). Cadastro e login compartilham um limite local de 10
tentativas por e-mail e 30 por IP a cada janela de 15 minutos.

É seguro repetir `npm run db:migrate`. `docker compose down` mantém o volume
do banco. Rode `npm run test:integration` apenas em banco de teste vazio e
migrado. O CI cria e remove seu próprio banco e volume.

## Scripts e validação

| Comando | O que faz |
| :--- | :--- |
| `npm run dev` | Sobe o app local em `http://localhost:5173`. |
| `npm run lint` | Lint com Biome. |
| `npm run format` / `npm run format:check` | Formata ou confere a formatação com Biome. |
| `npm run typecheck` | Checagem de tipos com TypeScript estrito. |
| `npm run test` | Testes unitários de modelo, leitor legado, importação, API de autenticação e tarefas, quadro e sessão com Vitest, além dos testes do servidor. |
| `npm run build` | Typecheck e build de produção com Vite em `dist/`. |
| `npm run test:e2e` | Build, pré-visualização local e abertura no Chromium com Playwright, com API de autenticação, tarefas e importação simulada por rota nos testes. |
| `npm run test:e2e:real` | E2E Playwright sem interceptação contra PostgreSQL, API e Vite reais em `http://localhost:5173`; exige banco migrado, `npm run dev:api` e `npm run dev` rodando. |
| `./scripts/check.sh` | Validação dos arquivos de bootstrap do time. |

A CI em `.github/workflows/ci.yml` roda `npm ci`, lint, formatação, typecheck, testes, build e E2E (Chromium) a cada PR para `dev`, preservando a validação de bootstrap do repositório. O job `database` roda a suíte E2E real (`e2e-real/`) no Chromium contra PostgreSQL 17 migrado, API e Vite reais, sem interceptação de API, antes de parar o banco para o teste de indisponibilidade.

---

# Agent Team Template

Template de processo e automação para um time de 6 agentes de IA operando via **GitHub Issues, Sub-issues, Labels, Pull Requests e GitHub Projects v2**, com design no **Penpot** e execução no **OpenBot**.

Este repositório não impõe stack de aplicação: ele entrega o esqueleto de governança, os templates de issues/PRs, o workflow de sincronização com o Project e os prompts dos agentes. O trabalho é organizado em **fatias verticais incrementais** (uma Issue Pai = uma fatia), com **Design Skeleton-First + Polish incremental** e **decisões técnicas confirmadas pelo usuário**, depois conduzidos por PO → Designer → Tech Lead → Devs → QA → Code Review.

## Time

| Agente | Papel | Limites principais |
| :--- | :--- | :--- |
| **PO** | Refina escopo, cria a Issue Pai e valida escopo/visual com você | Não escreve código, não desenha no Penpot, não avança sem seu OK |
| **Designer** | Cria o Spec v0 (`design:skeleton`) da fatia, depois Design System/Tokens e telas finais (`design:polish`) no Penpot | Não aprova escopo sozinho, não desenha telas fora da fatia, não edita código |
| **Tech Lead** | Entrevista técnica obrigatória, ADRs, arquitetura/contratos da fatia, Sub-issues, Code Review e escalonamentos | Não edita código, não faz merge, não presume stack/banco/libs |
| **Dev Back** | APIs, banco e testes da fatia | Não faz merge, não define arquitetura, não atua no front |
| **Dev Front** | UI funcional no `design:skeleton`; tokens/CSS no `design:polish` | Não faz merge, não altera Design System, não atua no back |
| **QA** | Valida critérios de aceite, testes e fidelidade visual | Não corrige código, não faz Code Review de arquitetura |

## Fluxo

```mermaid
flowchart TD
    User["Você (Usuário)"] <-->|"1 pergunta por vez (ask_user)"| PO["PO (status:backlog): recorta 1 fatia"]
    PO -->|"status:design + design:skeleton"| Designer["Designer: Spec v0 rápido da fatia"]
    Designer <-->|"Valida estrutura com você"| User
    PO -->|"OK do Spec v0"| TL["Tech Lead (status:architecture): entrevista técnica + ADR"]
    TL -->|"Cria Sub-issues da fatia (status:ready)"| Devs["Dev Back / Dev Front (status:in-progress)"]
    Devs -->|"PR para dev (status:qa)"| QA["QA: valida conforme design:skeleton/polish"]
    QA -->|"Reprova bloqueante 1x/2x (status:changes-requested)"| Devs
    QA -->|"Reprova bloqueante 3x (escalate:tech-lead + blocked)"| TL
    QA -->|"Aprova (status:review)"| TL
    TL -->|"Reprova Code Review (status:changes-requested)"| Devs
    TL -->|"Aprova Code Review (status:awaiting-merge)"| User
    User -->|"Merge da fatia funcional"| Next["Próxima fatia do roadmap ou polish (design:polish)"]
```

1. **PO** conversa com você (uma pergunta por vez), registra a visão e o roadmap em `docs/01-mvp-scope.md` e detalha **somente a fatia atual** (uma Issue Pai em `status:backlog` + `role:po`). Na Fatia 0, o recorte é um **walking skeleton**: repo rodando + CI/lint/testes + 1 fluxo real ponta a ponta.
2. **Designer** cria o **Spec v0 da fatia** (`status:design` + `role:designer` + `design:skeleton`): escopo, wireframe em blocos, campos/ações, 4 estados e navegação em `docs/02-ui-flows.md`. Sem Design System completo, tokens finais ou telas fora da fatia. O PO valida com você; estética/tokens finais ficam para `design:polish`.
3. **Tech Lead** (`status:architecture` + `role:tech-lead`) faz a **entrevista técnica obrigatória** (uma pergunta por vez): confirma preferências/restrições e decisões estruturais (stack, linguagem, framework, banco, auth, hospedagem), registra ADRs e só então define arquitetura/contrato/schema **da fatia** e cria as Sub-issues (`status:ready` + `role:backend`/`role:frontend`, com modo de design). Gate: `Perguntas Abertas` vazio. Em seguida move a Issue Pai para `status:in-progress`.
4. **Devs** puxam suas Sub-issues, criam branch a partir de `dev`, codificam, rodam checks e abrem PR para `dev` com `Closes #<sub-issue>` (`status:qa` + `role:qa`). No `design:skeleton`, o Dev Front implementa UI funcional com visual simples e os 4 estados, sem esperar tokens finais.
5. **QA** testa o PR antes do Tech Lead conforme o modo:
   - `design:skeleton`: valida fluxo principal, contrato de dados, 4 estados, navegação e bloqueios críticos; **não reprova por estética** (sugestões visuais viram itens não bloqueantes “Para design:polish”, sem contar no `qa-retry`). Aprova (`status:review` + `role:tech-lead`) ou reprova por bug bloqueante (`status:changes-requested` + `qa-retry:1/2`; na 3ª, `escalate:tech-lead` + `blocked`).
   - `design:polish`: valida fidelidade visual aos tokens/Design System/Penpot, responsividade, acessibilidade e regressão funcional, com o mesmo protocolo de reprovação.
6. **Tech Lead** faz Code Review sem editar código. Se reprovar, devolve para `status:changes-requested`; o Dev corrige e o card volta para `status:qa`. Se aprovar, move para `status:awaiting-merge` e libera para você revisar e fazer o merge final.
7. Ao mergear o PR em `dev`, o workflow fecha a Sub-issue e move para `status:done`. Quando todas as Sub-issues da Issue Pai estiverem concluídas, o workflow move a Issue Pai para `status:done` (coluna Done) e comenta para a validação ponta a ponta. Se uma Sub-issue for reaberta ou uma nova for criada/vinculada, a Issue Pai volta para `status:in-progress` (coluna In Progress).
8. **Polish incremental**: a fatia funcional pode ser mergeada sem o polish. O refinamento visual/tokens vira uma Issue Pai própria (ou item de fatia de polish no roadmap) com `design:polish`, seguindo o ciclo normal (Designer → Tech Lead → Dev Front → QA). Não bloqueia a fatia funcional, mas é exigido para o MVP ser considerado concluído.

### Início greenfield (pontos de atenção)

- **Uma fatia por vez:** o roadmap completo fica em `docs/01-mvp-scope.md` (uma linha por fatia futura); só a fatia atual ganha critérios detalhados e vira Issue Pai.
- **Sem Design System completo antes do primeiro fluxo rodar:** no `design:skeleton` o Designer entrega o Spec v0 em minutos; tokens/DS completo e fidelidade visual são `design:polish` posterior (não bloqueia o merge funcional).
- **Sem “chute” de stack:** o Tech Lead pergunta e obtém confirmação explícita do usuário; decisões ficam em `docs/adr/` e são herdadas pelas próximas fatias.
- **Skeleton de UI não é desculpa para quebrar funcionalidade:** o QA continua validando fluxo, contrato de dados, 4 estados e bloqueios críticos.

## Labels e colunas do Project

| Label | Coluna | Responsável | Próximo estado |
| :--- | :--- | :--- | :--- |
| `status:backlog` | Backlog | `role:po` | `status:design` + `role:designer` + `design:skeleton` (ou `design:polish`) |
| `status:design` | Design | `role:designer` | `status:architecture` + `role:tech-lead` |
| `status:architecture` | Arquitetura | `role:tech-lead` | Sub-issues `status:ready`; pai `status:in-progress` |
| `status:ready` | Ready | `role:backend` / `role:frontend` | `status:in-progress` |
| `status:in-progress` | In Progress | Dev | `status:qa` + `role:qa` |
| `status:qa` | QA | `role:qa` | `status:review` + `role:tech-lead` ou `status:changes-requested` |
| `status:review` | Code Review | `role:tech-lead` | `status:awaiting-merge` ou `status:changes-requested` |
| `status:changes-requested` | Em Correção | Dev | `status:qa` + `role:qa` |
| `status:awaiting-merge` | Aguardando Merge | Você | `status:done` (merge/close) |
| `status:done` | Done | — | — |

Labels auxiliares: `role:po`, `role:designer`, `role:tech-lead`, `role:backend`, `role:frontend`, `role:qa`, `design:skeleton`, `design:polish`, `blocked`, `escalate:tech-lead`, `qa-retry:1`, `qa-retry:2`.

- **`design:skeleton`**: Spec v0/wireframe funcional da fatia; QA valida comportamento/estrutura e não reprova por estética.
- **`design:polish`**: tokens/Design System/responsividade final; QA valida fidelidade visual + regressão. Não bloqueia a fatia funcional.

## Estrutura

```text
.
├── AGENTS.md                     # protocolo global do time
├── docs/                         # artefatos de PO, Designer, Tech Lead e ADRs
├── .github/ISSUE_TEMPLATE/       # Issue Pai, Sub-issue e Bug do QA
├── .github/PULL_REQUEST_TEMPLATE.md
├── .github/workflows/            # project-sync + CI mínima
├── scripts/
│   ├── bootstrap-github.sh       # configura labels, Project, secret e branches
│   └── check.sh                  # validação local usada no CI
└── openbot/agents/<papel>/       # prompts e metadados dos 6 agentes
```

## Como aplicar em um projeto novo

1. Crie o repositório a partir deste template (ou copie os arquivos) e clone localmente.

   > **Atenção:** o GitHub copia apenas a branch padrão (`main`); a branch `dev` não vem junto. **Não crie a `dev` pelo botão “Initialize branch” do GitHub UI** — isso cria uma branch órfã, sem histórico compartilhado com `main`, e gera erro de *unrelated histories* em merges/PRs. Deixe o `bootstrap-github.sh` criar a `dev` a partir da `main` (passo 3) ou crie manualmente a partir da `main`.

2. Autentique o GitHub CLI com os escopos necessários:

   ```bash
   gh auth login   # escopos: repo, project, workflow
   ```

3. Na raiz do projeto, rode o bootstrap do GitHub com um token dedicado em `PROJECT_TOKEN`:

   ```bash
   PROJECT_TOKEN=<pat> ./scripts/bootstrap-github.sh --owner <owner> --repo <repo>
   ```

   Para testes locais, é possível usar o token do próprio `gh auth` (precisa ter o escopo `project`):

   ```bash
   ./scripts/bootstrap-github.sh --owner <owner> --repo <repo> --allow-gh-token
   ```

   O script cria/atualiza as labels, cria o Project v2 com as 10 colunas do campo `Status`, garante a view de board **Kanban**, vincula o Project ao repositório, define a variável `PROJECT_NUMBER`, valida o token e grava o secret `PROJECT_TOKEN`, cria a branch `dev` e tenta proteger `main` e `dev`.

   Opções úteis: `--project-title "Meu Projeto"`, `--dry-run`, `--allow-gh-token`, `--no-secret`, `--no-protect`.

4. Crie (ou ajuste) os 6 agentes no OpenBot com os prompts e metadados de `openbot/agents/`. Veja `openbot/README.md`.
5. Envie a ideia inicial ao PO e acompanhe o fluxo pelas Issues e pelo Project. O PO registra a visão/roadmap e recorta a primeira fatia; não espere backlog detalhado do MVP inteiro nem Design System completo antes do primeiro fluxo rodar.

## Padrão de commits

Todo commit deve ter **título + corpo descritivo**:

```text
<tipo>(<escopo>): <título curto>

<descrição detalhada: o que mudou e por quê>

- <detalhes relevantes>
- <impacto, decisões ou observações>
```

- **Título:** Conventional Commits (`feat`, `fix`, `chore`, `refactor`, `test`, `docs`, `style`, `perf`, `build`, `ci`), no imperativo, curto (até ~72 caracteres), sem ponto final.
- **Corpo obrigatório:** separado do título por uma linha em branco, explicando o que foi alterado, o motivo, o impacto e decisões relevantes. Pode usar bullets.
- **Rodapé opcional:** `Refs #<ID>` para referenciar a Sub-issue. O fechamento continua sendo pela PR com `Closes #<sub-issue>`, não no commit.

Exemplo:

```text
feat(orders): add POST /orders endpoint

Implementa a criação de pedidos com validação de itens e persistência
no banco, seguindo o contrato de docs/03-architecture.md.

- Valida payload e retorna 400 VALIDATION_ERROR
- Persiste o pedido com status PENDING
- Adiciona testes de integração para sucesso, 400 e 401

Refs #18
```

## Validação local

```bash
./scripts/check.sh
```

Valida arquivos obrigatórios, YAMLs, sintaxe dos scripts e ausência de referências específicas de projeto.

## Token do Project (`PROJECT_TOKEN`)

O `GITHUB_TOKEN` padrão do Actions **não** consegue alterar Projects v2. O workflow `project-sync.yml` usa o secret `PROJECT_TOKEN` para:

- adicionar issues ao Project e atualizar a coluna `Status`;
- adicionar/remover labels e papéis nas issues;
- fechar issues vinculadas quando o PR é mergeado em `dev`.

Opções de token:

- **PAT clássico dedicado (mais simples):** GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token. Escopos: `repo` e `project` (e `read:org` se o Project for de uma organização).
- **GitHub App:** token de instalação com Projects (read/write), Issues (read/write), Pull requests (read/write) e Contents (read).
- **Token do `gh auth`:** só com `--allow-gh-token`; o script verifica se o token tem o escopo `project`. Não é recomendado para produção por ser um token pessoal amplo.

O script valida o token (acesso ao repositório e leitura do Project) antes de gravá-lo como secret. Se o secret já existir e você não informar `PROJECT_TOKEN`, ele é mantido. Se o `PROJECT_TOKEN` do Actions não tiver permissão no Project, o workflow falha com uma mensagem explícita pedindo para revisar as permissões.

## Observações

- **Project e template:** o GitHub não copia um Project v2 ao criar um repositório a partir do template. Rode o `bootstrap-github.sh` em cada projeto novo para criar labels (incluindo `design:skeleton` e `design:polish`), Project, view Kanban, variável/secret e branch `dev`.
- **Fatia vertical e WIP:** cada Issue Pai é uma fatia; o roadmap completo fica em `docs/01-mvp-scope.md`. Só detalhe/desenhe/arquitete a fatia atual; fatias futuras ficam em uma linha no roadmap até chegar a vez.
- **Decisões técnicas:** o Tech Lead deve confirmar explicitamente com o usuário stack/banco/auth/hospedagem/bibliotecas em projeto greenfield (ou herdar ADRs existentes) antes de criar Sub-issues. `docs/03-architecture.md` deve ter `Perguntas Abertas` vazio e nenhuma decisão assumida. O template não traz stack padrão (`stack.defaults`) de propósito.
- **Design skeleton x polish:** em `design:skeleton`, o QA valida funcionalidade/estrutura/4 estados e não reprova por estética; sugestões visuais não contam no `qa-retry` e vão para polish. Em `design:polish`, o QA valida fidelidade visual/tokens e regressão. O polish não bloqueia o merge da fatia funcional, mas é exigido para o MVP concluído.
- **Branch `dev`:** deve ser criada a partir de `main` (o bootstrap faz isso). Nunca use “Initialize branch” no GitHub UI para criar `dev`, pois gera histórico desconectado.
- **PRs vão para `dev`:** o `project-sync.yml` processa apenas PRs com base em `dev`. PRs de release `dev → main` são ignorados pelo sync. Como o GitHub só fecha issues automaticamente em merges para a branch padrão, o workflow fecha as issues vinculadas via `Closes #N` quando o PR é mergeado em `dev`.
- **Merge final é seu:** nenhum agente faz merge. O Tech Lead aprova o Code Review e move para `status:awaiting-merge`.
- **Modelo gratuito:** se qualquer agente cair no fallback `opencode/deepseek-v4.1-flash-free`, ele deve parar e avisar, sem editar código, Penpot ou Issues.

## Troubleshooting — históricos desconectados entre `main` e `dev`

Sintoma: `git merge`/PR acusa *unrelated histories* ou `gh api repos/<owner>/<repo>/compare/main...dev` retorna “No common ancestor”.

1. Confira se as árvores são idênticas:
   ```bash
   git fetch origin
   git diff --stat origin/main origin/dev
   ```
2. Se o diff estiver vazio (nenhum conteúdo exclusivo em `dev`), aponte `dev` para `main`:
   ```bash
   git push --force-with-lease origin main:dev
   git fetch origin
   git branch -f dev origin/dev 2>/dev/null || git branch dev --track origin/dev
   ```
3. Se `dev` tiver commits exclusivos, faça merge manual preservando o histórico:
   ```bash
   git checkout dev
   git merge main --allow-unrelated-histories
   git push origin dev
   ```
   (ou cherry-pick dos commits necessários para uma branch criada a partir de `main`).
