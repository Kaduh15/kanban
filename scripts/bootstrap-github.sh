#!/usr/bin/env bash
# Configura labels, Project v2 (colunas + view Kanban), secret/variável, branch dev e proteções.
# Uso: ./scripts/bootstrap-github.sh [--owner OWNER] [--repo REPO] [--project-title TITLE]
#                                   [--dry-run] [--allow-gh-token] [--no-secret] [--no-protect]
set -euo pipefail

OWNER=""
REPO=""
PROJECT_TITLE=""
DRY_RUN=0
SET_SECRET=1
PROTECT=1
ALLOW_GH_TOKEN=0

usage() {
  cat <<'EOF'
Uso: scripts/bootstrap-github.sh [opções]

Opções:
  --owner OWNER            Dono do repositório/Project (padrão: detectado via gh)
  --repo REPO              Nome do repositório (padrão: detectado via gh)
  --project-title TITLE    Título do Project v2 (padrão: "<repo> - Agent Team")
  --dry-run                Mostra o que seria feito, sem alterar nada
  --allow-gh-token         Permite usar o token do `gh auth` como PROJECT_TOKEN
                           (apenas se o token tiver o escopo `project`)
  --no-secret              Não grava o secret PROJECT_TOKEN
  --no-protect             Não tenta configurar proteção de branch
  -h, --help               Mostra esta ajuda

Token do Project:
  Por padrão, defina um token dedicado em PROJECT_TOKEN:
    PROJECT_TOKEN=<pat> ./scripts/bootstrap-github.sh --owner <owner> --repo <repo>

  PAT clássico: escopos `repo` e `project` (e `read:org` se o Project for de organização).
  GitHub App: token de instalação com Projects (read/write), Issues (read/write),
  Pull requests (read/write) e Contents (read).
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --owner) OWNER="${2:-}"; shift 2 ;;
    --repo) REPO="${2:-}"; shift 2 ;;
    --project-title) PROJECT_TITLE="${2:-}"; shift 2 ;;
    --dry-run) DRY_RUN=1; shift ;;
    --allow-gh-token) ALLOW_GH_TOKEN=1; shift ;;
    --no-secret) SET_SECRET=0; shift ;;
    --no-protect) PROTECT=0; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Opção desconhecida: $1" >&2; usage >&2; exit 2 ;;
  esac
done

command -v gh >/dev/null 2>&1 || { echo "Erro: GitHub CLI (gh) é obrigatório." >&2; exit 1; }
command -v jq >/dev/null 2>&1 || { echo "Erro: jq é obrigatório." >&2; exit 1; }

if [[ -z "$OWNER" || -z "$REPO" ]]; then
  detected="$(gh repo view --json nameWithOwner --jq '.nameWithOwner' 2>/dev/null || true)"
  if [[ -z "$detected" ]]; then
    echo "Erro: não foi possível detectar o repositório. Rode dentro do repo ou passe --owner/--repo." >&2
    exit 1
  fi
  OWNER="${OWNER:-${detected%%/*}}"
  REPO="${REPO:-${detected##*/}}"
fi

REPO_FULL="$OWNER/$REPO"
PROJECT_TITLE="${PROJECT_TITLE:-$REPO - Agent Team}"
DESIRED_STATUSES='["Backlog","Design","Arquitetura","Ready","In Progress","QA","Code Review","Em Correção","Aguardando Merge","Done"]'

owner_type="$(gh api "users/$OWNER" --jq '.type' 2>/dev/null || echo User)"
if [[ "$owner_type" == "Organization" ]]; then
  OWNER_ROOT="organization"
else
  OWNER_ROOT="user"
fi

echo "Repositório: $REPO_FULL"
echo "Project: $PROJECT_TITLE"
[[ "$DRY_RUN" == "1" ]] && echo "Modo: dry-run (nenhuma alteração será feita)"

if [[ "$DRY_RUN" == "0" ]]; then
  gh repo view "$REPO_FULL" --json nameWithOwner --jq '.nameWithOwner' >/dev/null
fi

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
graphql_call() {
  local query="$1"
  local variables_json="$2"
  local token="${3:-}"
  local payload
  payload="$(jq -cn --arg query "$query" --argjson variables "$variables_json" '{query: $query, variables: $variables}')"
  if [[ -n "$token" ]]; then
    printf '%s' "$payload" | GH_TOKEN="$token" gh api graphql --input -
  else
    printf '%s' "$payload" | gh api graphql --input -
  fi
}

