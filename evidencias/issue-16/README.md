# Evidências — Issue #16 (Criar telas de acesso e controlar sessão)

Branch da entrega: `feature/issue-16-auth-session` (PR #22 para `dev`, `Closes #16`).
Modo: `design:skeleton` (sem polish, sem temas finais).
Revisão do Tech Lead aplicada no commit `7d565aa`: após autenticar, o app **não monta o quadro local da Fatia 0** e não anuncia sincronização; mostra cabeçalho + estado neutro, preservando intactos os dados antigos de `kanban.board.v1`.

## O que foi validado

- **Abertura:** enquanto `GET /api/auth/session` não responde, só aparece `Verificando sua sessão` com os textos da Spec v0; nenhum formulário, coluna ou tarefa local aparece. Sem sessão (401), abre **Entrar** e ignora `kanban.board.v1` antigo (tarefa local não visível, chave preservada).
- **Entrar:** validação inline de e-mail obrigatório/formato e senha obrigatória, foco no primeiro campo pendente, sem chamada ao servidor quando inválido. `401 INVALID_CREDENTIALS` mostra a mensagem única da Spec, mantém o e-mail, limpa a senha e foca a senha. Falha 503/429/rede mostra banner com `Tentar novamente`, preserva os campos e foca o botão; o retry envia os mesmos dados. Envio duplicado fica bloqueado (botão e campos desabilitados, uma única requisição). Sucesso exibe `Tudo certo! Abrindo seu quadro...` antes de abrir o estado autenticado.
- **Criar conta:** valida nome, e-mail e senha (15–128 pontos de código, sem trim), com erros inline, `aria-invalid`/`aria-describedby` e foco no campo pendente. `409 EMAIL_IN_USE` mostra o banner da Spec com `Ir para Entrar`, preserva nome e e-mail, limpa a senha e leva o e-mail ao login. Conta nova abre o estado autenticado neutro com o cabeçalho da conta.
- **Cabeçalho autenticado:** marca, título, subtítulo `Seu quadro pessoal`, indicador de sessão, **nome** e **e-mail** com 5 px de espaçamento entre as linhas e alinhados à mesma borda esquerda, além de `Sair` com alvo de 48 px de altura. Sem texto de sincronização.
- **Estado autenticado neutro (até a #17):** exibe `Seu quadro pessoal` e `O quadro da sua conta ainda não está disponível nesta versão. Nenhuma tarefa salva neste navegador foi carregada ou alterada.`; não há colunas, formulário de tarefa, cards nem leitura/gravação de `kanban.board.v1`.
- **Dados antigos e troca A → sair → B:** com tarefas legadas em `kanban.board.v1`, entrar como Ana, sair e entrar como Bruno não exibe o texto antigo nem dados da Ana, não cria colunas/formulário e mantém a string original do storage, com 0 leituras e 0 gravações da chave do quadro (unitário e E2E).
- **Sessão persistente:** cookie `HttpOnly; SameSite=Lax; Path=/` com `Max-Age=31536000`; recarregar e reabrir em um novo contexto com o `storageState` mantém a conta no estado autenticado, sem passar pelo login e sem montar o quadro local.
- **Sair online:** o estado autenticado some imediatamente, a marca `kanban.auth.logout-pending` é gravada antes do 204, o formulário fica desabilitado com `Encerrando sua sessão...` e nenhum dado da conta aparece; após 204 a marca é removida, `Você saiu com segurança.` aparece, o login é liberado e a sessão é revogada no servidor.
- **Saída offline:** falha de rede ou 503 mantém a tela de Entrar limpa e bloqueada, a marca pendente e o alerta com `Tentar novamente`. Recarregar com a marca pendente não chama `GET /api/auth/session` nem restaura a sessão, mesmo com a sessão ainda válida no servidor. Retry com nova falha continua bloqueado; o 204 limpa a marca, libera o login e revoga a sessão.
- **Múltiplas abas:** `BroadcastChannel` + evento `storage` avisam a outra aba ao clicar em Sair: ela limpa o estado na hora, bloqueia o login e mostra `Encerrando sua sessão...`; após o 204 recebe `Você saiu com segurança.` e libera o formulário. Ao entrar em outra conta, a aba restante revalida, mostra `Bruno Lima`/`bruno@exemplo.com` e não exibe nome, e-mail ou dados de `Ana Souza`.
- **Revalidação e respostas tardias:** ao voltar à aba (`visibilitychange`/`focus`), uma falha 503 mantém a sessão autenticada, e um 401 limpa os dados e volta para **Entrar** com `Sua sessão terminou. Entre novamente.` (aviso neutro). Resposta tardia de revalidação depois de clicar em Sair é ignorada pela geração de sessão; o estado não volta e a saída só termina no 204.
- **Responsividade básica:** em 390×844, login, cadastro e estado autenticado sem overflow horizontal; campos, botões principais e `Sair` com 48 px de altura.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.log` | Saída de lint, format:check, typecheck, Vitest (67/67), build, Playwright E2E (30/30) e `scripts/check.sh`, todos com exit 0. |
| `versions.log` | Versões de Node, npm e Biome usadas. |
| `browser-check.json` | Resultados objetivos no Chromium da correção: estado neutro, ausência de quadro/formulário, storage preservado com 0 leituras/gravações, troca A → sair → B sem dados de A, alturas e mobile. |
| `01-sessao-loading.png` | Verificação de sessão sem login nem quadro. |
| `02-login-vazio.png` | Tela Entrar inicial (empty). |
| `03-login-validacao.png` | Erros inline de campos obrigatórios com foco no e-mail. |
| `04-login-credenciais-invalidas.png` | Banner único de credenciais incorretas, e-mail preservado e foco na senha. |
| `05-login-erro-servidor.png` | Falha de servidor com `Tentar novamente` e campos preservados. |
| `06-criar-conta-vazio.png` | Tela Criar conta inicial. |
| `07-criar-conta-validacao.png` | Erros inline de nome, e-mail e senha. |
| `08-criar-conta-email-em-uso.png` | Banner de e-mail já cadastrado com `Ir para Entrar`. |
| `09-login-enviando.png` | Envio bloqueado enquanto carrega (campos e botão desabilitados). |
| `10-login-sucesso.png` | Mensagem `Tudo certo! Abrindo seu quadro...`. |
| `12-sair-pendente.png` | Estado limpo imediatamente, login bloqueado e `Encerrando sua sessão...`. |
| `13-sair-sucesso.png` | Retorno para Entrar com `Você saiu com segurança.`. |
| `14-sair-offline.png` | Falha de rede ao sair: alerta, `Tentar novamente` e formulário bloqueado. |
| `15-outra-aba-sair.png` | Outra aba limpa o estado e bloqueia o login durante a saída. |
| `17-sessao-expirada.png` | Revalidação 401: Entrar com aviso neutro e nenhum dado da conta. |
| `19-mobile-login.png` | Entrar em 390×844. |
| `20-mobile-criar-conta.png` | Criar conta em 390×844. |
| `21-estado-autenticado-neutro.png` | Cabeçalho com nome/e-mail espaçados e `Sair`, subtítulo `Seu quadro pessoal` e estado neutro sem quadro, com dados legados preservados. |
| `22-troca-a-b-bruno.png` | Após A → sair → B: cabeçalho de Bruno, sem dados de Ana, sem tarefa legada e sem quadro local. |
| `23-mobile-estado-autenticado.png` | Estado autenticado neutro em 390×844 sem overflow. |

## Escopo e observações

- A API real tem PostgreSQL e não havia banco disponível neste ambiente de desenvolvimento; os testes E2E e as capturas usam a mesma API de autenticação simulada por rota do Playwright (`e2e/helpers/mockAuthApi.ts`), com os contratos de `/api/auth/register`, `/login`, `/session` e `/logout` conferidos contra `server/auth/routes.ts` e `docs/03-architecture.md`. A validação com API + PostgreSQL real fica para o QA.
- Os testes E2E do quadro local da Fatia 0 continuam existindo e passando (16 cenários) por meio da página de teste isolada `e2e/harness/board.html`; o app principal (`/`) não monta `Board` após autenticar até a #17. A oferta de importação é a #18.
- `server/` não foi alterado; nenhuma nova dependência; sem `impeccable`, sem tokens/temas finais.
