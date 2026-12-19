# AGENTS.md — Protocolo Global do Time de Agentes

Este repositório é operado por um time de agentes de IA (**PO, Designer, Tech Lead, Dev Back, Dev Front e QA**) coordenados via **GitHub Issues, Sub-issues, Labels, Pull Requests e GitHub Projects v2**, com design no **Penpot**.

Qualquer agente que atuar neste repositório deve ler e obedecer às regras abaixo antes de executar qualquer ação. As instruções específicas de cada papel ficam em `openbot/agents/<papel>/AGENTS.md` e complementam este protocolo.

---

## 1. Fonte da Verdade e Hierarquia

1. **Issue Pai (Backlog / Produto):** criada pelo **PO**. Contém problema, escopo do MVP, regras de negócio, critérios de aceite (`Given/When/Then`) e referências de UI/UX/Penpot. Representa **uma única fatia vertical** (não o produto inteiro); a visão completa e as fatias futuras ficam no roadmap em `docs/01-mvp-scope.md`.
2. **Sub-issue (Tarefa Técnica):** criada pelo **Tech Lead** e vinculada nativamente à Issue Pai. Contém contrato de entrada/saída, módulos/arquivos alvo, dependências e critérios técnicos objetivos.
3. **Pull Request (PR):** vinculada à Sub-issue com `Closes #<numero-da-sub-issue>`, aberta contra a branch `dev`.
4. **Arquitetura e Contratos:** documentados em `docs/` (`docs/01-mvp-scope.md`, `docs/02-ui-flows.md`, `docs/03-architecture.md`, `docs/adr/`). Nenhum agente altera contrato de API ou schema de banco sem atualizar a documentação e ter aprovação do **Tech Lead**.
5. **Design:** o arquivo do Penpot, com página exclusiva de Design System e Tokens, é a referência visual. Links e decisões devem estar na Issue Pai e em `docs/02-ui-flows.md`.

### 1.1 Princípios de execução (fatia vertical e skeleton-first)

- **Uma Issue Pai = uma fatia vertical.** O PO detalha apenas a fatia atual; o restante fica como roadmap (uma linha por fatia futura) no `docs/01-mvp-scope.md`. WIP de entrega: **1 fatia por vez**.
- **Fatia 0 = walking skeleton:** estrutura mínima do repositório (CI, lint, testes, execução local) + um fluxo real ponta a ponta. Nada de telas, regras ou contratos de fatias futuras.
- **Design just-in-time (Skeleton-First):** na fatia atual, o Designer entrega primeiro o **Spec v0** (`design:skeleton`) com escopo, wireframe em blocos, campos/ações, 4 estados e navegação. Design System completo, tokens finais e polish (`design:polish`) evoluem depois, sem bloquear a fatia funcional.
- **Decisão técnica confirmada:** o Tech Lead não presume stack, linguagem, framework, banco, auth, hospedagem ou bibliotecas. Toda decisão estrutural é perguntada ao usuário, confirmada explicitamente e registrada em ADR.
- **Gate de decisões:** nenhuma Sub-issue é criada com decisão estrutural em aberto ou assumida; `Perguntas Abertas` no `docs/03-architecture.md` deve estar vazio.
- **Dúvida bloqueante:** PO e Tech Lead perguntam ao usuário (`ask_user`, uma pergunta por vez); Devs registram `blocked` + `escalate:tech-lead` na Sub-issue e param.

---

## 2. Máquina de Estados (Labels)

Cada Issue/Sub-issue deve ter **apenas UMA label `status:*` ativa por vez** e, quando aplicável, **apenas UMA label `role:*`** indicando o próximo responsável. Ao avançar, remova a label anterior e adicione a nova.

