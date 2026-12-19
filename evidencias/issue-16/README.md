# Evidências — Issue #16 (Criar telas de acesso e controlar sessão)

Branch da entrega: `feature/issue-16-auth-session` (PR para `dev`, `Closes #16`).
Modo: `design:skeleton` (sem polish, sem temas finais).

## O que foi validado

- **Abertura:** enquanto `GET /api/auth/session` não responde, só aparece `Verificando sua sessão` com os textos da Spec v0; nenhum formulário, coluna ou tarefa local aparece. Sem sessão (401), abre **Entrar** e ignora `kanban.board.v1` antigo (tarefa local não visível, chave preservada).
- **Entrar:** validação inline de e-mail obrigatório/formato e senha obrigatória, foco no primeiro campo pendente, sem chamada ao servidor quando inválido. `401 INVALID_CREDENTIALS` mostra a mensagem única da Spec, mantém o e-mail, limpa a senha e foca a senha. Falha 503/429/rede mostra banner com `Tentar novamente`, preserva os campos e foca o botão; o retry envia os mesmos dados. Envio duplicado fica bloqueado (botão e campos desabilitados, uma única requisição). Sucesso exibe `Tudo certo! Abrindo seu quadro...` antes de montar o quadro.
- **Criar conta:** valida nome, e-mail e senha (15–128 pontos de código, sem trim), com erros inline, `aria-invalid`/`aria-describedby` e foco no campo pendente. `409 EMAIL_IN_USE` mostra o banner da Spec com `Ir para Entrar`, preserva nome e e-mail, limpa a senha e leva o e-mail ao login. Conta nova abre o quadro vazio com as 4 colunas e cabeçalho autenticado.
- **Cabeçalho autenticado:** marca, título, subtítulo `Seu quadro pessoal · sincronizado em qualquer aparelho`, indicador de sessão, **nome** e **e-mail** com 5 px de espaçamento entre as linhas e alinhados à mesma borda esquerda, além de `Sair` com alvo de 48 px de altura.
- **Sessão persistente:** cookie `HttpOnly; SameSite=Lax; Path=/` com `Max-Age=31536000`; recarregar e reabrir em um novo contexto com o `storageState` mantém a conta no quadro, sem passar pelo login.
- **Sair online:** o quadro some imediatamente, a marca `kanban.auth.logout-pending` é gravada antes do 204, o formulário fica desabilitado com `Encerrando sua sessão...` e nenhum dado da conta aparece; após 204 a marca é removida, `Você saiu com segurança.` aparece, o login é liberado e a sessão é revogada no servidor.
- **Saída offline:** falha de rede ou 503 mantém a tela de Entrar limpa e bloqueada, a marca pendente e o alerta com `Tentar novamente`. Recarregar com a marca pendente não chama `GET /api/auth/session` nem restaura o quadro, mesmo com a sessão ainda válida no servidor. Retry com nova falha continua bloqueado; o 204 limpa a marca, libera o login e revoga a sessão.
- **Múltiplas abas:** `BroadcastChannel` + evento `storage` avisam a outra aba ao clicar em Sair: ela limpa o quadro na hora, bloqueia o login e mostra `Encerrando sua sessão...`; após o 204 recebe `Você saiu com segurança.` e libera o formulário. Ao entrar em outra conta, a aba restante revalida, remonta o quadro com `Bruno Lima`/`bruno@exemplo.com` e não exibe nome, e-mail ou dados de `Ana Souza`.
- **Revalidação e respostas tardias:** ao voltar à aba (`visibilitychange`/`focus`), uma falha 503 mantém o quadro, e um 401 limpa os dados e volta para **Entrar** com `Sua sessão terminou. Entre novamente.` (aviso neutro). Resposta tardia de revalidação depois de clicar em Sair é ignorada pela geração de sessão; o quadro não volta e a saída só termina no 204.
- **Responsividade básica:** em 390×844, login, cadastro e quadro sem overflow horizontal; campos e botões principais com 48 px de altura.

## Artefatos

| Arquivo | Conteúdo |
| :--- | :--- |
| `checks.log` | Saída de lint, format:check, typecheck, Vitest (65/65), build, Playwright E2E (29/29) e `scripts/check.sh`, todos com exit 0. |
| `versions.log` | Versões de Node, npm e Biome usadas. |
| `browser-check.json` | Resultados objetivos no Chromium (focos, campos preservados, espaçamento do cabeçalho, marca de saída pendente, múltiplas abas, resposta tardia, 401, overflow e alturas). |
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
| `11-quadro-autenticado.png` | Cabeçalho com nome/e-mail espaçados, `Sair` e quadro vazio com 4 colunas. |
| `12-sair-pendente.png` | Quadro limpo imediatamente, login bloqueado e `Encerrando sua sessão...`. |
| `13-sair-sucesso.png` | Retorno para Entrar com `Você saiu com segurança.`. |
| `14-sair-offline.png` | Falha de rede ao sair: alerta, `Tentar novamente` e formulário bloqueado. |
| `15-outra-aba-sair.png` | Outra aba limpa o quadro e bloqueia o login durante a saída. |
| `16-outra-aba-bruno.png` | Outra aba já na conta de Bruno, sem dados da Ana. |
| `17-sessao-expirada.png` | Revalidação 401: Entrar com aviso neutro e nenhum dado da conta. |
| `18-mobile-quadro.png` | Quadro autenticado em 390×844 sem overflow. |
| `19-mobile-login.png` | Entrar em 390×844. |
| `20-mobile-criar-conta.png` | Criar conta em 390×844. |

## Escopo e observações

- A API real tem PostgreSQL e não havia banco disponível neste ambiente de desenvolvimento; os testes E2E e as capturas usam a mesma API de autenticação simulada por rota do Playwright (`e2e/helpers/mockAuthApi.ts`), com os contratos de `/api/auth/register`, `/login`, `/session` e `/logout` conferidos contra `server/auth/routes.ts` e `docs/03-architecture.md`. A validação com API + PostgreSQL real fica para o QA.
- Depois de autenticado, o quadro ainda usa a persistência local da Fatia 0 (escopo da #16; a integração com a API é a #17 e a oferta de importação é a #18). A Fatia 1 não teve `server/` alterado.
- Sem `impeccable`, sem tokens/temas finais e sem novas dependências.
