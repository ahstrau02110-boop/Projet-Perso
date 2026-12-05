# Dragonnet (nom provisoire) — Plan

## Vision
Un dragonnet éclot d'un œuf et évolue visuellement pendant la run (hitbox constante). Il affronte des armées de petits soldats jusqu'aux monstres légendaires (Gorgone…). Entre les runs, un repaire idle produit des ressources et débloque améliorations, espèces et armes.
DA : dragon chibi kawaii, couleurs vives.

**Piliers** : builds à synergies à découvrir · runs courtes (~15 min) · méta satisfaisante · lisibilité malgré le nombre d'ennemis.

---

## Boucle de run
- 20 vagues chronométrées, durée croissante. Boutique entre chaque vague (reroll, verrouillage d'items).
- 6 slots d'armes, amélioration par doublons (fusion de deux exemplaires identiques → niveau +1).
- XP / niveau en run, choix d'upgrade de stats à chaque niveau.
- Vague 10 : mini-boss. Vague 20 : boss (Gorgone).
- Après la victoire : **Terminer** (fin de run + récompenses de victoire) ou **Mode infini** (20 vagues de plus, difficulté multipliée, boss différent au palier suivant, nouveau choix à 40, 60, 80…).
- Mort en infini : ressources gagnées conservées, sans le bonus de victoire du palier en cours.

## Évolution du dragon (visuel uniquement)
5 stades par paliers de niveau (5 / 12 / 20 / 30) : œuf (spawn : l'œuf éclot) → dragonnet → jeune dragon → dragon adulte → forme ultime.
Flash + son à chaque évolution. Hitbox constante.
`DragonStageData` (.tres) : sprites, échelle visuelle, aura, niveau requis.

## Espèces (6)
Feu, Glace, Foudre, Poison, Roche, Lumière. Chacune : arme de départ, passif, stats orientées, palette.
Débloquées via les œufs du repaire. `SpeciesData` (.tres).

## Armes (20) — tags élément + type
| Élément | Armes |
|---|---|
| Feu | Souffle de feu (cône), Boule de feu (explosion), Pluie de braises (météores) |
| Glace | Souffle glacial (cône, ralentit), Stalactites (éventail perforant), Aura de givre |
| Foudre | Éclair en chaîne, Orbes statiques (orbitales), Coup de tonnerre (frappe retardée) |
| Poison | Crachat toxique (flaque), Nuage de spores (zone suivante), Épines venimeuses (tir circulaire) |
| Mêlée | Coup de queue (arc + recul), Griffes (rapide, crit), Charge (dash qui blesse) |
| Distance | Ailes tranchantes (boomerang d'air) |
| Roche | Éboulis (lent, étourdit), Carapace de pierre (bouclier orbital, renvoie) |
| Lumière/Trésor | Rayon solaire (laser continu), Pièces d'or lancées (dégâts selon l'or possédé) |

`WeaponData` : tags, dégâts, cadence, portée, 4 niveaux, statut appliqué, scène de comportement.

## Synergies (3 couches)
1. **Sets par tag** : 2/4/6 armes du même élément → bonus croissants (ex. 4 Feu : la brûlure se propage).
2. **Réactions de statuts** (`SynergyData`) :
   - Feu + Glace = Vapeur (zone qui aveugle et blesse)
   - Glace + Roche = Brisure (×2 sur gelés)
   - Glace + Foudre = Surcharge (la chaîne rebondit plus loin)
   - Poison + Feu = Explosion toxique
   - Poison + Foudre = propagation du poison par la chaîne
   - Lumière = amplifie tous les statuts actifs
3. **Fusions secrètes** : 2 armes précises au niveau max → arme évoluée (6 au lancement, recettes cachées).

**Grimoire (codex)** : chaque réaction/fusion découverte s'y inscrit, donne des gemmes à la première découverte et alimente l'idle.

## Idle / Repaire
- Deux monnaies séparées : **or** (runs + production du repaire) et **gemmes** (boss, élites, codex).
- Production hors-ligne calculée au retour via timestamp, plafonnée à 8 h.
- Améliorations permanentes (nid, trésor, bonus de départ, slots, stats de base) : rendements décroissants + plafonds.
- Œufs produits par le repaire → éclosion → nouvelle espèce jouable.
- Sauvegarde JSON versionnée.

## Ennemis
| Tier | Ennemis |
|---|---|
| 1 Soldats | lanciers, archers, boucliers |
| 2 Élites humaines | chevaliers, mages, catapultes |
| 3 Créatures | golems, harpies, minotaures |
| 4 Légendes | Gorgone, Hydre, Chimère, Cerbère, Kraken |

Boss : patterns lisibles (zones au sol, projectiles, invocations). Gorgone : zone de regard qui pétrifie/ralentit.

---

## Phases
Chaque phase est jouable et commitée avant la suivante. Fin de phase = scène de test lançable + reste à faire + points d'équilibrage.

### Phase 0 — Setup ✅
Projet Godot 4, git, CLAUDE.md, PLAN.md, autoloads vides, arborescence, scène de test.
**Fini quand** le projet se lance.
- Scène de test : `tests/test_phase_0.tscn` (scène principale, affiche l'état des autoloads).
- Validé : `godot --headless --path . --quit-after 5` → `[test_phase_0] autoloads OK`, aucun warning.
- Reste à faire : rien pour cette phase.
- Équilibrage : sans objet.

### Phase 1 — Cœur ✅
Déplacement, auto-visée, auto-tir, ennemi qui poursuit, PV, mort, drop de gemmes, XP/niveau, système de stats, pooling.
**Fini quand** on joue 2 min contre 100+ ennemis à 60 fps.
- Jeu : `scenes/arena/arena.tscn` (scène principale). ZQSD/WASD/flèches/stick gauche, choix de niveau à la souris, touches 1-3 ou manette, R pour rejouer.
- Tests : `tests/test_phase_1_systems.tscn` (stats, pool, XP, données) et `tests/test_phase_1_simulation.tscn` (bot 2 min invulnérable, puis 400 ennemis, puis mort).
- Mesures (CPU, hors rendu) : run 2 min ≈ 1 ms/frame en moyenne, jusqu'à 366 ennemis ; 400 ennemis ≈ 4 ms/frame en natif, boucle ennemis ≈ 3,5 ms/frame en WebAssembly.
- Reste à faire (phases suivantes) : vagues WaveData et boutique (P2), espèces/stades/statuts (P3), nombres de dégâts et juice (P6). Les FPS réels sur GPU sont à confirmer par Val (compteur en haut à droite).
- Équilibrage à tester :
  - Dragon : 20 PV, vitesse 420, ramassage 140 ; invulnérabilité 0,5 s après un coup.
  - Crachat de braise : 6 dégâts, 0,4 s, portée 520, perforation 1.
  - Lancier 5 PV / 150 vitesse / 2 dégâts ; Bouclier 14 PV / 105 / 3 (tirage 4:1).
  - Spawn : 1/s + 0,06/s par seconde écoulée, PV ennemis +25 %/min, plafond 400.
  - XP : (niveau + 3)² par niveau, +1 PV max auto par niveau ; 10 améliorations de niveau (valeurs dans `data/items/level_upgrades/`).

### Phase 2 — Boucle de run ✅
Spawner data-driven (`WaveData`), vagues 1-20, boutique (reroll, verrou), 6 slots, écran de fin, choix victoire/infini avec scaling.
- Jeu : `scenes/arena/arena.tscn`. Boucle : vague → choix de niveaux → boutique → vague suivante ; vague 20 → Victoire (Terminer / Infini).
- Données : `data/waves/run_config.tres` (20 vagues `wave_XX.tres`, boss de palier, infini, boutique), `data/items/shop/` (15 objets), `data/weapons/` (3 armes).
- Tests : `tests/test_phase_2_systems.tscn` (plans, infini, inventaire, boutique, récompenses) et `tests/test_phase_2_run.tscn` (20 vagues + vague 21 + mort, bot invulnérable à dégâts ×3).
- Équilibrage : `tests/balance_run.tscn` (bot qui fuit les ennemis, sans aide, journal par vague ; hors suite de tests, à lancer à la main).
  Dernière mesure : 3 victoires sur 4, morts autour des vagues 9-12, mini-boss 17-53 s, Gorgone 28-53 s, run ≈ 13-14 min hors boutique, CPU ≈ 0,5-0,8 ms/frame.
- Reste à faire (phases suivantes) : vrais comportements de boss et ennemis variés (P4), vente d'armes et effets spéciaux d'objets (non prévus pour l'instant), sauvegarde des récompenses (P5).
- Équilibrage à tester :
  - Rythme : vague 1 = 20 s, +2,5 s par vague, plafond 60 s ; débit 0,7 + 0,2/vague groupes/s (×1,8 en fin de vague).
  - PV ennemis : 1 + 0,2k + 0,03k² + 0,0015k³ (k = vague − 1) → ×1 / ×4,6 / ×23,2 aux vagues 1 / 10 / 20 ; dégâts +8 %/vague.
  - Boss : Capitaine 1 500 PV (vague 10), Gorgone 45 000 (vague 20), Hydre 60 000 (vague 40). Pour l'instant ils ne font que poursuivre.
  - Économie : 1 or par XP, prix +15 %/vague, relance 1 + 0,5 × vague (+1 par relance), 4 offres dont 45 % d'armes.
  - Infini : ×2 PV, ×1,5 dégâts, ×1,2 débit par palier. Bonus de victoire : 150 or et 10 gemmes × numéro du palier.
  - Le joueur devient très fort en fin de palier (50+ objets) : à surveiller avec les vrais tests.

### Phase 3 — Identité dragon + statuts ✅
Œuf qui éclot, 5 stades, statuts (brûlure, gel, poison, étourdissement…), 6 armes de base (Souffle de feu, Souffle glacial, Éclair en chaîne, Crachat toxique, Coup de queue, Éboulis).
- Statuts : `data/statuses/` (`StatusData` : dégâts sur la durée, ralentissement ou étourdissement ; durée, cumuls, réduction sur boss, teinte). `StatusSet` par ennemi, interrogeable (`has`, `stacks_of`) pour les réactions de la Phase 4.
- Armes : 4 comportements réutilisables (`projectile_weapon`, `cone_weapon` pour souffles et coup de queue, `chain_weapon`, `puddle_weapon`) ; chaque arme = un `.tres` (statut, chance, puissance, zone). Espèce Feu : Souffle de feu au départ.
- Dragon : `data/stages/` (`DragonStageData` : niveau requis, échelle, coquille, aura, son). Œuf qui tremble et éclot au début de la run (1,1 s), flash + son + annonce à chaque évolution, hitbox inchangée.
- Tests : `tests/test_phase_3_systems.tscn` (statuts, ennemi sous statut, données d'armes, stades) et `tests/test_phase_3_combat.tscn` (éclosion, chaque arme sur des mannequins, évolution jusqu'à la forme ultime, 400 ennemis + 6 armes : ≈ 3 ms/frame).
- Équilibrage : bot de `balance_run` revu (garde ses distances à ~70 % de la portée de sa plus courte arme au lieu de fuir à 350 px). Dernière mesure : 3 victoires sur 3, niveau 27-29 en fin de palier, vague 20 bouclée en ≈ 58 s, run ≈ 14 min.
- Reste à faire (phases suivantes) : réactions entre statuts et synergies (P4), sprites des 5 stades × 6 espèces (Val), vrais sons (P6), nombres de dégâts (P6).
- Équilibrage à tester :
  - Souffle de feu : 4 dégâts / 0,35 s, cône 55°, portée 280, brûlure 1,5 / 0,5 s pendant 3 s (non cumulable).
  - Souffle glacial : 3 / 0,4 s, cône 45°, portée 260, gel −50 % pendant 2 s (1 s sur boss).
  - Éclair en chaîne : 9 / 0,9 s, 3 cibles, rebond 220. Crachat toxique : flaque Ø150, 3 s, 2 dégâts / 0,5 s + poison 1/s cumulable ×10 pendant 4 s.
  - Coup de queue : 9 / 1,1 s, arc 220°, portée 170, gros recul. Éboulis : 14 / 1,5 s, lent (380 px/s), perfore 2, étourdit 1 s à 50 % (boss immunisés).
  - Le run paraît plus facile qu'en Phase 2 (armes de zone) ; la forme ultime (niveau 30) n'est atteinte qu'en infini.

### Phase 4 — Contenu ✅
20 armes, sets, réactions, 6 fusions, grimoire, 4 tiers d'ennemis, élites, mini-boss, Gorgone, 2-3 arènes.
- Armes : 20 en boutique (`data/weapons/`) + 6 fusionnées (`data/weapons/fusions/`, hors boutique). Nouveaux comportements : frappe différée (`strike_weapon`), aura, orbes (`orbit_weapon`, bloquent les projectiles), rayon (`beam_weapon`), ruée (`dash_weapon`) ; options de données : explosion, boomerang, nuage qui suit, dégâts selon l'or, bonus de critique.
- Éléments : feu, glace, foudre, poison, roche, lumière (`Element`), chacun avec sa stat de dégâts (`damage_<élément>`).
- Sets (`data/synergies/sets/`) : points = somme des niveaux des armes de l'élément, paliers 2/4/6 cumulatifs (bonus de stats ou statut amélioré : brûlure contagieuse, gel profond, venin, long étourdissement).
- Réactions (`data/synergies/reactions/`) : Vapeur, Brisure, Surcharge, Explosion toxique, Arc venimeux, Radiance. Délai de 0,4 s par ennemi.
- Fusions (`data/synergies/fusions/`) : deux armes au niveau max fusionnent en une arme niveau max (Souffle infernal, Blizzard, Tempête, Marais putride, Danse du dragon, Rayon doré).
- Grimoire : réactions et fusions découvertes sauvegardées (`SaveManager`, `user://save.json` v1), gemmes à la première découverte, consultable depuis le menu (« ??? » + indice sinon).
- Ennemis : attaques data-driven (`EnemyAttackData` : projectile, zone au sol annoncée, charge, invocation, regard) gérées par `HazardLayer` (tableaux, pas de nœuds). Tier 1 Lancier/Bouclier/Archer, tier 2 Chevalier/Mage/Catapulte, tier 3 Golem/Harpie (zigzag)/Minotaure, tier 4 Légendes.
- Élites : ×4 PV, ×1,5 dégâts, plus gros, anneau doré, 2 gemmes d'XP en plus et 1 gemme. Chance par vague : 0 (1-4), 1 % (5-9), 2 % (10-14), 3,5 % (15-20).
- Boss : Capitaine (vague 10 : charge, éventail, invoque des lanciers), Gorgone (vague 20 : regard qui ralentit, anneau de projectiles, archers), puis en infini Hydre, Chimère, Cerbère, Kraken. Rage sous 50 % PV (attaques ×1,5 plus fréquentes).
- Arènes (`data/arenas/`, choix au menu avec ← →) : Prairie 2400×1500, Toundra 3200×2000, Caldeira 1800×1150.
- Tests : `test_phase_4_weapons` (chaque arme, fusion en run, 400 ennemis + 6 armes ≈ 4 ms/frame), `test_phase_4_systems` (sets, statuts améliorés, fusions), `test_phase_4_reactions` (réactions, grimoire), `test_phase_4_enemies` (attaques, déplacements, élites, 6 boss, vagues), `test_main_menu` (arènes, grimoire).
- Équilibrage (bot `balance_run`, or 0,5/XP) : 0 victoire sur 3, morts vague 7 ; le bot n'achète qu'un ou deux objets et ne trouve jamais de 2ᵉ arme avant de mourir. Run assistée : Capitaine et Gorgone battus, run ≈ 13 min.
- Reste à faire : sprites ennemis/boss/armes (Val), sons des attaques (P6), choix d'arène à sauvegarder avec la méta (P5), économie à revoir (voir ci-dessous).
- Équilibrage à tester :
  - Or à 0,5/XP : la 2ᵉ arme arrive trop tard (première arme en boutique ≈ 22 or + 15 %/vague). Pistes : or de départ, armes moins chères, ou 0,75/XP.
  - Archers : 1,5 dégât, tir toutes les 3,2 s, projectiles à 260 px/s (adoucis : ils tuaient le bot dès la vague 4).
  - Boss de palier : PV inchangés (Gorgone 45 000, Hydre 60 000, Chimère/Cerbère 55 000, Kraken 65 000) mais ils attaquent désormais ; à ressentir manette en main.
  - Caldeira : petite arène, moins de place pour fuir (difficulté implicite, pas de bonus de récompense).

### Phase 5 — Idle ✅
Repaire, production hors-ligne, améliorations, œufs → 6 espèces, 2 monnaies, sauvegarde complète.
- Parcours : menu → **Repaire** (`scenes/lair/lair.tscn`) → run → fin de run (Repaire [Entrée] / Rejouer [R]). Repaire au clavier : Entrée pour partir, Échap pour le menu, ← → pour l'arène ; achats et éclosion à la souris.
- Méta : autoload `Meta` (production, achats, œufs, espèces, bonus de run, récompenses créditées à chaque fin de run, y compris en mourant). Sauvegarde `SaveManager` v2 (or, gemmes, niveaux d'améliorations, espèces, choix, couvoir, horodatage, statistiques), migration v1 → v2. Sur le web, le fichier est conservé dans le navigateur (IndexedDB).
- Améliorations (`data/lair/upgrades/`, `LairUpgradeData`) : Trésor (or/h), Nid douillet (incubation), Bourse de départ, Écailles robustes (PV), Griffes aiguisées (dégâts), Ailes agiles (vitesse), Flair du trésor (ramassage), Carapace (armure, gemmes), Œil du dragon (critique, gemmes), Râtelier (+1 emplacement d'arme, gemmes, 2 max). Rendements décroissants (×0,85-0,9 par niveau) et coûts croissants (×1,5-2,5), niveaux plafonnés.
- Production : 20 or/h et 25 points d'incubation/h de base, +5 % par entrée du grimoire, hors-ligne plafonné à 8 h, crédité au chargement (bilan affiché au repaire) et en direct toutes les 5 s au repaire.
- Œufs : 100 points (+50 % par œuf éclos), +3 points par vague terminée en run. Éclosion = espèce verrouillée au hasard ; une fois les 6 obtenues, 25 gemmes par œuf.
- Espèces (`data/species/`) : Feu, Glace, Foudre, Poison, Roche, Lumière ; arme de départ de l'élément, passif +15 % de dégâts de l'élément + un bonus (armure, vitesse, régénération, PV/−vitesse, critique). Sprites = le chibi de Val recoloré (`tools/gen_species.py`), à remplacer par de vrais sprites.
- Tests : `tests/test_phase_5_meta.tscn` (migration, améliorations, achats, hors-ligne, œufs, espèces, bonus en run, récompenses, relecture) et `tests/test_phase_5_lair.tscn` (repaire réel : bilan d'absence, achats, éclosion, choix, run avec bonus, mort, retour au repaire). Les scènes de `tests/` utilisent une sauvegarde séparée remise à zéro.
- Reste à faire : vrais sprites des 5 espèces et de l'œuf (Val), déblocage d'armes au repaire (non prévu pour l'instant), animation d'éclosion au repaire et sons (P6), réinitialisation de la sauvegarde dans les options (P6).
- Équilibrage à tester :
  - Une run moyenne (mort vague 12-16) rapporte ≈ 900-2 700 or : les premières améliorations (40-100 or) tombent dès la 1ʳᵉ run ; à surveiller, le repaire peut rendre le jeu facile vite (Griffes 10 niveaux ≈ +27 % dégâts, Écailles ≈ +16 PV).
  - Œufs : 1ᵉʳ œuf en ≈ 4 h d'absence ou 2-3 runs ; le 5ᵉ (dernière espèce) coûte 300 points.
  - Trésor : 20 → ≈ 215 or/h au niveau 10 ; 8 h hors-ligne ≈ 160 or au départ, ≈ 1 700 au maximum.
  - Râtelier en gemmes (40 puis 100) : les gemmes viennent des boss, élites et du grimoire.

### Phase 6 — Finition
Juice (hit-stop, screenshake, nombres de dégâts), audio, menus, options, équilibrage.

### Phase 7 — Export
Windows + web (itch.io).

---

## Décisions
- 20 vagues par palier, infini par blocs de 20.
- 6 espèces, 20 armes, 6 fusions.
- Or et gemmes séparés.
- Moteur validé sur Godot 4.3-stable (headless). Le projet doit rester compatible 4.3+.
- Phase 0 : scène principale provisoire = `tests/test_phase_0.tscn` (sera remplacée par le menu en Phase 6).
- Couches de collision : world, player, enemies, player_attacks, enemy_attacks, pickups (cf. CLAUDE.md).
- Builds Web + Windows mis en place dès la Phase 0 (Val n'a pas Godot) : chaque phase est jouable sur PC ou navigateur. La Phase 7 garde la publication itch.io et le polish d'export.
- Web exporté sans threads : pas besoin d'en-têtes COOP/COEP, fonctionne sur GitHub Pages et itch.io.
- Godot n'affiche pas les warnings GDScript à l'exécution : les warnings de typage/inutilisés sont réglés en **erreur** dans `project.godot`, donc détectés par les tests.
- Phase 1 : spawner continu temporaire (exports sur `EnemySpawner`), remplacé par WaveData en Phase 2.
- Arme de test Phase 1 : « Crachat de braise » (projectile simple), arme de départ provisoire de l'espèce Feu jusqu'au Souffle de feu (Phase 3).
- Armure : dégâts reçus × 10 / (10 + armure). Pas d'armure négative pour l'instant.
- Régénération : PV par seconde (stat `hp_regen`).
- Bonus automatique de +1 PV max par niveau, en plus du choix d'amélioration.
- Ennemis : déplacés par une boucle centrale (`EnemySpawner`) avec grille spatiale compacte ; séparation recalculée une frame sur deux. Grille dimensionnée pour des rayons ≤ 32 px : les gros ennemis (boss) auront leur propre logique.
- Ennemis en apparition (0,6 s) : semi-transparents, ni ciblables ni dangereux.
- Gemmes plafonnées à 250 : au-delà, l'XP s'ajoute à une gemme existante (couleur selon la valeur).
- Le compteur de FPS reste affiché dans le HUD jusqu'à la Phase 6 (debug).
- Phase 2 — vagues : une vague normale se termine au chrono ; une vague avec boss (10, 20…) se termine à la mort du boss (le chrono affiche « BOSS », les renforts continuent).
- Phase 2 — fin de vague : ennemis et projectiles retirés, gemmes restantes ramassées automatiquement, PV remis au max au début de la vague suivante.
- Phase 2 — niveaux : les choix d'amélioration sont proposés en fin de vague (un par niveau gagné), pas en plein combat (moins d'interruptions).
- Phase 2 — monnaie de run : chaque point d'XP ramassé donne aussi 0,75 or (`gold_per_xp` : 1 → 0,5 → 0,75 à la demande de Val ; bot qui esquive, Phase 4 : 1 victoire sur 3, morts vagues 12 et 16), dépensé en boutique. Récompense méta en fin de run = or total ramassé (dépenses non déduites) + gemmes des boss + bonus des paliers terminés. Dans le code, les gouttes d'XP s'appellent `Gem` : ce n'est pas la monnaie « gemmes ».
- Phase 2 — doublons : acheter une arme déjà possédée améliore l'exemplaire de plus bas niveau (max 4) au lieu de prendre un slot ; si tous sont au niveau 4 et que les 6 slots sont pleins, l'achat est impossible. Pas de vente d'arme.
- Phase 2 — boutique : 4 offres, verrou par offre (conservé entre relances et boutiques), prix et relance croissants. Les objets se cumulent sans limite.
- Phase 2 — boss : PV multipliés par le palier seulement (pas par la vague). Boss en boucle depuis la Phase 4 : Gorgone, Hydre, Chimère, Cerbère, Kraken.
- Phase 2 — armes de test « Stalactites » (éventail perforant) et « Épines venimeuses » (tir circulaire) : versions sans statut des armes de la Phase 4, pour tester les slots et doublons.

- Phase 3 — stades : 5 stades aux niveaux 1/5/12/20/30. Le premier (« Dragonnet en coquille ») est le dragon tout juste éclos, avec un reste de coquille ; l'œuf lui-même n'est que l'animation de départ (le joueur peut déjà bouger, les armes tirent).
- Phase 3 — statuts : un statut de dégâts tire sa puissance de l'arme (× niveau × stat Dégâts). Brûlure : rafraîchie, pas de cumul (garde la meilleure). Poison : cumulable. Gel : ralentit (le plus fort gagne). Étourdissement : immobile ; boss immunisés, gel réduit de moitié sur boss. Les dégâts de statut ne font ni flash ni recul.
- Phase 3 — Crachat de braise retiré de la boutique (reste en données pour les tests). Stalactites et Épines venimeuses restent sans statut jusqu'à la Phase 4.
- Phase 3 — sons d'éclosion et d'évolution générés (placeholders, `assets/audio/`), en attendant les vrais en Phase 6.
- DA validée par Val : chibi, contours bordeaux épais (#7A1E2B), couleurs chaudes et vives, grands yeux brillants (`assets/sprites/dragons/fire.svg`). Tout nouveau visuel suit cette DA. Un seul sprite pour les 5 stades en attendant mieux : seule l'échelle change.
- Phase 4 — sets : points = somme des niveaux (une arme niveau 3 compte 3) ; une arme multi-élément compte pour chacun. Paliers cumulatifs.
- Phase 4 — fusions : automatiques dès que les deux armes sont au niveau max ; le résultat prend la place de la première et libère un slot.
- Phase 4 — réactions : déclenchées par une frappe d'un élément sur un ennemi portant le statut d'un autre ; elles consomment le statut quand c'est indiqué. Découverte = gemmes une seule fois (grimoire).
- Phase 4 — attaques ennemies : projectiles, zones et regards ne sont pas des nœuds (tableaux dans `HazardLayer`, collisions par distance au dragon) pour tenir 300+ ennemis. Les orbes de Carapace de pierre détruisent les projectiles.
- Phase 4 — invocations : seulement pendant une vague active, plafond global de 450 ennemis.
- Phase 4 — 4ᵉ tier d'ennemis = les Légendes (boss) ; pas de soldats tier 4 pour l'instant.
- Phase 4 — arènes : seules la taille et la palette changent (décor purement visuel, sans obstacles).
- Menu d'accueil (`scenes/ui/main_menu.tscn`, scène principale) : Jouer (Entrée → repaire), Grimoire, Quitter masqué sur le web. Le choix d'arène est passé au repaire en Phase 5. Rejouer en fin de run relance directement l'arène.
- Phase 5 — récompenses : or et gemmes de la run (ramassés, sans déduire les dépenses) toujours crédités, victoire ou mort ; l'or de départ n'en fait pas partie.
- Phase 5 — espèces : une seule espèce au départ (Feu) ; les œufs sont la seule façon d'en débloquer, au hasard parmi les espèces manquantes.
- Phase 5 — production en direct : au repaire seulement (pas pendant les runs, où le temps compte comme absence au retour, plafonné à 8 h).
- Phase 5 — horloge reculée (changement d'heure, triche) : aucune production négative, l'horodatage est simplement remis à l'heure actuelle.

## À fournir par Val
Sprites du dragon (5 stades × 6 espèces ; Feu chibi fourni, un sprite pour tous les stades), ennemis, UI, sons. Placeholders en attendant.
