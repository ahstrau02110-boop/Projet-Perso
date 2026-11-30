// Sauvegarde en ligne (copie du dernier état envoyé) et transfert de compte vers un autre
// appareil par code à usage unique (valable 24 h).
import { randomInt } from "node:crypto";
import { ApiError } from "./util.js";
import { deviceHash } from "./auth.js";
import { tx } from "./db.js";

const MAX_SAVE = 512 * 1024;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O/1/I

export function putSave(ctx, body) {
  const data = JSON.stringify(body.data ?? null);
  if (!body.data || typeof body.data !== "object") throw new ApiError(400, "save_invalid");
  if (data.length > MAX_SAVE) throw new ApiError(413, "save_too_large");
  const version = Number(body.version) | 0;
  ctx.db.prepare(`INSERT INTO saves (player_id, data, version, t) VALUES (?, ?, ?, ?)
    ON CONFLICT(player_id) DO UPDATE SET data = excluded.data, version = excluded.version, t = excluded.t`).run(ctx.player, data, version, ctx.now);
  return { saved_at: ctx.now };
}

export function getSave(ctx) {
  const s = ctx.db.prepare("SELECT data, version, t FROM saves WHERE player_id = ?").get(ctx.player);
  if (!s) throw new ApiError(404, "no_save");
  return { data: JSON.parse(s.data), version: s.version, saved_at: s.t };
}

export function newTransferCode(ctx) {
  let code = "";
  for (let i = 0; i < 8; i++) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
  ctx.db.prepare("DELETE FROM transfer_codes WHERE player_id = ? OR expires < ?").run(ctx.player, ctx.now);
  ctx.db.prepare("INSERT INTO transfer_codes (code, player_id, expires) VALUES (?, ?, ?)").run(code, ctx.player, ctx.now + 86400);
  return { code, expires: ctx.now + 86400 };
}

// Sans jeton : le nouvel appareil présente le code et ses propres identifiants d'appareil.
export function redeem(ctx, body) {
  const code = String(body.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const device = String(body.device_id || "");
  const secret = String(body.secret || "");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(device) || secret.length < 16) throw new ApiError(400, "device_invalid");
  return tx(ctx.db, () => {
    const c = ctx.db.prepare("SELECT player_id, expires FROM transfer_codes WHERE code = ?").get(code);
    if (!c || c.expires < ctx.now) throw new ApiError(404, "code_invalid");
    ctx.db.prepare("DELETE FROM transfer_codes WHERE code = ?").run(code);
    ctx.db.prepare("INSERT OR REPLACE INTO devices (secret_hash, player_id, t) VALUES (?, ?, ?)").run(deviceHash(`${device}:${secret}`), c.player_id, ctx.now);
    return { player_id: c.player_id };
  });
}

// Signalement de bug / avis (bêta) : texte borné + contexte technique.
export function feedback(ctx, body) {
  const text = String(body.text || "").trim().slice(0, 2000);
  if (!text) throw new ApiError(400, "empty");
  const kind = ["bug", "idea", "other"].includes(body.kind) ? body.kind : "other";
  const context = JSON.stringify(body.context || {}).slice(0, 8000);
  const recent = ctx.db.prepare("SELECT COUNT(*) AS n FROM feedback WHERE player_id = ? AND t > ?").get(ctx.player, ctx.now - 3600).n;
  if (recent >= 10) throw new ApiError(429, "feedback_limit");
  ctx.db.prepare("INSERT INTO feedback (player_id, t, kind, text, context) VALUES (?, ?, ?, ?, ?)").run(ctx.player, ctx.now, kind, text, context);
  return { received: true };
}
