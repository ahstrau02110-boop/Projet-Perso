class_name CurrencyPill
extends PanelContainer
## Pastille de monnaie : icône + montant animé (compte progressif à chaque gain).

const ICONS := {"gold": "UI-09", "gems": "UI-10", "energy": "UI-11", "hero_xp": "IT-01"}

@export var currency_id: String = "gold"

var _shown := 0
var _label: Label
var _icon: TextureRect
var _tween: Tween


func _ready() -> void:
	theme_type_variation = &"PillPanel"
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	add_child(row)
	_icon = TextureRect.new()
	_icon.texture = Assets.texture(ICONS[currency_id])
	_icon.custom_minimum_size = Vector2(60, 60)
	_icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	row.add_child(_icon)
	_label = Label.new()
	_label.theme_type_variation = &"CurrencyLabel"
	_label.custom_minimum_size.x = 150
	_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_label.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	row.add_child(_label)
	tooltip_text = "currency." + currency_id
	EventBus.currencies_changed.connect(_on_changed)
	EventBus.locale_changed.connect(func(_l: String) -> void: _render(_shown))
	if SaveService.is_ready():
		_shown = SaveService.get_currency(currency_id)
	_render(_shown)


func _on_changed(currencies: Dictionary) -> void:
	var target := int(currencies.get(currency_id, _shown))
	if target == _shown:
		return
	if _tween:
		_tween.kill()
	_tween = create_tween()
	_tween.tween_method(func(v: float) -> void: _render(int(v)), float(_shown), float(target), 0.6).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	_shown = target
	# petit rebond de l'icône
	_icon.pivot_offset = _icon.size / 2
	var b := create_tween().set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	b.tween_property(_icon, "scale", Vector2(1.25, 1.25), 0.1)
	b.tween_property(_icon, "scale", Vector2.ONE, 0.25)


func _render(v: int) -> void:
	_label.text = NumberFormat.compact(v)
