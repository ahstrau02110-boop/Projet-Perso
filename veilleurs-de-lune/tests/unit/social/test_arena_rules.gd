extends GutTest
## Arène côté client : formules identiques au serveur, setup rejouable par le vérificateur.

var d: DataLoader


func before_all() -> void:
	d = StateFixture.data()


func test_vecteurs_elo_communs_avec_le_serveur() -> void:
	var v: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://tests/fixtures/elo_vectors.json"))
	for c in v["cases"]:
		var r := ArenaRules.deltas(int(c["ra"]), int(c["rd"]), bool(c["won"]), v["config"])
		assert_eq([r["attacker"], r["defender"]], [int(c["da"]), int(c["dd"])], str(c))


func test_recompenses_par_rang() -> void:
	assert_eq(int(ArenaRules.rewards_for_rank(1, d.arena)["gems"]), 200)
	assert_eq(int(ArenaRules.rewards_for_rank(99999, d.arena)["gems"]), 30)


func _fight(team_b: Array) -> Dictionary:
	return {"ticket": "t_test", "seed": 123456, "team_b": team_b, "max_ms": 90000}


func test_le_verificateur_retrouve_le_meme_combat() -> void:
	var gs := StateFixture.fresh()
	var team_a := TeamBuilder.team_from_state(d, gs)
	var team_b := TeamBuilder.starting_team(d, 3)
	# défense adverse telle que renvoyée par le serveur (JSON)
	var srv_b: Array = JSON.parse_string(JSON.stringify(team_b))
	var s := ArenaRules.battle_setup(_fight(srv_b), team_a)
	var sim := BattleSimulator.new(d, s)
	# entrées manuelles (ultimes) comme en jeu
	while not sim.finished:
		sim.step()
		for u in sim.units:
			if u.team == BattleSimulator.TEAM_A and sim.auto_ult_wanted(u.uid):
				sim.queue_input(u.uid)
	var server_view: Dictionary = JSON.parse_string(JSON.stringify(sim.log.setup))
	var v := BattleVerifier.verify(d, server_view)
	assert_true(v["ok"])
	assert_eq(v["digest"], sim.log.digest(), "même journal au bit près")
	assert_eq(v["won"], sim.winner == BattleSimulator.TEAM_A)


func test_verificateur_refuse_les_unites_invalides() -> void:
	var team := TeamBuilder.starting_team(d, 3)
	var bad: Array = JSON.parse_string(JSON.stringify(team))
	bad[0]["id"] = "heros_inconnu"
	var setup := {"seed": 1, "team_a": bad, "team_b": team, "max_ms": 90000}
	assert_false(BattleVerifier.verify(d, setup)["ok"])
	var huge: Array = JSON.parse_string(JSON.stringify(team))
	huge[0]["stats"]["atk"] = 999_999_999
	assert_eq(BattleVerifier.verify(d, {"seed": 1, "team_a": huge, "team_b": team, "max_ms": 90000})["error"], "stat:atk")
