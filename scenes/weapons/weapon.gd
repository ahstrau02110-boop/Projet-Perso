class_name Weapon
extends Node2D
## Base des armes : données, niveau, recharge et ciblage. Les sous-classes implémentent `_attack`.
## Sans icône, un petit marqueur coloré (taille selon le niveau) montre l'arme autour du dragon.

var data: WeaponData
var level: int = 1

var _cooldown: float = 0.0
var _last_crit: bool = false


func setup(weapon_data: WeaponData, weapon_level: int = 1) -> void:
	data = weapon_data
	level = weapon_level
	var marker: PlaceholderShape = PlaceholderShape.new()
	marker.kind = PlaceholderShape.Kind.DIAMOND
	marker.radius = 7.0 + 2.0 * level
	marker.color = data.color
	marker.outline = 2.0
	add_child(marker)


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
	_attack(target, reach, stats)
	_cooldown = data.get_cooldown(level) / maxf(0.1, stats.get_value(Stat.ATTACK_SPEED))


## Attaque `target` (ennemi ciblable le plus proche, à portée `reach`).
func _attack(_target: Enemy, _reach: float, _stats: Stats) -> void:
	pass


## Dégâts d'un coup (stat Dégâts, dégâts d'élément, or, critique).
## `_last_crit` indique si c'était un critique.
func roll_damage(stats: Stats) -> float:
	var damage: float = data.get_damage(level) * damage_multiplier(data, stats)
	if data.gold_damage_ratio > 0.0:
		damage *= 1.0 + GameState.inventory.gold * data.gold_damage_ratio
	_last_crit = randf() < stats.get_value(Stat.CRIT_CHANCE) + data.crit_chance_bonus
	if _last_crit:
		damage *= stats.get_value(Stat.CRIT_DAMAGE)
	return damage


func status_power(stats: Stats) -> float:
	return data.get_status_power(level) * damage_multiplier(data, stats)


## Stat Dégâts × dégâts de chaque élément de l'arme.
static func damage_multiplier(weapon_data: WeaponData, stats: Stats) -> float:
	var mult: float = stats.get_value(Stat.DAMAGE)
	for element: StringName in weapon_data.elements():
		mult *= stats.get_value(Element.damage_stat(element))
	return mult


## Inflige un coup : réactions éventuelles, dégâts, recul, puis statut de l'arme.
static func strike(enemy: Enemy, damage: float, knockback: Vector2, weapon_data: WeaponData, power: float) -> void:
	var final_damage: float = GameState.synergies.react(enemy, damage, weapon_data)
	if not enemy.is_targetable():
		return
	enemy.take_damage(final_damage, knockback)
	if weapon_data.status != null and enemy.is_alive() and randf() < weapon_data.status_chance:
		enemy.apply_status(GameState.synergies.upgrade(weapon_data.status), power)


## Ennemis actifs (à parcourir à rebours si on peut en tuer pendant le parcours).
static func active_enemies() -> Array[Node2D]:
	var pool: NodePool = PoolRegistry.get_pool(PoolRegistry.ENEMIES)
	if pool == null:
		return []
	return pool.active


## Ennemi ciblable le plus proche dans `reach`, ou null.
func find_nearest_enemy(reach: float, from: Vector2 = global_position, exclude: Array[Enemy] = []) -> Enemy:
	var best: Enemy = null
	var best_dist: float = reach * reach
	for node: Node2D in active_enemies():
		var enemy: Enemy = node as Enemy
		if not enemy.is_targetable() or (not exclude.is_empty() and exclude.has(enemy)):
			continue
		var dist: float = from.distance_squared_to(enemy.global_position)
		if dist < best_dist:
			best_dist = dist
			best = enemy
	return best
