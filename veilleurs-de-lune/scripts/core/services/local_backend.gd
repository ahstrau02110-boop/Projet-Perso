class_name LocalBackend
extends IBackend
## Implémentation locale (hors-ligne) : heure système, config vide.


func authenticate(player_id: String) -> Dictionary:
	return {"ok": true, "error": "", "session": "local-" + player_id}


func server_time() -> Dictionary:
	return {"ok": true, "error": "", "unix": int(Time.get_unix_time_from_system()), "trusted": false}


func remote_config() -> Dictionary:
	return {"ok": true, "error": "", "config": {}}
