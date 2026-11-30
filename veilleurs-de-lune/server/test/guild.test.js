import { test } from "node:test";
import assert from "node:assert/strict";
import { makeApp } from "./helpers.js";
import { levelOf } from "../src/guild.js";

test("niveau de guilde par XP", () => {
  const { rules } = makeApp({ bots: false });
  assert.equal(levelOf(0, rules.guild), 0);
  assert.equal(levelOf(rules.guild.levels[1].xp, rules.guild), 1);
  assert.equal(levelOf(1e9, rules.guild), rules.guild.levels.length - 1);
});

test("pseudo requis, création, nom unique, déjà en guilde", async () => {
  const { call, login } = makeApp({ bots: false });
  const anon = await login("");
  assert.equal((await call("POST", "/v1/guilds", { name: "Lunaires" }, anon)).error, "name_required");
  const a = await login("Alice");
  const g = await call("POST", "/v1/guilds", { name: "Lunaires", description: "Bienvenue" }, a);
  assert.equal(g.role, "leader");
  assert.equal(g.guild.members_count, 1);
  assert.ok(g.cost.gems > 0);
  assert.equal((await call("POST", "/v1/guilds", { name: "Autre" }, a)).error, "already_in_guild");
  const b = await login("Bruno");
  assert.equal((await call("POST", "/v1/guilds", { name: "lunaires" }, b)).error, "name_taken", "insensible à la casse");
});

test("recherche, adhésion ouverte et sur demande", async () => {
  const { call, login } = makeApp({ bots: false });
  const a = await login("Alice");
  const open = (await call("POST", "/v1/guilds", { name: "Ouverte" }, a)).guild;
  const c = await login("Chef");
  const closed = (await call("POST", "/v1/guilds", { name: "Fermee", open: false }, c)).guild;
  const b = await login("Bruno");
  const found = await call("GET", "/v1/guilds?q=ouv", null, b);
  assert.deepEqual(found.guilds.map((g) => g.name), ["Ouverte"]);
  const j = await call("POST", `/v1/guilds/${open.id}/join`, {}, b);
  assert.equal(j.joined, true);
  assert.equal(j.guild.members_count, 2);
  const d = await login("Diane");
  const req = await call("POST", `/v1/guilds/${closed.id}/join`, {}, d);
  assert.equal(req.requested, true);
  assert.equal((await call("POST", `/v1/guilds/${closed.id}/requests/x/accept`, {}, b)).error, "not_member");
  const mine = await call("GET", "/v1/guilds/mine", null, c);
  assert.equal(mine.guild.requests.length, 1);
  const acc = await call("POST", `/v1/guilds/${closed.id}/requests/${mine.guild.requests[0].id}/accept`, {}, c);
  assert.equal(acc.guild.members_count, 2);
});

test("puissance minimale et guilde pleine", async () => {
  const { call, login, db, rules } = makeApp({ bots: false });
  const a = await login("Alice");
  const g = (await call("POST", "/v1/guilds", { name: "Elite", min_power: 5000 }, a)).guild;
  const b = await login("Bruno");
  assert.equal((await call("POST", `/v1/guilds/${g.id}/join`, {}, b)).error, "power_too_low");
  await call("PATCH", `/v1/guilds/${g.id}`, { min_power: 0 }, a);
  const max = rules.guild.levels[0].max_members;
  for (let i = 1; i < max; i++) {
    const t = await login(`Membre${i}`);
    assert.equal((await call("POST", `/v1/guilds/${g.id}/join`, {}, t)).joined, true);
  }
  assert.equal((await call("POST", `/v1/guilds/${g.id}/join`, {}, b)).error, "guild_full");
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM players WHERE guild_id = ?").get(g.id).n === max);
});

test("rôles : officier, exclusion, transmission, départ du chef, dissolution", async () => {
  const { call, login } = makeApp({ bots: false });
  const a = await login("Alice");
  const g = (await call("POST", "/v1/guilds", { name: "Roles" }, a)).guild;
  const b = await login("Bruno");
  const c = await login("Chloe");
  await call("POST", `/v1/guilds/${g.id}/join`, {}, b);
  await call("POST", `/v1/guilds/${g.id}/join`, {}, c);
  const ids = (await call("GET", "/v1/guilds/mine", null, a)).guild.members;
  const idOf = (n) => ids.find((m) => m.name === n).id;
  assert.equal((await call("POST", `/v1/guilds/${g.id}/kick`, { player_id: idOf("Chloe") }, b)).error, "forbidden", "un membre n'exclut pas");
  await call("POST", `/v1/guilds/${g.id}/role`, { player_id: idOf("Bruno"), role: "officer" }, a);
  assert.equal((await call("POST", `/v1/guilds/${g.id}/kick`, { player_id: idOf("Alice") }, b)).error, "forbidden", "un officier n'exclut pas le chef");
  const k = await call("POST", `/v1/guilds/${g.id}/kick`, { player_id: idOf("Chloe") }, b);
  assert.equal(k.guild.members_count, 2);
  await call("POST", `/v1/guilds/${g.id}/leave`, {}, a);
  const after = await call("GET", "/v1/guilds/mine", null, b);
  assert.equal(after.role, "leader", "l'officier hérite de la direction");
  await call("POST", `/v1/guilds/${g.id}/leave`, {}, b);
  assert.equal((await call("GET", "/v1/guilds?q=Roles", null, c)).guilds.length, 0, "guilde vide dissoute");
});

test("discussion : envoi, censure, délai, historique, non-membre", async () => {
  const { call, login, clock } = makeApp({ bots: false });
  const a = await login("Alice");
  const g = (await call("POST", "/v1/guilds", { name: "Bavards" }, a)).guild;
  const m = await call("POST", `/v1/guilds/${g.id}/chat`, { text: "Salut admin !" }, a);
  assert.equal(m.messages.at(-1).text, "Salut ***** !");
  assert.equal(m.messages.at(-1).me, true);
  assert.equal((await call("POST", `/v1/guilds/${g.id}/chat`, { text: "encore" }, a)).error, "chat_cooldown");
  clock.now += 5;
  await call("POST", `/v1/guilds/${g.id}/chat`, { text: "x".repeat(500) }, a);
  const h = await call("GET", `/v1/guilds/${g.id}/chat?after=${m.messages.at(-1).id}`, null, a);
  assert.equal(h.messages.length, 1);
  assert.equal(h.messages[0].text.length, 200);
  const b = await login("Bruno");
  assert.equal((await call("GET", `/v1/guilds/${g.id}/chat`, null, b)).error, "not_member");
});

test("présence quotidienne : une fois par jour, XP de guilde", async () => {
  const { call, login, clock, rules } = makeApp({ bots: false });
  const a = await login("Alice");
  const g = (await call("POST", "/v1/guilds", { name: "Assidus" }, a)).guild;
  const c = await call("POST", `/v1/guilds/${g.id}/checkin`, {}, a);
  assert.ok(c.rewards.gold > 0);
  assert.equal(c.guild.xp, rules.guild.checkin_xp);
  assert.equal(c.guild.members[0].checked_in, true);
  assert.equal((await call("POST", `/v1/guilds/${g.id}/checkin`, {}, a)).error, "already_checked_in");
  clock.now += 86400;
  assert.equal((await call("POST", `/v1/guilds/${g.id}/checkin`, {}, a)).status, 200);
});
