extends GutTest
## Moteur : déterminisme, ordre ATB, énergie, ultime, ciblage, statuts, phases.

const F := preload("res://tests/helpers/battle_fixture.gd")


func test_determinisme_meme_seed_meme_log() -> void:
	var a := BattleSimulator.new(F.data(), F.stage_setup("ch1_s05", 42)).run_to_end()
	var b := BattleSimulator.new(F.data(), F.stage_setup("ch1_s05", 42)).run_to_end()
	assert_eq(a.digest(), b.digest())
	assert_eq(a.events.size(), b.events.size())
	assert_gt(a.events.size(), 50)


func test_seeds_differents_logs_differents() -> void:
	var a := BattleSimulator.new(F.data(), F.stage_setup("ch1_s05", 1)).run_to_end()
	var b := BattleSimulator.new(F.data(), F.stage_setup("ch1_s05", 2)).run_to_end()
	assert_ne(a.digest(), b.digest())


func test_replay_depuis_setup_serialise() -> void:
	var s := F.stage_setup("ch1_s10", 7)
	s.ult_mode_a = "manual"
	var sim := BattleSimulator.new(F.data(), s)
	# ultimes manuels déclenchés en cours de combat
	var asked := 0
	while not sim.finished:
		sim.step()
		for u in sim.units:
			if u.team == 0 and u.alive and u.energy >= 100 and sim.tick % 7 == 0:
				if sim.queue_input(u.uid):
					asked += 1
	var log1 := sim.log
	assert_gt(asked, 0, "des ultimes manuels ont été demandés")
	var replay_setup := BattleSetup.from_dict(JsonUtil.normalize_ints(JSON.parse_string(JSON.stringify(log1.setup))))
	var log2 := BattleSimulator.new(F.data(), replay_setup).run_to_end()
	assert_eq(log2.digest(), log1.digest(), "replay identique, entrées manuelles comprises")


func test_instantane_meme_resultat_que_journalise() -> void:
	var s1 := F.stage_setup("ch1_s07", 99)
	var s2 := F.stage_setup("ch1_s07", 99)
	s2.record_events = false
	var a := BattleSimulator.new(F.data(), s1)
	var b := BattleSimulator.new(F.data(), s2)
	a.run_to_end()
	b.run_to_end()
	assert_eq(a.winner, b.winner)
	assert_eq(a.t_ms, b.t_ms)
	assert_eq(b.log.events.size(), 1, "seul BATTLE_END est conservé")


func test_ordre_par_vitesse() -> void:
	var s := F.setup([F.unit(0, {"spd": 200})], [F.unit(0, {"spd": 100, "hp": 100000})])
	s.seed = 3
	var sim := BattleSimulator.new(F.data(), s)
	sim.rules = sim.rules.duplicate()
	sim.rules["initial_atb_max"] = 0
	sim.step(40)
	var counts := {1: 0, 2: 0}
	for e in F.events_of(sim.log, BattleLog.ACTION_START):
		counts[e["src"]] += 1
	assert_almost_eq(float(counts[1]) / counts[2], 2.0, 0.35, "deux fois plus rapide = deux fois plus d'actions")


func test_egalite_departagee_par_uid() -> void:
	var sim := F.sim([F.unit(0)], [F.unit(0, {"hp": 100000})])
	sim.rules = sim.rules.duplicate()
	sim.rules["initial_atb_max"] = 0
	sim.step(30)
	var starts := F.events_of(sim.log, BattleLog.ACTION_START)
	assert_eq(starts[0]["src"], 1, "même jauge, même vitesse : uid le plus bas d'abord")


func test_energie_attaque_et_coup_recu() -> void:
	var sim := F.sim([F.unit(0, {"energy_on_attack": 10})], [F.unit(0, {"hp": 100000, "energy_on_hit": 7, "energy_on_attack": 0}, {"basic": "t_noop"})])
	sim.step(20)
	var a := sim.unit(1)
	var b := sim.unit(2)
	var attacks := 0
	for e in F.events_of(sim.log, BattleLog.SKILL_RESOLVE):
		if e["src"] == 1:
			attacks += 1
	assert_eq(a.energy, mini(100, attacks * 10))
	assert_eq(b.energy, mini(100, attacks * 7))


