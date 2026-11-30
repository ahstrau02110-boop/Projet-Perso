class_name RewardStrip
extends HFlowContainer
## Rangée de récompenses (monnaies, matériaux, équipement) en pastilles avec icônes.

const CURRENCY_ICONS := {"gold": "UI-09", "gems": "UI-10", "energy": "UI-11", "hero_xp": "IT-01"}


static func create(summary: Dictionary) -> RewardStrip:
	var r := RewardStrip.new()
	r.alignment = FlowContainer.ALIGNMENT_CENTER
	r.add_theme_constant_override("h_separation", 14)
	r.add_theme_constant_override("v_separation", 12)
	for k in ["gold", "gems", "hero_xp", "energy"]:
		if int(summary.get(k, 0)) > 0:
			r._pill(Assets.texture(CURRENCY_ICONS[k]), int(summary[k]), Color.WHITE)
	for k in summary:
		if k in CURRENCY_ICONS or k in ["equipment", "equipment_uids", "minutes", "items"]:
			continue
		var it: Dictionary = GameData.loader.items.get(k, {})
		if not it.is_empty() and int(summary[k]) > 0:
			r._pill(Assets.texture(it["icon"]), int(summary[k]), GameData.rarity_color(it["rarity"]))
	for item_id in summary.get("equipment", []):
		var eq: Dictionary = GameData.loader.equipment.get(item_id, {})
		if not eq.is_empty():
			r._pill(Assets.texture(eq["icon"]), 1, GameData.rarity_color(eq["rarity"]))
	return r


func _pill(icon: Texture2D, amount: int, border: Color) -> void:
	var pill := PanelContainer.new()
	pill.theme_type_variation = &"PillPanel"
	if border != Color.WHITE:
		var sb: StyleBoxFlat = pill.get_theme_stylebox("panel", &"PillPanel").duplicate()
		sb.border_color = border
		pill.add_theme_stylebox_override("panel", sb)
	var hb := HBoxContainer.new()
	pill.add_child(hb)
	var ic := TextureRect.new()
	ic.texture = icon
	ic.custom_minimum_size = Vector2(56, 56)
	ic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	ic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	hb.add_child(ic)
	var l := Label.new()
	l.theme_type_variation = &"CurrencyLabel"
	l.auto_translate_mode = Node.AUTO_TRANSLATE_MODE_DISABLED
	l.text = "+" + NumberFormat.compact(amount)
	hb.add_child(l)
	add_child(pill)
