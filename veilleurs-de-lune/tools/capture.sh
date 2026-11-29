#!/usr/bin/env bash
# Capture d'écran du jeu sans écran physique (Xvfb + Vulkan logiciel lavapipe).
# Usage : tools/capture.sh sortie.png [WxH] [args DevTools…]   ex : tools/capture.sh /tmp/a.png 540x960 --tab=2
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$(realpath -m "$1")"; RES="${2:-540x960}"; shift; shift || true
[[ -f /opt/lavapipe/lvp_icd.json ]] && export VK_ICD_FILENAMES=/opt/lavapipe/lvp_icd.json && unset VK_DRIVER_FILES || true
timeout 90 xvfb-run -a -s "-screen 0 1440x2560x24" "${GODOT:-godot}" --path . --resolution "$RES" --audio-driver Dummy -- --capture="$OUT" "$@" 2>&1 | grep -E "capture|SCRIPT ERROR|^ERROR" || true
