extends Node
## Phase 4 : attaques data-driven (projectiles, zones, charges, regards, invocations),
## déplacements (recul des tireurs, zigzag), élites, bouclier de pierre, données des vagues.

const ARENA_SCENE: PackedScene = preload("res://scenes/arena/arena.tscn")

var _arena: Arena
var _pool: NodePool
var _failures: PackedStringArray = []
var _checks: int = 0
var _hits: int = 0
var _slows: int = 0
var _elite_kills: int = 0
var _summons: int = 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	seed(11)
	_arena = ARENA_SCENE.instantiate()
	_arena.run_config = TestConfig.long_wave()
	add_child(_arena)
	_arena.spawner.spawning_enabled = false
	_pool = PoolRegistry.get_pool(PoolRegistry.ENEMIES)
	var god: Array[StatModifier] = [StatModifier.create(Stat.ARMOR, 1.0e7)]
	GameState.stats.add_modifiers(&"test_god", god)
	Events.player_hit.connect(func(_damage: float) -> void: _hits += 1)
	Events.player_slowed.connect(func(_factor: float, _duration: float) -> void: _slows += 1)
	Events.elite_killed.connect(func(_data: EnemyData, _at: Vector2) -> void: _elite_kills += 1)
	Events.minions_summoned.connect(func(_data: EnemyData, _at: Vector2, _count: int) -> void: _summons += 1)
	_run()


func _run() -> void:
	await _frames(80)
	GameState.inventory.weapons.clear()
	Events.inventory_changed.emit()
	await _frames(2)
	await _test_archer()
	await _test_mage()
	await _test_charge(&"elite_knight")
	await _test_charge(&"creature_minotaur")
	await _test_harpy()
	await _test_gaze()
	await _test_elite()
	for id: StringName in [&"boss_captain", &"boss_gorgon", &"boss_hydra", &"boss_chimera", &"boss_cerberus", &"boss_kraken"]:
		await _test_boss(id)
	_test_summon()
	_test_block()
	_test_waves()
	TestConfig.report("test_phase_4_enemies", _checks, _failures)
	get_tree().quit(0 if _failures.is_empty() else 1)


func _test_archer() -> void:
	var archer: Enemy = await _place(&"soldier_archer", Vector2(250, 0))
	var start: float = _distance(archer)
	var fired: bool = false
	for i: int in 220:
		await get_tree().physics_frame
		fired = fired or HazardLayer.instance().projectile_count() > 0
	_check(_distance(archer) > start + 60.0, "archer : recule vers sa distance de tir")
	_check(fired, "archer : tire des projectiles")
	_check(_hits > 0, "archer : projectile touche le joueur")


func _test_mage() -> void:
	var mage: Enemy = await _place(&"elite_mage", Vector2(450, 0))
	var zoned: bool = false
	for i: int in 330:
		await get_tree().physics_frame
		zoned = zoned or HazardLayer.instance().zone_count() > 0
	_check(mage.is_alive(), "mage : vivant")
	_check(zoned, "mage : zone au sol annoncée")
	_check(_hits > 0, "mage : zone touche le joueur immobile")


func _test_charge(id: StringName) -> void:
	var enemy: Enemy = await _place(id, Vector2(350, 0))
	var charged: bool = false
	var max_step: float = 0.0
	var last: Vector2 = enemy.global_position
	for i: int in 300:
		await get_tree().physics_frame
		charged = charged or enemy.is_charging()
		max_step = maxf(max_step, enemy.global_position.distance_to(last))
		last = enemy.global_position
	_check(charged, "%s : charge annoncée" % id)
	_check(max_step * 60.0 > enemy.data.speed * 3.0, "%s : ruée bien plus rapide que la marche" % id)


func _test_harpy() -> void:
	var harpy: Enemy = await _place(&"creature_harpy", Vector2(700, 0))
	var drift: float = 0.0
	for i: int in 60:
		await get_tree().physics_frame
		drift = maxf(drift, absf(harpy.global_position.y - GameState.player_position.y))
	_check(drift > 20.0, "harpie : trajectoire en zigzag")


func _test_gaze() -> void:
	_reset()
	HazardLayer.gaze(GameState.player_position + Vector2(300, 0), Vector2.LEFT, 40.0, 600.0, 0.3, 1.0, 0.4, 2.0, Color.GREEN)
	_check(HazardLayer.instance().gaze_count() == 1, "regard : annoncé")
	await _frames(30)
	_check(_slows > 0 and _arena.player.is_slowed(), "regard : ralentit le joueur dans le cône")
	_check(_hits > 0, "regard : inflige des dégâts")
	_reset()
	HazardLayer.gaze(GameState.player_position + Vector2(300, 0), Vector2.RIGHT, 40.0, 600.0, 0.3, 1.0, 0.4, 2.0, Color.GREEN)
	await _frames(30)
	_check(_slows == 0, "regard : épargne hors du cône")


