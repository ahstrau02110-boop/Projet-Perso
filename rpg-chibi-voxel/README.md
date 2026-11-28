# Mollune

Roguelike de duels martiaux en 1 contre 1 : une ascension de 8 adversaires uniques dans des arènes soignées.
Combattants humains stylisés (glTF skinnés, cel-shading à contours encrés, halo lumineux). Vite + Three.js.

## Jouer en ligne
Version publiée (lien privé, partageable depuis claude.ai) : https://claude.ai/artifact/Q1AiSiUuLtR3jRqH6RiAyp

## Lancer
```bash
npm install
npm run dev      # développement
npm run build    # build statique dans dist/
```
Au lancement : menu principal (Jouer → choix du personnage, Dojo, Options, Profil). Graine de la run : `?seed=1234` ou `#seed-1234` dans l'URL (aléatoire sinon). `?dummies` : mannequins d'entraînement. `?voxel` : ancien rendu en cubes.

## Contrôles
- ZQSD / flèches : déplacement · Souris : caméra · Molette : zoom · Maj : courir
- Espace : sauter / planeur en l'air · Eau : Espace monter, C plonger
- Clic gauche : coups (maintenir = attaque lourde) · F : pieds · R : saisie, ou **exécution** quand la garde adverse est brisée
- Clic droit maintenu : garde · levée au bon moment = contre parfait (renvoie les projectiles), puis clic = riposte
- E : onde de ki (maintenir = charge) · 1 2 3 : sorts (coûtent du ki, gagné en frappant) · C + direction : esquive (roulade avant, pas arrière/latéraux)
- X : arme suivante · V : style de combat suivant · Tab : inventaire + synergies découvertes (info-bulles au survol quand la souris est libre)
- Échap : pause · F3 : debug

## Le duel
- **Posture** (barres centrales) : encaisser, bloquer ou être contré la remplit ; pleine = garde brisée.
- Garde adverse brisée → **R : exécution** cinématique. Ta posture brisée → tu es étourdi.
- « ! » orange qui blanchit = contre parfait possible ; « ! » **rouge** = coup imparable, il faut esquiver ; attention aux **feintes**.
- Entre deux duels : récompense, puis choix de la voie (feu de camp, marchand 🪙, entraînement, rencontre).

## Architecture
- `src/duel` : arène, caméra de duel, ascension, duellistes, posture, arènes et météo
- `src/core` : boucle, entrées, caméra, rendu (toon, contours, ciel, lumière)
- `src/world` : île (8x8 chunks), génération voxel, rendu low-poly (relief en facettes + décor instancié) ou voxel, physique
- `src/entities` : joueur, mobs, armes, accessoires de tenue, mannequins
  - `character/` : interface `Character` + `AnimationController` / `ActionHandle` (modèle interchangeable : rig procédural ou glTF skinné)
- `src/systems` : run, vagues, combat, sorts, reliques, effets visuels, vie/endurance, projectiles, particules
- `src/data` : contenu — armes/movesets (`weapons.js`), sorts (`spells.js`), reliques (`relics.js`), styles (`styles.js`), synergies (`synergies.js`), déblocages et personnages (`unlocks.js`), récompenses, événements d'animation, bestiaire
- `public/assets/characters`, `public/assets/animations` : modèles glTF/GLB et clips
- `src/audio` : sons et musique synthétisés (WebAudio, aucun fichier)
- `src/ui` : HUD, kit, menu principal · `src/workers` : génération en Web Worker · `src/dev` : outil de calibrage des impacts de clips

## Avancement (mode duel)
- [x] Duel 1v1 et caméra verrouillée · posture et exécutions · 10 duellistes (dont champion en 3 phases) · 7 arènes + post-traitement · interludes et monnaie de run

## Avancement (première version, monde ouvert)
- [x] 1. Socle (rendu toon + contours, caméra, contrôles)
- [x] 2. Monde voxel et biomes → île compacte par seed (biome unique, arènes, obstacles)
- [x] 3. Héros chibi-stickman (rig, animations, nage, planeur)
- [x] 4. Combat révisé (combo, finisher, garde, contre parfait, riposte, ki, roulade)
- [x] 5. Ennemis et vagues (5 mobs par biome + mini-boss, attaques télégraphiées et contrables)
- [x] 6. Boucle de run (5 zones / 8 vagues, mini-boss, boss final, récompenses, bilan, menace)
- [x] Changement de DA (humains semi-réalistes cel-shading) : rig abstrait, héros et ennemis glTF, animations de combat, terrain low-poly harmonisé
- [x] 7. Système d'objets (6 armes à movesets, 4 sorts à 3 niveaux, 14 reliques, raretés, UI de run)
- [x] 8. Synergies (8 cachées), fusion (armes/reliques niv. 1-3), 4 styles de combat (V), boss final à 3 phases
- [x] 9. Méta-progression (pétales 🌸, dojo, 3 personnages), menu, sauvegarde IndexedDB, sons et musique procéduraux, options (effets réduits, volumes, qualité)
- [x] 10. Équilibrage (courbe de difficulté plus douce, boss final allégé, raretés) et optimisation

## Performances (scène test : 13 ennemis + boss, avant → après la phase 10)
- Appels de dessin : 306 → 147 (terrain fusionné par blocs de 2x2 chunks, accessoires fusionnés par os)
- Triangles : 444k → 325k (ombres réelles pour le boss et les 3 ennemis les plus proches, taches d'ombre instanciées sinon)
- Animation LOD (mise à jour 1 frame sur 2 ou 3 au loin), résolution adaptative sous 50 FPS
- Mémoire stable : squelettes, accessoires et effets libérés à la disparition des ennemis

## Crédits
- Animations et mannequins : *Universal Animation Library* 1 & 2 — Quaternius (CC0)
- Coups de pied, esquives latérales, réactions directionnelles, saisie, garde : clips créés par images-clés (`src/data/authoredClips.js`)
