# Checklist de Kick-off Incremental (por fatia)

> Aplicado a **uma fatia vertical por vez** (WIP = 1). Não existe “kick-off único” que exija o produto inteiro pronto antes de codar. A Fatia 0 deve ser um **walking skeleton**: repositório rodando + CI/lint/testes + 1 fluxo real ponta a ponta.

## A. Mínimo obrigatório de cada fatia (antes de criar as Sub-issues)

### 1. Escopo e fatia (PO)

- [ ] Visão do produto e fatias futuras registradas em `docs/01-mvp-scope.md` (uma linha cada, sem detalhamento).
- [ ] Fatia atual recortada como fluxo vertical pequeno (referência: 1 fluxo, ~1–3 telas).
- [ ] Problema, público-alvo e fronteira da fatia (o que entra e o que fica fora) explícitos.
- [ ] Critérios de aceite objetivos (`Given/When/Then`) **somente da fatia atual**.
- [ ] Estados esperados (`loading`, `empty`, `error`, `success`) e regras críticas da fatia mapeados.
- [ ] Fatia ambígua ou grande demais? PO pergunta ao usuário (`ask_user`, uma por vez) e refatia antes de avançar.

### 2. Spec v0 — `design:skeleton` (Designer)

- [ ] Spec v0 em `docs/02-ui-flows.md` com os 5 blocos: escopo travado, wireframe em blocos, campos/ações, 4 estados e navegação/saídas.
- [ ] Wireframe/estrutura anexado na Issue Pai (quando houver UI); sem Design System completo, tokens finais ou microinterações.
- [ ] Nenhuma tela, campo ou fluxo fora da fatia atual.
- [ ] Fatia sem interface: dispensa registrada em `docs/02-ui-flows.md`.
- [ ] Check de tamanho: mais de ~3 telas/fluxos independentes → devolver ao PO para fatiar melhor.
- [ ] Escopo e Spec v0 validados com o usuário pelo PO (OK explícito).

### 3. Decisões técnicas, ADR e contratos (Tech Lead)

- [ ] Decisões já confirmadas em ADR/documentação herdadas sem nova pergunta.
- [ ] Decisões estruturais em aberto perguntadas ao usuário (`ask_user`, uma por vez), com opções/trade-offs e recomendação quando aplicável.
- [ ] Em projeto greenfield: preferências/restrições do usuário coletadas (hospedagem, custo, integrações, familiaridade); stack inicial confirmada explicitamente.
- [ ] Decisões estruturais registradas em `docs/adr/` (ADR inicial de stack/restrições em greenfield).
- [ ] `docs/03-architecture.md` atualizado **apenas** com o necessário à fatia: stack/versões, estilo arquitetural, pastas, dados da fatia, contratos de API e auth quando aplicável, padrão único de erro.
- [ ] `Perguntas Abertas` vazio e nenhuma decisão assumida/“chutada”.
- [ ] Sub-issues criadas somente da fatia atual, vinculadas à Issue Pai, com modo de design (`design:skeleton` / `design:polish` / `não se aplica`).
- [ ] Fatia 0 inclui Sub-issue(s) de fundação: estrutura do repo, CI, lint, testes e execução local.

### 4. DoR de saída para os Devs

- [ ] Contrato de entrada/saída, erros, arquivos/módulos alvo e DoD objetivos na Sub-issue.
- [ ] Sub-issue em `status:ready` + `role:backend` ou `role:frontend`.
- [ ] Issue Pai em `status:in-progress` (sem `role:*`) e com `design:skeleton`.

## B. Evoluções acumuladas ao longo das fatias

> Não bloqueiam a Fatia 0 além do mínimo necessário; entram conforme a fatia ou o polish exigir.

- [ ] Estrutura modular por feature/domínio crescendo conforme as fatias.
- [ ] Branches `main` e `dev` configuradas e protegidas.
- [ ] `project-sync.yml` ativo e Project v2 sincronizando labels/colunas.
- [ ] Conventional Commits com título + corpo descritivo e templates de PR/issue acordados.
- [ ] Lint, formatador, typecheck, testes e CI evoluindo com o código.
- [ ] `.env.example`, setup local (docker-compose ou equivalente) e seed/fixtures do que já existe.
- [ ] Ambientes local/staging/produção conforme necessidade do roadmap.
- [ ] Design System e Tokens completos no Penpot + fidelidade visual fina: via fatias/itens `design:polish`.
- [ ] Observabilidade, métricas e autenticação completa conforme cada fatia exigir.
- [ ] Definition of Done por modo (`design:skeleton` vs `design:polish`) acordada e visível.

## C. Saída obrigatória da Fatia 0 (Sinal Verde para a primeira entrega)

- [ ] Repositório roda localmente (setup documentado) e CI mínima passa (lint/testes/build).
- [ ] Um fluxo real do usuário funciona ponta a ponta, com contrato/estado documentados.
- [ ] Decisões estruturais confirmadas em ADR; nenhuma decisão aberta.
- [ ] PR da fatia revisada pelo QA e pelo Tech Lead e liberada para merge do usuário.

## D. O que NÃO exigir antes de rodar a primeira fatia

- Design System completo ou tokens finais (fica para `design:polish`).
- Todas as telas/estados do produto (só as da fatia atual).
- Schema/contratos/arquitetura de fatias futuras.
- Autenticação, integrações e observabilidade completas se não forem necessárias ao fluxo da fatia.

## E. MVP concluído

- [ ] Todas as fatias funcionais do roadmap aprovadas e mergeadas.
- [ ] Todos os itens/fatias de `design:polish` obrigatórios aprovados e mergeados.
- [ ] Validação ponta a ponta pelo QA/Tech Lead contra os critérios da Issue Pai de cada fatia.
