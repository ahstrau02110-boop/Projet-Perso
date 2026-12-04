extends Node
## Phase 4 : les 6 réactions entre éléments sur des mannequins, découverte au grimoire
## (sauvegarde de test isolée), gemmes de première découverte.

const ARENA_SCENE: PackedScene = preload("res://scenes/arena/arena.tscn")
const TEST_SAVE: String = "user://test_reactions.json"

var _arena: Arena
var _pool: NodePool
var _dummy: EnemyData
var _failures: PackedStringArray = []
var _checks: int = 0
var _discovered: Array[StringName] = []

var burn: StatusData = load("res://data/statuses/burn.tres")
var chill: StatusData = load("res://data/statuses/chill.tres")
var poison: StatusData = load("res://data/statuses/poison.tres")


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	SaveManager.use_path(TEST_SAVE, true)
	_arena = ARENA_SCENE.instantiate()
	_arena.run_config = TestConfig.long_wave()
	add_child(_arena)
	_arena.spawner.spawning_enabled = false
	_pool = PoolRegistry.get_pool(PoolRegistry.ENEMIES)
	GameState.stats.add_modifiers(&"test_god", [StatModifier.create(Stat.ARMOR, 1.0e7), StatModifier.create(Stat.CRIT_CHANCE, -1.0)] as Array[StatModifier])
	GameState.inventory.weapons.clear()
	Events.inventory_changed.emit()
	_dummy = TestConfig.dummy()
	Events.reaction_discovered.connect(func(reaction: ReactionData, _at: Vector2) -> void: _discovered.append(reaction.id))
	_run()


func _run() -> void:
	await _frames(80)
	_check(GameState.synergies.reactions.size() == 6, "6 réactions chargées")
	await _test_steam()
	await _test_shatter()
	await _test_toxic_blast()
	await _test_venom_arc()
	await _test_radiance()
	await _test_overload()
	_test_grimoire()
	SaveManager.use_path(TEST_SAVE, true)
	SaveManager.use_path(SaveManager.SAVE_PATH)
	TestConfig.report("test_phase_4_reactions", _checks, _failures)
	get_tree().quit(0 if _failures.is_empty() else 1)


func _test_steam() -> void:
	var dummies: Array[Enemy] = await _place([Vector2(300, 0), Vector2(360, 40), Vector2(700, 0)])
	dummies[0].apply_status(chill, 0.0)
	var gems: int = GameState.gems_collected
	Weapon.strike(dummies[0], 10.0, Vector2.ZERO, _weapon("fire_breath"), 1.0)
	_check(not dummies[0].statuses.has(&"chill"), "vapeur : gel consommé")
	_check(dummies[1].statuses.has(&"blind") and dummies[1].hp <= dummies[1].max_hp - 20.0, "vapeur : voisin blessé (×2) et aveuglé")
	_check(not _hurt(dummies[2]), "vapeur : loin épargné")
	_check(_discovered.has(&"steam") and GameState.gems_collected == gems + 5, "vapeur : découverte + 5 gemmes")
	await _frames(2)
	_check(dummies[1].statuses.is_blind() and dummies[1].get_contact_damage() == 0.0, "aveuglé : sans dégâts de contact")


func _test_shatter() -> void:
	var dummies: Array[Enemy] = await _place([Vector2(300, 0)])
	dummies[0].apply_status(chill, 0.0)
	Weapon.strike(dummies[0], 10.0, Vector2.ZERO, _weapon("rockfall"), 0.0)
	_check(is_equal_approx(dummies[0].max_hp - dummies[0].hp, 20.0), "brisure : ×2 sur gelé (%.1f)" % (dummies[0].max_hp - dummies[0].hp))
	_check(not dummies[0].statuses.has(&"chill"), "brisure : gel brisé")
	dummies[0].reaction_cooldown = 0.0
	var before: float = dummies[0].hp
	Weapon.strike(dummies[0], 10.0, Vector2.ZERO, _weapon("rockfall"), 0.0)
	_check(is_equal_approx(before - dummies[0].hp, 10.0), "brisure : normal sans gel")


