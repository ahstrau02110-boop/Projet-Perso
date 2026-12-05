extends Node
## État de la run en cours (stats, inventaire, boutique, niveau, vague). La méta arrive en Phase 5.

const LEVEL_SOURCE: StringName = &"level"
## Bonus automatique par niveau, en plus du choix d'amélioration.
const LEVEL_MAX_HP_BONUS: float = 1.0
## Gemmes (monnaie méta) par élite vaincue.
const ELITE_GEMS: int = 1

var config: RunConfig = RunConfig.new()
var stats: Stats = Stats.new()
var inventory: RunInventory = RunInventory.new(stats)
var shop: Shop
var synergies: SynergyState = SynergyState.new(stats)

var level: int = 1
var xp: float = 0.0
var pending_level_ups: int = 0
var kills: int = 0
var run_time: float = 0.0
var is_running: bool = false
var player_position: Vector2 = Vector2.ZERO
## Arène choisie au menu (null : celle de la scène).
var selected_arena: ArenaData
## Espèce et bonus choisis au repaire (null : ceux de la scène / aucun).
var selected_species: SpeciesData
var run_bonuses: RunBonuses

var wave: int = 0
var wave_time_left: float = 0.0
var waves_cleared: int = 0
var tiers_completed: int = 0
var gems_collected: int = 0
var bonus_gold: int = 0
var bonus_gems: int = 0

var _upgrade_count: int = 0
var _gold_remainder: float = 0.0


func _ready() -> void:
	Events.xp_collected.connect(_on_xp_collected)
	Events.enemy_died.connect(_on_enemy_died)
	Events.upgrade_chosen.connect(_on_upgrade_chosen)
	Events.player_died.connect(_on_player_died)
	Events.wave_ended.connect(_on_wave_ended)
	Events.elite_killed.connect(func(_data: EnemyData, _at: Vector2) -> void: gems_collected += ELITE_GEMS)


func _physics_process(delta: float) -> void:
	if is_running:
		run_time += delta


## `bonuses` : bonus permanents du repaire (Meta.run_bonuses()), aucun si null.
func start_run(species: SpeciesData, run_config: RunConfig = null, bonuses: RunBonuses = null) -> void:
	config = run_config if run_config != null else RunConfig.new()
	if bonuses == null:
		bonuses = RunBonuses.new()
	stats = Stats.new()
	if species != null:
		for key: Variant in species.base_stats:
			var value: float = species.base_stats[key]
			stats.set_base(StringName(str(key)), value)
		if not species.passive_modifiers.is_empty():
			stats.add_modifiers(Meta.SPECIES_SOURCE, species.passive_modifiers)
	if not bonuses.modifiers.is_empty():
		stats.add_modifiers(Meta.SOURCE, bonuses.modifiers)
	inventory = RunInventory.new(stats, config.weapon_slots + bonuses.extra_slots)
	synergies = SynergyState.create(stats)
	inventory.fusions = synergies.fusions
	inventory.fused.connect(synergies.on_fused)
	# Les synergies sont recalculées avant que les autres systèmes apprennent le changement.
	inventory.changed.connect(func() -> void:
		synergies.refresh(inventory.weapons)
		Events.inventory_changed.emit())
	inventory.gold_changed.connect(func(amount: int) -> void: Events.gold_changed.emit(amount))
	shop = Shop.create(config)
	level = 1
	xp = 0.0
	pending_level_ups = 0
	kills = 0
	run_time = 0.0
	wave = 0
	wave_time_left = 0.0
	waves_cleared = 0
	tiers_completed = 0
	gems_collected = 0
	bonus_gold = 0
	bonus_gems = 0
	_upgrade_count = 0
	_gold_remainder = 0.0
	player_position = Vector2.ZERO
	is_running = true
	inventory.add_gold(config.starting_gold + bonuses.starting_gold, false)
	if species != null and species.starting_weapon != null:
		inventory.add_weapon(species.starting_weapon)
	Events.run_started.emit()
	Events.xp_changed.emit(xp, xp_required(level), level)
	Events.gold_changed.emit(inventory.gold)


## Courbe façon Brotato : (niveau + 3)².
static func xp_required(for_level: int) -> float:
	return float((for_level + 3) * (for_level + 3))


func bank_tier_bonus(tier: int) -> void:
	tiers_completed = tier + 1
	bonus_gold += config.victory_gold_bonus * tiers_completed
	bonus_gems += config.victory_gems_bonus * tiers_completed


func compute_rewards(victory: bool) -> RunRewards:
	var rewards: RunRewards = RunRewards.new()
	rewards.victory = victory
	rewards.waves_cleared = waves_cleared
	rewards.tiers_completed = tiers_completed
	rewards.gold_collected = inventory.gold_collected
	rewards.gems_collected = gems_collected
	rewards.bonus_gold = bonus_gold
	rewards.bonus_gems = bonus_gems
	return rewards


func _on_xp_collected(amount: float) -> void:
	if not is_running:
		return
	_gold_remainder += amount * config.gold_per_xp
	var whole: int = floori(_gold_remainder)
	_gold_remainder -= whole
	inventory.add_gold(whole)
	xp += amount * stats.get_value(Stat.XP_GAIN)
	while xp >= xp_required(level):
		xp -= xp_required(level)
		level += 1
		pending_level_ups += 1
		var bonus: Array[StatModifier] = [StatModifier.create(Stat.MAX_HP, LEVEL_MAX_HP_BONUS)]
		stats.add_modifiers(LEVEL_SOURCE, bonus)
		Events.level_gained.emit(level)
	Events.xp_changed.emit(xp, xp_required(level), level)


func _on_enemy_died(data: EnemyData, _position: Vector2) -> void:
	kills += 1
	gems_collected += data.gem_reward


func _on_upgrade_chosen(upgrade: LevelUpgradeData) -> void:
	_upgrade_count += 1
	pending_level_ups = maxi(0, pending_level_ups - 1)
	stats.add_modifiers(StringName("upgrade_%d" % _upgrade_count), upgrade.modifiers)


func _on_wave_ended(plan: WavePlan) -> void:
	waves_cleared = plan.number


func _on_player_died() -> void:
	is_running = false
