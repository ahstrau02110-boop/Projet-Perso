#!/usr/bin/env bash
# Lance la validation des données puis les tests GUT en headless.
# Usage : tools/run_tests.sh [filtre_de_test]
set -euo pipefail
cd "$(dirname "$0")/.."
GODOT="${GODOT:-godot}"

echo "== Import des ressources =="
"$GODOT" --headless --path . --import >/dev/null 2>&1 || true

echo "== Validation des données =="
"$GODOT" --headless --path . -s tools/validate_data.gd

echo "== Tests GUT =="
EXTRA=()
if [[ $# -gt 0 ]]; then EXTRA+=("-gselect=$1"); fi
"$GODOT" --headless --path . -s addons/gut/gut_cmdln.gd -gconfig=.gutconfig.json "${EXTRA[@]}"