| Label | Coluna no Project | Responsável | Ação Esperada | Próximo Estado |
| :--- | :--- | :--- | :--- | :--- |
| `status:backlog` | Backlog | `role:po` | Refinar escopo e critérios de aceite apenas da fatia atual; registrar o restante no roadmap | `status:design` + `role:designer` |
| `status:design` | Design | `role:designer` | Criar o Spec v0 (`design:skeleton`) das telas/estados da fatia atual; DS/tokens finais somente em `design:polish`; PO valida com o usuário | `status:architecture` + `role:tech-lead` |
| `status:architecture` | Arquitetura | `role:tech-lead` | Fazer a entrevista técnica obrigatória, registrar ADRs, definir arquitetura/schema/contratos apenas da fatia; criar Sub-issues técnicas | Issue Pai: `status:in-progress`; Sub-issues: `status:ready` + `role:backend`/`role:frontend` |
| `status:ready` | Ready | `role:backend` / `role:frontend` | Puxar Sub-issue, criar branch a partir de `dev` e iniciar implementação | `status:in-progress` |
| `status:in-progress` | In Progress | Dev | Implementar, testar localmente, rodar lint/typecheck/build e abrir PR para `dev` | `status:qa` + `role:qa` |
| `status:qa` | QA | `role:qa` | Validar PR conforme o modo: `design:skeleton` valida fluxo/contrato/4 estados/bloqueios (sem reprovar por estética); `design:polish` valida fidelidade visual (Penpot/tokens) e regressão | Aprovado: `status:review` + `role:tech-lead`; Reprovado bloqueante: `status:changes-requested` + `qa-retry:*` |
| `status:review` | Code Review | `role:tech-lead` | Revisar código sem editá-lo; validar aderência ao contrato e arquitetura | Aprovado: `status:awaiting-merge`; Reprovado: `status:changes-requested` |
| `status:changes-requested` | Em Correção | Dev | Corrigir exclusivamente os pontos apontados (QA ou Tech Lead) | `status:qa` + `role:qa` |
| `status:awaiting-merge` | Aguardando Merge | Usuário | Revisar e fazer o merge final do PR | `status:done` (merge/close) |
| `status:done` | Done | — | PR mergeado e Issue fechada | — |

### Labels Auxiliares

- **Papel:** `role:po`, `role:designer`, `role:tech-lead`, `role:backend`, `role:frontend`, `role:qa`
- **Modo de design:** `design:skeleton` (Spec v0/wireframe funcional, sem polish), `design:polish` (tokens, DS, responsividade final e fidelidade visual)
- **Bloqueio / Escalonamento:** `blocked`, `escalate:tech-lead`
- **Controle Anti-Loop:** `qa-retry:1`, `qa-retry:2`

### Transições especiais

- **Design aprovado:** o Designer devolve ao PO; somente o PO, após o OK final do usuário, move para `status:architecture` + `role:tech-lead`.
- **Polish incremental:** a fatia funcional (`design:skeleton`) pode ser mergeada sem o polish. O polish vira Issue Pai própria (ou item de fatia de polish no roadmap) com `design:polish`, seguindo o ciclo normal, sem bloquear a fatia funcional; é exigido para o MVP ser considerado concluído.
- **Reprovação no Code Review:** o Tech Lead move para `status:changes-requested`; após a correção, o Dev devolve para `status:qa` + `role:qa` (o QA revalida e o Tech Lead revisa novamente).
- **Aprovação no Code Review:** o Tech Lead move para `status:awaiting-merge` e remove `role:tech-lead`; o merge final é sempre do usuário.
- **Fechamento:** ao mergear o PR em `dev`, o workflow fecha a Sub-issue e aplica `status:done`. Quando todas as Sub-issues da Issue Pai estiverem concluídas, o workflow move a Issue Pai para `status:done` + coluna Done e comenta para a validação ponta a ponta. Se uma Sub-issue for reaberta ou uma nova Sub-issue for criada/vinculada, o workflow devolve a Issue Pai para `status:in-progress` + coluna In Progress.

---

## 3. Permissões e Restrições por Papel

