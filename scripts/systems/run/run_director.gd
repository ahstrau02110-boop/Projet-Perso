class_name RunDirector
extends Node
## Machine à états de la run : vague → (niveaux) → boutique → vague suivante…
## Fin de palier (vague 20, 40…) : choix Terminer / Mode infini. Tout passe par Events.

enum State { IDLE, WAVE, INTERMISSION, SHOP, VICTORY, ENDED }

var state: State = State.IDLE
var plan: WavePlan

var _elapsed: float = 0.0


func _ready() -> void:
	Events.boss_died.connect(_on_boss_died)
	Events.player_died.connect(_on_player_died)
	Events.level_ups_completed.connect(_on_level_ups_completed)
	Events.next_wave_requested.connect(_on_next_wave_requested)
	Events.endless_chosen.connect(_on_endless_chosen)
	Events.finish_chosen.connect(_on_finish_chosen)


func start() -> void:
	_begin_wave(1)


func _physics_process(delta: float) -> void:
	if state != State.WAVE:
		return
	_elapsed += delta
	GameState.wave_time_left = maxf(0.0, plan.duration - _elapsed)
	if not plan.has_boss() and _elapsed >= plan.duration:
		_end_wave()


func _begin_wave(number: int) -> void:
	plan = GameState.config.make_plan(number)
	GameState.wave = number
	GameState.wave_time_left = plan.duration
	_elapsed = 0.0
	state = State.WAVE
	get_tree().paused = false
	Events.wave_started.emit(plan)


func _end_wave() -> void:
	state = State.INTERMISSION
	get_tree().paused = true
	# Les écouteurs vident l'arène et ramassent les gemmes restantes (peut donner des niveaux).
	Events.wave_ended.emit(plan)
	if GameState.pending_level_ups > 0:
		Events.level_up_requested.emit()
	else:
		_after_level_ups()


func _after_level_ups() -> void:
	if plan.is_final:
		state = State.VICTORY
		GameState.bank_tier_bonus(plan.tier)
		Events.victory_reached.emit(GameState.tiers_completed)
	else:
		_open_shop()


func _open_shop() -> void:
	state = State.SHOP
	GameState.shop.prepare(plan.number + 1)
	Events.shop_opened.emit()


func _end_run(victory: bool) -> void:
	state = State.ENDED
	GameState.is_running = false
	get_tree().paused = true
	Events.run_ended.emit(GameState.compute_rewards(victory))


func _on_boss_died(_data: EnemyData) -> void:
	if state == State.WAVE and plan.has_boss():
		_end_wave()


func _on_level_ups_completed() -> void:
	if state == State.INTERMISSION:
		_after_level_ups()


func _on_next_wave_requested() -> void:
	if state == State.SHOP:
		Events.shop_closed.emit()
		_begin_wave(plan.number + 1)


func _on_endless_chosen() -> void:
	if state == State.VICTORY:
		_open_shop()


func _on_finish_chosen() -> void:
	if state == State.VICTORY:
		_end_run(true)


func _on_player_died() -> void:
	if state != State.ENDED:
		_end_run(false)
