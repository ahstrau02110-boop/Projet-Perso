import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp } from "./helpers.js";
import { sign } from "../src/auth.js";

test("compte par appareil : même secret = même compte, autre secret = autre compte", async () => {
  const { call } = makeApp({ bots: false });
  const a = await call("POST", "/v1/auth/device", { device_id: "abcdefgh12", secret: "s".repeat(32) });
  const b = await call("POST", "/v1/auth/device", { device_id: "abcdefgh12", secret: "s".repeat(32) });
  const c = await call("POST", "/v1/auth/device", { device_id: "abcdefgh12", secret: "t".repeat(32) });
  assert.equal(a.status, 200);
  assert.equal(a.player_id, b.player_id);
  assert.notEqual(a.player_id, c.player_id);
});

test("identifiants invalides refusés", async () => {
  const { call } = makeApp({ bots: false });
  assert.equal((await call("POST", "/v1/auth/device", { device_id: "x", secret: "s".repeat(32) })).status, 400);
  assert.equal((await call("POST", "/v1/auth/device", { device_id: "abcdefgh12", secret: "court" })).status, 400);
});

test("jeton : absent, falsifié, expiré", async () => {
  const { call, clock, login } = makeApp({ bots: false });
  const tok = await login("Alice");
  assert.equal((await call("GET", "/v1/profile")).error, "token_missing");
  assert.equal((await call("GET", "/v1/profile", null, tok.slice(0, -2) + "xx")).error, "token_invalid");
  assert.equal((await call("GET", "/v1/profile", null, sign({ p: "p_x", exp: clock.now + 99 }, "autre"))).error, "token_invalid");
  clock.now += 31 * 86400;
  assert.equal((await call("GET", "/v1/profile", null, tok)).error, "token_expired");
});

test("pseudo : longueur, caractères, mots interdits", async () => {
  const { call, login } = makeApp({ bots: false });
  const tok = await login("");
  assert.equal((await call("PUT", "/v1/profile", { name: "ab" }, tok)).error, "name_length");
  assert.equal((await call("PUT", "/v1/profile", { name: "Bob<script>" }, tok)).error, "name_chars");
  assert.equal((await call("PUT", "/v1/profile", { name: "SuperAdmin" }, tok)).error, "name_banned");
  const ok = await call("PUT", "/v1/profile", { name: "  Élise   Lune " }, tok);
  assert.equal(ok.name, "Élise Lune");
});

test("limitation de débit", async () => {
  const { call, login } = makeApp({ bots: false });
  const tok = await login("Rapide");
  let last;
  for (let i = 0; i < 70; i++) last = await call("GET", "/v1/profile", null, tok);
  assert.equal(last.status, 429);
});
