# Changelog

## [0.7.0] — P6 Polish et bêta fermée — 2026-11-30
### Ajouté
- Anti-triche : invocations tirées par le serveur, reçus d'achat Google Play vérifiés (registre idempotent), signalement des dépenses de gemmes invraisemblables.
- Sauvegarde en ligne automatique, code de transfert vers un autre appareil.
- Sons : 27 effets et 2 musiques (placeholders synthétisés), table audio validée.
- Accessibilité : taille du texte, réduction des animations, rareté écrite sur les cartes ; mode économie d'énergie (30 fps).
- Paramètres en onglets (Général, Accessibilité, Compte), signalement de bug en jeu, texte de confidentialité, version affichée.
- Tests : FR/EN complets, zones tactiles, sons, budget de performance, serveur (gacha 200 000 tirages, achats, transfert), bout en bout étendu.
- Bêta : guide de mise en ligne, politique de confidentialité, version 0.7.0.

## [0.6.0] — P5 Social (backend, arène, guilde) — 2026-11-30
### Ajouté
- Backend `server/` (Node 22 sans dépendance, SQLite) : comptes anonymes par appareil, arène asynchrone, guildes, classements, Dockerfile.
- Arène : défense automatique, 3 adversaires, 5 billets/jour, cote Elo, classement, journal, récompense quotidienne par rang, 40 bots.
- Anti-triche : chaque combat d'arène est rejoué par le serveur avec le vrai simulateur (Godot headless) ; tout écart est refusé.
- Guilde : création, recherche, adhésion libre ou sur demande, rôles, exclusion, discussion, présence quotidienne, niveaux de guilde.
- Classement de la tour ; pseudo public ; états hors-ligne explicites ; quêtes d'arène et de guilde.
- Tests : serveur (`node --test`), vecteurs Elo partagés, rejeu au bit près client/vérificateur, bout en bout en CI.

## [0.5.0] — P4 Tour, donjons, quêtes, boutique, onboarding — 2026-11-30
### Ajouté
- Quêtes quotidiennes, hebdomadaires et succès en chaîne, points d'activité et coffres, pastille sur l'accueil.
- Tour de la Veille : 200 étages déterministes, boss tous les 10, récompenses par étage et paliers.
- Donjons quotidiens (Or, Savoir, Forge) : jours d'ouverture, 6 paliers, 2 entrées/jour, balayage.
- Boutique : marché du jour renouvelable, packs (premier achat doublé, bienvenue, offre limitée), vidéo récompensée facultative ;
  magasin simulé en debug, achats désactivés en release jusqu'à la validation serveur.
- Onboarding guidé (~3 min) avec invocation légendaire garantie (bannière novice), déblocage progressif des fonctions.
- Sauvegarde v3 + migration v2 → v3 ; combat multi-modes (campagne, tour, donjon) avec replay.
- Outils : `tools/tune_modes.gd` (calibrage), simulateur de progression étendu (`balance/report_p4.md`), `tools/gen_p4_placeholders.py`.
- Tests : quêtes, tour, donjons, boutique, onboarding, bannière novice (2 000 joueurs), sauvegarde v3, overlay du tutoriel.

## [0.4.0] — P3 Gacha et collection — 2026-11-30
### Ajouté
- Gacha : bannière standard + bannière vedette (Nérée), pity doux et dur, épique garanti tous les 10, 50/50 avec garantie,
  x1 / x10, parchemins ou gemmes, doublons convertis en fragments, historique (100 derniers).
- Taux affichés : base et réels (avec pity) par rareté, taux par héros, règles en clair.
- Cinématique d'invocation (cristal, éclat à la couleur de rareté, révélation des cartes, passer / continuer).
- 8 nouveaux héros et 32 compétences ; collection complète (non obtenus en silhouette, filtres de faction) ; éditeur d'équipe 5 places.
- Tests : moteur (pity, garanties), service (coûts, doublons, historique, déterminisme), formation, **1 000 000 de tirages** comparés aux taux exacts.
- Simulateur de progression avec invocations et équipe automatique (`balance/report_p3.md`).

## [0.3.0] — P2 Progression, équipement, campagne, AFK — 2026-11-29
### Ajouté
- Progression des héros : niveaux (essence + or), étoiles (fragments), éveil, statistiques finales, puissance.
- Équipement : 4 emplacements, 32 pièces (2 sets × 4 emplacements × 4 raretés), amélioration, bonus de sets 2/4 pièces.
- Campagne persistante sur 2 chapitres (nouveau boss : Matriarche gargouille), premières victoires et bonus de chapitre versés.
- Coffre AFK : gains à la minute, plafond 12 h, butin seedé, récolte rapide limitée par jour.
- Sauvegarde v2 (héros, inventaire, formation, campagne, AFK) + migration v1 → v2.
- UI : écran Héros (cartes à cadre de rareté), fiche héros (niveau, étoiles, éveil, stats, équipement, compétences),
  sélecteur d'équipement, coffre AFK et choix du chapitre sur l'accueil, récompenses affichées en fin de combat.
- Équilibrage : `tools/sim_progression.gd` (3 profils) et `balance/report_p2.md`, rapport d'étapes du chapitre 2.
- Tests : portefeuille, progression, équipement, AFK, campagne, sauvegarde v2, profils de progression.

## [0.2.0] — P1 Moteur de combat — 2026-11-29
### Ajouté
- `BattleSimulator` déterministe (pas de 100 ms, RNG seedé, calcul entier) produisant un `BattleLog` horodaté ;
  ATB, énergie, actives à recharge, ultimes (auto/manuel), 10 sélecteurs de cibles, provocation, précision/esquive/critique,
  avantage de faction, boucliers, statuts (cumul, rafraîchissement, DoT/HoT, contrôle, dissipation), exécution, invocation,
  passifs à déclencheurs, boss à phases, plafond de 90 s.
- Contenu en données : 4 héros (Selène, Orme, Cendre, Aurèle) et leurs 16 compétences, 11 statuts, 6 ennemis + boss
  (Gardien corrompu de l'arche, 2 phases), chapitre 1 de 10 étapes, équipe de départ, 4 gabarits de squelette.
- Vue de combat : squelettes 2D animés, barres PV/bouclier/énergie, icônes de statut, chiffres de dégâts (normal, critique,
  soin, bouclier, DoT, raté, exécution), effets en shaders et particules (projectiles, entailles, ondes, soins, bulles de bouclier,
  dissolution), hitstop et tremblement d'écran, bannières d'ultime et de phase, x1/x2/x3, pause, AUTO/MANUEL, boutons d'ultime,
  écran victoire/défaite (première victoire, étape suivante, réessayer, revoir, retour), replay exact.
- Accueil : panneau Campagne (chemin des 10 étapes, boss, niveau conseillé, Combattre).
- Outils : `sim_balance.gd` (rapport `balance/report_p1.md`), `tune_stage_levels.gd`, `gen_battle_placeholders.py`.
- Tests : formules, moteur, statuts, boss et compétences, 10 000 combats aléatoires, fenêtres d'équilibrage.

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
