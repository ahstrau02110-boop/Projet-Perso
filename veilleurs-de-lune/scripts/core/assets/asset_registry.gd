class_name AssetRegistry
extends RefCounted
## Registre ID d'asset (annexe A) -> chemin. Tant que le fichier final n'existe pas,
## on résout vers "PLACEHOLDER_<nom>" dans le même dossier (règle n°4).
## Les variantes (états de bouton, actif/inactif…) remplacent "{variant}" dans le chemin.

const PLACEHOLDER_PREFIX := "PLACEHOLDER_"

var entries: Dictionary = {}  # id -> {path, phase, variants}


func load_from_dict(d: Dictionary) -> void:
	entries = d["assets"]


func has(id: String) -> bool:
	return entries.has(id)


func ids() -> PackedStringArray:
	var out := PackedStringArray(entries.keys())
	out.sort()
	return out


## Liste des chemins finaux (une entrée par variante).
func target_paths(id: String) -> PackedStringArray:
	var e: Dictionary = entries[id]
	var path: String = e["path"]
	var variants: Array = e.get("variants", [])
	if variants.is_empty():
		return PackedStringArray([path])
	var out := PackedStringArray()
	for v in variants:
		out.append(path.replace("{variant}", v))
	return out


static func placeholder_of(path: String) -> String:
	return path.get_base_dir().path_join(PLACEHOLDER_PREFIX + path.get_file())


static func file_present(path: String) -> bool:
	return ResourceLoader.exists(path) or FileAccess.file_exists(path)


## Chemin à charger : final si présent, sinon placeholder, sinon "".
func resolve(id: String, variant: String = "") -> String:
	if not entries.has(id):
		push_error("Asset inconnu : %s" % id)
		return ""
	var path: String = entries[id]["path"]
	if variant != "":
		path = path.replace("{variant}", variant)
	if file_present(path):
		return path
	var ph := placeholder_of(path)
	if file_present(ph):
		return ph
	return ""


## "final" | "placeholder" | "missing" (agrégé sur toutes les variantes)
func status(id: String) -> String:
	var worst := "final"
	for p in target_paths(id):
		if file_present(p):
			continue
		if file_present(placeholder_of(p)):
			worst = "placeholder"
		else:
			return "missing"
	return worst


func summary() -> Dictionary:
	var s := {"final": 0, "placeholder": 0, "missing": 0}
	for id in entries:
		s[status(id)] += 1
	return s
