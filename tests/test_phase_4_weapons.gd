extends Node
## Phase 4 : chaque nouvelle arme sur des mannequins immobiles, puis charge à 400 ennemis
## avec 6 des nouvelles armes.

const ARENA_SCENE: PackedScene = preload("res://scenes/arena/arena.tscn")
const STRESS_ENEMIES: int = 400
const STRESS_FRAMES: int = 300
const MAX_STRESS_MEAN_MS: float = 8.0

var _arena: Arena
var _pool: NodePool
var _dummy: EnemyData
var _failures: PackedStringArray = []
var _checks: int = 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	seed(7)
	_arena = ARENA_SCENE.instantiate()
	_arena.run_config = TestConfig.long_wave()
	add_child(_arena)
	_arena.spawner.spawning_enabled = false
	_pool = PoolRegistry.get_pool(PoolRegistry.ENEMIES)
	var god: Array[StatModifier] = [StatModifier.create(Stat.ARMOR, 1.0e7), StatModifier.create(Stat.CRIT_CHANCE, -1.0)]
	GameState.stats.add_modifiers(&"test_god", god)
	_dummy = TestConfig.dummy()
	_run()


func _run() -> void:
	await _frames(80)
	await _test_fireball()
	await _test_ember_rain()
	await _test_frost_aura()
	await _test_static_orbs()
	await _test_thunderclap()
	await _test_spore_cloud()
	await _test_claws()
	await _test_charge()
	await _test_razor_wings()
	await _test_stone_shell()
	await _test_sun_ray()
	await _test_gold_coins()
	_test_data()
	await _test_burn_spread()
	await _test_fusion_in_run()
	await _test_stress()
	TestConfig.report("test_phase_4_weapons", _checks, _failures)
	get_tree().quit(0 if _failures.is_empty() else 1)


func _test_fireball() -> void:
	var dummies: Array[Enemy] = await _setup(&"fireball", [Vector2(250, 0), Vector2(280, 60), Vector2(-260, 0)])
	await _frames(40)
	_check(_hurt(dummies[0]) and _hurt(dummies[1]), "boule de feu : explosion en zone")
	_check(not _hurt(dummies[2]), "boule de feu : loin de l'explosion épargné")
	_check(dummies[1].statuses.has(&"burn"), "boule de feu : brûlure dans l'explosion")


func _test_ember_rain() -> void:
	var dummies: Array[Enemy] = await _setup(&"ember_rain", [Vector2(300, 0), Vector2(-300, 100), Vector2(0, -350)])
	await _frames(3)
	var weapon: StrikeWeapon = _weapon() as StrikeWeapon
	_check(weapon != null and weapon.pending_strikes() == 3, "pluie de braises : 3 météores marqués")
	_check(not _hurt(dummies[0]), "pluie de braises : pas de dégât avant l'impact")
	await _frames(50)
	_check(_hurt(dummies[0]) and _hurt(dummies[1]) and _hurt(dummies[2]), "pluie de braises : les 3 cibles touchées")


func _test_frost_aura() -> void:
	var dummies: Array[Enemy] = await _setup(&"frost_aura", [Vector2(100, 0), Vector2(320, 0)])
	await _frames(90)
	_check(_hurt(dummies[0]) and dummies[0].statuses.has(&"chill"), "aura de givre : proche touché et gelé")
	_check(not _hurt(dummies[1]), "aura de givre : loin épargné")


func _test_static_orbs() -> void:
	var dummies: Array[Enemy] = await _setup(&"static_orbs", [Vector2(110, 0), Vector2(0, -110), Vector2(350, 0)])
	await _frames(90)
	_check(_hurt(dummies[0]) and _hurt(dummies[1]), "orbes : ennemis sur l'orbite touchés")
	_check(not _hurt(dummies[2]), "orbes : hors orbite épargné")
	var weapon: OrbitWeapon = _weapon() as OrbitWeapon
	_check(weapon != null and weapon.orb_positions().size() == 2, "orbes : 2 orbes")


func _test_thunderclap() -> void:
	var dummies: Array[Enemy] = await _setup(&"thunderclap", [Vector2(400, 0)])
	await _frames(20)
	_check(not _hurt(dummies[0]), "tonnerre : frappe retardée")
	await _frames(40)
	_check(_hurt(dummies[0]), "tonnerre : impact")


func _test_spore_cloud() -> void:
	var dummies: Array[Enemy] = await _setup(&"spore_cloud", [Vector2(260, 0)])
	await _frames(40)
	_check(dummies[0].statuses.has(&"poison"), "spores : cible empoisonnée")
	var weapon: PuddleWeapon = _weapon() as PuddleWeapon
	var before: PackedVector2Array = weapon.puddle_positions()
	dummies[0].global_position += Vector2(0, 200)
	await _frames(60)
	var after: PackedVector2Array = weapon.puddle_positions()
	_check(before.size() == 1 and after.size() == 1 and after[0].y > before[0].y + 50.0, "spores : le nuage suit l'ennemi")


func _test_claws() -> void:
	var dummies: Array[Enemy] = await _setup(&"claws", [Vector2(100, 0), Vector2(-100, 0)])
	await _frames(30)
	_check(_hurt(dummies[0]), "griffes : touché devant")
	var data: WeaponData = load("res://data/weapons/claws.tres")
	_check(data.crit_chance_bonus >= 0.2, "griffes : bonus de critique")


