#!/usr/bin/env bash
# Validação local do template. Usada também pelo CI.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

fail=0

required_files=(
  "AGENTS.md"
  "README.md"
  ".gitignore"
  ".editorconfig"
  ".env.example"
  "docs/00-kickoff-checklist.md"
  "docs/01-mvp-scope.md"
  "docs/02-ui-flows.md"
  "docs/03-architecture.md"
  "docs/adr/0000-template.md"
  ".github/PULL_REQUEST_TEMPLATE.md"
  ".github/ISSUE_TEMPLATE/config.yml"
  ".github/ISSUE_TEMPLATE/01-po-parent-story.yml"
  ".github/ISSUE_TEMPLATE/02-tech-lead-subissue.yml"
  ".github/ISSUE_TEMPLATE/03-qa-bug-report.yml"
  ".github/workflows/project-sync.yml"
  ".github/workflows/ci.yml"
  "scripts/bootstrap-github.sh"
  "scripts/check.sh"
  "openbot/README.md"
)

for agent in po designer tech-lead dev-back dev-front qa; do
  required_files+=("openbot/agents/$agent/AGENTS.md" "openbot/agents/$agent/profile.md")
done

echo "→ Verificando arquivos obrigatórios..."
for file in "${required_files[@]}"; do
  if [[ ! -f "$file" ]]; then
    echo "  FALTA: $file" >&2
    fail=1
  fi
done

echo "→ Verificando sintaxe dos scripts..."
for script in scripts/*.sh; do
  if ! bash -n "$script"; then
    echo "  ERRO de sintaxe: $script" >&2
    fail=1
  fi
done

if [[ ! -x scripts/bootstrap-github.sh ]]; then
  echo "  ERRO: scripts/bootstrap-github.sh precisa ser executável." >&2
  fail=1
fi

echo "→ Verificando YAMLs..."
yaml_files=(
  ".github/ISSUE_TEMPLATE/config.yml"
  ".github/ISSUE_TEMPLATE/01-po-parent-story.yml"
  ".github/ISSUE_TEMPLATE/02-tech-lead-subissue.yml"
  ".github/ISSUE_TEMPLATE/03-qa-bug-report.yml"
  ".github/workflows/project-sync.yml"
  ".github/workflows/ci.yml"
)

if python3 -c 'import yaml' >/dev/null 2>&1; then
  python3 - "${yaml_files[@]}" <<'PY'
import sys
import yaml

failed = False
for path in sys.argv[1:]:
    try:
        with open(path, encoding="utf-8") as handle:
            yaml.safe_load(handle)
        print(f"  OK: {path}")
    except Exception as error:  # noqa: BLE001
        print(f"  ERRO: {path}: {error}", file=sys.stderr)
        failed = True
sys.exit(1 if failed else 0)
PY
  [[ $? -eq 0 ]] || fail=1
elif command -v npx >/dev/null 2>&1; then
  echo "  PyYAML ausente; usando npx js-yaml..."
  for yaml_file in "${yaml_files[@]}"; do
    if npx --yes js-yaml "$yaml_file" >/dev/null 2>&1; then
      echo "  OK: $yaml_file"
    else
      echo "  ERRO: $yaml_file" >&2
      fail=1
    fi
  done
else
  echo "  Aviso: sem PyYAML e sem npx; validação de YAML ignorada." >&2
fi

echo "→ Verificando ausência de referências específicas de projeto..."
if grep -RIn --exclude-dir=.git --exclude-dir=node_modules --exclude=check.sh "banana-teste" . >/dev/null 2>&1; then
  echo "  ERRO: referência a banana-teste encontrada." >&2
  fail=1
fi

if [[ "$fail" -ne 0 ]]; then
  echo "Falhou." >&2
  exit 1
fi

echo "Tudo certo."
