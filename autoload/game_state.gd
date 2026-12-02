extends Node
## État de la run en cours (stats, niveau, XP, temps). La méta (repaire) arrive en Phase 5.

const LEVEL_SOURCE: StringName = &"level"
## Bonus automatique par niveau, en plus du choix d'amélioration.
const LEVEL_MAX_HP_BONUS: float = 1.0

var stats: Stats = Stats.new()
var level: int = 1
var xp: float = 0.0
var kills: int = 0
var run_time: float = 0.0
var is_running: bool = false
var player_position: Vector2 = Vector2.ZERO

var _upgrade_count: int = 0


func _ready() -> void:
	Events.xp_collected.connect(_on_xp_collected)
	Events.enemy_died.connect(_on_enemy_died)
	Events.upgrade_chosen.connect(_on_upgrade_chosen)
	Events.player_died.connect(_on_player_died)


func _physics_process(delta: float) -> void:
	if is_running:
		run_time += delta


func start_run(species: SpeciesData) -> void:
	stats = Stats.new()
	if species != null:
		for key: Variant in species.base_stats:
			var value: float = species.base_stats[key]
			stats.set_base(StringName(str(key)), value)
	level = 1
	xp = 0.0
	kills = 0
	run_time = 0.0
	_upgrade_count = 0
	player_position = Vector2.ZERO
	is_running = true
	Events.run_started.emit()
	Events.xp_changed.emit(xp, xp_required(level), level)


## Courbe façon Brotato : (niveau + 3)².
static func xp_required(for_level: int) -> float:
	return float((for_level + 3) * (for_level + 3))


func _on_xp_collected(amount: float) -> void:
	if not is_running:
		return
	xp += amount * stats.get_value(Stat.XP_GAIN)
	while xp >= xp_required(level):
		xp -= xp_required(level)
		level += 1
		var bonus: Array[StatModifier] = [StatModifier.create(Stat.MAX_HP, LEVEL_MAX_HP_BONUS)]
		stats.add_modifiers(LEVEL_SOURCE, bonus)
		Events.level_gained.emit(level)
	Events.xp_changed.emit(xp, xp_required(level), level)


func _on_enemy_died(_data: EnemyData, _position: Vector2) -> void:
	kills += 1


func _on_upgrade_chosen(upgrade: LevelUpgradeData) -> void:
	_upgrade_count += 1
	stats.add_modifiers(StringName("upgrade_%d" % _upgrade_count), upgrade.modifiers)


func _on_player_died() -> void:
	is_running = false
