extends GutTest
## La scène de combat rejoue un combat complet et affiche le résultat.


func after_each() -> void:
	Engine.time_scale = 1.0
	Session.replay_setup = {}


func test_combat_complet_dans_la_vue() -> void:
	Session.current_stage = "ch1_s01"
	var scene: Node2D = load("res://scenes/battle/battle.tscn").instantiate()
	# hors de l'arbre GUT (dont le mode de traitement bloque _process des enfants)
	get_tree().root.add_child(scene)
	autofree(scene)
	await wait_seconds(0.3)
	assert_eq(scene.units.size(), scene.setup.team_a.size() + scene.setup.team_b.size(), "toutes les unités apparaissent")
	assert_eq(scene.ult_buttons.size(), scene.setup.team_a.size())
	# accélère : le temps de vue suit Engine.time_scale
	Engine.time_scale = 30.0
	var t0 := Time.get_ticks_msec()
	while not scene._ended and Time.get_ticks_msec() - t0 < 30000:
		Engine.time_scale = 30.0  # le hitstop remet la vitesse de jeu : on la réimpose
		await wait_seconds(0.1)
	Engine.time_scale = 1.0
	assert_true(scene._ended, "le combat se termine")
	assert_eq(scene._ev, scene.sim.log.events.size(), "tous les événements ont été joués")


func test_replay_rejoue_le_meme_journal() -> void:
	var d := GameData.loader
	var s := Session.build_setup("ch1_s02")
	var ref := BattleSimulator.new(d, s.duplicate_setup()).run_to_end()
	Session.replay_setup = s.to_dict()
	var scene: Node2D = load("res://scenes/battle/battle.tscn").instantiate()
	# hors de l'arbre GUT (dont le mode de traitement bloque _process des enfants)
	get_tree().root.add_child(scene)
	autofree(scene)
	await wait_seconds(0.3)
	assert_true(scene.replay)
	scene.sim.run_to_end()
	assert_eq(scene.sim.log.digest(), ref.digest())
