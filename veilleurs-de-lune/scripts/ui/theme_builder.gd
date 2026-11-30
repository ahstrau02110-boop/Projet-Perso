class_name ThemeBuilder
extends RefCounted
## Construit le Theme du jeu à partir du registre d'assets (UI-01..14, FONT-01..03).
## Le .tres est régénéré par tools/build_theme.gd : quand un asset final remplace
## un placeholder, on relance l'outil (le test test_theme vérifie la fraîcheur).

const OUTPUT := "res://assets/ui/theme/game_theme.tres"

## Tailles de police (base 1080 px de large)
const SIZE_BODY := 38
const SIZE_SMALL := 30
const SIZE_TITLE := 72
const SIZE_HEADER := 52

var reg: AssetRegistry


func _init(registry: AssetRegistry) -> void:
	reg = registry


func build() -> Theme:
	var t := Theme.new()
	var body := _body_font(700)
	var body_regular := _body_font(500)
	var title := load(reg.resolve("FONT-01")) as Font
	t.default_font = body
	t.default_font_size = SIZE_BODY

	# --- Label (texte courant) ---
	t.set_color("font_color", "Label", Palette.ICE)
	t.set_color("font_outline_color", "Label", Palette.SHADOW)
	t.set_constant("outline_size", "Label", 6)
	t.set_color("font_shadow_color", "Label", Color(0, 0, 0, 0.45))
	t.set_constant("shadow_offset_y", "Label", 3)

	_label_variation(t, "TitleLabel", title, SIZE_TITLE, Palette.GOLD, 12)
	_label_variation(t, "HeaderLabel", title, SIZE_HEADER, Palette.GOLD, 10)
	_label_variation(t, "BodyLabel", body_regular, SIZE_BODY, Palette.ICE, 4)
	_label_variation(t, "HintLabel", body_regular, SIZE_SMALL, Color(Palette.ICE, 0.7), 4)
	_label_variation(t, "CurrencyLabel", body, SIZE_SMALL + 4, Palette.ICE, 6)
	_label_variation(t, "NavLabel", body, 26, Palette.ICE, 6)

	# --- Boutons (forme propre : pans coupés) ---
	_button(t, "Button", "UI-02", Palette.ICE)
	_button(t, "SecondaryButton", "UI-03", Palette.GOLD)
	t.set_type_variation("SecondaryButton", "Button")
	# Bouton nu (icônes de nav) : aucun fond, le composant dessine son état
	for st in ["normal", "pressed", "hover", "disabled", "focus", "hover_pressed"]:
		t.set_stylebox(st, "FlatButton", StyleBoxEmpty.new())
	t.set_type_variation("FlatButton", "Button")

	# --- Panneaux ---
	t.set_stylebox("panel", "PanelContainer", _nine("UI-01", 64, 40))
	t.set_stylebox("panel", "GoldPanel", _nine("UI-01", 64, 40))
	t.set_type_variation("GoldPanel", "PanelContainer")
	t.set_stylebox("panel", "PopupFrame", _nine("UI-13", 96, 64))
	t.set_type_variation("PopupFrame", "PanelContainer")
	var pill := StyleBoxFlat.new()
	pill.bg_color = Color(Palette.NIGHT, 0.82)
	pill.border_color = Color(Palette.GOLD, 0.85)
	pill.set_border_width_all(3)
	pill.set_corner_radius_all(40)
	pill.content_margin_left = 16
	pill.content_margin_right = 12
	pill.content_margin_top = 6
	pill.content_margin_bottom = 6
	pill.shadow_color = Color(0, 0, 0, 0.4)
	pill.shadow_size = 8
	t.set_stylebox("panel", "PillPanel", pill)
	t.set_type_variation("PillPanel", "PanelContainer")
	var navbg := StyleBoxFlat.new()
	navbg.bg_color = Color(Palette.NIGHT, 0.94)
	navbg.border_color = Palette.GOLD
	navbg.border_width_top = 4
	navbg.content_margin_top = 10
	navbg.shadow_color = Color(Palette.VIOLET, 0.35)
	navbg.shadow_size = 24
	t.set_stylebox("panel", "NavPanel", navbg)
	t.set_type_variation("NavPanel", "PanelContainer")

	# --- Barres / curseurs (paramètres) ---
	var track := StyleBoxFlat.new()
	track.bg_color = Palette.INDIGO
	track.border_color = Palette.GOLD_DARK
	track.set_border_width_all(2)
	track.set_corner_radius_all(12)
	track.content_margin_top = 10
	track.content_margin_bottom = 10
	var fill := StyleBoxFlat.new()
	fill.bg_color = Palette.VIOLET
	fill.set_corner_radius_all(12)
	t.set_stylebox("slider", "HSlider", track)
	t.set_stylebox("grabber_area", "HSlider", fill)
	t.set_stylebox("grabber_area_highlight", "HSlider", fill)
	t.set_icon("grabber", "HSlider", _circle(Palette.GOLD, 22))
	t.set_icon("grabber_highlight", "HSlider", _circle(Palette.CYAN, 22))
	t.set_stylebox("background", "ProgressBar", track)
	t.set_stylebox("fill", "ProgressBar", fill)
	t.set_icon("checked", "CheckButton", _toggle(true))
	t.set_icon("unchecked", "CheckButton", _toggle(false))
	t.set_color("font_color", "CheckButton", Palette.ICE)
	for st in ["normal", "pressed", "hover", "focus", "hover_pressed"]:
		t.set_stylebox(st, "CheckButton", StyleBoxEmpty.new())

	# --- Champs de saisie (pseudo, guilde, discussion) ---
	var field := StyleBoxFlat.new()
	field.bg_color = Color(Palette.NIGHT, 0.9)
	field.border_color = Palette.GOLD_DARK
	field.set_border_width_all(3)
	field.set_corner_radius_all(14)
	field.content_margin_left = 24
	field.content_margin_right = 24
	field.content_margin_top = 14
	field.content_margin_bottom = 14
	var field_focus := field.duplicate() as StyleBoxFlat
	field_focus.border_color = Palette.CYAN
	t.set_stylebox("normal", "LineEdit", field)
	t.set_stylebox("focus", "LineEdit", field_focus)
	t.set_stylebox("read_only", "LineEdit", field)
	t.set_color("font_color", "LineEdit", Palette.ICE)
	t.set_color("font_placeholder_color", "LineEdit", Color(Palette.ICE, 0.45))
	t.set_color("caret_color", "LineEdit", Palette.CYAN)
	t.set_color("selection_color", "LineEdit", Color(Palette.VIOLET, 0.6))
	t.set_font_size("font_size", "LineEdit", 34)
	t.set_stylebox("normal", "TextEdit", field)
	t.set_stylebox("focus", "TextEdit", field_focus)
	t.set_color("font_color", "TextEdit", Palette.ICE)
	t.set_color("font_placeholder_color", "TextEdit", Color(Palette.ICE, 0.45))
	t.set_color("caret_color", "TextEdit", Palette.CYAN)
	t.set_color("background_color", "TextEdit", Color(Palette.NIGHT, 0.9))
	return t


