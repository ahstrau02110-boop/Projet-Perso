class_name TestConfig
## Outils partagés des scènes de test (configs de run, mannequins, mesure de charge, rapport).


## Une vague très longue, sans boss : les tests placent eux-mêmes les ennemis.
static func long_wave() -> RunConfig:
	var spearman: WaveSpawnEntry = WaveSpawnEntry.new()
	spearman.enemy = load("res://data/enemies/soldier_spearman.tres")
	var wave: WaveData = WaveData.new()
	wave.duration = 900.0
	wave.spawns = [spearman]
	var config: RunConfig = RunConfig.new()
	config.waves = [wave]
	return config


## Ennemi immobile, inoffensif et quasi immortel.
static func dummy() -> EnemyData:
	var data: EnemyData = EnemyData.new()
	data.id = &"dummy"
	data.max_hp = 1.0e6
	data.speed = 0.0
	data.contact_damage = 0.0
	return data


## Maintient `enemies` ennemis pendant `frames` frames ; retourne le temps moyen par frame (ms).
static func measure_load(host: Node, arena: Arena, enemies: int, frames: int) -> float:
	var pool: NodePool = PoolRegistry.get_pool(PoolRegistry.ENEMIES)
	var samples: PackedFloat32Array = []
	var last: int = Time.get_ticks_usec()
	for frame: int in frames + 60:
		while pool.active.size() < enemies:
			arena.spawner.spawn_random()
		await host.get_tree().physics_frame
		var now: int = Time.get_ticks_usec()
		if frame >= 60:
			samples.append((now - last) / 1000.0)
		last = now
	var total: float = 0.0
	for value: float in samples:
		total += value
	return total / samples.size()


static func report(test_name: String, checks: int, failures: PackedStringArray) -> void:
	if failures.is_empty():
		print("[%s] %d vérifications OK" % [test_name, checks])
	else:
		for failure: String in failures:
			print("ÉCHEC : " + failure)
		print("[%s] %d échec(s)" % [test_name, failures.size()])
