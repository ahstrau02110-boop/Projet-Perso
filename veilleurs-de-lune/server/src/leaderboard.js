// Classement de la tour : record déclaré par le client (borné par le nombre d'étages).
import { ApiError } from "./util.js";

export function submitTower(ctx, body) {
  const floor = Number(body.floor) | 0;
  if (floor < 0 || floor > ctx.rules.tower.max_floor) throw new ApiError(400, "floor_invalid");
  ctx.db.prepare("UPDATE players SET tower = MAX(tower, ?) WHERE id = ?").run(floor, ctx.player);
  return towerBoard(ctx);
}

export function towerBoard(ctx) {
  const top = ctx.db.prepare("SELECT id, name, tower FROM players WHERE is_bot = 0 AND tower > 0 AND name != '' ORDER BY tower DESC, last_seen ASC LIMIT 50").all();
  const mine = ctx.db.prepare("SELECT tower FROM players WHERE id = ?").get(ctx.player);
  const rank = mine.tower > 0 ? ctx.db.prepare("SELECT COUNT(*) AS n FROM players WHERE is_bot = 0 AND tower > ? AND name != ''").get(mine.tower).n + 1 : 0;
  return { top: top.map((x, i) => ({ rank: i + 1, name: x.name, floor: x.tower, me: x.id === ctx.player })), me: { floor: mine.tower, rank } };
}
