#!/usr/bin/env bash
# Lance chaque scène de test en headless et échoue si une erreur/warning apparaît
# ou si la scène n'affiche pas sa ligne "OK". Usage : tests/run_tests.sh [chemin_godot]
set -u
GODOT="${1:-godot}"
cd "$(dirname "$0")/.."
"$GODOT" --headless --path . --import >/dev/null 2>&1
status=0
for scene in tests/test_*.tscn; do
	log=$("$GODOT" --headless --path . --fixed-fps 60 --quit-after 150000 "res://$scene" 2>&1)
	if echo "$log" | grep -qE "SCRIPT ERROR|ERROR:|WARNING:|Parse Error" || ! echo "$log" | grep -qE "\] .* OK$"; then
		echo "ÉCHEC $scene"; echo "$log"; status=1
	else
		echo "OK    $scene"
	fi
done
exit $status
