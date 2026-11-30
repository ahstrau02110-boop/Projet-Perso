# Plan P4 — Tour, donjons, quêtes, boutique, onboarding

## Logique (pure, testée)
| Module | Rôle |
|---|---|
| `QuestTracker` | Compteurs de vie (`stats`) incrémentés par toutes les actions de jeu (combat, invocation, AFK, montée de niveau…) + records (`best`). Aucune dépendance aux données. |
| `QuestService` | Quêtes quotidiennes / hebdomadaires (progression = compteur − ligne de base de la période), succès (compteurs de vie), points d'activité et coffres de palier, réinitialisation au changement de jour/semaine UTC. |
| `TowerService` | Tour infinie : étage généré de façon déterministe à partir de l'étage seul (même tour pour tous les joueurs → classement P5), niveau ennemi croissant, boss tous les 10 étages, récompenses par étage + paliers. |
| `DungeonService` | Donjons quotidiens par jour de semaine (or, savoir, forge), paliers de difficulté, 2 entrées/jour par donjon (une défaite ne coûte rien), balayage d'un palier déjà vaincu. |
| `ShopService` | Marché à rotation quotidienne (seedé par joueur + jour), achats limités, rafraîchissement payant ; packs (premier achat doublé, limites), pubs récompensées plafonnées. |
| `PurchaseService` | Interface magasin : fournisseur simulé en debug uniquement ; Google Play Billing + validation serveur en P5/P6. Aucun octroi sans reçu validé. |
| `Unlocks` | Déblocage progressif des fonctions (étape de campagne requise). |
| `OnboardingFlow` | Machine à états des étapes guidées (données), avance sur événements, reprise après redémarrage. |
| Bannière novice | 10 tirages max, légendaire garanti au 10e, légendaire non possédé en priorité (`new_legendary_first`). |

## Données
`config/tower.json` · `dungeons/*.json` · `quests/*.json` · `config/quests.json` (coffres d'activité) · `config/shop.json` (marché, packs, pubs) ·
`config/onboarding.json` (étapes + déblocages) · `banners/beginner.json` · parchemin novice. Sauvegarde v3 (migration M0002 : les joueurs existants
sautent l'onboarding).

## Combat
`Session` généralisée en modes (`campaign`, `tower`, `dungeon`) : setup, titre, décor, résultat, « suivant » / « réessayer » propres à chaque mode ;
le mode est enregistré dans le setup (replay).

## UI
Accueil : raccourcis Tour / Donjons / Quêtes (verrouillés avec la condition affichée). Écran Tour (étage courant, ennemis, récompenses, paliers),
écran Donjons (onglets du jour, paliers, entrées restantes, balayage), Quêtes (quotidiennes, hebdo, succès, coffres d'activité), Boutique (marché,
gemmes, offres). Overlay de tutoriel : voile avec découpe sur l'élément ciblé, main animée, bulle du guide ; ancres posées par les écrans.

## Onboarding (≈ 3 min)
Accueil du guide → combat 1-1 → invocation novice x10 (légendaire garanti) → équipe auto → monter un héros → combat 1-2 → coffre AFK → fin
(quêtes débloquées). Chaque étape se valide par l'action réelle ; reprise à l'étape en cours si l'app est fermée.

## Tests
Quêtes (progression, reset jour/semaine, réclamation unique, coffres), tour (déterminisme, croissance, récompenses une fois), donjons (entrées, reset,
jours d'ouverture, balayage), boutique (rotation stable dans la journée, achat atomique, limites, premier achat doublé une seule fois), novice
(légendaire au plus tard au 10e tirage pour 10 000 joueurs, Nérée pour un nouveau joueur), déblocages, onboarding, migration v2 → v3.

## Équilibrage
Simulateur : quêtes quotidiennes, donjons, tour et marché intégrés aux 3 profils → `balance/report_p4.md` ; tour calibrée (étage atteignable par profil).
