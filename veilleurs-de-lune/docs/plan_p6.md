# Plan P6 — Polish, sons, FR/EN, accessibilité, anti-triche serveur, bêta fermée

## Anti-triche serveur
| Sujet | Mesure |
|---|---|
| Achats | Reçu Google Play vérifié par le serveur (API Android Publisher, compte de service) ; registre des commandes idempotent ; le client ne verse un pack qu'après accord du serveur. Validateur simulé seulement hors production. |
| Gacha | En ligne, l'invocation est tirée par le serveur (portage JS de `GachaEngine`, RNG cryptographique, pity stocké serveur) ; vecteurs de taux communs client/serveur ; hors-ligne avec serveur configuré : invocation indisponible. Contrôle de vraisemblance des gemmes dépensées (signalement, pas de blocage). |
| Sauvegarde | Copie de sauvegarde chiffrée envoyée au serveur (récupération sur un autre appareil via code de transfert). |

## Sons
Table `data/config/audio.json` validée par schéma (chaque ID → fichier) ; effets UI, combat, invocation et 2 boucles musicales
générés en placeholders (`tools/gen_audio_placeholders.py`), listés dans `ASSETS_TODO.md`.

## FR/EN
Tests : chaque clé a ses deux langues, mêmes jetons de format (`%d`, `%s`) ; aucune clé inutilisée critique ; capture EN de chaque écran.

## Accessibilité
Paramètres : taille du texte (100/115/130 %), réduction des animations (secousses, ralentis, éclairs, parallaxe), daltonisme (rareté
lisible par libellé/forme), zones tactiles ≥ 88 px vérifiées par test.

## Performance (60 fps milieu de gamme)
Mode économie (30 fps, effets réduits), suppression des `queue_redraw` permanents, budget de nœuds en combat mesuré, compteur FPS en debug.

## Bêta fermée
Version 0.7.0, signalement de bug in-game (envoyé au serveur avec contexte), politique de confidentialité, guide de publication
(signature, piste de test interne Play Console), checklist de bêta.
