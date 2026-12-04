extends Node
## Simulation Phase 1 : un bot joue 2 min (invulnérable) sur une vague unique de 130 s à débit croissant,
## puis stress à 400 ennemis et vérification de la mort. Mesure le temps CPU par frame (hors rendu).

const ARENA_SCENE: PackedScene = preload("res://scenes/arena/arena.tscn")
const RUN_DURATION: float = 120.0
const WARMUP: float = 10.0
const STRESS_ENEMIES: int = 400
const STRESS_FRAMES: int = 300
## Seuils CPU (ms/frame, sans rendu) : budget 16,6 ms à 60 fps, rendu compris.
const MAX_MEAN_MS: float = 6.0
const MAX_STRESS_MEAN_MS: float = 8.0

var _arena: Arena
var _enemy_pool: NodePool
var _run_samples: PackedFloat32Array = []
var _stress_samples: PackedFloat32Array = []
var _max_alive: int = 0
var _seconds_over_100: float = 0.0
var _stress_frame: int = -1
var _level_ups_chosen: int = 0
var _failures: PackedStringArray = []
var _last_tick: int = 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_arena = ARENA_SCENE.instantiate()
	_arena.run_config = _make_config()
	add_child(_arena)
	_enemy_pool = PoolRegistry.get_pool(PoolRegistry.ENEMIES)
	var god: Array[StatModifier] = [StatModifier.create(Stat.ARMOR, 1.0e7)]
	GameState.stats.add_modifiers(&"test_god", god)


func _physics_process(delta: float) -> void:
	if _arena.level_up_panel.is_open():
		_arena.level_up_panel.choose(randi() % 3)
		_level_ups_chosen += 1
		_last_tick = Time.get_ticks_usec()
		return
	if _stress_frame >= 0:
		_stress_step()
		return
	_drive_bot()
	var alive: int = _enemy_pool.active.size()
	_max_alive = maxi(_max_alive, alive)
	if alive >= 100:
		_seconds_over_100 += delta
	var frame_ms: float = _frame_ms()
	if GameState.run_time > WARMUP:
		_run_samples.append(frame_ms)
	if GameState.run_time >= RUN_DURATION:
		_start_stress()


## Une vague de 130 s qui reproduit le spawner continu de la Phase 1.
func _make_config() -> RunConfig:
	var spearman: WaveSpawnEntry = WaveSpawnEntry.new()
	spearman.enemy = load("res://data/enemies/soldier_spearman.tres")
	spearman.weight = 4.0
	var shield: WaveSpawnEntry = WaveSpawnEntry.new()
	shield.enemy = load("res://data/enemies/soldier_shield.tres")
	var wave: WaveData = WaveData.new()
	wave.duration = 130.0
	wave.spawns = [spearman, shield]
	wave.rate_start = 1.0
	wave.rate_end = 8.8
	wave.hp_multiplier = 1.25
	var config: RunConfig = RunConfig.new()
	config.waves = [wave]
	return config


## Le bot tourne en rond autour du centre pour kiter les ennemis.
func _drive_bot() -> void:
	var direction: Vector2 = Vector2.from_angle(GameState.run_time * 0.8)
	_set_axis(&"move_left", &"move_right", direction.x)
	_set_axis(&"move_up", &"move_down", direction.y)


func _set_axis(negative: StringName, positive: StringName, value: float) -> void:
	if value < 0.0:
		Input.action_press(negative, -value)
		Input.action_release(positive)
	else:
		Input.action_press(positive, value)
		Input.action_release(negative)


func _start_stress() -> void:
	_stress_frame = 0
	_arena.spawner.spawning_enabled = false
	while _enemy_pool.active.size() < STRESS_ENEMIES:
		_arena.spawner.spawn_random()


func _stress_step() -> void:
	_stress_frame += 1
	var frame_ms: float = _frame_ms()
	# Les 60 premières frames couvrent l'apparition (ennemis immobiles) : on mesure après.
	if _stress_frame > 60:
		_stress_samples.append(frame_ms)
	# Les armes de zone tuent vite : on maintient la population pour mesurer à charge constante.
	while _enemy_pool.active.size() < STRESS_ENEMIES:
		_arena.spawner.spawn_random()
	if _stress_frame >= STRESS_FRAMES + 60:
		_stress_frame = -2
		_finish()


func _finish() -> void:
	var run_stats: Vector3 = _summary(_run_samples)
	var stress_stats: Vector3 = _summary(_stress_samples)
	print("[sim] durée %.0f s | max ennemis %d | %.0f s à 100+ | niveau %d (%d choix) | %d vaincus" % [
		GameState.run_time, _max_alive, _seconds_over_100, GameState.level, _level_ups_chosen, GameState.kills])
	print("[sim] run    : moy %.2f ms | p95 %.2f ms | max %.2f ms" % [run_stats.x, run_stats.y, run_stats.z])
	print("[sim] stress : %d ennemis | moy %.2f ms | p95 %.2f ms | max %.2f ms" % [
		_enemy_pool.active.size(), stress_stats.x, stress_stats.y, stress_stats.z])
	_check(_max_alive >= 100, "au moins 100 ennemis simultanés (%d)" % _max_alive)
	_check(_seconds_over_100 >= 20.0, "au moins 20 s à 100+ ennemis (%.0f)" % _seconds_over_100)
	# Depuis la Phase 2, les améliorations de niveau ne s'appliquent qu'en fin de vague.
	_check(GameState.level >= 4, "niveau ≥ 4 (%d)" % GameState.level)
	_check(GameState.kills >= 100, "≥ 100 ennemis vaincus (%d)" % GameState.kills)
	_check(_enemy_pool.active.size() >= 300, "stress ≥ 300 ennemis (%d)" % _enemy_pool.active.size())
	_check(run_stats.x <= MAX_MEAN_MS, "CPU moyen run ≤ %.0f ms" % MAX_MEAN_MS)
	_check(stress_stats.x <= MAX_STRESS_MEAN_MS, "CPU moyen stress ≤ %.0f ms" % MAX_STRESS_MEAN_MS)
	_test_death()
	if _failures.is_empty():
		print("[test_phase_1_simulation] simulation 2 min + stress OK")
	else:
		for failure: String in _failures:
			printerr("ÉCHEC : ", failure)
		print("[test_phase_1_simulation] %d échec(s)" % _failures.size())
	get_tree().quit()


func _test_death() -> void:
	GameState.stats.remove_source(&"test_god")
	_arena.player._invulnerability = 0.0
	_arena.player.take_damage(1.0e6)
	_check(_arena.player.is_dead(), "le joueur meurt")
	_check(not GameState.is_running, "la run s'arrête")
	_check(_arena.run_end_panel.visible and get_tree().paused, "écran de fin + pause")


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


## Temps réel écoulé depuis la frame précédente (--fixed-fps : la boucle tourne aussi vite que possible).
func _frame_ms() -> float:
	var now: int = Time.get_ticks_usec()
	var elapsed: float = (now - _last_tick) / 1000.0
	_last_tick = now
	return elapsed


## x = moyenne, y = p95, z = max.
func _summary(samples: PackedFloat32Array) -> Vector3:
	if samples.is_empty():
		return Vector3.ZERO
	var sorted: PackedFloat32Array = samples.duplicate()
	sorted.sort()
	var total: float = 0.0
	for value: float in sorted:
		total += value
	return Vector3(total / sorted.size(), sorted[int(sorted.size() * 0.95)], sorted[sorted.size() - 1])
