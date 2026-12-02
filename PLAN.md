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

### Phase 1 — Cœur
Déplacement, auto-visée, auto-tir, ennemi qui poursuit, PV, mort, drop de gemmes, XP/niveau, système de stats, pooling.
**Fini quand** on joue 2 min contre 100+ ennemis à 60 fps.

### Phase 2 — Boucle de run
Spawner data-driven (`WaveData`), vagues 1-20, boutique (reroll, verrou), 6 slots, écran de fin, choix victoire/infini avec scaling.

### Phase 3 — Identité dragon + statuts
Œuf qui éclot, 5 stades, statuts (brûlure, gel, poison, étourdissement…), 6 armes de base (Souffle de feu, Souffle glacial, Éclair en chaîne, Crachat toxique, Coup de queue, Éboulis).

### Phase 4 — Contenu
20 armes, sets, réactions, 6 fusions, grimoire, 4 tiers d'ennemis, élites, mini-boss, Gorgone, 2-3 arènes.

### Phase 5 — Idle
Repaire, production hors-ligne, améliorations, œufs → 6 espèces, 2 monnaies, sauvegarde complète.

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

## À fournir par Val
Sprites du dragon (5 stades × 6 espèces), ennemis, UI, sons. Placeholders en attendant.
