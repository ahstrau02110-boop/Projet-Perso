class_name EnemySpawner
extends Node
## Spawner continu de la Phase 1 (remplacé par les vagues WaveData en Phase 2).
## Déplace aussi tous les ennemis actifs dans une seule boucle (moins coûteux que 300 _physics_process).

@export var enemies: Array[EnemyData] = []
## Poids de tirage, même ordre que `enemies` (1 par défaut).
@export var weights: PackedFloat32Array = []
## Ennemis/s au départ, puis + rate_growth par seconde écoulée.
@export var base_rate: float = 1.0
@export var rate_growth: float = 0.06
@export var max_alive: int = 400
@export var hp_growth_per_minute: float = 0.25
@export var min_spawn_distance: float = 650.0
@export var grid_cell_size: float = 64.0

var bounds: Rect2 = Rect2()
var spawning_enabled: bool = false

var _pool: NodePool
var _grid: SpatialGrid
var _accumulator: float = 0.0
var _frame: int = 0
var _total_weight: float = 0.0


func setup(arena_bounds: Rect2) -> void:
	bounds = arena_bounds
	_pool = PoolRegistry.get_pool(PoolRegistry.ENEMIES)
	_grid = SpatialGrid.new(bounds.grow(grid_cell_size), grid_cell_size)
	_total_weight = 0.0
	for i: int in enemies.size():
		_total_weight += _weight(i)
	spawning_enabled = true
	Events.player_died.connect(func() -> void: spawning_enabled = false)


func _physics_process(delta: float) -> void:
	if _pool == null:
		return
	if spawning_enabled and GameState.is_running:
		_accumulator += (base_rate + rate_growth * GameState.run_time) * delta
		while _accumulator >= 1.0:
			_accumulator -= 1.0
			if _pool.active.size() < max_alive:
				spawn_random()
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
	for i: int in count:
		var enemy: Enemy = _pool.active[i] as Enemy
		if (i + _frame) % 2 == 0:
			enemy.separation = _grid.compute_push(i)
		enemy.tick(delta, target, bounds)


func spawn_random() -> Enemy:
	if enemies.is_empty():
		return null
	return spawn(_pick_enemy(), _pick_position())


func spawn(data: EnemyData, spawn_position: Vector2) -> Enemy:
	var enemy: Enemy = _pool.acquire() as Enemy
	var hp_multiplier: float = 1.0 + hp_growth_per_minute * GameState.run_time / 60.0
	enemy.setup(data, hp_multiplier, spawn_position)
	if not enemy.died.is_connected(_on_enemy_died):
		enemy.died.connect(_on_enemy_died)
	return enemy


func _on_enemy_died(enemy: Enemy) -> void:
	_pool.release(enemy)


func _weight(index: int) -> float:
	return weights[index] if index < weights.size() else 1.0


func _pick_enemy() -> EnemyData:
	var roll: float = randf() * _total_weight
	for i: int in enemies.size():
		roll -= _weight(i)
		if roll <= 0.0:
			return enemies[i]
	return enemies.back()


func _pick_position() -> Vector2:
	var player: Vector2 = GameState.player_position
	var candidate: Vector2 = Vector2.ZERO
	for _attempt: int in 12:
		candidate = Vector2(randf_range(bounds.position.x, bounds.end.x), randf_range(bounds.position.y, bounds.end.y))
		if candidate.distance_squared_to(player) >= min_spawn_distance * min_spawn_distance:
			return candidate
	return candidate