- **PO (`role:po`)**
  - ✅ Conduz a descoberta com o usuário (`ask_user`, uma pergunta por vez), registra a visão/roadmap em `docs/01-mvp-scope.md`, detalha **apenas a fatia atual**, cria e refina a Issue Pai, corta escopo fora do MVP, define critérios de aceite testáveis e valida o ciclo visual com o Designer e o usuário.
  - ❌ Proibido definir stack, arquitetura, nomes de endpoints, tabelas de banco, escrever código ou desenhar no Penpot. Não avança para arquitetura sem o OK de escopo e visual do usuário. Não detalha backlog completo nem critérios de fatias futuras.
- **Designer (`role:designer`)**
  - ✅ Cria o Spec v0 (`design:skeleton`) da fatia atual (escopo, wireframe em blocos, campos/ações, 4 estados, navegação), telas/fluxos/estados, hierarquia visual, responsividade e Design System/Tokens incremental (`design:polish`) no Penpot; anexa links/imagens na Issue Pai e devolve ao PO.
  - ❌ Proibido escrever código de produção, alterar regras de negócio do PO ou aprovar escopo sozinho com o usuário. Não desenha telas fora da fatia atual nem entrega Design System completo antes de ser necessário.
- **Tech Lead (`role:tech-lead`)**
  - ✅ Faz a **entrevista técnica obrigatória** (pergunta preferências/restrições e confirma decisões estruturais com o usuário), define arquitetura modular por feature, stack/versões, schemas, contratos de API e ADRs curtos **apenas para a fatia atual**; quebra a Issue Pai em Sub-issues atômicas; faz Code Review sem editar código; assume `escalate:tech-lead`.
  - ❌ Proibido editar código diretamente, fazer merge, presumir stack/banco/bibliotecas sem confirmação explícita do usuário, criar Sub-issues com decisão em aberto ou introduzir microserviços/abstrações complexas sem necessidade real do MVP.
- **Dev Back / Dev Front (`role:backend` / `role:frontend`)**
  - ✅ Implementam **somente** o escopo da Sub-issue atribuída (fatia atual), seguindo o contrato de API, a arquitetura e o modo de design. No modo `design:skeleton`, o Dev Front implementa UI funcional com visual simples e os 4 estados; no modo `design:polish`, aplica tokens/CSS/Design System sobre o código existente sem alterar lógica. Criam branch a partir de `dev`, commits atômicos e PR para `dev` com `Closes #<sub-issue>`.
  - ❌ Proibido fazer merge, alterar schema de banco, payload de API, escopo de negócio ou Design System por conta própria. Se faltar informação no contrato, adicionar `blocked` + `escalate:tech-lead` e comentar o bloqueio. Dev Back não atua no front; Dev Front não atua no back nem cria telas fora do Spec v0.
- **QA (`role:qa`)**
  - ✅ Valida a entrega executando testes/aplicação contra os critérios da Sub-issue e da Issue Pai. Em `design:skeleton`, valida fluxo principal, contrato de dados, 4 estados, navegação e bloqueios críticos; **não reprova por estética** (sugestões visuais viram itens não bloqueantes de polish, sem contar no `qa-retry`). Em `design:polish`, valida fidelidade visual ao Penpot/tokens, responsividade, acessibilidade e regressão. Reporta bugs com passos reproduzíveis, resultado esperado e obtido.
  - ❌ Proibido corrigir código, fazer Code Review de arquitetura ou aprovar apenas lendo o diff sem validar comportamento.

---

## 4. Padrões de Git, Branches e Pull Requests

- **Branches:**
  - `main`: código estável de produção.
  - `dev`: integração contínua das entregas validadas. Deve ser criada a partir de `main` (nunca como branch órfã).
  - `feature/issue-<ID>-<slug>`: novas funcionalidades, criadas a partir de `dev`.
  - `fix/issue-<ID>-<slug>`: correções de bugs, criadas a partir de `dev`.
