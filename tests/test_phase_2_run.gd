extends Node
## Run complète Phase 2 : un bot joue les 20 vagues, choisit ses niveaux, achète en boutique,
## bat le mini-boss et la Gorgone, choisit le mode infini, joue la vague 21 puis meurt.
## Mode test (par défaut) : bot invulnérable et dégâts ×3 pour vérifier le flux indépendamment de l'équilibrage.
## Mode équilibrage (`balance_mode`, scène tests/balance_run.tscn) : bot normal, journal par vague, aucune assertion.

const ARENA_SCENE: PackedScene = preload("res://scenes/arena/arena.tscn")
## Au-delà, un boss est jugé impossible à battre avec le build du bot.
const MAX_BOSS_WAVE_TIME: float = 240.0

@export var balance_mode: bool = false

var _arena: Arena
var _failures: PackedStringArray = []
var _wave_start_time: float = 0.0
var _wave_start_kills: int = 0
var _max_alive: int = 0
var _boss_waves_ended_by_boss: int = 0
var _victory_seen: bool = false
var _endless_checked: bool = false
var _finished: bool = false
var _rewards: RunRewards
var _frame_samples: PackedFloat32Array = []
var _last_tick: int = 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_arena = ARENA_SCENE.instantiate()
	add_child(_arena)
	if not balance_mode:
		var god: Array[StatModifier] = [StatModifier.create(Stat.ARMOR, 1.0e7), StatModifier.create(Stat.DAMAGE, 0.0, 3.0)]
		GameState.stats.add_modifiers(&"test_god", god)
	Events.wave_started.connect(_on_wave_started)
	Events.wave_ended.connect(_on_wave_ended)
	Events.run_ended.connect(func(rewards: RunRewards) -> void: _rewards = rewards)


func _physics_process(_delta: float) -> void:
	if _finished:
		return
	var director: RunDirector = _arena.run_director
	var now: int = Time.get_ticks_usec()
	if director.state == RunDirector.State.WAVE and _last_tick > 0:
		_frame_samples.append((now - _last_tick) / 1000.0)
	_last_tick = now
	match director.state:
		RunDirector.State.WAVE:
			_drive_bot()
			_max_alive = maxi(_max_alive, PoolRegistry.get_pool(PoolRegistry.ENEMIES).active.size())
			if director.plan.has_boss() and GameState.run_time - _wave_start_time > MAX_BOSS_WAVE_TIME:
				_fail("boss de la vague %d invaincu après %d s" % [director.plan.number, MAX_BOSS_WAVE_TIME])
			if director.plan.number == 21 and GameState.run_time - _wave_start_time > 5.0 and not balance_mode:
				_check_endless_and_die()
		RunDirector.State.INTERMISSION:
			if _arena.level_up_panel.is_open():
				_arena.level_up_panel.choose(randi() % 3)
		RunDirector.State.SHOP:
			_shop_bot()
			_arena.shop_panel.next_wave()
		RunDirector.State.VICTORY:
			if balance_mode:
				print("[équilibrage] VICTOIRE vague 20")
				_finish()
				return
			_victory_seen = true
			_check(_arena.victory_panel.visible, "écran de victoire affiché")
			_arena.victory_panel.choose_endless()
		RunDirector.State.ENDED:
			_finish()


## Fuit les ennemis trop proches (répulsion en 1/d²) en restant à portée de sa plus courte arme,
## se rapproche de l'ennemi le plus proche s'il est hors de portée, tourne autour du centre,
## esquive les attaques annoncées (zones, regards, projectiles).
func _drive_bot() -> void:
	var me: Vector2 = GameState.player_position
	var reach: float = 350.0
	for slot: WeaponSlot in GameState.inventory.weapons:
		reach = minf(reach, slot.data.attack_range * GameState.stats.get_value(Stat.RANGE))
	var comfort: float = reach * 0.7
	var repel: Vector2 = Vector2.ZERO
	var nearest: Vector2 = Vector2.ZERO
	var nearest_sq: float = INF
	for node: Node2D in PoolRegistry.get_pool(PoolRegistry.ENEMIES).active:
		var offset: Vector2 = me - node.global_position
		var dist_sq: float = offset.length_squared()
		if dist_sq < nearest_sq:
			nearest_sq = dist_sq
			nearest = offset
		if dist_sq < comfort * comfort:
			repel += offset / maxf(dist_sq, 100.0)
	var approach: Vector2 = Vector2.ZERO
	if nearest_sq < INF and nearest_sq > reach * reach * 0.8:
		approach = -nearest.normalized() * 0.6
	var to_center: Vector2 = -me / maxf(_arena.arena_size.y * 0.5, 1.0)
	var tangent: Vector2 = Vector2(-me.y, me.x).normalized() * 0.4
	var dodge: Vector2 = HazardLayer.instance().avoidance(me)
	var direction: Vector2 = (repel * 400.0 + approach + to_center + tangent + dodge * 2.0).limit_length(1.0)
	_set_axis(&"move_left", &"move_right", direction.x)
	_set_axis(&"move_up", &"move_down", direction.y)


