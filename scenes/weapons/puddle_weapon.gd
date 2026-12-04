class_name PuddleWeapon
extends Weapon
## Crache des flaques sur l'ennemi le plus proche (puis autour, si plusieurs).
## Les flaques sont réutilisées (pool interne) et disparaissent en fin de vague.

var _puddles: Array[Puddle] = []


func _ready() -> void:
	Events.wave_ended.connect(_on_wave_ended)


func _attack(target: Enemy, _reach: float, stats: Stats) -> void:
	var count: int = data.get_projectile_count(level)
	var radius: float = data.area_radius * sqrt(stats.get_value(Stat.RANGE))
	var power: float = status_power(stats)
	for i: int in count:
		var at: Vector2 = target.global_position
		if i > 0:
			at += Vector2.from_angle(TAU * float(i) / float(count) + randf() * 0.5) * radius * 1.6
		_acquire().start(data, at, radius, roll_damage(stats), power)


func _acquire() -> Puddle:
	for puddle: Puddle in _puddles:
		if not puddle.is_active():
			return puddle
	var created: Puddle = Puddle.new()
	add_child(created)
	_puddles.append(created)
	return created


func puddle_positions() -> PackedVector2Array:
	var result: PackedVector2Array = []
	for puddle: Puddle in _puddles:
		if puddle.is_active():
			result.append(puddle.global_position)
	return result


func active_puddles() -> int:
	var total: int = 0
	for puddle: Puddle in _puddles:
		if puddle.is_active():
			total += 1
	return total


func _on_wave_ended(_plan: WavePlan) -> void:
	for puddle: Puddle in _puddles:
		puddle.stop()
