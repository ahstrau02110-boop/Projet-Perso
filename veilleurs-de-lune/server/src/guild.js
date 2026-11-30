// Guildes : création, recherche, adhésion (ouverte ou sur demande), rôles, discussion,
// présence quotidienne (XP de guilde → niveau → membres max et récompense de présence).
import { ApiError, censor, checkName, dayKey, isBanned, newId } from "./util.js";
import { tx } from "./db.js";

const ROLES = ["leader", "officer", "member"];

export function levelOf(xp, cfg) {
  let lvl = 0;
  cfg.levels.forEach((l, i) => {
    if (xp >= l.xp) lvl = i;
  });
  return lvl;
}

function me(ctx) {
  return ctx.db.prepare("SELECT id, name, guild_id, guild_role, power FROM players WHERE id = ?").get(ctx.player);
}

function needName(p) {
  if (!p.name) throw new ApiError(409, "name_required");
}

function guildRow(db, id) {
  const g = db.prepare("SELECT * FROM guilds WHERE id = ?").get(id);
  if (!g) throw new ApiError(404, "guild_unknown");
  return g;
}

function members(db, gid) {
  return db.prepare("SELECT id, name, guild_role AS role, power, last_seen FROM players WHERE guild_id = ? ORDER BY CASE guild_role WHEN 'leader' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END, guild_joined").all(gid);
}

function view(ctx, g, full) {
  const cfg = ctx.rules.guild;
  const level = levelOf(g.xp, cfg);
  const list = members(ctx.db, g.id);
  const out = {
    id: g.id, name: g.name, description: g.description, open: !!g.open, min_power: g.min_power, xp: g.xp, level: level + 1,
    next_xp: cfg.levels[level + 1] ? cfg.levels[level + 1].xp : null, members_count: list.length, max_members: cfg.levels[level].max_members,
  };
  if (full) {
    out.members = list.map((m) => ({ ...m, me: m.id === ctx.player, checked_in: !!ctx.db.prepare("SELECT 1 FROM guild_checkins WHERE player_id = ? AND day = ?").get(m.id, dayKey(ctx.now)) }));
    out.requests = ctx.db.prepare("SELECT r.player_id AS id, p.name, p.power, r.t FROM guild_requests r JOIN players p ON p.id = r.player_id WHERE r.guild_id = ? ORDER BY r.t").all(g.id);
  }
  return out;
}

function systemMessage(db, gid, kind, name, now) {
  db.prepare("INSERT INTO guild_chat (guild_id, player_id, name, text, t, kind) VALUES (?, '', ?, '', ?, ?)").run(gid, name, now, kind);
}

function join(db, gid, pid, now) {
  db.prepare("UPDATE players SET guild_id = ?, guild_role = 'member', guild_joined = ? WHERE id = ?").run(gid, now, pid);
  db.prepare("DELETE FROM guild_requests WHERE player_id = ?").run(pid);
}

function requireRole(p, gid, roles) {
  if (p.guild_id !== gid) throw new ApiError(403, "not_member");
  if (!roles.includes(p.guild_role)) throw new ApiError(403, "forbidden");
}

export function mine(ctx) {
  const p = me(ctx);
  if (!p.guild_id) return { guild: null, role: null };
  return { guild: view(ctx, guildRow(ctx.db, p.guild_id), true), role: p.guild_role };
}

