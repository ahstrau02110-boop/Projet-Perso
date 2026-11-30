# Rapport d'équilibrage — ch1

Généré par `tools/sim_balance.gd` · 1000 combats par étape · équipe de départ (Orme, Cendre, Selène, Aurèle) au niveau conseillé de l'étape, sans équipement ni étoile supplémentaire · ultimes en automatique.
Cibles : étapes 1-9 entre 70 et 95 % de victoire, boss entre 40 et 60 %.

| Étape | Niveau | Victoire | Cible | Durée moy. | Durée moy. victoire | Survivants moy. | Temps écoulé | OK |
|---|---|---|---|---|---|---|---|---|
| ch1_s01 | 1 | 81.1 % | 70-95 % | 30.3 s | 26.5 s | 3.11 | 0 | ✅ |
| ch1_s02 | 2 | 86.6 % | 70-95 % | 38.7 s | 37.5 s | 2.75 | 0 | ✅ |
| ch1_s03 | 3 | 85.8 % | 70-95 % | 30.5 s | 30.2 s | 2.57 | 0 | ✅ |
| ch1_s04 | 4 | 90.3 % | 70-95 % | 42.8 s | 42.1 s | 3.43 | 0 | ✅ |
| ch1_s05 | 5 | 84.7 % | 70-95 % | 29.9 s | 28.6 s | 2.85 | 2 | ✅ |
| ch1_s06 | 6 | 84.1 % | 70-95 % | 51.9 s | 49.9 s | 2.26 | 0 | ✅ |
| ch1_s07 | 7 | 83.8 % | 70-95 % | 49.9 s | 48.0 s | 3.46 | 27 | ✅ |
| ch1_s08 | 8 | 83.6 % | 70-95 % | 32.5 s | 31.6 s | 2.84 | 0 | ✅ |
| ch1_s09 | 9 | 84.4 % | 70-95 % | 45.4 s | 45.2 s | 2.31 | 0 | ✅ |
| ch1_s10 (boss) | 10 | 52.1 % | 40-60 % | 78.4 s | 73.8 s | 3.81 | 123 | ✅ |

## Formations

| Étape | Ennemis (niveau) |
|---|---|
| ch1_s01 | mist_specter (12), shadow_wolf (12) |
| ch1_s02 | mist_specter (13), mist_specter (13), phantom_sorcerer (13) |
| ch1_s03 | shadow_wolf (4), mist_specter (3), mist_specter (3) |
| ch1_s04 | ruin_golem (20), mist_specter (20), phantom_sorcerer (19) |
| ch1_s05 | ruin_golem (6), shadow_wolf (6), phantom_sorcerer (5), mist_specter (5) |
| ch1_s06 | cracked_gargoyle (29), spectral_warrior (28), phantom_sorcerer (28) |
| ch1_s07 | cracked_gargoyle (23), ruin_golem (22), mist_specter (22), phantom_sorcerer (22) |
| ch1_s08 | spectral_warrior (16), spectral_warrior (16), phantom_sorcerer (16), mist_specter (15) |
| ch1_s09 | cracked_gargoyle (15), spectral_warrior (15), phantom_sorcerer (15), phantom_sorcerer (15), mist_specter (14) |
| ch1_s10 | arch_guardian (22), mist_specter (22), phantom_sorcerer (21) |

## Notes

- « Temps écoulé » = combats perdus au plafond de 90 s (comptés comme défaites).
- Les niveaux ennemis sont calés par `tools/tune_stage_levels.gd` ; ils compensent la composition de chaque formation et seront rééchelonnés en P2 avec la courbe de progression des héros.
- Seeds : 1000003 × (i + 1), i = 0..n-1 (reproductible).

Temps de calcul : 274.5 s (27.45 ms par combat).

**Résultat : toutes les étapes dans la cible**
