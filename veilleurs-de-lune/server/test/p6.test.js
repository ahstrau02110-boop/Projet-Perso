import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp } from "./helpers.js";
import { loadBanners, pull, legendaryRate } from "../src/gacha.js";
import { mockValidator, makeGoogleValidator } from "../src/purchases.js";
import { generateKeyPairSync } from "node:crypto";

const banners = loadBanners();

test("gacha serveur : mêmes taux que le calcul exact du client (200 000 tirages)", () => {
  const b = banners.featured_neree;
  const pity = { since_legendary: 0, since_epic: 0, guaranteed: false };
  const n = 200000;
  let leg = 0, epic = 0, feat = 0, gap = 0, maxGap = 0;
  for (let i = 0; i < n; i++) {
    gap += 1;
    const r = pull(pity, b);
    if (r.rarity === "legendary") {
      leg += 1;
      if (r.featured) feat += 1;
      maxGap = Math.max(maxGap, gap);
      gap = 0;
    }
    if (r.rarity === "epic") epic += 1;
  }
  // valeurs exactes de GachaMath (balance/report_p3.md) : légendaire 2,76 %, épique 13,02 %
  assert.ok(Math.abs(leg / n - 0.0276) < 0.0015, `légendaire ${leg / n}`);
  assert.ok(Math.abs(epic / n - 0.1302) < 0.004, `épique ${epic / n}`);
  assert.ok(Math.abs(feat / leg - 2 / 3) < 0.02, `vedette ${feat / leg}`);
  assert.ok(maxGap <= b.hard_pity);
  assert.equal(legendaryRate(b, b.hard_pity), 1000);
});

test("gacha serveur : pity persistant, bannière novice limitée et garantie", async () => {
  const { call, login } = makeApp({ bots: false });
  const tok = await login("Invocateur");
  const r = await call("POST", "/v1/gacha/summon", { banner: "beginner", count: 10, owned: ["orme", "cendre", "selene", "aurele"] }, tok);
  assert.equal(r.status, 200);
  const legend = r.results.filter((x) => x.rarity === "legendary");
  assert.ok(legend.length >= 1);
  assert.equal(legend[0].hero, "neree", "légendaire non possédé");
  assert.equal((await call("POST", "/v1/gacha/summon", { banner: "beginner", count: 10 }, tok)).error, "banner_limit");
  assert.equal((await call("POST", "/v1/gacha/summon", { banner: "standard", count: 3 }, tok)).error, "count_invalid");
  await call("POST", "/v1/gacha/summon", { banner: "standard", count: 1 }, tok);
  const st = await call("GET", "/v1/gacha", null, tok);
  assert.equal(st.banner_pulls.beginner, 10);
  assert.ok(st.pity.standard.since_legendary >= 0);
});

test("gacha serveur : dépense de gemmes invraisemblable = compte signalé", async () => {
  const { call, login, db } = makeApp({ bots: false });
  const tok = await login("Riche");
  for (let i = 0; i < 2; i++) await call("POST", "/v1/gacha/summon", { banner: "standard", count: 10, paid: "gems" }, tok);
  const pid = db.prepare("SELECT id FROM players WHERE name = 'Riche'").get().id;
  assert.notEqual(db.prepare("SELECT flagged FROM players WHERE id = ?").get(pid).flagged, "", "5 400 gemmes le premier jour > 1 800 vraisemblables");
});

test("achats : vérifiés, idempotents, limités, premier achat compté", async () => {
  const { call, login, db } = makeApp({ bots: false, purchaseValidator: mockValidator() });
  const tok = await login("Acheteur");
  const a = await call("POST", "/v1/purchases/verify", { sku: "vdl.gems.330", purchase_token: "mock-aaaa1111" }, tok);
  assert.equal(a.granted, true);
  assert.equal(a.first_bonus, true);
  const again = await call("POST", "/v1/purchases/verify", { sku: "vdl.gems.330", purchase_token: "mock-aaaa1111" }, tok);
  assert.equal(again.granted, false, "même reçu : jamais deux fois");
  assert.equal(again.duplicate, true);
  assert.equal((await call("POST", "/v1/purchases/verify", { sku: "vdl.gems.330", purchase_token: "faux-reçu-123" }, tok)).status, 402);
  assert.equal((await call("POST", "/v1/purchases/verify", { sku: "inconnu", purchase_token: "mock-bbbb" }, tok)).error, "sku_unknown");
  assert.equal((await call("POST", "/v1/purchases/verify", { sku: "vdl.pack.starter", purchase_token: "mock-s1-xxxx" }, tok)).granted, true);
  assert.equal((await call("POST", "/v1/purchases/verify", { sku: "vdl.pack.starter", purchase_token: "mock-s2-xxxx" }, tok)).error, "pack_limit");
  const other = await login("Voleur");
  assert.equal((await call("POST", "/v1/purchases/verify", { sku: "vdl.gems.330", purchase_token: "mock-aaaa1111" }, other)).error, "purchase_other_account");
  assert.equal(db.prepare("SELECT SUM(gems) AS g FROM purchases").get().g, 660 + 300);
});

