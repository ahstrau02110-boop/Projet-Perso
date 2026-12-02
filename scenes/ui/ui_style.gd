class_name UiStyle
## Fabrique de contrôles au style commun (placeholder jusqu'à l'UI définitive).

const OUTLINE: Color = Color(0.1, 0.07, 0.13)
const PANEL: Color = Color(0.2, 0.14, 0.28)
const PANEL_LIGHT: Color = Color(0.32, 0.22, 0.44)
const GOLD: Color = Color(1.0, 0.84, 0.3)


static func label(font_size: int, text: String = "", outline: bool = true) -> Label:
	var result: Label = Label.new()
	result.text = text
	result.add_theme_font_size_override(&"font_size", font_size)
	if outline:
		result.add_theme_color_override(&"font_outline_color", OUTLINE)
		@warning_ignore("integer_division")
		result.add_theme_constant_override(&"outline_size", maxi(4, font_size / 5))
	result.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return result


static func box(color: Color, radius: int = 18, border: int = 0, border_color: Color = Color.WHITE) -> StyleBoxFlat:
	var style: StyleBoxFlat = StyleBoxFlat.new()
	style.bg_color = color
	style.set_corner_radius_all(radius)
	style.set_border_width_all(border)
	style.border_color = border_color
	style.content_margin_left = 16
	style.content_margin_right = 16
	style.content_margin_top = 12
	style.content_margin_bottom = 12
	return style


static func button(text: String, font_size: int = 32, min_size: Vector2 = Vector2(0, 72)) -> Button:
	var result: Button = Button.new()
	result.text = text
	result.custom_minimum_size = min_size
	result.add_theme_font_size_override(&"font_size", font_size)
	result.add_theme_stylebox_override(&"normal", box(PANEL, 14, 4, Color(1, 1, 1, 0.8)))
	result.add_theme_stylebox_override(&"hover", box(PANEL_LIGHT, 14, 4, Color.WHITE))
	result.add_theme_stylebox_override(&"pressed", box(PANEL_LIGHT, 14, 4, GOLD))
	result.add_theme_stylebox_override(&"focus", box(Color(0, 0, 0, 0), 14, 4, GOLD))
	result.add_theme_stylebox_override(&"disabled", box(Color(0.15, 0.12, 0.18), 14, 4, Color(1, 1, 1, 0.25)))
	return result


static func dim(alpha: float = 0.75) -> ColorRect:
	var rect: ColorRect = ColorRect.new()
	rect.color = Color(0.08, 0.05, 0.12, alpha)
	rect.set_anchors_preset(Control.PRESET_FULL_RECT)
	return rect


static func format_time(seconds: float) -> String:
	var total: int = floori(seconds)
	@warning_ignore("integer_division")
	return "%02d:%02d" % [total / 60, total % 60]
