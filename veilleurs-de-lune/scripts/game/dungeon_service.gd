class_name DungeonService
extends RefCounted
## Donjons quotidiens : chaque donjon est ouvert certains jours de la semaine (UTC),
## avec N entrées par jour. Une victoire consomme une entrée et verse la récompense du
## palier ; une défaite ne coûte rien. Un palier déjà vaincu peut être « balayé »
## (récompense immédiate, une entrée consommée, sans combat).

enum Err { OK, UNKNOWN, CLOSED, NO_RUNS, LOCKED_TIER, NOT_CLEARED }

var data: DataLoader


func _init(data_loader: DataLoader) -> void:
	data = data_loader


static func dstate(state: GameState) -> Dictionary:
	var d: Dictionary = state.data.get_or_add("dungeons", {})
	d.get_or_add("day", "")
	d.get_or_add("runs", {})      # id -> entrées utilisées aujourd'hui
	d.get_or_add("best", {})      # id -> meilleur palier vaincu (1-based, 0 = aucun)
	return d


static func weekday(now_unix: int) -> int:
	return int(Time.get_date_dict_from_unix_time(now_unix)["weekday"])


## Donjons triés par id (ordre stable d'affichage).
func ids() -> Array[String]:
	var out: Array[String] = []
	for id in data.dungeons:
		out.append(id)
	out.sort()
	return out


func is_open(dungeon_id: String, now_unix: int) -> bool:
	return weekday(now_unix) in data.dungeons[dungeon_id]["days"]


func _roll_day(state: GameState, now_unix: int) -> void:
	var d := dstate(state)
	var key := AfkCalculator.day_key(now_unix)
	if d["day"] != key:
		d["day"] = key
		d["runs"] = {}


func runs_left(state: GameState, dungeon_id: String, now_unix: int) -> int:
	_roll_day(state, now_unix)
	var used := int(dstate(state)["runs"].get(dungeon_id, 0))
	return maxi(0, int(data.dungeons[dungeon_id]["runs_per_day"]) - used)


func best_tier(state: GameState, dungeon_id: String) -> int:
	return int(dstate(state)["best"].get(dungeon_id, 0))


## Palier jouable : tous ceux jusqu'au meilleur + 1.
func tier_unlocked(state: GameState, dungeon_id: String, tier: int) -> bool:
	return tier >= 1 and tier <= mini(best_tier(state, dungeon_id) + 1, tiers(dungeon_id).size())


func tiers(dungeon_id: String) -> Array:
	return data.dungeons[dungeon_id]["tiers"]


func tier_def(dungeon_id: String, tier: int) -> Dictionary:
	return tiers(dungeon_id)[tier - 1]


func can_enter(state: GameState, dungeon_id: String, tier: int, now_unix: int) -> Err:
	if not data.dungeons.has(dungeon_id) or tier < 1 or tier > tiers(dungeon_id).size():
		return Err.UNKNOWN
	if not is_open(dungeon_id, now_unix):
		return Err.CLOSED
	if not tier_unlocked(state, dungeon_id, tier):
		return Err.LOCKED_TIER
	if runs_left(state, dungeon_id, now_unix) <= 0:
		return Err.NO_RUNS
	return Err.OK


func setup(state: GameState, dungeon_id: String, tier: int, seed_value: int) -> BattleSetup:
	var dg: Dictionary = data.dungeons[dungeon_id]
	var s := BattleSetup.new()
	s.seed = seed_value
	s.mode = "dungeon"
	s.context_id = "%s:%d" % [dungeon_id, tier]
	s.team_a = TeamBuilder.team_from_state(data, state)
	for f in tier_def(dungeon_id, tier)["formation"]:
		s.team_b.append(TeamBuilder.enemy_spec(data, f["unit"], int(f["level"]), int(f["slot"])))
	s.max_ms = int(dg.get("time_limit_ms", 90000))
	return s


func _consume(state: GameState, dungeon_id: String) -> void:
	var runs: Dictionary = dstate(state)["runs"]
	runs[dungeon_id] = int(runs.get(dungeon_id, 0)) + 1
	QuestTracker.record(state, "dungeon_run")


func complete(state: GameState, dungeon_id: String, tier: int, won: bool, now_unix: int) -> Dictionary:
	var res := {"mode": "dungeon", "dungeon": dungeon_id, "tier": tier, "won": won, "first_clear": false, "granted": {}}
	var err := can_enter(state, dungeon_id, tier, now_unix)
	if err != Err.OK:
		res["error"] = err
		return res
	if not won:
		return res
	_consume(state, dungeon_id)
	QuestTracker.record(state, "battle_win")
	if tier > best_tier(state, dungeon_id):
		dstate(state)["best"][dungeon_id] = tier
		res["first_clear"] = true
	res["granted"] = Rewards.grant(data, state, tier_def(dungeon_id, tier)["rewards"], "dungeon:%s:%d" % [dungeon_id, tier])
	return res


## Balayage du meilleur palier vaincu (ou d'un palier inférieur).
func sweep(state: GameState, dungeon_id: String, tier: int, now_unix: int) -> Dictionary:
	if not data.dungeons.has(dungeon_id):
		return {"error": Err.UNKNOWN}
	if tier < 1 or tier > best_tier(state, dungeon_id):
		return {"error": Err.NOT_CLEARED}
	var err := can_enter(state, dungeon_id, tier, now_unix)
	if err != Err.OK:
		return {"error": err}
	_consume(state, dungeon_id)
	return {"error": Err.OK, "granted": Rewards.grant(data, state, tier_def(dungeon_id, tier)["rewards"], "dungeon_sweep:" + dungeon_id)}
