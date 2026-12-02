extends Node2D
## Vérifie que le projet se charge et que les autoloads sont présents.

const AUTOLOADS: PackedStringArray = ["Events", "GameState", "SaveManager", "Audio"]

@onready var _label: Label = $CanvasLayer/Label


func _ready() -> void:
	var lines: PackedStringArray = ["Dragonnet — Phase 0", ""]
	var all_ok: bool = true
	for autoload_name: String in AUTOLOADS:
		var ok: bool = get_tree().root.has_node(autoload_name)
		all_ok = all_ok and ok
		lines.append("%s : %s" % [autoload_name, "OK" if ok else "MANQUANT"])
	lines.append("")
	lines.append("Godot %s" % Engine.get_version_info().string)
	_label.text = "\n".join(lines)
	print("[test_phase_0] autoloads ", "OK" if all_ok else "KO")