validate_project_token() {
  local token="$1"

  if ! GH_TOKEN="$token" gh api "repos/$REPO_FULL" --jq '.full_name' >/dev/null 2>&1; then
    echo "  Erro: o PROJECT_TOKEN não consegue acessar o repositório $REPO_FULL." >&2
    return 1
  fi

  local headers scopes
  headers="$(GH_TOKEN="$token" gh api -i user 2>/dev/null || true)"
  scopes="$(printf '%s' "$headers" | tr -d '\r' | awk -F': ' 'tolower($1) == "x-oauth-scopes" { print $2; exit }')"
  if [[ -n "$scopes" ]]; then
    if ! grep -Ewq 'project' <<<"$scopes"; then
      echo "  Erro: o token clássico não tem o escopo 'project' (escopos atuais: $scopes)." >&2
      return 1
    fi
    if ! grep -Ewq 'repo|public_repo' <<<"$scopes"; then
      echo "  Erro: o token clássico não tem o escopo 'repo' (escopos atuais: $scopes)." >&2
      return 1
    fi
    echo "  Escopos do token clássico OK: $scopes"
  else
    echo "  Token não-clássico (fine-grained/GitHub App): confirme permissões de Projects (read/write), Issues (read/write) e Pull requests (read/write)."
  fi

  local query
  query="query(\$login: String!, \$number: Int!) { ${OWNER_ROOT}(login: \$login) { projectV2(number: \$number) { id } } }"
  if ! graphql_call "$query" "$(jq -cn --arg login "$OWNER" --argjson number "$project_number" '{login: $login, number: $number}')" "$token" >/dev/null 2>&1; then
    echo "  Erro: o PROJECT_TOKEN não consegue ler o Project #$project_number. Verifique a permissão de Projects (read/write)." >&2
    return 1
  fi
  echo "  PROJECT_TOKEN validado (acesso ao repo e ao Project #$project_number)."
}

# ---------------------------------------------------------------------------
# Labels
# ---------------------------------------------------------------------------
LABELS=(
  "status:backlog|6e7781|Backlog — PO refina escopo e critérios de aceite"
  "status:design|8250df|Design — Designer cria Spec v0 (design:skeleton) da fatia; polish depois"
  "status:architecture|0969da|Arquitetura — Tech Lead confirma decisões, define contrato da fatia e cria Sub-issues"
  "status:ready|1a7f37|Ready — Sub-issue pronta para o Dev puxar"
  "status:in-progress|fbca04|In Progress — Dev implementando"
  "status:qa|1d76db|QA — QA validando o PR"
  "status:review|5319e7|Code Review — Tech Lead revisando o PR"
  "status:changes-requested|d93f0b|Em Correção — Dev corrigindo apontamentos"
  "status:awaiting-merge|0e8a16|Aguardando Merge — PR aprovado aguardando merge do usuário"
  "status:done|0e8a16|Done — PR mergeado e issue fechada"
  "role:po|c5def5|Papel: PO"
  "role:designer|d4c5f9|Papel: Designer"
  "role:tech-lead|bfd4f2|Papel: Tech Lead"
  "role:backend|c2e0c6|Papel: Dev Back"
  "role:frontend|f9d0c4|Papel: Dev Front"
  "role:qa|fef2c0|Papel: QA"
  "design:skeleton|1f883d|Design skeleton — Spec v0/wireframe funcional, sem polish"
  "design:polish|a371f7|Design polish — tokens/Design System, responsividade final e fidelidade visual"
  "blocked|b60205|Bloqueado — aguardando decisão ou dependência"
  "escalate:tech-lead|e11d21|Escalonado para o Tech Lead"
  "qa-retry:1|f9d0c4|QA retry 1 — 1ª reprovação"
  "qa-retry:2|f9a8a0|QA retry 2 — 2ª reprovação"
)

echo "→ Configurando labels..."
for entry in "${LABELS[@]}"; do
  IFS='|' read -r name color description <<<"$entry"
  if [[ "$DRY_RUN" == "1" ]]; then
    echo "  [dry-run] label $name"
  else
    gh label create "$name" --repo "$REPO_FULL" --color "$color" --description "$description" --force >/dev/null
  fi
