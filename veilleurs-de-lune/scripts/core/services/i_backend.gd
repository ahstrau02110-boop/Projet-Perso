class_name IBackend
extends RefCounted
## Interface du backend. Les appels réseau sont « awaitables » :
##   var r: Dictionary = await BackendService.impl.request("GET", "/v1/arena")
## Réponse standard : {ok: bool, error: String, ...}. Hors-ligne : {ok: false, error: "offline"}.


func authenticate(_device_id: String, _secret: String) -> Dictionary:
	return {"ok": false, "error": "offline"}


## Heure serveur (secondes Unix), synchrone : heure locale corrigée du décalage mesuré.
func server_time() -> Dictionary:
	return {"ok": true, "error": "", "unix": int(Time.get_unix_time_from_system()), "trusted": false}


func request(_method: String, _path: String, _body: Dictionary = {}) -> Dictionary:
	return {"ok": false, "error": "offline"}


func is_online() -> bool:
	return false
