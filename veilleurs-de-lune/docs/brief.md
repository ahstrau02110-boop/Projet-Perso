# Brief — Veilleurs de Lune (titre provisoire)

Source : cahier des charges de Val (2026-11-29). Résumé fidèle, à tenir à jour.

## Mission
Idle RPG gacha mobile Android, 2D HD peint, qualité commerciale (catégorie Mobile Legends: Adventure) :
auto-battle, héros à collecter, récompenses AFK, campagne, arène, guilde. Univers, noms, héros, assets 100 % originaux.

## Règles de travail
1. Plan validé avant tout code. 2. Une phase à la fois ; fin de phase = tests verts + build Android qui démarre + démo jouable + reste à faire.
3. Contenu 100 % données. 4. Pas de placeholder déguisé : `PLACEHOLDER_` + `ASSETS_TODO.md` avec l'ID de l'annexe.
5. Logique séparée de l'UI, code typé, commentaires FR, commits atomiques. 6. Tests unitaires : combat, économie, gacha, gains hors-ligne.
7. Question seulement si bloquante ; sinon décider, noter dans `DECISIONS.md`.

## Stack
Godot 4.x, GDScript typé, Android (AAB), portrait 9:16, rendu Mobile. GUT headless. Skeleton2D à partir de pièces découpées
+ idle (respiration, clignement), particules, shaders. Sauvegarde locale chiffrée, JSON versionné avec migrations.
Services abstraits : BackendService, Analytics, Audio, IAP/Ads (stubs d'abord).

## Direction artistique
Peinture numérique fantasy nocturne, éclairage cinématographique, plans multiples en parallaxe, reflets holographiques irisés.
Palette : nuit #0E1020, indigo #1C2140, glace #E8ECFF, violet #7C5CFF, cyan #2EE6D6, rose #FF6AD5, or #FFD36B.
Rareté : commun #8A8F98, rare #3A8DFF, épique #9B5CFF, légendaire #FFB62E.
Références Canva : décor MAHcVL-0rvY, carte de Selène MAHcVKaemao. Lumière : lune en haut à gauche, rim light cyan.
UI : cadres dorés gravés, boutons à forme propre, 2 polices (titre + lisible), feedback juicy (shake, hitstop, trails, particules, sons).
Interdits : pixel art, minimalisme, flat design, composants UI par défaut.

## Game design (cible)
- Boucle : combattre (auto) → ressources → améliorer → progresser → invoquer.
- Factions (cycle +25 % dégâts / −25 % subis) : Lune > Sylve > Abysse > Braise > Aube > Lune.
- Rôles : tank, dps, assassin, soutien, contrôle. Raretés : commun, rare, épique, légendaire.
- Héros : niveau, étoiles (doublons), éveil, passive/active/ultime + attaque de base. Équipement : 4 emplacements, raretés, amélioration, sets.
- Modes : campagne (chapitres/boss), tour infinie, donjons quotidiens, arène asynchrone, guilde, quêtes, succès, battle pass.
- AFK : gains/minute, plafond 12 h, coffre, réclamation rapide limitée/jour, calcul hors-ligne pur et testé.
- Gacha : standard + vedette, pity doux + dur, garantie après 50/50 perdu, x1/x10, taux affichés, historique, testé sur 1 000 000 de tirages.
- Économie : tableur `balance/` + simulateur headless (3 profils : non payant, petit, gros payant) → temps par chapitre.
- Monétisation éthique : pubs récompensées optionnelles, packs, pass, premier achat, offres limitées, aucun mur de paiement.
- Onboarding : 3 min guidées, invocation légendaire garantie, déblocage progressif.

## Phases
P0 fondations · P1 moteur de combat (5v5 déterministe, 4 héros, 6 ennemis, 1 boss, chapitre 1 de 10 étapes) ·
P2 progression héros/équipement + campagne + AFK + sauvegarde · P3 gacha + collection · P4 tour, donjons, quêtes, boutique, onboarding ·
P5 social via backend · P6 polish (60 fps milieu de gamme, sons, FR/EN, accessibilité, anti-triche serveur), bêta fermée.

### P0 — critères de sortie
Tests verts, APK à 60 fps sur appareil milieu de gamme, parallaxe fluide au toucher/gyro, thème appliqué partout,
zéro texte en dur (clés FR/EN).

### P1 — architecture combat
`BattleSimulator` pur, pas fixe 100 ms, RNG seedé, produit un `BattleLog` ; la vue rejoue le log (x1/x2/x3, replay, instantané).
Unit, Skill, Effect, StatusEffect. ATB par vitesse, énergie (attaque + coup reçu), ultime à 100 %, ciblage (proche, moins de PV,
aléatoire, ligne arrière, tous), dégâts `ATK × mult × 100/(100+DEF) × faction × crit` (plancher 1), crit/esquive/précision,
plafond 90 s (défaite). Boss 2 phases (invocation, bouclier, marque). Tests : déterminisme, formules, ciblage, énergie, statuts,
10 000 combats aléatoires, équilibrage (étapes 1-9 : 70-95 %, boss : 40-60 %). Rapport `balance/report_p1.md`.

## Annexe A — règles de production des assets
Préfixe de prompt : « Peinture numérique fantasy nocturne, éclairage cinématographique, reflets holographiques subtils, palette indigo
#0E1020, violet #7C5CFF, cyan #2EE6D6, or #FFD36B, très détaillé, sans texte, sans filigrane. » Référence Selène ou décor.
Détourables sur fond vert chroma #00FF66 ou noir, puis détourage, nettoyage, PNG alpha. Personnages : poses neutres de face, symétriques,
pièces séparables + version splash. Formats : décor 2160×3840, splash 1600×2400, icônes 512×512, UI 9-patch. Noms snake_case.
Liste complète et statuts : `ASSETS_TODO.md`.
