class_name Player
extends Node2D
## Dragon contrôlé par le joueur. Déplacement libre, armes automatiques, dégâts au contact.

const INVULNERABILITY_DURATION: float = 0.5
## Réduction d'armure : dégâts × K / (K + armure).
const ARMOR_SCALE: float = 10.0
## Les armes sont réparties en cercle autour du dragon.
const WEAPON_ORBIT_RADIUS: float = 46.0

var bounds: Rect2 = Rect2(-1000, -1000, 2000, 2000)
var hp: float = 0.0
var max_hp: float = 0.0

var _invulnerability: float = 0.0
var _dash_velocity: Vector2 = Vector2.ZERO
var _dash_time: float = 0.0
var _slow_factor: float = 1.0
var _slow_time: float = 0.0
var _dead: bool = false
var _stats: Stats

@onready var _visual: Node2D = $Visual
@onready var _body: PlaceholderShape = $Visual/Placeholder/Body
@onready var _snout: PlaceholderShape = $Visual/Placeholder/Snout
@onready var _wing: PlaceholderShape = $Visual/Placeholder/WingBack
@onready var _evolution: DragonEvolution = $Evolution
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
		_body.color = species.color
		_snout.color = species.color.darkened(0.15)
		_wing.color = species.color.lightened(0.35)
	_evolution.setup(species)
	Events.inventory_changed.connect(_sync_weapons)
	Events.wave_started.connect(_on_wave_started)
	Events.dash_triggered.connect(_on_dash_triggered)
	Events.player_hit.connect(take_damage)
	Events.player_slowed.connect(_on_slowed)
	_sync_weapons()
	_emit_hp()


## Recrée les nœuds d'armes depuis l'inventaire (appelé hors vague, coût négligeable).
func _sync_weapons() -> void:
	for child: Node in _weapons.get_children():
		_weapons.remove_child(child)
		child.queue_free()
	var slots: Array[WeaponSlot] = GameState.inventory.weapons
	for i: int in slots.size():
		var slot: WeaponSlot = slots[i]
		var weapon: Weapon = slot.data.weapon_scene.instantiate() as Weapon
		if slots.size() > 1:
			weapon.position = Vector2.from_angle(TAU * i / slots.size() - PI * 0.5) * WEAPON_ORBIT_RADIUS
		_weapons.add_child(weapon)
		weapon.setup(slot.data, slot.level)


func _on_wave_started(_plan: WavePlan) -> void:
	hp = max_hp
	_invulnerability = 0.0
	_dash_time = 0.0
	_slow_time = 0.0
	_emit_hp()


func evolution() -> DragonEvolution:
	return _evolution


func is_dead() -> bool:
	return _dead


func _physics_process(delta: float) -> void:
	if _dead or _stats == null:
		return
	var input: Vector2 = Input.get_vector(&"move_left", &"move_right", &"move_up", &"move_down")
	var speed: float = _stats.get_value(Stat.MOVE_SPEED)
	if _slow_time > 0.0:
		_slow_time -= delta
		speed *= _slow_factor
	var motion: Vector2 = input * speed * delta
	if _dash_time > 0.0:
		_dash_time -= delta
		motion = _dash_velocity * delta
	global_position = (global_position + motion).clamp(bounds.position, bounds.end)
	if absf(input.x) > 0.1:
		_evolution.set_facing(signf(input.x))
	GameState.player_position = global_position
	_regenerate(delta)
	if _dash_time > 0.0:
		_visual.modulate.a = 0.7
	elif _invulnerability > 0.0:
		_invulnerability -= delta
		_visual.modulate.a = 0.45 if int(_invulnerability * 20.0) % 2 == 0 else 1.0
	else:
		_visual.modulate.a = 1.0
		_check_contacts()


func is_dashing() -> bool:
	return _dash_time > 0.0


func is_slowed() -> bool:
	return _slow_time > 0.0


func _on_slowed(factor: float, duration: float) -> void:
	if _dead or _dash_time > 0.0:
		return
	_slow_factor = minf(factor, _slow_factor) if _slow_time > 0.0 else factor
	_slow_time = maxf(_slow_time, duration)


func _on_dash_triggered(offset: Vector2, duration: float) -> void:
	if _dead or duration <= 0.0:
		return
	_dash_velocity = offset / duration
	_dash_time = duration
	if absf(offset.x) > 1.0:
		_evolution.set_facing(signf(offset.x))


func take_damage(raw_damage: float) -> void:
	if _dead or _invulnerability > 0.0 or _dash_time > 0.0 or raw_damage <= 0.0:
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
