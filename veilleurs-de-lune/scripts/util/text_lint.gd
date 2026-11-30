class_name TextLint
extends RefCounted
## Détection de texte en dur dans les .tscn : toute propriété text/placeholder_text/
## tooltip_text doit être une clé de localisation (motif a.b_c) ou vide.

const PROPS := ["text", "placeholder_text", "tooltip_text", "title"]
const KEY_PATTERN := "^[a-z][a-z0-9_]*(\\.[a-z0-9_]+)+$"


static func scan(dir: String) -> PackedStringArray:
	var out: PackedStringArray = []
	var re := RegEx.create_from_string(KEY_PATTERN)
	for path in _tscn_files(dir):
		for pair in _text_props(path):
			var value: String = pair[1]
			if value != "" and re.search(value) == null:
				out.append("%s : %s = \"%s\"" % [path, pair[0], value])
	return out


## Scripts : affectations `text = "..."`, `tooltip_text = "..."`, `.text = "..."`.
static func scan_scripts(dir: String) -> PackedStringArray:
	var out: PackedStringArray = []
	var key := RegEx.create_from_string(KEY_PATTERN)
	var assign := RegEx.create_from_string("(?:\\.|\\b)(text|tooltip_text|placeholder_text)\\s*=\\s*\"((?:[^\"\\\\]|\\\\.)*)\"")
	for path in _files(dir, ".gd"):
		var n := 0
		for line in FileAccess.get_file_as_string(path).split("\n"):
			n += 1
			if line.strip_edges().begins_with("#"):
				continue
			for m in assign.search_all(line):
				var value := m.get_string(2)
				# préfixe de clé concaténé ("currency." + id) accepté
				var prefix_ok := value.ends_with(".") and key.search(value.trim_suffix(".") + ".x") != null
				# symboles seuls (« + », « · ») : pas de texte à traduire
				var bare := RegEx.create_from_string("%[0-9.]*[sdf]").sub(value, "", true)
				var has_letters := RegEx.create_from_string("[A-Za-zÀ-ÿ]").search(bare) != null
				if value != "" and has_letters and key.search(value) == null and not prefix_ok:
					out.append("%s:%d : %s = \"%s\"" % [path, n, m.get_string(1), value])
	return out


static func unknown_keys(dir: String, keys: PackedStringArray) -> PackedStringArray:
	var out: PackedStringArray = []
	var re := RegEx.create_from_string(KEY_PATTERN)
	for path in _tscn_files(dir):
		for pair in _text_props(path):
			var value: String = pair[1]
			if re.search(value) != null and not (value in keys):
				out.append("%s : clé inconnue '%s'" % [path, value])
	return out


static func _text_props(path: String) -> Array:
	var out: Array = []
	var re := RegEx.create_from_string("^(text|placeholder_text|tooltip_text|title) = \"((?:[^\"\\\\]|\\\\.)*)\"")
	for line in FileAccess.get_file_as_string(path).split("\n"):
		var m := re.search(line)
		if m:
			out.append([m.get_string(1), m.get_string(2)])
	return out


static func _tscn_files(dir: String) -> PackedStringArray:
	return _files(dir, ".tscn")


static func _files(dir: String, ext: String) -> PackedStringArray:
	var out: PackedStringArray = []
	var d := DirAccess.open(dir)
	if d == null:
		return out
	for f in d.get_files():
		if f.ends_with(ext):
			out.append(dir.path_join(f))
	for sub in d.get_directories():
		out.append_array(_files(dir.path_join(sub), ext))
	return out
