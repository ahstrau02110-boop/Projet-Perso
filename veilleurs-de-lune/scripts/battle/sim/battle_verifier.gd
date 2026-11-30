class_name BattleVerifier
extends RefCounted
## Rejoue un setup sérialisé (anti-triche) et rend le résultat de référence.
## Les unités sont validées avant le combat (statistiques bornées, compétences connues).

const MAX_STAT := 10_000_000


static func verify(data: DataLoader, setup_dict: Dictionary) -> Dictionary:
	var d: Dictionary = JsonUtil.normalize_ints(setup_dict.duplicate(true))
	for team in ["team_a", "team_b"]:
		if not (d.get(team) is Array) or (d[team] as Array).is_empty() or (d[team] as Array).size() > 5:
			return {"ok": false, "error": "team"}
		for u in d[team]:
			var err := _check_unit(data, u)
			if err != "":
				return {"ok": false, "error": err}
	var s := BattleSetup.from_dict(d)
	s.record_events = true
	var sim := BattleSimulator.new(data, s)
	var log := sim.run_to_end()
	return {"ok": true, "error": "", "winner": sim.winner, "won": sim.winner == BattleSimulator.TEAM_A,
		"digest": log.digest(), "t_ms": sim.t_ms}


static func _check_unit(data: DataLoader, u: Variant) -> String:
	if not (u is Dictionary):
		return "unit"
	var kind: String = u.get("kind", "")
	var id: String = u.get("id", "")
	if kind == "hero" and not data.heroes.has(id):
		return "hero:" + id
	if kind == "enemy" and not data.enemies.has(id):
		return "enemy:" + id
	if kind != "hero" and kind != "enemy":
		return "kind"
	if int(u.get("slot", -1)) < 0 or int(u.get("slot", -1)) > 4:
		return "slot"
	var stats: Variant = u.get("stats", {})
	if not (stats is Dictionary):
		return "stats"
	for k in stats:
		if absi(int(stats[k])) > MAX_STAT:
			return "stat:" + String(k)
	for slot in (u.get("skills", {}) as Dictionary):
		if not data.skills.has(u["skills"][slot]):
			return "skill"
	return ""