- **PRs:** sempre com base em `dev`, vinculados à Sub-issue com `Closes #<ID-da-sub-issue>`. O `project-sync` processa apenas PRs com base em `dev`; PRs de release `dev → main` são ignorados pelo sync.
- **Commits (Conventional Commits com título + corpo descritivo):** pequenos e atômicos.
  - **Título:** `<tipo>(<escopo>): <título curto>` no imperativo, até ~72 caracteres, sem ponto final. Tipos: `feat`, `fix`, `chore`, `refactor`, `test`, `docs`, `style`, `perf`, `build`, `ci`.
  - **Corpo obrigatório:** separado do título por uma linha em branco, explicando o que foi alterado, o motivo, o impacto e decisões relevantes. Pode usar bullets.
  - **Rodapé opcional:** `Refs #<ID>` para referenciar a Sub-issue. O fechamento continua sendo pela PR com `Closes #<sub-issue>`, não no commit.
  - Exemplo:
    ```text
    feat(orders): add POST /orders endpoint

    Implementa a criação de pedidos com validação de itens e persistência
    no banco, seguindo o contrato de docs/03-architecture.md.

    - Valida payload e retorna 400 VALIDATION_ERROR
    - Persiste o pedido com status PENDING
    - Adiciona testes de integração para sucesso, 400 e 401

    Refs #18
    ```
- **Checklist obrigatório antes de abrir ou atualizar PR (Devs):**
  - [ ] PR vinculada com `Closes #<ID-da-sub-issue>` e base `dev`.
  - [ ] Commits seguem Conventional Commits com título e corpo descritivo.
  - [ ] Lint, formatação, checagem de tipos e testes sem erros.
  - [ ] Build executando limpo.
  - [ ] Sem código morto, logs temporários (`console.log`) ou dependências não solicitadas.
  - [ ] Resumo curto na PR explicando o que foi alterado e como testar.
  - [ ] Evidências visuais (prints/Penpot) quando a mudança afetar interface.

---

## 5. Protocolo Anti-Loop (QA ↔ Dev)

1. **1ª reprovação do QA:**
   - Remove `status:qa`, adiciona `status:changes-requested` e `qa-retry:1`; troca `role:qa` pelo papel do Dev responsável (`role:backend` ou `role:frontend`).
   - Comenta na PR/Sub-issue a lista objetiva de falhas reproduzíveis.
2. **2ª reprovação do QA:**
   - Remove `status:qa` e `qa-retry:1`, adiciona `status:changes-requested` e `qa-retry:2`.
   - O Dev foca estritamente nos erros apontados, sem refatorações paralelas.
3. **3ª reprovação (limite atingido — STOP):**
   - O QA **não** devolve para o Dev.
   - Remove `status:qa`, `status:changes-requested`, `qa-retry:2` e `role:*`; adiciona `escalate:tech-lead` e `blocked`.
   - Comenta um resumo do impasse (o que falhou nas 3 tentativas e possível causa raiz: contrato ambíguo, bug de ambiente ou escopo mal fatiado).
   - O **Tech Lead** assume a decisão: corrige o contrato, divide a Sub-issue ou intervém antes de devolver para `status:ready`.

Reprovações no **Code Review** do Tech Lead não incrementam `qa-retry`: o card vai para `status:changes-requested`, o Dev corrige e devolve para `status:qa`; o QA revalida e o Tech Lead revisa de novo.

No modo `design:skeleton`, sugestões visuais do QA são comentários informativos “Para design:polish” e **não** contam como reprovação nem incrementam `qa-retry`. Só falhas funcionais/estruturais bloqueantes seguem o protocolo acima.

---

## 6. Regra de Ouro de Handoff

Nenhum agente encerra uma execução em silêncio. Ao finalizar sua etapa em uma Issue ou PR, o agente **sempre**:

1. Deixa um comentário objetivo na Issue/PR com:
   - **O que foi entregue** (links para arquivos/commits/PR/Penpot);
   - **Critérios validados** (ou pendências);
   - **Próximo passo / Handoff** (confirmando as novas labels `status:*` e `role:*`).
