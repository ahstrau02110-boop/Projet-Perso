// Arène asynchrone. Le serveur est l'autorité : billets, graine, équipe adverse, cote.
// Déroulé : défense enregistrée → adversaires proposés → combat (billet + graine + défense
// figée) → résultat soumis, rejoué par le vérificateur, cote Elo appliquée.
import { ApiError, dayKey, newId, randomSeed } from "./util.js";
import { deltas, rewardsForRank } from "./elo.js";
import { tx } from "./db.js";

const MAX_TEAM = 5;

// Insère les bots (défenses générées par tools/gen_arena_bots.gd) s'ils sont absents.
export function seedBots(db, bots, now) {
  const has = db.prepare("SELECT 1 FROM players WHERE id = ?");
  const insP = db.prepare("INSERT INTO players (id, name, is_bot, created, last_seen, power) VALUES (?, ?, 1, ?, ?, ?)");
  const insA = db.prepare("INSERT INTO arena (player_id, rating, defense, defense_power) VALUES (?, ?, ?, ?)");
  for (const b of bots) {
    if (has.get(b.id)) continue;
    insP.run(b.id, b.name, now, now, b.power);
    insA.run(b.id, b.rating, JSON.stringify(b.team), b.power);
  }
}

function row(ctx, playerId) {
  const { db, rules } = ctx;
  let r = db.prepare("SELECT * FROM arena WHERE player_id = ?").get(playerId);
  if (!r) {
    db.prepare("INSERT INTO arena (player_id, rating) VALUES (?, ?)").run(playerId, rules.arena.start_rating);
    r = db.prepare("SELECT * FROM arena WHERE player_id = ?").get(playerId);
  }
  return r;
}

function ticketsLeft(ctx, r) {
  const used = r.tickets_day === dayKey(ctx.now) ? r.tickets_used : 0;
  return Math.max(0, ctx.rules.arena.daily_tickets - used);
}

export function rankOf(db, rating) {
  return db.prepare("SELECT COUNT(*) AS n FROM arena WHERE rating > ? AND defense IS NOT NULL").get(rating).n + 1;
}

// Équipe reçue du client : 1 à 5 unités « hero », emplacements distincts. Le contenu fin
// (héros connus, statistiques bornées) est contrôlé par le vérificateur Godot.
export function sanitizeTeam(team) {
  if (!Array.isArray(team) || team.length < 1 || team.length > MAX_TEAM) throw new ApiError(400, "team_size");
  const slots = new Set();
  for (const u of team) {
    if (!u || u.kind !== "hero" || typeof u.id !== "string" || typeof u.stats !== "object") throw new ApiError(400, "team_unit");
    if (!Number.isInteger(u.slot) || u.slot < 0 || u.slot > 4 || slots.has(u.slot)) throw new ApiError(400, "team_slot");
    slots.add(u.slot);
  }
  return team;
}

const teamPower = (team) => team.reduce((s, u) => s + (Number(u.stats.hp) || 0) / 10 + (Number(u.stats.atk) || 0) + (Number(u.stats.def) || 0), 0);

export function state(ctx) {
  const r = row(ctx, ctx.player);
  return {
    rating: r.rating, rank: r.defense ? rankOf(ctx.db, r.rating) : 0, tickets: ticketsLeft(ctx, r),
    daily_tickets: ctx.rules.arena.daily_tickets, defense_set: !!r.defense, wins: r.wins, losses: r.losses,
    reward_claimed: r.reward_day === dayKey(ctx.now), server_time: ctx.now,
  };
}

export function setDefense(ctx, body) {
  const team = sanitizeTeam(body.team);
  const power = Math.max(0, Math.round(Number(body.power) || teamPower(team)));
  row(ctx, ctx.player);
  ctx.db.prepare("UPDATE arena SET defense = ?, defense_power = ? WHERE player_id = ?").run(JSON.stringify(team), power, ctx.player);
  ctx.db.prepare("UPDATE players SET power = MAX(power, ?) WHERE id = ?").run(power, ctx.player);
  return state(ctx);
}