func _test_charge() -> void:
	var dummies: Array[Enemy] = await _setup(&"charge", [Vector2(250, 0)])
	var start: Vector2 = GameState.player_position
	await _frames(20)
	_check(_hurt(dummies[0]), "charge : cible blessée")
	_check(GameState.player_position.x > start.x + 150.0, "charge : le dragon a foncé (%d px)" % roundi(GameState.player_position.x - start.x))
	await _frames(30)
	_arena.player.global_position = Vector2.ZERO
	GameState.player_position = Vector2.ZERO


func _test_razor_wings() -> void:
	var dummies: Array[Enemy] = await _setup(&"razor_wings", [Vector2(200, 0), Vector2(320, 0)])
	await _frames(40)
	_check(_hurt(dummies[0]) and _hurt(dummies[1]), "ailes : perforent")
	var projectiles: NodePool = PoolRegistry.get_pool(PoolRegistry.PROJECTILES)
	var returned: bool = false
	for i: int in 120:
		await get_tree().physics_frame
		for node: Node2D in projectiles.active:
			if node.global_position.distance_to(GameState.player_position) < 120.0:
				returned = true
	_check(returned, "ailes : reviennent vers le dragon")


func _test_stone_shell() -> void:
	var dummies: Array[Enemy] = await _setup(&"stone_shell", [Vector2(72, 0), Vector2(300, 0)])
	await _frames(60)
	_check(_hurt(dummies[0]) and not _hurt(dummies[1]), "carapace : touche au contact seulement")


func _test_sun_ray() -> void:
	var dummies: Array[Enemy] = await _setup(&"sun_ray", [Vector2(200, 0), Vector2(380, 10), Vector2(200, 200)])
	await _frames(30)
	_check(_hurt(dummies[0]) and _hurt(dummies[1]), "rayon : touche toute la ligne")
	_check(not _hurt(dummies[2]), "rayon : hors ligne épargné")


func _test_gold_coins() -> void:
	var dummies: Array[Enemy] = await _setup(&"gold_coins", [Vector2(250, 0)])
	await _frames(20)
	_check(_hurt(dummies[0]), "pièces : touché")
	var weapon: Weapon = _weapon()
	GameState.inventory.gold = 0
	var poor: float = weapon.roll_damage(GameState.stats)
	GameState.inventory.gold = 100
	var rich: float = weapon.roll_damage(GameState.stats)
	GameState.inventory.gold = 0
	_check(is_equal_approx(rich, poor * 3.0), "pièces : dégâts ×3 avec 100 or (%.1f / %.1f)" % [poor, rich])


func _test_data() -> void:
	var count: int = 0
	for res: Resource in DataLoader.load_all("res://data/weapons"):
		var weapon: WeaponData = res as WeaponData
		if weapon != null and weapon.in_shop:
			count += 1
	_check(count == 20, "20 armes en boutique (%d)" % count)
	_check((load("res://data/weapons/stalactites.tres") as WeaponData).status != null, "stalactites : gel")
	_check((load("res://data/weapons/venom_thorns.tres") as WeaponData).status != null, "épines : poison")


func _test_burn_spread() -> void:
	var dummies: Array[Enemy] = await _setup(&"fire_breath", [Vector2(120, 0), Vector2(120, 120)])
	for i: int in 3:
		GameState.inventory.add_weapon(_weapon().data)
	_check(GameState.synergies.points_of(Element.FIRE) == 4, "set feu à 4 points")
	dummies[0].hp = 6.0
	await _frames(60)
	_check(not dummies[0].is_alive() or not NodePool.is_in_use(dummies[0]), "cible brûlée morte")
	_check(dummies[1].statuses.has(&"burn"), "brûlure propagée au voisin hors du cône")


func _test_fusion_in_run() -> void:
	var dummies: Array[Enemy] = await _setup(&"fire_breath", [Vector2(200, 0)])
	var fused: Array[Resource] = []
	Events.weapon_fused.connect(func(fusion: Resource, _first: bool) -> void: fused.append(fusion))
	for i: int in 3:
		GameState.inventory.add_weapon(_weapon().data)
	for i: int in 4:
		GameState.inventory.add_weapon(load("res://data/weapons/fireball.tres") as WeaponData)
	_check(fused.size() == 1 and GameState.inventory.weapons.size() == 1, "fusion en run : Souffle infernal")
	_check(_weapon() != null and _weapon().data.id == &"inferno", "arme fusionnée équipée")
	var before: float = dummies[0].hp
	await _frames(30)
	_check(dummies[0].hp < before, "arme fusionnée : touche")
	# Cône à 360° : dessiné en cercle (un polygone fermé sur lui-même ne se triangule pas).
	var around: Array[Enemy] = await _setup(&"fusions/dragon_dance", [Vector2(120, 0), Vector2(-120, 0)])
	await _frames(90)
	_check(_hurt(around[0]) and _hurt(around[1]), "danse du dragon : frappe tout autour")


func _test_stress() -> void:
	GameState.inventory.weapons.clear()
	for id: StringName in [&"fireball", &"ember_rain", &"frost_aura", &"static_orbs", &"sun_ray", &"spore_cloud"]:
		GameState.inventory.add_weapon(load("res://data/weapons/%s.tres" % id) as WeaponData)
	Events.inventory_changed.emit()
	var mean: float = await TestConfig.measure_load(self, _arena, STRESS_ENEMIES, STRESS_FRAMES)
	print("[armes P4] stress 6 armes, %d ennemis : moy %.2f ms" % [STRESS_ENEMIES, mean])
	_check(mean <= MAX_STRESS_MEAN_MS, "CPU moyen ≤ %.0f ms (%.2f)" % [MAX_STRESS_MEAN_MS, mean])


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


func _check(condition: bool, message: String) -> void:
	_checks += 1
	if not condition:
		_failures.append(message)
