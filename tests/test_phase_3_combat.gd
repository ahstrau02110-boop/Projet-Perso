extends Node
## Phase 3 en run : éclosion, chaque arme sur des mannequins immobiles, évolution jusqu'à
## la forme ultime, puis charge à 400 ennemis avec les 6 armes équipées.

const ARENA_SCENE: PackedScene = preload("res://scenes/arena/arena.tscn")
const STRESS_ENEMIES: int = 400
const STRESS_FRAMES: int = 300
const MAX_STRESS_MEAN_MS: float = 8.0

var _arena: Arena
var _pool: NodePool
var _dummy: EnemyData
var _failures: PackedStringArray = []
var _checks: int = 0
var _evolutions: int = 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	seed(42)
	_arena = ARENA_SCENE.instantiate()
	_arena.run_config = _make_config()
	add_child(_arena)
	_arena.spawner.spawning_enabled = false
	_pool = PoolRegistry.get_pool(PoolRegistry.ENEMIES)
	var god: Array[StatModifier] = [StatModifier.create(Stat.ARMOR, 1.0e7), StatModifier.create(Stat.CRIT_CHANCE, -1.0)]
	GameState.stats.add_modifiers(&"test_god", god)
	_dummy = EnemyData.new()
	_dummy.id = &"dummy"
	_dummy.max_hp = 1.0e6
	_dummy.speed = 0.0
	_dummy.contact_damage = 0.0
	Events.dragon_evolved.connect(func(_stage: DragonStageData) -> void: _evolutions += 1)
	_run()


func _run() -> void:
	await _test_hatch()
	await _test_fire_breath()
	await _test_frost_breath()
	await _test_chain_lightning()
	await _test_toxic_spit()
	await _test_tail_swipe()
	await _test_rockfall()
	await _test_evolution()
	await _test_stress()
	if _failures.is_empty():
		print("[test_phase_3_combat] %d vérifications OK" % _checks)
	else:
		for failure: String in _failures:
			print("ÉCHEC : " + failure)
		print("[test_phase_3_combat] %d échec(s)" % _failures.size())
	get_tree().quit(0 if _failures.is_empty() else 1)


func _test_hatch() -> void:
	var evolution: DragonEvolution = _arena.player.evolution()
	_check(evolution.is_hatching(), "l'œuf éclot au départ")
	_check(not (_arena.player.get_node(^"Visual") as Node2D).visible, "dragon caché dans l'œuf")
	await _frames(80)
	_check(not evolution.is_hatching() and (_arena.player.get_node(^"Visual") as Node2D).visible, "dragon sorti de l'œuf")
	_check(evolution.stage_index == 0, "stade 1 au niveau 1")


func _test_fire_breath() -> void:
	var dummies: Array[Enemy] = await _setup(&"fire_breath", [Vector2(150, 0), Vector2(220, 40), Vector2(-200, 0), Vector2(0, 250)])
	await _frames(10)
	_check(_hurt(dummies[0]) and _hurt(dummies[1]), "souffle de feu : cône touché")
	_check(not _hurt(dummies[2]) and not _hurt(dummies[3]), "souffle de feu : hors cône épargné")
	_check(dummies[0].statuses.has(&"burn"), "souffle de feu : brûlure")


func _test_frost_breath() -> void:
	var dummies: Array[Enemy] = await _setup(&"frost_breath", [Vector2(150, 0), Vector2(-200, 0)])
	await _frames(10)
	_check(dummies[0].statuses.has(&"chill") and not dummies[1].statuses.has(&"chill"), "souffle glacial : gel dans le cône")


func _test_chain_lightning() -> void:
	var dummies: Array[Enemy] = await _setup(&"chain_lightning", [Vector2(200, 0), Vector2(380, 0), Vector2(560, 0), Vector2(740, 0)])
	await _frames(10)
	_check(_hurt(dummies[0]) and _hurt(dummies[1]) and _hurt(dummies[2]), "éclair : 3 cibles en chaîne")
	_check(not _hurt(dummies[3]), "éclair : 4e cible épargnée")


func _test_toxic_spit() -> void:
	var dummies: Array[Enemy] = await _setup(&"toxic_spit", [Vector2(250, 0), Vector2(280, 40), Vector2(450, 0)])
	await _frames(20)
	var weapon: PuddleWeapon = _weapon() as PuddleWeapon
	_check(weapon != null and weapon.active_puddles() >= 1, "crachat toxique : flaque posée")
	_check(dummies[0].statuses.has(&"poison") and dummies[1].statuses.has(&"poison"), "crachat toxique : poison dans la flaque")
	_check(not _hurt(dummies[2]), "crachat toxique : hors flaque épargné")
	await _frames(240)
	_check(dummies[0].statuses.stacks_of(&"poison") >= 3, "crachat toxique : poison cumulé (%d)" % dummies[0].statuses.stacks_of(&"poison"))