done

# ---------------------------------------------------------------------------
# Project v2
# ---------------------------------------------------------------------------
echo "→ Localizando/criando Project v2..."
projects_json="$(gh project list --owner "$OWNER" --limit 100 --format json)"
project_number="$(jq -r --arg title "$PROJECT_TITLE" '.projects[]? | select(.title == $title) | .number' <<<"$projects_json" | head -n1)"

if [[ -z "$project_number" ]]; then
  if [[ "$DRY_RUN" == "1" ]]; then
    echo "  [dry-run] criaria o Project \"$PROJECT_TITLE\""
    project_number="0"
  else
    project_number="$(gh project create --owner "$OWNER" --title "$PROJECT_TITLE" --format json --jq '.number')"
    echo "  Project criado: #$project_number"
  fi
else
  echo "  Project existente: #$project_number"
fi

if [[ "$DRY_RUN" == "0" && "$project_number" != "0" ]]; then
  echo "→ Configurando colunas do campo Status..."
  project_id="$(gh project view "$project_number" --owner "$OWNER" --format json --jq '.id')"
  status_field_json="$(gh project field-list "$project_number" --owner "$OWNER" --format json --jq '.fields[] | select(.name == "Status")')"
  if [[ -z "$status_field_json" || "$status_field_json" == "null" ]]; then
    echo "  Aviso: campo Status não encontrado no Project; configure as colunas manualmente." >&2
  else
    field_id="$(jq -r '.id' <<<"$status_field_json")"
    current_options="$(jq -c '.options // []' <<<"$status_field_json")"
    current_names="$(jq -c '[.[].name]' <<<"$current_options")"

    if [[ "$current_names" == "$DESIRED_STATUSES" ]]; then
      echo "  Colunas já estão no formato esperado."
    else
      desired_options="$(jq -cn '
        ["Backlog","Design","Arquitetura","Ready","In Progress","QA","Code Review","Em Correção","Aguardando Merge","Done"] as $names |
        ["GRAY","PURPLE","BLUE","GREEN","YELLOW","PINK","ORANGE","RED","GREEN","GRAY"] as $colors |
        [range(0; $names | length) as $i | {name: $names[$i], color: $colors[$i], description: ""}]
      ')"
      options_input="$(jq -cn --argjson current "$current_options" --argjson desired "$desired_options" '
        [$desired[] as $d |
          ([$current[] | select(.name == $d.name)][0] // null) as $match |
          {name: $d.name, color: $d.color, description: $d.description} + (if $match then {id: $match.id} else {} end)
        ]
      ')"
      mutation="$(cat <<'GQL'
mutation($fieldId: ID!, $options: [ProjectV2SingleSelectFieldOptionInput!]!) {
  updateProjectV2Field(input: { fieldId: $fieldId, singleSelectOptions: $options }) {
    projectV2Field {
      ... on ProjectV2SingleSelectField { id name options { id name } }
    }
  }
}
GQL
)"
      graphql_call "$mutation" "$(jq -cn --arg fieldId "$field_id" --argjson options "$options_input" '{fieldId: $fieldId, options: $options}')" >/dev/null
      echo "  Colunas atualizadas: Backlog, Design, Arquitetura, Ready, In Progress, QA, Code Review, Em Correção, Aguardando Merge, Done"
    fi
  fi

  echo "→ Garantindo view Kanban..."
  views_query="query(\$login: String!, \$number: Int!) {
    ${OWNER_ROOT}(login: \$login) {
      projectV2(number: \$number) {
        views(first: 20) { nodes { id name layout } }
      }
    }
  }"
  views_json="$(graphql_call "$views_query" "$(jq -cn --arg login "$OWNER" --argjson number "$project_number" '{login: $login, number: $number}')" \
    | jq -c --arg root "$OWNER_ROOT" '.data[$root].projectV2.views.nodes // []')"

  kanban_json="$(jq -c '[.[] | select(.name == "Kanban")][0] // empty' <<<"$views_json")"
  if [[ -n "$kanban_json" ]]; then
    kanban_id="$(jq -r '.id' <<<"$kanban_json")"
    if [[ "$(jq -r '.layout' <<<"$kanban_json")" == "BOARD_LAYOUT" ]]; then
      echo "  View Kanban já existe (BOARD_LAYOUT)."
    else
      update_view_mutation="$(cat <<'GQL'
