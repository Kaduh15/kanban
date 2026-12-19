# 02 — Fluxos de UI, Spec v0 (`design:skeleton`) e Polish (`design:polish`)

> Preenchido pelo **Designer** (`role:designer`) e validado pelo **PO** com o usuário. Documento vivo, escopado à **fatia atual**; o Design System e os Tokens evoluem sob demanda nas etapas de polish.

- **Issue Pai:** #1
- **Fatia atual:** Fatia 0 — Walking skeleton
- **Modo de design da fatia:** `design:skeleton`
- **Arquivo no Penpot:** [kanban](https://penpot-penpot-ea77c5-132-226-157-144.sslip.io/#/workspace?team-id=849747d9-4a1d-80ab-8009-1718ef472f56&project-id=849747d9-4a1d-80ab-8009-1f141014f70f&file-id=849747d9-4a1d-80ab-8009-1f14228ad1cf&page-id=849747d9-4a1d-80ab-8009-1f14228ad1d0) (página **Telas e Fluxos**)
- **Página de Design System (v0 mínimo):** [Design System](https://penpot-penpot-ea77c5-132-226-157-144.sslip.io/#/workspace?team-id=849747d9-4a1d-80ab-8009-1718ef472f56&project-id=849747d9-4a1d-80ab-8009-1f141014f70f&file-id=849747d9-4a1d-80ab-8009-1f14228ad1cf&page-id=9c0e7806-de38-8013-8009-1f1605d954ef)
- **Status do Spec v0:** aguardando validação do PO com o usuário.
- **Data:** 2026-12-19

---

## Parte 1 — Spec v0 (`design:skeleton`) da Fatia Atual

> Gate rápido para destravar o Tech Lead e os Devs. **Sem** paleta final, tokens completos, sombras, animações ou Design System completo. Esta fatia é o **walking skeleton** do produto.

### 1. Escopo travado na fatia

- **Telas/fluxos incluídos:**
  - **Quadro único (`/` ou tela inicial)** — abre direto no navegador, sem login, com as 4 colunas fixas: `Backlog`, `Hoje`, `Em andamento` e `Concluído`.
  - **Criação rápida de tarefa** — campo `Título da tarefa` (obrigatório) + botão `Criar tarefa`; a tarefa entra em `Backlog`.
  - **Movimentação de tarefa** — arrastar e soltar pelo marcador do card e/ou ação `Mover para` no próprio card, escolhendo a coluna de destino.
  - **Persistência local automática** — tudo salvo no navegador; ao recarregar, as tarefas permanecem nas mesmas colunas.
  - **Os 4 estados da interface** — `loading`, `empty`, `error` e `success`.
- **Fora do escopo (não desenhar nesta fatia):**
  - Limite de 3 tarefas em `Hoje` e contador `0/3` (Fatia 1).
  - Descrição curta, prioridade, etiqueta, editar/excluir, busca e filtros (Fatia 2).
  - Timer Pomodoro 25/5 min, alerta e contador de ciclos (Fatia 3).
  - Design System completo, tokens finais, temas claro/escuro finais, responsividade fina e skill `impeccable` (`design:polish`).

### 2. Wireframe estrutural em blocos

**Wireframes no Penpot (página Telas e Fluxos):**

| Prancha | O que mostra | PNG exportado (em `exports/` do projeto compartilhado) |
| :--- | :--- | :--- |
| `00 - Mapa de fluxo e escopo (Fatia 0)` | Fluxo principal em 9 passos, desvios de erro, dentro/fora da fatia | `00-wireframe-mapa-fluxo.png` (1280×800) |
| `01 - Quadro vazio (Desktop 1280)` | Tela inicial sem tarefas salvas; orientação amigável e colunas vazias | `01-wireframe-quadro-vazio.png` (1280×860) |
| `02 - Quadro com tarefas e mover card (Desktop 1280)` | Tarefas nas 4 colunas, ação `Mover para` aberta e marcador de arraste | `02-wireframe-quadro-tarefas-mover.png` (1280×900) |
| `03 - Estados loading empty error success (Desktop 1280)` | Os 4 estados obrigatórios em painéis comparáveis | `03-wireframe-estados.png` (1280×1030) |
| `DS v0 - Primitivas do wireframe (design:skeleton)` (página Design System) | Cores/tokens v0, tipografia, espaçamento, raios, componentes e estados | `ds-v0-primitivas-wireframe.png` (1280×840) |

**Tela principal (`/`):**

- `[Cabeçalho]` — marca `K` + título `Kanban Foco Diário`, subtítulo `Salvo automaticamente neste navegador · sem login` e selo `Dados locais · sem conta`. Sem menu, sem avatar, sem botão de tema nesta fatia.
- `[Criação de tarefa]` — rótulo `Título da tarefa`, campo de texto com placeholder `Ex.: Revisar orçamento mensal`, botão primário `Criar tarefa` e linha de ajuda `O título é obrigatório. A nova tarefa entra em Backlog e você pode movê-la depois.`.
- `[Orientação de quadro vazio]` — faixa única acima das colunas: `Seu quadro está vazio. Escreva o título de uma tarefa acima e clique em Criar tarefa para começar.`. Some quando existe pelo menos uma tarefa.
- `[Quadro]` — 4 colunas fixas com cabeçalho e divisória:
  - `Backlog` · `Hoje` · `Em andamento` · `Concluído`.
  - Coluna sem tarefas mostra o recado dentro do próprio espaço: `Nenhuma tarefa em Backlog`, `Nenhuma tarefa em Hoje`, `Nenhuma tarefa em andamento` ou `Nenhuma tarefa concluída`.
- `[Card de tarefa]` — marcador de arraste (6 pontos) à esquerda, `Título da tarefa` em uma linha com quebra, divisória e ação `Mover para` no rodapé do card. A versão com menu aberto destaca a coluna de origem e lista as outras 3 colunas como destinos (ex.: card em `Em andamento` lista `Backlog`, `Hoje`, `Concluído`). A coluna atual não aparece como destino.
- `[Rodapé do quadro]` — linha de ajuda: `Arraste um card pelo marcador à esquerda ou use Mover para. Cada criação e mudança é salva automaticamente neste navegador.`.

**Fluxo principal:**

1. Abrir o app (sem login nem cadastro).
2. `loading`: ler as tarefas salvas localmente.
3. Sem tarefas → `empty` com orientação acima das 4 colunas. Com tarefas → quadro preenchido.
4. Preencher `Título da tarefa` e acionar `Criar tarefa`.
5. `success`: card aparece em `Backlog` e é salvo automaticamente.
6. Mover o card arrastando pelo marcador ou escolhendo um destino em `Mover para`.
7. `success`: card sai da origem, aparece na coluna de destino e é salvo.
8. Recarregar a página → o app repete o `loading` e mantém tudo como estava.

**Desvios de erro:**

- **Título vazio:** o card não é criado, aparece a mensagem inline `Informe um título para criar a tarefa.` abaixo do campo e o foco volta ao campo.
- **Falha ao ler ou gravar no navegador:** aviso claro dentro do quadro com ação `Tentar novamente`, sem derrubar a navegação nem apagar da tela o que já está visível.

**Primitivas v0 (não são tokens finais):** o arquivo tem a página exclusiva **Design System** com o quadro `DS v0 - Primitivas do wireframe` e o conjunto de tokens `kanban-wireframe-v0` (9 cores: `cor.fundo`, `cor.superficie`, `cor.coluna`, `cor.texto`, `cor.textoSecundario`, `cor.linha`, `cor.acao`, `cor.sucesso`, `cor.erro`). Tipografia de wireframe: `Inter` (títulos, corpo e ações) e `Azeret Mono` (rótulos técnicos). A evolução para tokens finais, temas claro/escuro e DS completo fica em `design:polish`.

### 3. Campos e ações explícitos (contrato de dados)

| Elemento | Tipo | Obrigatório | Ação / Comportamento |
| :--- | :--- | :--- | :--- |
| `Título da tarefa` (campo de criação) | `string` (texto) | `sim` | Aceita texto não vazio; espaços em branco isolados contam como vazio. Ao enviar, cria a tarefa em `Backlog`. Limpar o campo após sucesso. |
| `Criar tarefa` | `button` (ação primária) | `sim` | Envia o título. Se vazio: estado `error` inline, nada é criado. Se válido: estado `success`, card aparece em `Backlog` e é gravado no navegador. |
| `Tarefa` (card) | item do quadro | `não` (derivado) | Tem um título obrigatório e pertence a exatamente uma das 4 colunas: `Backlog`, `Hoje`, `Em andamento` ou `Concluído`. |
| Marcador de arraste do card | alça de arrastar e soltar | `não` | Inicia o arraste do card. Soltar sobre outra coluna move a tarefa para ela; soltar na mesma coluna não altera nada. |
| `Mover para` (ação no card) | `button` + menu de destinos | `não` | Abre a lista das outras 3 colunas; escolher um destino move o card, fecha o menu e confirma em `success`. Fecha ao escolher, clicar fora ou pressionar `Esc`. |
| Destino do menu `Mover para` | opção de coluna | `sim` quando o menu está aberto | Move o card para a coluna escolhida; a coluna de origem não aparece na lista. |
| `Tentar novamente` | `button` (recuperação) | `não` | Aparece apenas no estado `error` de leitura/gravação; repete a operação local e devolve o quadro ao estado normal. |
| Coluna `Backlog` / `Hoje` / `Em andamento` / `Concluído` | container fixo | — | As 4 colunas existem sempre, mesmo vazias. Nesta fatia não há limite de quantidade em nenhuma coluna. |
| Persistência local | automática | — | Toda criação ou movimentação é gravada no navegador do usuário imediatamente após a ação. Sem cadastro, login, nuvem ou sincronização. |

### 4. Os 4 estados essenciais

| Estado | Onde aparece | O que o usuário vê | Ação / saída |
| :--- | :--- | :--- | :--- |
| `loading` | Leitura inicial dos dados locais ao abrir/recarregar | Indicação simples enquanto os dados são lidos: 4 colunas em esqueleto (barras cinzas), texto `Ao abrir o app, os dados locais são lidos antes de mostrar o quadro.` | Duração curta; o quadro assume `empty` ou o conteúdo salvo assim que a leitura termina. Nenhuma ação é perdida. |
| `empty` | Quadro sem tarefas salvas e colunas sem cards | Faixa `Seu quadro está vazio. Escreva o título de uma tarefa acima e clique em Criar tarefa para começar.` + recado dentro de cada coluna vazia (`Nenhuma tarefa em ...`). | Digitar um título e criar a primeira tarefa; a orientação principal some. |
| `error` | (A) Envio com título vazio; (B) Falha ao ler/gravar no navegador | (A) Campo com borda vermelha + `Informe um título para criar a tarefa.` abaixo dele; card não é criado e o foco volta ao campo. (B) Alerta `Não foi possível salvar as alterações neste navegador. As tarefas continuam nesta tela, mas podem não permanecer ao recarregar.` + botão `Tentar novamente`. | (A) Informar um título válido e enviar de novo. (B) Tentar novamente; a navegação e o restante da tela seguem utilizáveis. |
| `success` | Após criar ou mover uma tarefa | O card aparece imediatamente na coluna de destino; confirmação curta: `Tarefa criada em Backlog e salva neste navegador.` ou `Tarefa movida para Hoje e salva neste navegador.`. | Continuar criando ou movendo tarefas; recarregar mantém tudo como estava. |

### 5. Navegação e pontos de saída

- **Entrada (de onde vem):** abrir a página do app diretamente no navegador; não há login, cadastro ou rota de onboarding.
- **Saída principal:** nenhuma rota de saída nesta fatia; criar ou mover atualiza o quadro no lugar (in-place) e salva automaticamente.
- **Saída secundária / cancelar:** no menu `Mover para`, escolher `Esc` ou clicar fora fecha o menu sem mover o card. Fechar ou recarregar a página mantém as tarefas salvas no mesmo navegador.
- **Sem navegação para:** busca, filtros, configurações, timer Pomodoro, edição/exclusão de tarefas, temas ou outras telas (fora da Fatia 0).

### Notas de comportamento para implementação (skeleton)

- **Sem login e 100% local:** não há chamadas de rede, contas, sincronização ou múltiplos usuários. Os dados vivem somente no navegador usado.
- **Título é o único dado obrigatório da tarefa:** nesta fatia não há descrição, prioridade, etiqueta ou outros campos.
- **Movimentação:** tanto o arrastar e soltar quanto o menu `Mover para` produzem o mesmo resultado e a mesma persistência; o menu garante uso por toque e teclado no esqueleto.
- **Feedback e recuperação:** todo erro tem mensagem clara e uma saída; nenhum estado deixa a tela em branco ou presa.
- **Acessibilidade mínima do skeleton:** labels explícitos no campo e nos botões, foco visível, mensagens de erro textuais (não dependem só de cor), botões com área de toque confortável e navegação por teclado no campo, botão e menu `Mover para`.
- **Layout:** wireframes desenhados em 1280px; layout compacto/responsividade fina e temas claro/escuro finais ficam para `design:polish`.

### Checklist de saída do skeleton (DoR do Designer)

- [x] Os 5 blocos acima preenchidos (escopo, wireframe, campos/ações, 4 estados, navegação).
- [x] Nenhuma tela/fluxo fora da fatia atual.
- [x] Nenhum requisito de estética fina/tokens finais bloqueando o skeleton.
- [x] Link do Spec v0/Penpot e PNGs enviados ao PO para validação com o usuário.

---

## Parte 2 — Polish Incremental (`design:polish`)

> **Pendente.** Preenchido em uma Issue Pai própria ou fatia de polish, depois que a fatia funcional está aprovada/mergeada. Não bloqueia o merge da funcionalidade; é exigido para o MVP concluído. A skill `impeccable` e o Design System completo/tokens finais serão aplicados nesta etapa.

### Design System e Tokens

- **Status:** não iniciado (a página **Design System** atual contém apenas as primitivas v0 do wireframe e o conjunto provisório `kanban-wireframe-v0`).
- **Escopo previsto:** tokens finais (cores, tipografia, espaçamento, raios, sombras), temas claro e escuro, componentes completos e estados visuais finais.

### Responsividade e Dispositivos (visual final)

- **Status:** pendente para `design:polish`.

### Acessibilidade (visual final)

- **Status:** pendente para `design:polish` (o skeleton já cobre o mínimo descrito na Parte 1).

## Aprovação Visual

| Rodada | Data | Modo (`skeleton`/`polish`) | O que mudou | OK do usuário (via PO) |
| :--- | :--- | :--- | :--- | :--- |
| 1 | 2026-12-19 | `design:skeleton` | Spec v0 da Fatia 0 (quadro vazio, quadro com tarefas/mover, 4 estados, mapa de fluxo e primitivas v0 no Penpot) | [ ] Pendente |
| 2 | — | `design:polish` | — | [ ] Pendente |

## Itens de Polish Sugeridos pelo QA (não bloqueantes)

| Data | Tela/Fluxo | Sugestão | Vai para o roadmap? |
| :--- | :--- | :--- | :--- |
| — | — | — | — |
