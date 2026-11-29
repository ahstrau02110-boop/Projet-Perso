class_name IBackend
extends RefCounted
## Interface du backend (authentification, temps serveur, config distante,
## puis arène/guilde/achats en P5). Toutes les méthodes sont « awaitables » :
## l'appelant écrit `var r := await BackendService.impl.xxx()`.
## Réponse standard : {ok: bool, error: String, ...}


func authenticate(_player_id: String) -> Dictionary:
	return _not_implemented("authenticate")


## Heure serveur (secondes Unix) : référence des gains AFK et anti-triche.
func server_time() -> Dictionary:
	return _not_implemented("server_time")


func remote_config() -> Dictionary:
	return _not_implemented("remote_config")


func is_online() -> bool:
	return false


func _not_implemented(method: String) -> Dictionary:
	push_error("IBackend.%s non implémenté" % method)
	return {"ok": false, "error": "not_implemented"}
