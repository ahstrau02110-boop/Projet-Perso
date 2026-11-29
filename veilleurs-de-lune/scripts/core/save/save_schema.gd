class_name SaveSchema
extends RefCounted
## Version courante de la sauvegarde, état par défaut et registre des migrations.
## Toute modification de structure : incrémenter VERSION + ajouter migrations/m_000N.gd.

const VERSION := 1

## Migrations réelles : from_version -> Callable. Vide tant qu'on est en v1.
static func registry() -> Dictionary:
	return {}


static func default_state(new_player: Dictionary, now_unix: int) -> Dictionary:
	var currencies: Dictionary = new_player.get("currencies", {"gold": 0, "gems": 0, "energy": 0})
	return {
		"profile": {
			"player_id": _new_player_id(),
			"created_at": now_unix,
			"display_name": "",
		},
		"currencies": currencies.duplicate(),
		"settings": {
			"locale": "",
			"music_volume": 800,
			"sfx_volume": 1000,
			"gyro": true,
			"haptics": true,
		},
		"meta": {
			"last_seen": now_unix,
			"sessions": 0,
		},
	}


static func _new_player_id() -> String:
	var bytes := Crypto.new().generate_random_bytes(12)
	return bytes.hex_encode()
