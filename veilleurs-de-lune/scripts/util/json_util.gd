class_name JsonUtil
extends RefCounted
## Utilitaires JSON avec erreurs lisibles (ligne + message).


static func read_json(path: String, errors: PackedStringArray) -> Variant:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		errors.append("%s : lecture impossible (%s)" % [path, error_string(FileAccess.get_open_error())])
		return null
	return parse(f.get_as_text(), path, errors)


static func parse(text: String, where: String, errors: PackedStringArray) -> Variant:
	var json := JSON.new()
	var err := json.parse(text)
	if err != OK:
		errors.append("%s : JSON invalide ligne %d : %s" % [where, json.get_error_line(), json.get_error_message()])
		return null
	return json.data


## Convertit récursivement les float entiers en int (JSON ne distingue pas).
static func normalize_ints(v: Variant) -> Variant:
	if v is float and is_finite(v) and v == floorf(v) and absf(v) < 9.0e15:
		return int(v)
	if v is Array:
		var out: Array = []
		for item in v:
			out.append(normalize_ints(item))
		return out
	if v is Dictionary:
		var d: Dictionary = {}
		for k in v.keys():
			d[k] = normalize_ints(v[k])
		return d
	return v