func _test_toxic_blast() -> void:
	var dummies: Array[Enemy] = await _place([Vector2(300, 0), Vector2(380, 0)])
	for i: int in 5:
		dummies[0].apply_status(poison, 1.0)
	Weapon.strike(dummies[0], 10.0, Vector2.ZERO, _weapon("fireball"), 0.0)
	# Explosion : 10 × 1,5 + 3 × 5 cumuls = 30.
	_check(is_equal_approx(dummies[1].max_hp - dummies[1].hp, 30.0), "explosion toxique : 30 dégâts au voisin (%.1f)" % (dummies[1].max_hp - dummies[1].hp))
	_check(not dummies[0].statuses.has(&"poison"), "explosion toxique : poison consommé")


func _test_venom_arc() -> void:
	var dummies: Array[Enemy] = await _place([Vector2(300, 0), Vector2(400, 0), Vector2(300, 150), Vector2(900, 0)])
	for i: int in 4:
		dummies[0].apply_status(poison, 2.0)
	Weapon.strike(dummies[0], 1.0, Vector2.ZERO, _weapon("chain_lightning"), 0.0)
	_check(dummies[1].statuses.has(&"poison") and dummies[2].statuses.has(&"poison"), "arc venimeux : poison transmis")
	_check(is_equal_approx(dummies[1].statuses.power_of(&"poison"), 2.0), "arc venimeux : puissance d'un cumul")
	_check(not dummies[3].statuses.has(&"poison"), "arc venimeux : loin épargné")
	_check(dummies[0].statuses.stacks_of(&"poison") == 4, "arc venimeux : poison conservé")


func _test_radiance() -> void:
	var dummies: Array[Enemy] = await _place([Vector2(300, 0)])
	dummies[0].apply_status(burn, 4.0)
	Weapon.strike(dummies[0], 1.0, Vector2.ZERO, _weapon("sun_ray"), 0.0)
	_check(is_equal_approx(dummies[0].statuses.power_of(&"burn"), 6.0), "radiance : brûlure +50 %")
	dummies[0].reaction_cooldown = 0.0
	Weapon.strike(dummies[0], 1.0, Vector2.ZERO, _weapon("sun_ray"), 0.0)
	_check(is_equal_approx(dummies[0].statuses.power_of(&"burn"), 6.0), "radiance : une seule fois par statut")


func _test_overload() -> void:
	var lightning: WeaponData = _weapon("chain_lightning")
	var dummies: Array[Enemy] = await _place([Vector2(200, 0), Vector2(520, 0)])
	_check(GameState.synergies.chain_range_multiplier(dummies[0], lightning) == 1.0, "surcharge : rien sans gel")
	dummies[0].apply_status(chill, 0.0)
	_check(is_equal_approx(GameState.synergies.chain_range_multiplier(dummies[0], lightning), 1.6), "surcharge : rebond ×1,6 depuis un gelé")
	GameState.inventory.add_weapon(lightning)
	await _frames(20)
	_check(_hurt(dummies[1]), "surcharge : la chaîne atteint une cible à 320 px")
	GameState.inventory.weapons.clear()
	Events.inventory_changed.emit()


func _test_grimoire() -> void:
	for id: StringName in [&"steam", &"shatter", &"overload", &"toxic_blast", &"venom_arc", &"radiance"]:
		_check(SaveManager.is_discovered(id), "grimoire : %s inscrit" % id)
	_check(_discovered.size() == 6, "6 découvertes annoncées une seule fois (%d)" % _discovered.size())
	SaveManager.load_save()
	_check(SaveManager.is_discovered(&"steam"), "grimoire relu depuis le disque")
	var text: String = FileAccess.get_file_as_string(TEST_SAVE)
	_check(text.contains("\"version\""), "sauvegarde versionnée")


func _place(positions: Array[Vector2]) -> Array[Enemy]:
	_pool.release_all()
	var dummies: Array[Enemy] = []
	for offset: Vector2 in positions:
		dummies.append(_arena.spawner.spawn(_dummy, GameState.player_position + offset))
	await _frames(roundi(Enemy.SPAWN_DURATION * 60.0) + 2)
	return dummies


func _weapon(id: String) -> WeaponData:
	return load("res://data/weapons/%s.tres" % id) as WeaponData


func _hurt(enemy: Enemy) -> bool:
	return enemy.hp < enemy.max_hp


func _frames(count: int) -> void:
	for i: int in count:
		await get_tree().physics_frame


func _check(condition: bool, message: String) -> void:
	_checks += 1
	if not condition:
		_failures.append(message)
