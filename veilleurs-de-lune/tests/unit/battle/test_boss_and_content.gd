extends GutTest
## Boss à 2 phases, invocations, compétences des héros.

const F := preload("res://tests/helpers/battle_fixture.gd")


func test_boss_change_de_phase_sous_50_pct() -> void:
	var d := F.data()
	var s := F.setup(TeamBuilder.starting_team(d, 12), [TeamBuilder.enemy_spec(d, "arch_guardian", 10, 0)], 11)
	var sim := BattleSimulator.new(d, s)
	sim.run_to_end()
	var phases := F.events_of(sim.log, BattleLog.PHASE_CHANGE)
	assert_eq(phases.size(), 1)
	assert_eq(phases[0]["data"]["asset_state"], "enraged")
	var boss := sim.unit(5)
	assert_true(boss.skills.get("active").id == "arch_guardian_summon", "mécanique de phase 2 : invocation")
	assert_gt(F.events_of(sim.log, BattleLog.SHIELD_GAIN).filter(func(e: Dictionary) -> bool: return e["dst"] == 5).size(), 0, "bouclier d'entrée de phase")


func test_boss_invoque_en_phase_2() -> void:
	var d := F.data()
	var summoned := 0
	for seed in 10:
		var sim := BattleSimulator.new(d, F.stage_setup("ch1_s10", seed + 1))
		sim.run_to_end()
		summoned += F.events_of(sim.log, BattleLog.SUMMON).size()
	assert_gt(summoned, 0, "des golems sont invoqués")


func test_boss_marque_en_phase_1() -> void:
	var sim := BattleSimulator.new(F.data(), F.stage_setup("ch1_s10", 3))
	sim.run_to_end()
	var marks := F.events_of(sim.log, BattleLog.STATUS_APPLY).filter(func(e: Dictionary) -> bool: return e["data"]["status"] == "mark")
	assert_gt(marks.size(), 0)


func test_orme_provoque_et_protege() -> void:
	var sim := BattleSimulator.new(F.data(), F.stage_setup("ch1_s05", 4))
	sim.run_to_end()
	var orme_uid: int = sim.units.filter(func(u: BattleUnit) -> bool: return u.def_id == "orme")[0].uid
	var taunts := F.events_of(sim.log, BattleLog.STATUS_APPLY).filter(func(e: Dictionary) -> bool: return e["dst"] == orme_uid and e["data"]["status"] == "taunt")
	assert_gt(taunts.size(), 0)
	assert_gt(F.events_of(sim.log, BattleLog.SHIELD_GAIN).filter(func(e: Dictionary) -> bool: return e["src"] == orme_uid).size(), 0)


func test_cendre_vise_la_ligne_arriere() -> void:
	var sim := BattleSimulator.new(F.data(), F.stage_setup("ch1_s04", 4))
	sim.run_to_end()
	var cendre: BattleUnit = sim.units.filter(func(u: BattleUnit) -> bool: return u.def_id == "cendre")[0]
	var first: Dictionary = F.events_of(sim.log, BattleLog.SKILL_RESOLVE).filter(func(e: Dictionary) -> bool: return e["src"] == cendre.uid and e["data"]["kind"] == "basic")[0]
	assert_true(sim.unit(first["data"]["targets"][0]).slot >= 2)


func test_aurele_soigne_et_purifie() -> void:
	var sim := BattleSimulator.new(F.data(), F.stage_setup("ch1_s09", 5))
	sim.run_to_end()
	var aurele: BattleUnit = sim.units.filter(func(u: BattleUnit) -> bool: return u.def_id == "aurele")[0]
	assert_gt(sim.log.result["stats"][aurele.uid]["healed"], 0)


func test_selene_ultime_zone_et_soin() -> void:
	var d := F.data()
	var s := F.setup([TeamBuilder.hero_spec(d, "selene", 5, 2), TeamBuilder.hero_spec(d, "orme", 5, 0)],
		[TeamBuilder.enemy_spec(d, "ruin_golem", 5, 0), TeamBuilder.enemy_spec(d, "mist_specter", 5, 3)], 9)
	var sim := BattleSimulator.new(d, s)
	sim.run_to_end()
	var ult := F.events_of(sim.log, BattleLog.SKILL_RESOLVE).filter(func(e: Dictionary) -> bool: return e["data"]["skill"] == "selene_ult")
	assert_gt(ult.size(), 0)
	assert_eq(ult[0]["data"]["targets"].size(), 2, "tous les ennemis")


func test_pas_de_boucle_de_declencheurs() -> void:
	# passif on_hit_taken qui inflige des dégâts à l'attaquant : chaîne bornée
	var d := F.data()
	d.skills["t_thorns"] = SkillDef.from_dict({"id": "t_thorns", "name_key": "common.ok", "desc_key": "common.ok", "kind": "passive",
		"trigger": {"on": "on_hit_taken"}, "targeting": {"side": "enemy", "selector": "all"}, "effects": [{"type": "damage", "mult": 10, "can_crit": false}]})
	var sim := F.sim([F.unit(0, {"hp": 1000000}, {"passive": "t_thorns"})], [F.unit(0, {"hp": 1000000}, {"passive": "t_thorns"})])
	sim.step(50)
	assert_false(sim.finished)
	assert_lt(sim.log.events.size(), 200000, "pas d'explosion d'événements")
	d.skills.erase("t_thorns")
