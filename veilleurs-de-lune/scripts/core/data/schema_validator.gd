class_name SchemaValidator
extends RefCounted
## Validateur JSON Schema (sous-ensemble) écrit pour le pipeline de données.
##
## Mots-clés supportés : type, properties, required, additionalProperties,
## enum, const, minimum, maximum, minLength, maxLength, pattern, items,
## minItems, maxItems, uniqueItems, $ref (local "#/$defs/x" ou inter-fichiers
## "autre.schema.json#/$defs/x"), oneOf + discriminator.
## Extensions maison (vérifiées après chargement complet) :
##   "x-ref": "<type>"  → la chaîne doit être l'id d'une entité de ce type
##   "x-loc": true       → la chaîne doit être une clé de localisation
##   "x-asset": true     → la chaîne doit être un ID du registre d'assets

## schémas chargés : nom de fichier -> Dictionary
var schemas: Dictionary = {}
## références croisées collectées pendant la validation : [{kind, value, where}]
var pending_refs: Array[Dictionary] = []

var _regex_cache: Dictionary = {}


func load_schema_dir(dir_path: String) -> PackedStringArray:
	var errors: PackedStringArray = []
	var dir := DirAccess.open(dir_path)
	if dir == null:
		errors.append("Schémas : dossier introuvable %s" % dir_path)
		return errors
	for file in dir.get_files():
		if not file.ends_with(".schema.json"):
			continue
		var parsed: Variant = JsonUtil.read_json(dir_path.path_join(file), errors)
		if parsed is Dictionary:
			schemas[file] = parsed
	return errors


## Valide `value` contre le schéma `schema_name`. `where` préfixe les messages.
func validate(value: Variant, schema_name: String, where: String) -> PackedStringArray:
	var errors: PackedStringArray = []
	if not schemas.has(schema_name):
		errors.append("%s : schéma inconnu '%s'" % [where, schema_name])
		return errors
	_check(value, schemas[schema_name], schema_name, "$", where, errors)
	return errors


func _check(v: Variant, s: Dictionary, file: String, path: String, where: String, errors: PackedStringArray) -> void:
	if s.has("$ref"):
		var resolved := _resolve_ref(s["$ref"], file)
		if resolved.is_empty():
			errors.append("%s › %s : $ref introuvable '%s'" % [where, path, s["$ref"]])
			return
		_check(v, resolved["schema"], resolved["file"], path, where, errors)
		return

	if s.has("type") and not _type_ok(v, s["type"]):
		errors.append("%s › %s : type attendu %s, reçu %s (%s)" % [where, path, s["type"], _type_name(v), _short(v)])
		return
	if s.has("const") and v != s["const"]:
		errors.append("%s › %s : valeur attendue '%s', reçu '%s'" % [where, path, s["const"], _short(v)])
	if s.has("enum") and not (v in s["enum"]):
		errors.append("%s › %s : '%s' hors des valeurs permises %s" % [where, path, _short(v), s["enum"]])

	if v is float or v is int:
		if s.has("minimum") and v < s["minimum"]:
			errors.append("%s › %s : %s < minimum %s" % [where, path, v, s["minimum"]])
		if s.has("maximum") and v > s["maximum"]:
			errors.append("%s › %s : %s > maximum %s" % [where, path, v, s["maximum"]])
	elif v is String:
		if s.has("minLength") and v.length() < s["minLength"]:
			errors.append("%s › %s : chaîne trop courte (min %d)" % [where, path, s["minLength"]])
		if s.has("maxLength") and v.length() > s["maxLength"]:
			errors.append("%s › %s : chaîne trop longue (max %d)" % [where, path, s["maxLength"]])
		if s.has("pattern") and _regex(s["pattern"]).search(v) == null:
			errors.append("%s › %s : '%s' ne respecte pas le motif %s" % [where, path, v, s["pattern"]])
		if s.has("x-ref"):
			pending_refs.append({"kind": s["x-ref"], "value": v, "where": "%s › %s" % [where, path]})
		if s.get("x-loc", false):
			pending_refs.append({"kind": "@loc", "value": v, "where": "%s › %s" % [where, path]})
		if s.get("x-asset", false):
			pending_refs.append({"kind": "@asset", "value": v, "where": "%s › %s" % [where, path]})
	elif v is Array:
		if s.has("minItems") and v.size() < s["minItems"]:
			errors.append("%s › %s : %d éléments, minimum %d" % [where, path, v.size(), s["minItems"]])
		if s.has("maxItems") and v.size() > s["maxItems"]:
			errors.append("%s › %s : %d éléments, maximum %d" % [where, path, v.size(), s["maxItems"]])
		if s.get("uniqueItems", false):
			var seen: Array = []
			for item in v:
				if item in seen:
					errors.append("%s › %s : doublon '%s'" % [where, path, _short(item)])
				seen.append(item)
		if s.has("items"):
			for i in v.size():
				_check(v[i], s["items"], file, "%s[%d]" % [path, i], where, errors)
	elif v is Dictionary:
		for req in s.get("required", []):
			if not v.has(req):
				errors.append("%s › %s : champ obligatoire manquant '%s'" % [where, path, req])
		var props: Dictionary = s.get("properties", {})
		var additional: Variant = s.get("additionalProperties", true)
		for key in v.keys():
			if props.has(key):
				_check(v[key], props[key], file, "%s.%s" % [path, key], where, errors)
			elif additional is bool and additional == false:
				errors.append("%s › %s : champ inconnu '%s'" % [where, path, key])
			elif additional is Dictionary:
				_check(v[key], additional, file, "%s.%s" % [path, key], where, errors)

	if s.has("oneOf"):
		_check_one_of(v, s, file, path, where, errors)


