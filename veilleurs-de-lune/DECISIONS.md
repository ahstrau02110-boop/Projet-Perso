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
