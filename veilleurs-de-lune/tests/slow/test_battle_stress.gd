extends GutTest
## Robustesse : 10 000 combats aléatoires (équipes, niveaux, seeds) sans crash ni boucle infinie.
## Équilibrage : fenêtres de victoire du chapitre 1 (échantillon réduit ; rapport complet via tools/sim_balance.gd).

const F := preload("res://tests/helpers/battle_fixture.gd")
const N_RANDOM := 10000


func test_10000_combats_aleatoires() -> void:
	var d := F.data()
	var heroes := d.heroes.keys()
	var enemies := d.enemies.keys()
	var rng := RandomNumberGenerator.new()
	rng.seed = 20261129
	var max_ticks := 0
	var t0 := Time.get_ticks_msec()
	for i in N_RANDOM:
		var s := BattleSetup.new()
		s.seed = rng.randi()
		s.record_events = i % 50 == 0
		s.ult_mode_a = "auto" if rng.randf() < 0.8 else "manual"
		var slots_a := [0, 1, 2, 3, 4]
		var slots_b := [0, 1, 2, 3, 4]
		for k in rng.randi_range(1, 5):
			s.team_a.append(TeamBuilder.hero_spec(d, heroes[rng.randi() % heroes.size()], rng.randi_range(1, 40), slots_a.pop_at(rng.randi() % slots_a.size())))
		for k in rng.randi_range(1, 5):
			s.team_b.append(TeamBuilder.enemy_spec(d, enemies[rng.randi() % enemies.size()], rng.randi_range(1, 40), slots_b.pop_at(rng.randi() % slots_b.size())))
		var sim := BattleSimulator.new(d, s)
		sim.run_to_end()
		if not sim.finished or sim.tick > 901:
			fail_test("combat %d non terminé (seed %d)" % [i, s.seed])
			return
		max_ticks = maxi(max_ticks, sim.tick)
	assert_lte(max_ticks, 901, "plafond de 90 s respecté")
	gut.p("10 000 combats en %.1f s" % ((Time.get_ticks_msec() - t0) / 1000.0))


func test_equilibrage_fenetres_chapitre_1() -> void:
	var d := F.data()
	var stages: PackedStringArray = d.chapters["ch1"].stages + d.chapters["ch2"].stages
	for sid in stages:
		var st: StageDef = d.stages[sid]
		var r := BalanceRunner.run_stage(d, sid, 200, 5)
		# marge de ±5 points pour l'échantillon de 200 combats
		if st.is_boss:
			assert_between(r["win_rate"], 0.35, 0.65, "%s boss : %.1f %%" % [sid, r["win_rate"] * 100])
		else:
			assert_between(r["win_rate"], 0.65, 1.0, "%s : %.1f %%" % [sid, r["win_rate"] * 100])
			assert_lte(r["win_rate"], 0.98, "%s trop facile : %.1f %%" % [sid, r["win_rate"] * 100])