test("achats : sans validateur, magasin indisponible", async () => {
  const { call, login } = makeApp({ bots: false });
  const tok = await login("Personne");
  assert.equal((await call("POST", "/v1/purchases/verify", { sku: "vdl.gems.60", purchase_token: "mock-xxxxxxxx" }, tok)).status, 503);
});

test("validateur Google : jeton OAuth signé puis état de l'achat", async () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push(url);
    if (url.includes("oauth2")) return { ok: true, json: async () => ({ access_token: "AT", expires_in: 3600 }) };
    assert.equal(opts.headers.authorization, "Bearer AT");
    const state = url.includes("annule") ? 1 : 0;
    return { ok: true, json: async () => ({ purchaseState: state, orderId: "GPA.1234", purchaseType: 0 }) };
  };
  const v = makeGoogleValidator({ client_email: "svc@x.iam.gserviceaccount.com", private_key: privateKey }, "com.veilleursdelune.game", fetchImpl);
  assert.deepEqual(await v("vdl.gems.60", "tok-ok", 1000), { ok: true, order_id: "GPA.1234", test: true });
  assert.equal((await v("vdl.gems.60", "tok-annule", 1000)).error, "purchase_cancelled");
  assert.equal(calls.filter((u) => u.includes("oauth2")).length, 1, "jeton OAuth mis en cache");
});

test("sauvegarde en ligne et transfert vers un autre appareil", async () => {
  const { call, login, clock } = makeApp({ bots: false });
  const tok = await login("Nomade");
  assert.equal((await call("GET", "/v1/save", null, tok)).error, "no_save");
  await call("PUT", "/v1/save", { data: { heroes: { selene: { level: 12 } } }, version: 3 }, tok);
  const code = (await call("POST", "/v1/transfer/code", {}, tok)).code;
  assert.match(code, /^[A-Z2-9]{8}$/);
  const dev = { device_id: "nouveau_telephone", secret: "secret-nouveau-0123456789" };
  const before = await call("POST", "/v1/auth/device", dev);   // l'appareil avait déjà son propre compte
  const r = await call("POST", "/v1/transfer/redeem", { code: code.toLowerCase(), ...dev });
  assert.equal(r.status, 200);
  const auth = await call("POST", "/v1/auth/device", dev);
  assert.equal(auth.player_id, r.player_id, "le nouvel appareil ouvre le même compte");
  assert.notEqual(before.player_id, r.player_id);
  const s = await call("GET", "/v1/save", null, auth.token);
  assert.equal(s.data.heroes.selene.level, 12);
  assert.equal((await call("POST", "/v1/transfer/redeem", { code, ...dev })).error, "code_invalid", "code à usage unique");
  const c2 = (await call("POST", "/v1/transfer/code", {}, tok)).code;
  clock.now += 86401;
  assert.equal((await call("POST", "/v1/transfer/redeem", { code: c2, ...dev })).error, "code_invalid", "code expiré");
});

test("signalement de bug borné", async () => {
  const { call, login, db } = makeApp({ bots: false });
  const tok = await login("Testeur");
  assert.equal((await call("POST", "/v1/feedback", { kind: "bug", text: "  " }, tok)).error, "empty");
  for (let i = 0; i < 10; i++) assert.equal((await call("POST", "/v1/feedback", { kind: "bug", text: `bug ${i}`, context: { v: "0.7.0" } }, tok)).received, true);
  assert.equal((await call("POST", "/v1/feedback", { kind: "bug", text: "encore" }, tok)).error, "feedback_limit");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM feedback").get().n, 10);
});
