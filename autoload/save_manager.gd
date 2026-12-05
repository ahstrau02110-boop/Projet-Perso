extends Node
## Sauvegarde JSON versionnée (`user://save.json`) : grimoire, monnaies, repaire, espèces, choix.
## La logique méta (production, achats, œufs) est dans l'autoload Meta ; ici, seulement le stockage.

const SAVE_PATH: String = "user://save.json"
## Scènes lancées depuis tests/ : sauvegarde séparée, repartie à zéro à chaque lancement.
const TEST_SAVE_PATH: String = "user://test_save.json"
const SAVE_VERSION: int = 2

var save_path: String = SAVE_PATH
var data: Dictionary = {}


func _ready() -> void:
	if _launched_from_tests():
		use_path(TEST_SAVE_PATH, true)
	else:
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
		data = migrate(loaded)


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


func codex_size() -> int:
	var codex: Array = data["codex"]
	return codex.size()


## Accès typés (le JSON relit tous les nombres en flottants).
func get_int(key: String) -> int:
	return roundi(get_float(key))


func get_float(key: String) -> float:
	var value: Variant = data.get(key, 0.0)
	return value if value is float else float(str(value))


func get_text(key: String) -> String:
	return str(data.get(key, ""))


func set_value(key: String, value: Variant) -> void:
	data[key] = value


func get_dict(key: String) -> Dictionary:
	var value: Dictionary = data[key]
	return value


func get_list(key: String) -> Array:
	var value: Array = data[key]
	return value


func _default() -> Dictionary:
	return {
		"version": SAVE_VERSION,
		"codex": [],
		"gold": 0,
		"gems": 0,
		"upgrades": {},
		"species": ["fire"],
		"selected_species": "fire",
		"selected_arena": "meadow",
		"egg_progress": 0.0,
		"eggs_hatched": 0,
		"last_seen": 0,
		"runs": 0,
		"victories": 0,
		"best_wave": 0,
	}


## Migrations explicites d'une version à la suivante. v1 : grimoire seul.
func migrate(loaded: Dictionary) -> Dictionary:
	var result: Dictionary = _default()
	var version: int = roundi(float(str(loaded.get("version", 0))))
	if version > SAVE_VERSION:
		push_warning("Sauvegarde plus récente que le jeu (v%d)" % version)
	if loaded.get("codex") is Array:
		var codex: Array = loaded["codex"]
		result["codex"] = codex
	if version < 2:
		return result
	for key: String in result:
		if key == "version" or not loaded.has(key):
			continue
		var value: Variant = loaded[key]
		# Un champ du mauvais type (fichier édité à la main) garde sa valeur par défaut.
		if typeof(value) == typeof(result[key]) or (value is float and result[key] is int):
			result[key] = value
	return result


func _launched_from_tests() -> bool:
	for arg: String in OS.get_cmdline_args():
		if arg.begins_with("res://tests/"):
			return true
	return false