mutation($viewId: ID!, $name: String!, $layout: ProjectV2ViewLayout!) {
  updateProjectV2View(input: { viewId: $viewId, name: $name, layout: $layout }) {
    projectV2View { id name layout }
  }
}
GQL
)"
      graphql_call "$update_view_mutation" "$(jq -cn --arg viewId "$kanban_id" '{viewId: $viewId, name: "Kanban", layout: "BOARD_LAYOUT"}')" >/dev/null
      echo "  View Kanban ajustada para BOARD_LAYOUT."
    fi
  else
    board_json="$(jq -c '[.[] | select(.layout == "BOARD_LAYOUT")][0] // empty' <<<"$views_json")"
    default_view_json="$(jq -c '
      if length == 1 then .[0]
      elif ([.[] | select(.name == "View 1")][0] // null) != null then ([.[] | select(.name == "View 1")][0])
      else empty end
    ' <<<"$views_json")"
    if [[ -n "$board_json" ]]; then
      board_id="$(jq -r '.id' <<<"$board_json")"
      update_view_mutation="$(cat <<'GQL'
mutation($viewId: ID!, $name: String!) {
  updateProjectV2View(input: { viewId: $viewId, name: $name }) {
    projectV2View { id name layout }
  }
}
GQL
)"
      graphql_call "$update_view_mutation" "$(jq -cn --arg viewId "$board_id" '{viewId: $viewId, name: "Kanban"}')" >/dev/null
      echo "  View de board existente renomeada para Kanban."
    elif [[ -n "$default_view_json" ]]; then
      default_view_id="$(jq -r '.id' <<<"$default_view_json")"
      update_view_mutation="$(cat <<'GQL'
mutation($viewId: ID!, $name: String!, $layout: ProjectV2ViewLayout!) {
  updateProjectV2View(input: { viewId: $viewId, name: $name, layout: $layout }) {
    projectV2View { id name layout }
  }
}
GQL
)"
      graphql_call "$update_view_mutation" "$(jq -cn --arg viewId "$default_view_id" '{viewId: $viewId, name: "Kanban", layout: "BOARD_LAYOUT"}')" >/dev/null
      echo "  View padrão convertida para Kanban (BOARD_LAYOUT)."
    else
      create_view_mutation="$(cat <<'GQL'
mutation($projectId: ID!, $name: String!) {
  createProjectV2View(input: { projectId: $projectId, name: $name, layout: BOARD_LAYOUT }) {
    projectV2View { id name layout }
  }
}
GQL
)"
      graphql_call "$create_view_mutation" "$(jq -cn --arg projectId "$project_id" '{projectId: $projectId, name: "Kanban"}')" >/dev/null
      echo "  View Kanban criada (BOARD_LAYOUT)."
    fi
  fi

  echo "→ Vinculando Project ao repositório..."
  gh project link "$project_number" --owner "$OWNER" --repo "$REPO_FULL" >/dev/null 2>&1 || true

  echo "→ Definindo variável PROJECT_NUMBER=$project_number..."
  gh variable set PROJECT_NUMBER --repo "$REPO_FULL" --body "$project_number" >/dev/null
else
  echo "  [dry-run] pularia ajuste de colunas, view Kanban, vínculo e variável PROJECT_NUMBER"
fi

