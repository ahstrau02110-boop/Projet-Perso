class_name Player
extends Node2D
## Dragon contrôlé par le joueur. Déplacement libre, armes automatiques, dégâts au contact.

const INVULNERABILITY_DURATION: float = 0.5
## Réduction d'armure : dégâts × K / (K + armure).
const ARMOR_SCALE: float = 10.0

var bounds: Rect2 = Rect2(-1000, -1000, 2000, 2000)
var hp: float = 0.0
var max_hp: float = 0.0

var _invulnerability: float = 0.0
var _dead: bool = false
var _stats: Stats

@onready var _visual: Node2D = $Visual
@onready var _placeholder: Node2D = $Visual/Placeholder
@onready var _body: PlaceholderShape = $Visual/Placeholder/Body
@onready var _snout: PlaceholderShape = $Visual/Placeholder/Snout
@onready var _wing: PlaceholderShape = $Visual/Placeholder/WingBack
@onready var _sprite: Sprite2D = $Visual/Sprite2D
@onready var _hurtbox: Area2D = $Hurtbox
@onready var _weapons: Node2D = $Weapons
@onready var _camera: Camera2D = $Camera2D


func setup(species: SpeciesData, arena_bounds: Rect2) -> void:
	bounds = arena_bounds
	_stats = GameState.stats
	_stats.changed.connect(_on_stat_changed)
	max_hp = _stats.get_value(Stat.MAX_HP)
	hp = max_hp
	_dead = false
	GameState.player_position = global_position
	_camera.limit_left = floori(bounds.position.x) - 200
	_camera.limit_top = floori(bounds.position.y) - 200
	_camera.limit_right = ceili(bounds.end.x) + 200
	_camera.limit_bottom = ceili(bounds.end.y) + 200
	_camera.reset_smoothing()
	if species != null:
		if species.texture != null:
			_sprite.texture = species.texture
			_sprite.visible = true
			_placeholder.visible = false
		else:
			_body.color = species.color
			_snout.color = species.color.darkened(0.15)
			_wing.color = species.color.lightened(0.35)
		if species.starting_weapon != null:
			add_weapon(species.starting_weapon)
	_emit_hp()


func add_weapon(weapon_data: WeaponData) -> Weapon:
	var weapon: Weapon = weapon_data.weapon_scene.instantiate() as Weapon
	_weapons.add_child(weapon)
	weapon.setup(weapon_data)
	return weapon


func is_dead() -> bool:
	return _dead


func _physics_process(delta: float) -> void:
	if _dead or _stats == null:
		return
	var input: Vector2 = Input.get_vector(&"move_left", &"move_right", &"move_up", &"move_down")
	var speed: float = _stats.get_value(Stat.MOVE_SPEED)
	global_position = (global_position + input * speed * delta).clamp(bounds.position, bounds.end)
	if absf(input.x) > 0.1:
		_visual.scale.x = signf(input.x)
	GameState.player_position = global_position
	_regenerate(delta)
	if _invulnerability > 0.0:
		_invulnerability -= delta
		_visual.modulate.a = 0.45 if int(_invulnerability * 20.0) % 2 == 0 else 1.0
	else:
		_visual.modulate.a = 1.0
		_check_contacts()


func take_damage(raw_damage: float) -> void:
	if _dead or _invulnerability > 0.0 or raw_damage <= 0.0:
		return
	var armor: float = maxf(0.0, _stats.get_value(Stat.ARMOR))
	hp -= raw_damage * ARMOR_SCALE / (ARMOR_SCALE + armor)
	_invulnerability = INVULNERABILITY_DURATION
	if hp <= 0.0:
		hp = 0.0
		_die()
	_emit_hp()


func _check_contacts() -> void:
	var worst: float = 0.0
	for area: Area2D in _hurtbox.get_overlapping_areas():
		var enemy: Enemy = area as Enemy
		if enemy != null:
			worst = maxf(worst, enemy.get_contact_damage())
	if worst > 0.0:
		take_damage(worst)


func _regenerate(delta: float) -> void:
	var regen: float = _stats.get_value(Stat.HP_REGEN)
	if regen <= 0.0 or hp >= max_hp:
		return
	hp = minf(max_hp, hp + regen * delta)
	_emit_hp()


func _on_stat_changed(stat: StringName) -> void:
	if stat != Stat.MAX_HP:
		return
	var new_max: float = _stats.get_value(Stat.MAX_HP)
	if new_max > max_hp:
		hp += new_max - max_hp
	max_hp = new_max
	hp = minf(hp, max_hp)
	_emit_hp()


func _die() -> void:
	_dead = true
	_visual.modulate = Color(0.5, 0.5, 0.5, 0.6)
	Events.player_died.emit()


func _emit_hp() -> void:
	Events.player_hp_changed.emit(hp, max_hp)
