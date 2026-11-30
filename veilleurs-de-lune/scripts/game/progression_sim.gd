class_name ProgressionSim
extends RefCounted
## Simulateur de progression headless : rejoue un profil de joueur sur N jours avec
## les vrais systèmes (AFK, récompenses, progression, équipement, combats simulés).
## À chaque connexion : récolte AFK (+ récoltes rapides selon le profil), dépenses
## gloutonnes (niveaux, étoiles, éveil, équipement), puis tentatives sur l'étape suivante.
## La première session (tutoriel) enchaîne les combats tant qu'ils sont gagnés.

const T0 := 1_767_225_600   # 2026-01-01 00:00 UTC (date fictive, seule la durée compte)

var data: DataLoader
var profile: Dictionary
var state: GameState
var prog: HeroProgression
var eq: EquipmentSystem
var camp: CampaignProgress
var afk: AfkCalculator
var events: Array[Dictionary] = []   # {t_h, type, detail}
var battles := 0
var wins := 0
var _seed := 1


func _init(data_loader: DataLoader, profile_def: Dictionary, seed_value: int = 1) -> void:
	data = data_loader
	profile = profile_def
	_seed = seed_value
	prog = HeroProgression.new(data)
	eq = EquipmentSystem.new(data)
	camp = CampaignProgress.new(data)
	afk = AfkCalculator.new(data)
	var starters := {}
	for e in data.starting_team["heroes"]:
		starters[e["hero"]] = prog.start_stars(e["hero"])
	var raw := SaveSchema.default_state(data.rules["new_player"], T0, starters, data.starting_team["heroes"])
	raw["profile"]["player_id"] = "sim-%s-%d" % [profile["id"], seed_value]
	state = GameState.new(raw)


## Retourne {chapter_id: heure de fin} et les stats finales.
func run(days: int) -> Dictionary:
	var chapter_done := {}
	var first := true
	for day in days:
		for h in profile["session_hours"]:
			var now := T0 + day * 86400 + int(float(h) * 3600.0)
			_session(now, first)
			first = false
			for ch in camp.chapters():
				if not chapter_done.has(ch.id) and camp.chapter_cleared(state, ch.id):
					chapter_done[ch.id] = float(now - T0) / 3600.0
					events.append({"t_h": chapter_done[ch.id], "type": "chapter", "detail": ch.id})
			if camp.frontier(state) == "":
				return _result(chapter_done, now)
	return _result(chapter_done, T0 + days * 86400)


func _session(now: int, tutorial: bool) -> void:
	var day := AfkCalculator.day_key(now)
	if int(profile.get("gems_per_day", 0)) > 0 and state.data.get("_sim_gem_day", "") != day:
		state.data["_sim_gem_day"] = day
		Wallet.new(state).add({"gems": int(profile["gems_per_day"])})
	afk.claim(state, now)
	while afk.quick_claims_left(state, day) > 0:
		var cost := afk.quick_claim_cost(state, day)
		if cost > 0 and not profile.get("pay_quick_claims", false):
			break
		if afk.quick_claim(state, now, day)["error"] != AfkCalculator.Err.OK:
			break
	_spend()
	var attempts := 999 if tutorial else int(profile["attempts_per_session"])
	var losses := 0
	while attempts > 0:
		var stage := camp.frontier(state)
		if stage == "":
			return
		attempts -= 1
		if _fight(stage, now):
			losses = 0
			_spend()
		else:
			losses += 1
			if tutorial and losses >= 3:
				return


func _fight(stage_id: String, now: int) -> bool:
	var st: StageDef = data.stages[stage_id]
	var s := BattleSetup.new()
	_seed += 1
	s.seed = _seed * 7919 + now
	s.team_a = TeamBuilder.team_from_state(data, state)
	s.team_b = TeamBuilder.stage_team(data, stage_id)
	s.max_ms = st.time_limit_ms
	s.record_events = false
	var sim := BattleSimulator.new(data, s)
	sim.run_to_end()
	battles += 1
	var won := sim.winner == BattleSimulator.TEAM_A
	if won:
		wins += 1
		camp.complete(state, stage_id, true)
		events.append({"t_h": float(now - T0) / 3600.0, "type": "clear", "detail": stage_id})
	return won


