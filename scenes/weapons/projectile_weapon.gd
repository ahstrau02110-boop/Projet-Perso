class_name ProjectileWeapon
extends Weapon
## Tire vers l'ennemi le plus proche ; éventail si plusieurs projectiles
## (écart ≥ 360° : répartition circulaire régulière).


func _attack(target: Enemy, reach: float, stats: Stats) -> void:
	var pool: NodePool = PoolRegistry.get_pool(PoolRegistry.PROJECTILES)
	if pool == null:
		return
	var direction: Vector2 = (target.global_position - global_position).normalized()
	var count: int = data.get_projectile_count(level)
	var pierce: int = data.get_pierce(level)
	var power: float = status_power(stats)
	var circular: bool = data.spread_degrees >= 360.0
	for i: int in count:
		var angle: float = 0.0
		if circular:
			angle = TAU * float(i) / float(count)
		elif count > 1:
			angle = deg_to_rad(lerpf(-data.spread_degrees, data.spread_degrees, float(i) / float(count - 1)) * 0.5)
		var damage: float = roll_damage(stats)
		var projectile: Projectile = pool.acquire() as Projectile
		projectile.launch(global_position, direction.rotated(angle), data, damage, _last_crit, reach, pierce, power)