const preview = (team) => team.map((u) => ({ id: u.id, level: u.level, slot: u.slot }));

// Adversaires : fenêtres de cote croissantes jusqu'à en trouver assez ; tirage aléatoire.
export function opponents(ctx, refresh) {
  const { db, rules, now, player } = ctx;
  const r = row(ctx, player);
  if (!refresh && r.opponents) {
    const ids = JSON.parse(r.opponents);
    const list = ids.map((id) => opponentView(db, id)).filter(Boolean);
    if (list.length) return { opponents: list };
  }
  if (refresh && now - r.last_refresh < rules.arena.refresh_cooldown_s) throw new ApiError(429, "refresh_cooldown");
  const want = rules.arena.opponents;
  let pool = [];
  for (const w of rules.arena.windows) {
    pool = db.prepare("SELECT player_id FROM arena WHERE player_id != ? AND defense IS NOT NULL AND rating BETWEEN ? AND ?")
      .all(player, r.rating - w, r.rating + w).map((x) => x.player_id);
    if (pool.length >= want) break;
  }
  const picked = [];
  while (picked.length < want && pool.length) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  db.prepare("UPDATE arena SET opponents = ?, last_refresh = ? WHERE player_id = ?").run(JSON.stringify(picked), now, player);
  return { opponents: picked.map((id) => opponentView(db, id)).filter(Boolean) };
}

function opponentView(db, id) {
  const o = db.prepare("SELECT p.id, p.name, p.is_bot, a.rating, a.defense, a.defense_power FROM players p JOIN arena a ON a.player_id = p.id WHERE p.id = ?").get(id);
  if (!o || !o.defense) return null;
  return { id: o.id, name: o.name, rating: o.rating, power: o.defense_power, is_bot: !!o.is_bot, team: preview(JSON.parse(o.defense)) };
}

