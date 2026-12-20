# 02 — Fluxos de UI, Spec v0 (`design:skeleton`) e Polish (`design:polish`)

> Preenchido pelo **Designer** (`role:designer`) e validado pelo **PO** com o usuário. Documento vivo, escopado à **fatia atual**; o Design System e os Tokens evoluem sob demanda nas etapas de polish.

- **Issue Pai (fatia atual):** #41 — Fatia 4 — Timer Pomodoro no card
- **Fatia atual:** Fatia 4 (última fatia funcional antes do `design:polish`; Fatia 5 pulada)
- **Modo de design da fatia:** `design:skeleton`
- **Arquivo no Penpot:** [kanban](https://penpot-penpot-ea77c5-132-226-157-144.sslip.io/#/workspace?team-id=849747d9-4a1d-80ab-8009-1718ef472f56&project-id=849747d9-4a1d-80ab-8009-1f141014f70f&file-id=849747d9-4a1d-80ab-8009-1f14228ad1cf&page-id=849747d9-4a1d-80ab-8009-1f14228ad1d0) (página **Telas e Fluxos**)
- **Página de Design System (v0 mínimo):** [Design System](https://penpot-penpot-ea77c5-132-226-157-144.sslip.io/#/workspace?team-id=849747d9-4a1d-80ab-8009-1718ef472f56&project-id=849747d9-4a1d-80ab-8009-1f141014f70f&file-id=849747d9-4a1d-80ab-8009-1f14228ad1cf&page-id=9c0e7806-de38-8013-8009-1f1605d954ef)
- **Status do Spec v0:** aguardando validação do PO com o usuário.
- **Data:** 2026-12-20

> **Preservação:** as pranchas `00`–`03` (Fatia 0), `04`–`11` (Fatia 1), `12`–`18` (Fatia 2) e `19`–`25` (Fatia 3) continuam intactas no Penpot, assim como os Specs v0 nos [Apêndice A](#apêndice-a--spec-v0-da-fatia-0-walking-skeleton-preservado), [Apêndice B](#apêndice-b--spec-v0-da-fatia-1-contas-login-e-servidor-preservado), [Apêndice C](#apêndice-c--spec-v0-da-fatia-2-limite-de-foco-em-hoje-preservado) e [Apêndice D](#apêndice-d--spec-v0-da-fatia-3-cards-completos-busca-e-filtros-preservado). As pranchas da Fatia 4 foram adicionadas com nomes próprios (`26`–`31`) e reutilizam apenas os tokens provisórios `kanban-wireframe-v0` / `DS v0 - Primitivas do wireframe`.

---

## Parte 1 — Spec v0 (`design:skeleton`) da Fatia Atual (Fatia 4)

> Gate rápido para destravar o Tech Lead e os Devs. **Sem** referências visuais finais, paleta final, tokens finais, temas claro/escuro finais, layout responsivo fino ou Design System completo. A skill `impeccable` **não** é aplicada nesta etapa.

### 1. Escopo travado na fatia

- **Telas/fluxos incluídos:**
  - **Timer Pomodoro direto no card (retrocompatível com cards antigos com 0 ciclos):** modo **Foco** (`25:00`) e modo **Pausa curta** (`05:00`), controles **Iniciar**, **Pausar**, **Retomar** e **Zerar**, e contador de ciclos de foco concluídos (ex.: `2 ciclos`).
  - **Regra de 1 timer ativo por vez:** ao clicar em **Iniciar** em outro card enquanto há um rodando, o anterior é **pausado** (mantendo o tempo restante) e surge um aviso simples informando qual tarefa foi pausada.
  - **Fim de ciclo:** alerta visual claro na tela/card com botão para iniciar a pausa curta de `05:00` (ou novo foco após a pausa) e controle visível para ligar/silenciar som suave opcional (sem quebrar se o áudio for bloqueado pelo navegador).
  - **Interação com filtros, movimento e exclusão:** indicação discreta no topo/barra quando o card com timer ativo estiver oculto por busca/filtro (com opção de **Pausar** ou **Voltar ao card**); timer e contador acompanham o card ao mover; ao excluir o card com timer ativo (com confirmação), o timer encerra com segurança.
  - **Os 4 estados essenciais:** `loading`, `empty` (`0` ciclos / parado), `error` (falha ao salvar ciclo concluído com opção de tentar novamente + aviso discreto se áudio bloqueado) e `success` (em execução, pausado, ciclo concluído `+1`, zerado).
  - **Referência mínima mobile 390px:** card com timer, controles e alerta/barra de timer ativo (responsividade fina fica para `design:polish`).
- **Fora do escopo:**
  - Tempos personalizáveis (ex.: 50/10), pausa longa automática a cada 4 ciclos ou som customizável.
  - Notificações push do SO ou execução com navegador completamente fechado.
  - Histórico detalhado/gráficos semanais ou relatórios de tempo.
  - Recursos extras de conta (Fatia 5 — pulada por decisão do usuário).
  - Design System completo, temas claro/escuro finais e skill `impeccable` (`design:polish`).

### 2. Wireframe estrutural em blocos

**Wireframes no Penpot (página Telas e Fluxos — novas pranchas da Fatia 4):**

| Prancha | O que mostra | PNG exportado (em `exports/` do projeto compartilhado) |
| :--- | :--- | :--- |
| `26 - F4 Mapa de fluxo e escopo (Fatia 4)` | Fluxo em 8 passos, desvios de erro, dentro/fora da Fatia 4 | `26-f4-mapa-fluxo-escopo.png` (1280×860) |
| `27 - F4 Quadro com timer Pomodoro no card (Desktop 1280)` | Cards com 0 ciclos parado, Foco ativo (`18:42`), pausado (`12:15`) e controle de som | `27-f4-quadro-timer-pomodoro.png` (1280×900) |
| `28 - F4 Regra 1 timer ativo por vez (Desktop 1280)` | Antes/Depois: iniciar no Card B pausa Card A preservando tempo + aviso | `28-f4-regra-um-timer-ativo.png` (1280×860) |
| `29 - F4 Fim de ciclo e som opcional (Desktop 1280)` | Fim do Foco (`+1` ciclo + iniciar pausa curta), fim da Pausa e fallback de áudio bloqueado | no Penpot (`Telas e Fluxos`) |
| `30 - F4 Estados filtro movimento e exclusao (Desktop 1280)` | Os 4 estados + barra discreta de timer oculto por filtro + movimento/exclusão segura | no Penpot (`Telas e Fluxos`) |
| `31 - F4 Mobile 390 timer controles e alerta` | Referência mínima em 390px: card ativo, timer oculto por filtro e fim de ciclo | no Penpot (`Telas e Fluxos`) |

### 3. Campos e ações explícitos (contrato de dados)

| Área / Elemento | Tipo | Regra / Comportamento |
| :--- | :--- | :--- |
| Timer do card | estado por conta no servidor, contagem visual local | Modo `Foco` (`25:00`) ou `Pausa curta` (`05:00`); apenas 1 card ativo por vez em todo o quadro. |
| `Iniciar` / `Pausar` / `Retomar` / `Zerar` | botões no card | Controlam a contagem regressiva. `Zerar` volta para `25:00` (ou `05:00`) sem apagar ciclos já concluídos. |
| Contador de ciclos concluídos | inteiro persistido no servidor | Incrementa `+1` somente ao concluir um ciclo de **Foco** (`25:00` → `00:00`). Cards antigos iniciam em `0`. |
| Controle de som suave | alternância global na barra superior | `Som suave: Ligado` / `Silenciado`. Se o navegador bloquear áudio, exibe aviso discreto sem quebrar o alerta visual. |
| Barra de timer oculto por filtro | aviso discreto no topo | Aparece quando o card com timer ativo é filtrado/ocultado, oferecendo `Pausar` e `Voltar ao card`. |
| Movimento / exclusão | regras de integração | Mover preserva timer e contador; excluir com confirmação encerra o timer com segurança e atualiza `Hoje` (`X/3`). |

### 4. Os 4 estados essenciais

| Estado | Onde aparece | O que o usuário vê | Ação / saída |
| :--- | :--- | :--- | :--- |
| `loading` | Quadro / salvar ciclo concluído | Botão `Salvando ciclo (+1)…` evitando envio duplicado. | Aguardar confirmação do servidor. |
| `empty` | Card novo ou antigo | `0 ciclos`, timer parado (`25:00`) pronto para iniciar. | Clicar em `Iniciar`. |
| `error` | Falha ao salvar ciclo / áudio bloqueado | Aviso com `Tentar novamente` sem perder fluxo; aviso discreto se áudio bloqueado. | Clicar em `Tentar novamente` ou `Ligar som`. |
| `success` | Em execução, pausado, concluído, zerado | Contagem regressiva, pausa com tempo preservado, `+1` ciclo salvo + opção de pausa curta, ou reset seguro. | Continuar focando ou iniciar pausa curta. |

### 5. Navegação e pontos de saída

- **Entrada:** quadro autenticado (Fatias 1, 2 e 3), sem novas rotas obrigatórias.
- **Saída do alerta de fim de ciclo:** `Iniciar pausa curta (05:00)`, `Voltar ao foco (25:00)` / `Iniciar novo foco (25:00)` ou `Zerar`.
- **Saída do timer filtrado:** `Pausar` ou `Voltar ao card (limpar filtro)`.

### Checklist de saída do skeleton (DoR do Designer)

- [x] Os 5 blocos acima preenchidos (escopo, wireframe, campos/ações, 4 estados, navegação).
- [x] Nenhuma tela/fluxo fora da fatia atual; `impeccable` não aplicada.
- [x] Pranchas `00`–`25` preservadas; novas pranchas `26`–`31` adicionadas em `Telas e Fluxos` no arquivo Penpot `kanban`.
- [x] PNGs `26-f4-*` a `28-f4-*` exportados em `exports/` e prontos para validação com o usuário via PO (pranchas `29`–`31` disponíveis no Penpot).

### Refinamento pós-polish — Issue #57 (iniciar Pomodoro em `Hoje`)

- **Iniciar em `Hoje` move para `Em andamento`:** o clique em **Iniciar** no timer de uma tarefa em `Hoje` só move o card para o **fim de `Em andamento`** depois que o servidor confirma (sem movimento antecipado); o timer começa rodando no card já na nova coluna e o foco vai para o destino.
- **Contador de `Hoje`:** ao sair de `Hoje`, o contador `X/3` atualiza imediatamente (ex.: `3/3` → `2/3`, liberando vaga; com `4/3` → `3/3` o limite continua bloqueando novas entradas).
- **Permanecer em `Em andamento`:** pausar, retomar, zerar, pausa curta e concluir o ciclo **não** devolvem o card para `Hoje` nem mudam sua coluna; só o usuário move manualmente.
- **Colunas com timer compacto:** `Hoje` e `Em andamento` exibem o controle compacto e podem iniciar foco novo. `Backlog` e `Concluído` ficam limpos, sem caixa ociosa e sem `Iniciar foco` no menu. Se um timer em execução ou pausado for movido manualmente para essas colunas, seus controles (pausar/retomar/zerar) continuam visíveis para não deixar timer órfão; ao concluir, a caixa desaparece.
- **Falha ao iniciar/mover:** erro incerto (rede/servidor) mostra aviso claro, reconcilia quadro e timers com o servidor e mantém `Tentar novamente` com o mesmo `operationId`; um replay não desfaz movimento manual posterior nem reinicia o relógio. `TIMER_STALE` (card saiu de `Hoje`/`Em andamento` em outro aparelho) reconcilia quadro e timers e avisa.
- **Preservação:** timer único por conta, som acessível, pílula de foco ativo sob filtro, faixa índigo no card ativo, temas claro/escuro, contraste AA, teclado, alvos ≥ `44px` e 390px sem overflow seguem iguais ao v2 (`#55`/`#56`).

---

## Apêndice D — Spec v0 da Fatia 3 (Cards completos, busca e filtros, preservado)

> Gate rápido para destravar o Tech Lead e os Devs. **Sem** referências visuais finais, paleta final, tokens finais, temas claro/escuro finais, layout responsivo fino ou Design System completo. A skill `impeccable` **não** é aplicada nesta etapa.

### 1. Escopo travado na fatia

- **Telas/fluxos incluídos:**
  - **Card completo (retrocompatível com cards antigos só com título):** título obrigatório, descrição curta opcional, prioridade opcional (`Baixa`, `Média` ou `Alta`) e até 1 etiqueta curta opcional (texto livre com sugestão das já usadas na conta).
  - **Criação e edição de tarefa:** campos opcionais + validação amigável de título vazio mantendo os demais campos preenchidos.
  - **Exclusão com confirmação explícita:** cancelar mantém a tarefa intacta; confirmar remove no servidor e, se estava em `Hoje`, atualiza o contador `X/3` (ex.: `3/3` → `2/3`) e libera vaga abaixo de 3.
  - **Barra de busca por texto:** filtra título e descrição (sem diferenciar maiúsculas/minúsculas) em todas as colunas.
  - **Filtros rápidos combináveis:** prioridade (`Baixa`, `Média`, `Alta`) e etiqueta (existentes na conta), combináveis com a busca + botão visível `Limpar filtros`.
  - **Contador de `Hoje` com busca/filtro ativo:** o contador `X/3` continua mostrando o total real salvo em `Hoje` (não apenas os cards filtrados), com indicação clara de filtro ativo.
  - **Os 4 estados essenciais:** `loading`, `empty` (inclusive nenhum resultado de busca/filtro com botão `Limpar filtros`), `error` (título vazio e falha de rede preservando dados anteriores) e `success` (criar, editar, excluir, filtrar).
  - **Referência mínima mobile 390px:** card completo, busca/filtros, criação/edição e confirmação de exclusão (responsividade fina fica para `design:polish`).
- **Fora do escopo:**
  - Múltiplas etiquetas por tarefa ou gestão de cores personalizadas de etiquetas.
  - Exclusão sem confirmação ou desfazer (`undo`) após excluir.
  - Anexos, subtarefas, comentários, prazos/datas ou ordenação manual complexa dentro da coluna.
  - Timer Pomodoro 25/5 min (Fatia 4); recursos extras de conta (Fatia 5 — pulada).
  - Design System completo, temas claro/escuro finais e skill `impeccable` (`design:polish`).

### 2. Wireframe estrutural em blocos

**Wireframes no Penpot (página Telas e Fluxos — novas pranchas da Fatia 3):**

| Prancha | O que mostra | PNG exportado (em `exports/` do projeto compartilhado) |
| :--- | :--- | :--- |
| `19 - F3 Mapa de fluxo e escopo (Fatia 3)` | Fluxo em 8 passos, desvios de erro, dentro/fora da Fatia 3 | `19-f3-mapa-fluxo-escopo.png` (1280×860) |
| `20 - F3 Quadro com cards completos e barra de busca (Desktop 1280)` | Quadro completo com busca, filtros, cards completos e card legado só com título | `20-f3-quadro-cards-completos.png` (1280×900) |
| `21 - F3 Criar e editar tarefa (Desktop 1280)` | Formulário com opcionais, sugestões de etiquetas e validação de título vazio preservando campos | `21-f3-criar-editar-tarefa.png` (1280×900) |
| `22 - F3 Exclusao com confirmacao (Desktop 1280)` | Pedido de confirmação explícito e efeito em `Hoje` (`3/3` → `2/3`) | `22-f3-exclusao-confirmacao.png` (1280×860) |
| `23 - F3 Busca e filtros combinados (Desktop 1280)` | Busca + prioridade `Alta` + etiqueta `#Casa` ativos, `Limpar filtros` e `Hoje` mostrando total real | `23-f3-busca-filtros-combinados.png` (1280×900) |
| `24 - F3 Estados cards busca e filtros (Desktop 1280)` | Os 4 estados (`loading`, `empty`, `error`, `success`) em painéis comparáveis | `24-f3-estados-cards-filtros.png` (1280×1200) |
| `25 - F3 Mobile 390 cards edicao exclusao e filtros` | Referência mínima em 390px: card/filtros, criar/editar e confirmar exclusão | `25-f3-mobile-390-cards-filtros.png` (1280×900) |

### 3. Campos e ações explícitos (contrato de dados)

| Área / Elemento | Tipo | Regra / Comportamento |
| :--- | :--- | :--- |
| `Título` | `string` (obrigatório) | Não vazio (espaços isolados contam como vazio). Se vazio ao criar/editar, bloqueia salvamento e preserva os demais campos. |
| `Descrição curta` | `string` (opcional) | Texto curto exibido no card quando preenchido. Busca por texto também inclui este campo. |
| `Prioridade` | enum opcional | `Baixa`, `Média`, `Alta` ou sem prioridade. Exibida no card como pílula textual. |
| `Etiqueta` | `string` opcional (máx. 1) | Texto livre curto. Ao focar, sugere etiquetas já usadas na conta e permite digitar uma nova. |
| `Editar` | ação no card | Abre o formulário preenchido com os dados atuais (inclusive para cards antigos só com título). |
| `Excluir` | ação no card + confirmação | Abre pedido de confirmação explícito. Cancelar mantém intacto; confirmar remove no servidor e, se estava em `Hoje`, atualiza `X/3` e libera vaga abaixo de 3. |
| Busca por texto | campo na barra de filtros | Filtra cards pelo texto no título ou na descrição, sem diferenciar maiúsculas/minúsculas. |
| Filtros rápidos | seletores combináveis | Prioridade e Etiqueta combináveis com a busca (critério E lógico). |
| `Limpar filtros` | botão | Visível quando há busca ou filtro ativo; limpa todos os critérios e restaura o quadro completo. |
| Contador de `Hoje` com filtro | pílula no cabeçalho | Continua exibindo o total real salvo em `Hoje` (`X/3`), nunca apenas os cards filtrados, com indicação de filtro ativo. |

### 4. Os 4 estados essenciais

| Estado | Onde aparece | O que o usuário vê | Ação / saída |
| :--- | :--- | :--- | :--- |
| `loading` | Quadro, salvar edição, confirmar exclusão | Esqueleto no quadro; botões desabilitados (`Salvando…` / `Excluindo…`) para evitar clique duplo. | Aguardar resposta do servidor. |
| `empty` | Nenhum resultado de busca ou filtro | Mensagem amigável informando os critérios ativos + botão `Limpar filtros`. `Hoje` mantém total real (`X/3`). | Clicar em `Limpar filtros` ou mudar critérios. |
| `error` | Título vazio / falha de rede | Título vazio bloqueia salvamento preservando demais campos; falha de rede exibe aviso com `Tentar novamente` sem perder dados anteriores. | Corrigir título ou clicar em `Tentar novamente`. |
| `success` | Criar, editar, excluir, filtrar | Card atualizado/criado no servidor, exclusão remove e libera vaga em `Hoje` (`3/3` → `2/3`), filtro mostra apenas correspondências. | Continuar usando o quadro. |

### 5. Navegação e pontos de saída

- **Entrada:** quadro autenticado (Fatias 1 e 2), sem novas rotas obrigatórias.
- **Formulário criar/editar:** `Cancelar` ou `Esc` fecha sem alterar nada; `Salvar tarefa` envia ao servidor e fecha em sucesso.
- **Confirmação de exclusão:** `Cancelar` ou `Esc` mantém o card; `Confirmar exclusão` envia ao servidor e fecha em sucesso.
- **Saída do filtro:** botão `Limpar filtros` restaura o quadro completo imediatamente.

### Checklist de saída do skeleton (DoR do Designer)

- [x] Os 5 blocos acima preenchidos (escopo, wireframe, campos/ações, 4 estados, navegação).
- [x] Nenhuma tela/fluxo fora da fatia atual; `impeccable` não aplicada.
- [x] Pranchas `00`–`18` preservadas; novas pranchas `19`–`25` adicionadas em `Telas e Fluxos` no arquivo Penpot `kanban`.
- [x] PNGs `19-f3-*` a `25-f3-*` exportados em `exports/` e prontos para validação com o usuário via PO.

---


---

## Apêndice C — Spec v0 da Fatia 2 (Limite de foco em "Hoje", preservado)

> Gate rápido para destravar o Tech Lead e os Devs. **Sem** referências visuais finais, paleta final, tokens finais, temas claro/escuro finais, layout responsivo fino ou Design System completo. A skill `impeccable` **não** é aplicada nesta etapa.

### 1. Escopo travado na fatia

- **Telas/fluxos incluídos:**
  - **Contador de foco sempre visível na coluna `Hoje`** — pílula no cabeçalho da coluna com `0/3`, `1/3`, `2/3`, `3/3` ou o valor real acima do limite (ex.: `5/3`), mudando de cor de apoio conforme o espaço: neutro (0 a 2), âmbar (3/3, limite atingido) e vermelho (acima do limite).
  - **Bloqueio rígido com aviso amigável** — com 3 ou mais tarefas em `Hoje`, impedir novas entradas por arraste pelo marcador e pelo menu **Mover para** (e também na proteção de servidor, se outra aba ou aparelho tentar ao mesmo tempo). O card permanece na coluna de origem, o contador não muda e aparece uma mensagem clara pedindo para mover ou concluir uma tarefa antes.
  - **Tarefas já existentes acima do limite** (dados antigos ou vindos de importação) — não apagar nem mover automaticamente; todas continuam visíveis (ex.: `5/3`) e apenas novas entradas em `Hoje` ficam bloqueadas até a coluna cair abaixo de 3.
  - **Importação de tarefas antigas (`kanban.board.v1`)** — continua trazendo tudo sem perder tarefas nem mudar colunas; se a conta ficar com mais de 3 em `Hoje`, mostrar o valor real (ex.: `5/3`) e bloquear apenas novas entradas.
  - **Liberação automática** — ao mover uma tarefa para fora de `Hoje` e a contagem cair abaixo de 3, novas entradas voltam a funcionar normalmente, sem botão de desbloquear.
  - **Os 4 estados aplicáveis** — `loading` (quadro carregando, sem contador inventado), `empty` (`Hoje` vazio com `0/3`), `error` / bloqueio amigável (tentativa da 4ª tarefa ou erro de servidor) e `success` (ao entrar ou sair de `Hoje`; importação que deixa `Hoje` acima do limite).
  - **Referência mínima de comportamento em mobile 390px** — contador no cabeçalho de `Hoje`, aviso amigável acima da coluna e bloqueio sem depender de arraste nem de hover; o layout responsivo fino fica para `design:polish`.
- **Fora do escopo (não desenhar nesta fatia):**
  - Mover automaticamente tarefas excedentes para `Backlog` ou exigir escolha forçada ao abrir o quadro.
  - Bloqueio flexível (“deixar passar com confirmação”) ou modal de troca rápida de tarefa em `Hoje`.
  - Bloquear a importação de tarefas antigas acima de 3 em `Hoje`.
  - Descrição curta, prioridade, etiqueta, edição/exclusão de cards, busca por texto e filtros (Fatia 3); timer Pomodoro 25/5 min (Fatia 4); recursos extras de conta (Fatia 5).
  - Design System completo, tokens finais, temas claro/escuro finais, layout responsivo fino, referências visuais e skill `impeccable` (`design:polish`).

### 2. Wireframe estrutural em blocos

**Wireframes no Penpot (página Telas e Fluxos — novas pranchas da Fatia 2):**

| Prancha | O que mostra | PNG exportado (em `exports/` do projeto compartilhado) |
| :--- | :--- | :--- |
| `12 - F2 Mapa de fluxo e escopo (Fatia 2)` | Fluxo em 8 passos, desvios de erro, dentro/fora da Fatia 2 | `12-f2-mapa-fluxo-limite-hoje.png` (1280×860) |
| `13 - F2 Contador em Hoje 0-3 e acima do limite (Desktop 1280)` | Quatro variações da coluna `Hoje`: `0/3`, `2/3`, `3/3` e `5/3` com notas de comportamento | `13-f2-hoje-contador-0-3.png` (1280×840) |
| `14 - F2 Bloqueio por arraste com Hoje 3-3 (Desktop 1280)` | Tentativa de soltar o card “Preparar apresentação” em `Hoje` com `3/3`: aviso, card na origem e contador inalterado | `14-f2-bloqueio-arraste.png` (1280×900) |
| `15 - F2 Bloqueio pelo menu Mover para com Hoje 3-3 (Desktop 1280)` | Menu **Mover para** aberto com a opção `Hoje` marcada como `3/3 · bloqueado` e aviso amigável | `15-f2-bloqueio-menu-mover.png` (1280×900) |
| `16 - F2 Hoje acima do limite 5-3 (Desktop 1280)` | Quadro com 5 tarefas visíveis em `Hoje` (`5/3`), sem nada apagado ou movido e com novas entradas bloqueadas | `16-f2-hoje-acima-limite-5-3.png` (1280×910) |
| `17 - F2 Estados do limite em Hoje (Desktop 1280)` | `loading`, `empty`, bloqueio amigável, erro de servidor, sucesso ao entrar, sucesso ao sair, importação acima do limite e corrida entre duas abas | `17-f2-estados-limite-hoje.png` (1280×1480) |
| `18 - F2 Mobile 390 Hoje contador e bloqueio` | Referência mínima em 390px: `Hoje` em `2/3` e em `3/3` com aviso, bloqueio e notas de validação | `18-f2-mobile-390-hoje.png` (1280×900) |

**Componente 1 — Cabeçalho da coluna `Hoje` (contador de foco)**

- `[Título]` — `Hoje` à esquerda, como nas demais colunas.
- `[Contador]` — pílula alinhada à direita no cabeçalho da coluna com `0/3`, `1/3`, `2/3`, `3/3` ou o valor real acima do limite (ex.: `5/3`). Nunca é abreviado nem escondido: com o quadro carregado, o contador está sempre visível, inclusive com `Hoje` vazia (`0/3`).
- `[Cores de apoio do wireframe]` — neutro (0 a 2 tarefas, há espaço), âmbar (`3/3`, limite atingido) e vermelho (acima do limite, ex.: `5/3`). São cores de apoio do skeleton, não tokens finais.
- `[Ajuda no limite]` — com `3/3`, linha `Limite atingido · libere espaço em Hoje` em âmbar; acima de 3, linha `Acima do limite · novas entradas bloqueadas` em vermelho. Abaixo de 3, nenhuma linha de ajuda.
- `[Loading]` — enquanto o quadro carrega, o contador e as tarefas de `Hoje` dão lugar a blocos de esqueleto; nenhum número é inventado (`0/3` falso não aparece durante a leitura).
- `[Demais colunas]` — `Backlog`, `Em andamento` e `Concluído` seguem iguais às Fatias 0 e 1, sem contador e sem limite.

**Componente 2 — Aviso amigável de bloqueio**

- `[Faixa no topo do quadro]` — faixa âmbar logo abaixo da criação de tarefa: `Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.` No mobile: `Hoje já tem 3 tarefas. Para adicionar outra, mova ou conclua uma tarefa antes.`.
- `[No menu Mover para]` — quando `Hoje` está com 3 ou mais, a opção `Hoje` continua visível no menu com o selo `3/3 · bloqueado` e a explicação `Limite atingido: escolher Hoje mantém o card aqui.`. Escolher a opção não move o card e dispara o mesmo aviso amigável.
- `[Tom]` — pedagogia, não punição: o aviso explica o motivo (limite de 3) e o que fazer (mover ou concluir uma tarefa que já está em `Hoje`). Nenhuma tarefa é apagada, movida ou substituída.
- `[Duração]` — o aviso some ao liberar espaço em `Hoje` (contagem abaixo de 3), ao tentar de novo com espaço ou ao iniciar outra ação; não bloqueia o restante do quadro.

**Tela 1 — Bloqueio por arraste com `Hoje` em `3/3`**

- `[Cenário]` — legenda `CENÁRIO · BLOQUEIO POR ARRASTE — TENTATIVA DE ENTRAR EM HOJE COM 3/3`.
- `[Cabeçalho, criação de tarefa e demais colunas]` — iguais às Fatias 1 e 2; `Backlog` com `Planejar a semana`, `Responder e-mails importantes` e `Preparar apresentação`; `Em andamento` e `Concluído` com suas tarefas.
- `[Card tentado]` — card `Preparar apresentação` em `Backlog` com contorno de ação e rótulo `Tentando mover para Hoje…`; abaixo, a nota `Tentativa bloqueada: este card continua em Backlog.`.
- `[Hoje em 3/3]` — contador `3/3` em âmbar, ajuda `Limite atingido · libere espaço em Hoje`, 3 cards (`Revisar orçamento mensal`, `Fazer compras da semana`, `Estudar 1 capítulo do curso`) e área âmbar `Tentativa de soltar aqui` com `“Preparar apresentação” não entra: Hoje está em 3/3.`.
- `[Aviso]` — faixa âmbar no topo do quadro com a mensagem amigável.

**Tela 2 — Bloqueio pelo menu Mover para com `Hoje` em `3/3`**

- `[Card de origem]` — card `Montar apresentação do projeto` em `Em andamento` com contorno de ação e menu **Mover para** aberto logo abaixo.
- `[Menu Mover para]` — destinos `Backlog`, `Hoje` e `Concluído`; `Hoje` destacado em âmbar com o selo `3/3 · bloqueado` e a explicação `Limite atingido: escolher Hoje mantém o card aqui.`. Nota do menu: `A opção Hoje continua visível, mas não move o card: o aviso amigável aparece e o contador fica em 3/3.`.
- `[Aviso e contador]` — mesmo aviso amigável no topo; `Hoje` continua `3/3` com as 3 tarefas; o card continua em `Em andamento`.

**Tela 3 — `Hoje` acima do limite (`5/3`)**

- `[Aviso]` — faixa âmbar: `Hoje está com 5/3 tarefas (acima do limite de 3). Nada foi movido ou apagado: todas continuam visíveis e só novas entradas estão bloqueadas.`.
- `[Hoje em 5/3]` — contador `5/3` em vermelho, ajuda `Acima do limite · novas entradas bloqueadas`, 5 cards visíveis (`Revisar orçamento mensal`, `Fazer compras da semana`, `Estudar 1 capítulo do curso`, `Responder e-mails importantes`, `Planejar a semana`), coluna com contorno de alerta.
- `[Demais colunas]` — normais, sem bloqueio; criar tarefa continua entrando em `Backlog`.
- `[Rodapé do quadro]` — `Acima do limite (5/3) · todas as tarefas seguem visíveis · nada é movido ou apagado · novas entradas bloqueadas até Hoje cair abaixo de 3.`.

**Tela 4 — Mobile 390px (referência mínima de comportamento)**

- `[Phone A · Hoje em 2/3]` — cabeçalho do app com marca, nome e `Sair`; conta `Ana Souza · ana@exemplo.com`; coluna `Hoje` com contador `2/3` neutro, 2 cards, caixa `Com 2/3 ainda cabe 1 tarefa em Hoje. Arraste um card ou use Mover para.` e área `Espaço para mais 1 tarefa`; nota `Com 2/3 o contador fica neutro e a coluna aceita mais uma tarefa.`.
- `[Phone B · Hoje em 3/3]` — faixa âmbar acima da coluna (`Hoje já tem 3 tarefas. Para adicionar outra, mova ou conclua uma tarefa antes.`), coluna `Hoje` com contador `3/3` âmbar, ajuda `Limite atingido · libere espaço em Hoje`, 3 cards e nota `“Preparar apresentação” continua em Backlog.`; abaixo, `O aviso some quando Hoje fica abaixo de 3 e novas entradas são liberadas.`.
- `[Painel O que validar no mobile]` — contador alinhado à direita no cabeçalho de `Hoje`; aviso acima da coluna; todas as tarefas visíveis com a coluna crescendo para baixo; bloqueio igual para toque (menu **Mover para**) e arraste, sem depender de hover; liberação automática ao cair abaixo de 3; escopo mínimo em 390px (layout responsivo fino, tipografia e espaçamentos finais em `design:polish`).
- `[Fora do recorte mobile]` — login, cadastro, importação e demais telas seguem os fluxos das Fatias 0 e 1; não há redesenho responsivo completo nesta fatia.

**Fluxo principal:**

1. Abrir o quadro → `loading`: `Hoje` mostra esqueleto no lugar do contador e das tarefas; nenhum número é inventado.
2. Quadro carregado → contador real: `0/3`, `1/3`, `2/3`, `3/3` ou valor acima do limite (ex.: `5/3`). `Hoje` vazia mostra `0/3` e orientação para receber a primeira tarefa.
3. Tentar mover uma tarefa para `Hoje` por arraste (pelo marcador) ou pelo menu **Mover para** a partir de `Backlog`, `Em andamento` ou `Concluído`.
4. **Com 0, 1 ou 2 tarefas em `Hoje` (há espaço):** a tarefa entra em `Hoje`, o contador sobe (`1/3`, `2/3` ou `3/3`) assim que o servidor confirma e aparece `Tarefa movida para Hoje e sincronizada com sua conta.` (`success`).
5. **Com 3 ou mais tarefas em `Hoje` (sem espaço):** bloqueio amigável; o card permanece na coluna de origem, o contador não muda e o aviso pede para mover ou concluir uma tarefa antes.
6. Mover uma tarefa para fora de `Hoje` (`Backlog`, `Em andamento` ou `Concluído`) → o contador cai (`3/3` → `2/3` libera; `5/3` → `4/3` ou `3/3` ainda bloqueia) e novas entradas voltam a funcionar automaticamente quando a contagem fica abaixo de 3.
7. Importação opcional (Fatia 1) → continua trazendo tudo nas colunas originais; se o lote deixar `Hoje` com mais de 3, todas entram, o contador mostra o valor real (ex.: `5/3`), nada é apagado ou movido e só novas entradas ficam bloqueadas.
8. Duas abas ou aparelhos da mesma conta em `2/3` tentam mover tarefas diferentes ao mesmo tempo → o servidor confirma só uma entrada (`3/3`); a outra não entra, mantém o card na origem e atualiza a tela para `3/3` com o mesmo aviso amigável.

**Desvios de erro:**

- **Tentativa bloqueada (`Hoje` com `3/3` ou mais):** por arraste, pelo menu **Mover para** ou na corrida entre abas/aparelhos, vale a mesma mensagem amigável; o card fica na origem, o contador permanece igual e nenhuma tarefa é movida ou apagada.
- **Erro de servidor ao mover:** mensagem já existente da Fatia 1 — `Não foi possível salvar sua alteração no servidor. O quadro voltou ao último estado salvo. Tente novamente.` + `Tentar novamente`; o card volta para a origem e o contador reverte junto (ex.: `2/3`), nunca mostrando uma contagem diferente do que está salvo.
- **Erro ao carregar o quadro:** estado de erro da Fatia 1 (`Não foi possível carregar seu quadro...` + `Tentar novamente` e `Sair`); a coluna `Hoje` não mostra número inventado.
- **Importação:** comportamento da Fatia 1 preservado; a importação nunca é bloqueada pelo limite de `Hoje` e nunca apaga tarefas; em falha, nada é apagado.

**Primitivas e tokens:** reaproveitados o `DS v0 - Primitivas do wireframe` e o conjunto provisório de 9 cores `kanban-wireframe-v0` já existentes no arquivo `kanban`. Os tons de apoio do contador (neutro, âmbar e vermelho) são apenas cores de wireframe, sem criar tokens finais, temas ou componentes de polish.

### 3. Campos e ações explícitos (contrato de dados)

| Área / Elemento | Tipo | Regra / Comportamento |
| :--- | :--- | :--- |
| Contador de foco em `Hoje` | texto de exibição (pílula) | Sempre visível com o quadro carregado. Mostra `N/3`, onde `N` é o número real de tarefas em `Hoje` (ex.: `0/3` a `3/3`, ou `5/3` acima do limite). Atualiza imediatamente após a confirmação do servidor. Não é editável. |
| Coluna `Hoje` | container fixo | Continua sendo uma das 4 colunas fixas. Aceita novas tarefas somente quando há menos de 3 tarefas na coluna no momento da confirmação. Acima do limite, mantém todas as tarefas visíveis. |
| Arrastar e soltar na coluna `Hoje` | ação no card (alça de arraste) | Com `Hoje` em 0, 1 ou 2: move o card para `Hoje` e atualiza o contador após confirmação (`success`). Com `Hoje` em 3 ou mais: soltar não move o card; ele permanece na origem, o contador não muda e o aviso amigável aparece. |
| Menu `Mover para` → opção `Hoje` | opção de destino | Com `Hoje` em 0, 1 ou 2: move o card como hoje. Com `Hoje` em 3 ou mais: a opção continua visível com o selo `3/3 · bloqueado` e explicação; escolher mantém o card na origem, fecha o menu e mostra o aviso amigável. |
| Aviso amigável de bloqueio | faixa/banner temporário | Texto no desktop: `Hoje já tem 3 tarefas (3/3). Para adicionar outra, mova ou conclua uma tarefa que já está em Hoje.` No mobile, versão curta equivalente. Texto (não depende só de cor), anunciado para leitores de tela; some ao liberar espaço ou tentar de novo. |
| Tarefas já existentes acima do limite | dado da conta | Nunca apagadas nem movidas automaticamente. Todas visíveis; contador com valor real (ex.: `5/3`); novas entradas bloqueadas até a contagem cair abaixo de 3. |
| Importação de tarefas antigas (`kanban.board.v1`) | fluxo da Fatia 1 | Inalterada: importa tudo nas colunas originais, sem bloquear pelo limite; se `Hoje` passar de 3, exibe o valor real e bloqueia apenas novas entradas. |
| Liberação automática | regra de estado | Ao sair de `Hoje` e a contagem cair para 2 ou menos, arraste e menu **Mover para** voltam a aceitar tarefas em `Hoje`, sem botão ou confirmação extra. Com `5/3`, sair para `4/3` ou `3/3` ainda mantém o bloqueio. |
| `Tentar novamente` (erro de servidor) | botão (recuperação) | Mesmo papel da Fatia 1: repete a ação após falha; o card e o contador voltam ao último estado salvo enquanto o erro está visível. |
| Criação de tarefa e movimentos para outras colunas | ações existentes | Não são afetadas pelo limite: criar tarefa continua entrando em `Backlog`; mover para `Backlog`, `Em andamento` ou `Concluído` continua livre e pode liberar espaço em `Hoje`. |

> Mecanismo de verificação atômica no servidor (transação, constraint, revisão otimista etc.), formato de payload e endpoints são decisões do **Tech Lead** na etapa de arquitetura; este Spec v0 define apenas a UI, as ações, as mensagens e os estados visíveis, incluindo a exigência de que o bloqueio não possa ser contornado por duas abas/aparelhos nem por envio direto fora da interface.

### 4. Os 4 estados essenciais

| Estado | Onde aparece | O que o usuário vê | Ação / saída |
| :--- | :--- | :--- | :--- |
| `loading` | Quadro da conta enquanto carrega do servidor | Cabeçalho com nome/e-mail/`Sair`; coluna `Hoje` com blocos de esqueleto no lugar do contador e das tarefas; texto `Enquanto o quadro carrega, Hoje mostra esqueleto no lugar do contador e das tarefas: nenhum número é inventado.` | Aguardar a leitura; em seguida o contador real aparece (`0/3` a `3/3` ou valor acima do limite) ou vale o erro ao carregar. A sessão não é perdida. |
| `empty` | Quadro carregado com `Hoje` vazia (`0/3`) | Cabeçalho de `Hoje` com pílula `0/3` neutra; dentro da coluna, `Nenhuma tarefa em Hoje` e orientação para arrastar uma tarefa ou usar **Mover para**. | Receber a primeira tarefa: o contador passa a `1/3` assim que o servidor confirma. O `0/3` nunca some. |
| `error` · bloqueio amigável | Tentativa de entrar em `Hoje` com `3/3` ou mais, por arraste, menu **Mover para** ou corrida entre abas/aparelhos | Aviso âmbar `Hoje já tem 3 tarefas. Para adicionar outra, mova ou conclua uma tarefa antes.`; card permanece na origem; `Hoje` continua `3/3` (ou valor real); no menu, opção `Hoje` com `3/3 · bloqueado`. | Mover ou concluir uma tarefa de `Hoje` para liberar espaço, ou tentar de novo quando houver espaço. O aviso some ao liberar. |
| `error` · servidor | Falha ao mover ou ao carregar o quadro | Banner vermelho já existente da Fatia 1: `Não foi possível salvar sua alteração no servidor. O quadro voltou ao último estado salvo. Tente novamente.` (ou mensagem de erro ao carregar) + `Tentar novamente`. Card volta à origem e o contador reverte junto (ex.: `2/3`). | `Tentar novamente` (ou `Sair`, no erro ao carregar). Nenhuma contagem falsa é exibida. |
| `error` · corrida entre abas | Duas abas/aparelhos da mesma conta em `2/3` tentam entrar ao mesmo tempo | Só uma entrada é confirmada (`3/3`); a outra recebe o mesmo aviso amigável, mantém o card na origem e tem a tela atualizada para `3/3`. | Liberar espaço em `Hoje` ou tentar de novo quando houver vaga; o bloqueio vale na tela e no servidor. |
| `success` · entrada em `Hoje` | `Hoje` com 0, 1 ou 2 tarefas recebe uma tarefa | Card em `Hoje`, contador atualizado (`1/3`, `2/3` ou `3/3`) e confirmação `Tarefa movida para Hoje e sincronizada com sua conta.`. | Continuar usando o quadro; ao chegar a `3/3`, novas entradas passam a ser bloqueadas com o aviso amigável. |
| `success` · saída de `Hoje` | Tarefa movida de `Hoje` para outra coluna | Card na coluna de destino, contador menor (`3/3` → `2/3`; `5/3` → `4/3` → `3/3` → `2/3`) e confirmação de movimento sincronizado. | Ao cair abaixo de 3, arraste e menu **Mover para** voltam a aceitar tarefas em `Hoje` automaticamente. |
| `success` · acima do limite / importação | `Hoje` com mais de 3 tarefas (dados antigos ou lote importado) | Contador real (ex.: `5/3`) em vermelho, ajuda `Acima do limite · novas entradas bloqueadas`, todas as tarefas visíveis e aviso âmbar explicando que nada foi movido ou apagado; na importação, o aviso de sucesso da Fatia 1 é mantido. | Mover tarefas para fora de `Hoje` até cair abaixo de 3; só então novas entradas são liberadas. |

### 5. Navegação e pontos de saída

- **Entrada (de onde vem):** a mesma das Fatias 1 e 2 — abrir o app leva a **Entrar** (sem sessão) ou ao **Quadro** da conta (com sessão válida), com `loading` enquanto o quadro carrega. A Fatia 2 não cria rotas nem telas novas.
- **Fluxo no quadro:** tentar entrar em `Hoje` (arraste ou menu **Mover para**) → `success` com contador atualizado quando há espaço, ou bloqueio amigável quando `Hoje` está em `3/3` ou mais → ao sair de `Hoje` e cair abaixo de 3, novas entradas voltam a funcionar.
- **Saída principal:** inalterada — `Sair` no cabeçalho do quadro (Fatia 1). O aviso de bloqueio não é uma tela nem um modal: não prende a pessoa e some ao liberar espaço ou tentar de novo.
- **Saída secundária / cancelar:** no menu **Mover para**, `Esc` ou clicar fora fecha o menu sem mover o card; escolher `Hoje` bloqueado fecha o menu, mantém o card na origem e mostra o aviso; no bloqueio por arraste, cancelar o arraste ou soltar fora de `Hoje` não altera nada.
- **Sem navegação para:** modal de troca rápida de tarefa, bloqueio flexível (“deixar passar”), configurações de limite, botão de desbloquear, ou qualquer tela das Fatias 3 a 5.

### Notas de comportamento para implementação (skeleton)

- **Fonte da verdade é o servidor:** o contador de `Hoje` deve refletir as tarefas realmente salvas na conta. A entrada em `Hoje` só é confirmada depois da resposta do servidor; em bloqueio ou falha, a contagem permanece ou reverte, nunca fica otimista e errada.
- **Regra do limite:** entrada em `Hoje` permitida somente quando a conta tem menos de 3 tarefas em `Hoje` no momento da confirmação. Com 3 ou mais, a operação é recusada sem mover, apagar ou substituir nenhuma tarefa. A verificação precisa ser atômica no servidor para valer também com duas abas/aparelhos ou envio fora da interface (mecanismo fica com o Tech Lead).
- **Acima do limite:** nunca mover ou apagar automaticamente tarefas já salvas em `Hoje`; todas ficam visíveis e o bloqueio vale apenas para novas entradas enquanto a contagem for maior ou igual a 3. Ao cair abaixo de 3, a liberação é automática.
- **Importação:** não bloquear pelo limite; importar tudo nas colunas originais. Se `Hoje` ficar com mais de 3, exibir o valor real e bloquear só novas entradas. O restante do fluxo de importação (oferta, `Agora não`, erro sem apagar, remoção da cópia local só após sucesso) permanece como na Fatia 1.
- **Contador:** sempre visível no cabeçalho de `Hoje` com o quadro carregado, inclusive em `0/3`; durante o `loading` vira esqueleto; em erro de carregamento não mostra número inventado.
- **Mensagem e acessibilidade:** o aviso é textual (não depende só de cor), associado à ação e anunciado para leitores de tela; foco visível; a opção bloqueada no menu continua acessível por teclado e explica o motivo; no mobile, o aviso aparece acima da coluna e o bloqueio funciona por toque, sem depender de hover nem de arraste.
- **Erros de servidor:** manter o comportamento da Fatia 1 — reverter o card e o contador ao último estado salvo, manter a mensagem com `Tentar novamente` e nunca apagar o que já estava salvo.
- **Layout:** pranchas em desktop 1280px; a referência mobile 390px cobre apenas o comportamento de contador/aviso/bloqueio. Layout responsivo fino, temas finais, tipografia e espaçamentos finais ficam para `design:polish`.
- **Limites desta fatia:** sem modal de troca rápida, sem bloqueio flexível, sem botão de desbloquear, sem alterar as demais colunas ou o fluxo de criação de tarefas.

### Checklist de saída do skeleton (DoR do Designer)

- [x] Os 5 blocos acima preenchidos (escopo, wireframe, campos/ações, 4 estados, navegação).
- [x] Nenhuma tela/fluxo fora da fatia atual.
- [x] Nenhum requisito de estética fina, referência visual final, tema ou token final bloqueando o skeleton; `impeccable` não aplicada nesta etapa.
- [x] Pranchas `00`–`03` (Fatia 0) e `04`–`11` (Fatia 1) preservadas; novas pranchas `12`–`18` adicionadas em `Telas e Fluxos` no mesmo arquivo Penpot `kanban`.
- [x] PNGs da Fatia 2 exportados com nomes distintos em `exports/` e enviados ao PO para validação com o usuário.

---


---

## Apêndice A — Spec v0 da Fatia 0 (Walking skeleton, preservado)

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

## Apêndice B — Spec v0 da Fatia 1 (contas, login e servidor, preservado)

> Gate rápido para destravar o Tech Lead e os Devs. **Sem** referências visuais finais, paleta final, tokens finais, temas claro/escuro finais ou Design System completo. A skill `impeccable` **não** é aplicada nesta etapa.

### 1. Escopo travado na fatia

- **Telas/fluxos incluídos:**
  - **Verificação de sessão (abertura do app)** — ao abrir, o app verifica se existe sessão salva naquele navegador. Enquanto verifica, mostra `loading`; sem sessão, abre direto em **Entrar**; com sessão válida, abre o **Quadro** da conta. Não existe modo visitante.
  - **Entrar (login)** — e-mail + senha; link para **Criar conta**; link de retorno quando o e-mail já tem conta.
  - **Criar conta (cadastro aberto)** — nome, e-mail e senha; link para **Entrar**.
  - **Quadro autenticado** — o quadro da Fatia 0 (4 colunas fixas `Backlog`, `Hoje`, `Em andamento`, `Concluído`, criação de tarefa com título obrigatório, movimentação por arrastar e soltar + ação `Mover para`), agora carregado do servidor para a conta conectada e sincronizado entre aparelhos.
  - **Cabeçalho autenticado** — nome e e-mail da pessoa conectada + botão **Sair**.
  - **Primeiro quadro da conta nova** — 4 colunas vazias com orientação curta `Seu quadro está vazio. Crie sua primeira tarefa acima para começar.`.
  - **Importação opcional das tarefas locais antigas (Fatia 0)** — se existirem tarefas salvas localmente neste navegador, oferecer **Importar para minha conta** ou **Agora não**; nunca importar automaticamente nem apagar sem escolha.
  - **Sessão persistente até clicar em Sair** — fechar e reabrir o navegador mantém a pessoa conectada; ao clicar em **Sair**, a sessão termina, os dados da conta somem da tela imediatamente e o app volta para **Entrar**.
  - **Os 4 estados da interface** (`loading`, `empty`, `error`, `success`) em login, cadastro, importação e quadro autenticado/sessão.
- **Fora do escopo (não desenhar nesta fatia):**
  - Login social (Google/GitHub), link mágico por e-mail, confirmação de e-mail, ativação de conta e “Esqueci minha senha”.
  - Edição de perfil, avatar, alteração de senha ou exclusão de conta.
  - Quadros compartilhados, convites ou uso colaborativo em equipe.
  - Limite de 3 em `Hoje` e contador `0/3` (Fatia 2); descrição, prioridade, etiqueta, editar/excluir, busca e filtros (Fatia 3); timer Pomodoro (Fatia 4).
  - Referências visuais finais da tela de login, temas claro/escuro finais, Design System completo, tokens finais e skill `impeccable` (`design:polish`).
- **Nota de produto (não desenhada agora):** a preferência de tema claro/escuro será um atributo da conta e acompanhará a pessoa em qualquer aparelho quando o tema entrar (`design:polish`).

### 2. Wireframe estrutural em blocos

**Wireframes no Penpot (página Telas e Fluxos — novas pranchas da Fatia 1):**

| Prancha | O que mostra | PNG exportado (em `exports/` do projeto compartilhado) |
| :--- | :--- | :--- |
| `04 - F1 Mapa de fluxo e escopo (Fatia 1)` | Fluxo principal em 10 passos, erros, dentro/fora da Fatia 1 | `04-f1-mapa-fluxo-autenticacao.png` (1280×840) |
| `05 - F1 Login (Desktop 1280)` | Tela **Entrar** inicial, sem sessão e sem quadro | `05-f1-login.png` (1280×800) |
| `06 - F1 Criar conta (Desktop 1280)` | Cadastro aberto com nome, e-mail e senha | `06-f1-criar-conta.png` (1280×860) |
| `07 - F1 Quadro autenticado com tarefas (Desktop 1280)` | Quadro da conta com cabeçalho (nome, e-mail, Sair) e tarefas sincronizadas | `07-f1-quadro-autenticado.png` (1280×900) |
| `08 - F1 Oferta de importar tarefas locais (Desktop 1280)` | Modal de importação opcional sobre o quadro recém-entrado | `08-f1-importar-tarefas-locais.png` (1280×900) |
| `09 - F1 Estados login e criar conta (Desktop 1280)` | Loading, empty e os erros de autenticação + success | `09-f1-estados-login-cadastro.png` (1280×1260) |
| `10 - F1 Estados quadro autenticado e sessao (Desktop 1280)` | Loading, empty, erros de carregar/salvar, success e Sair | `10-f1-estados-quadro-sessao.png` (1280×1140) |
| `11 - F1 Estados importacao opcional (Desktop 1280)` | Loading, empty, error e success da importação | `11-f1-estados-importacao.png` (1280×820) |

**Tela 1 — Entrar (rota inicial quando não há sessão)**

- `[Fundo]` — superfície neutra; nunca exibe quadro, colunas ou tarefas atrás do formulário.
- `[Marca]` — `K` + `Kanban Foco Diário` + frase `Seu quadro pessoal, salvo com segurança e acessível em qualquer aparelho.`.
- `[Cartão Entrar]` — título `Entrar`, subtítulo `Acesse seu quadro pessoal em qualquer aparelho.`.
- `[Campos]` — `E-mail` (placeholder `voce@exemplo.com`) e `Senha` (placeholder `Sua senha`).
- `[Ação primária]` — botão `Entrar`.
- `[Alternância]` — `Ainda não tem conta? Criar conta` (leva para o cadastro).
- `[Rodapé]` — `Sessão mantida neste navegador até você clicar em Sair · sem modo visitante`.
- **Sem:** login social, “Esqueci minha senha”, confirmação de e-mail ou modo visitante.

**Tela 2 — Criar conta**

- `[Marca]` — mesma marca da tela de login.
- `[Cartão Criar conta]` — título `Criar conta`, subtítulo `Comece com seu nome, e-mail e uma senha.`.
- `[Campos]` — `Nome` (placeholder `Como você quer ser chamado`), `E-mail` (`voce@exemplo.com`) e `Senha` (`Crie uma senha`). Não há campo de confirmar senha nesta fatia.
- `[Ação primária]` — botão `Criar conta`.
- `[Alternância]` — `Já tem conta? Entrar` (volta para o login).
- `[Rodapé]` — `Sua conta é isolada: apenas você vê o próprio quadro · dados salvos no servidor`.

**Tela 3 — Quadro autenticado**

- `[Cabeçalho]` — marca `K` + `Kanban Foco Diário`; subtítulo `Seu quadro pessoal · sincronizado em qualquer aparelho`; à direita, indicador de sessão + **nome** (`Ana Souza`), **e-mail** (`ana@exemplo.com`) e botão `Sair`.
- `[Criação de tarefa]` — igual à Fatia 0: `Título da tarefa` + botão `Criar tarefa`; linha de ajuda `A nova tarefa entra em Backlog e é sincronizada com sua conta.`.
- `[Quadro]` — 4 colunas fixas (`Backlog`, `Hoje`, `Em andamento`, `Concluído`), com os mesmos cards e ações da Fatia 0. Em conta nova, as 4 colunas vêm vazias com a orientação curta `Seu quadro está vazio. Crie sua primeira tarefa acima para começar.`.
- `[Rodapé do quadro]` — `Sincronizado com sua conta · suas tarefas ficam disponíveis em qualquer aparelho conectado`.
- **Sem:** avatar, menu de perfil, configurações, edição de conta ou compartilhamento.

**Tela 4 — Oferta de importação opcional (modal sobre o quadro)**

- `[Fundo]` — quadro autenticado escurecido, bloqueado enquanto a oferta está aberta.
- `[Selo]` — `IMPORTAÇÃO OPCIONAL`.
- `[Título]` — `Encontramos tarefas antigas neste navegador`.
- `[Texto]` — `Existem 5 tarefas salvas localmente neste navegador, da versão anterior sem login. Importe para sua conta só se quiser.` (o número e as contagens são um exemplo ilustrativo).
- `[Resumo]` — total e distribuição por coluna: `5 tarefas locais · Backlog (2) · Hoje (1) · Em andamento (1) · Concluído (1)`.
- `[Ações]` — primária `Importar para minha conta`; secundária `Agora não`.
- `[Ajuda]` — `Importar copia as tarefas para sua conta e remove a cópia local após o sucesso. “Agora não” mantém tudo como está.`.

**Fluxo principal:**

1. Abrir o app → `loading`: verificar sessão salva no navegador (não mostra login nem quadro durante a checagem).
2. Sem sessão → **Entrar** (com opção `Criar conta`). Com sessão válida → **Carregar quadro** da conta.
3. Em **Entrar**: preencher e-mail e senha → `Entrar` → `success` (`Tudo certo! Abrindo seu quadro...`) → carregar quadro.
4. Em **Criar conta**: preencher nome, e-mail e senha → `Criar conta` → `success` → conta criada no servidor → carregar o primeiro quadro.
5. **Quadro da conta** → `loading` do quadro → se houver tarefas locais antigas neste navegador, exibir a **oferta de importação** antes de liberar o quadro; senão, ir direto ao quadro.
6. **Oferta de importação**: `Importar para minha conta` → `loading` → `success` (tarefas acrescentadas à conta nas colunas de origem; cópia local antiga removida após o sucesso). `Agora não` fecha a oferta sem importar e sem apagar nada.
7. **Quadro**: conta nova vê as 4 colunas vazias + orientação curta (`empty`); conta com tarefas vê os cards. Criar ou mover tarefa atualiza o card na hora e confirma `Tarefa criada e sincronizada com sua conta.` / `Tarefa movida para Hoje e sincronizada com sua conta.` (`success`). As alterações aparecem ao recarregar ou entrar em outro aparelho.
8. **Sair**: encerra a sessão, limpa imediatamente qualquer dado da conta na tela e volta para **Entrar** com o aviso `Você saiu com segurança.`.

**Desvios de erro:**

- **Autenticação:** campos obrigatórios vazios, e-mail em formato inválido, senha incorreta/e-mail inexistente, e-mail já cadastrado ou falha de servidor. O acesso nunca é concluído em caso de erro; o formulário permanece preenchido (exceto senha em nova tentativa) e o foco vai para o campo pendente.
- **Quadro:** falha ao carregar oferece `Tentar novamente` e `Sair`; falha ao salvar reverte a alteração para o último estado salvo e avisa `Não foi possível salvar sua alteração no servidor. O quadro voltou ao último estado salvo. Tente novamente.`.
- **Importação:** falha avisa `Não foi possível importar as tarefas antigas. Nada foi apagado.` e oferece `Tentar novamente` ou `Agora não`. As tarefas locais continuam intactas.
- **Isolamento:** ao trocar de conta (Sair → entrar com outra conta), nenhum dado da conta anterior pode permanecer visível; o quadro mostra `loading` até carregar os dados da nova conta.

**Primitivas e tokens:** reaproveitado o `DS v0 - Primitivas do wireframe` e o conjunto provisório de 9 cores `kanban-wireframe-v0` já existentes no arquivo `kanban`. Nenhum token final, tema ou componente de polish foi criado.

### 3. Campos e ações explícitos (contrato de dados)

| Tela / Área | Elemento | Tipo | Obrigatório | Ação / Comportamento |
| :--- | :--- | :--- | :--- | :--- |
| Abertura do app | Verificação de sessão | automático | — | `loading` curto; com sessão válida segue para o quadro da conta; sem sessão mostra **Entrar**. |
| Entrar | `E-mail` | `string` (e-mail) | `sim` | Formato de e-mail validado; espaços nas pontas não contam; valor permanece em caso de erro. |
| Entrar | `Senha` | `string` (oculta) | `sim` | Não é exibida em texto claro; fica em branco para nova tentativa após senha incorreta. |
| Entrar | `Entrar` | `button` (ação primária) | `sim` | Envia e-mail e senha ao servidor; bloqueia envio duplicado enquanto carrega; em sucesso abre o quadro; em erro mostra aviso inline/banner. |
| Entrar | `Criar conta` | `link` | — | Alterna para a tela de cadastro. |
| Criar conta | `Nome` | `string` | `sim` | Texto não vazio; aparece no cabeçalho do quadro. |
| Criar conta | `E-mail` | `string` (e-mail) | `sim` | Formato válido e não pode pertencer a outra conta; se já existir, mostra `Este e-mail já tem uma conta...` + `Ir para Entrar`. |
| Criar conta | `Senha` | `string` (oculta) | `sim` | Não vazia; requisitos mínimos de força são decisão do Tech Lead e não são detalhados neste skeleton. |
| Criar conta | `Criar conta` | `button` (ação primária) | `sim` | Cria a conta no servidor e entra direto no quadro vazio; bloqueia envio duplicado enquanto carrega. |
| Criar conta | `Entrar` | `link` | — | Alterna para a tela de login. |
| Cabeçalho do quadro | Nome + e-mail da pessoa | texto (exibição) | — | Identificam a conta conectada no topo; não são editáveis nesta fatia. |
| Cabeçalho do quadro | `Sair` | `button` | — | Encerra a sessão no servidor/navegador, limpa a tela imediatamente e volta para **Entrar** com `Você saiu com segurança.`; sem confirmação extra. |
| Quadro | `Título da tarefa` + `Criar tarefa` | campo + botão | `sim` (título) | Mesmo comportamento da Fatia 0, agora salvando no servidor e confirmando sincronização; em erro de servidor, título permanece no campo. |
| Quadro | Arrastar e soltar / `Mover para` | ação no card | — | Mesmo comportamento da Fatia 0; a mudança é sincronizada com a conta. Em erro de servidor, o card permanece na coluna de origem. |
| Importação | `Importar para minha conta` | `button` (primária) | — | Copia as tarefas locais antigas para a conta, preservando as colunas de origem e somando às tarefas já existentes; após sucesso, remove a cópia local antiga e não oferece de novo naquele navegador. |
| Importação | `Agora não` | `button` (secundária) | — | Fecha a oferta sem importar e sem apagar nada; as tarefas locais continuam intactas no navegador e a oferta não reabre automaticamente na mesma sessão. |
| Importação (erro) | `Tentar novamente` | `button` | — | Repete a importação após falha; nada da cópia local é apagado enquanto não houver sucesso. |
| Importação (vazio) | `Continuar para o quadro` | `button` | — | Sem tarefas locais, a oferta não aparece; a pessoa vai direto para o quadro da conta. |

> O formato de payload, endpoints, armazenamento de sessão e regras de autenticação são decisões do **Tech Lead** na etapa de arquitetura; este Spec v0 define apenas a UI, os campos, as ações e os estados visíveis.

### 4. Os 4 estados essenciais

| Área | Estado | O que o usuário vê | Ação / saída |
| :--- | :--- | :--- | :--- |
| Abertura / Sessão | `loading` | Cartão esqueleto + `Verificando sua sessão`; texto `Enquanto verifica, o app não mostra login nem quadro.` | Curto; segue para **Entrar** (sem sessão) ou para o carregamento do quadro (com sessão). |
| Entrar / Criar conta | `empty` | Formulário inicial com campos vazios e placeholders; sem dados antigos; sem quadro ao fundo. | Preencher e enviar; alternar entre Entrar e Criar conta. |
| Entrar / Criar conta | `error` | Inline por campo: `Informe seu nome.` / `Informe seu e-mail.` / `Informe sua senha.` e `Digite um e-mail válido, como nome@exemplo.com.`. Banner: `E-mail ou senha incorretos. Confira os dados e tente novamente.`; `Este e-mail já tem uma conta. Entre com ele ou use outro e-mail.` + `Ir para Entrar`; `Não foi possível conectar ao servidor. Tente novamente em instantes.` + `Tentar novamente`. | Corrigir e reenviar; em erro de servidor, tentar novamente mantendo os dados digitados; em e-mail já cadastrado, ir para Entrar. Nenhum erro conclui o acesso. |
| Entrar / Criar conta | `success` | Mensagem curta `Tudo certo! Abrindo seu quadro...`. Login mantém a sessão neste aparelho até Sair; cadastro cria a conta e abre o primeiro quadro vazio com 4 colunas. | Segue automaticamente para o carregamento do quadro. |
| Quadro autenticado | `loading` | Cabeçalho com nome/e-mail/Sair visível + esqueleto nas 4 colunas; `Nenhuma tarefa aparece até a leitura terminar; a sessão não é perdida.` | Curto; exibe o quadro da conta ou erro ao carregar. |
| Quadro autenticado | `empty` | Conta nova: orientação curta `Seu quadro está vazio. Crie sua primeira tarefa acima para começar.` + 4 colunas vazias (`Nenhuma tarefa`). | Criar a primeira tarefa; orientação some quando o card aparece sincronizado. |
| Quadro autenticado | `error` (carregar) | Banner `Não foi possível carregar seu quadro. Verifique sua conexão e tente novamente.` + botões `Tentar novamente` e `Sair`. | Tentar novamente ou sair; a sessão segue válida até clicar em Sair. |
| Quadro autenticado | `error` (criar/mover) | Banner `Não foi possível salvar sua alteração no servidor. O quadro voltou ao último estado salvo. Tente novamente.` + `Tentar novamente`. Card fica na origem; título permanece no campo; nada já salvo some. | Tentar novamente ou seguir; a mensagem some quando a ação é concluída. |
| Quadro autenticado | `success` | Card aparece imediatamente na coluna de destino + `Tarefa criada e sincronizada com sua conta.` ou `Tarefa movida para Hoje e sincronizada com sua conta.`. | Continuar usando; recarregar ou abrir em outro aparelho mostra o mesmo quadro. |
| Sair | `success` | Sessão encerrada, tela do quadro limpa imediatamente e retorno para **Entrar** com `Você saiu com segurança.`. Nenhuma tarefa fica visível. | Entrar novamente ou com outra conta. Fechar o navegador sem clicar em Sair mantém a sessão. |
| Importação | `loading` | `Importando tarefas locais` com barra de progresso, `Não feche esta aba.` e botão ocupado `Importando tarefas...`; cópia local intacta. | Aguardar; segue para sucesso ou erro. |
| Importação | `empty` | Sem tarefas locais antigas: a oferta não aparece e o app vai direto ao quadro da conta. Referência: `Nenhuma tarefa local encontrada` + `Continuar para o quadro`. | Seguir para o quadro vazio ou com tarefas da conta. |
| Importação | `error` | Banner `Não foi possível importar as tarefas antigas. Nada foi apagado.` + `Tentar novamente` e `Agora não`; texto `As tarefas antigas continuam salvas neste navegador...`. | Tentar novamente ou seguir sem importar; nenhuma tarefa local é apagada. |
| Importação | `success` | Banner `5 tarefas importadas e sincronizadas com sua conta.` + resumo por coluna + `Ver meu quadro`; cópia local removida somente após o sucesso e a oferta não aparece de novo naquele navegador. | Abrir o quadro com as tarefas importadas. |

### 5. Navegação e pontos de saída

- **Entrada (de onde vem):** abrir a página do app em qualquer navegador/aparelho.
  - Sem sessão salva → **Entrar** (rota inicial), com link para **Criar conta**.
  - Com sessão salva e válida → **Quadro** da conta (após `loading`).
  - Com sessão inválida/expirada → **Entrar** com mensagem neutra, sem exibir dados da conta anterior.
- **Fluxo de autenticação:** `Entrar` ↔ `Criar conta` por links no rodapé do cartão; sucesso em qualquer um abre o **Quadro** da conta.
- **Fluxo do quadro:** conta nova → quadro vazio (`empty`); se existirem tarefas locais antigas → oferta de importação → quadro após `Importar para minha conta` ou `Agora não`.
- **Saída principal:** botão `Sair` no cabeçalho do quadro, sempre visível; encerra a sessão e volta para **Entrar** sem confirmação extra. Não há rota de perfil, configurações ou compartilhamento nesta fatia.
- **Saída secundária / cancelar:** `Agora não` ou `Tentar novamente` → `Agora não` fecham a oferta de importação sem apagar as tarefas locais; `Ir para Entrar` leva do erro de e-mail já cadastrado para o login; `Tentar novamente` em erro de servidor repete a ação sem sair da tela.
- **Sessão e isolamento:** a sessão persiste ao fechar/reabrir o navegador até `Sair`. Ao sair ou trocar de conta, os dados da conta anterior não podem aparecer nem por um instante; o quadro seguinte carrega com `loading`. Cada conta vê e altera apenas o próprio quadro, sincronizado pelo servidor em qualquer aparelho.

### Notas de comportamento para implementação (skeleton)

- **Sem modo visitante:** sem sessão válida, nenhuma coluna, card ou tarefa local pode ser exibida na tela de login/cadastro.
- **Contas isoladas:** o isolamento é por conta no servidor; nunca usar apenas o nome/e-mail como chave local. Ao trocar de pessoa, limpar o estado do quadro em memória antes de carregar o novo.
- **Sessão:** guardar a sessão de forma que fechar e reabrir o navegador mantenha a pessoa conectada; ao clicar em Sair, invalidar a sessão e limpar a tela imediatamente (sem aguardar resposta do servidor para esconder os dados). Quando o Pomodoro existir, ele também deverá parar ao sair (fora desta fatia).
- **Importação:** a oferta só aparece se existirem tarefas locais antigas da Fatia 0 no navegador; nunca importar automaticamente. `Importar para minha conta` soma as tarefas à conta preservando as colunas; remover a cópia local somente após sucesso confirmado. `Agora não` e qualquer erro mantêm a cópia local intacta.
- **Sincronização:** criar ou mover tarefa confirma com o servidor; em falha, reverter a UI ao último estado salvo e manter a mensagem de erro com `Tentar novamente`. O quadro deve refletir a mesma conta ao recarregar ou abrir em outro dispositivo.
- **Feedback e recuperação:** todo erro tem mensagem clara, campo/botão correspondente e uma saída; nunca revelar se um e-mail existe ao errar a senha.
- **Acessibilidade mínima do skeleton:** labels explícitos em todos os campos e botões, foco visível, mensagens de erro textuais associadas aos campos (não dependem só de cor), foco no primeiro campo pendente ao enviar com erro, botões com área de toque confortável, `Sair` sempre alcançável por teclado e menu/foco preservados.
- **Tema:** nenhum seletor ou token de tema final nesta fatia; a preferência de tema por conta fica registrada como conceito de produto para o futuro `design:polish`.
- **Layout:** wireframes em 1280px; layout compacto/responsividade fina fica para `design:polish` (sem bloquear o skeleton).

### Checklist de saída do skeleton (DoR do Designer)

- [x] Os 5 blocos acima preenchidos (escopo, wireframe, campos/ações, 4 estados, navegação).
- [x] Nenhuma tela/fluxo fora da fatia atual.
- [x] Nenhum requisito de estética fina, referência visual final, tema ou token final bloqueando o skeleton; `impeccable` não aplicada nesta etapa.
- [x] Pranchas `00`–`03` da Fatia 0 preservadas; novas pranchas `04`–`11` adicionadas em `Telas e Fluxos` no mesmo arquivo Penpot `kanban`.
- [x] PNGs da Fatia 1 exportados com nomes distintos em `exports/` e enviados ao PO para validação com o usuário.

---

## Parte 2 — Polish Incremental (`design:polish`)

> **Pendente.** Preenchido em uma Issue Pai própria ou fatia de polish, depois que a fatia funcional está aprovada/mergeada. Não bloqueia o merge da funcionalidade; é exigido para o MVP concluído. A skill `impeccable`, as referências visuais da tela de login, o Design System completo e os temas claro/escuro finais serão aplicados exclusivamente nesta etapa.

### Design System e Tokens

- **Status:** não iniciado (a página **Design System** contém apenas as primitivas v0 do wireframe e o conjunto provisório `kanban-wireframe-v0`, reutilizado pelas Fatias 1 e 2 sem sobrescrever as pranchas 00–03 nem criar tokens finais).
- **Escopo previsto:** referências visuais da tela de login enviadas pelo usuário, tokens finais (cores, tipografia, espaçamento, raios, sombras), temas claro e escuro (preferência acompanhando a conta), componentes completos e estados visuais finais.

### Responsividade e Dispositivos (visual final)

- **Status:** pendente para `design:polish`.

### Acessibilidade (visual final)

- **Status:** pendente para `design:polish` (o skeleton já cobre o mínimo descrito na Parte 1).

## Aprovação Visual

| Rodada | Data | Modo (`skeleton`/`polish`) | O que mudou | OK do usuário (via PO) |
| :--- | :--- | :--- | :--- | :--- |
| 1 | 2026-12-19 | `design:skeleton` | Spec v0 da Fatia 0 (quadro vazio, quadro com tarefas/mover, 4 estados, mapa de fluxo e primitivas v0 no Penpot) | [x] Aprovado (implementação em `dev`; validação final na Issue #1) |
| 2 | 2026-12-19 | `design:skeleton` | Spec v0 da Fatia 1: login, criar conta, quadro autenticado (nome/e-mail/Sair), importação opcional das tarefas locais, estados de autenticação/quadro/sessão/importação; pranchas 04–11 | [ ] Pendente |
| 3 | 2026-12-19 | `design:skeleton` | Spec v0 da Fatia 2: contador de foco em `Hoje` (0/3 a 3/3 e 5/3), bloqueio amigável por arraste/menu/corrida entre abas, liberação automática, importação acima do limite, 4 estados e referência mobile 390px; pranchas 12–18 | [ ] Pendente |
| 4 | — | `design:polish` | Referências de login, DS/tokens finais, temas, layout responsivo fino e `impeccable` | [ ] Pendente |

## Itens de Polish Sugeridos pelo QA (não bloqueantes)

| Data | Tela/Fluxo | Sugestão | Vai para o roadmap? |
| :--- | :--- | :--- | :--- |
| — | — | — | — |
