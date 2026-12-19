# 02 — Fluxos de UI, Spec v0 (`design:skeleton`) e Polish (`design:polish`)

> Preenchido pelo **Designer** (`role:designer`) e validado pelo **PO** com o usuário. Documento vivo, escopado à **fatia atual**; o Design System e os Tokens evoluem sob demanda nas etapas de polish.

- **Issue Pai (fatia atual):** #7 — Fatia 1 — Contas isoladas, login e persistência em servidor
- **Fatia atual:** Fatia 1
- **Modo de design da fatia:** `design:skeleton`
- **Arquivo no Penpot:** [kanban](https://penpot-penpot-ea77c5-132-226-157-144.sslip.io/#/workspace?team-id=849747d9-4a1d-80ab-8009-1718ef472f56&project-id=849747d9-4a1d-80ab-8009-1f141014f70f&file-id=849747d9-4a1d-80ab-8009-1f14228ad1cf&page-id=849747d9-4a1d-80ab-8009-1f14228ad1d0) (página **Telas e Fluxos**)
- **Página de Design System (v0 mínimo):** [Design System](https://penpot-penpot-ea77c5-132-226-157-144.sslip.io/#/workspace?team-id=849747d9-4a1d-80ab-8009-1718ef472f56&project-id=849747d9-4a1d-80ab-8009-1f141014f70f&file-id=849747d9-4a1d-80ab-8009-1f14228ad1cf&page-id=9c0e7806-de38-8013-8009-1f1605d954ef)
- **Status do Spec v0:** aguardando validação do PO com o usuário.
- **Data:** 2026-12-19

> **Preservação:** as pranchas `00`–`03` e o Spec v0 da Fatia 0 continuam intactos no Penpot e no [Apêndice A](#apêndice-a--spec-v0-da-fatia-0-walking-skeleton-preservado). As pranchas da Fatia 1 foram adicionadas com nomes próprios (`04`–`11`) e reutilizam os tokens provisórios `kanban-wireframe-v0` / `DS v0 - Primitivas do wireframe`.

---

## Parte 1 — Spec v0 (`design:skeleton`) da Fatia Atual (Fatia 1)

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

## Parte 2 — Polish Incremental (`design:polish`)

> **Pendente.** Preenchido em uma Issue Pai própria ou fatia de polish, depois que a fatia funcional está aprovada/mergeada. Não bloqueia o merge da funcionalidade; é exigido para o MVP concluído. A skill `impeccable`, as referências visuais da tela de login, o Design System completo e os temas claro/escuro finais serão aplicados exclusivamente nesta etapa.

### Design System e Tokens

- **Status:** não iniciado (a página **Design System** contém apenas as primitivas v0 do wireframe e o conjunto provisório `kanban-wireframe-v0`, reutilizado pela Fatia 1 sem sobrescrever as pranchas 00–03).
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
| 3 | — | `design:polish` | Referências de login, DS/tokens finais, temas e `impeccable` | [ ] Pendente |

## Itens de Polish Sugeridos pelo QA (não bloqueantes)

| Data | Tela/Fluxo | Sugestão | Vai para o roadmap? |
| :--- | :--- | :--- | :--- |
| — | — | — | — |
