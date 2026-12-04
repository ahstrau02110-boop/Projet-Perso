extends Node
## Sauvegarde JSON versionnée (`user://save.json`). Pour l'instant : le grimoire.
## La méta complète (repaire, monnaies, espèces) arrive en Phase 5.

const SAVE_PATH: String = "user://save.json"
const SAVE_VERSION: int = 1

var save_path: String = SAVE_PATH
var data: Dictionary = {}


func _ready() -> void:
	load_save()


## Utilise un autre fichier (tests) ; `wipe` repart d'une sauvegarde vide.
func use_path(path: String, wipe: bool = false) -> void:
	save_path = path
	if wipe and FileAccess.file_exists(path):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	load_save()


func load_save() -> void:
	data = _default()
	if not FileAccess.file_exists(save_path):
		return
	var text: String = FileAccess.get_file_as_string(save_path)
	var parsed: Variant = JSON.parse_string(text)
	if parsed is Dictionary:
		var loaded: Dictionary = parsed
		data = _migrate(loaded)


func save() -> void:
	var file: FileAccess = FileAccess.open(save_path, FileAccess.WRITE)
	if file == null:
		push_warning("Sauvegarde impossible : %s" % save_path)
		return
	file.store_string(JSON.stringify(data, "\t"))


## Grimoire : vrai si l'entrée (réaction, fusion) a déjà été découverte.
func is_discovered(entry_id: StringName) -> bool:
	var codex: Array = data["codex"]
	return codex.has(String(entry_id))


## Inscrit une découverte ; retourne vrai si elle est nouvelle.
func discover(entry_id: StringName) -> bool:
	if is_discovered(entry_id):
		return false
	var codex: Array = data["codex"]
	codex.append(String(entry_id))
	save()
	return true


func _default() -> Dictionary:
	return {"version": SAVE_VERSION, "codex": []}


## Migrations explicites d'une version à la suivante.
func _migrate(loaded: Dictionary) -> Dictionary:
	var result: Dictionary = _default()
	var version: int = roundi(float(str(loaded.get("version", 0))))
	if version > SAVE_VERSION:
		push_warning("Sauvegarde plus récente que le jeu (v%d)" % version)
	if loaded.get("codex") is Array:
		var codex: Array = loaded["codex"]
		result["codex"] = codex
	return result
