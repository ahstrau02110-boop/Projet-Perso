class_name Arena
extends Node2D
## Racine de composition d'une run : démarre la run et configure ses enfants.

@export var species: SpeciesData
@export var run_config: RunConfig
## Arène par défaut ; remplacée par celle choisie au menu (GameState.selected_arena).
@export var arena_data: ArenaData

var arena_size: Vector2 = Vector2(2400, 1500)
var bounds: Rect2

@onready var player: Player = $Player
@onready var spawner: EnemySpawner = $EnemySpawner
@onready var run_director: RunDirector = $RunDirector
@onready var level_up_panel: LevelUpPanel = $UI/LevelUpPanel
@onready var shop_panel: ShopPanel = $UI/ShopPanel
@onready var victory_panel: VictoryPanel = $UI/VictoryPanel
@onready var run_end_panel: RunEndPanel = $UI/RunEndPanel
@onready var hud: Hud = $UI/Hud


func _ready() -> void:
	get_tree().paused = false
	if GameState.selected_arena != null:
		arena_data = GameState.selected_arena
	if arena_data == null:
		arena_data = ArenaData.new()
	arena_size = arena_data.size
	bounds = Rect2(-arena_size * 0.5, arena_size)
	if GameState.selected_species != null:
		species = GameState.selected_species
	GameState.start_run(species, run_config, GameState.run_bonuses)
	player.setup(species, bounds)
	spawner.setup(bounds)
	($HazardLayer as HazardLayer).bounds = bounds.grow(300.0)
	# Sol sur un calque très bas : flaques et souffles (z = -1) passent dessus, sous les ennemis.
	var floor_layer: Node2D = Node2D.new()
	floor_layer.name = &"Floor"
	floor_layer.z_index = -10
	floor_layer.draw.connect(_draw_floor.bind(floor_layer))
	add_child(floor_layer)
	move_child(floor_layer, 0)
	run_director.start()


func _draw_floor(canvas: Node2D) -> void:
	var data: ArenaData = arena_data
	canvas.draw_rect(bounds.grow(24.0), data.border_color)
	canvas.draw_rect(bounds, data.floor_color)
	# Décor reproductible : même graine pour une même arène.
	var rng: RandomNumberGenerator = RandomNumberGenerator.new()
	rng.seed = hash(data.id)
	for i: int in data.decor_count:
		var at: Vector2 = Vector2(rng.randf_range(bounds.position.x, bounds.end.x), rng.randf_range(bounds.position.y, bounds.end.y))
		canvas.draw_circle(at, rng.randf_range(10.0, 34.0), data.decor_color)
	var x: float = bounds.position.x + data.grid_step
	while x < bounds.end.x:
		canvas.draw_line(Vector2(x, bounds.position.y), Vector2(x, bounds.end.y), data.grid_color, 3.0)
		x += data.grid_step
	var y: float = bounds.position.y + data.grid_step
	while y < bounds.end.y:
		canvas.draw_line(Vector2(bounds.position.x, y), Vector2(bounds.end.x, y), data.grid_color, 3.0)
		y += data.grid_step
