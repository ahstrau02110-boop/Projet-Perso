#!/usr/bin/env bash
# Build Android.
#   tools/build_android.sh            -> APK debug (arm64, sans Gradle, rapide)
#   tools/build_android.sh aab        -> AAB debug via Gradle (installe le template Android)
#   tools/build_android.sh apk release / aab release
# Prérequis : ANDROID_HOME (platform-tools, build-tools 36.1.0, platforms;android-36),
# JDK 17+, templates d'export Godot de la même version (tools/godot_version.txt).
# Release : variables VDL_KEYSTORE, VDL_KEYSTORE_USER, VDL_KEYSTORE_PASS.
set -euo pipefail
cd "$(dirname "$0")/.."
GODOT="${GODOT:-godot}"
FORMAT="${1:-apk}"
MODE="${2:-debug}"
ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
JAVA_HOME="${JAVA_HOME:-$(dirname "$(dirname "$(readlink -f "$(command -v javac || command -v java)")")")}"
GV="$(cut -d- -f1 tools/godot_version.txt)"
SETTINGS_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/godot"
SETTINGS="$SETTINGS_DIR/editor_settings-${GV%.*}.tres"
KS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/godot/keystores"
DEBUG_KS="$KS_DIR/debug.keystore"

# Keystore de debug (généré une fois, jamais commité)
if [[ ! -f "$DEBUG_KS" ]]; then
  mkdir -p "$KS_DIR"
  keytool -genkeypair -v -keystore "$DEBUG_KS" -storepass android -alias androiddebugkey \
    -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1
fi

# Réglages éditeur nécessaires à l'export (SDK, JDK, keystore debug)
mkdir -p "$SETTINGS_DIR"
cat > "$SETTINGS" <<CFG
[gd_resource type="EditorSettings" format=3]

[resource]
export/android/android_sdk_path = "$ANDROID_HOME"
export/android/java_sdk_path = "$JAVA_HOME"
export/android/debug_keystore = "$DEBUG_KS"
export/android/debug_keystore_user = "androiddebugkey"
export/android/debug_keystore_pass = "android"
CFG

mkdir -p build
"$GODOT" --headless --path . --import >/dev/null 2>&1 || true
"$GODOT" --headless --path . -s tools/build_theme.gd

if [[ "$FORMAT" == "aab" ]]; then
  PRESET="Android AAB"; OUT="build/veilleurs_de_lune_${MODE}.aab"
  # Template Gradle : extrait de android_source.zip (équivalent du menu Projet > Installer le modèle Android)
  TPL_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/godot/export_templates/${GV}.stable"
  if [[ ! -f android/.build_version ]]; then
    rm -rf android && mkdir -p android/build
    unzip -q "$TPL_DIR/android_source.zip" -d android/build
    echo "${GV}.stable" > android/.build_version
    touch android/build/.gdignore
  fi
  # Dépôt de snapshots inutile (dépendances stables) et parfois injoignable : retiré
  sed -i '/central.sonatype.com\/repository\/maven-snapshots/d' android/build/build.gradle android/build/settings.gradle
  # Miroir Maven Central explicite (certains réseaux ne servent qu'une partie de repo.maven.apache.org)
  # Second miroir Maven Central : certains proxys servent les deux de façon partielle/intermittente
  grep -q repo1.maven.org android/build/settings.gradle || \
    sed -i 's#^\(\s*\)mavenCentral()#\1mavenCentral()\n\1maven { url "https://repo1.maven.org/maven2/" }#' android/build/build.gradle android/build/settings.gradle
else
  PRESET="Android APK"; OUT="build/veilleurs_de_lune_${MODE}.apk"
fi

if [[ "$MODE" == "release" ]]; then
  : "${VDL_KEYSTORE:?VDL_KEYSTORE requis en release}"
  export GODOT_ANDROID_KEYSTORE_RELEASE_PATH="$VDL_KEYSTORE"
  export GODOT_ANDROID_KEYSTORE_RELEASE_USER="${VDL_KEYSTORE_USER:?}"
  export GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD="${VDL_KEYSTORE_PASS:?}"
  "$GODOT" --headless --path . --export-release "$PRESET" "$OUT"
else
  # Relances : la résolution Gradle peut échouer sur un réseau instable
  for attempt in 1 2 3 4 5; do
    "$GODOT" --headless --path . --export-debug "$PRESET" "$OUT" && [[ -f "$OUT" ]] && break
    echo "Export échoué (tentative $attempt), nouvelle tentative…"; sleep $((attempt * 5))
  done
fi
ls -la "$OUT"
