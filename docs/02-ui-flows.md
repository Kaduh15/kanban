# 02 — Fluxos de UI, Spec v0 (`design:skeleton`) e Polish (`design:polish`)

> Preenchido pelo **Designer** (`role:designer`) e validado pelo **PO** com o usuário. Documento vivo, escopado à **fatia atual**; o Design System e os Tokens evoluem sob demanda nas etapas de polish.

- **Issue Pai:** #
- **Fatia atual:** #
- **Modo de design da fatia:** `design:skeleton` | `não se aplica`
- **Arquivo no Penpot (quando houver UI):**
- **Página de Design System (polish):**
- **Página de Tokens (polish):**

---

## Parte 1 — Spec v0 (`design:skeleton`) da Fatia Atual

> Gate rápido para destravar o Tech Lead e os Devs. **Sem** paleta final, tokens completos, sombras, animações ou Design System completo. Se a fatia não tiver UI, marque “não se aplica” e explique em uma linha.

### 1. Escopo travado na fatia

- **Telas/fluxos incluídos:**
  - `<nome da tela/rota>` — `<objetivo em 1 linha>`
- **Fora do escopo (não desenhar aqui):**
  - `<itens de polish ou fatias futuras>`

### 2. Wireframe estrutural em blocos

- **Tela principal (`<rota>`):**
  - `[Header]` — `<título / ação secundária>`
  - `[Área principal]` — `<lista | card | formulário>`
  - `[Ação primária]` — `<botão principal>`
- **Link/imagem do wireframe no Penpot:** `<link ou imagem anexada na Issue Pai>`

### 3. Campos e ações explícitos (contrato de dados)

| Elemento | Tipo | Obrigatório | Ação / Comportamento |
| :--- | :--- | :--- | :--- |
| `<campo_1>` | `string` / `number` / `date` | `sim` / `não` | `<validação e envio>` |
| `<botao_acao>` | `button` | `sim` | `<ex.: envia e atualiza lista>` |

### 4. Os 4 estados essenciais

- **Loading:** `<ex.: skeleton simples na lista / botão desabilitado>`
- **Empty:** `<ex.: mensagem curta + CTA para criar o primeiro registro>`
- **Error:** `<ex.: banner de erro da API ou mensagem inline no campo>`
- **Success:** `<ex.: registro aparece na lista / confirmação curta>`

### 5. Navegação e pontos de saída

- **Entrada (de onde vem):** `<rota ou ação que abre a tela>`
- **Saída principal:** `<redirecionamento, modal fechado ou atualização in-place>`
- **Saída secundária / cancelar:** `<rota de retorno ou descarte>`

### Checklist de saída do skeleton (DoR do Designer)

- [ ] Os 5 blocos acima preenchidos (ou dispensa justificada se não houver UI).
- [ ] Nenhuma tela/fluxo fora da fatia atual.
- [ ] Nenhum requisito de estética fina/tokens finais bloqueando o skeleton.
- [ ] Link do Spec v0/Issue Pai enviado ao PO para validação com o usuário.

---

## Parte 2 — Polish Incremental (`design:polish`)

> Preenchido em uma Issue Pai própria ou fatia de polish, depois que a fatia funcional está aprovada/mergeada. Não bloqueia o merge da funcionalidade; é exigido para o MVP concluído.

### Design System e Tokens

#### Cores

| Token | Valor | Uso |
| :--- | :--- | :--- |
| `color.primary` | | |
| `color.surface` | | |
| `color.text` | | |
| `color.danger` | | |

#### Tipografia

| Token | Fonte | Tamanho | Peso | Uso |
| :--- | :--- | :--- | :--- | :--- |
| `font.heading` | | | | |
| `font.body` | | | | |

#### Espaçamento, raio e sombras

- 

#### Componentes reutilizáveis

| Componente | Variantes | Estados | Observações |
| :--- | :--- | :--- | :--- |
| Button | primary, secondary, ghost | default, hover, focus, disabled, loading | |
| Input | | default, focus, error, disabled | |

### Telas e Fluxos — Aplicação do Polish

#### Tela 1 — <nome>

- **Objetivo:**
- **Link no Penpot:**
- **Layout / hierarquia visual:**
- **Componentes e tokens usados:**
- **Ações e navegação:**
- **Estados (`loading`/`empty`/`error`/`success`) com visual final:**
- **Validações e mensagens de erro:**
- **Sub-issue(s) de polish (`design:polish`):** #

### Responsividade e Dispositivos (visual final)

- Prioridade: mobile-first | desktop-first
- Breakpoints:
- Comportamento em telas pequenas:

### Acessibilidade (visual final)

- Contraste:
- Foco visível:
- Navegação por teclado:
- Labels e textos alternativos:

## Aprovação Visual

| Rodada | Data | Modo (`skeleton`/`polish`) | O que mudou | OK do usuário (via PO) |
| :--- | :--- | :--- | :--- | :--- |
| 1 | | `design:skeleton` | | [ ] |
| 2 | | `design:polish` | | [ ] |

## Itens de Polish Sugeridos pelo QA (não bloqueantes)

| Data | Tela/Fluxo | Sugestão | Vai para o roadmap? |
| :--- | :--- | :--- | :--- |
| | | | |
