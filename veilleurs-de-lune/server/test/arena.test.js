import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeApp, team } from "./helpers.js";
import { deltas, expected, rewardsForRank } from "../src/elo.js";
import { PROJECT_ROOT } from "../src/config.js";

test("Elo : vecteurs partagés avec le client", () => {
  const v = JSON.parse(readFileSync(`${PROJECT_ROOT}/tests/fixtures/elo_vectors.json`, "utf8"));
  for (const c of v.cases) {
    const d = deltas(c.ra, c.rd, c.won, v.config);
    assert.deepEqual([d.attacker, d.defender], [c.da, c.dd], JSON.stringify(c));
  }
  assert.ok(Math.abs(expected(1000, 1000) - 0.5) < 1e-9);
});

test("récompense quotidienne par rang", () => {
  const { rules } = makeApp({ bots: false });
  assert.equal(rewardsForRank(1, rules.arena).gems, 200);
  assert.equal(rewardsForRank(7, rules.arena).gems, 120);
  assert.equal(rewardsForRank(5000, rules.arena).gems, 30);
});

async function ready() {
  const t = makeApp();
  const tok = await t.login("Attaquant");
  await t.call("PUT", "/v1/arena/defense", { team: team(), power: 4000 }, tok);
  return { ...t, tok };
}

test("bots présents et adversaires proposés dans la fenêtre", async () => {
  const { call, tok, rules } = await ready();
  const s = await call("GET", "/v1/arena", null, tok);
  assert.equal(s.rating, rules.arena.start_rating);
  assert.equal(s.tickets, rules.arena.daily_tickets);
  const o = await call("GET", "/v1/arena/opponents", null, tok);
  assert.equal(o.opponents.length, rules.arena.opponents);
  for (const x of o.opponents) assert.ok(Math.abs(x.rating - s.rating) <= rules.arena.windows.at(-1));
  assert.equal(new Set(o.opponents.map((x) => x.id)).size, o.opponents.length, "adversaires distincts");
  const again = await call("GET", "/v1/arena/opponents", null, tok);
  assert.deepEqual(again.opponents.map((x) => x.id), o.opponents.map((x) => x.id), "liste stable sans rafraîchissement");
  assert.equal((await call("GET", "/v1/arena/opponents?refresh=1", null, tok)).error, "refresh_cooldown");
});

test("combat : billet consommé, graine et défense imposées, cote mise à jour", async () => {
  const { call, tok } = await ready();
  const o = (await call("GET", "/v1/arena/opponents", null, tok)).opponents[0];
  const f = await call("POST", "/v1/arena/fight", { opponent_id: o.id, team: team() }, tok);
  assert.equal(f.status, 200);
  assert.ok(f.seed > 0 && f.team_b.length > 0);
  assert.equal((await call("GET", "/v1/arena", null, tok)).tickets, 4);
  const r = await call("POST", "/v1/arena/result", { ticket: f.ticket, won: true, inputs: [] }, tok);
  assert.equal(r.won, true);
  assert.ok(r.delta > 0);
  assert.equal(r.verified, false, "sans vérificateur (mode optionnel)");
  assert.equal((await call("POST", "/v1/arena/result", { ticket: f.ticket, won: true }, tok)).error, "ticket_used");
  const log = await call("GET", "/v1/arena/log", null, tok);
  assert.equal(log.entries[0].opponent, o.name);
});

test("adversaire non proposé, billets épuisés, billet expiré", async () => {
  const { call, tok, clock, rules } = await ready();
  assert.equal((await call("POST", "/v1/arena/fight", { opponent_id: "bot_00", team: team() }, tok)).error !== undefined, true);
  for (let i = 0; i < rules.arena.daily_tickets; i++) {
    const o = (await call("GET", "/v1/arena/opponents", null, tok)).opponents[0];
    const f = await call("POST", "/v1/arena/fight", { opponent_id: o.id, team: team() }, tok);
    assert.equal(f.status, 200, f.error);
    if (i === 0) {
      clock.now += rules.arena.ticket_ttl_s + 1;
      assert.equal((await call("POST", "/v1/arena/result", { ticket: f.ticket, won: true }, tok)).error, "ticket_expired");
    } else {
      await call("POST", "/v1/arena/result", { ticket: f.ticket, won: false }, tok);
    }
  }
  const o = (await call("GET", "/v1/arena/opponents", null, tok)).opponents[0];
  assert.equal((await call("POST", "/v1/arena/fight", { opponent_id: o.id, team: team() }, tok)).error, "no_tickets");
  clock.now += 86400;
  assert.equal((await call("GET", "/v1/arena", null, tok)).tickets, rules.arena.daily_tickets, "billets remis à zéro le lendemain");
});

