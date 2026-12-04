class_name EnemySpawner
extends Node
## Fait apparaître les ennemis de la vague en cours (WavePlan) par groupes, et le boss éventuel.
## Déplace aussi tous les ennemis actifs dans une seule boucle (moins coûteux que 300 _physics_process).

@export var min_spawn_distance: float = 650.0
@export var group_radius: float = 90.0
@export var grid_cell_size: float = 64.0

## Plafond absolu (invocations comprises).
const MAX_ENEMIES: int = 450

var bounds: Rect2 = Rect2()
var spawning_enabled: bool = false

var _pool: NodePool
var _grid: SpatialGrid
var _plan: WavePlan
var _elapsed: float = 0.0
var _accumulator: float = 0.0
var _boss_spawned: bool = true
var _frame: int = 0
var _total_weight: float = 0.0


func setup(arena_bounds: Rect2) -> void:
	bounds = arena_bounds
	_pool = PoolRegistry.get_pool(PoolRegistry.ENEMIES)
	_grid = SpatialGrid.new(bounds.grow(grid_cell_size), grid_cell_size)
	Events.wave_started.connect(_on_wave_started)
	Events.wave_ended.connect(_on_wave_ended)
	Events.player_died.connect(func() -> void: spawning_enabled = false)
	Events.minions_summoned.connect(_on_minions_summoned)


func _physics_process(delta: float) -> void:
	if _pool == null:
		return
	if spawning_enabled and _plan != null:
		_spawn_step(delta)
	var count: int = _pool.active.size()
	_grid.positions.resize(count)
	_grid.radii.resize(count)
	for i: int in count:
		var enemy: Enemy = _pool.active[i] as Enemy
		_grid.positions[i] = enemy.position
		_grid.radii[i] = enemy.radius
	_grid.rebuild()
	# La séparation est recalculée une frame sur deux par ennemi (alternance pair/impair).
	_frame += 1
	var target: Vector2 = GameState.player_position
	# Parcours à rebours : un ennemi tué par un statut pendant son tick est retiré du pool
	# par échange avec le dernier, déjà traité. La mort d'un boss peut vider tout le pool.
	for i: int in range(count - 1, -1, -1):
		if i >= _pool.active.size():
			continue
		var enemy: Enemy = _pool.active[i] as Enemy
		if (i + _frame) % 2 == 0:
			enemy.separation = _grid.compute_push(i)
		enemy.tick(delta, target, bounds)


func _spawn_step(delta: float) -> void:
	_elapsed += delta
	if not _boss_spawned and _elapsed >= _plan.data.boss_delay:
		_boss_spawned = true
		spawn(_plan.boss, _pick_position())
	_accumulator += _plan.spawn_rate(_elapsed) * delta
	while _accumulator >= 1.0:
		_accumulator -= 1.0
		spawn_group()


func spawn_group() -> void:
	var entry: WaveSpawnEntry = _pick_entry()
	if entry == null:
		return
	var center: Vector2 = _pick_position()
	var count: int = randi_range(entry.group_min, maxi(entry.group_min, entry.group_max))
	for i: int in count:
		if _pool.active.size() >= _plan.data.max_alive:
			return
		var offset: Vector2 = Vector2.ZERO if i == 0 else Vector2.from_angle(randf() * TAU) * randf_range(20.0, group_radius)
		spawn(entry.enemy, (center + offset).clamp(bounds.position, bounds.end), true)


## Un ennemi de la vague en cours, sans limite de nombre (utilisé par les tests de charge).
func spawn_random() -> Enemy:
	var entry: WaveSpawnEntry = _pick_entry()
	if entry == null:
		return null
	return spawn(entry.enemy, _pick_position())


func spawn(data: EnemyData, spawn_position: Vector2, can_be_elite: bool = false) -> Enemy:
	var hp_multiplier: float = 1.0
	var damage_multiplier: float = 1.0
	var elite: bool = false
	if _plan != null:
		hp_multiplier = _plan.boss_hp_multiplier if data.is_boss else _plan.hp_multiplier
		damage_multiplier = _plan.damage_multiplier
		elite = can_be_elite and randf() < _plan.data.elite_chance
	var enemy: Enemy = _pool.acquire() as Enemy
	enemy.setup(data, hp_multiplier, damage_multiplier, spawn_position, elite)
	if not enemy.died.is_connected(_on_enemy_died):
		enemy.died.connect(_on_enemy_died)
	return enemy


func _on_minions_summoned(data: EnemyData, at: Vector2, count: int) -> void:
	if not spawning_enabled:
		return
	for i: int in count:
		if _pool.active.size() >= MAX_ENEMIES:
			return
		var offset: Vector2 = Vector2.from_angle(TAU * i / maxf(1.0, count)) * group_radius
		spawn(data, (at + offset).clamp(bounds.position, bounds.end))


func _on_wave_started(plan: WavePlan) -> void:
	_plan = plan
	_elapsed = 0.0
	_accumulator = 0.0
	_boss_spawned = not plan.has_boss()
	_total_weight = 0.0
	for entry: WaveSpawnEntry in plan.data.spawns:
		_total_weight += entry.weight
	spawning_enabled = true


func _on_wave_ended(_plan_ended: WavePlan) -> void:
	spawning_enabled = false


func _on_enemy_died(enemy: Enemy) -> void:
	_pool.release(enemy)


func _pick_entry() -> WaveSpawnEntry:
	if _plan == null or _plan.data.spawns.is_empty():
		return null
	var roll: float = randf() * _total_weight
	for entry: WaveSpawnEntry in _plan.data.spawns:
		roll -= entry.weight
		if roll <= 0.0:
			return entry
	return _plan.data.spawns.back()


func _pick_position() -> Vector2:
	var player: Vector2 = GameState.player_position
	var candidate: Vector2 = Vector2.ZERO
	for _attempt: int in 12:
		candidate = Vector2(randf_range(bounds.position.x, bounds.end.x), randf_range(bounds.position.y, bounds.end.y))
		if candidate.distance_squared_to(player) >= min_spawn_distance * min_spawn_distance:
			return candidate
	return candidate