## Dépenses gloutonnes : équipement d'abord (gratuit), puis étoiles/éveil, puis niveaux
## du héros le plus bas, puis améliorations d'équipement avec le reste.
func _spend() -> void:
	_summon()
	_auto_equip()
	for hid in state.heroes():
		while prog.star_up(state, hid) == HeroProgression.Err.OK:
			pass
		prog.awaken(state, hid)
	var progressed := true
	while progressed:
		progressed = false
		var ids: Array = state.heroes().keys()
		ids.sort_custom(func(a: String, b: String) -> bool: return int(state.hero(a)["level"]) < int(state.hero(b)["level"]))
		for hid in ids:
			if prog.level_up(state, hid) == HeroProgression.Err.OK:
				progressed = true
				break
	# améliorations : la pièce équipée la moins chère d'abord
	var guard := 0
	while guard < 500:
		guard += 1
		var best_uid := 0
		var best_cost := 1 << 60
		for hid in state.heroes():
			for inst in eq.hero_items(state, hid):
				if int(inst["level"]) >= eq.max_level(inst):
					continue
				var c: int = eq.upgrade_cost(inst)["gold"]
				if c < best_cost:
					best_cost = c
					best_uid = int(inst["uid"])
		if best_uid == 0 or eq.upgrade(state, best_uid) != EquipmentSystem.Err.OK:
			break


## Invocations : parchemins dès qu'il y en a 10, gemmes au-delà d'une réserve (récoltes rapides).
## L'équipe est recomposée automatiquement par puissance après chaque invocation.
var summons := 0


func _summon() -> void:
	var g := GachaService.new(data)
	var changed := false
	for bid in ["standard", "featured_neree"]:
		var scroll: String = data.banners[bid]["scroll"]
		while state.balance(scroll) >= 10:
			g.summon(state, bid, 10)
			summons += 10
			changed = true
	var reserve := 150 if profile.get("pay_quick_claims", false) else 0
	while state.balance("gems") >= 2700 + reserve:
		g.summon(state, "featured_neree", 10)
		summons += 10
		changed = true
	if changed or state.formation().size() < mini(Formation.MAX, state.heroes().size()):
		Formation.apply(state, Formation.auto(data, state))


## Meilleure pièce par emplacement, attribuée dans l'ordre de la formation.
func _auto_equip() -> void:
	var order := {"legendary": 4, "epic": 3, "rare": 2, "common": 1}
	for slot in EquipmentSystem.SLOTS:
		var pool := eq.candidates(state, slot)
		var i := 0
		for f in state.formation():
			if i >= pool.size():
				break
			var hid: String = f["hero"]
			var cur := int(state.hero(hid)["equipment"][slot])
			var cand: Dictionary = pool[i]
			var cur_score := 0
			if cur > 0:
				var ci := state.equipment_instance(cur)
				cur_score = order[eq.def_of(ci)["rarity"]] * 100 + int(ci["level"])
			var cand_score: int = order[eq.def_of(cand)["rarity"]] * 100 + int(cand["level"])
			if cand_score > cur_score:
				eq.equip(state, hid, int(cand["uid"]))
			i += 1


func _result(chapter_done: Dictionary, now: int) -> Dictionary:
	var levels := {}
	for hid in state.heroes():
		levels[hid] = "%d (%d★)" % [int(state.hero(hid)["level"]), int(state.hero(hid)["stars"])]
	return {
		"profile": profile["id"], "chapters": chapter_done, "hours": float(now - T0) / 3600.0,
		"frontier": camp.frontier(state), "cleared": state.cleared().size(), "battles": battles, "wins": wins,
		"levels": levels, "power": prog.team_power(state), "gold": state.balance("gold"), "gems": state.balance("gems"),
		"equipment": state.equipment_list().size(), "summons": summons, "heroes": state.heroes().size(),
	}
