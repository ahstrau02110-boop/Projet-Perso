// Point d'entrée : node src/main.js (variables VDL_* : voir server/README.md).
import { createServer } from "node:http";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { loadEnv, loadRules } from "./config.js";
import { openDb } from "./db.js";
import { createApp, nodeHandler } from "./app.js";
import { makeGodotVerifier } from "./verify.js";
import { readFileSync } from "node:fs";
import { makeGoogleValidator, mockValidator } from "./purchases.js";

const env = loadEnv();
if (env.production && !process.env.VDL_SECRET) {
  console.error("VDL_SECRET est obligatoire en production");
  process.exit(1);
}
mkdirSync(dirname(env.db), { recursive: true });
const db = openDb(env.db);
// achats : Google Play si identifiants fournis ; validateur simulé seulement hors production
let purchaseValidator = null;
if (env.playCredentials) purchaseValidator = makeGoogleValidator(JSON.parse(readFileSync(env.playCredentials, "utf8")), env.packageName);
else if (env.purchaseMock && !env.production) purchaseValidator = mockValidator();
const app = createApp({ db, rules: loadRules(), env, verifier: makeGodotVerifier(env.godot), purchaseValidator });
createServer(nodeHandler(app)).listen(env.port, env.host, () => {
  console.log(`Veilleurs de Lune — serveur sur ${env.host}:${env.port} (vérification : ${env.godot ? env.verify : "indisponible"})`);
});
