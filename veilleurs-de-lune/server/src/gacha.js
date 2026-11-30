// Gacha côté serveur (autorité en ligne) : portage exact des règles de GachaEngine
// (scripts/game/gacha_engine.gd) avec un RNG cryptographique, pity stocké en base.
import { randomInt } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ApiError, dayKey } from "./util.js";
import { tx } from "./db.js";
import { PROJECT_ROOT } from "./config.js";

export function loadBanners(root = PROJECT_ROOT) {
  const dir = join(root, "data/banners");
  const out = {};
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const b = JSON.parse(readFileSync(join(dir, f), "utf8"));
    out[b.id] = b;
  }
  return out;
}

export function legendaryRate(banner, n) {
  if (n >= banner.hard_pity) return 1000;
  const extra = Math.max(0, n - banner.soft_pity.start + 1) * banner.soft_pity.step;
  return Math.min(1000, banner.rates.legendary + extra);
}

// Un tirage ; `pity` {since_legendary, since_epic, guaranteed} modifié en place ; rng(n) ∈ [0, n).
export function pull(pity, banner, rng = (n) => randomInt(n)) {
  const n = pity.since_legendary + 1;
  const res = { rarity: "", hero: "", featured: false, lost_5050: false, pity: n };
  if (rng(1000) < legendaryRate(banner, n)) {
    res.rarity = "legendary";
    pity.since_legendary = 0;
    pity.since_epic = 0;
    const pool = banner.pool.legendary;
    if (banner.kind === "featured") {
      const feat = banner.featured;
      if (pity.guaranteed || rng(1000) < (banner.featured_share ?? 500)) {
        res.hero = feat;
        res.featured = true;
        pity.guaranteed = false;
      } else {
        const others = pool.filter((h) => h !== feat);
        res.hero = others.length ? others[rng(others.length)] : feat;
        res.lost_5050 = true;
        pity.guaranteed = true;
      }
    } else {
      res.hero = pool[rng(pool.length)];
    }
    return res;
  }
  pity.since_legendary = n;
  const se = pity.since_epic + 1;
  let rarity;
  if (se >= banner.epic_guarantee) rarity = "epic";
  else {
    const r = banner.rates;
    const x = rng(r.epic + r.rare + r.common);
    rarity = x < r.epic ? "epic" : x < r.epic + r.rare ? "rare" : "common";
  }
  pity.since_epic = rarity === "epic" ? 0 : se;
  const p2 = banner.pool[rarity];
  res.rarity = rarity;
  res.hero = p2[rng(p2.length)];
  return res;
}

// Vraisemblance des gemmes dépensées : gemmes de départ + achats vérifiés + plafond
// quotidien de gemmes gagnables en jeu × ancienneté. Dépassement = compte signalé.
export function gemAllowance(db, playerId, now, cfg) {
  const p = db.prepare("SELECT created FROM players WHERE id = ?").get(playerId);
  const bought = db.prepare("SELECT COALESCE(SUM(gems), 0) AS g FROM purchases WHERE player_id = ?").get(playerId).g;
  const days = Math.floor((now - p.created) / 86400) + 1;
  return cfg.start_gems + bought + days * cfg.daily_gem_cap;
}

export function summon(ctx, body) {
  const { db, now, player, banners, rules } = ctx;
  const b = banners[String(body.banner || "")];
  if (!b) throw new ApiError(404, "banner_unknown");
  const count = Number(body.count) | 0;
  const allowed = b.multi_only ? [10] : [1, 10];
  if (!allowed.includes(count)) throw new ApiError(400, "count_invalid");
  const paid = body.paid === "gems" ? "gems" : "scroll";
  const owned = new Set(Array.isArray(body.owned) ? body.owned.map(String).slice(0, 200) : []);
  return tx(db, () => {
    const c = db.prepare("SELECT pulls FROM gacha_counts WHERE player_id = ? AND banner_id = ?").get(player, b.id);
    const done = c ? c.pulls : 0;
    if (b.max_pulls && done + count > b.max_pulls) throw new ApiError(409, "banner_limit");
    let row = db.prepare("SELECT * FROM gacha_pity WHERE player_id = ? AND pity_group = ?").get(player, b.pity_group);
    const pity = row ? { since_legendary: row.since_legendary, since_epic: row.since_epic, guaranteed: !!row.guaranteed }
      : { since_legendary: 0, since_epic: 0, guaranteed: false };
    const results = [];
    for (let i = 0; i < count; i++) {
      // légendaire non possédé en priorité (bannière novice)
      let eb = b;
      if (b.new_legendary_first) {
        const fresh = b.pool.legendary.filter((h) => !owned.has(h));
        if (fresh.length) eb = { ...b, pool: { ...b.pool, legendary: fresh } };
      }
      const r = pull(pity, eb);
      owned.add(r.hero);
      results.push(r);
      db.prepare("INSERT INTO gacha_log (player_id, banner_id, t, hero, rarity, paid) VALUES (?, ?, ?, ?, ?, ?)").run(player, b.id, now, r.hero, r.rarity, paid);
    }
    db.prepare(`INSERT INTO gacha_pity (player_id, pity_group, since_legendary, since_epic, guaranteed) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(player_id, pity_group) DO UPDATE SET since_legendary = excluded.since_legendary, since_epic = excluded.since_epic, guaranteed = excluded.guaranteed`)
      .run(player, b.pity_group, pity.since_legendary, pity.since_epic, pity.guaranteed ? 1 : 0);
    db.prepare(`INSERT INTO gacha_counts (player_id, banner_id, pulls) VALUES (?, ?, ?)
      ON CONFLICT(player_id, banner_id) DO UPDATE SET pulls = pulls + excluded.pulls`).run(player, b.id, count);
    if (paid === "gems") {
      const cost = count === 10 ? b.cost_multi.gems : b.cost_single.gems * count;
      db.prepare("UPDATE players SET gems_spent = gems_spent + ? WHERE id = ?").run(cost, player);
      const spent = db.prepare("SELECT gems_spent FROM players WHERE id = ?").get(player).gems_spent;
      if (spent > gemAllowance(db, player, now, rules.anticheat)) {
        db.prepare("UPDATE players SET flagged = ? WHERE id = ? AND flagged = ''").run(`gems:${dayKey(now)}`, player);
      }
    }
    return { results, pity: pity, banner_pulls: done + count };
  });
}

// État serveur du gacha (pity par groupe, tirages par bannière) : resynchronise le client.
export function gachaState(ctx) {
  const pity = {};
  for (const r of ctx.db.prepare("SELECT * FROM gacha_pity WHERE player_id = ?").all(ctx.player)) {
    pity[r.pity_group] = { since_legendary: r.since_legendary, since_epic: r.since_epic, guaranteed: !!r.guaranteed };
  }
  const counts = {};
  for (const r of ctx.db.prepare("SELECT * FROM gacha_counts WHERE player_id = ?").all(ctx.player)) counts[r.banner_id] = r.pulls;
  return { pity, banner_pulls: counts };
}
