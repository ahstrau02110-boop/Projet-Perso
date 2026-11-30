import { randomBytes, randomInt } from "node:crypto";

export class ApiError extends Error {
  constructor(status, code, extra = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export const newId = (prefix) => `${prefix}_${randomBytes(9).toString("base64url")}`;
export const randomSeed = () => randomInt(1, 2 ** 31 - 1);

// Jour calendaire UTC (même clé que le client : AfkCalculator.day_key).
export function dayKey(unix) {
  return new Date(unix * 1000).toISOString().slice(0, 10);
}

// Pseudo : longueur bornée, lettres/chiffres/espace/_-', pas de mot interdit.
export function checkName(name, min, max, banned) {
  if (typeof name !== "string") throw new ApiError(400, "name_invalid");
  const n = name.trim().replace(/\s+/g, " ");
  if ([...n].length < min || [...n].length > max) throw new ApiError(400, "name_length");
  if (!/^[\p{L}\p{N} _\-']+$/u.test(n)) throw new ApiError(400, "name_chars");
  if (isBanned(n, banned)) throw new ApiError(400, "name_banned");
  return n;
}

export function isBanned(text, banned) {
  const low = text.toLowerCase();
  return banned.some((w) => low.includes(w));
}

// Remplace les mots interdits par des astérisques (discussion).
export function censor(text, banned) {
  let out = text;
  for (const w of banned) {
    out = out.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), (m) => "*".repeat(m.length));
  }
  return out;
}
