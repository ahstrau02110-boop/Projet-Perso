# Veilleurs de Lune — consignes pour Claude

Idle RPG gacha mobile (Android, portrait 9:16), Godot 4.7.2, GDScript typé.
Cahier des charges complet : `docs/brief.md`. Décisions : `DECISIONS.md`.

## Règles
- Une phase à la fois (P0 → P6). Fin de phase = tests verts + APK qui démarre + démo + reste à faire.
- Contenu 100 % données (`data/*.json`, validé par `data/schemas/`). Jamais de contenu en dur.
- Zéro texte en dur : toute chaîne visible est une clé de `data/localization/strings.csv` (FR/EN). Lint dans les tests.
- Asset manquant = fichier `PLACEHOLDER_<nom>` à côté du chemin cible + ligne dans `ASSETS_TODO.md`. Référencer les assets par ID (annexe A) via `Assets.texture("BG-01")`, jamais par chemin.
- Logique pure (RefCounted, sans nœuds) séparée de l'UI. Tests GUT obligatoires sur combat, économie, gacha, AFK.
- Commentaires en français quand c'est complexe. Commits petits et atomiques.
- Décision non bloquante : trancher, noter dans `DECISIONS.md`, avancer.

## Commandes
```bash
tools/run_tests.sh                 # import + validation données + GUT headless
godot --headless --path . -s tools/validate_data.gd [-- --strict]
godot --headless --path . -s tools/build_theme.gd   # après tout changement d'asset UI
python3 tools/gen_placeholders.py  # régénère les PLACEHOLDER_ de P0
tools/capture.sh out.png 540x960 [--tab=N --popup --locale=en --notch=90]
#   P4 : --fresh (nouveau joueur, save jetable) --progress=N --step=K --mode=tower|dungeons|quests --floor=N
godot --headless --path . -s tools/tune_modes.gd -- [--dungeons|--tower] [--dry]   # calibrage P4
python3 tools/gen_p4_placeholders.py   # placeholders + IDs P4 (depuis tools/)
tools/build_android.sh [apk|aab] [debug|release]
(cd server && npm test)                              # tests du backend (P5)
(cd server && VDL_GODOT=godot npm start)             # serveur local :8787 ; client : -- --backend=http://127.0.0.1:8787
godot --headless --path . -s tools/gen_arena_bots.gd # régénère server/data/bots.json après un changement de héros
python3 tools/gen_audio_placeholders.py              # sons placeholders + data/config/audio.json (P6)
#   captures P5/P6 : --backend=URL --name=X --guild=X --popup --settings_tab=access|account --text=130
```

## Pièges connus
- Nœuds créés en code : `set_anchors_and_offsets_preset`, pas `set_anchors_preset` (garde une taille nulle).
- Inférence `:=` impossible sur un élément de tableau/dictionnaire non typé : typer explicitement.
- Ne pas faire d'assertion GUT sur un objet libéré (crash) : passer par un drapeau.
- Ancres de tutoriel : `TutorialAnchor.mark(node, "zone:element")` (deux-points, jamais une forme de clé de loc).
- Le thème `.tres` référence les chemins résolus : relancer `build_theme.gd` quand un asset final arrive (un test le vérifie).
