class_name Enemy
extends Area2D
## Ennemi poolé. Déplacé par EnemySpawner (boucle centrale), pas de _physics_process propre.
## Attaques (EnemyAttackData) : projectiles, zones et regards délégués au HazardLayer ;
## charge gérée ici (arrêt annoncé puis ruée).

signal died(enemy: Enemy)

## Apparition : semi-transparent, inoffensif et intouchable (lisibilité).
const SPAWN_DURATION: float = 0.6
const FLASH_DURATION: float = 0.08
const KNOCKBACK_DAMPING: float = 10.0
const SEPARATION_STRENGTH: float = 0.7
## Élites : PV, dégâts et taille multipliés, anneau doré.
const ELITE_HP: float = 4.0
const ELITE_DAMAGE: float = 1.5
const ELITE_SCALE: float = 1.25
const ELITE_COLOR: Color = Color(1.0, 0.8, 0.25)
## Boss sous ce ratio de PV : attaques plus fréquentes.
const BOSS_ENRAGE_HP: float = 0.5
const BOSS_ENRAGE_RATE: float = 1.5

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
var is_elite: bool = false
var damage_multiplier: float = 1.0

var _knockback: Vector2 = Vector2.ZERO
var _spawn_timer: float = 0.0
var _flash_timer: float = 0.0
var _alive: bool = false
## Direction d'errance pendant l'aveuglement.
var _wander: Vector2 = Vector2.ZERO
var _circle: CircleShape2D = CircleShape2D.new()
var _attack_timers: PackedFloat32Array = []
var _windup: float = 0.0
var _charge_time: float = 0.0
var _charge_dir: Vector2 = Vector2.ZERO
var _charge_speed: float = 0.0
var _pending_charge: EnemyAttackData
var _phase: float = 0.0
var _visual_scale: float = 1.0

@onready var _collision: CollisionShape2D = $CollisionShape2D
@onready var _visual: Node2D = $Visual
@onready var _body: PlaceholderShape = $Visual/Body
@onready var _sprite: Sprite2D = $Visual/Sprite2D


func _ready() -> void:
	_collision.shape = _circle


func setup(enemy_data: EnemyData, hp_multiplier: float, wave_damage: float, spawn_position: Vector2, elite: bool = false) -> void:
	data = enemy_data
	is_elite = elite and not data.is_boss
	damage_multiplier = wave_damage * (ELITE_DAMAGE if is_elite else 1.0)
	max_hp = data.max_hp * hp_multiplier * (ELITE_HP if is_elite else 1.0)
	hp = max_hp
	contact_damage = data.contact_damage * damage_multiplier
	_visual_scale = ELITE_SCALE if is_elite else 1.0
	radius = data.radius * _visual_scale
	_circle.radius = radius
	global_position = spawn_position
	_knockback = Vector2.ZERO
	separation = Vector2.ZERO
	_flash_timer = 0.0
	_spawn_timer = SPAWN_DURATION
	statuses.clear()
	reaction_cooldown = 0.0
	_wander = Vector2.ZERO
	_windup = 0.0
	_charge_time = 0.0
	_pending_charge = null
	_phase = randf() * TAU
	_attack_timers.resize(data.attacks.size())
	for i: int in data.attacks.size():
		# Première attaque décalée au hasard pour ne pas synchroniser tout un groupe.
		_attack_timers[i] = data.attacks[i].cooldown * randf_range(0.4, 1.0)
	_alive = true
	modulate = Color(1, 1, 1, 0.35)
	_visual.scale = Vector2.ONE * 0.5 * _visual_scale
	queue_redraw()
	if data.texture != null:
		_sprite.texture = data.texture
		_sprite.visible = true
		_body.visible = false
	else:
		_sprite.visible = false
		_body.visible = true
		_body.kind = data.placeholder_kind
		_body.color = data.color
		_body.radius = data.radius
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
		_visual.scale = Vector2.ONE * lerpf(0.5, 1.0, t) * _visual_scale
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
	var to_target: Vector2 = target - position
	var distance: float = to_target.length()
	var speed: float = data.speed * speed_factor
	if _wander == Vector2.ZERO:
		if data.preferred_distance > 0.0 and distance < data.preferred_distance:
			# Tireur : recule doucement s'il est trop près, s'arrête autour de sa distance.
			direction = -direction * clampf((data.preferred_distance - distance) / 120.0, 0.0, 1.0)
		elif data.movement == EnemyData.Movement.ERRATIC:
			direction = direction.rotated(sin(_phase + GameState.run_time * 3.0) * 1.1)
	if speed_factor > 0.0 and _wander == Vector2.ZERO:
		speed = _update_attacks(delta, to_target, distance, speed)
		if _charge_time > 0.0:
			direction = _charge_dir
	var velocity: Vector2 = direction * speed + separation * data.speed * speed_factor * SEPARATION_STRENGTH + _knockback
	_knockback = _knockback.lerp(Vector2.ZERO, minf(1.0, KNOCKBACK_DAMPING * delta))
	position = (position + velocity * delta).clamp(bounds.position, bounds.end)
	if speed_factor > 0.0 and absf(direction.x) > 0.1:
		_visual.scale.x = signf(direction.x) * absf(_visual.scale.y)


