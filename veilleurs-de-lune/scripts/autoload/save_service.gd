extends Node
## Autoload de sauvegarde : état du joueur + autosauvegarde différée.
## Sauvegarde forcée à la mise en pause de l'app (Android) et à la fermeture.

const SAVE_PATH := "user://save/profile.vdls"
## Chemin effectif (les tests le redirigent pour ne jamais toucher la vraie sauvegarde).
var save_path := SAVE_PATH
const AUTOSAVE_DELAY_S := 2.0
## Sel embarqué ; combiné à l'identifiant de l'appareil (clé propre à l'appareil).
const SECRET_SALT := "VdL|nuit#0E1020|veille"

var manager: SaveManager
var _dirty := false
var _timer: Timer


func _ready() -> void:
	_timer = Timer.new()
	_timer.one_shot = true
	_timer.wait_time = AUTOSAVE_DELAY_S
	_timer.timeout.connect(save_now)
	add_child(_timer)


## Appelé par l'écran de démarrage une fois GameData chargé.
func boot(new_player: Dictionary, starters: Dictionary = {}, formation: Array = []) -> void:
	manager = SaveManager.new(save_path, SECRET_SALT + "|" + OS.get_unique_id(), SaveSchema.VERSION, SaveSchema.registry())
	var now := int(Time.get_unix_time_from_system())
	var outcome := manager.load_or_create(func() -> Dictionary: return SaveSchema.default_state(new_player, now, starters, formation))
	if manager.last_error != "":
		push_warning("SaveService : " + manager.last_error)
	manager.data["meta"]["sessions"] = int(manager.data["meta"]["sessions"]) + 1
	_repair(starters, formation)
	Analytics.log_event("save_loaded", {"outcome": SaveManager.LoadOutcome.keys()[outcome]})
	EventBus.save_loaded.emit(SaveSchema.VERSION)
	mark_dirty()


## Réparations d'intégrité : héros de départ manquants, formation vide ou invalide.
func _repair(starters: Dictionary, formation: Array) -> void:
	var gs := GameState.new(manager.data)
	for id in starters:
		if not gs.has_hero(id):
			gs.add_hero(id, int(starters[id]))
	var valid := gs.formation().filter(func(f: Dictionary) -> bool: return gs.has_hero(f.get("hero", "")))
	if valid.is_empty():
		gs.formation().clear()
		gs.formation().append_array(formation.duplicate(true))


## Remplace la partie par une sauvegarde récupérée en ligne (migrée si plus ancienne).
## Les identifiants de CET appareil sont conservés. Retourne "" ou un message d'erreur.
func restore(remote: Dictionary, version: int) -> String:
	var m := SaveMigrator.new(SaveSchema.VERSION, SaveSchema.registry()).migrate(remote.duplicate(true), version)
	if not m["ok"]:
		return String(m["error"])
	var keep: Dictionary = manager.data.get("profile", {}).duplicate()
	var data: Dictionary = SaveManager.deep_merge_defaults(m["data"], SaveSchema.default_state({}, int(Time.get_unix_time_from_system())))
	var prof: Dictionary = data.get_or_add("profile", {})
	for k in ["device_id", "device_secret"]:
		if keep.has(k):
			prof[k] = keep[k]
	if not prof.has("device_id"):
		prof["device_id"] = String(keep.get("player_id", ""))
	data["settings"] = manager.data["settings"]
	manager.data = data
	_dirty = true
	save_now()
	commit()
	return ""


func is_ready() -> bool:
	return manager != null


func state() -> Dictionary:
	return manager.data if manager else {}


## État de jeu typé (héros, inventaire, campagne, AFK) sur les données sauvegardées.
func game() -> GameState:
	return GameState.new(manager.data)


## À appeler après toute opération de jeu : notifie l'UI et programme l'écriture.
func commit() -> void:
	EventBus.currencies_changed.emit(manager.data["currencies"].duplicate())
	EventBus.game_state_changed.emit()
	mark_dirty()


func get_currency(id: String) -> int:
	return int(state().get("currencies", {}).get(id, 0))


func get_setting(key: String) -> Variant:
	return state().get("settings", {}).get(key)


func set_setting(key: String, value: Variant) -> void:
	if manager == null:
		return
	manager.data["settings"][key] = value
	EventBus.settings_changed.emit(manager.data["settings"])
	mark_dirty()


func mark_dirty() -> void:
	_dirty = true
	if _timer.is_inside_tree():
		_timer.start()


func save_now() -> void:
	if manager == null or not _dirty:
		return
	manager.data["meta"]["last_seen"] = int(Time.get_unix_time_from_system())
	var err := manager.save()
	_dirty = err != OK
	if err != OK:
		push_error("SaveService : échec d'écriture (%s)" % error_string(err))
	EventBus.save_completed.emit(err == OK)


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_PAUSED or what == NOTIFICATION_WM_CLOSE_REQUEST or what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		save_now()
