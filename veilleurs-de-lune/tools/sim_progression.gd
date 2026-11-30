extends SceneTree
## Simulation de progression par profil (non payant, petit payant, gros payant).
##   godot --headless --path . -s tools/sim_progression.gd -- [--days=7] [--runs=5] [--out=balance/report_p2.md]


func _init() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=", true, 1)
		args[kv[0]] = kv[1] if kv.size() > 1 else "1"
	var days := int(args.get("days", "7"))
	var runs := int(args.get("runs", "5"))
	var data := DataLoader.new()
	if not data.load_all():
		printerr(data.errors)
		quit(1)
		return
	var profiles: Array = JSON.parse_string(FileAccess.get_file_as_string("res://balance/profiles.json"))["profiles"]
	var lines: PackedStringArray = ["# Rapport de progression (P4 : invocations, quêtes, tour, donjons, marché)", "",
		"Généré par `tools/sim_progression.gd` · %d parties par profil · %d jours max · combats réellement simulés." % [runs, days],
		"Heures écoulées depuis la première connexion (médiane des parties). « — » = non atteint dans la fenêtre.", "",
		"| Profil | Fin ch. 1 | Fin ch. 2 | Étapes | Combats (victoires) | Invocations | Héros | Étage de tour | Donjons | Gemmes de quêtes | Puissance finale |",
		"|---|---|---|---|---|---|---|---|---|---|---|"]
	for p in profiles:
		var ch1: Array[float] = []
		var ch2: Array[float] = []
		var last: Dictionary
		for r in runs:
			var sim := ProgressionSim.new(data, p, r + 1)
			last = sim.run(days)
			ch1.append(float(last["chapters"].get("ch1", -1.0)))
			ch2.append(float(last["chapters"].get("ch2", -1.0)))
			if args.has("trace") and r == 0:
				var line := ""
				for e in sim.events:
					if e["type"] == "clear":
						line += "%s@%.1fh " % [String(e["detail"]).replace("ch", "").replace("_s", "-"), e["t_h"]]
				print(line)
			print("%s #%d  ch1 %.1f h  ch2 %.1f h  étapes %d  combats %d/%d" % [p["id"], r, ch1.back(), ch2.back(), last["cleared"], last["wins"], last["battles"]])
		lines.append("| %s | %s | %s | %d | %d (%d) | %d | %d | %d | %d | %d | %s |" % [p["name"], _fmt(_median(ch1)), _fmt(_median(ch2)), last["cleared"],
			last["battles"], last["wins"], last["summons"], last["heroes"], last["tower"], last["dungeon_runs"], last["quest_gems"], NumberFormat.group(int(last["power"]))])
	lines.append("")
	lines.append("Modes P4 : quêtes et coffres d'activité réclamés à chaque connexion, donjons ouverts du jour (palier suivant, sinon balayage), jusqu'à 3 étages de tour par connexion, achats en or au marché (réserve ×3). Bannière novice tirée dès le départ (récompenses d'onboarding).")
	lines.append("Invocations : parchemins par 10 dès que possible, gemmes sur la bannière vedette au-delà d'une réserve pour les récoltes rapides ; équipe recomposée automatiquement (5 plus puissants).")
	lines.append("Hypothèses : connexions aux heures du profil, récolte AFK à chaque connexion, récoltes rapides gratuites (et payantes en gemmes pour les profils payants), dépenses gloutonnes (équipement, étoiles, éveil, niveaux, améliorations), 4 à 6 tentatives par connexion ; la première session enchaîne les combats jusqu'à 3 défaites.")
	var out: String = args.get("out", "")
	if out != "":
		var f := FileAccess.open(out, FileAccess.WRITE)
		f.store_string("\n".join(lines) + "\n")
		f.close()
		print("rapport : ", out)
	quit(0)


func _median(a: Array[float]) -> float:
	var v: Array[float] = a.duplicate()
	v.sort()
	if v.is_empty():
		return -1.0
	# une partie non terminée (-1) compte comme « au-delà de la fenêtre »
	for i in v.size():
		if v[i] < 0:
			v[i] = 1e9
	v.sort()
	return v[v.size() / 2]


func _fmt(h: float) -> String:
	if h >= 1e8 or h < 0:
		return "—"
	if h < 48:
		return "%.1f h" % h
	return "%.1f j" % (h / 24.0)