// Création : le coût (gemmes) est débité par le client après succès (économie locale jusqu'en P6).
export function create(ctx, body) {
  const { db, rules, now } = ctx;
  const p = me(ctx);
  needName(p);
  if (p.guild_id) throw new ApiError(409, "already_in_guild");
  const name = checkName(body.name, rules.guild.name_min, rules.guild.name_max, rules.banned);
  const desc = String(body.description || "").slice(0, rules.guild.desc_max);
  if (isBanned(desc, rules.banned)) throw new ApiError(400, "desc_banned");
  return tx(db, () => {
    if (db.prepare("SELECT 1 FROM guilds WHERE name = ?").get(name)) throw new ApiError(409, "name_taken");
    const id = newId("g");
    db.prepare("INSERT INTO guilds (id, name, description, open, min_power, created) VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, name, desc, body.open === false ? 0 : 1, Math.max(0, Number(body.min_power) | 0), now);
    db.prepare("UPDATE players SET guild_id = ?, guild_role = 'leader', guild_joined = ? WHERE id = ?").run(id, now, ctx.player);
    db.prepare("DELETE FROM guild_requests WHERE player_id = ?").run(ctx.player);
    return { guild: view(ctx, guildRow(db, id), true), role: "leader", cost: rules.guild.create_cost };
  });
}

export function search(ctx, q) {
  const like = `%${String(q || "").slice(0, 30).replace(/[%_]/g, "")}%`;
  const rows = ctx.db.prepare(`SELECT g.*, (SELECT COUNT(*) FROM players p WHERE p.guild_id = g.id) AS n FROM guilds g
    WHERE g.name LIKE ? ORDER BY n DESC, g.xp DESC LIMIT 30`).all(like);
  return { guilds: rows.filter((g) => g.n > 0).map((g) => view(ctx, g, false)) };
}

export function joinGuild(ctx, gid) {
  const { db, rules, now } = ctx;
  const p = me(ctx);
  needName(p);
  if (p.guild_id) throw new ApiError(409, "already_in_guild");
  return tx(db, () => {
    const g = guildRow(db, gid);
    const v = view(ctx, g, false);
    if (v.members_count >= v.max_members) throw new ApiError(409, "guild_full");
    if (p.power < g.min_power) throw new ApiError(403, "power_too_low");
    if (g.open) {
      join(db, gid, ctx.player, now);
      systemMessage(db, gid, "join", p.name, now);
      return { joined: true, ...mine(ctx) };
    }
    const n = db.prepare("SELECT COUNT(*) AS n FROM guild_requests WHERE guild_id = ?").get(gid).n;
    if (n >= rules.guild.max_requests) throw new ApiError(409, "too_many_requests");
    db.prepare("INSERT OR REPLACE INTO guild_requests (guild_id, player_id, t) VALUES (?, ?, ?)").run(gid, ctx.player, now);
    return { joined: false, requested: true };
  });
}

export function answerRequest(ctx, gid, target, accept) {
  const { db, now } = ctx;
  const p = me(ctx);
  requireRole(p, gid, ["leader", "officer"]);
  return tx(db, () => {
    const r = db.prepare("SELECT 1 FROM guild_requests WHERE guild_id = ? AND player_id = ?").get(gid, target);
    if (!r) throw new ApiError(404, "request_unknown");
    db.prepare("DELETE FROM guild_requests WHERE guild_id = ? AND player_id = ?").run(gid, target);
    const t = db.prepare("SELECT name, guild_id FROM players WHERE id = ?").get(target);
    if (accept && t && !t.guild_id) {
      const v = view(ctx, guildRow(db, gid), false);
      if (v.members_count >= v.max_members) throw new ApiError(409, "guild_full");
      join(db, gid, target, now);
      systemMessage(db, gid, "join", t.name, now);
    }
    return mine(ctx);
  });
}

// Départ : un chef qui part transmet la guilde (officier le plus ancien, sinon membre) ;
// une guilde vide est dissoute.
export function leave(ctx) {
  const { db, now } = ctx;
  const p = me(ctx);
  if (!p.guild_id) throw new ApiError(409, "not_member");
  return tx(db, () => {
    const gid = p.guild_id;
    db.prepare("UPDATE players SET guild_id = NULL, guild_role = NULL, guild_joined = NULL WHERE id = ?").run(ctx.player);
    systemMessage(db, gid, "leave", p.name, now);
    const rest = members(db, gid);
    if (rest.length === 0) {
      db.prepare("DELETE FROM guild_chat WHERE guild_id = ?").run(gid);
      db.prepare("DELETE FROM guild_requests WHERE guild_id = ?").run(gid);
      db.prepare("DELETE FROM guilds WHERE id = ?").run(gid);
    } else if (p.guild_role === "leader") {
      const heir = rest.find((m) => m.role === "officer") || rest[0];
      db.prepare("UPDATE players SET guild_role = 'leader' WHERE id = ?").run(heir.id);
      systemMessage(db, gid, "leader", heir.name, now);
    }
    return { guild: null, role: null };
  });
}

export function kick(ctx, gid, target) {
  const { db, now } = ctx;
  const p = me(ctx);
  requireRole(p, gid, ["leader", "officer"]);
  const t = db.prepare("SELECT id, name, guild_id, guild_role FROM players WHERE id = ?").get(target);
  if (!t || t.guild_id !== gid || t.id === ctx.player) throw new ApiError(404, "member_unknown");
  // un officier n'exclut que des membres
  if (ROLES.indexOf(t.guild_role) <= ROLES.indexOf(p.guild_role)) throw new ApiError(403, "forbidden");
  db.prepare("UPDATE players SET guild_id = NULL, guild_role = NULL, guild_joined = NULL WHERE id = ?").run(target);
  systemMessage(db, gid, "kick", t.name, now);
  return mine(ctx);
}

// Chef uniquement : nommer officier / rétrograder / transmettre la direction.
export function setRole(ctx, gid, target, role) {
  const { db, now } = ctx;
  const p = me(ctx);
  requireRole(p, gid, ["leader"]);
  if (!ROLES.includes(role)) throw new ApiError(400, "role_invalid");
  const t = db.prepare("SELECT id, name, guild_id FROM players WHERE id = ?").get(target);
  if (!t || t.guild_id !== gid || t.id === ctx.player) throw new ApiError(404, "member_unknown");
  tx(db, () => {
    if (role === "leader") {
      db.prepare("UPDATE players SET guild_role = 'officer' WHERE id = ?").run(ctx.player);
      systemMessage(db, gid, "leader", t.name, now);
    }
    db.prepare("UPDATE players SET guild_role = ? WHERE id = ?").run(role, target);
  });
  return mine(ctx);
}

export function update(ctx, gid, body) {
  const { db, rules } = ctx;
  const p = me(ctx);
  requireRole(p, gid, ["leader", "officer"]);
  const g = guildRow(db, gid);
  const desc = body.description !== undefined ? String(body.description).slice(0, rules.guild.desc_max) : g.description;
  if (isBanned(desc, rules.banned)) throw new ApiError(400, "desc_banned");
  const open = body.open !== undefined ? (body.open ? 1 : 0) : g.open;
  const minPower = body.min_power !== undefined ? Math.max(0, Number(body.min_power) | 0) : g.min_power;
  db.prepare("UPDATE guilds SET description = ?, open = ?, min_power = ? WHERE id = ?").run(desc, open, minPower, gid);
  return mine(ctx);
}

export function chat(ctx, gid, after) {
  const p = me(ctx);
  if (p.guild_id !== gid) throw new ApiError(403, "not_member");
  const rows = ctx.db.prepare("SELECT id, player_id, name, text, t, kind FROM guild_chat WHERE guild_id = ? AND id > ? ORDER BY id DESC LIMIT ?")
    .all(gid, Number(after) | 0, ctx.rules.guild.chat_history);
  return { messages: rows.reverse().map((m) => ({ ...m, me: m.player_id === ctx.player })) };
}

export function post(ctx, gid, body) {
  const { db, rules, now } = ctx;
  const p = me(ctx);
  if (p.guild_id !== gid) throw new ApiError(403, "not_member");
  const text = String(body.text || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, rules.guild.chat_max_len);
  if (!text) throw new ApiError(400, "empty");
  const last = db.prepare("SELECT MAX(t) AS t FROM guild_chat WHERE player_id = ?").get(ctx.player).t || 0;
  if (now - last < rules.guild.chat_cooldown_s) throw new ApiError(429, "chat_cooldown");
  db.prepare("INSERT INTO guild_chat (guild_id, player_id, name, text, t) VALUES (?, ?, ?, ?, ?)").run(gid, ctx.player, p.name, censor(text, rules.banned), now);
  // purge : garder un historique borné
  db.prepare("DELETE FROM guild_chat WHERE guild_id = ? AND id NOT IN (SELECT id FROM guild_chat WHERE guild_id = ? ORDER BY id DESC LIMIT 500)").run(gid, gid);
  return chat(ctx, gid, Number(body.after) | 0);
}

// Présence quotidienne : +XP de guilde, récompense selon le niveau de guilde (versée par le client).
export function checkin(ctx, gid) {
  const { db, rules, now } = ctx;
  const p = me(ctx);
  if (p.guild_id !== gid) throw new ApiError(403, "not_member");
  return tx(db, () => {
    const day = dayKey(now);
    if (db.prepare("SELECT 1 FROM guild_checkins WHERE player_id = ? AND day = ?").get(ctx.player, day)) throw new ApiError(409, "already_checked_in");
    const g = guildRow(db, gid);
    const level = levelOf(g.xp, rules.guild);
    db.prepare("INSERT INTO guild_checkins (player_id, day, guild_id) VALUES (?, ?, ?)").run(ctx.player, day, gid);
    db.prepare("UPDATE guilds SET xp = xp + ? WHERE id = ?").run(rules.guild.checkin_xp, gid);
    return { rewards: rules.guild.levels[level].checkin_rewards, ...mine(ctx) };
  });
}
