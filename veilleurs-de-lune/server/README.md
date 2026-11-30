# Backend de Veilleurs de Lune

Node.js 22, sans dépendance (`node:http`, `node:crypto`, `node:sqlite`, `node:test`).
Comptes anonymes par appareil, arène asynchrone, guildes, classement de la tour.
Les règles (arène, guilde, tour) sont lues dans `../data/config/*.json`, comme le client.

## Lancer
```bash
cd server
npm test                       # tests unitaires et d'API
VDL_GODOT=godot npm start      # serveur sur :8787 avec vérification des combats
```
Client en debug : `godot --path . -- --backend=http://127.0.0.1:8787` ; en release : paramètre de projet `vdl/backend_url` (HTTPS obligatoire sur Android).

## Variables
| Variable | Rôle | Défaut |
|---|---|---|
| `VDL_PORT` / `VDL_HOST` | écoute | 8787 / 0.0.0.0 |
| `VDL_DB` | fichier SQLite | `server/data/vdl.sqlite` |
| `VDL_SECRET` | clé de signature des jetons (**obligatoire** en production) | aléatoire au démarrage |
| `VDL_TOKEN_TTL` | durée des jetons (s) | 7 jours |
| `VDL_GODOT` | binaire Godot pour rejouer les combats d'arène | — |
| `VDL_VERIFY` | `required` (refus si pas de vérificateur), `optional`, `off` | optional |

## Anti-triche (arène)
Le serveur fixe la graine et la défense adverse. Le client renvoie son résultat, l'empreinte du journal de combat et ses ultimes manuels ;
le serveur rejoue le combat avec le vrai simulateur (`tools/verify_battle.gd`) et refuse tout écart (`result_mismatch`).
Limites connues (P6) : les statistiques de l'équipe sont calculées par le client (bornées et contrôlées, pas recalculées) ;
les récompenses sont versées dans la sauvegarde locale.

## Déploiement
`docker build -f server/Dockerfile -t vdl-server .` depuis la racine du projet Godot, puis un hébergement avec volume persistant
(`/data`) et HTTPS en frontal (Fly.io, Render, VPS + Caddy…).

## API v1 (JSON, `Authorization: Bearer <jeton>`)
| Méthode | Chemin | Rôle |
|---|---|---|
| POST | `/v1/auth/device` | `{device_id, secret}` → `{player_id, token, server_time}` |
| GET | `/v1/time`, `/v1/config` | heure serveur, règles publiques |
| GET/PUT | `/v1/profile` | pseudo, puissance |
| GET | `/v1/arena` | cote, rang, billets, victoires/défaites |
| PUT | `/v1/arena/defense` | équipe de défense |
| GET | `/v1/arena/opponents[?refresh=1]` | 3 adversaires |
| POST | `/v1/arena/fight` | billet + graine + défense adverse |
| POST | `/v1/arena/result` | `{ticket, won, digest, inputs}` → cote, gains |
| GET | `/v1/arena/leaderboard`, `/v1/arena/log` | classement, journal |
| POST | `/v1/arena/claim` | récompense quotidienne par rang |
| GET/POST | `/v1/guilds`, `/v1/guilds/mine` | recherche, création, ma guilde |
| PATCH | `/v1/guilds/:id` | description, adhésion libre, puissance minimale |
| POST | `/v1/guilds/:id/{join,leave,kick,role,checkin}` | adhésion, départ, exclusion, rôles, présence |
| POST | `/v1/guilds/:id/requests/:player/{accept,reject}` | demandes |
| GET/POST | `/v1/guilds/:id/chat` | discussion |
| GET/POST | `/v1/leaderboard/tower` | classement de la tour |
