// Stockage SQLite (node:sqlite, synchrone). Schéma versionné par PRAGMA user_version.
import { DatabaseSync } from "node:sqlite";

const MIGRATIONS = [
  `CREATE TABLE players (
     id TEXT PRIMARY KEY, secret_hash TEXT, name TEXT NOT NULL DEFAULT '', is_bot INTEGER NOT NULL DEFAULT 0,
     created INTEGER NOT NULL, last_seen INTEGER NOT NULL, power INTEGER NOT NULL DEFAULT 0, tower INTEGER NOT NULL DEFAULT 0,
     guild_id TEXT, guild_role TEXT, guild_joined INTEGER);
   CREATE TABLE arena (
     player_id TEXT PRIMARY KEY, rating INTEGER NOT NULL, defense TEXT, defense_power INTEGER NOT NULL DEFAULT 0,
     tickets_day TEXT NOT NULL DEFAULT '', tickets_used INTEGER NOT NULL DEFAULT 0, reward_day TEXT NOT NULL DEFAULT '',
     wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, last_refresh INTEGER NOT NULL DEFAULT 0, opponents TEXT);
   CREATE INDEX arena_rating ON arena(rating);
   CREATE TABLE arena_tickets (
     id TEXT PRIMARY KEY, attacker TEXT NOT NULL, defender TEXT NOT NULL, seed INTEGER NOT NULL,
     team_a TEXT NOT NULL, team_b TEXT NOT NULL, created INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
   CREATE TABLE arena_log (
     id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, attacker TEXT NOT NULL, defender TEXT NOT NULL,
     won INTEGER NOT NULL, delta_a INTEGER NOT NULL, delta_d INTEGER NOT NULL, verified INTEGER NOT NULL);
   CREATE TABLE guilds (
     id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, description TEXT NOT NULL DEFAULT '',
     open INTEGER NOT NULL DEFAULT 1, min_power INTEGER NOT NULL DEFAULT 0, xp INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
   CREATE TABLE guild_requests (guild_id TEXT NOT NULL, player_id TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (guild_id, player_id));
   CREATE TABLE guild_chat (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, player_id TEXT NOT NULL,
     name TEXT NOT NULL, text TEXT NOT NULL, t INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'chat');
   CREATE INDEX guild_chat_g ON guild_chat(guild_id, id);
   CREATE TABLE guild_checkins (player_id TEXT NOT NULL, day TEXT NOT NULL, guild_id TEXT NOT NULL, PRIMARY KEY (player_id, day));`,
];

export function openDb(path) {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  let v = db.prepare("PRAGMA user_version").get().user_version;
  for (; v < MIGRATIONS.length; v++) {
    db.exec("BEGIN");
    db.exec(MIGRATIONS[v]);
    db.exec(`PRAGMA user_version = ${v + 1}`);
    db.exec("COMMIT");
  }
  return db;
}

// Transaction : exécute fn() et annule tout en cas d'exception.
export function tx(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