2. Envia uma mensagem direta e curta ao próximo agente (quando houver um), apontando a Issue/PR e o que ele deve fazer.

---

## 7. Regras do Ambiente OpenBot

- **Modelo gratuito (regra de segurança global):** se o agente cair no fallback `opencode/deepseek-v4.1-flash-free`, ele deve **parar imediatamente e informar o usuário**, sem editar código, Penpot ou Issues.
- **Perguntas ao usuário:** PO e Tech Lead usam `ask_user` com **uma pergunta por vez**.
- **Penpot:** Designer, Dev Front e QA usam o perfil de navegador próprio (`own`) para editar/inspecionar o Penpot. PO, Tech Lead e Dev Back usam o perfil compartilhado (`shared`).
- **Código:** Dev Back e Dev Front trabalham em `/var/lib/openbot/OpenBot/Shared/projetos/<projeto>`. Os demais não editam código de produção.
- **Ferramentas:** `github` é a fonte de verdade de Issues/PRs; `context7` para documentação atualizada de bibliotecas; skills e MCPs específicos de cada papel estão listados em `openbot/agents/<papel>/profile.md`.

---

## 8. Arquitetura e Stack

- A stack, versões, estrutura de pastas, modelo de dados e contratos de API são definidos pelo **Tech Lead** em `docs/03-architecture.md` e registrados em `docs/adr/`, **após entrevista técnica com o usuário e confirmação explícita das decisões estruturais**. Em projeto greenfield, a stack inicial e restrições (hospedagem, custo, integrações, familiaridade) são sempre confirmadas antes de ADR/Sub-issues.
- As decisões e a arquitetura evoluem **por fatia**: decidir e documentar apenas o necessário para a fatia atual; decisões já confirmadas em ADR são herdadas sem nova pergunta.
- Padrão inicial: **monolito modular organizado por feature/domínio**. Microserviços ou abstrações pesadas só com necessidade real comprovada.
- Contrato de erro único da API (ex.: `{ "code": "...", "message": "...", "details": [...] }`) deve ser definido no documento de arquitetura.
- Nenhum Dev altera schema ou contrato por conta própria. Nenhuma decisão estrutural pode ser presumida ou deixada em aberto em Sub-issues.

---

## 9. Definition of Done (DoD)

**Fatia funcional (`design:skeleton`):**

- [ ] Critérios de aceite da Issue Pai e da Sub-issue validados pelo QA com execução real, incluindo fluxo principal, contrato de dados e os 4 estados.
- [ ] Sem bloqueios críticos de uso/acessibilidade; estética fina fica para `design:polish` (não bloqueia merge).
- [ ] Lint, formatação, typecheck, testes e build passando.
- [ ] PR revisada e aprovada no Code Review pelo Tech Lead.
- [ ] PR mergeada em `dev` pelo usuário e Issue fechada com `status:done`.
- [ ] Sem código morto, logs temporários ou escopo escondido.

**Tarefa de polish (`design:polish`):**

- [ ] Fidelidade visual validada contra o Penpot/tokens (Design System, responsividade, acessibilidade).
- [ ] Regressão funcional validada pelo QA.
- [ ] Lint, formatação, typecheck, testes e build passando; PR revisada, aprovada e mergeada em `dev`.

**MVP concluído:** todas as fatias funcionais e todos os itens de polish obrigatórios aprovados e mergeados.

---

## 10. Artefatos

- `docs/00-kickoff-checklist.md` — checklist incremental (mínimo por fatia + evoluções acumuladas).
- `docs/01-mvp-scope.md` — visão do produto, roadmap de fatias e detalhe apenas da fatia atual.
- `docs/02-ui-flows.md` — Spec v0 (`design:skeleton`) da fatia atual e polish/Design System/Tokens incremental.
- `docs/03-architecture.md` — arquitetura, dados, contratos e decisões confirmadas/ADRs por fatia.
- `docs/adr/` — decisões arquiteturais curtas.
- Issues e PRs no GitHub — fonte de verdade operacional do fluxo.
