class_name Gem
extends Node2D
## Gemme d'XP poolée. Attirée vers le dragon dès qu'elle entre dans son rayon de ramassage.

const COLLECT_DISTANCE: float = 26.0
const ATTRACT_START_SPEED: float = 250.0
const ATTRACT_ACCELERATION: float = 2400.0

var value: float = 1.0
var _attracted: bool = false
var _speed: float = 0.0

@onready var _body: PlaceholderShape = $Body


func setup(xp_value: float, spawn_position: Vector2) -> void:
	value = xp_value
	global_position = spawn_position
	_attracted = false
	_speed = 0.0
	_refresh_visual()


func add_value(extra: float) -> void:
	value += extra
	_refresh_visual()


func _physics_process(delta: float) -> void:
	var to_player: Vector2 = GameState.player_position - global_position
	var dist_sq: float = to_player.length_squared()
	if not _attracted:
		var pickup: float = GameState.stats.get_value(Stat.PICKUP_RANGE)
		if dist_sq > pickup * pickup:
			return
		_attracted = true
		_speed = ATTRACT_START_SPEED
	if dist_sq <= COLLECT_DISTANCE * COLLECT_DISTANCE:
		Events.xp_collected.emit(value)
		NodePool.release_node(self)
		return
	_speed += ATTRACT_ACCELERATION * delta
	var dist: float = sqrt(dist_sq)
	global_position += to_player / dist * minf(_speed * delta, dist)


func _refresh_visual() -> void:
	if value >= 20.0:
		_body.color = Color(0.75, 0.4, 1.0)
		_body.radius = 13.0
	elif value >= 5.0:
		_body.color = Color(0.3, 0.75, 1.0)
		_body.radius = 11.0
	else:
		_body.color = Color(0.35, 0.95, 0.55)
		_body.radius = 9.0
