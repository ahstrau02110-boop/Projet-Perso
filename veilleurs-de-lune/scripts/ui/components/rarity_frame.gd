class_name RarityFrame
extends Control
## Cadre de rareté (UI-12) ; reflet holographique animé pour épique/légendaire.

const FRAMES := {"common": "UI-12-COMMON", "rare": "UI-12-RARE", "epic": "UI-12-EPIC", "legendary": "UI-12-LEGENDARY"}
const HOLO_SHADER := preload("res://assets/vfx/shaders/holo_sheen.gdshader")

@export_enum("common", "rare", "epic", "legendary") var rarity: String = "common":
	set(v):
		rarity = v
		if is_inside_tree():
			_apply()

var _frame: TextureRect


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_frame = TextureRect.new()
	_frame.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_frame.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_frame.stretch_mode = TextureRect.STRETCH_SCALE
	_frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_frame)
	_apply()


func _apply() -> void:
	_frame.texture = Assets.texture(FRAMES[rarity])
	if rarity in ["epic", "legendary"]:
		var mat := ShaderMaterial.new()
		mat.shader = HOLO_SHADER
		mat.set_shader_parameter("intensity", 0.55 if rarity == "legendary" else 0.3)
		mat.set_shader_parameter("tint", Palette.RARITY[rarity])
		_frame.material = mat
	else:
		_frame.material = null
