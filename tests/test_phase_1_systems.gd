extends Node2D
## Tests unitaires Phase 1 : stats, pool, courbe d'XP, chargement des données.

var _checks: int = 0
var _failures: PackedStringArray = []
var _levels_gained: int = 0


func _ready() -> void:
	_test_stats()
	_test_pool()
	_test_xp()
	_test_data()
	if _failures.is_empty():
		print("[test_phase_1_systems] %d vérifications OK" % _checks)
	else:
		for failure: String in _failures:
			printerr("ÉCHEC : ", failure)
		print("[test_phase_1_systems] %d échec(s)" % _failures.size())
	get_tree().quit()


func _check(condition: bool, message: String) -> void:
	_checks += 1
	if not condition:
		_failures.append(message)


func _test_stats() -> void:
	var stats: Stats = Stats.new()
	_check(is_equal_approx(stats.get_value(Stat.MAX_HP), 20.0), "base PV max")
	var a: Array[StatModifier] = [StatModifier.create(Stat.MAX_HP, 5.0), StatModifier.create(Stat.MAX_HP, 0.0, 1.5)]
	stats.add_modifiers(&"a", a)
	var b: Array[StatModifier] = [StatModifier.create(Stat.MAX_HP, 5.0, 2.0)]
	stats.add_modifiers(&"b", b)
	# (20 + 5 + 5) × 1.5 × 2 = 90
	_check(is_equal_approx(stats.get_value(Stat.MAX_HP), 90.0), "formule (base + Σ) × Π : %s" % stats.get_value(Stat.MAX_HP))
	stats.remove_source(&"b")
	_check(is_equal_approx(stats.get_value(Stat.MAX_HP), 37.5), "retrait de source")
	var seen: Array[StringName] = []
	stats.changed.connect(func(stat: StringName) -> void: seen.append(stat))
	stats.set_base(Stat.ARMOR, 3.0)
	_check(seen.has(Stat.ARMOR) and is_equal_approx(stats.get_value(Stat.ARMOR), 3.0), "signal changed + base")
	_check(StatModifier.create(Stat.DAMAGE, 0.1).describe() == "+10 % dégâts", "description %")


func _test_pool() -> void:
	var pool: NodePool = NodePool.new()
	pool.pool_id = &"test_pool"
	pool.scene = load("res://scenes/arena/gem.tscn")
	pool.prewarm = 2
	add_child(pool)
	_check(PoolRegistry.get_pool(&"test_pool") == pool, "enregistrement du pool")
	_check(pool.free_count() == 2, "préchauffage")
	var first: Node2D = pool.acquire()
	var second: Node2D = pool.acquire()
	var third: Node2D = pool.acquire()
	_check(pool.active.size() == 3 and pool.free_count() == 0, "acquisition au-delà du préchauffage")
	pool.release(first)
	pool.release(first)
	_check(pool.active.size() == 2 and pool.free_count() == 1, "double libération ignorée")
	_check(pool.active.has(second) and pool.active.has(third), "liste active cohérente")
	var again: Node2D = pool.acquire()
	_check(again == first, "réutilisation de l'instance libérée")
	NodePool.release_node(again)
	_check(not NodePool.is_in_use(again), "release_node")
	pool.queue_free()


func _test_xp() -> void:
	Events.level_gained.connect(func(_l: int) -> void: _levels_gained += 1)
	GameState.start_run(null)
	_check(is_equal_approx(GameState.xp_required(1), 16.0), "XP niveau 1")
	Events.xp_collected.emit(16.0 + 25.0 + 3.0)
	_check(GameState.level == 3 and _levels_gained == 2, "deux niveaux d'un coup")
	_check(is_equal_approx(GameState.xp, 3.0), "reste d'XP")
	_check(is_equal_approx(GameState.stats.get_value(Stat.MAX_HP), 22.0), "bonus PV par niveau")
	var upgrade: LevelUpgradeData = LevelUpgradeData.new()
	upgrade.modifiers = [StatModifier.create(Stat.DAMAGE, 0.25)]
	Events.upgrade_chosen.emit(upgrade)
	Events.upgrade_chosen.emit(upgrade)
	_check(is_equal_approx(GameState.stats.get_value(Stat.DAMAGE), 1.5), "améliorations cumulées")
	GameState.is_running = false


func _test_data() -> void:
	var upgrades: Array[Resource] = DataLoader.load_all("res://data/items/level_upgrades")
	_check(upgrades.size() >= 8, "améliorations de niveau chargées (%d)" % upgrades.size())
	for res: Resource in upgrades:
		var upgrade: LevelUpgradeData = res as LevelUpgradeData
		_check(upgrade != null and not upgrade.modifiers.is_empty(), "amélioration valide %s" % res.resource_path)
	var species: SpeciesData = load("res://data/species/fire.tres")
	_check(species != null and species.starting_weapon != null and species.starting_weapon.weapon_scene != null, "espèce feu + arme")
	for res: Resource in DataLoader.load_all("res://data/enemies"):
		var enemy: EnemyData = res as EnemyData
		_check(enemy != null and enemy.max_hp > 0.0, "ennemi valide %s" % res.resource_path)