func _test_elite() -> void:
	var data: EnemyData = load("res://data/enemies/soldier_shield.tres")
	var normal: Enemy = await _place(&"soldier_shield", Vector2(600, 0))
	var elite: Enemy = _arena.spawner.spawn(data, GameState.player_position + Vector2(-600, 0))
	elite.setup(data, 1.0, 1.0, elite.global_position, true)
	var plain_max: float = normal.max_hp
	normal.setup(data, 1.0, 1.0, normal.global_position, false)
	plain_max = normal.max_hp
	_check(elite.is_elite and not normal.is_elite, "élite : marqué")
	_check(is_equal_approx(elite.max_hp, plain_max * Enemy.ELITE_HP), "élite : PV ×4")
	_check(is_equal_approx(elite.contact_damage, normal.contact_damage * Enemy.ELITE_DAMAGE), "élite : dégâts ×1.5")
	_check(elite.radius > normal.radius, "élite : plus gros")
	await _frames(40)
	var gems: int = GameState.gems_collected
	elite.take_damage(1.0e6, Vector2.ZERO)
	normal.take_damage(1.0e6, Vector2.ZERO)
	_check(_elite_kills == 1, "élite : seule la mort d'un élite est signalée")
	_check(GameState.gems_collected == gems + GameState.ELITE_GEMS, "élite : gemme bonus")
	var boss: Enemy = _arena.spawner.spawn(load("res://data/enemies/boss_captain.tres") as EnemyData, GameState.player_position + Vector2(0, 500), true)
	boss.setup(boss.data, 1.0, 1.0, boss.global_position, true)
	_check(not boss.is_elite, "élite : jamais sur un boss")
	_reset()


## Chaque boss enchaîne au moins deux types d'attaques différents en 10 s.
func _test_boss(id: StringName) -> void:
	var boss: Enemy = await _place(id, Vector2(400, 0))
	_summons = 0
	var kinds: Dictionary = {}
	var layer: HazardLayer = HazardLayer.instance()
	var counts: PackedInt32Array = [0, 0, 0]
	for i: int in 600:
		await get_tree().physics_frame
		if layer.projectile_count() > counts[0]:
			kinds[&"projectile"] = true
		if layer.zone_count() > counts[1]:
			kinds[&"zone"] = true
		if layer.gaze_count() > counts[2]:
			kinds[&"gaze"] = true
		counts = [layer.projectile_count(), layer.zone_count(), layer.gaze_count()]
		if boss.is_charging():
			kinds[&"charge"] = true
		if _summons > 0:
			kinds[&"summon"] = true
	_check(boss.data.attacks.size() >= 2 and kinds.size() >= 2, "%s : patterns variés (%s)" % [id, ", ".join(PackedStringArray(kinds.keys()))])
	_check(not boss.is_enraged(), "%s : calme au-dessus de 50 %% PV" % id)
	boss.hp = boss.max_hp * 0.4
	_check(boss.is_enraged(), "%s : enragé sous 50 %% PV" % id)
	_reset()


func _test_summon() -> void:
	_reset()
	var before: int = _pool.active.size()
	_arena.spawner.spawning_enabled = true
	Events.minions_summoned.emit(load("res://data/enemies/soldier_spearman.tres") as EnemyData, GameState.player_position + Vector2(500, 0), 3)
	_arena.spawner.spawning_enabled = false
	_check(_pool.active.size() == before + 3, "invocation : 3 sbires")
	Events.minions_summoned.emit(load("res://data/enemies/soldier_spearman.tres") as EnemyData, GameState.player_position + Vector2(500, 0), 3)
	_check(_pool.active.size() == before + 3, "invocation : bloquée hors vague")
	_reset()


func _test_block() -> void:
	var at: Vector2 = GameState.player_position + Vector2(200, 0)
	HazardLayer.fire(at, Vector2.LEFT * 10.0, 8.0, 1.0, 5.0, Color.RED)
	HazardLayer.fire(at + Vector2(0, 300), Vector2.LEFT * 10.0, 8.0, 1.0, 5.0, Color.RED)
	var blocked: int = HazardLayer.block_projectiles(PackedVector2Array([at]), 20.0, Color.WHITE)
	_check(blocked == 1 and HazardLayer.instance().projectile_count() == 1, "bouclier : détruit seulement le projectile touché")
	var shell: WeaponData = load("res://data/weapons/stone_shell.tres")
	_check(shell.blocks_projectiles, "bouclier de pierre : bloque les projectiles")
	_reset()


func _test_waves() -> void:
	var config: RunConfig = load("res://data/waves/run_config.tres")
	var last_chance: float = 0.0
	var ordered: bool = true
	var max_tier_late: int = 0
	for i: int in config.waves.size():
		var wave: WaveData = config.waves[i]
		ordered = ordered and wave.elite_chance >= last_chance
		last_chance = wave.elite_chance
		if i >= 14:
			for entry: WaveSpawnEntry in wave.spawns:
				max_tier_late = maxi(max_tier_late, entry.enemy.tier)
	_check(config.waves.size() == 20, "vagues : 20")
	_check(config.waves[0].elite_chance == 0.0 and last_chance > 0.0, "vagues : élites absents au début, présents ensuite")
	_check(ordered, "vagues : chance d'élite croissante")
	_check(max_tier_late >= 3, "vagues : créatures (tier 3) en fin de run")
	_check(config.waves[9].boss != null and not config.tier_bosses.is_empty(), "vagues : capitaine en 10, boss de palier en 20")
	_check(config.tier_bosses.size() == 5, "vagues : 5 légendes en boucle (Gorgone, Hydre, Chimère, Cerbère, Kraken)")


func _place(id: StringName, offset: Vector2) -> Enemy:
	_reset()
	var enemy: Enemy = _arena.spawner.spawn(load("res://data/enemies/%s.tres" % id) as EnemyData, GameState.player_position + offset)
	await _frames(roundi(Enemy.SPAWN_DURATION * 60.0) + 2)
	return enemy


func _reset() -> void:
	_pool.release_all()
	HazardLayer.instance().clear()
	_hits = 0
	_slows = 0


func _distance(enemy: Enemy) -> float:
	return enemy.global_position.distance_to(GameState.player_position)


func _frames(count: int) -> void:
	for i: int in count:
		await get_tree().physics_frame


func _check(condition: bool, message: String) -> void:
	_checks += 1
	if not condition:
		_failures.append(message)
