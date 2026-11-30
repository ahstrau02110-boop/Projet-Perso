// Point d'entrée : node src/main.js (variables VDL_* : voir server/README.md).
import { createServer } from "node:http";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { loadEnv, loadRules } from "./config.js";
import { openDb } from "./db.js";
import { createApp, nodeHandler } from "./app.js";
import { makeGodotVerifier } from "./verify.js";

const env = loadEnv();
if (env.production && !process.env.VDL_SECRET) {
  console.error("VDL_SECRET est obligatoire en production");
  process.exit(1);
}
mkdirSync(dirname(env.db), { recursive: true });
const db = openDb(env.db);
const app = createApp({ db, rules: loadRules(), env, verifier: makeGodotVerifier(env.godot) });
createServer(nodeHandler(app)).listen(env.port, env.host, () => {
  console.log(`Veilleurs de Lune — serveur sur ${env.host}:${env.port} (vérification : ${env.godot ? env.verify : "indisponible"})`);
});
