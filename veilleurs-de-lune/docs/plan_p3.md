# Plan P3 — Gacha complet et collection

## Logique (pure, testée)
| Module | Rôle |
|---|---|
| `GachaEngine` | Un tirage : taux de base, pity doux (hausse linéaire du taux légendaire), pity dur, épique garanti tous les N, 50/50 vedette + garantie après 50/50 perdu. RNG passé en paramètre. |
| `GachaMath` | Taux consolidés exacts (chaîne de Markov sur le compteur de pity) affichés à côté des taux de base. |
| `GachaService` | Coût (parchemins d'abord, sinon gemmes), x1/x10, compteurs de pity par groupe, doublons → fragments, nouveaux héros, historique (100 derniers). RNG seedé par (joueur, bannière, n° de tirage). |
| `Formation` | Placement 5 slots (2 avant, 3 arrière), validations, équipe automatique par puissance. |

## Données
`banners/` (standard + vedette Nérée : taux, pool explicite, pity, coûts) · `config/progression.json › gacha` (fragments par doublon, taille d'historique) ·
8 nouveaux héros (dont la faction Abysse) + 32 compétences · parchemins d'invocation · fragments des nouveaux héros.

## Tests
Moteur (pity dur jamais dépassé, garantie épique, garantie vedette), **1 000 000 de tirages** : taux légendaire/épique consolidés = calcul exact,
part de la vedette parmi les légendaires = 2/3 (50/50 + garantie), doublons, coûts atomiques, historique, déterminisme.

## UI
Écran Invocation (onglets de bannière, art vedette, compteur de pity, x1/x10, taux, historique), animation de tirage (cristal, éclair à la
couleur de rareté, révélation des cartes), collection (tous les héros, non obtenus en silhouette, filtres de faction), éditeur d'équipe.

## Équilibrage
Gemmes et parchemins dans les récompenses ; le simulateur de progression invoque et compose l'équipe automatiquement → `balance/report_p3.md`.