func _test_tail_swipe() -> void:
	var dummies: Array[Enemy] = await _setup(&"tail_swipe", [Vector2(120, 0), Vector2(60, -110), Vector2(-150, 0)])
	var start: Array[float] = [dummies[0].global_position.length(), dummies[1].global_position.length()]
	await _frames(30)
	_check(dummies[0].global_position.length() > start[0] + 60.0, "coup de queue : recul")
	_check(_hurt(dummies[1]), "coup de queue : arc large")
	_check(not _hurt(dummies[2]), "coup de queue : dos épargné")


func _test_rockfall() -> void:
	var dummies: Array[Enemy] = await _setup(&"rockfall", [Vector2(200, 0), Vector2(260, 0), Vector2(320, 0)])
	var stunned: bool = false
	for i: int in 300:
		await get_tree().physics_frame
		for dummy: Enemy in dummies:
			stunned = stunned or dummy.statuses.has(&"stun")
	_check(_hurt(dummies[0]) and _hurt(dummies[1]) and _hurt(dummies[2]), "éboulis : perfore 2 ennemis")
	_check(stunned, "éboulis : étourdit")


func _test_evolution() -> void:
	_pool.release_all()
	var evolution: DragonEvolution = _arena.player.evolution()
	var hurtbox: CollisionShape2D = _arena.player.get_node(^"Hurtbox/CollisionShape2D")
	var radius: float = (hurtbox.shape as CircleShape2D).radius
	var scale_before: float = evolution.visual_scale()
	Events.xp_collected.emit(12000.0)
	_check(GameState.level >= 30, "niveau 30 atteint (%d)" % GameState.level)
	_check(_evolutions == 4, "4 évolutions (%d)" % _evolutions)
	_check(evolution.stage_index == 4, "forme ultime")
	_check(_arena.hud.toast_text().contains("Forme ultime"), "annonce de l'évolution")
	await _frames(40)
	_check(evolution.visual_scale() > scale_before * 1.5, "le dragon a grandi")
	_check((hurtbox.shape as CircleShape2D).radius == radius, "hitbox constante")


func _test_stress() -> void:
	GameState.inventory.weapons.clear()
	for id: StringName in [&"fire_breath", &"frost_breath", &"chain_lightning", &"toxic_spit", &"tail_swipe", &"rockfall"]:
		GameState.inventory.add_weapon(load("res://data/weapons/%s.tres" % id) as WeaponData)
	Events.inventory_changed.emit()
	var samples: PackedFloat32Array = []
	var last: int = Time.get_ticks_usec()
	for frame: int in STRESS_FRAMES + 60:
		while _pool.active.size() < STRESS_ENEMIES:
			_arena.spawner.spawn_random()
		await get_tree().physics_frame
		var now: int = Time.get_ticks_usec()
		if frame >= 60:
			samples.append((now - last) / 1000.0)
		last = now
	var total: float = 0.0
	for value: float in samples:
		total += value
	var mean: float = total / samples.size()
	samples.sort()
	print("[combat] stress 6 armes, %d ennemis : moy %.2f ms | p95 %.2f ms" % [STRESS_ENEMIES, mean, samples[int(samples.size() * 0.95)]])
	_check(mean <= MAX_STRESS_MEAN_MS, "CPU moyen 6 armes ≤ %.0f ms (%.2f)" % [MAX_STRESS_MEAN_MS, mean])


## Équipe une seule arme (au centre du dragon) et place des mannequins immobiles, déjà ciblables.
func _setup(weapon_id: StringName, positions: Array[Vector2]) -> Array[Enemy]:
	_pool.release_all()
	GameState.inventory.weapons.clear()
	GameState.inventory.add_weapon(load("res://data/weapons/%s.tres" % weapon_id) as WeaponData)
	Events.inventory_changed.emit()
	var dummies: Array[Enemy] = []
	var origin: Vector2 = GameState.player_position
	for offset: Vector2 in positions:
		dummies.append(_arena.spawner.spawn(_dummy, origin + offset))
	await _frames(roundi(Enemy.SPAWN_DURATION * 60.0) + 2)
	return dummies


func _weapon() -> Weapon:
	return _arena.player.get_node(^"Weapons").get_child(0) as Weapon


func _hurt(enemy: Enemy) -> bool:
	return enemy.hp < enemy.max_hp


func _frames(count: int) -> void:
	for i: int in count:
		await get_tree().physics_frame


## Une vague très longue, sans apparition automatique (le test place les ennemis).
func _make_config() -> RunConfig:
	var spearman: WaveSpawnEntry = WaveSpawnEntry.new()
	spearman.enemy = load("res://data/enemies/soldier_spearman.tres")
	var wave: WaveData = WaveData.new()
	wave.duration = 600.0
	wave.spawns = [spearman]
	var config: RunConfig = RunConfig.new()
	config.waves = [wave]
	return config


func _check(condition: bool, message: String) -> void:
	_checks += 1
	if not condition:
		_failures.append(message)
