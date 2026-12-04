class_name Arena
extends Node2D
## Racine de composition d'une run : démarre la run et configure ses enfants.

@export var species: SpeciesData
@export var run_config: RunConfig
@export var arena_size: Vector2 = Vector2(2400, 1500)

const FLOOR_COLOR: Color = Color(0.96, 0.88, 0.72)
const GRID_COLOR: Color = Color(0.88, 0.78, 0.6)
const BORDER_COLOR: Color = Color(0.55, 0.38, 0.3)
const GRID_STEP: float = 120.0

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
	bounds = Rect2(-arena_size * 0.5, arena_size)
	GameState.start_run(species, run_config)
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
	canvas.draw_rect(bounds.grow(24.0), BORDER_COLOR)
	canvas.draw_rect(bounds, FLOOR_COLOR)
	var x: float = bounds.position.x + GRID_STEP
	while x < bounds.end.x:
		canvas.draw_line(Vector2(x, bounds.position.y), Vector2(x, bounds.end.y), GRID_COLOR, 3.0)
		x += GRID_STEP
	var y: float = bounds.position.y + GRID_STEP
	while y < bounds.end.y:
		canvas.draw_line(Vector2(bounds.position.x, y), Vector2(bounds.end.x, y), GRID_COLOR, 3.0)
		y += GRID_STEP
