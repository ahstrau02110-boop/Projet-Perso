class_name DragonEvolution
extends Node2D
## Évolution visuelle du dragon : éclosion de l'œuf au départ, puis stades selon le niveau
## (`data/stages`). Échelle, aura, coquille, flash + son. La hitbox du joueur ne change jamais.

const STAGES_DIR: String = "res://data/stages"
const HATCH_DURATION: float = 1.1
const FLASH_DURATION: float = 0.45
const GROW_DURATION: float = 0.35
const EGG_COLOR: Color = Color(1.0, 0.91, 0.79)
## Contour sombre de la DA chibi.
const OUTLINE_COLOR: Color = Color(0.48, 0.12, 0.17)
const HATCH_SOUND: AudioStream = preload("res://assets/audio/hatch.wav")

@export var visual: Node2D
@export var placeholder: Node2D
@export var sprite: Sprite2D

var stages: Array[DragonStageData] = []
var stage_index: int = -1

var _species: SpeciesData
var _facing: float = 1.0
var _scale: float = 1.0
var _scale_from: float = 1.0
var _grow: float = 0.0
var _hatch: float = 0.0
var _flash: float = 0.0
var _time: float = 0.0
var _aura: Node2D


func _ready() -> void:
	_aura = Node2D.new()
	_aura.z_index = -1
	_aura.draw.connect(_draw_aura)
	add_child(_aura)
	for resource: Resource in DataLoader.load_all(STAGES_DIR):
		var stage: DragonStageData = resource as DragonStageData
		if stage != null:
			stages.append(stage)
	stages.sort_custom(func(a: DragonStageData, b: DragonStageData) -> bool: return a.required_level < b.required_level)


func setup(species: SpeciesData) -> void:
	_species = species
	stage_index = stage_for_level(GameState.level)
	_scale = current_stage().visual_scale if current_stage() != null else 1.0
	_grow = 0.0
	_flash = 0.0
	_hatch = HATCH_DURATION
	visual.visible = false
	_apply_texture()
	_apply_scale()
	if not Events.level_gained.is_connected(_on_level_gained):
		Events.level_gained.connect(_on_level_gained)


func current_stage() -> DragonStageData:
	return stages[stage_index] if stage_index >= 0 and stage_index < stages.size() else null


func stage_for_level(level: int) -> int:
	var index: int = -1
	for i: int in stages.size():
		if level >= stages[i].required_level:
			index = i
	return maxi(index, 0) if not stages.is_empty() else -1


func is_hatching() -> bool:
	return _hatch > 0.0


func set_facing(facing: float) -> void:
	_facing = facing
	_apply_scale()


func visual_scale() -> float:
	return _scale


func _on_level_gained(level: int) -> void:
	var index: int = stage_for_level(level)
	if index > stage_index:
		evolve_to(index)


func evolve_to(index: int) -> void:
	stage_index = index
	var stage: DragonStageData = current_stage()
	_scale_from = _scale
	_grow = GROW_DURATION
	_flash = FLASH_DURATION
	_apply_texture()
	Audio.play(stage.evolve_sound)
	Events.dragon_evolved.emit(stage)


func _process(delta: float) -> void:
	_time += delta
	if _hatch > 0.0:
		_hatch -= delta
		if _hatch <= 0.0:
			visual.visible = true
			_flash = FLASH_DURATION
			Audio.play(HATCH_SOUND)
	if _grow > 0.0:
		_grow = maxf(0.0, _grow - delta)
		var t: float = 1.0 - _grow / GROW_DURATION
		var target: float = current_stage().visual_scale
		# Léger dépassement de taille puis retour (effet « pop »).
		_scale = lerpf(_scale_from, target, t) + sin(t * PI) * 0.18 * target
		_apply_scale()
	if _flash > 0.0:
		_flash = maxf(0.0, _flash - delta)
	queue_redraw()
	_aura.queue_redraw()


func _apply_scale() -> void:
	visual.scale = Vector2(_facing * _scale, _scale)


func _apply_texture() -> void:
	var stage: DragonStageData = current_stage()
	var texture: Texture2D = stage.texture if stage != null and stage.texture != null else null
	if texture == null and _species != null:
		texture = _species.texture
	sprite.texture = texture
	sprite.visible = texture != null
	placeholder.visible = texture == null


func _draw() -> void:
	if _hatch > 0.0:
		_draw_egg()
	elif current_stage() != null and current_stage().egg_shell:
		_draw_shell()
	if _flash > 0.0:
		var t: float = _flash / FLASH_DURATION
		draw_circle(Vector2.ZERO, lerpf(90.0, 30.0, t), Color(1, 1, 1, 0.85 * t))
		draw_arc(Vector2.ZERO, lerpf(150.0, 40.0, t), 0.0, TAU, 40, Color(1, 1, 0.8, t), 6.0)


func _draw_egg() -> void:
	var progress: float = 1.0 - _hatch / HATCH_DURATION
	# Tremblement de plus en plus fort avant l'éclosion.
	var wobble: float = sin(_time * lerpf(10.0, 38.0, progress)) * lerpf(0.05, 0.3, progress)
	draw_set_transform(Vector2(0, 6), wobble, Vector2(0.82, 1.05))
	draw_circle(Vector2.ZERO, 35.0, OUTLINE_COLOR)
	draw_circle(Vector2.ZERO, 31.0, EGG_COLOR)
	var spot: Color = _species.color if _species != null else Color(1, 0.5, 0.2)
	for spot_shape: Vector3 in [Vector3(-11, -12, 6), Vector3(12, 4, 8), Vector3(-6, 17, 5)]:
		draw_circle(Vector2(spot_shape.x, spot_shape.y), spot_shape.z + 2.0, OUTLINE_COLOR)
		draw_circle(Vector2(spot_shape.x, spot_shape.y), spot_shape.z, spot)
	if progress > 0.35:
		var crack: PackedVector2Array = [Vector2(-28, -4), Vector2(-16, 4), Vector2(-6, -6), Vector2(6, 5), Vector2(17, -5), Vector2(28, 2)]
		var count: int = clampi(ceili((progress - 0.35) / 0.65 * crack.size()), 2, crack.size())
		draw_polyline(crack.slice(0, count), OUTLINE_COLOR, 4.0)
	draw_set_transform(Vector2.ZERO)


func _draw_shell() -> void:
	# Moitié basse de coquille en dents de scie, sous le corps.
	var r: float = 34.0 * _scale
	var points: PackedVector2Array = []
	for i: int in 9:
		var x: float = lerpf(-r, r, float(i) / 8.0)
		points.append(Vector2(x, r * (0.15 if i % 2 == 0 else 0.42)))
	for i: int in 13:
		var a: float = lerpf(0.0, PI, float(i) / 12.0)
		points.append(Vector2(cos(a) * r, sin(a) * r * 0.95 + r * 0.25))
	draw_colored_polygon(points, EGG_COLOR)
	points.append(points[0])
	draw_polyline(points, OUTLINE_COLOR, 4.0)


func _draw_aura() -> void:
	var stage: DragonStageData = current_stage()
	if stage == null or stage.aura_radius <= 0.0 or _hatch > 0.0:
		return
	var pulse: float = 0.85 + 0.15 * sin(_time * 3.0)
	var color: Color = stage.aura_color
	_aura.draw_circle(Vector2.ZERO, stage.aura_radius * pulse, color)
	color.a *= 0.5
	_aura.draw_circle(Vector2.ZERO, stage.aura_radius * pulse * 1.3, color)
