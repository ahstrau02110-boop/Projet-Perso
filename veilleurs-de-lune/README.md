# Veilleurs de Lune

Idle RPG gacha mobile (Android), 2D peint, fantasy nocturne : héros à collectionner,
combats automatiques 5v5, récompenses AFK, campagne, arène, guilde. Univers original.

**État : P0 (fondations) terminée.** Voir `CHANGELOG.md`.

## Prérequis
- Godot **4.7.2** (`tools/godot_version.txt`) + templates d'export.
- Android : SDK (platform-tools, build-tools 36.1.0, platforms;android-36), JDK 17+.
- Python 3 + Pillow + NumPy (génération des placeholders uniquement).

## Démarrer
```bash
tools/run_tests.sh                  # tests + validation des données
godot --path .                      # lancer le jeu (fenêtre 540x960)
tools/build_android.sh              # APK debug -> build/veilleurs_de_lune_debug.apk
tools/build_android.sh aab          # AAB via Gradle
```
Installer sur un téléphone : `adb install -r build/veilleurs_de_lune_debug.apk`.
Profilage : `adb shell am start ... --es args "-- --fps"` ou lancer avec `-- --fps` sur PC.

## Arborescence
| Dossier | Contenu |
|---|---|
| `data/` | Contenu du jeu (JSON) + schémas + localisation + registre d'assets |
| `scripts/autoload/` | EventBus, Loc, Assets, GameData, SaveService, BackendService, Analytics, AudioService, DevTools |
| `scripts/core/` | Logique pure : chargement/validation des données, sauvegarde, interfaces de services |
| `scripts/ui/` | Thème, composants, écrans |
| `scenes/` | Scènes Godot (boot, main) |
| `assets/` | Images, polices, shaders, sons (IDs de l'annexe A) |
| `tests/` | Tests GUT + fixtures |
| `tools/` | Scripts CLI (tests, validation, thème, capture, build Android, placeholders) |
| `balance/` | Tableurs et rapports d'équilibrage (P1+) |
| `docs/` | Brief, licences des polices, architecture |

## Architecture (résumé)
- **Données** : `DataLoader` valide chaque fichier contre son schéma, construit des définitions typées
  (`HeroDef`, `SkillDef`…), vérifie les références croisées (compétences, statuts, clés de loc, assets) et
  des règles sémantiques. `validate_data.gd` l'exécute en CI.
- **Sauvegarde** : `SaveManager` (pur) = JSON versionné → AES-256-CBC + HMAC-SHA256, écriture atomique
  (`.tmp` → rename, `.bak`), migrations successives, quarantaine des fichiers illisibles.
- **Services** : `IBackend`, `IAnalytics` (interfaces) + `LocalBackend`, `MemoryAnalytics` (stubs).
- **UI** : thème généré (`ThemeBuilder`) depuis le registre d'assets ; composants codés, pilotés par clés de loc.