func _set_axis(negative: StringName, positive: StringName, value: float) -> void:
	if value < 0.0:
		Input.action_press(negative, -value)
		Input.action_release(positive)
	else:
		Input.action_press(positive, value)
		Input.action_release(negative)


## Achète tout ce qui est abordable (armes d'abord), puis relance jusqu'à 3 fois s'il reste de l'or.
func _shop_bot() -> void:
	var shop: Shop = GameState.shop
	for _reroll: int in 4:
		for pass_weapons: bool in [true, false]:
			for i: int in shop.offers.size():
				if (shop.offers[i] is WeaponData) == pass_weapons and shop.can_buy(i, GameState.inventory):
					_arena.shop_panel.buy(i)
		if GameState.inventory.gold < shop.reroll_cost() * 3:
			return
		_arena.shop_panel.reroll()


func _on_wave_started(plan: WavePlan) -> void:
	_wave_start_time = GameState.run_time
	_wave_start_kills = GameState.kills
	_max_alive = 0


func _on_wave_ended(plan: WavePlan) -> void:
	if plan.has_boss():
		_check(GameState.run_time - _wave_start_time >= plan.data.boss_delay, "vague de boss terminée après l'apparition du boss")
		_boss_waves_ended_by_boss += 1
	var weapons: PackedStringArray = []
	for slot: WeaponSlot in GameState.inventory.weapons:
		weapons.append("%s%d" % [slot.data.display_name.left(4), slot.level])
	print("[run] vague %2d | %5.1f s | +%3d vaincus | max %3d en | niv %2d | or %4d (total %4d) | %d obj | %s" % [
		plan.number, GameState.run_time - _wave_start_time, GameState.kills - _wave_start_kills, _max_alive,
		GameState.level, GameState.inventory.gold, GameState.inventory.gold_collected, GameState.inventory.items.size(),
		" ".join(weapons)])


func _check_endless_and_die() -> void:
	if _endless_checked:
		return
	_endless_checked = true
	var plan: WavePlan = _arena.run_director.plan
	var config: RunConfig = GameState.config
	_check(plan.tier == 1, "vague 21 en palier 1")
	var expected_hp: float = config.waves[0].hp_multiplier * config.endless_hp_multiplier
	var scaled_ok: bool = true
	var seen: int = 0
	# Les armes de zone peuvent avoir tout nettoyé : on garantit au moins un ennemi à mesurer.
	_arena.spawner.spawn_random()
	for node: Node2D in PoolRegistry.get_pool(PoolRegistry.ENEMIES).active:
		var enemy: Enemy = node as Enemy
		seen += 1
		scaled_ok = scaled_ok and is_equal_approx(enemy.max_hp, enemy.data.max_hp * expected_hp)
	_check(seen > 0 and scaled_ok, "PV ennemis ×palier en infini (%d ennemis)" % seen)
	GameState.stats.remove_source(&"test_god")
	_arena.player._invulnerability = 0.0
	_arena.player.take_damage(1.0e9)


func _finish() -> void:
	_finished = true
	if balance_mode:
		print("[équilibrage] fin à la vague %d (%s), niveau %d, %s" % [
			GameState.wave, "mort" if _rewards != null and not _rewards.victory else "arrêt", GameState.level, UiStyle.format_time(GameState.run_time)])
		get_tree().quit()
		return
	var config: RunConfig = GameState.config
	_check(_victory_seen, "victoire atteinte à la vague 20")
	_check(_boss_waves_ended_by_boss == 2, "2 vagues de boss terminées par la mort du boss (%d)" % _boss_waves_ended_by_boss)
	_check(_rewards != null and not _rewards.victory, "mort en infini = défaite")
	if _rewards != null:
		_check(_rewards.waves_cleared == 20, "20 vagues terminées (%d)" % _rewards.waves_cleared)
		_check(_rewards.bonus_gold == config.victory_gold_bonus and _rewards.tiers_completed == 1, "bonus du palier 1 conservé, pas du palier 2")
		_check(_rewards.gems_collected >= 13, "gemmes des boss (%d)" % _rewards.gems_collected)
		print("[run] récompenses : %d or (+%d bonus), %d gemmes (+%d bonus)" % [
			_rewards.gold_collected, _rewards.bonus_gold, _rewards.gems_collected, _rewards.bonus_gems])
	_check(_arena.run_end_panel.visible, "écran de fin affiché")
	var mean: float = 0.0
	for sample: float in _frame_samples:
		mean += sample
	mean /= maxf(1.0, _frame_samples.size())
	print("[run] temps de jeu %s | CPU moyen %.2f ms/frame" % [UiStyle.format_time(GameState.run_time), mean])
	_check(mean <= 6.0, "CPU moyen ≤ 6 ms")
	if _failures.is_empty():
		print("[test_phase_2_run] run complète 20 vagues + infini OK")
	else:
		for failure: String in _failures:
			printerr("ÉCHEC : ", failure)
		print("[test_phase_2_run] %d échec(s)" % _failures.size())
	get_tree().quit()


func _check(condition: bool, message: String) -> void:
	if not condition:
		_failures.append(message)


func _fail(message: String) -> void:
	_failures.append(message)
	_finish()
