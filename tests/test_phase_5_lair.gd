extends Node
## Phase 5 : scène du repaire (achats, couvoir, choix du dragon et de l'arène) et boucle complète
## repaire → run (bonus appliqués) → fin de run → retour au repaire avec récompenses créditées.

const LAIR_SCENE: PackedScene = preload("res://scenes/lair/lair.tscn")

var _failures: PackedStringArray = []
var _checks: int = 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	Meta.add_gold(5000)
	Meta.add_gems(100)
	Meta.add_egg_progress(Meta.egg_cost())
	SaveManager.set_value("last_seen", Time.get_unix_time_from_system() - 3.0 * 3600.0)
	Meta.reload()
	var lair: Lair = LAIR_SCENE.instantiate() as Lair
	get_tree().root.add_child.call_deferred(lair)
	await lair.ready
	get_tree().current_scene = lair
	_check(lair.start_button.has_focus(), "Partir a le focus")
	_check(lair.toast_text().begins_with("Absence (3 h 00)"), "bilan de l'absence affiché (%s)" % lair.toast_text())

	var scales: LairUpgradeData = Meta.upgrades[3]
	var button: Button = lair.upgrade_buttons[scales.id]
	var gold: int = Meta.gold()
	_check(not button.disabled, "amélioration achetable")
	button.pressed.emit()
	_check(Meta.level_of(scales) == 1 and Meta.gold() < gold, "achat depuis le bouton")
	var rack: LairUpgradeData = Meta.upgrades[9]
	var rack_button: Button = lair.upgrade_buttons[rack.id]
	rack_button.pressed.emit()
	_check(Meta.level_of(rack) == 1, "achat en gemmes depuis le bouton")

	_check(not lair.hatch_button.disabled, "œuf prêt : bouton actif")
	lair.hatch_button.pressed.emit()
	var born: SpeciesData = Meta.selected_species()
	_check(born.id != &"fire" and Meta.is_unlocked(born), "éclosion : la nouvelle espèce est choisie")
	_check(lair.hatch_button.disabled and lair.toast_text().begins_with("Éclosion"), "couvoir relancé")
	var locked: int = 0
	for species: SpeciesData in Meta.species:
		var card: Button = lair.species_buttons[species.id]
		locked += 1 if card.disabled else 0
	_check(locked == 4, "4 espèces encore verrouillées (silhouettes)")

	var first_arena: ArenaData = Meta.selected_arena()
	lair.cycle_arena(1)
	var arena_data: ArenaData = Meta.selected_arena()
	_check(arena_data != first_arena, "changement d'arène")

	lair.start_button.pressed.emit()
	for i: int in 3:
		await get_tree().process_frame
	var arena: Arena = get_tree().current_scene as Arena
	_check(arena != null, "Partir lance la run")
	if arena == null:
		_finish()
		return
	_check(arena.species == born and arena.arena_data == arena_data, "espèce et arène choisies au repaire")
	_check(GameState.inventory.max_weapon_slots == 7, "emplacement du Râtelier")
	_check(is_equal_approx(GameState.stats.get_value(Stat.MAX_HP), GameState.stats.get_base(Stat.MAX_HP) + 3.0)
		or GameState.stats.get_value(Stat.MAX_HP) > GameState.stats.get_base(Stat.MAX_HP), "PV des Écailles robustes")
	_check(GameState.inventory.weapons[0].data == born.starting_weapon, "arme de départ de la nouvelle espèce")

	var gold_before: int = Meta.gold()
	var runs: int = SaveManager.get_int("runs")
	arena.player.take_damage(1.0e6)
	for i: int in 30:
		await get_tree().process_frame
	_check(arena.run_end_panel.visible and SaveManager.get_int("runs") == runs + 1, "mort : fin de run, run comptée")
	_check(Meta.gold() >= gold_before, "récompenses créditées")
	arena.run_end_panel.lair_button.pressed.emit()
	for i: int in 3:
		await get_tree().process_frame
	_check(get_tree().current_scene is Lair, "retour au repaire")
	_finish()


func _finish() -> void:
	get_tree().current_scene.queue_free()
	await get_tree().process_frame
	TestConfig.report("test_phase_5_lair", _checks, _failures)
	get_tree().quit(0 if _failures.is_empty() else 1)


func _check(condition: bool, message: String) -> void:
	_checks += 1
	if not condition:
		_failures.append(message)