// Début de combat : consomme un billet, fige la graine et la défense adverse.
export function fight(ctx, body) {
  const { db, rules, now, player } = ctx;
  const team = sanitizeTeam(body.team);
  return tx(db, () => {
    const r = row(ctx, player);
    if (ticketsLeft(ctx, r) <= 0) throw new ApiError(409, "no_tickets");
    const allowed = r.opponents ? JSON.parse(r.opponents) : [];
    if (!allowed.includes(body.opponent_id)) throw new ApiError(400, "opponent_not_offered");
    const d = db.prepare("SELECT defense FROM arena WHERE player_id = ?").get(body.opponent_id);
    if (!d || !d.defense) throw new ApiError(404, "opponent_unknown");
    const used = r.tickets_day === dayKey(now) ? r.tickets_used : 0;
    db.prepare("UPDATE arena SET tickets_day = ?, tickets_used = ? WHERE player_id = ?").run(dayKey(now), used + 1, player);
    const id = newId("t");
    const seed = randomSeed();
    db.prepare("INSERT INTO arena_tickets (id, attacker, defender, seed, team_a, team_b, created) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(id, player, body.opponent_id, seed, JSON.stringify(team), d.defense, now);
    return { ticket: id, seed, team_b: JSON.parse(d.defense), max_ms: rules.arena.time_limit_ms, opponent: opponentView(db, body.opponent_id) };
  });
}

// Résultat : rejoué par le vérificateur (si disponible), puis cote appliquée.
export async function result(ctx, body) {
  const { db, rules, now, player, verifier, env } = ctx;
  const t = db.prepare("SELECT * FROM arena_tickets WHERE id = ?").get(String(body.ticket || ""));
  if (!t || t.attacker !== player) throw new ApiError(404, "ticket_unknown");
  if (t.used) throw new ApiError(409, "ticket_used");
  if (now - t.created > rules.arena.ticket_ttl_s) throw new ApiError(410, "ticket_expired");
  const inputs = Array.isArray(body.inputs) ? body.inputs.slice(0, 500).map((i) => ({ tick: Number(i.tick) | 0, uid: Number(i.uid) | 0 })) : [];
  const setup = {
    seed: t.seed, team_a: JSON.parse(t.team_a), team_b: JSON.parse(t.team_b), ult_mode_a: "manual",
    max_ms: rules.arena.time_limit_ms, inputs, stage_id: "", mode: "arena", context_id: t.id,
  };
  let won = !!body.won;
  let verified = false;
  if (verifier && env.verify !== "off") {
    const v = await verifier(setup);
    if (v.ok) {
      verified = true;
      if (v.won !== won || (body.digest && v.digest !== body.digest)) {
        db.prepare("UPDATE arena_tickets SET used = 1 WHERE id = ?").run(t.id);
        throw new ApiError(422, "result_mismatch", { expected_won: v.won });
      }
    } else if (env.verify === "required") {
      throw new ApiError(503, "verifier_unavailable");
    }
  } else if (env.verify === "required") {
    throw new ApiError(503, "verifier_unavailable");
  }
  return tx(db, () => {
    const used = db.prepare("UPDATE arena_tickets SET used = 1 WHERE id = ? AND used = 0").run(t.id);
    if (used.changes === 0) throw new ApiError(409, "ticket_used");
    const a = row(ctx, player);
    const d = row(ctx, t.defender);
    const dl = deltas(a.rating, d.rating, won, rules.arena);
    db.prepare("UPDATE arena SET rating = rating + ?, wins = wins + ?, losses = losses + ? WHERE player_id = ?").run(dl.attacker, won ? 1 : 0, won ? 0 : 1, player);
    db.prepare("UPDATE arena SET rating = rating + ? WHERE player_id = ?").run(dl.defender, t.defender);
    db.prepare("INSERT INTO arena_log (t, attacker, defender, won, delta_a, delta_d, verified) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(now, player, t.defender, won ? 1 : 0, dl.attacker, dl.defender, verified ? 1 : 0);
    // nouveaux adversaires après chaque combat
    db.prepare("UPDATE arena SET opponents = NULL WHERE player_id = ?").run(player);
    return {
      won, verified, delta: dl.attacker, rating: a.rating + dl.attacker,
      rewards: won ? rules.arena.win_rewards : rules.arena.loss_rewards,
    };
  });
}

export function leaderboard(ctx) {
  const { db, player } = ctx;
  const top = db.prepare(`SELECT p.id, p.name, p.is_bot, a.rating, a.defense_power FROM arena a JOIN players p ON p.id = a.player_id
    WHERE a.defense IS NOT NULL ORDER BY a.rating DESC, p.created ASC LIMIT 50`).all();
  const me = row(ctx, player);
  return {
    top: top.map((x, i) => ({ rank: i + 1, id: x.id, name: x.name, rating: x.rating, power: x.defense_power, is_bot: !!x.is_bot, me: x.id === player })),
    me: { rating: me.rating, rank: me.defense ? rankOf(db, me.rating) : 0 },
  };
}

export function log(ctx) {
  const rows = ctx.db.prepare(`SELECT l.*, pa.name AS a_name, pd.name AS d_name FROM arena_log l
    JOIN players pa ON pa.id = l.attacker JOIN players pd ON pd.id = l.defender
    WHERE l.attacker = ? OR l.defender = ? ORDER BY l.id DESC LIMIT 20`).all(ctx.player, ctx.player);
  return {
    entries: rows.map((l) => {
      const attack = l.attacker === ctx.player;
      return { t: l.t, attack, opponent: attack ? l.d_name : l.a_name, won: attack ? !!l.won : !l.won, delta: attack ? l.delta_a : l.delta_d };
    }),
  };
}

// Récompense quotidienne selon le rang (une fois par jour UTC). Le client verse les gains.
export function claimDaily(ctx) {
  const { db, rules, now, player } = ctx;
  const r = row(ctx, player);
  if (!r.defense) throw new ApiError(409, "no_defense");
  if (r.reward_day === dayKey(now)) throw new ApiError(409, "already_claimed");
  const rank = rankOf(db, r.rating);
  db.prepare("UPDATE arena SET reward_day = ? WHERE player_id = ?").run(dayKey(now), player);
  return { rank, rewards: rewardsForRank(rank, rules.arena) };
}
