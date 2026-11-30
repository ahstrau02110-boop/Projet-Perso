class_name AfkChest
extends GamePanel
## Coffre de veille (accueil) : gains accumulés en temps réel, récolte, récolte rapide.

var _info: Label
var _rates: Label
var _claim: GameButton
var _quick: GameButton
var _bar: ProgressBar
var _t := 0.0


func _ready() -> void:
	super._ready()
	TutorialAnchor.mark(self, "home:afk")
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8)
	add_child(v)
	var head := HBoxContainer.new()
	var t := UiKit.label("afk.title", &"HeaderLabel")
	t.add_theme_font_size_override("font_size", 36)
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(t)
	_rates = UiKit.label("", &"HintLabel", false)
	head.add_child(_rates)
	v.add_child(head)
	_bar = ProgressBar.new()
	_bar.show_percentage = false
	_bar.custom_minimum_size.y = 18
	_bar.max_value = 1.0
	v.add_child(_bar)
	_info = UiKit.label("", &"BodyLabel", false)
	_info.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(_info)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 16)
	_claim = UiKit.button("afk.claim", _on_claim, true, Vector2(300, 110))
	_quick = UiKit.button("", _on_quick, false, Vector2(380, 110))
	row.add_child(_claim)
	row.add_child(_quick)
	v.add_child(row)
	EventBus.game_state_changed.connect(_refresh)
	_refresh()


func _now() -> int:
	return int(BackendService.impl.server_time()["unix"])


func _process(delta: float) -> void:
	_t += delta
	if _t >= 1.0:
		_t = 0.0
		_refresh()


func _refresh() -> void:
	if not SaveService.is_ready():
		return
	var gs := SaveService.game()
	var afk := AfkCalculator.new(GameData.loader)
	var now := _now()
	var stage := Session.campaign().afk_stage(gs)
	var last := int(gs.afk()["last_claim"])
	var minutes := afk.elapsed_minutes(last, now)
	var cap := int(GameData.loader.progression["afk"]["cap_minutes"])
	_bar.value = float(minutes) / cap
	if stage == "":
		_info.text = tr("afk.empty")
		_rates.text = ""
		_claim.disabled = true
		_quick.disabled = true
		_quick.text = tr("afk.quick")
		return
	var rate: Dictionary = GameData.loader.raw["stage"][stage]["afk"]
	_rates.text = tr("afk.rate") % NumberFormat.compact(int(rate["gold_per_min"]))
	var dur := "%dh%02d" % [minutes / 60, minutes % 60]
	_info.text = (tr("afk.full") + " · " if afk.is_full(last, now) else "") + (tr("afk.accumulated") % dur) \
		+ "  ·  +" + NumberFormat.compact(int(rate["gold_per_min"]) * minutes) + " " + tr("currency.gold")
	_claim.disabled = minutes < int(GameData.loader.progression["afk"]["min_claim_minutes"])
	var day := AfkCalculator.day_key(now)
	var left := afk.quick_claims_left(gs, day)
	var cost := afk.quick_claim_cost(gs, day)
	_quick.disabled = left <= 0
	_quick.text = "%s · %s" % [tr("afk.quick"), tr("afk.quick_free") if cost == 0 else ("%d %s" % [cost, tr("currency.gems")])]
	_quick.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	_quick.tooltip_text = "afk.quick_left"


func _on_claim() -> void:
	var r := AfkCalculator.new(GameData.loader).claim(SaveService.game(), _now())
	if r["error"] == AfkCalculator.Err.OK:
		SaveService.commit()
		_show_loot(r["granted"])


func _on_quick() -> void:
	var now := _now()
	var r := AfkCalculator.new(GameData.loader).quick_claim(SaveService.game(), now, AfkCalculator.day_key(now))
	if r["error"] == AfkCalculator.Err.OK:
		SaveService.commit()
		_show_loot(r["granted"])
	elif r["error"] == AfkCalculator.Err.NOT_ENOUGH:
		UiKit.toast(get_tree().current_scene, "heroes.not_enough")


func _show_loot(granted: Dictionary) -> void:
	AudioService.play_sfx("afk_claim")
	var p := GamePopup.create("afk.rewards")
	p.content.add_child(RewardStrip.create(granted))
	get_tree().current_scene.add_child(p)
