# Rapport d'équilibrage — ch2

Généré par `tools/sim_balance.gd` · 1000 combats par étape · équipe de départ (Orme, Cendre, Selène, Aurèle) au niveau conseillé de l'étape, sans équipement ni étoile supplémentaire · ultimes en automatique.
Cibles : étapes 1-9 entre 70 et 95 % de victoire, boss entre 40 et 60 %.

| Étape | Niveau | Victoire | Cible | Durée moy. | Durée moy. victoire | Survivants moy. | Temps écoulé | OK |
|---|---|---|---|---|---|---|---|---|
| ch2_s01 | 12 | 80.7 % | 70-95 % | 43.0 s | 41.2 s | 2.88 | 0 | ✅ |
| ch2_s02 | 14 | 84.3 % | 70-95 % | 27.6 s | 25.5 s | 2.78 | 0 | ✅ |
| ch2_s03 | 16 | 82.0 % | 70-95 % | 51.3 s | 50.8 s | 2.76 | 15 | ✅ |
| ch2_s04 | 18 | 86.9 % | 70-95 % | 46.4 s | 44.1 s | 2.80 | 11 | ✅ |
| ch2_s05 | 20 | 81.5 % | 70-95 % | 47.2 s | 46.1 s | 2.29 | 0 | ✅ |
| ch2_s06 | 22 | 77.9 % | 70-95 % | 56.6 s | 55.5 s | 2.54 | 15 | ✅ |
| ch2_s07 | 24 | 85.3 % | 70-95 % | 52.5 s | 51.0 s | 2.21 | 0 | ✅ |
| ch2_s08 | 26 | 78.4 % | 70-95 % | 43.2 s | 42.2 s | 3.79 | 0 | ✅ |
| ch2_s09 | 28 | 71.5 % | 70-95 % | 50.7 s | 48.6 s | 2.31 | 1 | ✅ |
| ch2_s10 (boss) | 30 | 54.1 % | 40-60 % | 86.3 s | 83.2 s | 3.00 | 459 | ✅ |

## Formations

| Étape | Ennemis (niveau) |
|---|---|
| ch2_s01 | spectral_warrior (40), mist_specter (40), mist_specter (40) |
| ch2_s02 | shadow_wolf (27), shadow_wolf (26), phantom_sorcerer (26) |
| ch2_s03 | ruin_golem (49), spectral_warrior (49), phantom_sorcerer (49), mist_specter (48) |
| ch2_s04 | cracked_gargoyle (49), shadow_wolf (49), mist_specter (49) |
| ch2_s05 | spectral_warrior (62), spectral_warrior (62), phantom_sorcerer (62), phantom_sorcerer (61) |
| ch2_s06 | cracked_gargoyle (71), spectral_warrior (71), phantom_sorcerer (71), mist_specter (70) |
| ch2_s07 | shadow_wolf (39), spectral_warrior (39), mist_specter (39), phantom_sorcerer (39), mist_specter (39) |
| ch2_s08 | cracked_gargoyle (59), spectral_warrior (59), phantom_sorcerer (58), shadow_wolf (58), phantom_sorcerer (58) |
| ch2_s09 | spectral_warrior (48), cracked_gargoyle (48), shadow_wolf (47), phantom_sorcerer (47), mist_specter (47) |
| ch2_s10 | gargoyle_matriarch (71), phantom_sorcerer (70), mist_specter (70) |

## Notes

- « Temps écoulé » = combats perdus au plafond de 90 s (comptés comme défaites).
- Les niveaux ennemis sont calés par `tools/tune_stage_levels.gd` ; ils compensent la composition de chaque formation et seront rééchelonnés en P2 avec la courbe de progression des héros.
- Seeds : 1000003 × (i + 1), i = 0..n-1 (reproductible).

Temps de calcul : 330.2 s (33.02 ms par combat).

**Résultat : toutes les étapes dans la cible**
