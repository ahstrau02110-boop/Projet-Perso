# Mollune

Roguelike d'action au combat martial façon shonen, sur une île voxel pastel générée à chaque run.
Héros et créatures chibi-stickman, rendu toon à contours. Vite + Three.js, tout est généré en code.

## Lancer
```bash
npm install
npm run dev      # développement
npm run build    # build statique dans dist/
```
Graine de l'île : `?seed=1234` dans l'URL (aléatoire sinon). `?dummies` : mannequins d'entraînement.

## Contrôles
- ZQSD / flèches : déplacement · Souris : caméra · Molette : zoom · Maj : courir
- Espace : sauter / planeur en l'air · Eau : Espace monter, C plonger
- Clic gauche : poings (jab, cross, crochet-finisher) · F : pieds (avant, circulaire, hache-finisher) · R : saisie + projection
- Clic droit maintenu : garde · levée au bon moment = contre parfait (renvoie les projectiles), puis clic = riposte
- E : onde de ki (maintenir = charge) · C + direction : esquive (roulade avant, pas arrière/latéraux) · X : changer d'arme
- Échap : pause · F3 : debug

## Architecture
- `src/core` : boucle, entrées, caméra, rendu (toon, contours, ciel, lumière)
- `src/world` : île (8x8 chunks), génération, meshing, biomes, physique voxel
- `src/entities` : joueur, mobs, armes, accessoires de tenue, mannequins
  - `character/` : interface `Character` + `AnimationController` / `ActionHandle` (modèle interchangeable : rig procédural ou glTF skinné)
- `src/systems` : run, vagues, combat, vie/endurance, projectiles, particules
- `src/data` : contenu (armes/movesets, événements d'animation, garde, techniques, bestiaire, récompenses)
- `public/assets/characters`, `public/assets/animations` : modèles glTF/GLB et clips
- `src/ui` : HUD · `src/workers` : génération en Web Worker · `src/dev` : outil de calibrage des impacts de clips

## Avancement
- [x] 1. Socle (rendu toon + contours, caméra, contrôles)
- [x] 2. Monde voxel et biomes → île compacte par seed (biome unique, arènes, obstacles)
- [x] 3. Héros chibi-stickman (rig, animations, nage, planeur)
- [x] 4. Combat révisé (combo, finisher, garde, contre parfait, riposte, ki, roulade)
- [x] 5. Ennemis et vagues (5 mobs par biome + mini-boss, attaques télégraphiées et contrables)
- [x] 6. Boucle de run (5 zones / 8 vagues, mini-boss, boss final, récompenses, bilan, menace)
- [ ] Changement de DA (humains semi-réalistes cel-shading) : 1/5 abstraction du rig ✔ · 2/5 héros glTF + locomotion ✔ · 3/5 animations de combat ✔ · 4/5 ennemis humains ✔
- [ ] 7. Système d'objets
- [ ] 8. Synergies, fusion, styles, boss final
- [ ] 9. Méta-progression, menu, sauvegarde, sons
- [ ] 10. Équilibrage et optimisation

## Crédits
- Animations et mannequins : *Universal Animation Library* 1 & 2 — Quaternius (CC0)
- Coups de pied, esquives latérales, réactions directionnelles, saisie, garde : clips créés par images-clés (`src/data/authoredClips.js`)
