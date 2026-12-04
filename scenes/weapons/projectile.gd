class_name Projectile
extends Area2D
## Projectile poolé : ligne droite, perforation, recul, statut de l'arme.
## Variantes : explosion au premier impact, boomerang (aller puis retour vers le dragon).

var _velocity: Vector2 = Vector2.ZERO
var _damage: float = 0.0
var _pierce: int = 0
var _life: float = 0.0
var _knockback: float = 0.0
var _weapon: WeaponData
var _status_power: float = 0.0
var _active: bool = false
var _returning: bool = false
var _half_life: float = 0.0
var _circle: CircleShape2D = CircleShape2D.new()

@onready var _collision: CollisionShape2D = $CollisionShape2D
@onready var _body: PlaceholderShape = $Body
@onready var _sprite: Sprite2D = $Sprite2D


func _ready() -> void:
	_collision.shape = _circle
	area_entered.connect(_on_area_entered)


func launch(origin: Vector2, direction: Vector2, weapon: WeaponData, damage: float, is_crit: bool, reach: float, pierce: int, status_power: float = 0.0) -> void:
	_weapon = weapon
	_status_power = status_power
	global_position = origin
	rotation = direction.angle()
	_velocity = direction * weapon.projectile_speed
	_damage = damage
	_pierce = pierce
	_knockback = weapon.knockback
	_life = reach / maxf(1.0, weapon.projectile_speed)
	_returning = false
	if weapon.boomerang:
		_half_life = _life
		_life *= 3.0
	_active = true
	var visual_scale: float = 1.35 if is_crit else 1.0
	_circle.radius = weapon.projectile_radius * visual_scale
	if weapon.projectile_texture != null:
		_sprite.texture = weapon.projectile_texture
		_sprite.scale = Vector2.ONE * visual_scale
		_sprite.visible = true
		_body.visible = false
	else:
		_sprite.visible = false
		_body.visible = true
		_body.radius = weapon.projectile_radius * visual_scale
		_body.color = weapon.color.lightened(0.3) if is_crit else weapon.color


func _physics_process(delta: float) -> void:
	if not _active:
		return
	if _weapon.boomerang:
		_steer_boomerang(delta)
	global_position += _velocity * delta
	rotation += 14.0 * delta if _weapon.boomerang else 0.0
	_life -= delta
	if _life <= 0.0:
		_end_of_flight()


func _steer_boomerang(delta: float) -> void:
	_half_life -= delta
	if _half_life > 0.0:
		return
	var to_player: Vector2 = GameState.player_position - global_position
	if to_player.length_squared() < 900.0 and _returning:
		_finish()
		return
	_returning = true
	_velocity = to_player.normalized() * _weapon.projectile_speed * 1.15


func _on_area_entered(area: Area2D) -> void:
	if not _active:
		return
	var enemy: Enemy = area as Enemy
	if enemy == null or not enemy.is_targetable():
		return
	if _weapon.explosion_radius > 0.0:
		_explode()
		_finish()
		return
	Weapon.strike(enemy, _damage, _velocity.normalized() * _knockback, _weapon, _status_power)
	if _pierce <= 0:
		_finish()
	else:
		_pierce -= 1


func _end_of_flight() -> void:
	if _weapon.explosion_radius > 0.0:
		_explode()
	_finish()


func _explode() -> void:
	var center: Vector2 = global_position
	var radius: float = _weapon.explosion_radius
	var enemies: Array[Node2D] = Weapon.active_enemies()
	for i: int in range(enemies.size() - 1, -1, -1):
		if i >= enemies.size():
			continue
		var enemy: Enemy = enemies[i] as Enemy
		if not enemy.is_targetable():
			continue
		var offset: Vector2 = enemy.global_position - center
		var reach: float = radius + enemy.radius
		if offset.length_squared() <= reach * reach:
			Weapon.strike(enemy, _damage, offset.normalized() * _knockback, _weapon, _status_power)
	FxLayer.burst(center, radius, _weapon.color, 0.3)


func _finish() -> void:
	_active = false
	NodePool.release_node(self)
