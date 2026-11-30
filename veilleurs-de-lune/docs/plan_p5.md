# Plan P5 — Social via backend (arène asynchrone, guilde)

## Backend (`server/`)
Node.js 22 sans dépendance (http, crypto, `node:sqlite`, `node:test`) : déployable partout (Docker fourni), testable en CI.
| Module | Rôle |
|---|---|
| `auth` | Compte anonyme par appareil (identifiant + secret aléatoire, haché côté serveur), jeton signé HMAC à durée limitée. |
| `arena` | Équipe de défense (instantané), 3 adversaires par tranche de cote, billets quotidiens, combat = graine + adversaire fixés par le serveur, Elo (attaquant K, défenseur K/2), classement, journal, récompense quotidienne par rang. Bots générés depuis les données du jeu. |
| `verify` | Anti-triche : le serveur rejoue le combat avec le vrai simulateur (Godot headless, `tools/verify_battle.gd`) et compare vainqueur + empreinte du journal. |
| `guild` | Création, recherche, adhésion (ouverte ou sur demande), rôles (chef, officier, membre), exclusion, promotion, discussion, présence quotidienne → XP et niveau de guilde, récompenses. |
| `leaderboard` | Classement de la tour. |
Règles et récompenses dans `data/config/arena.json` et `data/config/guild.json`, lues par le client ET le serveur.

## Client
`HttpBackend` (requêtes asynchrones, jeton, reprise sur 401, hors-ligne propre) derrière `IBackend` ; URL du serveur dans les paramètres du projet
(`--backend=` en debug). Combat d'arène = mode `arena` du simulateur (graine et défense imposées), résultat envoyé au serveur.

## UI
Arène (cote, rang, billets, 3 adversaires, défense, classement, journal, récompense du jour), écran Guilde (création, recherche, membres, discussion,
présence), pseudo à la première connexion sociale, état hors-ligne explicite.

## Tests
Serveur (`node --test`) : auth, Elo, adversaires, billets, vérification, guildes (rôles, droits, limites), discussion, classement.
Client (GUT) : Elo et règles partagées, mode arène déterministe, vérificateur. Bout en bout en CI : serveur réel + client Godot.