func test_ultime_auto_a_100() -> void:
	var sim := F.sim([F.unit(0, {"energy_on_attack": 50, "atk": 1}, {"ultimate": "t_ult_all"})], [F.unit(0, {"hp": 100000}, {"basic": "t_noop"})])
	sim.step(80)
	var ults := F.events_of(sim.log, BattleLog.ACTION_START).filter(func(e: Dictionary) -> bool: return e["data"]["kind"] == "ultimate")
	assert_gt(ults.size(), 0)
	assert_eq(F.events_of(sim.log, BattleLog.ULT_READY).size() >= ults.size(), true)


func test_ultime_manuel_attend_l_entree() -> void:
	var s := F.setup([F.unit(0, {"energy_on_attack": 50, "atk": 1}, {"ultimate": "t_ult_all"})], [F.unit(0, {"hp": 100000}, {"basic": "t_noop"})])
	s.ult_mode_a = "manual"
	var sim := BattleSimulator.new(F.data(), s)
	sim.step(60)
	var kinds := F.events_of(sim.log, BattleLog.ACTION_START).map(func(e: Dictionary) -> String: return e["data"]["kind"])
	assert_false("ultimate" in kinds, "pas d'ultime sans demande")
	assert_eq(sim.unit(1).energy, 100)
	assert_true(sim.queue_input(1))
	sim.step(10)
	kinds = F.events_of(sim.log, BattleLog.ACTION_START).map(func(e: Dictionary) -> String: return e["data"]["kind"])
	assert_true("ultimate" in kinds)
	assert_false(sim.queue_input(2), "l'équipe adverse ne reçoit pas d'entrée")


func test_ciblage_plus_proche_ligne_avant() -> void:
	var sim := F.sim([F.unit(2)], [F.unit(3, {"hp": 99999}), F.unit(1, {"hp": 99999})])
	sim.step(30)
	var r := F.events_of(sim.log, BattleLog.SKILL_RESOLVE).filter(func(e: Dictionary) -> bool: return e["src"] == 1)
	assert_eq(r[0]["data"]["targets"], [3], "la ligne avant (slot 1, uid 3) avant la ligne arrière")


func test_ciblage_ligne_arriere_et_repli() -> void:
	var d := F.data()
	var caster := BattleUnit.new()
	caster.uid = 1
	caster.team = 0
	caster.slot = 0
	var units: Array[BattleUnit] = [caster]
	for i in 3:
		var u := BattleUnit.new()
		u.uid = 10 + i
		u.team = 1
		u.slot = [0, 3, 4][i]
		u.max_hp = 100
		u.hp = 100 - i * 10
		units.append(u)
	var rng := BattleRng.new(1)
	var back := BattleTargeting.select(caster, {"side": "enemy", "selector": "back_row"}, units, rng)
	assert_eq(back[0].slot >= 2, true)
	var low := BattleTargeting.select(caster, {"side": "enemy", "selector": "lowest_hp", "count": 2}, units, rng)
	assert_eq(low.map(func(u: BattleUnit) -> int: return u.uid), [12, 11])
	var all := BattleTargeting.select(caster, {"side": "enemy", "selector": "all"}, units, rng)
	assert_eq(all.size(), 3)
	units[2].alive = false
	units[3].alive = false
	var fb := BattleTargeting.select(caster, {"side": "enemy", "selector": "back_row", "fallback": "nearest"}, units, rng)
	assert_eq(fb.map(func(u: BattleUnit) -> int: return u.uid), [10], "plus de ligne arrière : repli")
	assert_not_null(d)