test("vérification : un résultat falsifié est refusé", async () => {
  const verifier = async (setup) => ({ ok: true, won: false, digest: "abc", seed: setup.seed });
  const t = makeApp({ verifier });
  const tok = await t.login("Tricheur");
  await t.call("PUT", "/v1/arena/defense", { team: team() }, tok);
  const o = (await t.call("GET", "/v1/arena/opponents", null, tok)).opponents[0];
  const f = await t.call("POST", "/v1/arena/fight", { opponent_id: o.id, team: team() }, tok);
  const before = (await t.call("GET", "/v1/arena", null, tok)).rating;
  const r = await t.call("POST", "/v1/arena/result", { ticket: f.ticket, won: true, digest: "abc" }, tok);
  assert.equal(r.status, 422);
  assert.equal(r.error, "result_mismatch");
  assert.equal((await t.call("GET", "/v1/arena", null, tok)).rating, before, "aucune cote gagnée");
  assert.equal((await t.call("POST", "/v1/arena/result", { ticket: f.ticket, won: false, digest: "abc" }, tok)).error, "ticket_used");
});

test("vérification : le setup rejoué porte la graine et la défense du serveur", async () => {
  let seen = null;
  const verifier = async (setup) => {
    seen = setup;
    return { ok: true, won: true, digest: "d1" };
  };
  const t = makeApp({ verifier, verify: "required" });
  const tok = await t.login("Honnete");
  await t.call("PUT", "/v1/arena/defense", { team: team() }, tok);
  const o = (await t.call("GET", "/v1/arena/opponents", null, tok)).opponents[0];
  const f = await t.call("POST", "/v1/arena/fight", { opponent_id: o.id, team: team() }, tok);
  const r = await t.call("POST", "/v1/arena/result", { ticket: f.ticket, won: true, digest: "d1", inputs: [{ tick: 5, uid: 1 }] }, tok);
  assert.equal(r.verified, true);
  assert.equal(seen.seed, f.seed);
  assert.deepEqual(seen.team_b, f.team_b);
  assert.deepEqual(seen.inputs, [{ tick: 5, uid: 1 }]);
});

test("vérification obligatoire sans vérificateur : refus explicite", async () => {
  const t = makeApp({ verify: "required" });
  const tok = await t.login("Personne");
  await t.call("PUT", "/v1/arena/defense", { team: team() }, tok);
  const o = (await t.call("GET", "/v1/arena/opponents", null, tok)).opponents[0];
  const f = await t.call("POST", "/v1/arena/fight", { opponent_id: o.id, team: team() }, tok);
  assert.equal((await t.call("POST", "/v1/arena/result", { ticket: f.ticket, won: true }, tok)).status, 503);
});

test("équipe invalide refusée", async () => {
  const { call, tok } = await ready();
  const bad = team();
  bad[1].slot = 0;
  assert.equal((await call("PUT", "/v1/arena/defense", { team: bad }, tok)).error, "team_slot");
  assert.equal((await call("PUT", "/v1/arena/defense", { team: [] }, tok)).error, "team_size");
});

test("classement et récompense quotidienne unique", async () => {
  const { call, tok } = await ready();
  const lb = await call("GET", "/v1/arena/leaderboard", null, tok);
  assert.ok(lb.top.length > 10);
  assert.ok(lb.top[0].rating >= lb.top[1].rating);
  assert.ok(lb.me.rank > 0);
  const c = await call("POST", "/v1/arena/claim", {}, tok);
  assert.ok(c.rewards.gems > 0);
  assert.equal((await call("POST", "/v1/arena/claim", {}, tok)).error, "already_claimed");
});
