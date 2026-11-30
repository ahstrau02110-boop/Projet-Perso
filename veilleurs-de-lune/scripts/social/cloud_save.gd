class_name CloudSave
extends RefCounted
## Sauvegarde en ligne et transfert de compte (via BackendService).
## La copie envoyée ne contient pas le secret de l'appareil.


static func snapshot() -> Dictionary:
	var data: Dictionary = SaveService.state().duplicate(true)
	var prof: Dictionary = data.get("profile", {})
	prof.erase("device_secret")
	return data


static func backup() -> Dictionary:
	return await BackendService.call_api("PUT", "/v1/save", {"data": snapshot(), "version": SaveSchema.VERSION})


static func create_code() -> Dictionary:
	return await BackendService.call_api("POST", "/v1/transfer/code")


## Rattache CET appareil au compte du code, puis remplace la partie locale par la copie en ligne.
static func redeem(code: String) -> Dictionary:
	var creds := BackendService.credentials(SaveService.game())
	var r: Dictionary = await BackendService.impl.request("POST", "/v1/transfer/redeem",
		{"code": code, "device_id": creds["device_id"], "secret": creds["secret"]})
	if not r["ok"]:
		return r
	BackendService.reset_session()
	var s: Dictionary = await BackendService.call_api("GET", "/v1/save")
	if not s["ok"]:
		return s
	var err := SaveService.restore(s["data"], int(s["version"]))
	return {"ok": err == "", "error": err}
