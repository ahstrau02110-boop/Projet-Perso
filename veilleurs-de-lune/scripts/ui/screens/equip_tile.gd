class_name EquipTile
extends Button
## Case d'équipement : icône de la pièce (cadre couleur de rareté, niveau) ou emplacement vide.

var slot: String
var instance: Dictionary = {}


func _ready() -> void:
	theme_type_variation = &"FlatButton"
	focus_mode = Control.FOCUS_NONE
	custom_minimum_size = Vector2(200, 240)
	if not instance.is_empty():
		var d: Dictionary = GameData.loader.equipment[instance["item"]]
		var ic := UiKit.icon(Assets.texture(d["icon"]), 170)
		ic.position = Vector2(15, 10)
		add_child(ic)
		var lv := UiKit.label("", &"CurrencyLabel", false)
		lv.text = tr("equip.level") % int(instance["level"])
		lv.position = Vector2(140, 12)
		add_child(lv)
	var l := UiKit.label("slot." + slot, &"NavLabel")
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.position = Vector2(0, 190)
	l.size = Vector2(200, 40)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(l)


func _draw() -> void:
	var r := Rect2(Vector2(10, 5), Vector2(180, 180))
	draw_rect(r, Color(Palette.INDIGO, 0.85))
	var c := Palette.GOLD_DARK
	if not instance.is_empty():
		c = GameData.rarity_color(GameData.loader.equipment[instance["item"]]["rarity"])
	draw_rect(r, c, false, 5.0)
	if instance.is_empty():
		var m := r.get_center()
		draw_line(m - Vector2(24, 0), m + Vector2(24, 0), Color(Palette.GOLD, 0.6), 5.0)
		draw_line(m - Vector2(0, 24), m + Vector2(0, 24), Color(Palette.GOLD, 0.6), 5.0)
