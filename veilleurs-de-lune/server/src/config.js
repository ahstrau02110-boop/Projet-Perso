// Configuration : variables d'environnement + règles de jeu partagées avec le client
// (data/config/*.json du projet Godot, lues telles quelles).
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";

const here = dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = resolve(here, "..", "..");

function readJson(rel) {
  return JSON.parse(readFileSync(join(PROJECT_ROOT, rel), "utf8"));
}

export function loadRules() {
  const rules = {
    arena: readJson("data/config/arena.json"),
    guild: readJson("data/config/guild.json"),
    tower: readJson("data/config/tower.json"),
    shop: readJson("data/config/shop.json"),
    anticheat: readJson("server/data/anticheat.json"),
    bots: existsSync(join(PROJECT_ROOT, "server/data/bots.json")) ? readJson("server/data/bots.json").bots : [],
    banned: [],
  };
  const bw = join(PROJECT_ROOT, "server/data/banned_words.txt");
  if (existsSync(bw)) {
    rules.banned = readFileSync(bw, "utf8").split("\n").map((w) => w.trim().toLowerCase()).filter((w) => w && !w.startsWith("#"));
  }
  return rules;
}

export function loadEnv(env = process.env) {
  return {
    port: Number(env.VDL_PORT || 8787),
    host: env.VDL_HOST || "0.0.0.0",
    db: env.VDL_DB || join(PROJECT_ROOT, "server/data/vdl.sqlite"),
    // secret de signature des jetons : obligatoire en production
    secret: env.VDL_SECRET || randomBytes(32).toString("hex"),
    tokenTtl: Number(env.VDL_TOKEN_TTL || 7 * 24 * 3600),
    godot: env.VDL_GODOT || "",           // binaire Godot pour la vérification des combats
    verify: env.VDL_VERIFY || "optional", // required | optional | off
    production: env.NODE_ENV === "production",
    playCredentials: env.VDL_PLAY_CREDENTIALS || "", // chemin du JSON du compte de service Google Play
    packageName: env.VDL_PACKAGE || "com.veilleursdelune.game",
    purchaseMock: env.VDL_PURCHASE_MOCK === "1",
  };
}
