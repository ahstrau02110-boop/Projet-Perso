extends Node
## Vérifications Phase 3 hors run : statuts, ennemi sous statut, données d'armes, stades.

const ENEMY_SCENE: PackedScene = preload("res://scenes/enemies/enemy.tscn")
const WEAPON_IDS: Array[StringName] = [&"fire_breath", &"frost_breath", &"chain_lightning", &"toxic_spit", &"tail_swipe", &"rockfall"]

var _failures: PackedStringArray = []
var _checks: int = 0

var burn: StatusData = load("res://data/statuses/burn.tres")
var poison: StatusData = load("res://data/statuses/poison.tres")
var chill: StatusData = load("res://data/statuses/chill.tres")
var stun: StatusData = load("res://data/statuses/stun.tres")


func _ready() -> void:
	_test_status_set()
	_test_enemy_statuses()
	_test_weapons_data()
	_test_stages()
	if _failures.is_empty():
		print("[test_phase_3_systems] %d vérifications OK" % _checks)
	else:
		for failure: String in _failures:
			print("ÉCHEC : " + failure)
		print("[test_phase_3_systems] %d échec(s)" % _failures.size())
	get_tree().quit(0 if _failures.is_empty() else 1)


func _test_status_set() -> void:
	var statuses: StatusSet = StatusSet.new()
	_check(statuses.is_empty() and statuses.speed_factor() == 1.0, "statuts vides")
	statuses.apply(burn, 2.0, false)
	var damage: float = 0.0
	for i: int in 60:
		damage += statuses.tick(1.0 / 60.0)
	_check(is_equal_approx(damage, 4.0), "brûlure : 2 ticks de 2 en 1 s (%.2f)" % damage)
	statuses.apply(burn, 2.0, false)
	_check(statuses.stacks_of(&"burn") == 1, "brûlure non cumulable")
	for i: int in 240:
		statuses.tick(1.0 / 60.0)
	_check(not statuses.has(&"burn"), "brûlure expirée")

	for i: int in 15:
		statuses.apply(poison, 1.0, false)
	_check(statuses.stacks_of(&"poison") == poison.max_stacks, "poison plafonné à %d cumuls" % poison.max_stacks)
	damage = 0.0
	for i: int in 62:
		damage += statuses.tick(1.0 / 60.0)
	_check(is_equal_approx(damage, 10.0), "poison 10 cumuls = 10 par tick (%.2f)" % damage)

	statuses.clear()
	statuses.apply(chill, 0.0, false)
	_check(is_equal_approx(statuses.speed_factor(), chill.slow_factor), "gel ralentit")
	statuses.apply(stun, 0.0, false)
	_check(statuses.speed_factor() == 0.0, "étourdi = immobile")
	_check(statuses.tint() == stun.tint, "teinte du statut prioritaire")

	statuses.clear()
	_check(not statuses.apply(stun, 0.0, true), "boss immunisé à l'étourdissement")
	statuses.apply(chill, 0.0, true)
	for i: int in roundi(chill.duration * 0.5 * 60.0) + 2:
		statuses.tick(1.0 / 60.0)
	_check(not statuses.has(&"chill"), "gel réduit de moitié sur boss")


func _test_enemy_statuses() -> void:
	var enemy: Enemy = ENEMY_SCENE.instantiate()
	add_child(enemy)
	var data: EnemyData = load("res://data/enemies/soldier_shield.tres")
	var bounds: Rect2 = Rect2(-1000, -1000, 2000, 2000)
	enemy.setup(data, 1.0, 1.0, Vector2(500, 0))
	_check(not enemy.apply_status(burn, 1.0), "pas de statut pendant l'apparition")
	for i: int in 40:
		enemy.tick(1.0 / 60.0, Vector2.ZERO, bounds)
	_check(enemy.apply_status(stun, 0.0), "statut appliqué")
	var before: Vector2 = enemy.position
	for i: int in 30:
		enemy.tick(1.0 / 60.0, Vector2.ZERO, bounds)
	_check(enemy.position == before, "ennemi étourdi immobile")
	for i: int in 60:
		enemy.tick(1.0 / 60.0, Vector2.ZERO, bounds)
	_check(enemy.position.x < before.x - 50.0, "ennemi repart après l'étourdissement")
	var killed: Array[bool] = [false]
	enemy.died.connect(func(_e: Enemy) -> void: killed[0] = true)
	enemy.apply_status(burn, 5.0)
	for i: int in 120:
		if not enemy.is_alive():
			break
		enemy.tick(1.0 / 60.0, Vector2.ZERO, bounds)
	_check(killed[0] and not enemy.is_alive(), "brûlure tue (14 PV, 5 par tick)")
	enemy.setup(data, 1.0, 1.0, Vector2(500, 0))
	_check(enemy.statuses.is_empty(), "statuts vidés à la réutilisation")
	enemy.queue_free()


func _test_weapons_data() -> void:
	var fire: SpeciesData = load("res://data/species/fire.tres")
	_check(fire.starting_weapon.id == &"fire_breath", "espèce Feu démarre au Souffle de feu")
	for id: StringName in WEAPON_IDS:
		var weapon: WeaponData = load("res://data/weapons/%s.tres" % id)
		_check(weapon != null and weapon.id == id, "arme %s chargée" % id)
		if weapon == null:
			continue
		var node: Weapon = weapon.weapon_scene.instantiate() as Weapon
		_check(node != null, "%s : scène d'arme valide" % id)
		if node != null:
			node.free()
		_check(weapon.in_shop, "%s en boutique" % id)
		_check(weapon.describe(1).length() > 0, "%s : description" % id)
	var fire_breath: WeaponData = load("res://data/weapons/fire_breath.tres")
	_check(fire_breath.status == burn and fire_breath.describe(1).contains("Brûlure"), "souffle de feu : brûlure")
	_check(fire_breath.get_status_power(4) > fire_breath.get_status_power(1), "puissance du statut monte avec le niveau")
	var rockfall: WeaponData = load("res://data/weapons/rockfall.tres")
	_check(rockfall.status == stun and rockfall.describe(1).contains("(50 %)"), "éboulis : étourdit (50 %)")
	var chain: WeaponData = load("res://data/weapons/chain_lightning.tres")
	_check(chain.describe(1).contains("3 cibles"), "éclair : 3 cibles")
	var ember: WeaponData = load("res://data/weapons/ember_spit.tres")
	_check(not ember.in_shop, "crachat de braise retiré de la boutique")


func _test_stages() -> void:
	var evolution: DragonEvolution = DragonEvolution.new()
	add_child(evolution)
	var levels: PackedInt32Array = []
	var last_scale: float = 0.0
	var increasing: bool = true
	for stage: DragonStageData in evolution.stages:
		levels.append(stage.required_level)
		increasing = increasing and stage.visual_scale > last_scale
		last_scale = stage.visual_scale
	_check(levels == PackedInt32Array([1, 5, 12, 20, 30]), "5 stades aux niveaux 1/5/12/20/30 (%s)" % [levels])
	_check(increasing, "échelle croissante par stade")
	_check(evolution.stages[0].egg_shell, "premier stade avec coquille")
	_check(evolution.stage_for_level(1) == 0 and evolution.stage_for_level(4) == 0, "niveaux 1-4 : stade 1")
	_check(evolution.stage_for_level(5) == 1 and evolution.stage_for_level(19) == 2, "niveaux 5 et 19")
	_check(evolution.stage_for_level(30) == 4 and evolution.stage_for_level(80) == 4, "forme ultime dès 30")
	evolution.free()


func _check(condition: bool, message: String) -> void:
	_checks += 1
	if not condition:
		_failures.append(message)
