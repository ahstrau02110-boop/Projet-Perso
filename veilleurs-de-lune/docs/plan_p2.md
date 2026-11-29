# Plan P2 — Progression, équipement, campagne, AFK, sauvegarde

## Logique (pure, `scripts/game/`, testée)
| Module | Rôle |
|---|---|
| `GameState` | Accès typé à l'état sauvegardé (héros possédés, inventaire, campagne, AFK) |
| `Wallet` | Monnaies et matériaux : crédit, débit atomique (tout ou rien), journal |
| `HeroProgression` | Coûts de niveau (courbes), plafond par étoiles/éveil, étoiles (fragments), éveil, stats finales, puissance |
| `EquipmentSystem` | Équiper/retirer, amélioration (coûts, niveau max par rareté), bonus de sets 2/4 pièces |
| `Rewards` | Versement de récompenses (monnaies, objets, équipement tiré au sort de façon déterministe) |
| `CampaignProgress` | Étapes terminées, première victoire unique, chapitres débloqués, étape AFK courante |
| `AfkCalculator` | Gains hors-ligne à la minute, plafond 12 h, butin attendu + tirage seedé, réclamation rapide limitée/jour |
| `TeamBuilder.team_from_state` | Équipe de combat depuis la sauvegarde (niveaux, étoiles, éveil, équipement) |

## Données
`config/progression.json` (courbes, plafonds, étoiles, éveil, AFK, équipement) · `items/` (matériaux, fragments) ·
`equipment/` (32 pièces : 2 sets × 4 emplacements × 4 raretés) · `sets/` · étapes : `afk` (taux) + objets en première victoire ·
chapitre 2 (10 étapes, boss BOSS-02).

## Sauvegarde v2
`heroes`, `inventory` (matériaux, équipement instancié), `formation`, `campaign`, `afk` + migration v1 → v2.

## UI
Écran Héros (grille de cartes à cadre de rareté) → fiche héros (niveau, étoiles, éveil, stats, 4 emplacements, compétences),
sélecteur d'équipement, coffre AFK sur l'accueil (réclamer, réclamation rapide), choix du chapitre, récompenses de victoire versées.

## Équilibrage
`balance/progression.md` (courbes) + `tools/sim_progression.gd` : 3 profils (non payant, petit, gros payant) rejouent
connexions, AFK, dépenses et combats réels → temps par chapitre (`balance/report_p2.md`).

## Tickets (ordre)
1. Schémas + données (progression, objets, équipement, sets, AFK, chapitre 2) · 2. GameState + Wallet + migration v2 ·
3. HeroProgression · 4. EquipmentSystem · 5. Rewards + CampaignProgress · 6. AfkCalculator · 7. team_from_state ·
8. Tests (économie, progression, équipement, AFK, sauvegarde) · 9. UI Héros + fiche + équipement · 10. Coffre AFK + campagne ·
11. Simulateur de progression + rapport · 12. Placeholders (icônes objets/équipement, BOSS-02) · 13. Docs, APK, CI.