## oneOf avec discriminant : on choisit la branche par la valeur du champ
## discriminant (message d'erreur clair au lieu de N échecs cumulés).
func _check_one_of(v: Variant, s: Dictionary, file: String, path: String, where: String, errors: PackedStringArray) -> void:
	var disc: String = s.get("discriminator", "")
	if disc != "" and v is Dictionary:
		if not v.has(disc):
			errors.append("%s › %s : discriminant '%s' manquant" % [where, path, disc])
			return
		var allowed: Array = []
		for branch in s["oneOf"]:
			var b: Dictionary = branch
			if b.has("$ref"):
				var r := _resolve_ref(b["$ref"], file)
				if r.is_empty():
					continue
				b = r["schema"]
				var c: Variant = b.get("properties", {}).get(disc, {}).get("const")
				allowed.append(c)
				if c == v[disc]:
					_check(v, b, r["file"], path, where, errors)
					return
			else:
				var c2: Variant = b.get("properties", {}).get(disc, {}).get("const")
				allowed.append(c2)
				if c2 == v[disc]:
					_check(v, b, file, path, where, errors)
					return
		errors.append("%s › %s : %s='%s' inconnu, permis %s" % [where, path, disc, v[disc], allowed])
		return
	# oneOf sans discriminant : exactement une branche doit passer
	var passing := 0
	for branch in s["oneOf"]:
		var tmp: PackedStringArray = []
		var refs_before := pending_refs.size()
		_check(v, branch, file, path, where, tmp)
		if tmp.is_empty():
			passing += 1
		else:
			pending_refs.resize(refs_before)
	if passing != 1:
		errors.append("%s › %s : %d branches oneOf valides (attendu 1)" % [where, path, passing])


func _resolve_ref(ref: String, current_file: String) -> Dictionary:
	var parts := ref.split("#", true, 1)
	var file := current_file if parts[0] == "" else parts[0]
	if not schemas.has(file):
		return {}
	var node: Variant = schemas[file]
	if parts.size() > 1 and parts[1] != "":
		for seg in parts[1].trim_prefix("/").split("/"):
			if node is Dictionary and node.has(seg):
				node = node[seg]
			else:
				return {}
	if not (node is Dictionary):
		return {}
	return {"schema": node, "file": file}


func _type_ok(v: Variant, t: Variant) -> bool:
	if t is Array:
		for tt in t:
			if _type_ok(v, tt):
				return true
		return false
	match t:
		"object": return v is Dictionary
		"array": return v is Array
		"string": return v is String
		"boolean": return v is bool
		"number": return v is float or v is int
		"integer": return (v is int) or (v is float and is_finite(v) and v == floorf(v))
		"null": return v == null
	return false


func _type_name(v: Variant) -> String:
	match typeof(v):
		TYPE_DICTIONARY: return "object"
		TYPE_ARRAY: return "array"
		TYPE_STRING: return "string"
		TYPE_BOOL: return "boolean"
		TYPE_FLOAT, TYPE_INT: return "number"
		TYPE_NIL: return "null"
	return type_string(typeof(v))


func _short(v: Variant) -> String:
	var t := str(v)
	return t if t.length() <= 40 else t.substr(0, 37) + "..."


func _regex(p: String) -> RegEx:
	if not _regex_cache.has(p):
		var r := RegEx.new()
		r.compile(p)
		_regex_cache[p] = r
	return _regex_cache[p]
