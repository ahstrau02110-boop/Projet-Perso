class_name Projectile
extends Area2D
## Projectile poolé : ligne droite, perforation, recul, statut de l'arme.

var _velocity: Vector2 = Vector2.ZERO
var _damage: float = 0.0
var _pierce: int = 0
var _life: float = 0.0
var _knockback: float = 0.0
var _weapon: WeaponData
var _status_power: float = 0.0
var _active: bool = false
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
	global_position += _velocity * delta
	_life -= delta
	if _life <= 0.0:
		_finish()


func _on_area_entered(area: Area2D) -> void:
	if not _active:
		return
	var enemy: Enemy = area as Enemy
	if enemy == null or not enemy.is_targetable():
		return
	Weapon.strike(enemy, _damage, _velocity.normalized() * _knockback, _weapon, _status_power)
	if _pierce <= 0:
		_finish()
	else:
		_pierce -= 1


func _finish() -> void:
	_active = false
	NodePool.release_node(self)
