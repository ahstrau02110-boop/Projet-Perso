class_name ProjectileWeapon
extends Weapon
## Tire automatiquement vers l'ennemi le plus proche, avec éventail si plusieurs projectiles.

var _cooldown: float = 0.0


func _physics_process(delta: float) -> void:
	if data == null or not GameState.is_running:
		return
	_cooldown -= delta
	if _cooldown > 0.0:
		return
	var stats: Stats = GameState.stats
	var reach: float = data.attack_range * stats.get_value(Stat.RANGE)
	var target: Enemy = find_nearest_enemy(reach)
	if target == null:
		return
	_fire((target.global_position - global_position).normalized(), reach, stats)
	_cooldown = data.cooldown / maxf(0.1, stats.get_value(Stat.ATTACK_SPEED))


func _fire(direction: Vector2, reach: float, stats: Stats) -> void:
	var pool: NodePool = PoolRegistry.get_pool(PoolRegistry.PROJECTILES)
	if pool == null:
		return
	var count: int = maxi(1, data.projectile_count)
	for i: int in count:
		var angle: float = 0.0
		if count > 1:
			angle = deg_to_rad(lerpf(-data.spread_degrees, data.spread_degrees, float(i) / float(count - 1)) * 0.5)
		var is_crit: bool = randf() < stats.get_value(Stat.CRIT_CHANCE)
		var damage: float = data.damage * stats.get_value(Stat.DAMAGE)
		if is_crit:
			damage *= stats.get_value(Stat.CRIT_DAMAGE)
		var projectile: Projectile = pool.acquire() as Projectile
		projectile.launch(global_position, direction.rotated(angle), data, damage, is_crit, reach)
