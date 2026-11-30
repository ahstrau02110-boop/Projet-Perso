class_name UiKit
extends RefCounted
## Petits constructeurs d'UI thémée (évite la répétition dans les écrans).

const RESOURCE_ICONS := {"gold": "UI-09", "gems": "UI-10", "energy": "UI-11", "hero_xp": "IT-01"}


static func label(key: String, variation: StringName = &"BodyLabel", translate: bool = true) -> Label:
	var l := Label.new()
	l.theme_type_variation = variation
	l.text = key
	if not translate:
		l.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	return l


static func button(key: String, cb: Callable, primary: bool = true, min_size: Vector2 = Vector2(0, 110)) -> GameButton:
	var b := GameButton.new()
	b.text = key
	b.theme_type_variation = &"Button" if primary else &"SecondaryButton"
	b.custom_minimum_size = min_size
	b.pressed.connect(cb)
	return b


static func icon(tex: Texture2D, size: float) -> TextureRect:
	var t := TextureRect.new()
	t.texture = tex
	t.custom_minimum_size = Vector2(size, size)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return t


static func resource_icon(id: String) -> Texture2D:
	if RESOURCE_ICONS.has(id):
		return Assets.texture(RESOURCE_ICONS[id])
	var it: Dictionary = GameData.loader.items.get(id, {})
	return Assets.texture(it["icon"]) if not it.is_empty() else null


## Ligne de coûts : icône + montant, en rose si le joueur n'a pas assez.
static func cost_row(costs: Dictionary, state: GameState) -> HBoxContainer:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	for id in costs:
		var amount := int(costs[id])
		if amount <= 0:
			continue
		row.add_child(icon(resource_icon(id), 44))
		var l := label("", &"CurrencyLabel", false)
		l.text = NumberFormat.compact(amount)
		if state.balance(id) < amount:
			l.add_theme_color_override("font_color", Palette.PINK)
		row.add_child(l)
	return row


static func stars(count: int, max_count: int, size: float = 34.0) -> HBoxContainer:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 2)
	for i in max_count:
		var s := StarIcon.new()
		s.filled = i < count
		s.custom_minimum_size = Vector2(size, size)
		row.add_child(s)
	return row


static func toast(host: Node, key: String, args: Array = []) -> void:
	var l := label("", &"HeaderLabel", false)
	l.text = tr_static(key) % args if not args.is_empty() else tr_static(key)
	l.add_theme_color_override("font_color", Palette.PINK)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	l.size = Vector2(1000, 90)
	l.position = Vector2(40, 900)
	l.z_index = 200
	host.add_child(l)
	var tw := l.create_tween()
	tw.tween_property(l, "position:y", 820.0, 0.8)
	tw.parallel().tween_property(l, "modulate:a", 0.0, 0.5).set_delay(0.5)
	tw.tween_callback(l.queue_free)


static func tr_static(key: String) -> String:
	return TranslationServer.translate(key)
