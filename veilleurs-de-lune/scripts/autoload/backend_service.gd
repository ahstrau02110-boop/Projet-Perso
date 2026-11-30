extends Node
## Autoload : point d'accès unique au backend social.
## URL : paramètre de projet `vdl/backend_url` (vide = hors-ligne), ou `--backend=URL` en debug.
## Identité : identifiant + secret d'appareil aléatoires conservés dans la sauvegarde.

signal online_changed(online: bool)

const SETTING := "vdl/backend_url"

var impl: IBackend = LocalBackend.new()
var url := ""
var _connecting := false
var _was_online := false


func _ready() -> void:
	EventBus.save_completed.connect(_auto_backup)
	url = str(ProjectSettings.get_setting(SETTING, ""))
	if OS.is_debug_build():
		for a in OS.get_cmdline_user_args():
			if a.begins_with("--backend="):
				url = a.trim_prefix("--backend=")
	if url != "":
		impl = HttpBackend.new(self, url)


func use(implementation: IBackend) -> void:
	impl = implementation


func is_configured() -> bool:
	return url != "" and impl is HttpBackend


func is_online() -> bool:
	return impl.is_online()


## Connexion (idempotente). Retourne true si la session est ouverte.
func ensure_session() -> bool:
	if not is_configured() or not SaveService.is_ready():
		return false
	if (impl as HttpBackend).token != "":
		return true
	while _connecting:
		await get_tree().process_frame
	if (impl as HttpBackend).token != "":
		return true
	_connecting = true
	var creds := credentials(SaveService.game())
	var r: Dictionary = await impl.authenticate(creds["device_id"], creds["secret"])
	_connecting = false
	if r["ok"]:
		var prof: Dictionary = SaveService.state()["profile"]
		prof["server_id"] = r["player_id"]
		SaveService.mark_dirty()
	_notify()
	return r["ok"]


## Identifiants d'appareil (créés au premier besoin, sauvegardés).
static func credentials(gs: GameState) -> Dictionary:
	var prof: Dictionary = gs.data.get_or_add("profile", {})
	if String(prof.get("device_secret", "")) == "":
		prof["device_secret"] = Crypto.new().generate_random_bytes(24).hex_encode()
	# l'identifiant d'appareil reste celui de CE téléphone, même après une récupération de partie
	if String(prof.get("device_id", "")) == "":
		prof["device_id"] = String(prof.get("player_id", "local"))
	return {"device_id": String(prof["device_id"]), "secret": String(prof["device_secret"])}


## Appel authentifié : {ok, error, ...}. Sans session : {ok: false, error: "offline"}.
func call_api(method: String, path: String, body: Dictionary = {}) -> Dictionary:
	if not await ensure_session():
		_notify()
		return {"ok": false, "error": "offline"}
	var r: Dictionary = await impl.request(method, path, body)
	_notify()
	return r


## Oublie la session (après un transfert de compte : la prochaine connexion change de compte).
func reset_session() -> void:
	if impl is HttpBackend:
		(impl as HttpBackend).token = ""


const BACKUP_EVERY_S := 600
var _last_backup := 0


## Copie de sauvegarde en ligne automatique (au plus toutes les 10 min, si connecté).
func _auto_backup(ok: bool) -> void:
	if not ok or not is_configured() or not impl.is_online():
		return
	var now := int(Time.get_unix_time_from_system())
	if now - _last_backup < BACKUP_EVERY_S:
		return
	_last_backup = now
	CloudSave.backup()


func display_name() -> String:
	return String(SaveService.state().get("profile", {}).get("display_name", "")) if SaveService.is_ready() else ""


## Pseudo validé par le serveur, puis conservé dans la sauvegarde.
func set_display_name(name: String) -> Dictionary:
	var r: Dictionary = await call_api("PUT", "/v1/profile", {"name": name})
	if r["ok"]:
		SaveService.state()["profile"]["display_name"] = r["name"]
		SaveService.mark_dirty()
	return r


func _notify() -> void:
	var on := impl.is_online()
	if on != _was_online:
		_was_online = on
		online_changed.emit(on)
