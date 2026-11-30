extends SceneTree
## Simulation d'équilibrage du chapitre 1 et rapport Markdown.
##   godot --headless --path . -s tools/sim_balance.gd -- [--seeds=1000] [--out=balance/report_p1.md]

const TARGET_STAGE := Vector2(0.70, 0.95)
const TARGET_BOSS := Vector2(0.40, 0.60)


func _init() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=", true, 1)
		args[kv[0]] = kv[1] if kv.size() > 1 else "1"
	var seeds := int(args.get("seeds", "1000"))
	var data := DataLoader.new()
	if not data.load_all():
		printerr(data.errors)
		quit(1)
		return
	var ch: ChapterDef = data.chapters[args.get("chapter", "ch1")]
	var lines: PackedStringArray = []
	lines.append("# Rapport d'équilibrage — %s" % ch.id)
	lines.append("")
	lines.append("Généré par `tools/sim_balance.gd` · %d combats par étape · équipe de départ (Orme, Cendre, Selène, Aurèle) au niveau conseillé de l'étape, sans équipement ni étoile supplémentaire · ultimes en automatique." % seeds)
	lines.append("Cibles : étapes 1-9 entre %.0f et %.0f %% de victoire, boss entre %.0f et %.0f %%." % [TARGET_STAGE.x * 100, TARGET_STAGE.y * 100, TARGET_BOSS.x * 100, TARGET_BOSS.y * 100])
	lines.append("")
	lines.append("| Étape | Niveau | Victoire | Cible | Durée moy. | Durée moy. victoire | Survivants moy. | Temps écoulé | OK |")
	lines.append("|---|---|---|---|---|---|---|---|---|")
	var all_ok := true
	var t0 := Time.get_ticks_msec()
	for sid in ch.stages:
		var r := BalanceRunner.run_stage(data, sid, seeds)
		var st: StageDef = data.stages[sid]
		var target := TARGET_BOSS if st.is_boss else TARGET_STAGE
		var ok: bool = r["win_rate"] >= target.x and r["win_rate"] <= target.y
		all_ok = all_ok and ok
		lines.append("| %s%s | %d | %.1f %% | %.0f-%.0f %% | %.1f s | %.1f s | %.2f | %d | %s |" % [sid, " (boss)" if st.is_boss else "", r["level"],
			r["win_rate"] * 100, target.x * 100, target.y * 100, r["avg_s"], r["avg_win_s"], r["avg_survivors"], r["timeouts"], "✅" if ok else "❌"])
		print("%s  lvl %d  win %.1f%%  avg %.1fs  timeouts %d" % [sid, r["level"], r["win_rate"] * 100, r["avg_s"], r["timeouts"]])
	var elapsed := (Time.get_ticks_msec() - t0) / 1000.0
	lines.append("")
	lines.append("## Formations")
	lines.append("")
	lines.append("| Étape | Ennemis (niveau) |")
	lines.append("|---|---|")
	for sid in ch.stages:
		var st2: StageDef = data.stages[sid]
		var parts: PackedStringArray = []
		for f in st2.formation:
			parts.append("%s (%d)" % [f["unit"], f["level"]])
		lines.append("| %s | %s |" % [sid, ", ".join(parts)])
	lines.append("")
	lines.append("## Notes")
	lines.append("")
	lines.append("- « Temps écoulé » = combats perdus au plafond de 90 s (comptés comme défaites).")
	lines.append("- Les niveaux ennemis sont calés par `tools/tune_stage_levels.gd` ; ils compensent la composition de chaque formation et seront rééchelonnés en P2 avec la courbe de progression des héros.")
	lines.append("- Seeds : 1000003 × (i + 1), i = 0..n-1 (reproductible).")
	lines.append("")
	lines.append("Temps de calcul : %.1f s (%.2f ms par combat)." % [elapsed, elapsed * 1000.0 / (seeds * ch.stages.size())])
	lines.append("")
	lines.append("**Résultat : %s**" % ("toutes les étapes dans la cible" if all_ok else "étapes hors cible, voir ❌"))
	var out: String = args.get("out", "")
	if out != "":
		var f := FileAccess.open(out, FileAccess.WRITE)
		f.store_string("\n".join(lines) + "\n")
		f.close()
		print("rapport : ", out)
	quit(0 if all_ok else 2)
