# Dragonnet — conventions et workflow

Roguelite arena shooter (façon Brotato) avec couche idle. Godot 4.x, GDScript typé, 2D.
Plan complet et décisions : `PLAN.md`.

## Stack
- Godot 4.3+ (validé en headless avec 4.3-stable). Aucun plugin externe sans accord.
- Résolution 1920×1080, `stretch_mode = canvas_items`, `aspect = keep`.
- GDScript **typé partout** (variables, paramètres, retours). Les warnings de typage/inutilisés sont réglés en erreur dans `project.godot` (Godot ne les affiche pas à l'exécution sinon) : un script fautif ne se charge pas et les tests échouent.

## Arborescence
```
autoload/            Events, GameState, SaveManager, Audio
data/                Resources .tres : weapons, enemies, waves, items, stages, species, synergies
scenes/              player, enemies, weapons, ui, arena, lair
scripts/systems/     stats, spawner, pool, status
scripts/resources/   classes Resource (WeaponData, EnemyData…)
assets/              sprites, audio, fonts
tests/               scènes de test lançables par phase
```

## Nommage
- Fichiers et scènes : `snake_case` (`fire_breath.tres`, `enemy_spearman.tscn`).
- Classes (`class_name`) : `PascalCase`.
- Signaux : au passé (`enemy_died`, `wave_started`, `level_gained`).
- Constantes : `UPPER_SNAKE_CASE`. Membres privés : préfixe `_`.
- Commentaires en français, seulement quand le code est complexe. Jamais d'évidences.

## Architecture
- **Communication** entre systèmes via l'autoload `Events` (signaux). Pas de références croisées en dur entre systèmes (pas de `get_node("../../Player")`).
- **Data-driven** : arme, ennemi, vague, item, espèce, synergie, stade de dragon = Resource `.tres`. Ajouter du contenu ne doit **jamais** demander de modifier le code.
- **Stats** : un seul système. Valeur finale = `(base + Σ ajouts) × Π multiplicateurs`. Tout bonus (item, idle, niveau, synergie, espèce) passe par lui.
- **Pooling obligatoire** : projectiles, ennemis, nombres de dégâts, gemmes. Aucun `queue_free()` sur un objet poolé.
- **Perf** : cible 300+ ennemis à 60 fps. Ennemis en `Area2D` (pas de `RigidBody2D`), déplacement manuel, couches de collision nommées.
- **Sauvegarde** : JSON versionné dans `user://save.json` (champ `version`, migrations explicites).
- **Placeholders** : formes colorées tant que les sprites ne sont pas fournis. Les visuels sont référencés par les Resources pour être remplacés sans toucher au code.

## Couches de collision 2D
| # | Nom | Usage |
|---|-----|-------|
| 1 | world | murs, bords d'arène |
| 2 | player | hurtbox du dragon |
| 3 | enemies | hurtbox ennemis |
| 4 | player_attacks | projectiles/zones du joueur |
| 5 | enemy_attacks | projectiles/zones ennemis |
| 6 | pickups | gemmes, or |

## Workflow
- **Une phase à la fois**, dans l'ordre de `PLAN.md`. Ne pas commencer la suivante sans accord de Val.
- **Un commit par fonctionnalité**, message court en français.
- Pas de refactor hors périmètre de la phase.
- Chaque phase se termine par : scène de test lançable, liste du reste à faire, points d'équilibrage à tester.
- Doute de game design → choisir le plus simple et le noter dans `PLAN.md` (section Décisions).
- Val n'a pas Godot : **c'est à moi de tester**. Godot 4.3 headless + templates s'installent dans le scratchpad (voir `.github/workflows/build.yml` pour les URL).
- Tests : `tests/run_tests.sh <godot>` lance chaque `tests/test_*.tscn` en headless ; une scène réussie imprime une ligne `[nom] ... OK`. Aucune erreur ni warning toléré.
- Chaque scène de test doit être auto-vérifiante (assertions + ligne OK), et la scène principale doit rester jouable au clavier/souris.
- Perf : mesurer en temps réel par frame (`Time.get_ticks_usec`) avec `--fixed-fps 60` ; les moniteurs `Performance` sont peu fiables en headless.
- Vérifier le build web dans Chromium (Playwright, capture d'écran) avant de clore une phase. Pour montrer un écran précis, utiliser une scène de démo temporaire (non commitée) comme scène principale du build.
- Équilibrage : `tests/balance_run.tscn` (hors suite) ; les tests de flux utilisent un bot assisté pour ne pas dépendre de l'équilibrage.
- Signaux d'`Events` : ne pas typer un paramètre avec une Resource qui référence `WeaponData` (ex. `FusionData`) : le cycle de scripts fuit à la fermeture en Godot 4.3. Typer `Resource` et caster à la réception.
- Police par défaut : éviter les symboles hors Latin étendu dans l'UI (« ▶ », « ★ »… s'affichent en carré).

## Builds jouables
- Presets `export_presets.cfg` : **Web** (sans threads, compatible GitHub Pages/itch.io) et **Windows** (exe unique, pck embarqué). Sortie dans `build/` (ignoré).
- CI `.github/workflows/build.yml` à chaque push : tests headless, export Web + Windows. Exe Windows en artefact ; le web est publié sur GitHub Pages depuis `main` uniquement.
