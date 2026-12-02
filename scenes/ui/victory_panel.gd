class_name VictoryPanel
extends Control
## Fin de palier (vague 20, 40…) : Terminer la run ou continuer en mode infini.

var _subtitle: Label
var _finish: Button
var _endless: Button


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	set_anchors_preset(Control.PRESET_FULL_RECT)
	visible = false
	_build()
	Events.victory_reached.connect(_on_victory_reached)


func choose_finish() -> void:
	visible = false
	Events.finish_chosen.emit()


func choose_endless() -> void:
	visible = false
	Events.endless_chosen.emit()


func _on_victory_reached(tiers_completed: int) -> void:
	var config: RunConfig = GameState.config
	var per_tier: int = config.waves_per_tier()
	_subtitle.text = "Palier %d terminé : bonus de +%d or et +%d gemmes acquis." % [
		tiers_completed, config.victory_gold_bonus * tiers_completed, config.victory_gems_bonus * tiers_completed]
	_endless.text = "Mode infini : vagues %d à %d\n(ennemis ×%s PV, ×%s dégâts)" % [
		tiers_completed * per_tier + 1, (tiers_completed + 1) * per_tier,
		snappedf(pow(config.endless_hp_multiplier, tiers_completed), 0.01),
		snappedf(pow(config.endless_damage_multiplier, tiers_completed), 0.01)]
	visible = true
	_finish.grab_focus()


func _build() -> void:
	add_child(UiStyle.dim(0.8))
	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(center)
	var column: VBoxContainer = VBoxContainer.new()
	column.add_theme_constant_override(&"separation", 36)
	center.add_child(column)
	var title: Label = UiStyle.label(84, "Victoire !")
	title.add_theme_color_override(&"font_color", UiStyle.GOLD)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	column.add_child(title)
	_subtitle = UiStyle.label(32)
	_subtitle.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	column.add_child(_subtitle)
	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override(&"separation", 40)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	column.add_child(row)
	_finish = UiStyle.button("Terminer la run\n(récompenses de victoire)", 30, Vector2(520, 150))
	_finish.pressed.connect(choose_finish)
	row.add_child(_finish)
	_endless = UiStyle.button("", 30, Vector2(520, 150))
	_endless.pressed.connect(choose_endless)
	row.add_child(_endless)
