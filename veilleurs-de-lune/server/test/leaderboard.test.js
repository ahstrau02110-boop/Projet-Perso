import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp } from "./helpers.js";

test("classement de la tour : record monotone et borné", async () => {
  const { call, login, rules } = makeApp({ bots: false });
  const a = await login("Alice");
  const b = await login("Bruno");
  await call("POST", "/v1/leaderboard/tower", { floor: 30 }, a);
  await call("POST", "/v1/leaderboard/tower", { floor: 12 }, a);
  const r = await call("POST", "/v1/leaderboard/tower", { floor: 45 }, b);
  assert.deepEqual(r.top.map((x) => [x.name, x.floor]), [["Bruno", 45], ["Alice", 30]]);
  assert.equal(r.me.rank, 1);
  assert.equal((await call("POST", "/v1/leaderboard/tower", { floor: rules.tower.max_floor + 1 }, a)).error, "floor_invalid");
});

test("route inconnue et JSON de config publique", async () => {
  const { call } = makeApp({ bots: false });
  assert.equal((await call("GET", "/v1/nope")).status, 404);
  const c = await call("GET", "/v1/config");
  assert.ok(c.arena.daily_tickets > 0);
});
