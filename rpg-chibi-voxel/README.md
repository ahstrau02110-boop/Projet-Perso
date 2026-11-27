# Mollune

RPG d'action en monde ouvert procédural : voxels pastel, héros et créatures chibi-stickman, rendu toon à contours.
Stack : Vite + Three.js, tout est généré en code (aucune texture ni modèle externe).

## Lancer
```bash
npm install
npm run dev      # développement
npm run build    # build statique dans dist/
```

## Contrôles
ZQSD / flèches : déplacement · Souris : caméra · Molette : zoom · Maj : courir · Espace : sauter / planeur en l'air · Eau : Espace monter, C plonger · Clic gauche : combo d'épée · Clic droit : lancer d'orbe · C (au sol) : roulade · Échap : pause (réglage distance de vue) · F3 : debug

Graine du monde : `?seed=1234` dans l'URL (aléatoire sinon).

## Architecture
- `src/core` : boucle, entrées, caméra, rendu (toon, contours, ciel, lumière)
- `src/world` : chunks, génération, meshing, biomes
- `src/entities` : joueur, mobs, projectiles, rig chibi-stickman
- `src/systems` : combat, IA, loot, progression
- `src/ui` : HUD, menus
- `src/workers` : génération en Web Worker

## Avancement
- [x] Phase 1 : socle (rendu toon + contours, caméra 3e personne, ZQSD/souris)
- [x] Phase 2 : monde voxel infini avec biomes (Prairie Douce, Forêt Menthe, Désert Crème, Neiges Bleutées)
- [x] Phase 3 : joueur chibi-stickman (rig réutilisable, animations procédurales, nage, planeur)
- [x] Phase 4 : combat (combo d'épée, orbes, hitbox, vie/endurance, roulade, mannequins d'entraînement)
- [ ] Phase 5 : ennemis et IA
- [ ] Phase 6 : progression
- [ ] Phase 7 : loot et inventaire
- [ ] Phase 8 : donjons, villages, boss
- [ ] Phase 9 : sons, HUD, carte, sauvegarde, menu
- [ ] Phase 10 : optimisation
