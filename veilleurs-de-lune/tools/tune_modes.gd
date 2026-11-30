extends SceneTree
## Outil d'auteur : calibre la difficulté des modes P4 avec l'équipe de référence
## (équipe de départ au niveau conseillé, comme les étapes de campagne).
##   godot --headless --path . -s tools/tune_modes.gd -- [--seeds=200] [--dry] [--tower] [--dungeons]
## Donjons : niveaux des ennemis de chaque palier → victoire ≈ 80 % au niveau conseillé
##   (réécrit data/dungeons/*.json).
## Tour : niveau ennemi qui donne ≈ 70 % de victoire au niveau conseillé, mesuré sur des
##   étages témoins, puis ajustement linéaire → level_base / level_per_floor proposés.

const TARGET_DUNGEON := 0.80
const TARGET_TOWER := 0.70

var seeds := 200


func _init() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=", true, 1)
		args[kv[0]] = kv[1] if kv.size() > 1 else "1"
	seeds = int(args.get("seeds", "200"))
	var data := DataLoader.new()
	if not data.load_all():
		printerr(data.errors)
		quit(1)
		return
	var all := not args.has("tower") and not args.has("dungeons")
	if all or args.has("dungeons"):
		_dungeons(data, args.has("dry"))
	if all or args.has("tower"):
		_tower(data)
	quit(0)


func _win_rate(data: DataLoader, team_level: int, enemies: Array[Dictionary], max_ms: int) -> float:
	var wins := 0
	for i in seeds:
		var s := BattleSetup.new()
		s.seed = 1000003 * (i + 1) + 91
		s.team_a = TeamBuilder.starting_team(data, team_level)
		s.team_b = enemies
		s.max_ms = max_ms
		s.record_events = false
		var sim := BattleSimulator.new(data, s)
		sim.run_to_end()
		if sim.winner == BattleSimulator.TEAM_A:
			wins += 1
	return float(wins) / seeds


## Recherche dichotomique d'un décalage de niveau commun appliqué à `units` [{unit, slot, base}].
func _search(data: DataLoader, team_level: int, units: Array, max_ms: int, target: float) -> Dictionary:
	var lo := 1
	var hi := 400
	var best := {"level": 1, "wr": 0.0, "err": 9.0}
	while lo <= hi:
		var mid := (lo + hi) / 2
		var team: Array[Dictionary] = []
		for u in units:
			team.append(TeamBuilder.enemy_spec(data, u["unit"], clampi(mid + int(u.get("delta", 0)), 1, 500), int(u["slot"])))
		var wr := _win_rate(data, team_level, team, max_ms)
		var err := absf(wr - target)
		if err < best["err"]:
			best = {"level": mid, "wr": wr, "err": err}
		if wr > target:
			lo = mid + 1
		else:
			hi = mid - 1
	return best


func _dungeons(data: DataLoader, dry: bool) -> void:
	for id in data.dungeons:
		var path := "res://data/dungeons/%s.json" % id
		var d: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(path))
		for t in d["tiers"].size():
			var tier: Dictionary = d["tiers"][t]
			var units: Array = tier["formation"]
			var res := _search(data, int(tier["recommended_level"]), units, int(d.get("time_limit_ms", 90000)), TARGET_DUNGEON)
			for u in units:
				u["level"] = res["level"]
			print("%s palier %d  conseillé %d  ennemis niv. %d  victoire %.0f %%" % [id, t + 1, int(tier["recommended_level"]), res["level"], res["wr"] * 100])
		if not dry:
			var f := FileAccess.open(path, FileAccess.WRITE)
			f.store_string(JSON.stringify(d, "  ", false) + "\n")
			f.close()


func _tower(data: DataLoader) -> void:
	var tw := TowerService.new(data)
	var xs: Array[float] = []
	var ys: Array[float] = []
	for f in [1, 3, 7, 13, 19, 27, 33, 41, 53, 61, 77, 87]:
		var units: Array = []
		for u in tw.composition(f):
			units.append({"unit": u["unit"], "slot": u["slot"], "delta": int(u.get("level_delta", 0))})
		var rec := tw.recommended_level(f)
		var res := _search(data, rec, units, int(data.tower["time_limit_ms"]), TARGET_TOWER)
		print("tour étage %d  conseillé %d  ennemis niv. %d  victoire %.0f %%" % [f, rec, res["level"], res["wr"] * 100])
		xs.append(float(f - 1))
		ys.append(float(res["level"]))
	# moindres carrés : niveau = a + b × (étage − 1)
	var n := float(xs.size())
	var sx := 0.0
	var sy := 0.0
	var sxx := 0.0
	var sxy := 0.0
	for i in xs.size():
		sx += xs[i]
		sy += ys[i]
		sxx += xs[i] * xs[i]
		sxy += xs[i] * ys[i]
	var b := (n * sxy - sx * sy) / (n * sxx - sx * sx)
	var a := (sy - b * sx) / n
	print("tour : level_base ≈ %d, level_per_floor ≈ %.2f" % [roundi(a), b])