## Fait avancer les attaques ; retourne la vitesse de déplacement de cette frame
## (0 pendant une annonce de charge, vitesse de charge pendant la ruée).
func _update_attacks(delta: float, to_target: Vector2, distance: float, speed: float) -> float:
	if _charge_time > 0.0:
		_charge_time -= delta
		return _charge_speed
	if _windup > 0.0:
		_windup -= delta
		if _windup <= 0.0 and _pending_charge != null:
			_charge_dir = to_target.normalized()
			_charge_speed = _pending_charge.speed
			_charge_time = _pending_charge.duration
			_pending_charge = null
		return 0.0
	var rate: float = BOSS_ENRAGE_RATE if is_enraged() else 1.0
	for i: int in _attack_timers.size():
		_attack_timers[i] -= delta * rate
		var attack: EnemyAttackData = data.attacks[i]
		if _attack_timers[i] > 0.0 or distance > attack.attack_range:
			continue
		_attack_timers[i] = attack.cooldown
		_perform(attack, to_target)
		if _windup > 0.0:
			return 0.0
	return speed


func _perform(attack: EnemyAttackData, to_target: Vector2) -> void:
	var direction: Vector2 = to_target.normalized()
	var damage: float = attack.damage * damage_multiplier
	match attack.kind:
		EnemyAttackData.Kind.PROJECTILE:
			var circular: bool = attack.spread_degrees >= 360.0
			for k: int in attack.count:
				var angle: float = 0.0
				if circular:
					angle = TAU * k / attack.count
				elif attack.count > 1:
					angle = deg_to_rad(lerpf(-attack.spread_degrees, attack.spread_degrees, float(k) / (attack.count - 1)) * 0.5)
				HazardLayer.fire(global_position, direction.rotated(angle) * attack.speed, attack.radius, damage,
					attack.attack_range * 1.6 / attack.speed, attack.color)
		EnemyAttackData.Kind.GROUND_ZONE:
			var player: Vector2 = global_position + to_target
			for k: int in attack.count:
				var offset: Vector2 = Vector2.ZERO if k == 0 else Vector2.from_angle(TAU * k / maxf(1.0, attack.count - 1)) * attack.radius * 2.2
				HazardLayer.zone(player + offset, attack.radius, attack.windup, damage, attack.color)
		EnemyAttackData.Kind.CHARGE:
			_windup = attack.windup
			_pending_charge = attack
			_flash_timer = attack.windup
			modulate = Color(1.6, 0.7, 0.7)
		EnemyAttackData.Kind.SUMMON:
			if attack.summon != null:
				Events.minions_summoned.emit(attack.summon, global_position, attack.count)
		EnemyAttackData.Kind.GAZE:
			HazardLayer.gaze(global_position, direction, attack.angle_degrees, attack.attack_range, attack.windup,
				damage, attack.slow_factor, attack.duration, attack.color)


func is_enraged() -> bool:
	return data.is_boss and hp < max_hp * BOSS_ENRAGE_HP


func is_charging() -> bool:
	return _charge_time > 0.0 or _pending_charge != null


func _draw() -> void:
	if is_elite:
		draw_arc(Vector2.ZERO, radius + 5.0, 0.0, TAU, 32, ELITE_COLOR, 4.0)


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
		if is_elite:
			Events.elite_killed.emit(data, global_position)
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
