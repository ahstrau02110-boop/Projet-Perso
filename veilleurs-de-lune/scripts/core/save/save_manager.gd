class_name SaveManager
extends RefCounted
## Logique de chargement/sauvegarde, indépendante des autoloads (testable).
## Chargement : principal -> sinon .bak -> sinon état par défaut (le fichier
## illisible est conservé en .corrupt pour diagnostic).

enum LoadOutcome { CREATED, LOADED, RESTORED_BACKUP, RESET_CORRUPT, REFUSED_FUTURE }

var store: SaveStore
var codec: SaveCodec
var migrator: SaveMigrator
var version: int
var data: Dictionary = {}
var last_outcome: LoadOutcome = LoadOutcome.CREATED
var last_error: String = ""


func _init(file_path: String, secret: String, target_version: int, registry: Dictionary) -> void:
	store = SaveStore.new(file_path)
	codec = SaveCodec.new(secret)
	version = target_version
	migrator = SaveMigrator.new(target_version, registry)


## `defaults` : Callable() -> Dictionary, appelé seulement si aucune sauvegarde exploitable.
func load_or_create(defaults: Callable) -> LoadOutcome:
	last_error = ""
	if not store.exists():
		data = defaults.call()
		last_outcome = LoadOutcome.CREATED
		return last_outcome
	var main := _try_decode(store.read_main())
	if main["ok"]:
		return _finish(main, LoadOutcome.LOADED, defaults)
	var bak := _try_decode(store.read_backup())
	if bak["ok"]:
		last_error = "principal illisible (%s), copie de secours utilisée" % main["error"]
		return _finish(bak, LoadOutcome.RESTORED_BACKUP, defaults)
	if main.get("future", false):
		# Jamais écraser une sauvegarde d'une version plus récente du jeu.
		last_error = main["error"]
		data = defaults.call()
		last_outcome = LoadOutcome.REFUSED_FUTURE
		return last_outcome
	_quarantine()
	last_error = "sauvegarde illisible (%s / %s), nouvelle partie" % [main["error"], bak["error"]]
	data = defaults.call()
	last_outcome = LoadOutcome.RESET_CORRUPT
	return last_outcome


func save() -> Error:
	if last_outcome == LoadOutcome.REFUSED_FUTURE:
		return ERR_UNAUTHORIZED
	var payload := {"version": version, "saved_at": int(Time.get_unix_time_from_system()), "data": data}
	return store.write(codec.encode(payload))


func _finish(decoded: Dictionary, outcome: LoadOutcome, defaults: Callable) -> LoadOutcome:
	var m: Dictionary = decoded["migrated"]
	data = m["data"]
	# Champs ajoutés depuis : complétés à partir de l'état par défaut, sans écraser l'existant
	data = deep_merge_defaults(data, defaults.call())
	last_outcome = outcome
	return outcome


func _try_decode(bytes: PackedByteArray) -> Dictionary:
	if bytes.is_empty():
		return {"ok": false, "error": "absent"}
	var dec := codec.decode(bytes)
	if dec["result"] != SaveCodec.Result.OK:
		return {"ok": false, "error": "codec:%s" % SaveCodec.Result.keys()[dec["result"]]}
	var payload: Dictionary = dec["data"]
	if not (payload.get("version") is int) or not (payload.get("data") is Dictionary):
		return {"ok": false, "error": "enveloppe invalide"}
	var m := migrator.migrate(payload["data"], payload["version"])
	if not m["ok"]:
		return {"ok": false, "error": m["error"], "future": payload["version"] > version}
	return {"ok": true, "migrated": m}


func _quarantine() -> void:
	for suffix: String in ["", ".bak"]:
		var p := store.path + suffix
		if FileAccess.file_exists(p):
			DirAccess.rename_absolute(p, p + ".corrupt")


## Ajoute à `data` les clés de `defaults` absentes (récursif). Ne remplace rien.
static func deep_merge_defaults(data_in: Dictionary, defaults: Dictionary) -> Dictionary:
	var out := data_in.duplicate(true)
	for k in defaults:
		if not out.has(k):
			out[k] = defaults[k]
		elif out[k] is Dictionary and defaults[k] is Dictionary:
			out[k] = deep_merge_defaults(out[k], defaults[k])
	return out