# ---------------------------------------------------------------------------
# Secret PROJECT_TOKEN
# ---------------------------------------------------------------------------
if [[ "$SET_SECRET" == "1" ]]; then
  echo "→ Configurando secret PROJECT_TOKEN..."
  existing_secret="$(gh secret list --repo "$REPO_FULL" 2>/dev/null | awk '{print $1}' | grep -x 'PROJECT_TOKEN' || true)"

  if [[ -n "${PROJECT_TOKEN:-}" ]]; then
    if [[ "$DRY_RUN" == "1" ]]; then
      echo "  [dry-run] validaria e gravaria o secret PROJECT_TOKEN informado em PROJECT_TOKEN"
    else
      validate_project_token "$PROJECT_TOKEN"
      printf '%s' "$PROJECT_TOKEN" | gh secret set PROJECT_TOKEN --repo "$REPO_FULL" >/dev/null
      echo "  Secret PROJECT_TOKEN atualizado com o token informado."
    fi
  elif [[ -n "$existing_secret" ]]; then
    echo "  Secret PROJECT_TOKEN já existe; mantendo (defina PROJECT_TOKEN no ambiente para rotacionar)."
  elif [[ "$DRY_RUN" == "1" ]]; then
    if [[ "$ALLOW_GH_TOKEN" == "1" ]]; then
      echo "  [dry-run] usaria o token do gh (--allow-gh-token) após verificar o escopo project"
    else
      echo "  [dry-run] exigiria um PROJECT_TOKEN dedicado (ou --allow-gh-token)"
    fi
  elif [[ "$ALLOW_GH_TOKEN" == "1" ]]; then
    token="$(gh auth token 2>/dev/null || true)"
    if [[ -z "$token" ]]; then
      echo "  Erro: não foi possível obter o token do gh (gh auth token). Rode gh auth login." >&2
      exit 1
    fi
    validate_project_token "$token"
    printf '%s' "$token" | gh secret set PROJECT_TOKEN --repo "$REPO_FULL" >/dev/null
    echo "  Secret PROJECT_TOKEN gravado com o token do gh (--allow-gh-token)."
  else
    cat >&2 <<'EOF'
  Erro: defina um token dedicado em PROJECT_TOKEN ou passe --allow-gh-token.

  Como criar um PAT clássico dedicado:
    1. GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token.
    2. Escopos: repo, project (e read:org se o Project for de uma organização).
    3. Rode:
       PROJECT_TOKEN=<seu_pat> ./scripts/bootstrap-github.sh --owner <owner> --repo <repo>

  Alternativa para testes locais (usa o token do `gh auth`, que precisa ter o escopo `project`):
       ./scripts/bootstrap-github.sh --owner <owner> --repo <repo> --allow-gh-token
EOF
    exit 1
  fi
else
  echo "→ Secret PROJECT_TOKEN ignorado (--no-secret)."
fi

# ---------------------------------------------------------------------------
# Branch dev
# ---------------------------------------------------------------------------
echo "→ Garantindo branch dev..."
default_branch="$(gh repo view "$REPO_FULL" --json defaultBranchRef --jq '.defaultBranchRef.name' 2>/dev/null || true)"
default_branch="${default_branch:-main}"
if gh api "repos/$REPO_FULL/git/ref/heads/dev" >/dev/null 2>&1; then
  echo "  Branch dev já existe."
elif [[ "$DRY_RUN" == "1" ]]; then
  echo "  [dry-run] criaria a branch dev a partir de $default_branch"
else
  base_sha="$(gh api "repos/$REPO_FULL/git/ref/heads/$default_branch" --jq '.object.sha')"
  gh api -X POST "repos/$REPO_FULL/git/refs" -f ref="refs/heads/dev" -f sha="$base_sha" >/dev/null
  echo "  Branch dev criada a partir de $default_branch."
fi

# ---------------------------------------------------------------------------
# Proteção de branches (best effort; pode exigir plano compatível)
# ---------------------------------------------------------------------------
if [[ "$PROTECT" == "1" ]]; then
  echo "→ Tentando configurar proteção de branches (main e dev)..."
  for branch in "$default_branch" dev; do
    if [[ "$DRY_RUN" == "1" ]]; then
      echo "  [dry-run] protegeria $branch"
      continue
    fi
    protection_payload="$(jq -cn '{
      required_status_checks: {strict: false, contexts: ["validate"]},
      enforce_admins: false,
      required_pull_request_reviews: null,
      restrictions: null,
      required_linear_history: false,
      allow_force_pushes: false,
      allow_deletions: false
    }')"
    if printf '%s' "$protection_payload" | gh api -X PUT "repos/$REPO_FULL/branches/$branch/protection" \
      -H "Accept: application/vnd.github+json" --input - >/dev/null 2>&1; then
      echo "  Proteção aplicada em $branch."
    else
      echo "  Aviso: não foi possível proteger $branch (o plano do repositório pode não suportar). Configure manualmente se necessário." >&2
    fi
  done
else
  echo "→ Proteção de branches ignorada (--no-protect)."
fi

echo "Concluído."
