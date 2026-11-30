// Comptes anonymes par appareil : identifiant + secret aléatoire (haché, jamais stocké en clair).
// Jeton = base64url(charge) + "." + HMAC-SHA256(charge), expirant.
import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { ApiError, newId } from "./util.js";

const b64 = (s) => Buffer.from(s).toString("base64url");
const hash = (s) => createHash("sha256").update(s).digest("hex");

export function sign(payload, secret) {
  const body = b64(JSON.stringify(payload));
  const mac = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function verifyToken(token, secret, now) {
  if (typeof token !== "string" || !token.includes(".")) throw new ApiError(401, "token_missing");
  const [body, mac] = token.split(".");
  const expect = createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(expect);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new ApiError(401, "token_invalid");
  const p = JSON.parse(Buffer.from(body, "base64url").toString());
  if (p.exp < now) throw new ApiError(401, "token_expired");
  return p.p;
}

// Connexion ou création. device_id et secret viennent du client (aléatoires, sauvegardés).
export function deviceLogin(ctx, body) {
  const { db, env, now } = ctx;
  const deviceId = String(body.device_id || "");
  const secret = String(body.secret || "");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(deviceId) || secret.length < 16 || secret.length > 128) {
    throw new ApiError(400, "device_invalid");
  }
  const sh = hash(`${deviceId}:${secret}`);
  // un appareil rattaché à un compte par un code de transfert prime sur son compte d'origine
  let row = db.prepare("SELECT player_id AS id FROM devices WHERE secret_hash = ?").get(sh)
    || db.prepare("SELECT id, secret_hash FROM players WHERE secret_hash = ?").get(sh);
  if (!row) {
    // un même appareil ne crée qu'un compte : le hachage identifie le couple (appareil, secret)
    const id = newId("p");
    db.prepare("INSERT INTO players (id, secret_hash, created, last_seen) VALUES (?, ?, ?, ?)").run(id, sh, now, now);
    row = { id };
  }
  db.prepare("UPDATE players SET last_seen = ? WHERE id = ?").run(now, row.id);
  const token = sign({ p: row.id, exp: now + env.tokenTtl }, env.secret);
  return { player_id: row.id, token, expires: now + env.tokenTtl, server_time: now };
}

export const deviceHash = hash;
