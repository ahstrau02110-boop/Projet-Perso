class_name TowerService
extends RefCounted
## Tour infinie. Chaque étage est généré de façon déterministe à partir de son seul
## numéro (même tour pour tous les joueurs, comparable en classement) :
##  - niveau ennemi = level_base + (étage − 1) × level_per_floor (+ bonus de boss) ;
##  - composition tirée par un RNG seedé sur l'étage ; boss tous les `boss_every` étages ;
##  - récompenses linéaires par étage + paliers (tous les 5, tous les 10…), versées
##    une seule fois : à la première victoire sur l'étage.

enum Err { OK, MAXED, NOT_CURRENT }

var data: DataLoader
var cfg: Dictionary


func _init(data_loader: DataLoader) -> void:
	data = data_loader
	cfg = data.tower


static func tstate(state: GameState) -> Dictionary:
	var t: Dictionary = state.data.get_or_add("tower", {})
	t.get_or_add("floor", 0)   # dernier étage vaincu
	return t


func cleared_floor(state: GameState) -> int:
	return int(tstate(state)["floor"])


## Prochain étage à combattre (0 si la tour est terminée).
func current_floor(state: GameState) -> int:
	var f := cleared_floor(state) + 1
	return f if f <= int(cfg["max_floor"]) else 0


func is_boss(floor_n: int) -> bool:
	return floor_n % int(cfg["boss_every"]) == 0


func enemy_level(floor_n: int) -> int:
	var lvl := int(cfg["level_base"]) + int(floor((floor_n - 1) * float(cfg["level_per_floor"])))
	if is_boss(floor_n):
		lvl += int(cfg.get("boss_level_bonus", 0))
	return clampi(lvl, 1, 500)


## Niveau d'équipe conseillé (affichage) : inverse approché de la courbe des étapes.
func recommended_level(floor_n: int) -> int:
	return maxi(1, int(cfg.get("recommended_base", 1)) + int(floor(floor_n * float(cfg.get("recommended_per_floor", 0.5)))))


func composition(floor_n: int) -> Array:
	var pool: Array = cfg["boss_compositions"] if is_boss(floor_n) else cfg["compositions"]
	var rng := RandomNumberGenerator.new()
	rng.seed = ("tower|%d" % floor_n).hash()
	return pool[rng.randi_range(0, pool.size() - 1)]


func background(floor_n: int) -> String:
	var bgs: Array = cfg["backgrounds"]
	return bgs[((floor_n - 1) / int(cfg["boss_every"])) % bgs.size()]


func enemy_team(floor_n: int) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var base := enemy_level(floor_n)
	for f in composition(floor_n):
		out.append(TeamBuilder.enemy_spec(data, f["unit"], clampi(base + int(f.get("level_delta", 0)), 1, 500), int(f["slot"])))
	return out


func rewards(floor_n: int) -> Dictionary:
	var fr: Dictionary = cfg["floor_rewards"]
	var out := {}
	for k in ["gold", "hero_xp"]:
		out[k] = int(fr[k]["base"]) + int(fr[k]["per_floor"]) * (floor_n - 1)
	if fr.has("rune_dust"):
		out["items"] = [{"id": "rune_dust", "qty": int(fr["rune_dust"]["base"]) + int(fr["rune_dust"]["per_floor"]) * (floor_n - 1)}]
	for m in cfg["milestones"]:
		if floor_n % int(m["every"]) == 0:
			out = Rewards.merge(out, m["rewards"])
	return out


## Prochain palier de récompense spéciale à partir de `floor_n` (affichage).
func next_milestone(floor_n: int) -> int:
	var best := 0
	for m in cfg["milestones"]:
		var e := int(m["every"])
		var f := ((floor_n + e - 1) / e) * e
		if best == 0 or f < best:
			best = f
	return best


func setup(state: GameState, floor_n: int, seed_value: int) -> BattleSetup:
	var s := BattleSetup.new()
	s.seed = seed_value
	s.mode = "tower"
	s.context_id = str(floor_n)
	s.team_a = TeamBuilder.team_from_state(data, state)
	s.team_b = enemy_team(floor_n)
	s.max_ms = int(cfg["time_limit_ms"])
	return s


## Résultat d'un combat sur l'étage `floor_n`. Seul l'étage courant peut être gravi.
func complete(state: GameState, floor_n: int, won: bool) -> Dictionary:
	var res := {"mode": "tower", "floor": floor_n, "won": won, "first_clear": false, "granted": {}}
	if floor_n != current_floor(state):
		res["error"] = Err.NOT_CURRENT
		return res
	if not won:
		return res
	tstate(state)["floor"] = floor_n
	QuestTracker.record(state, "battle_win")
	QuestTracker.record(state, "tower_win")
	QuestTracker.record_best(state, "tower", floor_n)
	res["first_clear"] = true
	res["granted"] = Rewards.grant(data, state, rewards(floor_n), "tower:%d" % floor_n)
	return res
