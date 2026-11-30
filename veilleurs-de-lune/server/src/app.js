// Routeur HTTP JSON de l'API v1. `createApp` est indépendant du réseau : les tests
// appellent `handle()` directement, `main.js` le branche sur http.createServer.
import { ApiError, checkName } from "./util.js";
import { deviceLogin, verifyToken } from "./auth.js";
import * as arena from "./arena.js";
import * as guild from "./guild.js";
import * as lb from "./leaderboard.js";
import * as gacha from "./gacha.js";
import * as purchases from "./purchases.js";
import * as cloud from "./cloud.js";

const MAX_BODY = 64 * 1024;
const RATE_WINDOW_S = 10;
const RATE_MAX = 60;

export function createApp({ db, rules, env, verifier = null, purchaseValidator = null, banners = gacha.loadBanners(), clock = () => Math.floor(Date.now() / 1000) }) {
  arena.seedBots(db, rules.bots, clock());
  const hits = new Map(); // joueur -> {t, n} : limitation simple par fenêtre

  const routes = [
    ["POST", /^\/v1\/auth\/device$/, false, (c, b) => deviceLogin(c, b)],
    ["GET", /^\/v1\/time$/, false, (c) => ({ unix: c.now })],
    ["GET", /^\/v1\/config$/, false, (c) => ({ arena: c.rules.arena, guild: c.rules.guild, motd: "" })],
    ["GET", /^\/v1\/profile$/, true, (c) => profile(c)],
    ["PUT", /^\/v1\/profile$/, true, (c, b) => setProfile(c, b)],
    ["GET", /^\/v1\/arena$/, true, (c) => arena.state(c)],
    ["PUT", /^\/v1\/arena\/defense$/, true, (c, b) => arena.setDefense(c, b)],
    ["GET", /^\/v1\/arena\/opponents$/, true, (c, b, m, q) => arena.opponents(c, q.get("refresh") === "1")],
    ["POST", /^\/v1\/arena\/fight$/, true, (c, b) => arena.fight(c, b)],
    ["POST", /^\/v1\/arena\/result$/, true, (c, b) => arena.result(c, b)],
    ["GET", /^\/v1\/arena\/leaderboard$/, true, (c) => arena.leaderboard(c)],
    ["GET", /^\/v1\/arena\/log$/, true, (c) => arena.log(c)],
    ["POST", /^\/v1\/arena\/claim$/, true, (c) => arena.claimDaily(c)],
    ["GET", /^\/v1\/guilds\/mine$/, true, (c) => guild.mine(c)],
    ["GET", /^\/v1\/guilds$/, true, (c, b, m, q) => guild.search(c, q.get("q"))],
    ["POST", /^\/v1\/guilds$/, true, (c, b) => guild.create(c, b)],
    ["PATCH", /^\/v1\/guilds\/([\w-]+)$/, true, (c, b, m) => guild.update(c, m[1], b)],
    ["POST", /^\/v1\/guilds\/([\w-]+)\/join$/, true, (c, b, m) => guild.joinGuild(c, m[1])],
    ["POST", /^\/v1\/guilds\/([\w-]+)\/leave$/, true, (c) => guild.leave(c)],
    ["POST", /^\/v1\/guilds\/([\w-]+)\/kick$/, true, (c, b, m) => guild.kick(c, m[1], String(b.player_id || ""))],
    ["POST", /^\/v1\/guilds\/([\w-]+)\/role$/, true, (c, b, m) => guild.setRole(c, m[1], String(b.player_id || ""), String(b.role || ""))],
    ["POST", /^\/v1\/guilds\/([\w-]+)\/requests\/([\w-]+)\/(accept|reject)$/, true, (c, b, m) => guild.answerRequest(c, m[1], m[2], m[3] === "accept")],
    ["GET", /^\/v1\/guilds\/([\w-]+)\/chat$/, true, (c, b, m, q) => guild.chat(c, m[1], q.get("after"))],
    ["POST", /^\/v1\/guilds\/([\w-]+)\/chat$/, true, (c, b, m) => guild.post(c, m[1], b)],
    ["POST", /^\/v1\/guilds\/([\w-]+)\/checkin$/, true, (c, b, m) => guild.checkin(c, m[1])],
    ["GET", /^\/v1\/leaderboard\/tower$/, true, (c) => lb.towerBoard(c)],
    ["POST", /^\/v1\/gacha\/summon$/, true, (c, b) => gacha.summon(c, b)],
    ["GET", /^\/v1\/gacha$/, true, (c) => gacha.gachaState(c)],
    ["POST", /^\/v1\/purchases\/verify$/, true, (c, b) => purchases.verify(c, b)],
    ["GET", /^\/v1\/purchases$/, true, (c) => purchases.history(c)],
    ["PUT", /^\/v1\/save$/, true, (c, b) => cloud.putSave(c, b)],
    ["GET", /^\/v1\/save$/, true, (c) => cloud.getSave(c)],
    ["POST", /^\/v1\/transfer\/code$/, true, (c) => cloud.newTransferCode(c)],
    ["POST", /^\/v1\/transfer\/redeem$/, false, (c, b) => cloud.redeem(c, b)],
    ["POST", /^\/v1\/feedback$/, true, (c, b) => cloud.feedback(c, b)],
    ["POST", /^\/v1\/leaderboard\/tower$/, true, (c, b) => lb.submitTower(c, b)],
  ];

  function profile(c) {
    const p = db.prepare("SELECT id, name, power, tower, guild_id FROM players WHERE id = ?").get(c.player);
    return { id: p.id, name: p.name, power: p.power, tower: p.tower, guild_id: p.guild_id };
  }

  function setProfile(c, b) {
    if (b.name !== undefined) {
      const name = checkName(b.name, rules.arena.name_min, rules.arena.name_max, rules.banned);
      db.prepare("UPDATE players SET name = ? WHERE id = ?").run(name, c.player);
    }
    if (b.power !== undefined) db.prepare("UPDATE players SET power = ? WHERE id = ?").run(Math.max(0, Number(b.power) | 0), c.player);
    return profile(c);
  }

  function rateLimit(player, now) {
    const h = hits.get(player) || { t: now, n: 0 };
    if (now - h.t >= RATE_WINDOW_S) {
      h.t = now;
      h.n = 0;
    }
    h.n += 1;
    hits.set(player, h);
    if (h.n > RATE_MAX) throw new ApiError(429, "rate_limited");
  }

  // req : {method, path (avec requête), headers, body (objet déjà analysé)}
  async function handle(req) {
    const now = clock();
    try {
      const url = new URL(req.path, "http://x");
      for (const [method, re, auth, fn] of routes) {
        const m = url.pathname.match(re);
        if (!m || method !== req.method) continue;
        const ctx = { db, rules, env, now, verifier, purchaseValidator, banners, player: null };
        if (auth) {
          const h = req.headers.authorization || "";
          ctx.player = verifyToken(h.replace(/^Bearer /, ""), env.secret, now);
          if (!db.prepare("SELECT 1 FROM players WHERE id = ?").get(ctx.player)) throw new ApiError(401, "player_unknown");
          rateLimit(ctx.player, now);
          db.prepare("UPDATE players SET last_seen = ? WHERE id = ?").run(now, ctx.player);
        }
        const data = await fn(ctx, req.body || {}, m, url.searchParams);
        return { status: 200, body: { ok: true, ...data } };
      }
      return { status: 404, body: { ok: false, error: "not_found" } };
    } catch (e) {
      if (e instanceof ApiError) return { status: e.status, body: { ok: false, error: e.code, ...e.extra } };
      console.error(e);
      return { status: 500, body: { ok: false, error: "internal" } };
    }
  }

  return { handle };
}

// Adaptateur http.IncomingMessage → handle().
export function nodeHandler(app) {
  return (req, res) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) req.destroy();
      else chunks.push(c);
    });
    req.on("end", async () => {
      let body = {};
      if (chunks.length) {
        try {
          body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        } catch {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "bad_json" }));
          return;
        }
      }
      const out = await app.handle({ method: req.method, path: req.url, headers: req.headers, body });
      res.writeHead(out.status, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(out.body));
    });
  };
}
