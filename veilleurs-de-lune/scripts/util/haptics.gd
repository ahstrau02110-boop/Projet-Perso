class_name Haptics
extends RefCounted
## Vibrations courtes, respectant le paramètre joueur.


static func tap(ms: int = 12) -> void:
	if SaveService.is_ready() and SaveService.get_setting("haptics") == false:
		return
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(ms, 0.4)
