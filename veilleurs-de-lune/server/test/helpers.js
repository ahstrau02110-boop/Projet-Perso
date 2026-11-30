import { openDb } from "../src/db.js";
import { loadRules } from "../src/config.js";
import { createApp } from "../src/app.js";

export const T0 = 1_700_006_400; // mercredi 15/11/2023 00:00 UTC

// Application en mémoire avec horloge pilotable et vérificateur factice optionnel.
export function makeApp({ verifier = null, verify = "optional", bots = true, purchaseValidator = null } = {}) {
  const clock = { now: T0 };
  const rules = loadRules();
  if (!bots) rules.bots = [];
  const env = { secret: "test-secret", tokenTtl: 30 * 86400, verify };
  const db = openDb(":memory:");
  const app = createApp({ db, rules, env, verifier, purchaseValidator, clock: () => clock.now });
  let n = 0;
  const call = async (method, path, body, token) => {
    const r = await app.handle({ method, path, headers: token ? { authorization: `Bearer ${token}` } : {}, body });
    return { status: r.status, ...r.body };
  };
  const login = async (name) => {
    n += 1;
    const r = await call("POST", "/v1/auth/device", { device_id: `device_${name}_${n}`, secret: `secret-${name}-0123456789` });
    if (name) await call("PUT", "/v1/profile", { name }, r.token);
    return r.token;
  };
  return { app, db, rules, clock, call, login, device: (name) => ({ device_id: `device_${name}_x`, secret: `secret-${name}-0123456789` }) };
}

export const team = (power = 100) => [0, 1, 2, 3].map((slot) => ({
  kind: "hero", id: ["selene", "orme", "cendre", "aurele"][slot], slot, level: 10,
  stats: { hp: power * 10, atk: power, def: power / 2, spd: 100 },
}));
