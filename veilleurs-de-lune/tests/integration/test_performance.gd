extends GutTest
## Budget de performance (garde-fou de régression, headless, sans rendu) : le coût CPU de
## nos _process (simulation + vue du combat, décor d'accueil) doit tenir dans une fraction
## de la trame à 60 fps (16,7 ms). Mesure directe des appels, hors harnais de test.

const BUDGET_MS := 3.0


func after_each() -> void:
	Engine.time_scale = 1.0


## Temps moyen d'un appel `fn` (ms) sur `n` appels.
func _time(fn: Callable, n: int) -> float:
	var t0 := Time.get_ticks_usec()
	for i in n:
		fn.call()
	return (Time.get_ticks_usec() - t0) / 1000.0 / n


func test_combat_tient_le_budget_de_trame() -> void:
	Session.current_mode = "campaign"
	Session.current_stage = "ch2_s10"
	var scene: Node2D = load("res://scenes/battle/battle.tscn").instantiate()
	get_tree().root.add_child(scene)
	autofree(scene)
	await wait_seconds(0.3)
	scene.set_process(false)
	# vitesse x3 : 3 × 1/60 s de combat par trame
	var ms := _time(func() -> void: scene._process(3.0 / 60.0), 300)
	gut.p("combat x3 : %.3f ms par trame (%d nœuds)" % [ms, get_tree().get_node_count()])
	assert_lt(ms, BUDGET_MS)


func test_decor_d_accueil_leger() -> void:
	var decor := ParallaxDecor.new()
	decor.size = Vector2(1080, 1920)
	get_tree().root.add_child(decor)
	autofree(decor)
	await wait_process_frames(3)
	decor.set_process(false)
	var ms := _time(func() -> void: decor._process(1.0 / 60.0), 600)
	gut.p("décor : %.3f ms par trame" % ms)
	assert_lt(ms, 1.0)
