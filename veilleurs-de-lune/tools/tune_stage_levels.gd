extends SceneTree
## Outil d'auteur : ajuste les niveaux des ennemis de chaque étape pour viser un taux
## de victoire (centre de la fenêtre cible) et réécrit data/stages/*.json.
##   godot --headless --path . -s tools/tune_stage_levels.gd -- [--seeds=300] [--chapter=ch1] [--dry]
## « Puissance » p = somme des niveaux de la formation ; répartie au plus juste
## entre les unités (les premières reçoivent le +1). Recherche dichotomique sur p.

const TARGET_STAGE := 0.82
const TARGET_BOSS := 0.50


func _init() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=", true, 1)
		args[kv[0]] = kv[1] if kv.size() > 1 else "1"
	var seeds := int(args.get("seeds", "300"))
	var data := DataLoader.new()
	if not data.load_all():
		printerr(data.errors)
		quit(1)
		return
	var ch: ChapterDef = data.chapters[args.get("chapter", "ch1")]
	var only: PackedStringArray = args.get("stages", "").split(",", false)
	for sid in ch.stages:
		if not only.is_empty() and not (sid in only):
			continue
		var st: StageDef = data.stages[sid]
		var n := st.formation.size()
		var target := TARGET_BOSS if st.is_boss else TARGET_STAGE
		var lo := n
		var hi := n * int(args.get("max_level", "45"))
		var best_p := lo
		var best_err := 9.0
		var best_wr := 0.0
		while lo <= hi:
			var p := (lo + hi) / 2
			_apply(st, p)
			var res := BalanceRunner.run_stage(data, sid, seeds, 77)
			var wr: float = res["win_rate"]
			if args.has("verbose"):
				print("   p=%d  victoire %.1f%%  durée %.1f s  temps écoulé %d" % [p, wr * 100, res["avg_s"], res["timeouts"]])
			var err := absf(wr - target)
			if err < best_err:
				best_err = err
				best_p = p
				best_wr = wr
			if wr > target:
				lo = p + 1
			else:
				hi = p - 1
		_apply(st, best_p)
		var check := BalanceRunner.run_stage(data, sid, seeds, 77)
		print("%s  puissance %d  niveaux %s  victoire %.1f%%  durée %.1f s  temps écoulé %d" % [sid, best_p, _levels(st), best_wr * 100, check["avg_s"], check["timeouts"]])
		if not args.has("dry"):
			var path := "res://data/stages/%s.json" % sid
			var d: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(path))
			for i in d["formation"].size():
				d["formation"][i]["level"] = st.formation[i]["level"]
			var f := FileAccess.open(path, FileAccess.WRITE)
			f.store_string(JSON.stringify(d, "  ", false) + "\n")
			f.close()
	quit(0)


func _apply(st: StageDef, p: int) -> void:
	var n := st.formation.size()
	for i in n:
		st.formation[i]["level"] = maxi(1, p / n + (1 if i < p % n else 0))


func _levels(st: StageDef) -> String:
	return str(st.formation.map(func(f: Dictionary) -> int: return int(f["level"])))
