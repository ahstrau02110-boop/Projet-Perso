class_name Weapon
extends Node2D
## Base des armes : données + niveau. Le comportement est dans les sous-classes.
## Sans icône, un petit marqueur coloré (taille selon le niveau) montre l'arme autour du dragon.

var data: WeaponData
var level: int = 1


func setup(weapon_data: WeaponData, weapon_level: int = 1) -> void:
	data = weapon_data
	level = weapon_level
	var marker: PlaceholderShape = PlaceholderShape.new()
	marker.kind = PlaceholderShape.Kind.DIAMOND
	marker.radius = 7.0 + 2.0 * level
	marker.color = data.color
	marker.outline = 2.0
	add_child(marker)


## Ennemi ciblable le plus proche dans `reach`, ou null.
func find_nearest_enemy(reach: float) -> Enemy:
	var pool: NodePool = PoolRegistry.get_pool(PoolRegistry.ENEMIES)
	if pool == null:
		return null
	var origin: Vector2 = global_position
	var best: Enemy = null
	var best_dist: float = reach * reach
	for node: Node2D in pool.active:
		var enemy: Enemy = node as Enemy
		if not enemy.is_targetable():
			continue
		var dist: float = origin.distance_squared_to(enemy.global_position)
		if dist < best_dist:
			best_dist = dist
			best = enemy
	return best
