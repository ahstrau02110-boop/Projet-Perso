extends GutTest
## Statuts : durée, cumul, rafraîchissement, dissipation, DoT/HoT, mort pendant un effet, boucliers.

const F := preload("res://tests/helpers/battle_fixture.gd")


func _sim_target(stats: Dictionary = {}) -> BattleSimulator:
	var sim := F.sim([F.unit(0, {"atk": 100}, {"basic": "t_noop"})], [F.unit(0, stats.merged({"hp": 10000}), {"basic": "t_noop"})])
	sim.step(1)
	return sim


func test_duree_et_expiration() -> void:
	var sim := _sim_target()
	sim._apply_status(sim.unit(1), sim.unit(2), "slow", 1000, 1, 1000)
	assert_not_null(sim.unit(2).find_status("slow"))
	sim.step(9)
	assert_not_null(sim.unit(2).find_status("slow"))
	sim.step(2)
	assert_null(sim.unit(2).find_status("slow"))
	assert_eq(F.events_of(sim.log, BattleLog.STATUS_EXPIRE).size(), 1)


func test_modificateur_de_stat() -> void:
	var sim := _sim_target({"spd": 100})
	sim._apply_status(sim.unit(1), sim.unit(2), "slow", 5000, 1, 1000)
	assert_eq(sim.unit(2).stat("spd"), 70, "-30 %")


func test_cumul_plafonne() -> void:
	var sim := _sim_target()
	for i in 5:
		sim._apply_status(sim.unit(1), sim.unit(2), "burn", 3000, 1, 1000)
	var st := sim.unit(2).find_status("burn")
	assert_eq(st.stacks, 3, "max_stacks = 3")
	assert_eq(sim.unit(2).statuses.size(), 1)


func test_rafraichissement() -> void:
	var sim := _sim_target()
	sim._apply_status(sim.unit(1), sim.unit(2), "slow", 1000, 1, 1000)
	sim.step(5)
	sim._apply_status(sim.unit(1), sim.unit(2), "slow", 2000, 1, 1000)
	assert_eq(sim.unit(2).find_status("slow").remaining_ms, 2000)
	assert_eq(sim.unit(2).find_status("slow").stacks, 1)


func test_dot_ticks_et_valeur() -> void:
	var sim := _sim_target()
	sim._apply_status(sim.unit(1), sim.unit(2), "burn", 3000, 2, 1000)
	var hp0 := sim.unit(2).hp
	sim.step(31)
	var ticks := F.events_of(sim.log, BattleLog.STATUS_TICK).size()
	assert_eq(ticks, 3, "1 tick par seconde pendant 3 s")
	# 100 ATK × 120 ‰ × 2 cumuls = 24 par tick
	assert_eq(hp0 - sim.unit(2).hp, 72)


func test_hot_soigne() -> void:
	var sim := _sim_target({"hp": 10000})
	sim.unit(2).hp = 5000
	sim._apply_status(sim.unit(2), sim.unit(2), "regen", 2000, 1, 1000)
	sim.step(21)
	assert_eq(sim.unit(2).hp, 5000 + 2 * 300, "3 % des PV max par seconde")


func test_mort_pendant_un_dot() -> void:
	var sim := _sim_target({"hp": 30})
	sim._apply_status(sim.unit(1), sim.unit(2), "burn", 5000, 3, 1000)
	sim.step(15)
	assert_false(sim.unit(2).alive)
	assert_true(sim.finished)
	assert_eq(sim.winner, 0)
	assert_eq(sim.unit(2).statuses.size(), 0, "statuts retirés à la mort")


func test_purification_et_dissipation() -> void:
	var sim := _sim_target()
	var t := sim.unit(2)
	sim._apply_status(sim.unit(1), t, "burn", 5000, 1, 1000)
	sim._apply_status(sim.unit(1), t, "slow", 5000, 1, 1000)
	sim._apply_status(sim.unit(1), t, "atk_up", 5000, 1, 1000)
	sim._apply_status(sim.unit(1), t, "taunt", 5000, 1, 1000)
	sim._remove_statuses(t, 1, "any_negative", "cleanse")
	assert_null(t.find_status("slow"), "le plus récent d'abord")
	assert_not_null(t.find_status("burn"))
	sim._remove_statuses(t, 5, "buff", "dispel")
	assert_null(t.find_status("atk_up"))
	assert_not_null(t.find_status("taunt"), "non dissipable")


func test_etourdi_bloque_l_action() -> void:
	var sim := F.sim([F.unit(0, {"atk": 10})], [F.unit(0, {"hp": 100000}, {"basic": "t_noop"})])
	sim.step(1)
	sim._apply_status(sim.unit(2), sim.unit(1), "stun", 3000, 1, 1000)
	var before := F.events_of(sim.log, BattleLog.ACTION_START).filter(func(e: Dictionary) -> bool: return e["src"] == 1).size()
	sim.step(25)
	var after := F.events_of(sim.log, BattleLog.ACTION_START).filter(func(e: Dictionary) -> bool: return e["src"] == 1).size()
	assert_eq(after, before)


func test_bouclier_absorbe_puis_casse() -> void:
	var sim := _sim_target({"hp": 1000})
	var t := sim.unit(2)
	t.shields.append({"amount": 150, "remaining_ms": 5000})
	sim._deal_damage(sim.unit(1), t, 100, false, 0, "skill")
	assert_eq(t.hp, 1000)
	assert_eq(t.shield_total(), 50)
	sim._deal_damage(sim.unit(1), t, 100, false, 0, "skill")
	assert_eq(t.hp, 950)
	assert_eq(t.shield_total(), 0)
	assert_eq(F.events_of(sim.log, BattleLog.SHIELD_BREAK).size(), 1)


func test_marque_augmente_les_degats_subis() -> void:
	var sim := _sim_target()
	var t := sim.unit(2)
	assert_eq(t.stat("dmg_reduction"), 0)
	sim._apply_status(sim.unit(1), t, "mark", 5000, 1, 1000)
	assert_eq(t.stat("dmg_reduction"), -300)


func test_execution_sous_le_seuil() -> void:
	var sim := _sim_target({"hp": 1000})
	var t := sim.unit(2)
	var sk := SkillDef.new()
	sk.kind = "active"
	t.hp = 350
	sim._apply_effect(sim.unit(1), sk, {"type": "execute", "threshold": 300}, t)
	assert_true(t.alive, "35 % : pas d'exécution")
	t.hp = 250
	sim._apply_effect(sim.unit(1), sk, {"type": "execute", "threshold": 300}, t)
	assert_false(t.alive)
	assert_eq(F.events_of(sim.log, BattleLog.EXECUTE).size(), 1)


func test_purification_pendant_un_tick_sans_erreur() -> void:
	# un DoT fait passer le boss sous 50 % : sa phase 2 purifie ses statuts en plein parcours
	var d := F.data()
	var boss := TeamBuilder.enemy_spec(d, "gargoyle_matriarch", 10, 0)
	var sim := F.sim([F.unit(0, {"atk": 1}, {"basic": "t_noop"})], [boss])
	sim.step(1)
	var b := sim.unit(2)
	b.hp = b.max_hp / 2 + 5
	sim._apply_status(sim.unit(1), b, "poison", 5000, 5, 1000)
	sim._apply_status(sim.unit(1), b, "slow", 5000, 1, 1000)
	sim.step(15)
	assert_eq(b.phase_index, 1, "phase 2 déclenchée par le DoT")
	assert_null(b.find_status("poison"), "purifié")