func test_provocation_attire_les_coups() -> void:
	var caster := BattleUnit.new()
	caster.uid = 1
	caster.team = 0
	caster.slot = 0
	var near := BattleUnit.new()
	near.uid = 2
	near.team = 1
	near.slot = 0
	var taunter := BattleUnit.new()
	taunter.uid = 3
	taunter.team = 1
	taunter.slot = 4
	taunter.statuses.append(BattleStatus.new(F.data().statuses["taunt"], 3, 0, 5000, 1, 1000))
	var units: Array[BattleUnit] = [caster, near, taunter]
	var t := BattleTargeting.select(caster, {"side": "enemy", "selector": "nearest"}, units, BattleRng.new(1))
	assert_eq(t[0].uid, 3)
	var t2 := BattleTargeting.select(caster, {"side": "enemy", "selector": "back_row"}, units, BattleRng.new(1))
	assert_eq(t2[0].uid, 3, "back_row ignore la provocation mais vise ici la seule unité arrière")
	var t3 := BattleTargeting.select(caster, {"side": "enemy", "selector": "all"}, units, BattleRng.new(1))
	assert_eq(t3.size(), 2, "les sélecteurs de zone ignorent la provocation")


func test_degats_reels_appliques() -> void:
	var sim := F.sim([F.unit(0, {"atk": 200})], [F.unit(0, {"hp": 100000, "def": 100}, {"basic": "t_noop"})])
	sim.rules = sim.rules.duplicate()
	sim.rules["damage_variance"] = 0
	sim.step(30)
	var hits := F.events_of(sim.log, BattleLog.HIT)
	assert_gt(hits.size(), 0)
	assert_eq(hits[0]["data"]["amount"], 100, "200 × 100/(100+100)")


func test_avantage_de_faction_en_combat() -> void:
	var sim := F.sim([F.unit(0, {"atk": 100}, {}, "lune")], [F.unit(0, {"hp": 100000}, {"basic": "t_noop"}, "sylve")])
	sim.rules = sim.rules.duplicate()
	sim.rules["damage_variance"] = 0
	sim.step(30)
	var h := F.events_of(sim.log, BattleLog.HIT)[0]
	assert_eq(h["data"]["amount"], 125)
	assert_eq(h["data"]["faction"], 1)


func test_critique_et_esquive_statistiques() -> void:
	var crits := 0
	var misses := 0
	var hits := 0
	for seed in 40:
		var sim := F.sim([F.unit(0, {"crit_rate": 300, "accuracy": 1000}, {"basic": "t_basic"})],
			[F.unit(0, {"hp": 1000000, "evasion": 200}, {"basic": "t_noop"})], seed + 1)
		sim.step(100)
		for e in sim.log.events:
			if e["type"] == BattleLog.HIT:
				hits += 1
				if e["data"]["crit"]:
					crits += 1
			elif e["type"] == BattleLog.MISS:
				misses += 1
	var total := hits + misses
	assert_almost_eq(float(misses) / total, 0.2, 0.05, "esquive ≈ 20 %")
	assert_almost_eq(float(crits) / hits, 0.3, 0.05, "critique ≈ 30 %")


func test_plafond_90_s_defaite() -> void:
	var sim := F.sim([F.unit(0, {"atk": 0}, {"basic": "t_noop"})], [F.unit(0, {"atk": 0}, {"basic": "t_noop"})])
	sim.run_to_end()
	assert_eq(sim.winner, BattleSimulator.TEAM_B)
	assert_eq(sim.end_reason, "timeout")
	assert_eq(sim.t_ms, 90000)


func test_victoire_par_elimination() -> void:
	var sim := F.sim([F.unit(0, {"atk": 1000})], [F.unit(0, {"hp": 50}, {"basic": "t_noop"})])
	sim.run_to_end()
	assert_eq(sim.winner, BattleSimulator.TEAM_A)
	assert_eq(sim.end_reason, "wipe")
	assert_eq(F.events_of(sim.log, BattleLog.DEATH).size(), 1)
	assert_eq(sim.log.events.back()["type"], BattleLog.BATTLE_END)


func test_sort_annule_si_le_lanceur_meurt_avant_l_impact() -> void:
	var sim := F.sim([F.unit(0, {"atk": 5000, "spd": 1000})], [F.unit(0, {"hp": 10, "spd": 1000})], 5)
	sim.run_to_end()
	var resolves := F.events_of(sim.log, BattleLog.SKILL_RESOLVE)
	for r in resolves:
		assert_true(sim.unit(r["src"]) != null)
	assert_eq(resolves.filter(func(e: Dictionary) -> bool: return e["src"] == 2).size(), 0,
		"la cible meurt au premier impact : son sort en cours n'est jamais résolu")
