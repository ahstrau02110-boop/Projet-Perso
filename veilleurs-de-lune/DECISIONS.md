# Décisions

Format : date · décision · raison · impact.

## P0
- **2026-11-29 · Godot 4.7.2 stable** (dernière stable dispo). Épinglé dans `tools/godot_version.txt`.
- **2026-11-29 · Projet dans `veilleurs-de-lune/`** du dépôt `Projet-Perso` (convention : un dossier par jeu).
- **2026-11-29 · Squelette 2D natif (Skeleton2D) plutôt que Spine** : pas de licence Spine Editor requise, export Android sans plugin natif.
- **2026-11-29 · Formation 2 avant + 3 arrière** (slots 0-1 / 2-4). L'équipe de départ P1 compte 4 héros (5e slot vide), équilibrage fait en 4v5.
- **2026-11-29 · Nombres entiers partout** (‰ pour les taux, ms pour les durées). Calcul de combat déterministe et identique sur toutes les plateformes (prérequis de la validation serveur de l'arène en P5).
- **2026-11-29 · Validateur JSON Schema maison** (sous-ensemble + `x-ref`/`x-loc`/`x-asset`), pas de dépendance externe. Erreurs au format `fichier › chemin › règle`.
- **2026-11-29 · Un fichier JSON par entité**, id = nom de fichier (diffs lisibles, conflits rares).
- **2026-11-29 · Localisation lue directement depuis le CSV** (importeur « keep ») et non via l'import de traduction Godot : la même source sert au jeu, aux tests et au lint.
- **2026-11-29 · Langue par défaut = langue du système si FR/EN, sinon FR.** Choix joueur sauvegardé.
- **2026-11-29 · Registre d'assets par ID** (`data/assets/asset_registry.json`) : le code ne connaît que les IDs de l'annexe A ; le registre résout le fichier final, sinon `PLACEHOLDER_<nom>`, sinon une texture magenta + erreur. Déposer un asset final avec le bon nom suffit (puis relancer `build_theme.gd`).
- **2026-11-29 · ID hors annexe UI-15** (icône paramètres, engrenage or). À valider et ajouter à l'annexe.
- **2026-11-29 · Placeholders procéduraux** (`tools/gen_placeholders.py`) dans la palette, préfixés `PLACEHOLDER_`. Raison : la génération Canva fonctionne, mais le téléchargement en pleine résolution passe par une URL signée (seule la vignette est accessible), la sortie fait 944×1680 (< 2160×3840 demandé) et la consigne « aucun sol » de BG-01 n'a pas été respectée avec l'image de référence. Voir `ASSETS_TODO.md` pour le circuit de livraison.
- **2026-11-29 · Décor placeholder à 1080×1920** (moitié de la cible) pour alléger le dépôt. Les finaux restent à 2160×3840.
- **2026-11-29 · Parallaxe** : ciel en « cover » plein écran, plans 2-6 calés sur la largeur et ancrés en bas → les écrans 21:9 montrent plus de ciel au lieu de zoomer. Marge 6 % par plan. Entrées : glisser (ressort), gyroscope (gravité lissée, désactivable), respiration lente.
- **2026-11-29 · L'onglet Campagne sert d'accueil** (décor plein écran, plateforme du héros) ; les 4 autres onglets s'ouvrent par-dessus avec voile + glissement.
- **2026-11-29 · Clé de sauvegarde = sel embarqué + `OS.get_unique_id()`** : protège contre l'édition manuelle, pas contre un attaquant déterminé. L'autorité serveur (achats, gacha) arrive en P5/P6. Conséquence : une sauvegarde locale ne se transfère pas d'un appareil à l'autre (le cloud save viendra du backend).
- **2026-11-29 · Une sauvegarde d'une version plus récente du jeu n'est jamais écrasée** (état REFUSED_FUTURE, écriture bloquée).
- **2026-11-29 · APK debug sans Gradle (arm64 seul)** pour itérer vite ; AAB release via Gradle (arm64 + armv7).
- **2026-11-29 · `DevTools` autoload** : capture d'écran et compteur FPS activés uniquement par argument en build debug ; inerte en release.
- **2026-11-29 · Pas de Git LFS** : PNG marqués binaires ; à reconsidérer quand les assets finaux (lourds) arriveront.
- **2026-11-29 · Identifiant d'application `com.veilleursdelune.game`** (provisoire, à confirmer avant publication).

## P1
- **2026-11-29 · Combat = simulateur pur + journal** (`BattleSimulator` → `BattleLog`). La vue ne calcule rien : elle avance un curseur de temps, fait avancer le simulateur jusqu'au curseur et anime les événements. Replay = même setup (seed, équipes, entrées manuelles horodatées par tick).
- **2026-11-29 · Sorts en deux temps** : `ACTION_START` (verrou d'animation) puis résolution à l'impact (300/400/600 ms par défaut selon basique/active/ultime). Les cibles sont choisies à l'impact ; un sort est annulé si son lanceur meurt avant. Évite les coups « fantômes » sur des cibles déjà mortes.
- **2026-11-29 · ATB** : jauge += vitesse × tick / 10, seuil 12 000 → vitesse 100 ≈ une action toutes les 1,2 s. Jauge initiale aléatoire (0-30 %) pour varier les ouvertures. Égalités : jauge, puis vitesse, puis uid.
- **2026-11-29 · Active automatique** dès que son temps de recharge est écoulé (à la place de l'attaque de base) ; ultime à 100 d'énergie, prioritaire sur l'ATB.
- **2026-11-29 · Ultime « auto » côté joueur via des entrées enregistrées** : le simulateur tourne en mode manuel et la vue envoie l'entrée quand la politique d'IA du héros l'autorise (`auto_ult_wanted`). Basculer AUTO/MANUEL en plein combat ne casse donc pas le replay.
- **2026-11-29 · Les ultimes ne ratent jamais** ; basiques et actives passent par précision − esquive (plancher 50 %). Variance de dégâts ±10 % (`damage_variance`), nécessaire pour obtenir des taux de victoire progressifs plutôt que 0/100 %.
- **2026-11-29 · Provocation** : attire les sélecteurs mono-cible ; `back_row` (signature des assassins) et les sélecteurs de zone l'ignorent.
- **2026-11-29 · Marque** = malus de 30 % de réduction de dégâts (porté par la donnée du statut), plus le sélecteur `marked`.
- **2026-11-29 · Chaînes de déclencheurs bornées** (`max_trigger_depth` = 32) contre les boucles infinies (ex. épines contre épines).
- **2026-11-29 · Boss** : phase 1 = Marque runique (marque + frappe la cible marquée) ; phase 2 sous 50 % = enragé (+25 % ATK, +15 % vitesse), bouclier de 20 % de PV max, et l'active devient « Éveil des gardiens » (invoque 2 spectres). Les pièces du squelette passent au jeu « enragé ».
- **2026-11-29 · Équilibrage P1** : équipe de départ (Orme, Cendre, Selène, Aurèle) au **niveau conseillé** de l'étape (pas de progression avant P2). Les niveaux des ennemis sont calés par `tools/tune_stage_levels.gd` (dichotomie sur la somme des niveaux de la formation, cible 82 % pour les étapes, 50 % pour le boss). Les stats ennemies sont issues de gabarits par rôle (tank, dps, assassin, contrôle) ; les niveaux obtenus ne sont pas monotones d'une étape à l'autre car ils compensent la composition (ex. étape 6 : gargouille étourdissante + guerrier perce-défense). Ils seront rééchelonnés en P2 avec la vraie courbe de progression.
- **2026-11-29 · Récompenses de première victoire affichées mais non versées** en P1 (économie et persistance de la campagne en P2). La progression de campagne vit en mémoire (`Session`).
- **2026-11-29 · Squelettes par gabarits** (`data/rigs` : humanoid, golem, floater, beast) : Skeleton2D + Bone2D + Sprite2D par pièce. Animations procédurales (respiration, clignement, lévitation, élan d'attaque, bras levés, flash d'impact, dissolution à la mort) plutôt que des clips : elles s'adaptent à toute pièce livrée au même gabarit.
- **2026-11-29 · Vitesse x1/x2/x3 = `Engine.time_scale`** ; hitstop = `time_scale` à 0,05 pendant 50-150 ms réelles ; pause = arbre en pause, UI en `PROCESS_MODE_ALWAYS`.
- **2026-11-29 · Disposition 5v5 en portrait** : héros à gauche, ennemis à droite, 2 colonnes (avant/arrière) × 5 rangées décalées ; le boss occupe le centre de sa moitié.
- **2026-11-29 · Compétences ennemies sans icône** (`icon` facultatif) : seules les compétences des héros (SK-01..16) sont affichées.
- **2026-11-29 · Tests lents séparés** (`tests/slow` : 10 000 combats + fenêtres d'équilibrage) ; `tools/run_tests.sh --fast` les saute, la CI les exécute.

## P2
- **2026-11-29 · Logique de jeu pure dans `scripts/game/`** (GameState, Wallet, HeroProgression, EquipmentSystem, Rewards, CampaignProgress, AfkCalculator, ProgressionSim) ; l'UI ne fait qu'appeler ces classes puis `SaveService.commit()`.
- **2026-11-29 · Monnaies** : or, gemmes, énergie (réservée P4), essence lunaire (`hero_xp`, niveaux). Matériaux dans l'inventaire : poussière runique (équipement), larme d'étoile (éveil), fragments par héros (étoiles). L'énergie est retirée de la barre du haut au profit de l'essence.
- **2026-11-29 · Débit atomique** : une dépense multi-ressources échoue entièrement si une seule manque ; montants négatifs refusés.
- **2026-11-29 · Héros** : plafond de niveau par étoiles [20, 30, 40, 60, 80, 100] + 10 par éveil ; +12 % PV/ATK/DEF par étoile au-delà des étoiles de départ (les stats de départ restent celles de P1, l'équilibrage P1 est préservé) ; éveil ×3 à partir de 5 étoiles, +8 % chacun. Coût de niveau : essence = 30 × L^1,6, or = 25 × L^1,4.
- **2026-11-29 · Doublons** : en attendant le gacha (P3), les étoiles se gagnent avec des fragments (premières victoires, butin AFK). Le gacha convertira les doublons en fragments.
- **2026-11-29 · Équipement à stats fixes** (pas de secondaires aléatoires) : principale qui croît avec le niveau, 0 à 3 secondaires selon la rareté, niveau max 10/15/20/25. 2 sets (Veille lunaire : ATK puis dégâts critiques ; Écorce ancienne : PV puis réduction de dégâts). Icônes EQ-01..08 et objets IT-01..07 créés hors annexe.
- **2026-11-29 · AFK** : taux portés par chaque étape (la plus avancée terminée sert de référence) ; plafond 12 h, le temps au-delà est perdu ; butin = espérance (‰/h) × durée, partie fractionnaire tirée avec un RNG seedé par (joueur, dernière récolte, maintenant) ; horloge qui recule = 0. Récolte rapide : 2 h de gains, 3 par jour (gratuite, 50, 100 gemmes), remise à zéro à minuit UTC, n'avance pas le coffre. L'heure vient de `BackendService.server_time()` (locale pour l'instant, serveur en P5).
- **2026-11-29 · Sauvegarde v2** : migration v1 → v2 (essence, coffre AFK démarrant à la dernière connexion) ; héros, inventaire, formation et campagne complétés par l'état par défaut ; réparation au démarrage (héros de départ manquants, formation vide). Les tests redirigent `SaveService.save_path` et ne touchent jamais la vraie sauvegarde.
- **2026-11-29 · Chapitre 2** (Le Lac des Échos) : ennemis existants recomposés, nouveau boss **Matriarche gargouille** (BOSS-02, hors annexe) : phase 1 plongeon étourdissant sur la ligne arrière ; phase 2 enragée (+25 % vitesse, purification, bouclier 15 %, invocation d'une gargouille + ATK+ pour son camp). Niveaux conseillés 12 → 30.
- **2026-11-29 · Rythme visé et mesuré** (`balance/report_p2.md`, 5 parties par profil) : chapitre 1 en ~19 h (13 h gros payant), chapitre 2 en ~3,3 jours non payant / 2,8 petit payant / 2,5 gros payant. Écart non payant / gros payant ×1,3, sous la limite de ×2 fixée par les tests (pas de mur de paiement).
- **2026-11-29 · À surveiller** : les boss (ch1 12 %, ch2 46 % des combats) finissent souvent au temps limite ; à revoir au polish (P6) avec les vrais assets et le ressenti en jeu.
- **2026-11-29 · Hors périmètre P2** : éditeur de formation (formation de départ fixe), boutique, quêtes, onboarding (P4).

## P3
- **2026-11-30 · Gacha isolé** : `GachaEngine.pull()` pur (pity en paramètre, RNG injecté), `GachaService` applique coûts et résultats à l'état, `GachaMath` calcule les taux réels exacts (chaîne de Markov). Tout est piloté par `data/banners/*.json`.
- **2026-11-30 · Règles** : taux de base commun 50 %, rare 40 %, épique 8 %, légendaire 2 % ; pity doux +6 % par tirage à partir du 60e sans légendaire ; pity dur au 80e ; épique ou mieux garanti tous les 10 ; vedette 50/50 puis garantie. Taux réels affichés : légendaire 2,76 %, épique 13,0 %. Avec la garantie, la vedette représente 2/3 des légendaires (et non 75 % comme écrit d'abord dans le plan).
- **2026-11-30 · Compteurs de pity par groupe** (standard / vedette), conservés d'une bannière vedette à l'autre du même groupe.
- **2026-11-30 · Anti-relance** : RNG seedé par (joueur, groupe, n° de tirage global) et sauvegarde forcée juste après l'invocation ; recharger la partie ne change pas le résultat. L'autorité serveur arrive en P5/P6.
- **2026-11-30 · Coût** : parchemins de la bannière s'il y en a assez, sinon gemmes (x1 300, x10 2 700, soit −10 %). Pas de paiement mixte parchemins + gemmes.
- **2026-11-30 · Doublons → fragments** : commun 5, rare 10, épique 20, légendaire 40. Nouveau héros = niveau 1 aux étoiles de départ de sa rareté.
- **2026-11-30 · 8 nouveaux héros** (Nérée légendaire vedette, Sorbe et Ysolde épiques, Brann, Lys et Corvin rares, Tilde et Garo communs) ; la faction Abysse est désormais jouable. Stats issues de gabarits par rôle × multiplicateur de rareté (0,8 / 0,9 / 1,0 / 1,1). Identifiants d'assets créés hors annexe (HERO-S/B05..12, SK-17..48, IT-08..17, UI-16).
- **2026-11-30 · Équipe à 5** : éditeur d'équipe (2 avant + 3 arrière) et bouton Auto (5 plus puissants, les héros « avant » d'abord en ligne avant).
- **2026-11-30 · Sauvegarde** : bloc `gacha` (pity, historique de 100 entrées, compteur global) ajouté sans changer de version ; les sauvegardes v2 existantes le reçoivent par l'état par défaut.
- **2026-11-30 · Économie des invocations** : parchemins en première victoire (étapes 5 et 10 de chaque chapitre) et en butin AFK rare ; gemmes des premières victoires et des fins de chapitre. Mesure `balance/report_p3.md` : chapitre 2 en 2,8 jours (non payant) contre 2,3 jours (payants), écart ×1,2.
- **2026-11-30 · Onboarding (invocation légendaire garantie)** : prévu en P4 ; le moteur l'acceptera via une bannière « débutant » dédiée.
