# Changelog

## [0.1.0] — P0 Fondations — 2026-11-29
### Ajouté
- Projet Godot 4.7.2, portrait 1080×1920, rendu Mobile, adaptation 16:9 → 21:9, zones sûres (encoches).
- Autoloads : EventBus, Loc, Assets, GameData, SaveService, BackendService, Analytics, AudioService, DevTools.
- Pipeline de données : schémas hero/skill/effect/status/enemy/chapter/stage/règles/registre d'assets,
  validateur avec références croisées et règles sémantiques, `tools/validate_data.gd`.
- Sauvegarde chiffrée (AES-256 + HMAC), versionnée, migrations, écriture atomique, secours `.bak`.
- Thème UI généré (9-patch, 3 polices OFL, états normal/pressé/désactivé) et composants
  GameButton, GamePanel, CurrencyPill, RarityFrame, NavBar, GamePopup, SafeArea.
- Accueil : décor 6 plans en parallaxe (toucher + gyroscope), lucioles, plateforme du héros,
  barre de monnaies, navigation 5 onglets avec transitions, popup Paramètres (langue, volumes, gyro, vibrations).
- Localisation FR/EN complète, lint « zéro texte en dur » (scènes + scripts).
- 68 tests GUT, scripts `run_tests.sh`, `build_android.sh`, `capture.sh`, CI GitHub Actions.
- Placeholders procéduraux pour tous les assets P0.
