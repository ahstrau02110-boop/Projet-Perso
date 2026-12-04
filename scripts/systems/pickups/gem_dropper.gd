class_name GemDropper
extends Node
## Fait tomber une gemme à la mort d'un ennemi. Au-delà de `max_gems`, l'XP est ajoutée
## à une gemme existante pour borner le nombre d'objets. En fin de vague, les gemmes restantes sont ramassées.

@export var max_gems: int = 250


func _ready() -> void:
	Events.enemy_died.connect(_on_enemy_died)
	Events.wave_ended.connect(_on_wave_ended)
	Events.elite_killed.connect(_on_elite_killed)


func _on_wave_ended(_plan: WavePlan) -> void:
	var pool: NodePool = PoolRegistry.get_pool(PoolRegistry.GEMS)
	if pool == null:
		return
	var total: float = 0.0
	for node: Node2D in pool.active:
		total += (node as Gem).value
	pool.release_all()
	if total > 0.0:
		Events.xp_collected.emit(total)


## Une élite lâche deux gemmes de plus.
func _on_elite_killed(data: EnemyData, death_position: Vector2) -> void:
	for i: int in 2:
		_on_enemy_died(data, death_position + Vector2.from_angle(randf() * TAU) * 24.0)


func _on_enemy_died(data: EnemyData, death_position: Vector2) -> void:
	if data.xp_value <= 0.0:
		return
	var pool: NodePool = PoolRegistry.get_pool(PoolRegistry.GEMS)
	if pool == null:
		return
	if pool.active.size() >= max_gems:
		var existing: Gem = pool.active[randi() % pool.active.size()] as Gem
		existing.add_value(data.xp_value)
		return
	var gem: Gem = pool.acquire() as Gem
	gem.setup(data.xp_value, death_position)
