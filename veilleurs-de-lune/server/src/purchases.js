// Achats intégrés : le reçu Google Play est vérifié par le serveur avant tout versement.
// Registre idempotent (un jeton = une commande = un versement), limites de packs appliquées
// côté serveur, gemmes achetées comptées dans la vraisemblance du gacha.
import { createHash, createSign } from "node:crypto";
import { ApiError } from "./util.js";
import { tx } from "./db.js";

const hashToken = (t) => createHash("sha256").update(t).digest("hex");

// Validateur Google Play (API Android Publisher v3) via compte de service (JWT RS256).
// creds : JSON du compte de service ; packageName : identifiant de l'application.
export function makeGoogleValidator(creds, packageName, fetchImpl = fetch) {
  let cached = { token: "", exp: 0 };
  async function accessToken(now) {
    if (cached.token && cached.exp - 60 > now) return cached.token;
    const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
    const claims = Buffer.from(JSON.stringify({
      iss: creds.client_email, scope: "https://www.googleapis.com/auth/androidpublisher",
      aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
    })).toString("base64url");
    const sig = createSign("RSA-SHA256").update(`${header}.${claims}`).sign(creds.private_key, "base64url");
    const r = await fetchImpl("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${header}.${claims}.${sig}`,
    });
    const j = await r.json();
    cached = { token: j.access_token, exp: now + (j.expires_in || 3600) };
    return cached.token;
  }
  return async (sku, purchaseToken, now) => {
    const at = await accessToken(now);
    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(packageName)}/purchases/products/${encodeURIComponent(sku)}/tokens/${encodeURIComponent(purchaseToken)}`;
    const r = await fetchImpl(url, { headers: { authorization: `Bearer ${at}` } });
    if (!r.ok) return { ok: false, error: `store_${r.status}` };
    const p = await r.json();
    // purchaseState : 0 acheté, 1 annulé, 2 en attente
    if (p.purchaseState !== 0) return { ok: false, error: p.purchaseState === 2 ? "purchase_pending" : "purchase_cancelled" };
    return { ok: true, order_id: p.orderId, test: p.purchaseType === 0 };
  };
}

// Validateur simulé : builds de debug uniquement (refusé en production).
export function mockValidator() {
  return async (sku, purchaseToken) => {
    if (!String(purchaseToken).startsWith("mock-")) return { ok: false, error: "purchase_invalid" };
    return { ok: true, order_id: `MOCK.${purchaseToken}`, test: true };
  };
}

function packBySku(shop, sku) {
  return shop.packs.find((p) => p.sku === sku) || null;
}

export async function verify(ctx, body) {
  const { db, now, player, rules, purchaseValidator } = ctx;
  if (!purchaseValidator) throw new ApiError(503, "store_unavailable");
  const sku = String(body.sku || "");
  const token = String(body.purchase_token || "");
  const pack = packBySku(rules.shop, sku);
  if (!pack) throw new ApiError(404, "sku_unknown");
  if (token.length < 8 || token.length > 4096) throw new ApiError(400, "purchase_invalid");
  const th = hashToken(token);
  const already = db.prepare("SELECT order_id, player_id, pack_id FROM purchases WHERE token_hash = ?").get(th);
  if (already) {
    if (already.player_id !== player) throw new ApiError(409, "purchase_other_account");
    return { granted: false, duplicate: true, order_id: already.order_id, pack_id: already.pack_id };
  }
  const v = await purchaseValidator(sku, token, now);
  if (!v.ok) throw new ApiError(402, v.error || "purchase_invalid");
  return tx(db, () => {
    if (db.prepare("SELECT 1 FROM purchases WHERE order_id = ?").get(v.order_id)) throw new ApiError(409, "order_used");
    const count = db.prepare("SELECT COUNT(*) AS n FROM purchases WHERE player_id = ? AND pack_id = ?").get(player, pack.id).n;
    if (pack.limit && count >= pack.limit) throw new ApiError(409, "pack_limit");
    const first = count === 0 && pack.first_bonus;
    const gems = (pack.grant.gems || 0) + (first ? pack.first_bonus.gems || 0 : 0);
    db.prepare("INSERT INTO purchases (order_id, player_id, sku, pack_id, token_hash, gems, cents, t, test) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(v.order_id, player, sku, pack.id, th, gems, pack.price_cents, now, v.test ? 1 : 0);
    return { granted: true, order_id: v.order_id, pack_id: pack.id, first_bonus: !!first };
  });
}

export function history(ctx) {
  const rows = ctx.db.prepare("SELECT pack_id, COUNT(*) AS n FROM purchases WHERE player_id = ? GROUP BY pack_id").all(ctx.player);
  return { packs: Object.fromEntries(rows.map((r) => [r.pack_id, r.n])) };
}
