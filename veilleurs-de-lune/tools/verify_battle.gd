extends SceneTree
## Vérificateur de combat (anti-triche, appelé par le serveur) : rejoue un setup avec le
## vrai simulateur et écrit {winner, digest, t_ms} en JSON.
##   godot --headless --path . -s tools/verify_battle.gd -- --in=setup.json [--out=result.json]
## Sans --out, le résultat est écrit sur la sortie standard, préfixé de « VERIFY ».


func _init() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=", true, 1)
		args[kv[0]] = kv[1] if kv.size() > 1 else "1"
	var out := {"ok": false, "error": ""}
	var data := DataLoader.new()
	if not data.load_all():
		out["error"] = "data"
	else:
		var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(args.get("in", "")))
		if not (parsed is Dictionary):
			out["error"] = "setup"
		else:
			out = BattleVerifier.verify(data, parsed)
	var txt := JSON.stringify(out)
	if args.has("out"):
		var f := FileAccess.open(args["out"], FileAccess.WRITE)
		f.store_string(txt)
		f.close()
	else:
		print("VERIFY " + txt)
	quit(0)
