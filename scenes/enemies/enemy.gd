class_name Enemy
extends Area2D
## Ennemi poolé. Déplacé par EnemySpawner (boucle centrale), pas de _physics_process propre.

signal died(enemy: Enemy)

## Apparition : semi-transparent, inoffensif et intouchable (lisibilité).
const SPAWN_DURATION: float = 0.6
const FLASH_DURATION: float = 0.08
const KNOCKBACK_DAMPING: float = 10.0
const SEPARATION_STRENGTH: float = 0.7

var data: EnemyData
## Poussée de séparation calculée par EnemySpawner (positions relatives au pool, à l'origine).
var separation: Vector2 = Vector2.ZERO
var hp: float = 0.0
var max_hp: float = 0.0
var contact_damage: float = 0.0
var radius: float = 16.0
var statuses: StatusSet = StatusSet.new()
## Délai avant qu'une nouvelle réaction puisse se déclencher sur cet ennemi.
var reaction_cooldown: float = 0.0

var _knockback: Vector2 = Vector2.ZERO
var _spawn_timer: float = 0.0
var _flash_timer: float = 0.0
var _alive: bool = false
## Direction d'errance pendant l'aveuglement.
var _wander: Vector2 = Vector2.ZERO
var _circle: CircleShape2D = CircleShape2D.new()

@onready var _collision: CollisionShape2D = $CollisionShape2D
@onready var _visual: Node2D = $Visual
@onready var _body: PlaceholderShape = $Visual/Body
@onready var _sprite: Sprite2D = $Visual/Sprite2D


func _ready() -> void:
	_collision.shape = _circle


func setup(enemy_data: EnemyData, hp_multiplier: float, damage_multiplier: float, spawn_position: Vector2) -> void:
	data = enemy_data
	max_hp = data.max_hp * hp_multiplier
	hp = max_hp
	contact_damage = data.contact_damage * damage_multiplier
	radius = data.radius
	_circle.radius = radius
	global_position = spawn_position
	_knockback = Vector2.ZERO
	separation = Vector2.ZERO
	_flash_timer = 0.0
	_spawn_timer = SPAWN_DURATION
	statuses.clear()
	reaction_cooldown = 0.0
	_wander = Vector2.ZERO
	_alive = true
	modulate = Color(1, 1, 1, 0.35)
	_visual.scale = Vector2.ONE * 0.5
	if data.texture != null:
		_sprite.texture = data.texture
		_sprite.visible = true
		_body.visible = false
	else:
		_sprite.visible = false
		_body.visible = true
		_body.kind = data.placeholder_kind
		_body.color = data.color
		_body.radius = radius
	if data.is_boss:
		Events.boss_spawned.emit(data)
		Events.boss_hp_changed.emit(hp, max_hp)


func is_alive() -> bool:
	return _alive


func is_spawning() -> bool:
	return _spawn_timer > 0.0


func is_targetable() -> bool:
	return _alive and _spawn_timer <= 0.0


func get_contact_damage() -> float:
	return contact_damage if is_targetable() and _wander == Vector2.ZERO else 0.0


func tick(delta: float, target: Vector2, bounds: Rect2) -> void:
	if _spawn_timer > 0.0:
		_spawn_timer -= delta
		var t: float = clampf(1.0 - _spawn_timer / SPAWN_DURATION, 0.0, 1.0)
		_visual.scale = Vector2.ONE * lerpf(0.5, 1.0, t)
		if _spawn_timer <= 0.0:
			modulate = Color.WHITE
		return
	var speed_factor: float = 1.0
	var direction: Vector2 = (target - position).normalized()
	reaction_cooldown -= delta
	if not statuses.is_empty():
		var dot: float = statuses.tick(delta)
		if dot > 0.0:
			_lose_hp(dot)
			if not _alive:
				return
		speed_factor = statuses.speed_factor()
		if statuses.is_blind():
			if _wander == Vector2.ZERO:
				_wander = Vector2.from_angle(randf() * TAU)
			direction = _wander
		else:
			_wander = Vector2.ZERO
		if _flash_timer <= 0.0:
			modulate = statuses.tint()
	if _flash_timer > 0.0:
		_flash_timer -= delta
		if _flash_timer <= 0.0:
			modulate = statuses.tint()
	var speed: float = data.speed * speed_factor
	var velocity: Vector2 = direction * speed + separation * speed * SEPARATION_STRENGTH + _knockback
	_knockback = _knockback.lerp(Vector2.ZERO, minf(1.0, KNOCKBACK_DAMPING * delta))
	position = (position + velocity * delta).clamp(bounds.position, bounds.end)
	if speed_factor > 0.0 and absf(direction.x) > 0.1:
		_visual.scale.x = signf(direction.x)


func take_damage(amount: float, knockback: Vector2) -> void:
	if not is_targetable():
		return
	_knockback += knockback * (1.0 - data.knockback_resistance)
	_flash_timer = FLASH_DURATION
	modulate = Color(2.5, 2.5, 2.5)
	_lose_hp(amount)


## Applique un statut ; `power` = dégâts par tick (statuts de dégâts sur la durée).
func apply_status(status: StatusData, power: float) -> bool:
	if not is_targetable():
		return false
	return statuses.apply(status, power, data.is_boss)


func _lose_hp(amount: float) -> void:
	hp -= amount
	if data.is_boss:
		Events.boss_hp_changed.emit(maxf(hp, 0.0), max_hp)
	if hp <= 0.0:
		_alive = false
		_spread_statuses()
		Events.enemy_died.emit(data, global_position)
		if data.is_boss:
			Events.boss_died.emit(data)
		died.emit(self)


## Statuts contagieux (ex. brûlure propagée) : transmis aux ennemis proches à la mort.
func _spread_statuses() -> void:
	for index: int in statuses.size():
		var status: StatusData = statuses.status_at(index)
		if status.spread_radius <= 0.0:
			continue
		var power: float = statuses.power_at(index)
		for node: Node2D in Weapon.active_enemies():
			var other: Enemy = node as Enemy
			if other != self and other.is_targetable() and other.global_position.distance_squared_to(global_position) <= status.spread_radius * status.spread_radius:
				other.apply_status(status, power)
		FxLayer.burst(global_position, status.spread_radius, status.tint, 0.3)