func _body_font(weight: int) -> FontVariation:
	var base := load(reg.resolve("FONT-02")) as Font
	var fv := FontVariation.new()
	fv.base_font = base
	var ts := TextServerManager.get_primary_interface()
	fv.variation_opentype = {ts.name_to_tag("wght"): weight}
	return fv


func _label_variation(t: Theme, type_name: String, font: Font, size: int, color: Color, outline: int) -> void:
	t.set_type_variation(type_name, "Label")
	t.set_font("font", type_name, font)
	t.set_font_size("font_size", type_name, size)
	t.set_color("font_color", type_name, color)
	t.set_color("font_outline_color", type_name, Palette.SHADOW)
	t.set_constant("outline_size", type_name, outline)


func _button(t: Theme, type_name: String, asset_id: String, font_color: Color) -> void:
	var normal := _nine_variant(asset_id, "normal", 48, 40)
	var pressed := _nine_variant(asset_id, "pressed", 48, 40)
	var disabled := _nine_variant(asset_id, "disabled", 48, 40)
	t.set_stylebox("normal", type_name, normal)
	t.set_stylebox("hover", type_name, normal)
	t.set_stylebox("pressed", type_name, pressed)
	t.set_stylebox("hover_pressed", type_name, pressed)
	t.set_stylebox("disabled", type_name, disabled)
	t.set_stylebox("focus", type_name, StyleBoxEmpty.new())
	t.set_color("font_color", type_name, font_color)
	t.set_color("font_hover_color", type_name, font_color)
	t.set_color("font_pressed_color", type_name, font_color.darkened(0.15))
	t.set_color("font_disabled_color", type_name, Color(0.6, 0.6, 0.65))
	t.set_color("font_outline_color", type_name, Palette.SHADOW)
	t.set_constant("outline_size", type_name, 8)
	t.set_font_size("font_size", type_name, SIZE_BODY)


func _nine(asset_id: String, margin: int, content: int) -> StyleBoxTexture:
	return _make_nine(reg.resolve(asset_id), margin, content)


func _nine_variant(asset_id: String, variant: String, margin: int, content: int) -> StyleBoxTexture:
	return _make_nine(reg.resolve(asset_id, variant), margin, content)


func _make_nine(path: String, margin: int, content: int) -> StyleBoxTexture:
	var sb := StyleBoxTexture.new()
	sb.texture = load(path) as Texture2D
	sb.texture_margin_left = margin
	sb.texture_margin_right = margin
	sb.texture_margin_top = margin
	sb.texture_margin_bottom = margin
	sb.content_margin_left = content
	sb.content_margin_right = content
	sb.content_margin_top = content * 0.6
	sb.content_margin_bottom = content * 0.6
	return sb


func _circle(c: Color, r: int) -> ImageTexture:
	var img := Image.create(r * 2, r * 2, false, Image.FORMAT_RGBA8)
	for y in r * 2:
		for x in r * 2:
			var d := Vector2(x - r + 0.5, y - r + 0.5).length()
			img.set_pixel(x, y, Color(c, clampf(r - d, 0, 1)))
	return ImageTexture.create_from_image(img)


func _toggle(on: bool) -> ImageTexture:
	var w := 96
	var h := 52
	var img := Image.create(w, h, false, Image.FORMAT_RGBA8)
	var bg := Palette.VIOLET if on else Palette.INDIGO
	var knob_x := w - h / 2 if on else h / 2
	for y in h:
		for x in w:
			var cx := clampi(x, h / 2, w - h / 2)
			var d := Vector2(x - cx, y - h / 2.0).length()
			var a := clampf(h / 2.0 - d, 0, 1)
			var col := Color(bg, a)
			var kd := Vector2(x - knob_x, y - h / 2.0).length()
			if kd < h / 2.0 - 6:
				col = Palette.GOLD if on else Color(0.7, 0.72, 0.8)
			img.set_pixel(x, y, col)
	return ImageTexture.create_from_image(img)
