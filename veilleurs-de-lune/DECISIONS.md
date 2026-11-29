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
